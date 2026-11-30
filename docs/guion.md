# Guion de la sustentación (18 min + 5 min de preguntas)

Los ponentes se identifican por tema porque faltan los nombres. El equipo puede reemplazar «Ponente 1…6» por los suyos. Cada intervención remite a un archivo del repositorio o a una respuesta real del sistema. Las diapositivas son las de [presentacion.pptx](presentacion.pptx).

| # | Ponente (tema) | Diapositivas | Previsto | Medido en ensayo |
|---|---|---|---|---|
| 1 | Problema y alcance | 1–2 | 2 min | _por medir_ |
| 2 | Modelo de datos | 3–4 | 3 min | _por medir_ |
| 3 | Arquitectura y contenedores | 5–6 | 3 min | _por medir_ |
| 4 | Funciones, procedimientos, vistas y triggers | 7–8 | 4 min | _por medir_ |
| 5 | Demo en vivo de la API | 9–11 | 4 min | _por medir_ (script: 0,6 s de máquina) |
| 6 | Conclusiones | 12–13 | 2 min | _por medir_ |
| | **Total** | | **18 min** | |

La duración prevista es una propuesta. La única medición real hasta ahora es el tiempo de máquina del script de demo: 0,6 s para los 9 pasos sin pausas, medido el 30/11/2026. El tiempo oral lo debe cronometrar el equipo en el ensayo y anotarlo en la columna «Medido».

## 1. Problema y alcance · Ponente 1 · 2 min

- Hoy se presta con hojas de cálculo. Un mismo equipo puede quedar asignado dos veces y la mora se calcula a mano.
- Alcance: un préstamo es un estudiante activo con **un** equipo físico. La disponibilidad y la mora se calculan, no se guardan. Las aperturas y devoluciones quedan auditadas.
- Fuera de alcance: autenticación, reservas, multas en dinero e interfaz gráfica propia.
- Evidencia: informe, sección 1, y [sql/06_seed.sql](../sql/06_seed.sql) (casos de equipo libre, préstamo vencido y préstamo cerrado).

## 2. Modelo de datos · Ponente 2 · 3 min

- Mostrar el diagrama ER ([diagrama_er.png](diagrama_er.png)) con 6 tablas: programa, estudiante, categoria, equipo, prestamo y evento_prestamo.
- Cardinalidades: programa 1–0..N estudiante, categoria 1–0..N equipo, estudiante y equipo 1–0..N prestamo, prestamo 1–1..2 evento_prestamo.
- Claves: PK sustitutas SERIAL. Claves alternativas: `codigo_inventario`, `numero_serie` (puede ser NULL), `codigo`, `documento` y `correo` del estudiante, y `UNIQUE(id_prestamo, tipo)` en eventos.
- 3FN: la facultad está en programa, el plazo en categoria, y la disponibilidad y la mora se derivan. `fecha_limite` es un hecho propio del préstamo.
- Regla clave: el índice único parcial `ux_prestamo_equipo_abierto` ([sql/01_schema.sql](../sql/01_schema.sql)).

## 3. Arquitectura y contenedores · Ponente 3 · 3 min

- Mostrar [arquitectura.png](arquitectura.png) y [docker-compose.yml](../docker-compose.yml).
- El cliente solo habla con `app:8000`. `app` usa `DB_HOST=db` en la red `backend`, y `db` no publica su puerto.
- Healthchecks: `pg_isready` en db y `GET /health` en app. Con `depends_on: service_healthy` la app espera a que la base esté lista.
- Los scripts `sql/01…07` se cargan en `docker-entrypoint-initdb.d`. El volumen `pgdata` da la persistencia.
- Respuesta real para mostrar: `GET /health` → `{"status":"ok","version":"PostgreSQL 16.6","tablas":6,"vistas":2}`.

## 4. Lógica en la base de datos · Ponente 4 · 4 min

- **Funciones** ([02_functions.sql](../sql/02_functions.sql)): `fn_equipo_disponible` y `fn_dias_atraso(id, corte)`. Ejemplo real: el préstamo 3 del seed tiene 5 días de atraso el día en que se carga el seed (suma 1 por cada día que pasa) y 0 con `fecha_corte=2000-01-01`.
- **Procedimientos** ([03_procedures.sql](../sql/03_procedures.sql)): `sp_prestar_equipo` valida y bloquea el equipo con `FOR UPDATE`. `sp_devolver_equipo` impide una segunda devolución. Ninguno hace COMMIT: la API abre la transacción.
- **Vistas** ([04_views.sql](../sql/04_views.sql)): `vw_catalogo_equipos` y `vw_prestamos_activos` (5 tablas).
- **Triggers** ([05_triggers.sql](../sql/05_triggers.sql)): el de apertura (AFTER INSERT) y el de devolución (AFTER UPDATE, una sola vez).
- Errores: los códigos propios PR404, PR409 y PR422 se traducen a HTTP en [app/src/main.py](../app/src/main.py).

