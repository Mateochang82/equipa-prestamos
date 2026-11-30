# Web «Equipa»: portada 3D y consola de préstamos

Actualizado el 30/11/2026. La web está en el repositorio (`app/web/`) y la sirve el mismo contenedor `app` que publica la API. El cliente sigue hablando solo con `app:8000`, como exige la guía, y no se agregó ningún contenedor.

Abrir: <http://localhost:8000/> (portada) · <http://localhost:8000/#/panel> (consola).

## Encargo y referencia

Se pidió una página profesional y vendible, **en 3D y con mucha interacción, como ACM Systems** (`SEMINARIO/FERIA_OPERACIONES`). Debía usar lo ya construido (base de datos, API y reglas). El usuario aclaró después que lo importante era el tipo de experiencia 3D, no copiar la maqueta. La primera versión, que sí calcaba la identidad y la maqueta de ACM, quedó etiquetada en git como `version-estilo-acm`.

**De ACM Systems se conservan los recursos de interacción:** una escena viva que gira sola y responde al cursor; un recorrido fijado con scroll nativo, en el que la cámara viaja de estación en estación; un selector de seis pasos y «Reproducir recorrido»; clic en una estación de la escena; acciones en bucle en la estación activa; un laboratorio interactivo; ventanas con datos y un póster de respaldo sin WebGL. El controlador de la portada (`js/portada.js`) adapta esa lógica.

**Lo propio de Equipa:**

| Parte | Diseño | Archivo |
|---|---|---|
| Identidad | La paleta del informe y las diapositivas: azul noche `#0b1424`/`#1b2a41`, verde azulado `#14a3a1`/`#5fd0c8` y ámbar `#f0a046`/`#ffc073`, sobre papel cálido `#f5f3ee`. Titulares en **Instrument Serif** (con cursiva verde azulada) y texto en **Instrument Sans**, las dos con licencia OFL y servidas localmente. Botones píldora ámbar | `css/app.css`, `fonts/` |
| Escena 3D **«El campus del préstamo»** | Una isla flotante con sendero, árboles, fuente, faroles y luciérnagas. Seis lugares: la **biblioteca**, cuya pared de casilleros representa los **equipos reales de la base**, cada uno con el color de su estado (los atrasados laten); el **kiosco** de solicitud; el **mostrador** con candado (`FOR UPDATE`); la **zona de estudio**, con el portátil que muestra las cifras en vivo y la torre del reloj del plazo; el **buzón** de devolución; y la **torre de la base de datos**, con los registros de la bitácora. Un **estudiante** recorre el sendero con el portátil, que cambia de color: disponible, prestado, con atraso y devuelto. Los carteles flotantes nombran cada lugar | `js/escena-campus.js` |
| Secciones | «Lo que la base sabe, ahora mismo», con pestañas horizontales sobre una ventana en vivo; el laboratorio invertido (sección oscura con tarjeta clara); y las cifras del proyecto con preguntas frecuentes | `index.html`, `js/portada.js` |
| Consola | Barra azul noche con pestañas subrayadas en ámbar, titulares serif, tira de estaciones isométricas con la paleta propia, «Qué necesita atención» y «Qué se recomienda» | `js/views/panel.js` |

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
| El 3D de la portada se cortaba contra un borde invisible | Ya no aplica: la escena actual ocupa un escenario fijo a pantalla completa |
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
| Rendimiento de la escena del campus | `document.querySelector('#escenario').escena` | 1440 × 900: unas 211 llamadas de dibujo, unos 9.600 triángulos, sombras activas y unos 2,7 ms de CPU por cuadro una vez estable |

## Pendiente de verificar

- Teléfono real, Safari y Firefox. El celular se probó con emulación de Chrome.
- Un computador modesto, para comprobar que el regulador de calidad actúa.
- Un lector de pantalla.
- El computador del aula: antes de la clase, con internet, ejecutar `docker compose up -d --build --wait`; la demo después funciona sin red.
- Un póster de respaldo renderizado desde la propia escena. Ahora es un SVG simplificado de la isla que se ve mientras carga el 3D o si no hay WebGL.
