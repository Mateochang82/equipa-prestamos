"""Prueba de aceptación de extremo a extremo (solo biblioteca estándar de Python 3.9+).

Levanta un proyecto Compose AISLADO (nombre y volumen propios, puerto 8099),
construye app y db desde cero y prueba por HTTP y por SQL:
  salud · esquema y catálogo SQL · seed · CRUD de equipos · prestar → duplicado (409)
  → devolver → eventos · operaciones fallidas sin efectos · ROLLBACK de un CALL
  · 2 solicitudes simultáneas sobre un equipo libre · persistencia tras recrear contenedores.

Uso (desde la raíz del repositorio):
    python tests/acceptance.py            # crea, prueba y elimina el proyecto de prueba
    python tests/acceptance.py --keep     # deja el proyecto de prueba levantado
Resultado: imprime cada comprobación y guarda el informe en tests/resultados/.
"""
import argparse
import hashlib
import concurrent.futures as cf
import datetime as dt
import json
import os
import platform
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT = "prestamos_test"
PORT = os.getenv("TEST_APP_PORT", "8099")
BASE = f"http://localhost:{PORT}"
RUN_ID = dt.datetime.now().strftime("%Y%m%d%H%M%S")   # identificador distinto por ejecución
ENV = {**os.environ, "APP_PORT": PORT, "COMPOSE_PROJECT_NAME": PROJECT}

log_lines, results = [], []


def log(msg=""):
    print(msg, flush=True)
    log_lines.append(msg)


def sh(*args, check=True, capture=True):
    cmd = ["docker", "compose", "-p", PROJECT, *args]
    p = subprocess.run(cmd, cwd=ROOT, env=ENV, text=True, encoding="utf-8",
                       capture_output=capture)
    if check and p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd)} -> {p.returncode}\n{p.stdout}\n{p.stderr}")
    return p


PG_USER = os.getenv("POSTGRES_USER", "prestamos_app")
PG_DB = os.getenv("POSTGRES_DB", "prestamos")
API_USER = os.getenv("API_DB_USER", "prestamos_api")


def psql(sql):
    p = sh("exec", "-T", "db", "psql", "-U", PG_USER, "-d", PG_DB,
           "-v", "ON_ERROR_STOP=1", "-At", "-c", sql)
    return p.stdout.strip()


TOKEN = {"valor": None}  # sesión del usuario admin (niveles de seguridad, sql/09_seguridad.sh)


def http(method, path, body=None, token="sesion"):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    tok = TOKEN["valor"] if token == "sesion" else token
    if tok:
        headers["Authorization"] = f"Bearer {tok}"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            raw = r.read().decode()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        return e.code, (json.loads(raw) if raw else None)


def check(name, cond, evidence=""):
    results.append((name, bool(cond)))
    log(f"[{'OK ' if cond else 'FALLA'}] {name}" + (f"  ->  {evidence}" if evidence else ""))


def wait_http(timeout=120):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            st, b = http("GET", "/health")
            if st == 200:
                return b
        except Exception:
            pass
        time.sleep(1)
    raise RuntimeError("La app no respondió /health a tiempo")


