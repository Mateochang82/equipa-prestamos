# Préstamos de equipos universitarios

Proyecto final de **Bases de Datos (curso 2424, Universidad del Norte)**. Es un sistema para prestar equipos físicos (portátiles, tabletas, cámaras, proyectores y kits IoT) a estudiantes. Las reglas de negocio viven en **PostgreSQL 16** (funciones, procedimientos, vistas y triggers) y una **API REST en FastAPI** las expone. Todo corre en dos contenedores (`app` y `db`) orquestados con **Docker Compose**.

Encima de la API está **Equipa**, la web del producto, que sirve el mismo contenedor `app`. Tiene un sistema visual propio y sobrio: superficies grafito y aluminio, un solo color de marca (azul campus) y los colores de estado reservados para verde, ámbar y rojo, con tipografía Instrument Sans. Conserva el tipo de interacción 3D de ACM Systems. La portada es una **escena 3D del campus del préstamo**: una isla flotante con seis lugares y un recorrido guiado con scroll. En la pared de casilleros de la biblioteca, cada casillero es un equipo real de la base. Además hay una consola de operación con panel, **almacén 3D interactivo**, inventario, asistente de préstamos, historial y una prueba de concurrencia en vivo. Funciona sin internet: no usa CDN y Three.js va incluido en el repositorio. La ficha técnica está en [docs/WEB.md](docs/WEB.md).

| Entregable | Ruta |
|---|---|
| Informe (5 páginas) | [docs/informe.pdf](docs/informe.pdf) |
| Presentación | [docs/presentacion.pptx](docs/presentacion.pptx) |
| Guion de la sustentación y demo | [docs/guion.md](docs/guion.md) |
| Web Equipa (portada 3D + consola) | http://localhost:8000 · [docs/WEB.md](docs/WEB.md) · [capturas](docs/web/capturas/) |
| Diagrama ER / arquitectura | [docs/diagrama_er_completo.png](docs/diagrama_er_completo.png) (9 tablas, con usuarios y seguridad) · [docs/diagrama_er.png](docs/diagrama_er.png) (6 tablas del informe) · [docs/arquitectura.png](docs/arquitectura.png) |
| Bitácora de hitos y pruebas | [ESTADO.md](ESTADO.md) · [tests/resultados/](tests/resultados/) |

## Estructura

```
docker-compose.yml        app + db, red "backend", volumen "pgdata"; solo app publica puerto
.env.example              credenciales de demostración configurables
app/Dockerfile            python:3.12-slim + requirements fijados
deploy/railway/           imagen de la base de datos para la versión publicada en Railway
app/src/main.py           API REST (FastAPI + psycopg 3, consultas parametrizadas) + sirve la web con CSP
app/web/                  web Equipa: index.html, css/, js/ (vistas y escenas 3D), vendor/three-0.180.0
sql/01_schema.sql         6 tablas en 3FN, PK/FK/UK/CHECK, índice único parcial
sql/02_functions.sql      fn_equipo_disponible, fn_dias_atraso
sql/03_procedures.sql     sp_prestar_equipo, sp_devolver_equipo (CREATE PROCEDURE / CALL)
sql/04_views.sql          vw_catalogo_equipos, vw_prestamos_activos
sql/05_triggers.sql       trg_prestamo_apertura, trg_prestamo_devolucion
sql/06_seed.sql           datos ficticios de demostración
sql/07_roles.sh           rol prestamos_api de la API (mínimo privilegio, no puede borrar la auditoría)
sql/08_usuarios.sh        usuarios del sistema (ADMIN/PRESTADOR), clave bcrypt con pgcrypto, fn_autenticar y prestamo.id_usuario
sql/09_seguridad.sh       niveles de seguridad: tablas rol y sesion, fn_iniciar_sesion, fn_usuario_de_sesion, fn_cerrar_sesion
tests/acceptance.py       prueba de aceptación de extremo a extremo (proyecto Compose aislado)
tests/web/recorrido.cjs   recorrido de la web con Playwright (capturas, CSP, flujo completo por la interfaz)
docker-compose.dev.yml    solo desarrollo: monta app/web en vivo
scripts/demo.ps1 · .sh    demo por HTTP sin internet (PowerShell / curl)
docs/                     informe, presentación, guion, diagramas y su generador
```

## Requisitos

- Docker Desktop (o Docker Engine) con Compose v2. Versiones probadas: Engine 29.4.0 y Compose v5.1.2 en Windows 11.
- Git.
- Opcional: Python 3.9 o superior, para `tests/acceptance.py`. Solo usa la biblioteca estándar, no hay que instalar nada.
- El puerto 8000 libre. Si está ocupado, se puede cambiar con `APP_PORT`.

Las imágenes usadas son `postgres:16.6-alpine` y `python:3.12-slim`. Las versiones fijadas de las librerías de la API son fastapi 0.115.6, uvicorn 0.32.1, psycopg 3.2.3 y psycopg-pool 3.2.4.