## 5. Demo en vivo · Ponente 5 · 4 min

Antes de la clase, con internet: `docker compose up -d --build --wait`. Así quedan descargadas las imágenes y construida la app. Durante la demo no hace falta internet.

Opción principal: la web **Equipa** en http://localhost:8000. No usa CDN, así que funciona sin internet.

| Paso | Dónde | Qué hacer | Qué decir | Lo que se ve |
|---|---|---|---|---|
| 1 | Portada (`#/`) | Bajar por «El recorrido» o pulsar **Reproducir recorrido** | Cada lugar del campus es una regla de la base. Los casilleros de la biblioteca son los equipos reales y el portátil de «En uso» muestra las cifras en vivo | Seis lugares con su objeto SQL y la cifra en vivo |
| 2 | Consola → Panel | Clic en **Abrir la consola** | Vistas y funciones: `vw_prestamos_activos`, `fn_dias_atraso` | Prioridades, indicadores y préstamos con atraso |
| 3 | Almacén 3D | Arrastrar, pasar el cursor y filtrar «Con atraso» | Cada objeto es un equipo físico, coloreado por su estado | Ficha del equipo y pulso rojo en los atrasados |
| 4 | Inventario | **Registrar equipo** con código `DEMO-<hora>` | CRUD sobre la tabla `equipo` | Tarjeta nueva, «Disponible» |
| 5 | Préstamos | Elegir estudiante, el equipo nuevo y el plazo → **Registrar préstamo** | `CALL sp_prestar_equipo` y el trigger de apertura | Aviso «Préstamo #N registrado» |
| 6 | Sistema | **Lanzar a la vez** con 5 solicitudes sobre un equipo libre | `FOR UPDATE` + índice único parcial | 1 aceptada (201) y 4 rechazadas (409) |
| 7 | Préstamos | **Devolver** el préstamo del paso 5 | `CALL sp_devolver_equipo`; el trigger registra la devolución una sola vez | Aviso «Devolución registrada» |
| 8 | Historial | Elegir el préstamo y cambiar la fecha de corte | Bitácora escrita por triggers; `fn_dias_atraso` con fecha de corte | APERTURA y DEVOLUCION; atraso según la fecha |
| 9 | Inventario | Abrir el equipo nuevo → **Eliminar** | La FK protege el historial | Aviso de error 409 (23503) |

