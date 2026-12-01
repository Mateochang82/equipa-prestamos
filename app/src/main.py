"""API REST · Sistema de préstamos de equipos universitarios.

La API solo traduce HTTP <-> SQL: las reglas de negocio viven en PostgreSQL
(funciones, procedimientos, vistas y triggers). Todas las consultas son
parametrizadas. Cada petición se ejecuta en UNA transacción: si algo falla,
psycopg hace ROLLBACK y la base queda como estaba.
"""
import os
import time
from pathlib import Path as FsPath
from contextlib import contextmanager
from datetime import date
from typing import Annotated, Literal, Optional

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Path, Query, Request, Response
from fastapi.staticfiles import StaticFiles
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from pydantic import BaseModel, Field

CONNINFO = (
    f"host={os.getenv('DB_HOST', 'db')} port={os.getenv('DB_PORT', '5432')} "
    f"dbname={os.getenv('DB_NAME', 'prestamos')} user={os.getenv('DB_USER', 'prestamos_app')} "
    f"password={os.getenv('DB_PASSWORD', 'demo_cambiar')}"
)


def wait_for_db(retries: int = 60, delay: float = 1.0) -> None:
    """Espera a que PostgreSQL acepte conexiones (además del healthcheck de Compose)."""
    for _ in range(retries):
        try:
            with psycopg.connect(CONNINFO, connect_timeout=3) as conn:
                conn.execute("SELECT 1")
                return
        except psycopg.OperationalError:
            time.sleep(delay)
    raise RuntimeError("PostgreSQL no respondió a tiempo")


wait_for_db()
pool = ConnectionPool(CONNINFO, min_size=1, max_size=10, open=True,
                      kwargs={"row_factory": dict_row})

app = FastAPI(
    title="Préstamos de equipos universitarios",
    version="1.0.0",
    description="Proyecto final Bases de Datos 2424 · Universidad del Norte",
)

# Web (consola Equipa) servida por este mismo contenedor: el cliente solo habla con app.
WEB_DIR = FsPath(__file__).resolve().parent.parent / "web"
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; "
       "connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")


