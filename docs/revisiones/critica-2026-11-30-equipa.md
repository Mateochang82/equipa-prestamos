# Crítica visual

Cliente: Equipa (proyecto final de Bases de Datos, sistema de préstamos de equipos) · Página o sección: portada y las seis vistas de la consola · Fecha: 30/11/2026 · Revisor: crítico visual · Versión revisada: `app/web/` en el estado servido en http://localhost:8098 el 30/11/2026 hacia las 15:30 (`app.css` modificado a las 15:27, después de las capturas del equipo) · Anchos: 1440 × 1000 y 390 × 844, más 1024 × 768 en la tabla del panel · Navegador: Chromium 1254 (Playwright, sin interfaz, ANGLE/D3D11)

Ejecución: completa. Se revisaron primero las capturas del equipo (`docs/web/capturas/`) y luego se tomaron capturas nuevas, porque varias del equipo eran anteriores al último cambio de CSS (el icono de búsqueda del asistente y la leyenda del almacén en celular ya están corregidos en el servidor). Consola del navegador: sin errores ni avisos en las dos anchuras (`consola-y-teclado.txt`). Medidas del DOM en `medidas.txt`. Solo lectura: no se crearon equipos ni préstamos. No se evaluó rendimiento.

Qué estaba deliberadamente sin terminar o fuera de alcance: autenticación y usuarios, precios y testimonios. Las secciones tenues de `*-02-portada-completa.png` son la transición de entrada y no se cuentan.

Referencia de calidad: `INFECTOLOGOS/docs/piloto/REDISENO_VISUAL.md` y sus capturas (`escritorio-03-inicio-administrador.png`). Equipa cumple su vocabulario (bloque oscuro con objeto 3D y prioridades, barra lateral oscura con píldora blanca y barra de acento, tarjetas blancas con sombra teñida) y en la portada lo supera. La brecha está en el almacén 3D y en los acabados de las vistas.

## Capturas

Todas en `docs/revisiones/2026-11-30-equipa/`.

- Primer pantallazo escritorio: `1440-a-portada-primer-pantallazo.png`; recorte ampliado del 3D: `1440-z-hero-derecha-x2.png`
- Primer pantallazo móvil: `390-a-portada-primer-pantallazo.png`, `390-z-hero-final.png`
- Sección representativa: `1440-v-almacen.png`, `390-v-almacen.png`, `390-z-almacen-escena.png`, `1440-v-panel-completo.png`, `1440-z-panel-tabla.png`
- Portada completa ya revelada: `1440-b2-portada-completa-revelada.png`, `390-b2-portada-completa-revelada.png`
- Pie: `1440-c-portada-pie.png`, `390-c-portada-pie.png`
- Movimiento reducido: `1440-r-portada-movimiento-reducido.png`, `1440-r-almacen-movimiento-reducido.png`
- Teclado: `1440-k-tab-2.png`, `1440-k-tab-7.png` (foco visible; orden: saltar al contenido → marca → navegación → «Abrir consola» → CTA del hero)
- Scripts: `capturar.js`, `capturar2.js`, `capturar3.js`

## Criterios visuales de salida

| Criterio | Estado | Nota |
| --- | --- | --- |
| Identidad explicable desde el negocio | resuelto | Azul noche, verde azulado y ámbar aplicados con disciplina. El ámbar marca la acción y el atraso, y el verde marca lo disponible. Coincide con los colores de estado del almacén y de las fichas |
| Jerarquía: oferta y acción en el primer pantallazo | resuelto | A 1440 px se ven el titular, el CTA ámbar y tres cifras en vivo. A 390 px el CTA principal queda dentro del primer pantallazo (y ≈ 765–810) |
| Recurso protagonista: calidad, recorte, material, tamaño | corregible | El portátil de la portada tiene buena calidad, pero los cubos y el halo se cortan contra el borde del lienzo (problema 2). El almacén, que es el 3D de la consola, se ve pequeño en escritorio y casi invisible en celular (problema 1) |
| Composición con ritmo deliberado | resuelto | La portada alterna fondo claro y oscuro, y la consola sigue la estructura de la referencia |
| Movimiento con motivo, respuesta táctil y estado final | resuelto con reserva | Pausa disponible y foco visible. Con movimiento reducido se muestra un respaldo SVG plano que está muy por debajo del 3D (ver observaciones) |
| Móvil conserva intención y utilidad | corregible | No hay desplazamiento horizontal en ninguna vista. El almacén pierde su función en celular, y hay dos solapes en la portada |
| Coherencia en pie, formularios y secciones posteriores | corregible | La acción «Devolver» queda recortada en el panel, el selector del historial se monta sobre la fecha y las tarjetas de «Para quién» repiten «01» (problema 3 y observaciones) |

