# Web «Equipa»: portada 3D y consola de préstamos

Actualizado el 30/11/2026. La web está en el repositorio (`app/web/`) y la sirve el mismo contenedor `app` que publica la API. El cliente sigue hablando solo con `app:8000`, como exige la guía, y no se agregó ningún contenedor.

Abrir: <http://localhost:8000/> (portada) · <http://localhost:8000/#/panel> (consola).

## Encargo y referencia

Se pidió una página profesional, vendible a otras instituciones, con 3D, movimiento e interacción. Debía usar lo ya construido (base de datos, API y reglas) y **parecerse a ACM Systems**: la plataforma de operaciones del Seminario (`SEMINARIO/FERIA_OPERACIONES`). De ese proyecto se tomaron, adaptados al dominio de préstamos:

| De ACM Systems | En Equipa | Archivo |
|---|---|---|
| Identidad: grafito `#0f1719`, menta `#9ee6ce`, ámbar `#ffbe74`, coral `#ed9b86`; IBM Plex Sans y Sans Condensed (OFL, servidas localmente) | La misma paleta y tipografía en la portada y en la consola | `css/app.css`, `fonts/` |
| «El circuito de la operación»: maqueta 3D con seis estaciones sobre un riel, radios a un núcleo y una unidad que recorre el circuito | **«El circuito del préstamo»**. Las estaciones son Catálogo, Solicitud, Préstamo (lector y candado = `FOR UPDATE`), En uso (portátil con la **pantalla en vivo** y reloj del plazo), Devolución (buzón) y Bitácora (registros y sello). El núcleo es la base de datos y lleva la marca de Equipa. El portátil cambia de estado: disponible (contorno menta), prestado (ámbar), con atraso (coral), devuelto (menta) y registrado (tarjeta sellada) | `js/escena-circuito.js` |
| Recorrido fijado con scroll nativo, selector de seis pasos, «Reproducir recorrido», clic en una estación | Igual. Cada paso muestra la **regla de la base** que lo sostiene y una cifra en vivo | `js/portada.js`, `index.html` |
| «El mismo sistema, tres maneras de verlo» | «El mismo registro, tres maneras de verlo»: Almacén, Préstamos activos y Bitácora, **leídos en vivo de la API** (solo lectura) | `js/portada.js` |
| Laboratorio con deslizadores | Laboratorio de concurrencia: 2–24 solicitudes simultáneas, de las que una se acepta y las demás reciben 409. Es un ejemplo en el navegador; la prueba real contra la base está en Consola → Sistema | `js/portada.js` |
| Aplicación: barra grafito con pestañas subrayadas en menta, fondo papel menta, tira de estaciones con dibujos isométricos, «Qué necesita atención» y «Qué se recomienda» | Igual en el Panel, con los conteos reales (disponibles, prestados, con atraso, mantenimiento, de baja, eventos de hoy) | `js/views/panel.js` |

La escena 3D se adaptó del código de la maqueta de ACM Systems (`static/modulos/escena3d.js`), un proyecto del mismo estudio, sobre Three.js 0.180.0. Se cambiaron las estaciones, la unidad, el núcleo y la marca, y se agregó la pantalla en vivo.

## Oficina de *your IdeA*

Se siguió la oficina (`D:\Mateo\YOUR iDEa\docs\oficina\RUTAS.md`) en la ruta **Sistemas**, combinada con la parte visual. En esta sesión los agentes de la oficina no se pueden invocar directamente, así que los roles se ejecutaron en orden y la crítica visual se encargó a un subagente independiente con el rol `critico-visual`.

| Rol | Guía | Resultado |
|---|---|---|
| Dirección y descubrimiento | `idea-oficina`, `RUTAS.md` | Encargo mixto: portada comercial y consola operativa sobre la misma API |
| Arquitecto de sistemas | `idea-sistemas` | Respetar el stack, servir la web desde `app` y agregar dos lecturas: `GET /eventos/recientes` y conteos en `/health` |
| Especialista en movimiento 3D | `web3d-integration-patterns`, `threejs-acabado` | Contenido HTML primero, scroll nativo, render solo cuando hace falta y pausa fuera de pantalla, regulador de calidad, póster de respaldo y liberación de recursos |
| Crítico visual | `critico-visual.md`, `impeccable` | `docs/revisiones/critica-2026-11-30-equipa.md` (primera versión). Cómo se atendió: ver abajo |
| Auditor de calidad | criterios de `CALIDAD-Y-ENTREGA` | Recorrido con Playwright y prueba de aceptación ampliada |

### Hallazgos de la crítica y cómo se atendieron

