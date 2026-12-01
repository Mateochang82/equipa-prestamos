"""Diagrama entidad-relación completo (9 tablas, con usuarios y seguridad) leído de la base en vivo.

Lee columnas y restricciones del contenedor db (docker compose) y dibuja docs/diagrama_er_completo.png.
Uso, con los contenedores arriba y matplotlib instalado (docs/requirements.txt):
    python docs/diagrama_er_completo.py
"""
import json
import os
import subprocess

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
NAVY, AZUL, ORANGE, GREY, VERDE = "#0D1424", "#2F54EB", "#E79B10", "#6B768C", "#1E9E6A"
TABLAS = ["programa", "estudiante", "categoria", "equipo", "prestamo", "evento_prestamo", "usuario", "rol", "sesion"]
SEGURIDAD = {"usuario", "rol", "sesion"}

SQL = """
SELECT json_build_object(
  'columnas', (SELECT json_agg(json_build_object('tabla', c.relname, 'columna', a.attname,
                 'tipo', upper(format_type(a.atttypid, a.atttypmod)), 'nulo', NOT a.attnotnull) ORDER BY c.relname, a.attnum)
               FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
               WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped),
  'restricciones', (SELECT json_agg(json_build_object('tabla', c.relname, 'tipo', k.contype,
                 'columnas', (SELECT array_agg(a.attname) FROM unnest(k.conkey) n JOIN pg_attribute a
                              ON a.attrelid = k.conrelid AND a.attnum = n)))
               FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
               WHERE c.relnamespace = 'public'::regnamespace AND k.contype IN ('p', 'f', 'u')))
"""