@app.middleware("http")
async def cabeceras_seguridad(request: Request, call_next):
    """CSP estricta para la web propia; /docs (Swagger usa CDN) queda sin ella."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    if not request.url.path.startswith(("/docs", "/redoc", "/openapi.json")):
        response.headers.setdefault("Content-Security-Policy", CSP)
    if request.url.path.startswith("/vendor/"):
        response.headers.setdefault("Cache-Control", "public, max-age=604800, immutable")
    else:
        # Web y API se revalidan siempre (ETag): una versión nueva se ve al recargar.
        response.headers.setdefault("Cache-Control", "no-cache")
    return response

# SQLSTATE -> HTTP. PRxxx son códigos propios lanzados por procedimientos/triggers.
SQLSTATE_HTTP = {
    "PR401": 401, "PR403": 403, "PR404": 404, "PR409": 409, "PR422": 422,
    "23505": 409,  # unique_violation (p. ej. índice de préstamo abierto, código repetido)
    "23503": 422,  # foreign_key_violation al insertar/actualizar (referencia inexistente)
    "23514": 422,  # check_violation
    "23502": 422,  # not_null_violation
    "22001": 422,  # string_data_right_truncation
    "22P02": 422,  # invalid_text_representation
}


@contextmanager
def tx(fk_conflict: bool = False):
    """Conexión con transacción: COMMIT al salir bien, ROLLBACK si hay excepción."""
    try:
        with pool.connection() as conn:
            yield conn
    except psycopg.Error as exc:
        state = exc.sqlstate or ""
        status = 409 if (fk_conflict and state == "23503") else SQLSTATE_HTTP.get(state, 500)
        msg = exc.diag.message_primary if exc.diag and exc.diag.message_primary else str(exc)
        raise HTTPException(status_code=status, detail={"sqlstate": state, "mensaje": msg})


def one_or_404(row, what: str):
    if row is None:
        raise HTTPException(status_code=404, detail={"mensaje": f"{what} no existe"})
    return row


# ---------------------------------------------------------------- niveles de seguridad
# 0 = sin sesión (solo lecturas) · 1 = PRESTADOR (préstamos y devoluciones) · 2 = ADMIN (equipos y usuarios).
# La base decide: fn_usuario_de_sesion(token, nivel) responde PR401 o PR403.
def requiere(nivel: int):
    def dependencia(authorization: Annotated[Optional[str], Header()] = None):
        token = authorization[7:].strip() if authorization and authorization.lower().startswith("bearer ") else ""
        with tx() as conn:
            return conn.execute("SELECT * FROM fn_usuario_de_sesion(%s, %s::smallint)", (token, nivel)).fetchone()
    return dependencia


Prestador = Annotated[dict, Depends(requiere(1))]
Admin = Annotated[dict, Depends(requiere(2))]


# ---------------------------------------------------------------- modelos
INT_MAX = 2147483647  # rango de INTEGER en PostgreSQL: fuera de él -> 422, no 500
BodyId = Annotated[int, Field(ge=1, le=INT_MAX)]
EquipoId = Annotated[int, Path(ge=1, le=INT_MAX)]
PrestamoId = Annotated[int, Path(ge=1, le=INT_MAX)]


class EquipoIn(BaseModel):
    codigo_inventario: str = Field(min_length=1, max_length=20)
    numero_serie: Optional[str] = Field(default=None, max_length=60)
    id_categoria: BodyId
    marca: str = Field(min_length=1, max_length=60)
    modelo: str = Field(min_length=1, max_length=80)
    estado: Literal["ACTIVO", "MANTENIMIENTO", "BAJA"] = "ACTIVO"
    fecha_adquisicion: Optional[date] = None


class PrestamoIn(BaseModel):
    id_estudiante: BodyId
    id_equipo: BodyId
    dias: Optional[int] = Field(default=None, ge=1, le=366)
    observacion: Optional[str] = Field(default=None, max_length=255)


class UsuarioIn(BaseModel):
    nombre_usuario: str = Field(min_length=3, max_length=30, pattern=r"^[a-z0-9._-]+$")
    nombre_completo: str = Field(min_length=1, max_length=120)
    rol: Literal["ADMIN", "PRESTADOR"] = "PRESTADOR"
    clave: str = Field(min_length=6, max_length=72)


class UsuarioCambio(BaseModel):
    nombre_completo: Optional[str] = Field(default=None, min_length=1, max_length=120)
    rol: Optional[Literal["ADMIN", "PRESTADOR"]] = None
    activo: Optional[bool] = None


class SesionIn(BaseModel):
    nombre_usuario: str = Field(min_length=1, max_length=30)
    clave: str = Field(min_length=1, max_length=72)


class DevolucionIn(BaseModel):
    observacion: Optional[str] = Field(default=None, max_length=255)


# ---------------------------------------------------------------- salud
@app.get("/health", tags=["sistema"])
def health():
    """Consulta real a la base: versión, hora y conteo de objetos del esquema."""
    with tx() as conn:
        row = conn.execute("""
            SELECT current_database() AS database,
                   split_part(version(), ' on ', 1) AS version,
                   now() AS db_time,
                   (SELECT count(*) FROM information_schema.tables
                     WHERE table_schema='public' AND table_type='BASE TABLE') AS tablas,
                   (SELECT count(*) FROM information_schema.views WHERE table_schema='public') AS vistas,
                   (SELECT count(*) FROM equipo) AS equipos,
                   (SELECT count(*) FROM estudiante WHERE activo) AS estudiantes_activos,
                   (SELECT count(*) FROM evento_prestamo) AS eventos
        """).fetchone()
    return {"status": "ok", **row}


# ---------------------------------------------------------------- catálogos
@app.get("/categorias", tags=["catálogos"])
def listar_categorias():
    with tx() as conn:
        return conn.execute("SELECT * FROM categoria ORDER BY id_categoria").fetchall()


@app.get("/estudiantes", tags=["catálogos"])
def listar_estudiantes():
    with tx() as conn:
        return conn.execute("""
            SELECT s.id_estudiante, s.codigo, s.nombres, s.apellidos, s.correo, s.activo,
                   p.nombre AS programa
            FROM estudiante s JOIN programa p USING (id_programa)
            ORDER BY s.id_estudiante""").fetchall()


# ---------------------------------------------------------------- CRUD equipos
@app.get("/equipos", tags=["equipos"])
def listar_equipos(disponible: Optional[bool] = None):
    """Lee la vista vw_catalogo_equipos (disponibilidad derivada por fn_equipo_disponible)."""
    with tx() as conn:
        return conn.execute(
            "SELECT * FROM vw_catalogo_equipos"
            " WHERE (%(d)s::boolean IS NULL OR disponible = %(d)s::boolean)"
            " ORDER BY id_equipo", {"d": disponible}).fetchall()


@app.get("/equipos/{id_equipo}", tags=["equipos"])
def obtener_equipo(id_equipo: EquipoId):
    with tx() as conn:
        row = conn.execute("SELECT * FROM vw_catalogo_equipos WHERE id_equipo = %s",
                           (id_equipo,)).fetchone()
    return one_or_404(row, f"Equipo {id_equipo}")


@app.post("/equipos", status_code=201, tags=["equipos"])
def crear_equipo(eq: EquipoIn, _: Admin):
    with tx() as conn:
        new_id = conn.execute("""
            INSERT INTO equipo (codigo_inventario, numero_serie, id_categoria, marca, modelo,
                                estado, fecha_adquisicion)
            VALUES (%(codigo_inventario)s, %(numero_serie)s, %(id_categoria)s, %(marca)s,
                    %(modelo)s, %(estado)s, COALESCE(%(fecha_adquisicion)s, CURRENT_DATE))
            RETURNING id_equipo""", eq.model_dump()).fetchone()["id_equipo"]
        return conn.execute("SELECT * FROM vw_catalogo_equipos WHERE id_equipo = %s",
                            (new_id,)).fetchone()


@app.put("/equipos/{id_equipo}", tags=["equipos"])
def actualizar_equipo(id_equipo: EquipoId, eq: EquipoIn, _: Admin):
    """Reemplazo del equipo. Si se omite fecha_adquisicion se conserva la registrada."""
    with tx() as conn:
        row = conn.execute("""
            UPDATE equipo SET codigo_inventario = %(codigo_inventario)s,
                              numero_serie = %(numero_serie)s,
                              id_categoria = %(id_categoria)s,
                              marca = %(marca)s, modelo = %(modelo)s, estado = %(estado)s,
                              fecha_adquisicion = COALESCE(%(fecha_adquisicion)s, fecha_adquisicion)
            WHERE id_equipo = %(id)s RETURNING id_equipo""",
            {**eq.model_dump(), "id": id_equipo}).fetchone()
        one_or_404(row, f"Equipo {id_equipo}")
        return conn.execute("SELECT * FROM vw_catalogo_equipos WHERE id_equipo = %s",
                            (id_equipo,)).fetchone()


@app.delete("/equipos/{id_equipo}", status_code=204, tags=["equipos"])
def eliminar_equipo(id_equipo: EquipoId, _: Admin):
    """Solo se borra un equipo sin historial: la FK ON DELETE RESTRICT protege los préstamos."""
    with tx(fk_conflict=True) as conn:
        row = conn.execute("DELETE FROM equipo WHERE id_equipo = %s RETURNING id_equipo",
                           (id_equipo,)).fetchone()
        one_or_404(row, f"Equipo {id_equipo}")
    return Response(status_code=204)


@app.get("/equipos/{id_equipo}/historial", tags=["equipos"])
def historial_equipo(id_equipo: EquipoId):
    """Préstamos del equipo con sus eventos (bitácora alimentada por triggers)."""
    with tx() as conn:
        one_or_404(conn.execute("SELECT 1 FROM equipo WHERE id_equipo = %s", (id_equipo,)).fetchone(),
                   f"Equipo {id_equipo}")
        return conn.execute("""
            SELECT p.id_prestamo, p.id_estudiante, p.fecha_prestamo, p.fecha_limite,
                   p.fecha_devolucion, ev.id_evento, ev.tipo, ev.fecha_evento, ev.detalle
            FROM prestamo p JOIN evento_prestamo ev USING (id_prestamo)
            WHERE p.id_equipo = %s
            ORDER BY ev.fecha_evento, ev.id_evento""", (id_equipo,)).fetchall()


# ---------------------------------------------------------------- préstamos
@app.post("/prestamos", status_code=201, tags=["préstamos"])
def prestar(p: PrestamoIn, quien: Prestador):
    """CALL sp_prestar_equipo dentro de la transacción de la petición."""
    with tx() as conn:
        res = conn.execute("CALL sp_prestar_equipo(%s, %s, %s, %s, NULL)",
                           (p.id_estudiante, p.id_equipo, p.dias, p.observacion)).fetchone()
        # Queda registrado qué usuario (el de la sesión) hizo el préstamo, en la misma transacción.
        conn.execute("UPDATE prestamo SET id_usuario = %s WHERE id_prestamo = %s",
                     (quien["id_usuario"], res["p_id_prestamo"]))
        return conn.execute("SELECT * FROM prestamo WHERE id_prestamo = %s",
                            (res["p_id_prestamo"],)).fetchone()


@app.get("/prestamos/activos", tags=["reportes"])
@app.get("/reportes/prestamos-activos", tags=["reportes"])
def prestamos_activos(solo_vencidos: bool = False):
    """Vista vw_prestamos_activos (multitabla, con días de atraso)."""
    with tx() as conn:
        return conn.execute(
            "SELECT * FROM vw_prestamos_activos WHERE (NOT %s OR vencido)"
            " ORDER BY dias_atraso DESC, id_prestamo", (solo_vencidos,)).fetchall()


@app.get("/reportes/catalogo", tags=["reportes"])
def reporte_catalogo():
    """Vista vw_catalogo_equipos agregada por categoría."""
    with tx() as conn:
        return conn.execute("""
            SELECT categoria, count(*) AS total,
                   count(*) FILTER (WHERE disponible) AS disponibles,
                   count(*) FILTER (WHERE NOT disponible) AS no_disponibles
            FROM vw_catalogo_equipos GROUP BY categoria ORDER BY categoria""").fetchall()


@app.get("/prestamos/{id_prestamo}", tags=["préstamos"])
def obtener_prestamo(id_prestamo: PrestamoId, fecha_corte: Optional[date] = Query(default=None)):
    """Incluye fn_dias_atraso con la fecha de corte indicada (por defecto, hoy)."""
    with tx() as conn:
        row = conn.execute("""
            SELECT p.*, fn_dias_atraso(p.id_prestamo, COALESCE(%s, CURRENT_DATE)) AS dias_atraso,
                   COALESCE(%s, CURRENT_DATE) AS fecha_corte
            FROM prestamo p WHERE p.id_prestamo = %s""",
            (fecha_corte, fecha_corte, id_prestamo)).fetchone()
    return one_or_404(row, f"Préstamo {id_prestamo}")


@app.post("/prestamos/{id_prestamo}/devolucion", tags=["préstamos"])
def devolver(id_prestamo: PrestamoId, quien: Prestador, d: Optional[DevolucionIn] = None):
    """CALL sp_devolver_equipo; el trigger registra el evento DEVOLUCION una sola vez."""
    obs = d.observacion if d else None
    with tx() as conn:
        res = conn.execute("CALL sp_devolver_equipo(%s, %s, NULL)", (id_prestamo, obs)).fetchone()
        row = conn.execute("SELECT * FROM prestamo WHERE id_prestamo = %s", (id_prestamo,)).fetchone()
        return {**row, "dias_atraso": res["p_dias_atraso"]}


@app.get("/eventos/recientes", tags=["reportes"])
def eventos_recientes(limite: int = Query(default=12, ge=1, le=100)):
    """Actividad reciente de la bitácora (escrita por los triggers), con estudiante y equipo."""
    with tx() as conn:
        return conn.execute("""
            SELECT ev.id_evento, ev.tipo, ev.fecha_evento, ev.detalle, ev.usuario_bd,
                   p.id_prestamo, e.id_equipo, e.codigo_inventario,
                   e.marca || ' ' || e.modelo AS equipo,
                   s.nombres || ' ' || s.apellidos AS estudiante
            FROM evento_prestamo ev
            JOIN prestamo p USING (id_prestamo)
            JOIN equipo e ON e.id_equipo = p.id_equipo
            JOIN estudiante s ON s.id_estudiante = p.id_estudiante
            ORDER BY ev.fecha_evento DESC, ev.id_evento DESC
            LIMIT %s""", (limite,)).fetchall()


@app.get("/prestamos/{id_prestamo}/eventos", tags=["préstamos"])
def eventos_prestamo(id_prestamo: PrestamoId):
    with tx() as conn:
        one_or_404(conn.execute("SELECT 1 FROM prestamo WHERE id_prestamo = %s",
                                (id_prestamo,)).fetchone(), f"Préstamo {id_prestamo}")
        return conn.execute("SELECT * FROM evento_prestamo WHERE id_prestamo = %s"
                            " ORDER BY fecha_evento, id_evento", (id_prestamo,)).fetchall()


# ---------------------------------------------------------------- usuarios del sistema
UsuarioId = Annotated[int, Path(ge=1, le=INT_MAX)]
COLS_USUARIO = "u.id_usuario, u.nombre_usuario, u.nombre_completo, u.rol, u.activo, u.creado_en, u.ultimo_acceso"


@app.get("/usuarios", tags=["usuarios"])
def listar_usuarios(_: Admin):
    """Usuarios con su rol y cuántos préstamos registró cada uno. La clave nunca sale de la base."""
    with tx() as conn:
        return conn.execute(f"""
            SELECT {COLS_USUARIO}, count(p.id_prestamo)::int AS prestamos_registrados
            FROM usuario u LEFT JOIN prestamo p ON p.id_usuario = u.id_usuario
            GROUP BY u.id_usuario ORDER BY u.id_usuario""").fetchall()


@app.post("/usuarios", status_code=201, tags=["usuarios"])
def crear_usuario(u: UsuarioIn, _: Admin):
    """La clave se cifra en PostgreSQL con bcrypt (pgcrypto): se guarda solo el hash."""
    with tx() as conn:
        return conn.execute("""
            INSERT INTO usuario (nombre_usuario, nombre_completo, rol, clave_hash)
            VALUES (%s, %s, %s, seguridad.crypt(%s, seguridad.gen_salt('bf')))
            RETURNING id_usuario, nombre_usuario, nombre_completo, rol, activo, creado_en, ultimo_acceso""",
            (u.nombre_usuario, u.nombre_completo.strip(), u.rol, u.clave)).fetchone()


@app.patch("/usuarios/{id_usuario}", tags=["usuarios"])
def cambiar_usuario(id_usuario: UsuarioId, c: UsuarioCambio, _: Admin):
    """Cambia nombre, rol o activo. No se borran usuarios: se desactivan, para conservar quién prestó."""
    with tx() as conn:
        row = conn.execute("""
            UPDATE usuario SET nombre_completo = COALESCE(%s, nombre_completo),
                               rol = COALESCE(%s, rol), activo = COALESCE(%s, activo)
            WHERE id_usuario = %s
            RETURNING id_usuario, nombre_usuario, nombre_completo, rol, activo, creado_en, ultimo_acceso""",
            (c.nombre_completo, c.rol, c.activo, id_usuario)).fetchone()
        return one_or_404(row, f"Usuario {id_usuario}")


@app.post("/sesion", tags=["usuarios"])
def iniciar_sesion(s: SesionIn):
    """Comprueba usuario y clave en la base y entrega un token de sesión (8 h). La base guarda solo su hash."""
    with tx() as conn:
        return conn.execute("SELECT * FROM fn_iniciar_sesion(%s, %s)", (s.nombre_usuario, s.clave)).fetchone()


@app.get("/sesion", tags=["usuarios"])
def sesion_actual(quien: Annotated[dict, Depends(requiere(0))]):
    """Quién es el dueño del token enviado en Authorization: Bearer <token>."""
    return quien


@app.delete("/sesion", status_code=204, tags=["usuarios"])
def cerrar_sesion(authorization: Annotated[Optional[str], Header()] = None):
    token = authorization[7:].strip() if authorization and authorization.lower().startswith("bearer ") else ""
    with tx() as conn:
        conn.execute("SELECT fn_cerrar_sesion(%s)", (token,))
    return Response(status_code=204)


# La web se monta al final: las rutas de la API declaradas arriba tienen prioridad.
if WEB_DIR.is_dir():
    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
