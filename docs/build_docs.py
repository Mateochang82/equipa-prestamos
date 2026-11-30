"""Genera docs/diagrama_er.png, docs/arquitectura.png, docs/informe.pdf y docs/presentacion.pptx.

Reproducible sin instalar nada en el equipo (desde la raíz del repo):
  docker run --rm -v "${PWD}:/w" -w /w python:3.12-slim sh -c "pip install -q -r docs/requirements.txt && python docs/build_docs.py"
Entradas: docs/catalogo_bd.json (exportado de la BD real), docs/contenido.py, docs/meta.json y
el último informe de tests/resultados/.
"""
import glob
import json
import os
import re
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import contenido as C  # noqa: E402

CAT = json.load(open(os.path.join(HERE, "catalogo_bd.json"), encoding="utf-8"))
META = json.load(open(os.path.join(HERE, "meta.json"), encoding="utf-8"))

NAVY, TEAL, ORANGE, GREY, LIGHT = "#1B2A41", "#0F7C80", "#D9822B", "#5C6773", "#EEF3F6"

# ------------------------------------------------------------------ catálogo
cols = {}
for c in CAT["columnas"]:
    cols.setdefault(c["tabla"], []).append(c)
assert set(cols) == set(C.TABLAS_ORDEN), f"Tablas del catálogo {set(cols)} != documentadas"
faltan = [f"{c['tabla']}.{c['columna']}" for c in CAT["columnas"]
          if f"{c['tabla']}.{c['columna']}" not in C.DESCRIPCIONES]
assert not faltan, f"Columnas sin descripción: {faltan}"
sobran = set(C.DESCRIPCIONES) - {f"{c['tabla']}.{c['columna']}" for c in CAT["columnas"]}
assert not sobran, f"Descripciones de columnas que no existen: {sobran}"

pk, fk, uk = set(), {}, set()
for r in CAT["restricciones"]:
    m = re.match(r"(?:PRIMARY KEY|UNIQUE|FOREIGN KEY) \(([^)]*)\)", r["definicion"])
    if not m:
        continue
    campos = [x.strip() for x in m.group(1).split(",")]
    for f in campos:
        key = f"{r['tabla']}.{f}"
        if r["tipo"] == "p":
            pk.add(key)
        elif r["tipo"] == "u" and len(campos) == 1:
            uk.add(key)
        elif r["tipo"] == "f":
            fk[key] = re.search(r"REFERENCES (\w+)", r["definicion"]).group(1)


def claves(t, c):
    k = f"{t}.{c}"
    out = []
    if k in pk:
        out.append("PK")
    if k in fk:
        out.append("FK")
    if k in uk:
        out.append("UK")
    return ",".join(out)


def resumen_pruebas():
    files = sorted(glob.glob(os.path.join(ROOT, "tests", "resultados", "aceptacion_*.md")))
    if not files:
        return None, None
    txt = open(files[-1], encoding="utf-8").read()
    res = re.search(r"## Resumen: (.*)", txt)
    head = re.search(r"rama=(\S+) commit=(\S+) run_id=(\S+)", txt)
    return (res.group(1) if res else None), (head.groups() if head else None)


PRUEBAS, PRUEBAS_META = resumen_pruebas()