def counts():
    return psql("SELECT (SELECT count(*) FROM prestamo)||','||(SELECT count(*) FROM evento_prestamo)"
                "||','||(SELECT count(*) FROM equipo)")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--keep", action="store_true")
    args = ap.parse_args()
    t_start = time.time()
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, text=True,
                            capture_output=True).stdout.strip() or "sin-commit"
    branch = subprocess.run(["git", "branch", "--show-current"], cwd=ROOT, text=True,
                            capture_output=True).stdout.strip()
    log(f"# Prueba de aceptación · {dt.datetime.now().isoformat(timespec='seconds')}")
    dirty = subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, text=True,
                           capture_output=True).stdout.strip()
    log(f"rama={branch} commit={commit} run_id={RUN_ID} host={platform.node()} "
        f"python={platform.python_version()}")
    log(f"directorio={ROOT} arbol_git={'LIMPIO' if not dirty else 'CON CAMBIOS SIN COMMIT'}")
    log(subprocess.run(["docker", "version", "--format",
                        "docker client={{.Client.Version}} server={{.Server.Version}}"],
                       text=True, capture_output=True).stdout.strip())
    log(subprocess.run(["docker", "compose", "version"], text=True, capture_output=True).stdout.strip())

    log("\n## 1. Proyecto aislado con volumen nuevo")
    sh("down", "-v", "--remove-orphans", check=False)
    sh("up", "-d", "--build", "--wait", capture=True)
    ps = sh("ps", "--format", "{{.Service}}={{.State}}/{{.Health}} ports={{.Ports}}").stdout.strip()
    log(ps.replace("\n", " | "))
    published = {ln.split("=", 1)[0]: ("->" in ln) for ln in ps.splitlines()}
    check("Solo la app publica puerto (db sin puerto al host)",
          published.get("app") is True and published.get("db") is False, ps.replace("\n", " | "))

    log("\n## 2. Salud desde el cliente")
    h = wait_http()
    check("GET /health consulta PostgreSQL", h.get("status") == "ok" and "PostgreSQL" in h.get("version", ""),
          f"{h.get('version')} tablas={h.get('tablas')} vistas={h.get('vistas')}")

    log("\n## 2a. Niveles de seguridad (usuarios, roles y sesiones en la base)")
    nuevo = {"codigo_inventario": "SEC-1", "id_categoria": 1, "marca": "X", "modelo": "Y"}
    st, _ = http("POST", "/equipos", nuevo, token=None)
    check("Sin sesión no se puede escribir (401 PR401)", st == 401, st)
    st, pr = http("POST", "/sesion", {"nombre_usuario": "prestador1", "clave": "Prestador1!"}, token=None)
    check("prestador1 inicia sesión con nivel 1", st == 200 and pr.get("nivel") == 1 and len(pr.get("token", "")) == 64, st)
    st, _ = http("POST", "/equipos", nuevo, token=pr.get("token"))
    check("PRESTADOR no puede crear equipos (403 PR403)", st == 403, st)
    st, ad = http("POST", "/sesion", {"nombre_usuario": "admin", "clave": "Admin2026!"}, token=None)
    check("admin inicia sesión con nivel 2", st == 200 and ad.get("nivel") == 2, st)
    TOKEN["valor"] = ad.get("token")

    log("\n## 2b. Web servida por app (sin CDN)")

    def raw(path):
        with urllib.request.urlopen(BASE + path, timeout=15) as r:
            return r.status, r.headers, r.read()
    st, hd, body = raw("/")
    check("GET / devuelve la web Equipa con CSP estricta",
          st == 200 and b"Equipa" in body and "script-src 'self'" in (hd.get("Content-Security-Policy") or ""),
          f"{st} {hd.get('Content-Type')} csp={'sí' if hd.get('Content-Security-Policy') else 'no'}")
    externos = [u for u in ("https://", "http://") if u.encode() in body.replace(b"http://www.w3.org", b"")]
    check("La web no carga recursos externos (funciona sin internet)", not externos, externos or "solo rutas locales")
    st, hd, lib = raw("/vendor/three-0.180.0/three.module.min.js")
    check("Three.js 0.180.0 servido localmente con su SHA-256 registrado",
          st == 200 and hashlib.sha256(lib).hexdigest() == "e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6",
          f"{len(lib)} bytes")
    st, ev = http("GET", "/eventos/recientes?limite=3")
    check("GET /eventos/recientes (bitácora para la consola)", st == 200 and len(ev) == 3 and "usuario_bd" in ev[0],
          f"{st} {len(ev) if isinstance(ev, list) else ev}")

    log("\n## 3. Esquema y catálogo SQL")
    tablas = psql("SELECT string_agg(table_name, ',' ORDER BY table_name) FROM information_schema.tables"
                  " WHERE table_schema='public' AND table_type='BASE TABLE'")
    check("9 tablas", tablas == "categoria,equipo,estudiante,evento_prestamo,prestamo,programa,rol,sesion,usuario", tablas)
    funcs = psql("SELECT string_agg(proname||':'||prokind::text, ',' ORDER BY proname) FROM pg_proc"
                 " WHERE pronamespace='public'::regnamespace")
    check("6 funciones (negocio y seguridad) + 2 procedimientos (+2 funciones de trigger)",
          funcs == "fn_autenticar:f,fn_cerrar_sesion:f,fn_dias_atraso:f,fn_equipo_disponible:f,fn_iniciar_sesion:f,"
                   "fn_usuario_de_sesion:f,sp_devolver_equipo:p,sp_prestar_equipo:p,"
                   "trgfn_registrar_apertura:f,trgfn_registrar_devolucion:f", funcs)
    vistas = psql("SELECT string_agg(table_name, ',' ORDER BY table_name) FROM information_schema.views"
                  " WHERE table_schema='public'")
    check("2 vistas", vistas == "vw_catalogo_equipos,vw_prestamos_activos", vistas)
    trg = psql("SELECT string_agg(tgname, ',' ORDER BY tgname) FROM pg_trigger WHERE NOT tgisinternal")
    check("2 triggers", trg == "trg_prestamo_apertura,trg_prestamo_devolucion", trg)
    idx = psql("SELECT indexdef FROM pg_indexes WHERE indexname='ux_prestamo_equipo_abierto'")
    check("Índice único parcial de préstamo abierto", "WHERE (fecha_devolucion IS NULL)" in idx, idx)

    log("\n## 4. Seed")
    seed = psql("SELECT (SELECT count(*) FROM programa)||'/'||(SELECT count(*) FROM estudiante)||'/'||"
                "(SELECT count(*) FROM categoria)||'/'||(SELECT count(*) FROM equipo)||'/'||"
                "(SELECT count(*) FROM prestamo)||'/'||(SELECT count(*) FROM evento_prestamo)")
    check("Seed cargado (programa/estudiante/categoria/equipo/prestamo/evento)", seed == "5/8/5/10/6/9", seed)
    st, cat = http("GET", "/equipos?disponible=true")
    check("Existe equipo libre", st == 200 and len(cat) > 0, f"{len(cat)} disponibles")
    st, act = http("GET", "/prestamos/activos?solo_vencidos=true")
    check("Existe préstamo abierto vencido", st == 200 and any(a["dias_atraso"] > 0 for a in act),
          [(a["id_prestamo"], a["dias_atraso"]) for a in act])
    cerrados = psql("SELECT count(*) FROM prestamo WHERE fecha_devolucion IS NOT NULL")
    check("Existen préstamos cerrados", int(cerrados) >= 1, cerrados)
    st, rep = http("GET", "/reportes/catalogo")
    check("Reporte catálogo por categoría", st == 200 and len(rep) == 5, rep[0] if rep else rep)

    log("\n## 5. CRUD de equipos por HTTP")
    nuevo = {"codigo_inventario": f"TEST-{RUN_ID}", "id_categoria": 1, "marca": "Acer",
             "modelo": "Aspire 5", "numero_serie": f"SN-TEST-{RUN_ID}"}
    st, eq = http("POST", "/equipos", nuevo)
    check("POST /equipos -> 201", st == 201 and eq["disponible"] is True, f"{st} id={eq and eq.get('id_equipo')}")
    eid = eq["id_equipo"]
    st, b = http("POST", "/equipos", nuevo)
    check("POST código de inventario repetido -> 409", st == 409, b)
    st, b = http("GET", f"/equipos/{eid}")
    check("GET /equipos/{id} -> 200", st == 200 and b["codigo_inventario"] == nuevo["codigo_inventario"])
    st, b = http("PUT", f"/equipos/{eid}", {**nuevo, "modelo": "Aspire 7", "estado": "MANTENIMIENTO"})
    check("PUT /equipos/{id} -> 200 y disponible=false en mantenimiento",
          st == 200 and b["modelo"] == "Aspire 7" and b["disponible"] is False, f"{st} {b.get('estado')}")
    st, b = http("PUT", "/equipos/999999", nuevo)
    check("PUT equipo inexistente -> 404", st == 404, st)
    st, b = http("POST", "/equipos", {**nuevo, "codigo_inventario": f"TST2-{RUN_ID}", "numero_serie": None,
                                      "id_categoria": 9999})
    check("POST con categoría inexistente -> 422", st == 422, b)
    st, _ = http("DELETE", f"/equipos/{eid}")
    check("DELETE equipo nuevo sin historial -> 204", st == 204, st)
    st, _ = http("GET", f"/equipos/{eid}")
    check("GET equipo borrado -> 404", st == 404, st)

    log("\n## 6. Prestar -> rechazar duplicado -> devolver -> eventos")
    st, eq = http("POST", "/equipos", {**nuevo, "codigo_inventario": f"TFL-{RUN_ID}",
                                       "numero_serie": f"SN-TFL-{RUN_ID}"})
    eid = eq["id_equipo"]
    st, p = http("POST", "/prestamos", {"id_estudiante": 1, "id_equipo": eid, "dias": 2})
    check("POST /prestamos -> 201 (sp_prestar_equipo)", st == 201, f"{st} id_prestamo={p.get('id_prestamo')}")
    pid = p["id_prestamo"]
    st, b = http("GET", f"/equipos/{eid}")
    check("fn_equipo_disponible -> false tras prestar", b["disponible"] is False)
    st, b = http("POST", "/prestamos", {"id_estudiante": 2, "id_equipo": eid})
    check("Préstamo duplicado del mismo equipo -> 409", st == 409, b)
    st, b = http("POST", f"/prestamos/{pid}/devolucion", {"observacion": "prueba"})
    check("POST /prestamos/{id}/devolucion -> 200 (sp_devolver_equipo)",
          st == 200 and b["fecha_devolucion"] is not None, f"{st} atraso={b.get('dias_atraso')}")
    st, b = http("POST", f"/prestamos/{pid}/devolucion")
    check("Segunda devolución -> 409", st == 409, b)
    st, ev = http("GET", f"/prestamos/{pid}/eventos")
    check("Eventos = APERTURA, DEVOLUCION (una vez cada uno)",
          st == 200 and [e["tipo"] for e in ev] == ["APERTURA", "DEVOLUCION"], [e["tipo"] for e in ev])
    st, hist = http("GET", f"/equipos/{eid}/historial")
    check("GET /equipos/{id}/historial", st == 200 and len(hist) == 2, len(hist))
    st, b = http("GET", "/prestamos/3?fecha_corte=2000-01-01")
    st2, b2 = http("GET", "/prestamos/3")
    check("fn_dias_atraso con fecha de corte (pasada=0, hoy>0)",
          b["dias_atraso"] == 0 and b2["dias_atraso"] > 0, f"{b['dias_atraso']} / {b2['dias_atraso']}")
    st, b = http("DELETE", f"/equipos/{eid}")
    st2, _ = http("GET", f"/equipos/{eid}")
    check("DELETE equipo con historial -> 409 y el equipo se conserva", st == 409 and st2 == 200, b)
    st, b = http("GET", "/prestamos/999999/eventos")
    check("Préstamo inexistente -> 404", st == 404, st)

    log("\n## 7. Operaciones fallidas no cambian datos")
    antes = counts()
    r1 = http("POST", "/prestamos", {"id_estudiante": 8, "id_equipo": eid})[0]       # estudiante inactivo
    r2 = http("POST", "/prestamos", {"id_estudiante": 1, "id_equipo": 999999})[0]    # equipo inexistente
    r3 = http("POST", "/prestamos", {"id_estudiante": 1, "id_equipo": 5})[0]         # equipo en mantenimiento
    r4 = http("POST", "/prestamos", {"id_estudiante": 1, "id_equipo": eid, "dias": 99})[0]  # días > máximo
    despues = counts()
    check("Rechazos 422/404/422/422 y conteos (prestamo,evento,equipo) idénticos",
          (r1, r2, r3, r4) == (422, 404, 422, 422) and antes == despues, f"{(r1, r2, r3, r4)} {antes} -> {despues}")
    rb = psql(f"BEGIN; CALL sp_prestar_equipo(1, {eid}, 1, 'rollback', NULL); "
              f"SELECT 'dentro:'||(SELECT count(*) FROM evento_prestamo); ROLLBACK;")
    tras = counts()
    check("CALL dentro de BEGIN…ROLLBACK revierte préstamo y su evento", tras == antes,
          f"{[ln for ln in rb.splitlines() if ln.startswith('dentro:')]} antes={antes} después={tras}")
    idx_err = sh("exec", "-T", "db", "psql", "-U", PG_USER, "-d", PG_DB, "-At", "-c",
                 "BEGIN; UPDATE equipo SET estado='ACTIVO' WHERE id_equipo=3;"
                 " INSERT INTO prestamo (id_estudiante,id_equipo,fecha_limite) VALUES (1,3,now()+interval '1 day');"
                 " ROLLBACK;", check=False)
    check("INSERT directo de un 2.º préstamo abierto lo rechaza el índice único parcial",
          "ux_prestamo_equipo_abierto" in idx_err.stderr, idx_err.stderr.strip().splitlines()[0] if idx_err.stderr else "")

    log("\n## 7b. Seguridad y auditoría")
    rol = psql(f"SELECT rolsuper FROM pg_roles WHERE rolname = '{API_USER}'")
    usr = psql(f"SELECT string_agg(DISTINCT usuario_bd, ',') FROM evento_prestamo WHERE id_prestamo = {pid}")
    check("La API se conecta con un rol sin superusuario y queda en usuario_bd",
          rol == "f" and usr == API_USER, f"rolsuper={rol} usuario_bd={usr}")
    den = sh("exec", "-T", "-e", f"PGPASSWORD={os.getenv('API_DB_PASSWORD', 'api_demo_cambiar')}", "db",
             "psql", "-h", "127.0.0.1", "-U", API_USER, "-d", PG_DB, "-At", "-c",
             f"DELETE FROM evento_prestamo WHERE id_prestamo = {pid}", check=False)
    check("El rol de la API no puede borrar la bitácora", "permission denied" in den.stderr,
          den.stderr.strip().splitlines()[0] if den.stderr else den.stdout)
    ins = psql("BEGIN; INSERT INTO prestamo (id_estudiante, id_equipo, fecha_prestamo, fecha_limite, fecha_devolucion)"
               " VALUES (1, 7, now() - interval '3 days', now() - interval '1 day', now());"
               " SELECT 'eventos:' || string_agg(tipo, ',' ORDER BY tipo) FROM evento_prestamo"
               " WHERE id_prestamo = currval('prestamo_id_prestamo_seq'); ROLLBACK;")
    linea = next((ln for ln in ins.splitlines() if ln.startswith("eventos:")), ins)
    check("INSERT de un préstamo ya cerrado registra APERTURA y DEVOLUCION",
          linea == "eventos:APERTURA,DEVOLUCION", linea)
    st1, _ = http("POST", "/prestamos", {"id_estudiante": 1, "id_equipo": 3000000000})
    st2, _ = http("POST", "/prestamos/3000000000/devolucion")
    check("IDs fuera del rango INTEGER -> 422 (no 500)", (st1, st2) == (422, 422), (st1, st2))
    st, act = http("GET", "/prestamos/activos")
    check("vencido coincide con dias_atraso > 0 en todos los préstamos activos",
          st == 200 and all(a["vencido"] == (a["dias_atraso"] > 0) for a in act), f"{len(act)} activos")

    log("\n## 8. Concurrencia: 2 solicitudes simultáneas sobre un equipo libre")
    for ronda in range(1, 4):
        st, eqc = http("POST", "/equipos", {**nuevo, "codigo_inventario": f"TCC{ronda}-{RUN_ID}",
                                            "numero_serie": f"SN-TCC{ronda}-{RUN_ID}"})
        cid = eqc["id_equipo"]
        with cf.ThreadPoolExecutor(max_workers=2) as ex:
            futs = [ex.submit(http, "POST", "/prestamos", {"id_estudiante": s, "id_equipo": cid})
                    for s in (1, 2)]
            codes = sorted(f.result()[0] for f in futs)
        abiertos = psql(f"SELECT count(*) FROM prestamo WHERE id_equipo={cid} AND fecha_devolucion IS NULL")
        check(f"Ronda {ronda}: respuestas {codes}, un solo préstamo abierto",
              codes == [201, 409] and abiertos == "1", f"abiertos={abiertos}")
    st, eqc = http("POST", "/equipos", {**nuevo, "codigo_inventario": f"TCX-{RUN_ID}",
                                        "numero_serie": f"SN-TCX-{RUN_ID}"})
    cid = eqc["id_equipo"]
    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        codes = sorted(f.result()[0] for f in [ex.submit(http, "POST", "/prestamos",
                                                         {"id_estudiante": 1 + i % 7, "id_equipo": cid})
                                               for i in range(10)])
    abiertos = psql(f"SELECT count(*) FROM prestamo WHERE id_equipo={cid} AND fecha_devolucion IS NULL")
    check("10 solicitudes simultáneas: una 201, nueve 409, un préstamo abierto",
          codes.count(201) == 1 and codes.count(409) == 9 and abiertos == "1", f"{codes} abiertos={abiertos}")

    log("\n## 9. Persistencia: recrear ambos contenedores conservando el volumen")
    marca = f"PERS-{RUN_ID}"
    st, eqp = http("POST", "/equipos", {**nuevo, "codigo_inventario": marca, "numero_serie": f"SN-{marca}"})
    pid_ = eqp["id_equipo"]
    ids_antes = sh("ps", "-q").stdout.split()
    sh("down")                                   # sin -v: se conserva el volumen
    sh("up", "-d", "--force-recreate", "--wait")
    ids_despues = sh("ps", "-q").stdout.split()
    wait_http()
    st, b = http("GET", f"/equipos/{pid_}")
    check("Contenedores nuevos y el equipo creado antes sigue disponible por HTTP",
          set(ids_antes).isdisjoint(ids_despues) and st == 200 and b["codigo_inventario"] == marca,
          f"{st} {b.get('codigo_inventario') if isinstance(b, dict) else b}")

    ok = sum(1 for _, r in results if r)
    log(f"\n## Resumen: {ok}/{len(results)} comprobaciones OK · {time.time() - t_start:.0f} s")
    if not args.keep:
        sh("down", "-v")
        log("Proyecto de prueba eliminado (docker compose -p prestamos_test down -v).")
    os.makedirs(os.path.join(ROOT, "tests", "resultados"), exist_ok=True)
    out = os.path.join(ROOT, "tests", "resultados", f"aceptacion_{RUN_ID}.md")
    with open(out, "w", encoding="utf-8") as f:
        f.write("\n".join(log_lines) + "\n")
    print(f"Informe: {out}")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # deja constancia del fallo
        log(f"\nERROR: {exc}")
        sys.exit(2)
