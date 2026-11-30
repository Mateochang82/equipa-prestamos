# ESTADO del proyecto

Bitácora de hitos: comando, resultado observado, bloqueo y siguiente acción. Zona horaria America/Bogota.

## Hito 0. Entorno (30/11/2026, 13:40–13:58)

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Repositorio del curso | inspección de `D:\Mateo\UNINORTE2026-2` | No había ningún repositorio git ni un tema definido. Se creó el repo local `proyecto-final-prestamos` con el tema de reserva «Préstamos de equipos universitarios» y la rama `claude/proyecto-final-prestamos`. |
| Docker | `docker version`, `docker compose version`, `docker info` | Cliente 29.4.0 y Compose v5.1.2. Al principio el daemon no estaba disponible. |
| Fallo de Docker Desktop 4.70 | log `com.docker.backend.exe.log` | El backend se caía al arrancar: `initializing Inference manager … remove …\Docker\run\dockerInference: The file cannot be accessed by the system`. Después se cayó igual con `docker-secrets-engine\engine.sock`. La causa eran sockets AF_UNIX huérfanos del 3/11/2026. |
| Corrección | renombrar `%LOCALAPPDATA%\Docker\run` y `%LOCALAPPDATA%\docker-secrets-engine` a `*.old-20261130` (no se borró nada) | El daemon arrancó: Server 29.4.0, Docker Desktop, 16 CPU. No se usó «Reset to factory defaults». |

## Hito 1. Dos contenedores y salud con consulta a la BD (30/11/2026, 13:59)

| Comprobación | Comando | Resultado observado |
|---|---|---|
| Arranque | `docker compose up -d --build --wait` | `db` (postgres:16.6-alpine) healthy y `app` (python:3.12-slim + FastAPI) healthy. Solo `app` publica el puerto 8000; `db` expone 5432 únicamente en la red interna. |
| Inicialización | `docker compose logs db` | Se ejecutaron 01_schema … 06_seed sin errores. |
| Salud | `curl http://localhost:8000/health` | HTTP 200 `{"status":"ok","database":"prestamos","version":"PostgreSQL 16.6","tablas":6,"vistas":2,"equipos":10}` |
| Vista | `curl http://localhost:8000/prestamos/activos` | Préstamo 3 vencido con `dias_atraso: 5` y préstamo 5 vencido. |
| Commit | `git commit` en `claude/proyecto-final-prestamos` | Ver `git log`. |
| Push | — | **Bloqueo:** el repositorio no tiene remoto. Hace falta la URL del repo del curso en GitHub/GitLab o autorización para crear uno. |

Siguiente acción: prueba de aceptación completa (`tests/acceptance.py`) y después README completo, documentos y guion.