# ------------------------------------------------------------------ diagrama ER
def diagrama_er(path):
    W, H = 140, 86
    fig = plt.figure(figsize=(7.3, 4.5), dpi=220)
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(0, H); ax.axis("off")
    RH, HH, BW = 3.15, 4.2, 37
    pos = {"programa": (2, 83), "estudiante": (2, 52), "categoria": (101, 83), "equipo": (101, 52),
           "prestamo": (51.5, 66), "evento_prestamo": (51.5, 29)}
    boxes = {}
    for t, (x, ytop) in pos.items():
        n = len(cols[t]); h = HH + n * RH
        boxes[t] = (x, ytop - h, BW, h)
        ax.add_patch(FancyBboxPatch((x, ytop - h), BW, h, boxstyle="round,pad=0,rounding_size=0.8",
                                    fc="white", ec=NAVY, lw=0.9))
        ax.add_patch(FancyBboxPatch((x, ytop - HH), BW, HH, boxstyle="round,pad=0,rounding_size=0.8",
                                    fc=NAVY, ec=NAVY, lw=0.9))
        ax.text(x + BW / 2, ytop - HH / 2, t, ha="center", va="center", color="white", fontsize=6.8,
                weight="bold")
        for i, c in enumerate(cols[t]):
            y = ytop - HH - (i + 0.5) * RH
            k = claves(t, c["columna"])
            color = ORANGE if "PK" in k else (TEAL if "FK" in k else NAVY)
            ax.text(x + 1, y, k, ha="left", va="center", fontsize=4.6, color=color, weight="bold")
            ax.text(x + 7.2, y, c["columna"], ha="left", va="center", fontsize=5.3, color=NAVY,
                    weight="bold" if not c["nulo"] else "normal")
            ax.text(x + BW - 1, y, c["tipo"].replace("VARCHAR", "VARCHAR"), ha="right", va="center",
                    fontsize=4.5, color=GREY)

    def edge(a, b):
        xa, ya, wa, ha_ = boxes[a]; xb, yb, wb, hb = boxes[b]
        return (xa, ya, wa, ha_), (xb, yb, wb, hb)

    def line(pts, l1, p1, l2, p2, label, lp):
        xs, ys = zip(*pts)
        ax.plot(xs, ys, color=GREY, lw=0.9, zorder=0)
        ax.text(*p1, l1, fontsize=5.6, color=ORANGE, weight="bold", ha="center", va="center")
        ax.text(*p2, l2, fontsize=5.6, color=ORANGE, weight="bold", ha="center", va="center")
        ax.text(*lp, label, fontsize=5, color=GREY, style="italic", ha="center", va="center",
                bbox=dict(fc="white", ec="none", pad=0.4))

    xp, yp, wp, hp = boxes["programa"]; xe, ye, we, he = boxes["estudiante"]
    line([(xp + 18, yp), (xe + 18, ye + he)], "1", (xp + 21, yp - 1.6), "0..N", (xe + 22.5, ye + he + 1.6),
         "pertenece a", (xp + 18, (yp + ye + he) / 2))
    xc, yc, wc, hc = boxes["categoria"]; xq, yq, wq, hq = boxes["equipo"]
    line([(xc + 18, yc), (xq + 18, yq + hq)], "1", (xc + 21, yc - 1.6), "0..N", (xq + 22.5, yq + hq + 1.6),
         "clasifica", (xc + 18, (yc + yq + hq) / 2))
    xr, yr, wr, hr = boxes["prestamo"]
    ys = ye + he - 18
    line([(xe + we, ys), (45, ys), (45, yr + hr - 12), (xr, yr + hr - 12)], "1", (xe + we + 2, ys + 1.8),
         "0..N", (xr - 3.2, yr + hr - 10.2), "solicita", (45, (ys + yr + hr - 12) / 2))
    yq2 = yq + hq - 18
    line([(xq, yq2), (95, yq2), (95, yr + hr - 12), (xr + wr, yr + hr - 12)], "1", (xq - 2, yq2 + 1.8),
         "0..N", (xr + wr + 3.2, yr + hr - 10.2), "se presta en", (95, (yq2 + yr + hr - 12) / 2))
    xv, yv, wv, hv = boxes["evento_prestamo"]
    line([(xr + 18, yr), (xv + 18, yv + hv)], "1", (xr + 20.5, yr - 1.6), "1..2", (xv + 21, yv + hv + 1.6),
         "registra", (xr + 18, (yr + yv + hv) / 2))
    ax.text(2, 4.5, "PK clave primaria · FK clave foránea · UK clave alternativa (UNIQUE) · negrita = NOT NULL",
            fontsize=4.9, color=GREY)
    ax.text(2, 1.5, "Índice único parcial ux_prestamo_equipo_abierto (id_equipo) WHERE fecha_devolucion IS NULL "
            "→ máximo un préstamo abierto por equipo", fontsize=4.9, color=TEAL, weight="bold")
    fig.savefig(path, dpi=220); plt.close(fig)


