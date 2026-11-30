# Web «Equipa»: portada 3D y consola de préstamos

Actualizado el 30/11/2026. La web está en el repositorio (`app/web/`) y la sirve el mismo contenedor `app` que publica la API. El cliente sigue hablando solo con `app:8000`, como exige la guía, y no se agregó ningún contenedor.

Abrir: <http://localhost:8000/> (portada) · <http://localhost:8000/#/panel> (consola).

## Encargo y método

Se pidió una página profesional, vendible a otras instituciones, con 3D, movimiento e interacción. Debía usar lo ya construido (base de datos, API y reglas) y tomar como referencia de calidad el rediseño 3D del piloto web de Infectólogos (`SEMINARIO/INFECTOLOGOS/docs/piloto/REDISENO_VISUAL.md`).

Se siguió la oficina de *your IdeA* (`D:\Mateo\YOUR iDEa\docs\oficina\RUTAS.md`), en su ruta **Sistemas** combinada con la parte visual. No hay delegación real a los 15 agentes de la oficina en esta sesión, así que los roles se ejecutaron en orden:

| Rol de la oficina | Guía leída | Resultado |
|---|---|---|
| Dirección / descubrimiento | `idea-oficina`, `RUTAS.md` | Encargo mixto: portada comercial y consola operativa sobre la misma API |
| Arquitecto de sistemas | `idea-sistemas` | Respetar el stack (FastAPI + PostgreSQL); servir la web desde `app`; un endpoint nuevo de solo lectura |
| Especialista en movimiento 3D | `web3d-integration-patterns`, `threejs-acabado` | Un objeto protagonista con HTML primero, scroll nativo, pausa fuera de pantalla, dos niveles de calidad, respaldo estático y liberación de recursos |
| Crítico visual | `critico-visual.md`, `impeccable` | Revisión independiente: `docs/revisiones/critica-2026-11-30-equipa.md` |
| Auditor de calidad | `CALIDAD-Y-ENTREGA` (criterios) | Recorrido con Playwright y prueba de aceptación ampliada |

## Dirección visual

- **Marca del producto: Equipa**, «préstamos de equipos para campus». La paleta es la del informe y las diapositivas: azul noche `#0a1322`/`#1b2a41`, verde azulado `#0f7c80`/`#14a3a1` y ámbar `#e8912d`. El logotipo (estantes y un punto ámbar) es SVG propio. No se usan marcas ni logos de la universidad ni de terceros.
- **Profundidad por capas**, como en la referencia: un bloque azul profundo con luz verde azulada y ámbar, superficies claras para leer y registrar, sombras teñidas de azul y radios de 10, 14, 18 y 24 px.
- **Un objeto protagonista en la portada**: un portátil de aluminio construido en Three.js con geometría propia. Al cargar abre la tapa y se acomoda en unos 1,3 s, después sigue al cursor con un rango limitado y responde al desplazamiento. **Su pantalla muestra los datos reales de la base**: disponibles, préstamos activos, atrasos, barras por categoría y el préstamo con mayor atraso. Se repinta cada vez que la consola lee la API. Lo acompañan tres fichas flotantes con los colores de estado.
- **Almacén 3D en la consola**: una estantería por categoría y un objeto por equipo físico, cuya forma depende de la categoría (portátil, tableta, cámara con lente, proyector, kit). El color indica el estado real: disponible, prestado, con atraso (con pulso), mantenimiento o baja.
  - Arrastrar gira el almacén. La rueda y el gesto vertical siguen desplazando la página.
  - Al pasar el cursor aparece una ficha; al hacer clic se abre el detalle del equipo.
  - La leyenda filtra por estado.
  - Los equipos entran con una caída escalonada.
  - Debajo hay una lista equivalente que se navega con teclado.
- **Movimiento corto y con propósito**:
  - tarjetas con elevación e inclinación de hasta 3° y un brillo que sigue al cursor;
  - botones que se reducen al 97 % al presionarlos;
  - barra de carga solo si la espera supera 120 ms;
  - entrada de bloques al hacer scroll;
  - transición de vista (View Transition API) donde el navegador la admite;
  - avisos con resorte.

## Qué hace la consola (todo contra la API real)