## Puesta en marcha desde un clon limpio

```powershell
git clone https://github.com/Mateochang82/proyecto-final-prestamos.git
```

```powershell
cd proyecto-final-prestamos
```

```powershell
git checkout claude/proyecto-final-prestamos
```

Si quieres cambiar las credenciales de demostración, copia `.env.example` a `.env` y edítalo. Si no lo haces, se usan los valores por defecto. Hay dos roles: `prestamos_app` es el dueño del esquema y `prestamos_api` es el que usa la API, sin superusuario. **Las credenciales solo se aplican al crear el volumen.** Si cambias `.env` cuando el volumen ya existe, la app no podrá autenticarse. En ese caso hay que ejecutar `docker compose down -v`, que borra los datos y vuelve a cargar el seed.

```powershell
docker compose up -d --build --wait
```

`--wait` termina cuando **db** pasa su healthcheck (`pg_isready`) y **app** el suyo (`GET /health`). En el primer arranque, PostgreSQL ejecuta en orden `sql/01…07`.

```powershell
curl.exe http://localhost:8000/health
```

La respuesta esperada es `{"status":"ok","database":"prestamos","version":"PostgreSQL 16.6","tablas":6,"vistas":2,...}`.

## Usar la web

Abre http://localhost:8000. La bienvenida muestra el video introductorio de la presentación; empieza al pulsar reproducir y permite pausar, avanzar y retroceder. Cuando termina aparece **Entrar a Equipa**, que abre la portada existente. El video está incluido en el proyecto y funciona sin internet. También se puede ir directamente a la portada con http://localhost:8000/#/.

La portada muestra el campus 3D, con los casilleros de la biblioteca en vivo, y las cifras de la base. Más abajo están el recorrido por los seis pasos (cada uno con la regla de la base que lo sostiene), tres ventanas de la consola con datos en vivo, un laboratorio de concurrencia y las preguntas frecuentes. **Abrir consola** lleva a la operación:

| Vista | Qué permite |
|---|---|
| Panel | Prioridades, indicadores, préstamos activos con «Devolver», disponibilidad por categoría y actividad reciente |
| Almacén 3D | Girar arrastrando, filtrar por estado, ver la ficha de un equipo al pasar el cursor y abrir su detalle con un clic |
| Inventario | Registrar, editar, buscar, filtrar y eliminar equipos (si tienen historial, la base lo impide) |
| Préstamos | Asistente estudiante → equipo disponible → plazo y lista de activos |
| Historial | Bitácora de los triggers y atraso a una fecha de corte |
| Sistema | Salud de la base, los 8 objetos y la prueba de concurrencia en vivo |
| Usuarios | Iniciar sesión, crear usuarios ADMIN o PRESTADOR, activarlos o desactivarlos y ver cuántos préstamos registró cada uno. Usuarios iniciales y sus claves de prueba: `sql/08_usuarios.sh` |

### Niveles de seguridad

| Nivel | Rol | Puede |
|---|---|---|
| 0 | Sin sesión | Consultar (todas las lecturas GET) |
| 1 | PRESTADOR | Además, registrar préstamos y devoluciones (cada préstamo guarda `id_usuario`) |
| 2 | ADMIN | Además, crear, editar y eliminar equipos y administrar usuarios |

Se inicia sesión en **Usuarios** (o `POST /sesion`). La base entrega un token que vence en 8 horas y guarda solo su hash SHA-256 en la tabla `sesion`; cada cambio llama a `fn_usuario_de_sesion(token, nivel)`, que responde 401 (sin sesión) o 403 (nivel insuficiente). Las claves se guardan con bcrypt en `usuario.clave_hash` y la API no puede leer esa columna ni la tabla `sesion`. Usuarios iniciales y claves de prueba: `sql/08_usuarios.sh`.

`Ctrl + K` abre el buscador de equipos y acciones. La web no usa CDN, así que funciona sin internet una vez construida la imagen.

## Usar la API

La documentación interactiva está en http://localhost:8000/docs (Swagger UI). **Ojo:** Swagger carga sus archivos desde un CDN, así que necesita internet. Sin conexión, usa los scripts de demo o curl.

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/health` | Consulta real a PostgreSQL |
| GET | `/equipos?disponible=true` | Catálogo (vista `vw_catalogo_equipos`) |
| GET · PUT · DELETE | `/equipos/{id}` | Leer / actualizar / borrar (borra solo si no tiene historial; si lo tiene, 409) |
| POST | `/equipos` | Crear (201; 409 si el código está repetido) |
| GET | `/equipos/{id}/historial` | Préstamos y eventos del equipo |
| POST | `/prestamos` | `CALL sp_prestar_equipo` (201 / 404 / 409 / 422) |
| POST | `/prestamos/{id}/devolucion` | `CALL sp_devolver_equipo` (200 / 404 / 409) |
| GET | `/prestamos/{id}?fecha_corte=AAAA-MM-DD` | Préstamo con `fn_dias_atraso` |
| GET | `/prestamos/{id}/eventos` | Bitácora escrita por los triggers |
| GET | `/prestamos/activos` · `/reportes/prestamos-activos` | Vista `vw_prestamos_activos` |
| GET | `/reportes/catalogo` | Disponibles por categoría |
| GET | `/categorias`, `/estudiantes` | Catálogos de apoyo |
| GET | `/eventos/recientes?limite=` | Actividad reciente de la bitácora (para la consola) |

Ejemplo en PowerShell:

```powershell
Invoke-RestMethod -Method Post http://localhost:8000/prestamos -ContentType application/json -Body '{"id_estudiante":1,"id_equipo":2}'
```

## Demo (sin internet)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Pausa
```