# ------------------------------------------------------------------ arquitectura
def arquitectura(path):
    fig = plt.figure(figsize=(7.3, 2.9), dpi=220)
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, 146); ax.set_ylim(0, 58); ax.axis("off")

    def box(x, y, w, h, title, lines, fc, tc="white"):
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=1.5", fc=fc, ec=NAVY, lw=0.9))
        ax.text(x + w / 2, y + h - 3.2, title, ha="center", va="center", fontsize=7, weight="bold", color=tc)
        for i, l in enumerate(lines):
            ax.text(x + w / 2, y + h - 8 - i * 3.6, l, ha="center", va="center", fontsize=5.2, color=tc)

    box(2, 18, 24, 24, "Cliente", ["Navegador /docs", "PowerShell / curl", "tests/acceptance.py"], LIGHT, NAVY)
    ax.add_patch(FancyBboxPatch((34, 3), 108, 52, boxstyle="round,pad=0,rounding_size=2", fc="#F7F9FA",
                                ec=TEAL, lw=1, ls="--"))
    ax.text(37, 51.5, "Docker Compose · red interna «backend»", fontsize=6.3, color=TEAL, weight="bold")
    box(40, 16, 36, 28, "app", ["python:3.12-slim", "FastAPI 0.115 + uvicorn", "psycopg 3.2 (parametrizado)",
                                "healthcheck GET /health"], TEAL)
    box(92, 16, 44, 28, "db", ["postgres:16.6-alpine", "tablas · funciones · procedimientos", "vistas · triggers · seed",
                               "rol API: prestamos_api"], NAVY)
    ax.annotate("", xy=(40, 30), xytext=(26, 30), arrowprops=dict(arrowstyle="-|>", color=ORANGE, lw=1.3))
    ax.text(33, 32, "HTTP :8000", fontsize=5.2, ha="center", color=ORANGE, weight="bold")
    ax.text(14, 14.5, "único puerto publicado\nen el host", fontsize=4.8, ha="center", color=ORANGE)
    ax.annotate("", xy=(92, 30), xytext=(76, 30), arrowprops=dict(arrowstyle="-|>", color=GREY, lw=1.3))
    ax.text(84, 33, "host db:5432\nSQL / CALL", fontsize=5, ha="center", color=GREY)
    ax.add_patch(FancyBboxPatch((96, 5), 36, 7, boxstyle="round,pad=0,rounding_size=1", fc=LIGHT, ec=NAVY, lw=0.8))
    ax.text(114, 8.5, "volumen pgdata → /var/lib/postgresql/data", fontsize=5, ha="center", color=NAVY)
    ax.plot([114, 114], [12, 16], color=NAVY, lw=0.9)
    ax.add_patch(FancyBboxPatch((40, 5), 36, 7, boxstyle="round,pad=0,rounding_size=1", fc=LIGHT, ec=NAVY, lw=0.8))
    ax.text(58, 8.5, "./sql/01…07 → docker-entrypoint-initdb.d", fontsize=5, ha="center", color=NAVY)
    ax.annotate("", xy=(96, 20), xytext=(76, 10), arrowprops=dict(arrowstyle="-|>", color=GREY, lw=0.7, ls=":"))
    ax.text(84, 46.5, "depends_on: db service_healthy", fontsize=5, ha="center", color=GREY, style="italic")
    fig.savefig(path, dpi=220); plt.close(fig)