def catalogo():
    out = subprocess.run(["docker", "compose", "exec", "-T", "db", "psql", "-U", os.getenv("POSTGRES_USER", "prestamos_app"),
                          "-d", os.getenv("POSTGRES_DB", "prestamos"), "-At", "-c", SQL],
                         cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout
    return json.loads(out)


def tipo_corto(t):
    return (t.replace("CHARACTER VARYING", "VARCHAR").replace("TIMESTAMP WITH TIME ZONE", "TIMESTAMPTZ")
             .replace("INTEGER", "INTEGER").replace("SMALLINT", "SMALLINT"))


def main():
    cat = catalogo()
    cols = {}
    for c in cat["columnas"]:
        cols.setdefault(c["tabla"], []).append(c)
    falt = set(TABLAS) - set(cols)
    assert not falt, f"Faltan tablas en la base: {falt}"
    claves = {}
    for r in cat["restricciones"]:
        etiqueta = {"p": "PK", "f": "FK", "u": "UK"}[r["tipo"]]
        if r["tipo"] == "u" and len(r["columnas"]) > 1:
            continue
        for col in r["columnas"]:
            claves.setdefault(f"{r['tabla']}.{col}", []).append(etiqueta)

    W, H = 200, 142
    fig = plt.figure(figsize=(10.5, 7.45), dpi=200)
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(0, H); ax.axis("off")
    RH, HH, BW = 3.15, 4.4, 40
    pos = {"programa": (2, 136), "estudiante": (2, 108), "categoria": (158, 136), "equipo": (158, 108),
           "prestamo": (80, 124), "evento_prestamo": (80, 82), "usuario": (2, 66), "rol": (2, 23), "sesion": (80, 42)}
    boxes = {}
    for t, (x, ytop) in pos.items():
        filas = cols[t]; h = HH + len(filas) * RH
        boxes[t] = (x, ytop - h, BW, h)
        cab = AZUL if t in SEGURIDAD else NAVY
        ax.add_patch(FancyBboxPatch((x, ytop - h), BW, h, boxstyle="round,pad=0,rounding_size=0.9", fc="white", ec=cab, lw=1))
        ax.add_patch(FancyBboxPatch((x, ytop - HH), BW, HH, boxstyle="round,pad=0,rounding_size=0.9", fc=cab, ec=cab, lw=1))
        ax.text(x + BW / 2, ytop - HH / 2, t, ha="center", va="center", color="white", fontsize=8, weight="bold")
        for i, c in enumerate(filas):
            y = ytop - HH - (i + 0.5) * RH
            k = ",".join(claves.get(f"{t}.{c['columna']}", []))
            color = ORANGE if "PK" in k else (AZUL if "FK" in k else NAVY)
            ax.text(x + 1, y, k, ha="left", va="center", fontsize=5, color=color, weight="bold")
            ax.text(x + 8, y, c["columna"], ha="left", va="center", fontsize=6, color=NAVY,
                    weight="normal" if c["nulo"] else "bold")
            ax.text(x + BW - 1, y, tipo_corto(c["tipo"]), ha="right", va="center", fontsize=5, color=GREY)

    def line(pts, c1, p1, c2, p2, etiqueta, pe, color=GREY):
        xs, ys = zip(*pts)
        ax.plot(xs, ys, color=color, lw=1, zorder=0)
        ax.text(*p1, c1, fontsize=6.3, color=ORANGE, weight="bold", ha="center", va="center")
        ax.text(*p2, c2, fontsize=6.3, color=ORANGE, weight="bold", ha="center", va="center")
        ax.text(*pe, etiqueta, fontsize=5.8, color=GREY, style="italic", ha="center", va="center",
                bbox=dict(fc="white", ec="none", pad=0.5))

    b = boxes
    top = lambda t: b[t][1] + b[t][3]  # noqa: E731
    bot = lambda t: b[t][1]  # noqa: E731
    # programa 1 — 0..N estudiante
    line([(22, bot("programa")), (22, top("estudiante"))], "1", (24.5, bot("programa") - 2), "0..N",
         (26, top("estudiante") + 2), "pertenece a", (22, (bot("programa") + top("estudiante")) / 2))
    # categoria 1 — 0..N equipo
    line([(178, bot("categoria")), (178, top("equipo"))], "1", (180.5, bot("categoria") - 2), "0..N",
         (182, top("equipo") + 2), "clasifica", (178, (bot("categoria") + top("equipo")) / 2))
    # estudiante 1 — 0..N prestamo
    ye, yp = top("estudiante") - 14, top("prestamo") - 10
    line([(42, ye), (56, ye), (56, yp), (80, yp)], "1", (44.5, ye + 2), "0..N", (76, yp + 2), "solicita", (56, (ye + yp) / 2))
    # equipo 1 — 0..N prestamo
    yq = top("equipo") - 14
    line([(158, yq), (140, yq), (140, yp), (120, yp)], "1", (155.5, yq + 2), "0..N", (124, yp + 2), "se presta en", (140, (yq + yp) / 2))
    # prestamo 1 — 1..2 evento_prestamo
    line([(100, bot("prestamo")), (100, top("evento_prestamo"))], "1", (102.5, bot("prestamo") - 2), "1..2",
         (104, top("evento_prestamo") + 2), "registra", (100, (bot("prestamo") + top("evento_prestamo")) / 2))
    # usuario 0..1 — 0..N prestamo (prestamo.id_usuario admite nulo)
    yu, yp2 = top("usuario") - 12, bot("prestamo") + 4
    line([(42, yu), (66, yu), (66, yp2), (80, yp2)], "0..1", (46, yu + 2), "0..N", (76, yp2 + 2),
         "registra el préstamo", (66, (yu + yp2) / 2 - 6), AZUL)
    # rol 1 — 0..N usuario
    line([(22, top("rol")), (22, bot("usuario"))], "1", (24.5, top("rol") + 2), "0..N", (26, bot("usuario") - 2),
         "define el nivel", (22, (top("rol") + bot("usuario")) / 2), AZUL)
    # usuario 1 — 0..N sesion
    ys = top("sesion") - 8
    line([(42, ys), (80, ys)], "1", (44.5, ys + 2), "0..N", (76, ys + 2), "abre", (61, ys), AZUL)

    # Recuadro de seguridad (columna derecha, abajo)
    nx, ny = 132, 60
    notas = ["Seguridad (tablas en azul)",
             "rol: PRESTADOR = nivel 1, ADMIN = nivel 2",
             "usuario.clave_hash: bcrypt (pgcrypto, esquema seguridad)",
             "sesion.token_hash: SHA-256 del token; vence en 8 h",
             "fn_usuario_de_sesion(token, nivel) → 401 / 403",
             "La API no puede leer clave_hash ni la tabla sesion"]
    ax.add_patch(FancyBboxPatch((nx, ny - 31), 66, 33, boxstyle="round,pad=0,rounding_size=1", fc="#EEF2FF", ec=AZUL, lw=0.8))
    for i, n in enumerate(notas):
        ax.text(nx + 2, ny - 2.5 - i * 5, n, fontsize=6.4 if i == 0 else 5.8, color=AZUL if i == 0 else NAVY,
                weight="bold" if i == 0 else "normal", va="center")

    ax.text(2, 4.6, "PK clave primaria · FK clave foránea · UK clave alternativa (UNIQUE) · negrita = NOT NULL · "
            "base prestamos, PostgreSQL 16.6", fontsize=5.8, color=GREY)
    ax.text(2, 1.6, "Índice único parcial ux_prestamo_equipo_abierto (id_equipo) WHERE fecha_devolucion IS NULL "
            "→ máximo un préstamo abierto por equipo", fontsize=5.8, color=AZUL, weight="bold")
    destino = os.path.join(HERE, "diagrama_er_completo.png")
    fig.savefig(destino, dpi=200); plt.close(fig)
    print("escrito", destino)


if __name__ == "__main__":
    main()
