// Cliente HTTP de la consola. Habla solo con la app (mismo origen) y traduce los errores
// de la API ({detail: {sqlstate, mensaje}} o la validación de FastAPI) a mensajes legibles.
const bar = document.querySelector('[data-loadbar]');
let pending = 0;
let barTimer = 0;

function busy(delta) {
  pending = Math.max(0, pending + delta);
  if (pending > 0 && !barTimer && !bar.classList.contains('is-on')) {
    // La barra solo aparece si la espera supera 120 ms.
    barTimer = setTimeout(() => { barTimer = 0; if (pending > 0) bar.classList.add('is-on'); }, 120);
  }
  if (pending === 0) { clearTimeout(barTimer); barTimer = 0; bar.classList.remove('is-on'); }
}

export class ApiError extends Error {
  constructor(status, detail) {
    super(describe(status, detail));
    this.status = status;
    this.sqlstate = detail && detail.sqlstate ? detail.sqlstate : null;
    this.detail = detail;
  }
}

const CAMPOS = { codigo_inventario: 'Código de inventario', id_categoria: 'Categoría', marca: 'Marca', modelo: 'Modelo',
  numero_serie: 'Número de serie', id_estudiante: 'Estudiante', id_equipo: 'Equipo', dias: 'Días', estado: 'Estado', nombre_usuario: 'Usuario', nombre_completo: 'Nombre completo', clave: 'Clave', rol: 'Rol' };

function describe(status, detail) {
  if (detail && typeof detail === 'object' && !Array.isArray(detail) && detail.mensaje) return traducir(detail.mensaje);
  if (Array.isArray(detail)) {
    return detail.map((d) => {
      const campo = CAMPOS[d.loc ? d.loc[d.loc.length - 1] : ''] || 'Dato';
      return `${campo}: ${d.msg}`;
    }).join(' · ');
  }
  if (status === 0) return 'No hay conexión con la aplicación.';
  return `La aplicación respondió ${status}.`;
}

// Mensajes del motor que se muestran en lenguaje llano.
function traducir(m) {
  if (/equipo_codigo_inventario_key/.test(m)) return 'Ya existe un equipo con ese código de inventario.';
  if (/equipo_numero_serie_key/.test(m)) return 'Ya existe un equipo con ese número de serie.';
  if (/prestamo_id_equipo_fkey/.test(m)) return 'El equipo tiene historial de préstamos: la base protege ese registro y no permite borrarlo.';
  if (/equipo_id_categoria_fkey/.test(m)) return 'La categoría no existe.';
  if (/ux_prestamo_equipo_abierto/.test(m)) return 'Ese equipo ya tiene un préstamo abierto.';
  if (/usuario_nombre_usuario_key/.test(m)) return 'Ya existe un usuario con ese nombre.';
  if (/usuario_nombre_usuario_check/.test(m)) return 'El usuario solo admite minúsculas, números, punto o guion (3 a 30).';
  return m;
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  busy(+1);
  try {
    let res;
    try {
      const headers = body !== undefined ? { 'Content-Type': 'application/json' } : {};
      // Token de sesión (niveles de seguridad): lo valida la base con fn_usuario_de_sesion.
      try { const s = JSON.parse(sessionStorage.getItem('equipa.usuario')); if (s && s.token) headers.Authorization = `Bearer ${s.token}`; } catch { /* sin sesión */ }
      res = await fetch(path, {
        method, signal, headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new ApiError(0, null);
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) throw new ApiError(res.status, data && data.detail);
    return data;
  } finally {
    busy(-1);
  }
}
