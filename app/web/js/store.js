// Estado compartido de la consola: una sola lectura de la API alimenta portada, vistas y escenas 3D.
// Nada se inventa en el navegador: todo viene de las vistas y funciones de PostgreSQL.
import { api } from './api.js';

const listeners = new Set();

export const store = {
  equipos: [],      // vw_catalogo_equipos
  activos: [],      // vw_prestamos_activos
  categorias: [],
  estudiantes: [],
  eventos: [],      // bitácora reciente (triggers)
  salud: null,
  cargadoEn: null,
  error: null,
};

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => { try { fn(store); } catch (e) { console.error(e); } }); }

let inflight = null;
export function refresh() {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const [salud, equipos, activos, categorias, estudiantes, eventos] = await Promise.all([
        api('/health'), api('/equipos'), api('/prestamos/activos'), api('/categorias'), api('/estudiantes'),
        api('/eventos/recientes?limite=20'),
      ]);
      Object.assign(store, { salud, equipos, activos, categorias, estudiantes, eventos, cargadoEn: new Date(), error: null });
    } catch (e) {
      store.error = e;
    } finally {
      inflight = null;
      emit();
    }
    return store;
  })();
  return inflight;
}

// Estado operativo de cada equipo (para tarjetas, filtros y el almacén 3D).
export function estadoEquipo(eq) {
  if (eq.estado === 'BAJA') return 'baja';
  if (eq.estado === 'MANTENIMIENTO') return 'mant';
  const p = prestamoDe(eq.id_equipo);
  if (p) return p.vencido ? 'late' : 'busy';
  return eq.disponible ? 'ok' : 'busy';
}
export function prestamoDe(idEquipo) { return store.activos.find((p) => p.id_equipo === idEquipo) || null; }

export const ESTADOS = {
  ok: { txt: 'Disponible', chip: 'chip-ok', color: 0x7fd8b9, css: '#9ee6ce' },
  busy: { txt: 'Prestado', chip: 'chip-busy', color: 0xffbe74, css: '#ffbe74' },
  late: { txt: 'Con atraso', chip: 'chip-late', color: 0xed9b86, css: '#ed9b86' },
  mant: { txt: 'Mantenimiento', chip: 'chip-off', color: 0x93adb1, css: '#93adb1' },
  baja: { txt: 'De baja', chip: 'chip-off', color: 0x3d555c, css: '#3d555c' },
};

export function kpis() {
  const total = store.equipos.length;
  const disponibles = store.equipos.filter((e) => e.disponible).length;
  const activos = store.activos.length;
  const vencidos = store.activos.filter((p) => p.vencido).length;
  const fuera = store.equipos.filter((e) => e.estado !== 'ACTIVO').length;
  return { total, disponibles, activos, vencidos, fuera };
}

export const ICONO_CATEGORIA = { 'Portátil': 'laptop', 'Tableta': 'tablet', 'Cámara': 'camera', 'Proyector': 'projector', 'Kit IoT': 'chip' };
export function iconoDe(categoria) { return ICONO_CATEGORIA[categoria] || 'box'; }