| Vista | Interacción | Objetos de la base que usa |
|---|---|---|
| Panel | Prioridades del día, indicadores, préstamos activos con «Devolver», anillo de disponibilidad, barras por categoría y actividad reciente | `vw_prestamos_activos`, `vw_catalogo_equipos`, `fn_dias_atraso`, bitácora |
| Almacén 3D | Visor interactivo, filtros por estado, ficha al pasar, detalle al hacer clic | `vw_catalogo_equipos`, `vw_prestamos_activos` |
| Inventario | CRUD completo: buscar, filtrar, tarjetas o tabla, registrar, editar y eliminar. Si el equipo tiene historial, la FK protege el borrado y se responde 409 | tabla `equipo`, `vw_catalogo_equipos` |
| Préstamos | Asistente en tres pasos (estudiante activo → equipo disponible → plazo dentro del máximo de la categoría) y lista de activos con devolución | `sp_prestar_equipo`, `sp_devolver_equipo`, índice parcial (409) |
| Historial | Bitácora filtrable y cálculo del atraso de un préstamo a cualquier fecha de corte | `trg_prestamo_apertura`, `trg_prestamo_devolucion`, `fn_dias_atraso` |
| Sistema | Salud de la base, los ocho objetos y dónde se ven, y **prueba de concurrencia en vivo** (2, 5 o 10 solicitudes a la vez sobre un equipo; luego se devuelve el préstamo de prueba) | `sp_prestar_equipo`, índice `ux_prestamo_equipo_abierto` |
| Paleta de comandos (Ctrl + K) | Buscar equipos por código, marca o modelo; navegar; registrar | — |

## Decisiones técnicas

| Decisión | Motivo | Archivo |
|---|---|---|
| JavaScript nativo (módulos ES), sin compilación | El repositorio y Docker no necesitan Node; la imagen sigue siendo `python:3.12-slim` | `app/web/js/` |
| Three.js 0.180.0 local, con SHA-256 verificado | Debe funcionar sin internet en el aula; es la misma copia fijada del piloto de Infectólogos | `app/web/vendor/three-0.180.0/VERSION.md` |
| CSP estricta (`script-src 'self'`, `style-src 'self'`, `connect-src 'self'`) | Sin estilos ni scripts en línea: las variables CSS se escriben con `style.setProperty` y los anchos de barras usan clases | `app/src/main.py` (`cabeceras_seguridad`) |
| `Cache-Control: no-cache` en la web y la API; `immutable` en `/vendor/` | Una versión nueva se ve al recargar; la biblioteca se guarda en caché una semana | `app/src/main.py` |
| `GET /eventos/recientes` | Actividad reciente para el panel y el historial (solo lectura, rol `prestamos_api`) | `app/src/main.py` |
| Un responsable por propiedad animada | `ui.js` escribe `--rx`, `--ry`, `--mx` y `--my`; cada escena controla su canvas y `--glow-x`/`--glow-y`; CSS anima | `app/web/js/ui.js`, `escena-*.js` |
| Dos niveles de calidad | *Completa* (densidad hasta 2) o *ligera* (≤ 4 núcleos, poca memoria, ancho ≤ 760 px o render por software: densidad 1,5 y menos segmentos) | `app/web/js/three-comun.js` |
| Render bajo demanda | El render se detiene fuera de pantalla, con la pestaña oculta o en reposo con el movimiento pausado; al salir se liberan geometrías, materiales, texturas y contexto | `escena-portatil.js`, `escena-almacen.js` |
| Respaldos | Imagen SVG del portátil desde el primer render; sin WebGL2 el almacén muestra un aviso y la lista equivalente | `index.html`, `views/almacen.js` |
| Movimiento reducido | Portada estática sin canvas ni botón de pausa; animaciones de 1 ms; el almacén no gira solo | `app.css`, escenas |
| Desarrollo en vivo | `docker-compose.dev.yml` monta `app/web` sin reconstruir la imagen; la entrega usa solo `docker-compose.yml` | `docker-compose.dev.yml` |

## Verificación

| Comprobación | Comando | Resultado |
|---|---|---|
| Recorrido en navegador (Chromium 1254 sin interfaz, GPU AMD Radeon 780M) | `node tests/web/recorrido.cjs` contra un proyecto Compose aislado (`prestamos_web`, puerto 8098) | Ver `tests/resultados/web_*.md` y `docs/web/capturas/` (1440, 1024 y 390 px) |
| Aceptación ampliada (web servida por `app`, sin recursos externos, Three.js con su hash, `/eventos/recientes`) | `python tests/acceptance.py` | Ver `tests/resultados/aceptacion_*.md` |
| Escena de la portada | `document.querySelector('[data-stage]').escena` en el navegador | 1440 px, nivel completo: 12 llamadas de dibujo, 2.254 triángulos, ≈1,1 ms de CPU por cuadro con el cursor; ≈3,1 s hasta el primer cuadro con la caché vacía (biblioteca + compilación de sombreadores). Mientras tanto se ve la imagen de respaldo |

## Pendiente de verificar

- **Dispositivos reales.** El celular se probó con emulación de Chrome a 390 px y toque. Faltan un teléfono real, Safari y Firefox; Firefox no tiene transiciones de vista y navega sin ellas.
- **Equipos modestos.** El nivel ligero solo se activó por ancho de pantalla; falta probarlo en un computador de pocos núcleos.
- **Lector de pantalla.** No se probó. Los textos, botones y la lista del almacén son HTML accesible y el foco se ve, pero no se midió con una herramienta.
- **Computador del aula.** Hay que ensayar allí: `docker compose up -d --build --wait` con internet antes de la clase y después la demo sin red.