Con `-Pausa` el script espera Enter entre los pasos. Cada ejecución crea un equipo `DEMO-<hora>`, así que la demo se puede repetir. En Linux, macOS o Git Bash: `sh scripts/demo.sh`. El guion completo está en [docs/guion.md](docs/guion.md).

## Pruebas de aceptación

Recorrido de la web en navegador (opcional; usa una instalación existente de Playwright, que no es dependencia del proyecto):

```powershell
$env:NODE_PATH="<carpeta con node_modules de Playwright>"; $env:BASE="http://localhost:8000"; node tests/web/recorrido.cjs
```

La prueba de la API:

```powershell
python tests/acceptance.py
```

La prueba crea un proyecto Compose **aislado** (`prestamos_test`, puerto 8099, volumen propio), así que no toca los datos de la demo. Construye desde cero y comprueba lo siguiente: salud, catálogo SQL (6 tablas, 2 funciones, 2 procedimientos, 2 vistas, 2 triggers, índice parcial), seed, CRUD por HTTP, préstamo → duplicado 409 → devolución → eventos, que las operaciones fallidas no cambien datos, rollback de un `CALL`, 2 y 10 solicitudes simultáneas y persistencia tras recrear ambos contenedores. Al terminar borra su proyecto (usa `--keep` para conservarlo) y guarda el informe en `tests/resultados/`.

## Versión publicada en internet

**Retirada el 1/12/2026:** el proyecto `equipa-prestamos` de Railway se borró a pedido del equipo y el enlace https://app-production-a0618b95.up.railway.app ya no responde. Lo que sigue queda como registro de cómo estaba montada.

Es un extra para compartir el proyecto. La entrega y la sustentación siguen siendo con Docker Compose y sin internet.

| Servicio | Cómo se construye | Notas |
|---|---|---|
| `app` | `app/Dockerfile`, el mismo de Compose | Se conecta a `db` por la red privada de Railway con el rol `prestamos_api` |
| `db` | `deploy/railway/db.Dockerfile` | PostgreSQL 16.6 con los scripts de `sql/` dentro de la imagen; los datos viven en un volumen. No tiene dirección pública |

- La web publicada no tiene inicio de sesión: cualquiera con el enlace puede registrar o borrar datos de prueba.
- Las claves de la base de datos son aleatorias y solo están en las variables del proyecto en Railway, no en el repositorio.
- Para publicar un cambio, desde la raíz del repositorio y con la CLI de Railway enlazada al proyecto: `railway up app --path-as-root -s app` para la web y la API, o `railway up -s db` para la imagen de la base de datos.
- Los scripts de `sql/` solo se ejecutan cuando el volumen está vacío. Para volver a los datos iniciales hay que borrar el volumen de `db` en Railway y desplegar `db` otra vez.

## Apagar sin perder datos

```powershell
docker compose down
```

`down` (sin `-v`) elimina los contenedores y conserva el volumen `pgdata`. El siguiente `docker compose up -d --wait` encuentra los mismos datos. Solo `docker compose down -v` borra el volumen y vuelve a cargar el seed.

## Regenerar el informe y la presentación

```powershell
docker run --rm -v "${PWD}:/w" -w /w python:3.12-slim sh -c "pip install -q -r docs/requirements.txt && python docs/build_docs.py"
```

El diccionario del informe sale del catálogo real de la base, exportado con `scripts/exportar_catalogo.sql` a `docs/catalogo_bd.json`.

## Problemas conocidos

- **Docker Desktop 4.70 se cierra al arrancar** con el error `initializing Inference manager … dockerInference: The file cannot be accessed by the system` (o el mismo error con `docker-secrets-engine\engine.sock`). La causa son sockets huérfanos de una sesión anterior. Para resolverlo: cierra Docker Desktop, renombra `%LOCALAPPDATA%\Docker\run` y `%LOCALAPPDATA%\docker-secrets-engine` (por ejemplo, añadiéndoles `.old`) y vuelve a abrirlo. **No uses «Reset to factory defaults»**, porque borra imágenes y volúmenes.
- Si el puerto 8000 está ocupado, levanta la app en otro puerto con `$env:APP_PORT=8080; docker compose up -d --wait`.
