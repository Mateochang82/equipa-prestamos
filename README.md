# Préstamos de equipos universitarios

Proyecto final de Bases de Datos (curso 2424, Universidad del Norte). Es un sistema para prestar equipos físicos (portátiles, cámaras, kits) a estudiantes. Usa PostgreSQL 16 con la lógica en la base de datos y una API REST en FastAPI. Se orquesta con Docker Compose en dos contenedores: `app` y `db`.

> README breve del hito 1. La versión completa se escribe en el hito 3.

```powershell
docker compose up -d --build --wait
```

```powershell
curl.exe http://localhost:8000/health
```