## Tres problemas prioritarios

### 1. El almacén 3D, la pieza distintiva de la consola, casi no se ve en celular y ocupa un tercio del lienzo en escritorio

- **Dónde:** vista Almacén 3D. A 390 px las estanterías son siluetas grises, con rótulos y equipos ilegibles bajo una niebla oscura. A 1440 px las estanterías ocupan unos 190 de los 560 px de alto del lienzo, y el 40 % inferior es suelo vacío.
- **Captura:** `390-z-almacen-escena.png`, `390-v-almacen.png`, `1440-v-almacen.png`.
- **Causa probable:** código del encuadre y de la niebla. En `js/escena-almacen.js` el encuadre (`redimensionar`, líneas 141–145) solo ajusta el ancho, para que las cinco estanterías (unas 13,7 unidades) quepan siempre en una fila. En vertical (aspecto ≈ 0,78) eso da una distancia de unos 31, que se limita a 26. La niebla es fija, `new THREE.Fog(0x0a1322, 14, 30)` en la línea 26, así que a distancia 26 todo queda niebla en cerca de un 75 %. En escritorio la distancia (≈ 13,6) evita la niebla, pero el ancho manda y la altura sobra.
- **Cambio propuesto:**
  - **Niebla relativa a la cámara.** En `redimensionar` y en cada cambio de zoom, `scene.fog.near = orbita.dist * 0.9; scene.fog.far = orbita.dist + 16;`.
  - **Distribución según el aspecto.**
    - Si `camera.aspect < 1`, colocar las estanterías en dos filas (3 + 2) o en arco cerrado. Otra opción: encuadrar solo 2–3 estanterías y dejar que el giro y el arrastre lleven a las demás, con `Math.min(26, …)` sustituido por un encuadre por altura.
    - En escritorio, encuadrar también por altura y quedarse con la distancia menor entre `fitW` y `fitH`, con un margen del 10 %. Opcionalmente, bajar `.warehouse` en `css/app.css` a `height: clamp(420px, 52vh, 500px)` a partir de 1180 px.
  - **Equipos más reconocibles por categoría** (opcional). Hoy son bloques casi iguales; la cámara con lente es la única distinta. Por ejemplo, una tapa abierta en los portátiles y una pantalla más delgada en las tabletas, con la geometría redondeada que ya usa `cajaRedondeada`.
- **Criterio de cierre observable:**
  - A 390 × 844 se leen los cinco rótulos de categoría a ≥ 10 px, y los colores de estado de cada equipo se distinguen sin ampliar.
  - A 1440 × 1000 las estanterías ocupan al menos el 55 % del alto del lienzo, sin cortar ninguna a lo ancho.
  - Con el giro automático no aparece niebla sobre las estanterías.

### 2. El 3D de la portada se corta contra un rectángulo invisible: cubos truncados y halo con borde recto

