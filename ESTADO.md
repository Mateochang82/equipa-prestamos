# ESTADO del proyecto

Bitácora de hitos: comando, resultado observado, bloqueo y siguiente acción. Zona horaria America/Bogota.

## Hito 0. Entorno (30/11/2026, 13:40–13:58)

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Repositorio del curso | inspección de `D:\Mateo\UNINORTE2026-2` | No había ningún repositorio git ni un tema definido. Se creó el repo local `proyecto-final-prestamos` con el tema de reserva «Préstamos de equipos universitarios» y la rama `claude/proyecto-final-prestamos`. |
| Docker | `docker version`, `docker compose version`, `docker info` | Cliente 29.4.0 y Compose v5.1.2. Al principio el daemon no estaba disponible. |
| Fallo de Docker Desktop 4.70 | log `com.docker.backend.exe.log` | El backend se caía al arrancar: `initializing Inference manager … remove …\Docker\run\dockerInference: The file cannot be accessed by the system`. Después se cayó igual con `docker-secrets-engine\engine.sock`. La causa eran sockets AF_UNIX huérfanos del 3/11/2026. |
| Corrección | renombrar `%LOCALAPPDATA%\Docker\run` y `%LOCALAPPDATA%\docker-secrets-engine` a `*.old*-20261130` (no se borró nada) | El daemon arrancó: Server 29.4.0, Docker Desktop, 16 CPU. No se usó «Reset to factory defaults». |

## Hito 1. Dos contenedores y salud con consulta a la BD (13:59), commit 5d100fe

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Arranque | `docker compose up -d --build --wait` | `db` (postgres:16.6-alpine) healthy y `app` (python:3.12-slim + FastAPI) healthy. Solo `app` publica el puerto 8000. |
| Inicialización | `docker compose logs db` | Se ejecutaron 01_schema … 06_seed sin errores. |
| Salud | `curl http://localhost:8000/health` | HTTP 200 `{"status":"ok","database":"prestamos","version":"PostgreSQL 16.6","tablas":6,"vistas":2,"equipos":10}` |
| Push | — | Resuelto a las 14:54: no había remoto. El usuario creó el repositorio privado https://github.com/Mateochang82/proyecto-final-prestamos y la rama se subió con `git push -u origin claude/proyecto-final-prestamos` (ver Hito 5). |

## Hito 2. Lógica SQL, API completa y aceptación (14:22–14:33), commit 365bb60

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Primera ejecución | `python tests/acceptance.py` | Falló por dos errores del propio script: el operador `text \|\| "char"` y la lectura del puerto. Se corrigieron y se volvió a ejecutar. |
| Aceptación (árbol de trabajo) | `python tests/acceptance.py` | 37/37 y luego 38/38 OK, tras añadir la prueba del índice parcial. |
| **Aceptación desde un clon limpio** | `git clone --branch claude/proyecto-final-prestamos … clon_limpio` + `python tests/acceptance.py` | **38/38 OK en 34 s**, commit 365bb60. Informe: `tests/resultados/aceptacion_20261130143306.md` |
| Demo PowerShell | `scripts\demo.ps1` | 9 pasos en 0,6 s de máquina: 201 → 201 → 409 → 200 → eventos APERTURA/DEVOLUCION → 409. Se corrigieron dos fallos: la variable reservada `$pid` y la lectura del cuerpo de los 409 en PS 5.1. |
| Demo curl | `sh scripts/demo.sh` | 9 pasos en 0,9 s; los códigos esperados (200/409) coinciden. |

## Hito 3. Documentos (14:25–14:35)

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Generación | `docker run … python:3.12-slim … python docs/build_docs.py` | `informe.pdf: 5 páginas`, `presentacion.pptx: 13 diapositivas` |
| PDF | render con PyMuPDF a PNG y revisión visual | 5 páginas con ER, diccionario de 37 campos, arquitectura y justificación de 8 objetos, legibles. |
| PPTX | apertura con PowerPoint (COM) y exportación de las 13 diapositivas a PNG | Abre en PowerPoint; los diagramas y tablas se leen. |

## Hito 4. Revisión crítica y correcciones (14:36–14:47), commit dedaffb

Un subagente hizo una revisión de solo lectura contra la guía y el prompt. Se corrigieron estos hallazgos:

| Hallazgo | Corrección | Verificación |
|---|---|---|
| La API se conectaba como superusuario | `sql/07_roles.sh`: rol `prestamos_api` sin superusuario, solo SELECT en la bitácora; triggers con SECURITY DEFINER; `usuario_bd` = session_user | acceptance §7b: `rolsuper=f`, `DELETE FROM evento_prestamo` → permission denied |
| Un INSERT de un préstamo ya cerrado no registraba DEVOLUCION | `trgfn_registrar_apertura` registra también la DEVOLUCION | acceptance §7b: `eventos:APERTURA,DEVOLUCION` |
| `vencido` (marca de tiempo) no concordaba con `dias_atraso` (días) | `vencido = fn_dias_atraso(...) > 0` | acceptance §7b |
| IDs fuera del rango INTEGER daban 500 | validación `ge=1, le=2147483647` → 422 | acceptance §7b |
| `pg_isready` por socket podía dar «listo» durante el seed | `pg_isready -h 127.0.0.1` | `up --wait` |
| Cambiar `.env` con un volumen existente rompe la app | advertencia en README y `.env.example`; la prueba lee las credenciales del entorno | revisión |
| La bitácora guarda valores derivados (pregunta de 3FN) | se documenta como instantánea de auditoría (informe §2, guion, comentario en SQL) | revisión |
| Evidencia anotada a mano | el script registra el directorio y si el árbol git estaba limpio; se retiró el archivo anotado | ver abajo |

| Comprobación | Comando | Resultado observado |
|---|---|---|
| **Aceptación desde un clon limpio** | `git clone --branch claude/proyecto-final-prestamos …` + `python tests/acceptance.py` | **43/43 OK en 36 s**, commit dedaffb, `arbol_git=LIMPIO`. Informe: `tests/resultados/aceptacion_20261130144311.md` |
| Demo con el rol nuevo | `scripts\demo.ps1` | 201/201/409/200/200/409 en 0,6 s de máquina. Salida: `tests/resultados/demo_20261130144420.txt` |
| Documentos | `build_docs.py` | 5 páginas, 13 diapositivas |

Sin corregir, por decisión explícita: el PUT conserva `fecha_adquisicion` si se omite (está documentado en la ruta), y no hay un CHECK de fecha de adquisición futura (CURRENT_DATE no es inmutable en un CHECK).

## Hito 5. Repositorio remoto (14:54)

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Repo vacío y accesible | `git ls-remote https://github.com/Mateochang82/proyecto-final-prestamos.git` | Sin referencias (vacío); la credencial de Git Credential Manager tiene acceso |
| Push | `git push -u origin claude/proyecto-final-prestamos` | `* [new branch] claude/proyecto-final-prestamos`; `git ls-remote origin` → 041b6e9 |
| URL en los entregables | README, `docs/meta.json` → PDF p. 1 y diapositiva 1 | regenerados y subidos (último commit: ver `git log`) |

## Hito 6. Web «Equipa» en el lenguaje de ACM Systems (30/11/2026, 15:00–15:58)