# ------------------------------------------------------------------ PDF
def informe(path, er_png, arq_png):
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_JUSTIFY
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import (Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table,
                                    TableStyle, KeepTogether)

    fdir = os.path.join(matplotlib.get_data_path(), "fonts", "ttf")
    pdfmetrics.registerFont(TTFont("DV", os.path.join(fdir, "DejaVuSans.ttf")))
    pdfmetrics.registerFont(TTFont("DVB", os.path.join(fdir, "DejaVuSans-Bold.ttf")))
    pdfmetrics.registerFont(TTFont("DVI", os.path.join(fdir, "DejaVuSans-Oblique.ttf")))
    from reportlab.pdfbase.pdfmetrics import registerFontFamily
    registerFontFamily("DV", normal="DV", bold="DVB", italic="DVI", boldItalic="DVB")

    nav, teal = colors.HexColor(NAVY), colors.HexColor(TEAL)
    body = ParagraphStyle("b", fontName="DV", fontSize=8.3, leading=10.6, alignment=TA_JUSTIFY, textColor=nav)
    small = ParagraphStyle("s", parent=body, fontSize=6.9, leading=8.3, alignment=0)
    tiny = ParagraphStyle("t", parent=body, fontSize=6.4, leading=7.6, alignment=0)
    h1 = ParagraphStyle("h1", fontName="DVB", fontSize=11.5, leading=14, textColor=teal, spaceBefore=4, spaceAfter=3)
    h2 = ParagraphStyle("h2", fontName="DVB", fontSize=9, leading=11, textColor=nav, spaceBefore=3, spaceAfter=2)
    tit = ParagraphStyle("tt", fontName="DVB", fontSize=17, leading=20, textColor=nav)
    sub = ParagraphStyle("st", fontName="DV", fontSize=8.6, leading=11, textColor=colors.HexColor(GREY))

    def tabla(data, widths, style=small, header=True):
        rows = [[Paragraph(str(c), ParagraphStyle("hd", parent=style, fontName="DVB", textColor=colors.white))
                 if (header and i == 0) else Paragraph(str(c), style) for c in r] for i, r in enumerate(data)]
        t = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
        st = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#C5CED6")),
              ("TOPPADDING", (0, 0), (-1, -1), 1.4), ("BOTTOMPADDING", (0, 0), (-1, -1), 1.4),
              ("LEFTPADDING", (0, 0), (-1, -1), 2.5), ("RIGHTPADDING", (0, 0), (-1, -1), 2.5)]
        if header:
            st.append(("BACKGROUND", (0, 0), (-1, 0), nav))
        for i in range(1 if header else 0, len(rows)):
            if i % 2 == 0:
                st.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#F4F7F9")))
        t.setStyle(TableStyle(st))
        return t

    def pie(canvas, doc):
        canvas.saveState()
        canvas.setFont("DV", 6.5); canvas.setFillColor(colors.HexColor(GREY))
        canvas.drawString(1.5 * cm, 0.9 * cm, f"{C.TITULO} · Bases de Datos 2424 · Uninorte")
        canvas.drawRightString(letter[0] - 1.5 * cm, 0.9 * cm, f"Página {doc.page}")
        canvas.restoreState()

    doc = SimpleDocTemplate(path, pagesize=letter, leftMargin=1.5 * cm, rightMargin=1.5 * cm,
                            topMargin=1.3 * cm, bottomMargin=1.4 * cm, title=f"Informe · {C.TITULO}",
                            author="Equipo del proyecto final BD 2424")
    W = letter[0] - 3 * cm
    s = []
    # ---------- Página 1
    s += [Paragraph(C.TITULO, tit), Paragraph(C.SUBTITULO + " · " + C.FECHA, sub),
          Paragraph(f"{C.INTEGRANTES} · Repositorio: {META['repo']} · rama <b>{META['rama']}</b>", sub),
          Spacer(1, 6)]
    s += [Paragraph("1. Problema y alcance", h1), Paragraph(C.PROBLEMA, body), Spacer(1, 3),
          Paragraph("Reglas de negocio y alcance", h2)]
    s += [Paragraph("• " + a, body) for a in C.ALCANCE]
    s += [Paragraph("Cumplimiento de los requisitos mínimos de la guía", h2)]
    req = [["Requisito de la guía", "Implementación", "Evidencia"],
           ["Modelo ≥ 6 tablas en 3FN", "6 tablas, PK/FK/UK, CHECK, índice parcial", "sql/01_schema.sql · sección 2 y 3"],
           ["Contenedor app + contenedor BD", "docker-compose.yml: app (FastAPI) y db (PostgreSQL 16), red backend, volumen pgdata", "sección 4"],
           ["API REST con CRUD que usa la lógica de la BD", "CRUD de /equipos; /prestamos llama a procedimientos y lee vistas", "app/src/main.py"],
           ["≥ 2 funciones", "fn_equipo_disponible, fn_dias_atraso", "sql/02_functions.sql"],
           ["≥ 2 procedimientos con transacción", "sp_prestar_equipo, sp_devolver_equipo (CREATE PROCEDURE / CALL)", "sql/03_procedures.sql"],
           ["≥ 2 vistas (1 multitabla)", "vw_catalogo_equipos (2 tablas), vw_prestamos_activos (5 tablas)", "sql/04_views.sql"],
           ["≥ 2 triggers justificados", "trg_prestamo_apertura, trg_prestamo_devolucion (auditoría + regla)", "sql/05_triggers.sql"],
           ["Seed representativo", "5 programas, 8 estudiantes (1 inactivo), 5 categorías, 10 equipos y 6 préstamos (abiertos al día, vencidos y cerrados)", "sql/06_seed.sql"],
           ["Repositorio y README", "Instrucciones desde un clon limpio, la demo y las pruebas", "README.md"]]
    s += [tabla(req, [W * 0.27, W * 0.47, W * 0.26])]
    if PRUEBAS:
        r, c_, run = PRUEBAS_META
        s += [Spacer(1, 4), Paragraph(
            f"<b>Pruebas de aceptación:</b> {PRUEBAS}. Se ejecutaron en un proyecto Compose aislado con volumen "
            f"nuevo (rama {r}, commit {c_}, ejecución {run}). Comprueban CRUD, préstamo, duplicado (409), "
            "devolución, eventos, rollback, dos solicitudes simultáneas y persistencia tras recrear los contenedores. "
            "El detalle está en tests/resultados/.", body)]
    s += [PageBreak()]
    # ---------- Página 2
    s += [Paragraph("2. Modelo entidad-relación y normalización", h1),
          Image(er_png, width=W, height=W * 4.5 / 7.3), Spacer(1, 3),
          Paragraph("Cardinalidades", h2),
          tabla([["Relación", "Card.", "Lectura"]] + [[f"{a} → {b}", c, d] for a, b, c, d in C.RELACIONES],
                [W * 0.27, W * 0.1, W * 0.63]),
          Paragraph("Normalización hasta 3FN", h2)]
    s += [Paragraph(f"<b>{n}.</b> {t}", body) for n, t in C.NORMALIZACION]
    s += [PageBreak()]
    # ---------- Página 3
    s += [Paragraph("3. Diccionario de datos", h1),
          Paragraph("Generado a partir del catálogo real de PostgreSQL (scripts/exportar_catalogo.sql). Claves: "
                    "PK primaria, FK foránea, UK alternativa (UNIQUE). Todas las FK usan ON DELETE RESTRICT y "
                    "ON UPDATE CASCADE.", small), Spacer(1, 2)]
    data = [["Tabla", "Campo", "Tipo", "Nulo", "Clave", "Descripción / restricción"]]
    for t in C.TABLAS_ORDEN:
        for i, c in enumerate(cols[t]):
            k = claves(t, c["columna"])
            if f"{t}.{c['columna']}" in fk:
                k += f" → {fk[t + '.' + c['columna']]}"
            d = C.DESCRIPCIONES[f"{t}.{c['columna']}"]
            if c["defecto"]:
                d += f" Defecto: {c['defecto'].split('::')[0]}."
            data.append([f"<b>{t}</b>" if i == 0 else "", c["columna"], c["tipo"], "Sí" if c["nulo"] else "No", k, d])
    s += [tabla(data, [W * 0.13, W * 0.16, W * 0.13, W * 0.05, W * 0.14, W * 0.39], style=tiny)]
    otras = [r for r in CAT["restricciones"] if r["tipo"] == "c" or (r["tipo"] == "u" and "," in r["definicion"])]
    s += [Spacer(1, 3), Paragraph("Otras restricciones e índices: " + "; ".join(
        f"<b>{r['nombre']}</b>" for r in otras) + "; <b>ux_prestamo_equipo_abierto</b> (único parcial). "
        "Las restricciones CHECK validan el formato del correo, el estado del equipo (ACTIVO / MANTENIMIENTO / BAJA), "
        "el tipo de evento, el rango de días (1–60) y la consistencia temporal (límite posterior a la entrega y "
        "devolución no anterior a la entrega).", small), PageBreak()]
    # ---------- Página 4
    s += [Paragraph("4. Arquitectura y despliegue", h1), Image(arq_png, width=W, height=W * 2.9 / 7.3),
          Spacer(1, 3), Paragraph(
              "El cliente solo se comunica con <b>app</b>, que es el único servicio que publica un puerto (8000). <b>app</b> llega a la base por la "
              "red interna usando el nombre de servicio <b>db</b> como host. Compose arranca app solo cuando el healthcheck "
              "pg_isready de db da éxito, y además la app reintenta la conexión al iniciar. En el primer arranque, "
              "PostgreSQL ejecuta en orden los scripts sql/01…07. Los datos viven en el volumen <b>pgdata</b>: "
              "<i>docker compose down</i> (sin -v) y la recreación de contenedores los conservan, y "
              "<i>down -v</i> los reinicia. La misma app sirve la web <b>Equipa</b> (portada con una maqueta 3D del circuito del préstamo y consola con almacén 3D), sin CDN y con CSP estricta. Las credenciales de demostración se pueden cambiar con un archivo .env "
              "(.env.example). La API no usa el superusuario: se conecta con el rol <b>prestamos_api</b> (sql/07_roles.sh), que no puede alterar ni borrar la bitácora. Todas las consultas son parametrizadas, y cada petición es una transacción: "
              "psycopg hace COMMIT al terminar bien y ROLLBACK si ocurre un error.", body),
          Paragraph("Endpoints REST (documentación interactiva en /docs)", h2),
          tabla([["Método", "Ruta", "Uso / códigos"]] + [list(e) for e in C.ENDPOINTS], [W * 0.09, W * 0.33, W * 0.58]),
          Paragraph("Traducción de errores", h2),
          Paragraph("Los procedimientos y triggers lanzan códigos SQLSTATE propios: PR404 → 404, PR409 → 409, "
                    "PR422 → 422. Los errores del motor se traducen así: 23505 (único) → 409; 23503 (FK) → 422 al crear "
                    "y 409 al borrar; 23514 (CHECK) → 422.", body), PageBreak()]
    # ---------- Página 5
    s += [Paragraph("5. Justificación de los ocho objetos programables", h1),
          Paragraph("Las funciones auxiliares de los triggers (trgfn_registrar_apertura y trgfn_registrar_devolucion) "
                    "no se cuentan como funciones de negocio. Cada objeto participa en un flujo que se puede "
                    "observar desde la API.", small), Spacer(1, 2),
          tabla([["Objeto", "Tipo", "Qué hace", "Por qué en la base de datos", "Dónde se observa"]] +
                [list(o) for o in C.OBJETOS], [W * 0.2, W * 0.12, W * 0.25, W * 0.24, W * 0.19]),
          Paragraph("Concurrencia y transacciones", h2),
          Paragraph("sp_prestar_equipo bloquea la fila del equipo con SELECT … FOR UPDATE, así que dos solicitudes "
                    "sobre el mismo equipo se serializan y la segunda recibe 409. Si alguna operación lo esquiva "
                    "(por ejemplo, un INSERT directo), el índice único parcial ux_prestamo_equipo_abierto lo rechaza "
                    "(23505). Los procedimientos no hacen COMMIT. El préstamo y su evento se confirman o se revierten "
                    "en la misma transacción, y lo comprueba un CALL dentro de BEGIN…ROLLBACK que deja los conteos "
                    "intactos.", body)]
    doc.build(s, onFirstPage=pie, onLaterPages=pie)