- **Dónde:** portada, hero, a 1440 y a 390 px. El cubo ámbar y el cubo rojo quedan cortados en vertical en x ≈ 1368, y el cubo verde se acerca al borde izquierdo. El halo verde forma un rectángulo tenue con bordes duros, que se ve a la izquierda del portátil (x ≈ 757, y ≈ 540–620) y en su borde inferior. A 390 px pasa lo mismo con el cubo rojo y el ámbar, y la franja del halo se ve bajo el portátil.
- **Captura:** `1440-z-hero-derecha-x2.png`, `1440-k-tab-7.png`, `390-a-portada-primer-pantallazo.png`.
- **Causa probable:** encuadre y recurso. En `js/escena-portatil.js` (`redimensionar`, línea ~133) el ancho encuadrado es `fitW = 4.7 / …`, es decir ±2,35 unidades. Los cubos están en x = −2,25, 2,3 y 1,85, miden 0,42 y además se desplazan con el puntero (`u.x + puntero.x * 0.25 * (u.z + 1.5)`), así que salen del lienzo. El halo es un `PlaneGeometry(6, 4.4)` en mezcla aditiva: es más ancho que el área visible y su degradado todavía no llega a 0 donde el lienzo lo corta. El canvas es transparente y `.stage` no tiene máscara, por eso el corte se ve como un borde recto.
- **Cambio propuesto:**
  - Ampliar el ancho encuadrado a ~5,6 (`fitW = 5.6 / …`) o acercar los cubos a |x| ≤ 1,8, y limitar el paralaje para que el cubo no supere el 92 % del ancho.
  - Reducir el halo a `PlaneGeometry(4.4, 3.4)` (≤ el ancho visible), o hacer que su degradado llegue a 0 en el 0,8.
  - Como red de seguridad en `css/app.css`: `.stage canvas { mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 70%, transparent 100%); }` (permitido por la CSP porque está en la hoja de estilos).
- **Criterio de cierre observable:**
  - En `1440-z-hero-derecha-x2.png`, repetida moviendo el puntero a las cuatro esquinas del hero, ningún cubo toca el borde del lienzo.
  - No se distingue ningún borde recto del halo al subir el contraste de la captura.
  - Lo mismo se cumple a 390 px.

### 3. Acciones y campos recortados en la consola: «Devolver» escondido en el panel y selector montado sobre la fecha en el historial

- **Dónde:**
  - **Panel, «Préstamos activos», a 1440 y a 1024 px.** El botón «Devolver», la acción principal de cada fila, aparece cortado («De») y solo se alcanza desplazando la tabla en horizontal: tabla de 711 px dentro de un contenedor de 644 px a 1440 px, y de 665 px a 1024 px.
  - **Historial, «Atraso a una fecha de corte», a 1440 px.** El selector «#10 · INV-POR-001 · Camila…» mide 296 px en una columna de 173 px y queda debajo del campo de fecha.
- **Captura:** `1440-v-panel-completo.png`, `1440-z-panel-tabla.png`, `1440-v-historial.png`, `1440-z-historial-form.png`; medidas en `medidas.txt`.
- **Causa probable:** CSS y marcado.
  - En el panel, la tabla tiene cinco columnas con `nowrap` dentro de la columna izquierda de `.grid-2` (`minmax(0, 1.7fr) minmax(0, 1fr)`), y el botón de texto e icono es lo que no cabe.
  - En el historial, el `select.select` de `.form-row` no tiene `width: 100%` ni `min-width: 0`, así que toma el ancho de su opción más larga y desborda la celda de la cuadrícula.
- **Cambio propuesto:**
  - **Panel.** En `js/views/panel.js`, convertir el botón en icono con texto accesible: `class="btn btn-sm btn-teal btn-icon" aria-label="Devolver préstamo #id" title="Devolver"` y `<span class="sr-only">Devolver</span>`. Otra opción: ocultar la línea secundaria de «Equipo» (`.sub`) por debajo de 1500 px, o pasar la tabla a ancho completo y «Disponibilidad» debajo. Criterio CSS alternativo: `.grid-2 { grid-template-columns: minmax(0, 2.1fr) minmax(300px, 1fr); }`, medido hasta que la tabla quepa.
  - **Historial.** En `css/app.css`: `.field select, .field input { width: 100%; min-width: 0; } .form-row > .field { min-width: 0; }`, y truncar el texto de la opción o dejar el selector en ancho completo (`.form-row` en una columna dentro de ese panel).
- **Criterio de cierre observable:**
  - A 1440 y a 1024 px, `tableScroll ≤ wrapClient` en `.table-wrap` del panel, y el botón de devolver es visible y activable con Tab en las tres filas.
  - En el historial, el borde derecho del selector queda a la izquierda del borde izquierdo de la fecha, con al menos 12 px de separación.

## Qué conservar