Pedido del usuario: una página profesional y vendible, en 3D e interactiva, construida con la oficina de *your IdeA* y parecida a ACM Systems (`SEMINARIO/FERIA_OPERACIONES`), dentro del repositorio. Detalle en `docs/WEB.md`.

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Primera versión (portátil 3D y consola con barra lateral) | recorrido Playwright | Funcional, pero la referencia equivocada era infectólogos. El usuario aclaró que la referencia es ACM Systems |
| Crítica visual independiente (subagente con el rol `critico-visual`) | `docs/revisiones/critica-2026-11-30-equipa.md` | 3 problemas prioritarios; atendidos en el rediseño (ver `docs/WEB.md`) |
| Rediseño ACM: maqueta 3D «El circuito del préstamo», recorrido fijado, ventanas en vivo, laboratorio, consola con barra grafito y estaciones isométricas | — | commit a601cd0 |
| **Aceptación desde un clon limpio** | `git clone … clon3` + `python tests/acceptance.py --keep` | **47/47 OK**, árbol LIMPIO. `tests/resultados/aceptacion_20261130155536.md` |
| **Recorrido web** contra esa misma pila | `node tests/web/recorrido.cjs` (BASE=http://localhost:8099) | **22/22 OK**: maqueta a 1440, 1024 y 390 px; sin desborde; sin errores de consola ni CSP; movimiento reducido; flujo completo por la interfaz; concurrencia en vivo 1/4. `tests/resultados/web_20261130205618.md`, capturas en `docs/web/capturas/` |
| Documentos | `build_docs.py` | `informe.pdf: 5 páginas`, `presentacion.pptx: 14 diapositivas` (con una diapositiva de la web) |
| Demo en el puerto 8000 | `docker compose up -d --build --wait` | Imagen nueva y volumen conservado (12 equipos y 13 eventos) |

## Hito 7. Identidad propia: «El campus del préstamo» (30/11/2026, 16:00–16:25)

El usuario aclaró que de ACM Systems quería el tipo de página 3D, no la misma maqueta. La versión calcada quedó en la etiqueta `version-estilo-acm`. Esta versión conserva las interacciones 3D (escena viva, recorrido por scroll, selector, reproducción, clic en estaciones, laboratorio) con identidad propia: la paleta del informe, Instrument Serif/Sans y una escena nueva, `js/escena-campus.js`, en la que los casilleros de la biblioteca son los equipos reales.

| Comprobación | Comando | Resultado observado |
|---|---|---|
| **Aceptación desde un clon limpio** | `git clone … clon4` + `python tests/acceptance.py --keep` | **47/47 OK**, commit ec443b3, árbol LIMPIO. `tests/resultados/aceptacion_20261130162109.md` |
| **Recorrido web** contra esa misma pila | `node tests/web/recorrido.cjs` (BASE=http://localhost:8099) | **22/22 OK**: escena del campus a 1440, 1024 y 390 px; sin desborde; sin errores de consola ni CSP; movimiento reducido; flujo completo por la interfaz; concurrencia 1/4. `tests/resultados/web_20261130212146.md` y `docs/web/capturas/` |
| Documentos | `build_docs.py` | 5 páginas; 14 diapositivas con las capturas nuevas |
| Demo en el puerto 8000 | `docker compose up -d --build --wait` | Imagen nueva y volumen conservado |

## Hito 8. Rediseño visual profesional (30/11/2026, 17:00–17:40)

Pedido del usuario: mejorar el tema visual de la portada y de la plataforma hasta dejarlo totalmente profesional. Se rehízo el sistema visual (ver «Sistema visual» en `docs/WEB.md`): neutros grafito y aluminio, un solo color de marca, colores de estado tipo LED, etiqueta de inventario como firma, consola con barra lateral, Panel con barra de inventario y escena 3D con acabado de maqueta. No cambió ninguna regla, ruta ni consulta.

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Recorrido web sobre el árbol de trabajo | `node tests/web/recorrido.cjs` (pila aislada, puerto 8098) | 22/22 OK; capturas revisadas a 1440 y 390 px |
| **Aceptación desde un clon limpio** | git clone … clon5 + python tests/acceptance.py --keep | **47/47 OK**, commit bdd4071, árbol LIMPIO. tests/resultados/aceptacion_20261130171743.md |
| **Recorrido web** contra esa misma pila | node tests/web/recorrido.cjs (BASE=http://localhost:8099) | **22/22 OK** a 1440, 1024 y 390 px, sin errores de consola ni CSP. tests/resultados/web_20261130221824.md y docs/web/capturas/ |
| Documentos | build_docs.py | 5 páginas y 14 diapositivas, con la paleta nueva |
| Ajuste posterior (19:40): en anchos de 641 a 960 px con poco alto, la maqueta de la portada tapaba la píldora «En vivo» y el titular. Ahora su tamaño también depende del alto (`.eq-poster` en `css/app.css`) | Capturas manuales a 800×744, 960×700, 700×600, 844×390, 768×1024 y 390×844; `node tests/web/recorrido.cjs` sobre el árbol de trabajo (puerto 8098) | Sin solapamiento en los seis tamaños; **22/22 OK**, `tests/resultados/web_20261201003858.md`. No se repitió la prueba de aceptación de la API porque el cambio es solo de CSS |

## Hito 9. Publicación en Railway (30/11/2026, 20:00–20:20)

Pedido del usuario: montar la página en internet con un enlace fijo. Eligió Railway. Se creó el proyecto `equipa-prestamos` con dos servicios: `db` (imagen propia con los scripts de `sql/`, volumen de datos, sin dirección pública) y `app` (el mismo `app/Dockerfile`). Dirección: https://app-production-a0618b95.up.railway.app

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Imagen de la base de datos, en local | `docker build -f deploy/railway/db.Dockerfile .` y un contenedor de prueba | 10 equipos cargados, rol `prestamos_api` creado, zona horaria America/Bogota |
| Salud de la versión publicada | `GET /health` | 200: PostgreSQL 16.6, 6 tablas, 2 vistas, 10 equipos, 9 eventos |
| Páginas y recursos | `GET /`, `/docs`, `/vendor/three-0.180.0/three.module.min.js` | 200 en los tres; la CSP llega en la cabecera |
| Regla en la base de datos | `POST /prestamos` con un equipo ya prestado | 409, SQLSTATE PR409 |
| Recurso inexistente | `GET /equipos/99999` | 404 |
| Navegador (Chromium, 1440 y 390 px) | capturas de portada, recorrido, panel y almacén | Escena 3D activa y sin errores de consola |
| Volumen de datos | `railway volume list` | `db-volume` montado en `/var/lib/postgresql/data` |

No se ejecutaron contra la versión publicada la prueba de aceptación completa ni el recorrido web, porque crean datos de prueba; siguen verificados sobre Docker Compose. Tampoco se probó la persistencia tras un redespliegue en Railway.

## Matriz requisito → archivo → prueba → estado

| Requisito (guía / prompt) | Archivo | Prueba | Estado |
|---|---|---|---|
| Problema definido | docs/informe.pdf §1, docs/contenido.py | revisión visual | Cumplido |
| ER/relacional ≥ 6 tablas en 3FN | sql/01_schema.sql, docs/diagrama_er.png | acceptance §3 «6 tablas» | Cumplido |
| PK, FK, claves alternativas, nulabilidad y consistencia temporal | sql/01_schema.sql; diccionario en informe §3 | catálogo exportado (`docs/catalogo_bd.json`) | Cumplido |
| Un préstamo abierto por equipo (también en concurrencia) | `ux_prestamo_equipo_abierto` + `FOR UPDATE` | acceptance §6 y §8: 3 rondas de 2 solicitudes y 10 simultáneas; INSERT directo rechazado | Cumplido |
| App + BD en Compose, red, volumen; solo app publica puerto; db como host | docker-compose.yml | acceptance §1 y §9 | Cumplido |
| Espera a PostgreSQL | healthcheck db + `depends_on: service_healthy` + `wait_for_db()` | `up --wait` | Cumplido |
| ≥ 2 funciones de negocio | sql/02_functions.sql | acceptance §3 y §6 (fecha de corte) | Cumplido |
| ≥ 2 procedimientos con transacción (CREATE PROCEDURE / CALL) | sql/03_procedures.sql | acceptance §6 y §7 (ROLLBACK) | Cumplido |
| ≥ 2 vistas, 1 multitabla | sql/04_views.sql | acceptance §4 (reportes) | Cumplido |
| ≥ 2 triggers justificados | sql/05_triggers.sql | acceptance §6 (eventos, 2.ª devolución 409) | Cumplido |
| Seed representativo (libre, vencido abierto, cerrado) | sql/06_seed.sql | acceptance §4 | Cumplido |
| API REST con CRUD que consume la lógica de la BD | app/src/main.py | acceptance §5–§7 | Cumplido |
| Códigos coherentes (404, 409, 422) | app/src/main.py `SQLSTATE_HTTP` | acceptance §5–§7 | Cumplido |
| Persistencia tras recrear contenedores | volumen pgdata | acceptance §9 | Cumplido |
| Repetición desde un clon limpio de la rama | tests/resultados/aceptacion_20261130162109.md | 47/47, árbol limpio | Cumplido |
| Mínimo privilegio y auditoría protegida | sql/07_roles.sh | acceptance §7b | Cumplido |
| Web vendible en 3D (interacciones tipo ACM, identidad propia) servida por app, sin CDN | app/web/, docs/WEB.md | acceptance §2b + tests/web/recorrido.cjs (22/22) | Cumplido |
| README con clon, rama, requisitos, credenciales, arranque, API, pruebas y apagado | README.md | revisión | Cumplido |
| Informe ≤ 5 páginas | docs/informe.pdf | conteo de páginas 5 + revisión visual | Cumplido |
| Presentación | docs/presentacion.pptx | abierta en PowerPoint, 13 diapositivas | Cumplido |
| Guion para 6 ponentes (2/3/3/4/4/2), preguntas, demo de 4 min sin internet | docs/guion.md, scripts/demo.ps1 | demo ejecutada | Cumplido; falta el tiempo oral medido |
| Código en GitHub/GitLab | https://github.com/Mateochang82/proyecto-final-prestamos (privado), rama claude/proyecto-final-prestamos | `git ls-remote origin` | Cumplido |
| Acceso del docente / integración de la rama / ensayo en el aula | — | — | **Pendiente del equipo** |

## Siguientes acciones

1. Dar acceso al docente (Settings → Collaborators), porque el repositorio es privado.
2. Que el equipo complete los nombres, mida los tiempos orales, decida si integra la rama y ensaye en el computador del aula.

## Retiro de Railway (1/12/2026)

A pedido del usuario se borró el proyecto `equipa-prestamos` (`railway delete --project dbaa14d0-… --yes`). Railway aceptó la solicitud («Project is deleted») y el enlace público responde 404. El proyecto `canchas-mallorquin-demo` de la misma cuenta no se tocó.
