# Three.js 0.180.0 (copia local fijada)

La usan la escena del inicio (`js/escena-portatil.js`) y el almacén 3D (`js/escena-almacen.js`).
No se carga desde CDN: la web debe funcionar sin internet en el aula, y la política CSP de la app
limita los scripts al propio sitio.

| Dato | Valor |
|---|---|
| Paquete | `three@0.180.0` (registro de npm) |
| Integridad del paquete (npm) | `sha512-o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w==` |
| Licencia | MIT (`LICENSE`) |
| `three.module.min.js` SHA-256 | `e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6` |
| `three.core.min.js` SHA-256 | `61ba0df005b05991361d040d8ff670e1aadfd0ce7aeebd1fdb0725957a8957de` |

Procedencia: es la misma copia verificada que usa el piloto web de Infectólogos (`PILOTO_WEB/static/vendor/three-0.180.0`), que se copió sin modificar desde `package/build/` del paquete de npm. Al copiarla aquí, el 30/11/2026, se volvieron a calcular los dos SHA-256 y coinciden con los de esta tabla.

`three.module.min.js` importa `./three.core.min.js` por ruta relativa: hay que mantener los dos archivos juntos.