| Hallazgo | Estado |
|---|---|
| El almacén 3D se veía pequeño y con niebla en celular | Las estanterías se acomodan en cuadrícula según la proporción (2 columnas en celular, 3 + 2 en escritorio). El encuadre usa el ancho y el alto, y la niebla se ajusta a la distancia de la cámara |
| El 3D de la portada se cortaba contra un borde invisible | Ya no aplica: la portada nueva es la maqueta de ACM sobre un escenario fijo a pantalla completa |
| «Devolver» quedaba recortado en la tabla del panel y el selector del historial desbordaba | El panel ahora muestra una lista de atención con botones visibles; los campos tienen `width: 100%` y `min-width: 0` |
| Las vistas operativas mostraban nombres internos de la base | Solo quedan en Sistema, en el recorrido de la portada (donde explican la regla) y en las ventanas de la consola |
| «01» repetido en «Para quién» y otros detalles de la versión anterior | Ya no aplica: esas secciones se rediseñaron |

## Qué hace la consola (todo contra la API real)

| Vista | Interacción | Objetos de la base |
|---|---|---|
| Panel | Tira de estaciones, qué necesita atención (con «Registrar devolución»), qué se recomienda, disponibilidad y actividad | `vw_prestamos_activos`, `vw_catalogo_equipos`, `fn_dias_atraso`, bitácora |
| Almacén 3D | Girar arrastrando, ficha al pasar el cursor, detalle con un clic, filtros por estado y lista accesible equivalente | `vw_catalogo_equipos`, `vw_prestamos_activos` |
| Inventario | CRUD completo, con tarjetas o tabla. Si el equipo tiene historial, la FK protege el borrado (409) | `equipo`, `vw_catalogo_equipos` |
| Préstamos | Asistente estudiante → equipo disponible → plazo, y devolución | `sp_prestar_equipo`, `sp_devolver_equipo` |
| Historial | Bitácora filtrable y atraso a una fecha de corte | triggers, `fn_dias_atraso` |
| Sistema | Salud, los ocho objetos y la **prueba de concurrencia en vivo** contra la base | `sp_prestar_equipo`, `ux_prestamo_equipo_abierto` |
| Ctrl + K | Buscar equipos y acciones | — |

## Decisiones técnicas

| Decisión | Motivo | Archivo |
|---|---|---|
| JavaScript nativo (módulos ES), sin compilación | La imagen sigue siendo `python:3.12-slim`, sin Node | `app/web/js/` |
| Three.js 0.180.0 y fuentes IBM Plex locales | Debe funcionar sin internet en el aula | `vendor/three-0.180.0/VERSION.md`, `fonts/LICENCIA-IBM-Plex-OFL.txt` |
| CSP estricta (`script-src 'self'`, `style-src 'self'`) | Sin estilos ni scripts en línea: las variables CSS se escriben con `style.setProperty` | `app/src/main.py` |
| `Cache-Control: no-cache` en la web y `immutable` en `/vendor/` | Una versión nueva se ve al recargar | `app/src/main.py` |
| La maqueta se carga después de `load` | El primer pintado es HTML con el póster SVG (`img/maqueta.svg`) | `js/portada.js` |
| Regulador de calidad | Si el equipo no sostiene el ritmo, baja primero la densidad de píxeles y luego las sombras | `js/escena-circuito.js` |
| Movimiento reducido | La maqueta se dibuja quieta (un cuadro por cambio), el recorrido no se fija y las animaciones CSS se anulan | `portada.js`, `app.css` |
| Sin WebGL2, `?3d=0` o contexto perdido | Se mantienen el póster y el selector de pasos con sus fichas | `portada.js` |

## Verificación

| Comprobación | Comando | Resultado |
|---|---|---|
| Recorrido en navegador (Chromium 1254 sin interfaz, GPU AMD Radeon 780M) | `node tests/web/recorrido.cjs` contra un proyecto Compose aislado | Ver el último `tests/resultados/web_*.md` y `docs/web/capturas/` (1440, 1024 y 390 px) |
| Aceptación (API, web servida por `app`, sin recursos externos, hash de Three.js) | `python tests/acceptance.py` | Ver el último `tests/resultados/aceptacion_*.md` |
| Rendimiento de la maqueta | `document.querySelector('#escenario').escena` | 1440 × 900: unas 142 llamadas de dibujo, unos 17.800 triángulos, sombras activas y 2,6–2,9 ms de CPU por cuadro una vez estable |

## Pendiente de verificar

- Teléfono real, Safari y Firefox. El celular se probó con emulación de Chrome.
- Un computador modesto, para comprobar que el regulador de calidad actúa.
- Un lector de pantalla.
- El computador del aula: antes de la clase, con internet, ejecutar `docker compose up -d --build --wait`; la demo después funciona sin red.
- Un póster de respaldo renderizado desde la propia maqueta. Ahora es un SVG simplificado que se ve mientras carga el 3D o si no hay WebGL.