Respaldo desde la terminal, también sin internet (los mismos pasos por HTTP):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Pausa
```

| Paso | Llamada | Respuesta esperada |
|---|---|---|
| 1 | `GET /health` | 200, PostgreSQL 16.6, 6 tablas |
| 2 | `GET /equipos` | 200; INV-POR-003 `disponible=False` |
| 3 | `POST /equipos` | 201 con `id_equipo` |
| 4 | `POST /prestamos` | 201 con `id_prestamo` |
| 5 | `POST /prestamos` (mismo equipo) | **409** `PR409` |
| 6 | `GET /prestamos/activos` | 200, con días de atraso |
| 7 | `POST /prestamos/{id}/devolucion` | 200 |
| 8 | `GET /prestamos/{id}/eventos` | APERTURA y DEVOLUCION |
| 9 | `DELETE /equipos/{id}` | **409** (23503) |

La documentación Swagger (http://localhost:8000/docs) sí necesita internet, porque carga sus archivos desde un CDN. Plan C si falla la red de la sala: `sh scripts/demo.sh` desde Git Bash.

Plan de contingencia si Docker no arranca en el aula: mostrar la evidencia guardada en [tests/resultados/](../tests/resultados/) y la diapositiva de pruebas, y explicar el problema conocido de Docker Desktop descrito en el README.

## 6. Conclusiones · Ponente 6 · 2 min

- Las reglas críticas viven en la base y se cumplen sin importar el cliente: también lo hacen un INSERT desde psql o diez peticiones simultáneas.
- Derivar en vez de almacenar mantiene la 3FN y evita datos desactualizados.
- Los procedimientos no hacen COMMIT, así que la API controla la transacción y un fallo no deja datos a medias.
- El sistema es reproducible: un clon limpio y `docker compose up --wait` bastan para levantarlo.
- Lecciones aprendidas del equipo: _las aporta el equipo; no están escritas aquí para no inventarlas_.

## Preguntas (5 min): respuestas breves

**¿Por qué está en 3FN?** No hay atributos multivaluados ni grupos repetidos (1FN). Todas las PK son simples, así que no hay dependencias parciales (2FN). Ningún atributo no clave depende de otro no clave: la facultad está en programa, el plazo en categoria y la disponibilidad y la mora se calculan (3FN). `fecha_limite` se guarda en préstamo porque es el plazo pactado en ese momento, no una copia del plazo de la categoría.

**Pero la bitácora repite fechas y días de atraso, ¿eso no rompe la 3FN?** `evento_prestamo` es una bitácora de auditoría. Su `detalle` y su `fecha_evento` son a propósito una instantánea de lo que pasó en ese momento, y no se actualizan. No es la fuente de verdad: la mora vigente siempre se calcula desde `prestamo` con `fn_dias_atraso`.

**¿La API entra como superusuario?** No. `sql/07_roles.sh` crea `prestamos_api`, un rol sin superusuario. Puede escribir equipos y préstamos, pero en la bitácora solo puede leer. Los triggers escriben los eventos con `SECURITY DEFINER`. La prueba de aceptación verifica que `DELETE FROM evento_prestamo` con ese rol da «permission denied».

**¿Qué pasa si dos personas prestan el mismo equipo a la vez?** `sp_prestar_equipo` bloquea la fila del equipo con `SELECT … FOR UPDATE`. La segunda transacción espera, ve el préstamo abierto y recibe 409. Además, el índice único parcial `ux_prestamo_equipo_abierto` impide un segundo préstamo abierto aunque alguien inserte directo. Prueba real: con 10 solicitudes simultáneas hubo una respuesta 201, nueve 409 y un solo préstamo abierto.

**¿Por qué procedimientos y además triggers?** El procedimiento es la operación de negocio que se invoca explícitamente: valida, bloquea, inserta y devuelve un resultado. El trigger es la reacción automática: registra la auditoría aunque el cambio no venga de la API. Por eso el evento existe incluso con un INSERT manual, y un INSERT de un préstamo ya cerrado deja tanto la APERTURA como la DEVOLUCION. El dueño del esquema (un superusuario) sí podría desactivar triggers o borrar filas. Eso se controla con roles, no con triggers.

**¿Cómo funciona el rollback?** Cada petición HTTP es una transacción. psycopg hace COMMIT si termina bien y ROLLBACK si hay error. Los procedimientos no hacen COMMIT interno, así que el préstamo y su evento se confirman o se revierten juntos. Prueba: `BEGIN; CALL sp_prestar_equipo(...); ROLLBACK;` deja los conteos de préstamos y eventos iguales. Las solicitudes rechazadas (404/422) tampoco cambian nada.

**¿Se pierden los datos si se reinician los contenedores?** No. PostgreSQL guarda sus archivos en el volumen `pgdata`. `docker compose down` y `up --force-recreate` crean contenedores nuevos que montan el mismo volumen. La prueba de aceptación lo verifica leyendo por HTTP un equipo creado antes de recrearlos. Solo `down -v` borra el volumen.

## Ensayo en el computador del aula

1. Instalar Docker Desktop y Git, y clonar el repositorio en la rama `claude/proyecto-final-prestamos`.
2. **Con internet**, ejecutar `docker compose up -d --build --wait` para descargar las imágenes y construir la app.
3. Ejecutar `python tests/acceptance.py` si hay Python. Debe terminar con todas las comprobaciones OK. Si no hay Python, basta con `curl.exe http://localhost:8000/health`.
4. Desconectar la red, abrir http://localhost:8000 y recorrer los 9 pasos de la web; probar también `scripts\demo.ps1 -Pausa`. Las dos opciones deben funcionar sin internet.
5. Cronometrar cada intervención y anotarla en la columna «Medido». Ajustar si el total pasa de 20 minutos.
6. Proyectar la terminal con letra grande (Ctrl + rueda del ratón) y comprobar que se lee desde el fondo del salón.
7. Antes de exponer: `docker compose up -d --wait`. Al terminar: `docker compose down` (sin `-v`).