# ------------------------------------------------------------------ PPTX
def presentacion(path, er_png, arq_png):
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.util import Inches, Pt

    def rgb(h):
        return RGBColor.from_string(h.lstrip("#"))

    prs = Presentation(); prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    blank = prs.slide_layouts[6]

    def text(slide, x, y, w, h, lines, size=18, color=NAVY, bold=False):
        tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); tf = tb.text_frame
        tf.word_wrap = True
        for i, l in enumerate(lines if isinstance(lines, list) else [lines]):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            b = bold
            if isinstance(l, tuple):
                l, b = l
            p.text = l; p.font.size = Pt(size); p.font.color.rgb = rgb(color); p.font.bold = b
            p.font.name = "Calibri"; p.space_after = Pt(6)
        return tb

    def slide(title, speaker, notes=""):
        s = prs.slides.add_slide(blank)
        bar = s.shapes.add_shape(1, 0, 0, prs.slide_width, Inches(1.0))
        bar.fill.solid(); bar.fill.fore_color.rgb = rgb(NAVY); bar.line.fill.background()
        text(s, 0.5, 0.18, 10, 0.7, title, 28, "#FFFFFF", True)
        text(s, 10.2, 0.32, 2.9, 0.5, speaker, 13, "#9FD3D5")
        if notes:
            s.notes_slide.notes_text_frame.text = notes
        return s

    def table(s, x, y, w, rows, widths, size=12, rowh=0.36):
        shp = s.shapes.add_table(len(rows), len(rows[0]), Inches(x), Inches(y), Inches(w), Inches(rowh * len(rows)))
        t = shp.table
        for j, wd in enumerate(widths):
            t.columns[j].width = Inches(wd)
        t.rows[0].height = Inches(0.42)
        for i, r in enumerate(rows):
            for j, v in enumerate(r):
                c = t.cell(i, j); c.text = str(v)
                for p in c.text_frame.paragraphs:
                    p.font.size = Pt(size); p.font.name = "Calibri"
                    p.font.bold = i == 0
                    p.font.color.rgb = rgb("#FFFFFF" if i == 0 else NAVY)
                c.fill.solid(); c.fill.fore_color.rgb = rgb(NAVY if i == 0 else ("#F4F7F9" if i % 2 else "#FFFFFF"))
        return t

    # 1 Portada
    s = prs.slides.add_slide(blank)
    bg = s.shapes.add_shape(1, 0, 0, prs.slide_width, prs.slide_height)
    bg.fill.solid(); bg.fill.fore_color.rgb = rgb(NAVY); bg.line.fill.background()
    text(s, 0.8, 2.2, 11.5, 1.2, C.TITULO, 44, "#FFFFFF", True)
    text(s, 0.8, 3.4, 11.5, 0.8, C.SUBTITULO, 20, "#9FD3D5")
    text(s, 0.8, 4.2, 11.5, 1.6, [C.FECHA, C.INTEGRANTES, f"Repositorio: {META['repo']} · rama {META['rama']}"],
         16, "#FFFFFF")
    # 2 Problema
    s = slide("1 · Problema y alcance", "Ponente 1 · 2 min")
    text(s, 0.6, 1.3, 12, 1.6, C.PROBLEMA, 18)
    text(s, 0.6, 3.3, 12, 4, ["• " + a for a in C.ALCANCE], 16)
    # 3 Modelo ER
    s = slide("2 · Modelo entidad-relación", "Ponente 2 · 3 min")
    s.shapes.add_picture(er_png, Inches(0.9), Inches(1.1), height=Inches(6.25))
    # 4 3FN
    s = slide("2 · Cardinalidades y 3FN", "Ponente 2")
    table(s, 0.6, 1.3, 12.1, [["Relación", "Card.", "Lectura"]] + [[f"{a} → {b}", c, d] for a, b, c, d in C.RELACIONES],
          [2.8, 1.1, 8.2], 13)
    text(s, 0.6, 4.0, 12.1, 3.3, [f"{n}: {t}" for n, t in C.NORMALIZACION], 14)
    # 5 Arquitectura
    s = slide("3 · Arquitectura con contenedores", "Ponente 3 · 3 min")
    s.shapes.add_picture(arq_png, Inches(0.6), Inches(1.2), width=Inches(12.1))
    text(s, 0.6, 6.15, 12.1, 1.2, "El cliente solo llama a app (:8000). app se conecta a db:5432 por la red interna. "
         "pgdata conserva los datos al recrear los contenedores.", 15)
    # 6 Compose
    s = slide("3 · docker-compose.yml en la práctica", "Ponente 3")
    text(s, 0.6, 1.3, 12, 5.8, [
        "• db: postgres:16.6-alpine, healthcheck pg_isready, ./sql montado en docker-entrypoint-initdb.d (01…07)",
        "• app: build ./app (python:3.12-slim), DB_HOST=db, espera a db (service_healthy) y reintenta la conexión",
        "• Solo app publica un puerto: ${APP_PORT:-8000}:8000. db no expone 5432 al host",
        "• Volumen pgdata: down y up --force-recreate conservan los datos; down -v los reinicia",
        "• Mínimo privilegio: la API usa el rol prestamos_api (sin superusuario, sin borrar la auditoría)",
        "• Credenciales configurables con .env (solo al crear el volumen)",
        "• Comprobado: tras recrear ambos contenedores, el equipo creado antes se vuelve a leer por HTTP"], 18)
    # 7 Funciones
    s = slide("4 · Funciones y procedimientos", "Ponente 4 · 4 min")
    table(s, 0.6, 1.3, 12.1, [["Objeto", "Qué hace", "Dónde se ve"]] + [[o[0], o[2], o[4]] for o in C.OBJETOS[:4]],
          [2.9, 6.0, 3.2], 13, 0.9)
    text(s, 0.6, 6.0, 12.1, 1.3, "Los procedimientos no hacen COMMIT: la API abre la transacción. Préstamo y evento "
         "se confirman o se revierten juntos (probado con BEGIN…CALL…ROLLBACK).", 15, TEAL, True)
    # 8 Vistas y triggers
    s = slide("4 · Vistas y triggers", "Ponente 4")
    table(s, 0.6, 1.3, 12.1, [["Objeto", "Qué hace", "Por qué"]] + [[o[0], o[2], o[3]] for o in C.OBJETOS[4:]],
          [2.9, 4.6, 4.6], 12, 0.95)
    text(s, 0.6, 6.0, 12.1, 1.3, "Concurrencia: FOR UPDATE + índice único parcial. Con 10 solicitudes simultáneas "
         "se obtuvo una sola respuesta 201 y un solo préstamo abierto.", 15, TEAL, True)
    # 9 API
    s = slide("5 · API REST", "Ponente 5 · 4 min")
    table(s, 0.6, 1.25, 12.1, [["Método", "Ruta", "Uso / códigos"]] + [list(e) for e in C.ENDPOINTS],
          [1.2, 4.2, 6.7], 11.5, 0.38)
    # 10 Demo
    s = slide("5 · Demo en vivo (4 min)", "Ponente 5")
    text(s, 0.6, 1.3, 12, 5.8, [
        "1. Portada: maqueta 3D del circuito; recorrido por los seis pasos con su regla",
        "2. Panel: prioridades y préstamos con atraso (vista + fn_dias_atraso)",
        "3. Almacén 3D: girar, filtrar «Con atraso» y abrir la ficha de un equipo",
        "4. Inventario: registrar DEMO-<hora> (POST /equipos, 201)",
        "5. Préstamos: asistente → CALL sp_prestar_equipo (201)",
        "6. Sistema: 5 solicitudes a la vez → 1 aceptada y 4 rechazadas (409)",
        "7. Devolver → CALL sp_devolver_equipo; el trigger registra la devolución",
        "8. Historial: APERTURA y DEVOLUCION; atraso a una fecha de corte",
        "9. Eliminar el equipo con historial → 409, la FK lo protege",
        ("Respaldo en terminal, sin internet: scripts\\demo.ps1 -Pausa", True)], 17)
    # Web Equipa (capturas reales del recorrido)
    cap = os.path.join(HERE, "web", "capturas")
    if os.path.exists(os.path.join(cap, "1440-01-portada.png")):
        s = slide("5 · Equipa: la web del sistema", "Ponente 5")
        s.shapes.add_picture(os.path.join(cap, "1440-01-portada.png"), Inches(0.5), Inches(1.25), width=Inches(6.05))
        s.shapes.add_picture(os.path.join(cap, "1440-04-almacen.png"), Inches(6.78), Inches(1.25), width=Inches(6.05))
        text(s, 0.5, 5.15, 6.05, 1.9, ["Portada: maqueta 3D del circuito del préstamo, con las cifras de la base en vivo.",
             "Sin CDN: funciona sin internet; Three.js va incluido en el repositorio."], 14)
        text(s, 6.78, 5.15, 6.05, 1.9, ["Almacén 3D: un objeto por equipo, coloreado por su estado real.",
             "Arrastrar para girar, clic para abrir la ficha y filtrar por estado."], 14)
    # 11 Pruebas
    s = slide("Pruebas de aceptación", "Ponente 5")
    text(s, 0.6, 1.3, 12, 5.8, [
        (f"Resultado: {PRUEBAS or 'ver tests/resultados'}", True),
        "• Proyecto Compose aislado (prestamos_test) con volumen nuevo y build desde cero",
        "• Esquema: 6 tablas, 2 funciones, 2 procedimientos, 2 vistas, 2 triggers e índice parcial",
        "• CRUD completo de equipos por HTTP con códigos 201 / 200 / 204 / 404 / 409 / 422",
        "• Prestar → duplicado 409 → devolver → segunda devolución 409 → eventos",
        "• Las operaciones fallidas no cambian los conteos; CALL con ROLLBACK revierte préstamo y evento",
        "• 2 y 10 solicitudes simultáneas → un solo préstamo abierto",
        "• down + up --force-recreate → el dato creado sigue disponible por HTTP",
        "Comando: python tests/acceptance.py"], 17)
    # 12 Conclusiones
    s = slide("6 · Conclusiones", "Ponente 6 · 2 min")
    text(s, 0.6, 1.3, 12, 4.2, [
        "• Las reglas críticas (disponibilidad, mora, un solo préstamo abierto y auditoría) viven en la base "
        "y se cumplen aunque cambie el cliente.",
        "• Derivar en vez de almacenar (disponibilidad, mora) evita inconsistencias y mantiene la 3FN.",
        "• La transacción la controla quien llama: los procedimientos sin COMMIT permiten componer operaciones y revertirlas.",
        "• Compose con healthchecks y volumen hace que el sistema sea reproducible desde un clon limpio."], 18)
    text(s, 0.6, 5.4, 12, 1.6, [("Lecciones aprendidas del equipo:", True),
                                "(las completa el equipo con su experiencia real)"], 16, GREY)
    # 13 Preguntas
    s = prs.slides.add_slide(blank)
    bg = s.shapes.add_shape(1, 0, 0, prs.slide_width, prs.slide_height)
    bg.fill.solid(); bg.fill.fore_color.rgb = rgb(NAVY); bg.line.fill.background()
    text(s, 0.8, 2.8, 11.5, 1.2, "Preguntas", 48, "#FFFFFF", True)
    text(s, 0.8, 4.0, 11.5, 1, "3FN · concurrencia · procedimientos frente a triggers · rollback · persistencia",
         20, "#9FD3D5")
    prs.save(path)


if __name__ == "__main__":
    er = os.path.join(HERE, "diagrama_er.png"); arq = os.path.join(HERE, "arquitectura.png")
    diagrama_er(er); arquitectura(arq)
    pdf = os.path.join(HERE, "informe.pdf"); informe(pdf, er, arq)
    n = len(re.findall(rb"/Type\s*/Page[^s]", open(pdf, "rb").read()))
    print(f"informe.pdf: {n} páginas")
    assert n <= 5, "El informe supera las 5 páginas"
    presentacion(os.path.join(HERE, "presentacion.pptx"), er, arq)
    from pptx import Presentation
    print(f"presentacion.pptx: {len(Presentation(os.path.join(HERE, 'presentacion.pptx')).slides)} diapositivas")