- **El portátil 3D de la portada con datos reales en su pantalla** (`1440-z-hero-derecha-x2.png`): materiales limpios, pantalla legible, buena sombra de contacto y cifras que coinciden con las tarjetas en vivo (7 / 3 / 2). Es el recurso más vendible del sitio y está a la altura del vial de la referencia. Hay que corregir solo el encuadre, no el objeto.
- **El sistema de color de estados**, coherente en cuatro lugares (fichas de inventario, leyenda del almacén, equipos 3D y carriles de la prueba de concurrencia), y la barra lateral con píldora blanca y barra ámbar, fiel a la referencia.
- **La vista Sistema con la prueba de concurrencia en vivo** (`docs/web/capturas/1440-12-concurrencia.png`): cinco carriles, uno verde y cuatro rojos con el código 409 y un resumen en lenguaje llano. Convierte una regla de base de datos en algo que se ve, y es un argumento de venta propio.

## Otras observaciones

- **Portada, «Para quién», a 1440 y a 390 px.** Las tres tarjetas muestran «01» de fondo (`1440-b2-portada-completa-revelada.png`). `.audience` reutiliza `.step` sin `counter-reset`. Como no es una secuencia, conviene ocultar el número: `.audience .step::before { content: none; }`.
- **Portada a 390 px.** El indicador «DESLIZA» se monta sobre la línea «Datos en vivo desde PostgreSQL · actualizado…» (`390-z-hero-final.png`). Se puede ocultar `.scroll-cue` por debajo de 640 px o dejarle espacio en el padding inferior del hero.
- **Portada a 390 px, Arquitectura.** La flecha girada atraviesa la etiqueta «HTTP :8000» (`390-z-arquitectura.png`), porque `.arch-link` gira el SVG y el texto juntos. Hay que separar la etiqueta y ponerla al lado de la flecha.
- **Movimiento reducido.** El respaldo es un SVG plano (barras genéricas y una base trapezoidal; `1440-r-portada-movimiento-reducido.png`), muy por debajo del 3D. La referencia usa una imagen prerenderizada del mismo objeto. Se puede exportar un `.webp` del portátil desde la propia escena y servirlo como respaldo local.
- **Nombres internos de la base en la interfaz de operación.** Se ven «vw_prestamos_activos», «Desde vw_catalogo_equipos», «(fn_dias_atraso)» y «GET /prestamos/{id}?fecha_corte=». Para un comprador suenan a demostración técnica. Ver la pregunta 1.
- **Almacén a 390 px.** La leyenda se desplaza en horizontal, y el último chip queda cortado sin señal de que hay más. Basta un degradado de desvanecimiento en el borde derecho de `.wh-legend`.
- **Barra superior de la portada a 390 px.** El subtítulo de marca ocupa dos líneas («PRÉSTAMOS PARA / CAMPUS») y la barra fija mide unos 83 px. Se puede ocultar `.brand small` por debajo de 420 px.
- **Panel, «Disponibilidad».** La leyenda «Prestados o fuera de servicio» se parte en dos líneas junto a «Disponibles» y queda descompensada (`1440-v-panel-completo.png`).
- **1440 × 1000.** El hero termina en 880 px (`min(100vh, 880px)`) y deja una franja clara vacía de 120 px al pie del primer pantallazo. No es grave, pero se lee como un corte sin contenido.

## Preguntas que podrían cambiar la dirección

1. **¿La consola es para el comprador o para el evaluador del curso?** Si debe venderse a otras instituciones, los nombres de vistas, funciones y rutas de la API deberían vivir solo en la vista Sistema, o salir al pasar el cursor, y no en los subtítulos de Panel e Historial. Si la prioridad es la calificación de Bases de Datos, conviene dejarlos y aceptar que la consola se lee como demostración.
2. **¿Debe decir el pie «Proyecto final de Bases de Datos (curso 2424), Universidad del Norte»?** Es honesto y coherente con no inventar clientes, pero choca con el objetivo comercial. Una alternativa es una línea neutra («Hecho con PostgreSQL 16 · FastAPI · Docker») y el crédito académico en la documentación.

## Verificación posterior (la rellena el crítico tras las correcciones)

| Problema | Resuelto / no resuelto | Captura |
| --- | --- | --- |
| 1. Almacén 3D legible a 390 y a 1440 px | | |
| 2. 3D de la portada sin cortes ni halo rectangular | | |
| 3. «Devolver» visible en el panel y selector del historial sin solape | | |
