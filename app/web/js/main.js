// Arranque de Equipa: enrutador por hash, portada con datos en vivo, consola y paleta de comandos.
import { store, refresh, onChange, kpis } from './store.js';
import { $, $$, esc, icon, hora, initTilt, initReveal, transicion, closeLayer } from './ui.js';
import { abrirEquipo, formularioEquipo } from './views/equipo.js';

document.documentElement.classList.add('js');

const VISTAS = {
  panel: { titulo: 'Panel', crumb: 'Operación', cargar: () => import('./views/panel.js') },
  almacen: { titulo: 'Almacén 3D', crumb: 'Operación', cargar: () => import('./views/almacen.js') },
  inventario: { titulo: 'Inventario', crumb: 'Operación', cargar: () => import('./views/inventario.js') },
  prestamos: { titulo: 'Préstamos', crumb: 'Operación', cargar: () => import('./views/prestamos.js') },
  historial: { titulo: 'Historial', crumb: 'Seguimiento', cargar: () => import('./views/historial.js') },
  sistema: { titulo: 'Sistema', crumb: 'Seguimiento', cargar: () => import('./views/sistema.js') },
};

const zonaInicio = $('[data-zone="inicio"]');
const zonaConsola = $('[data-zone="consola"]');
let viewEl = $('[data-view]');
let limpiarVista = null;
let escenaPortatil = null;
let rutaActual = '';
let primeraRuta = true;   // la primera vista se pinta sin transición
const cambiar = (fn) => { if (primeraRuta) { primeraRuta = false; fn(); } else transicion(fn); };

// ------------------------------------------------------------------ enrutador
function parseHash() {
  const raw = location.hash.startsWith('#/') ? location.hash.slice(2) : '';
  const [path, qs] = raw.split('?');
  return { vista: path || '', params: new URLSearchParams(qs || '') };
}

async function route() {
  const { vista, params } = parseHash();
  const clave = `${vista}?${params}`;
  if (clave === rutaActual) return;
  rutaActual = clave;
  closeLayer();
  if (!vista || !VISTAS[vista]) { mostrarInicio(); return; }
  await mostrarConsola(vista, params);
}

function mostrarInicio() {
  if (limpiarVista) { limpiarVista(); limpiarVista = null; }
  cambiar(() => { zonaConsola.hidden = true; zonaInicio.hidden = false; });
  document.title = 'Equipa · Préstamos de equipos para campus';
  window.scrollTo(0, 0);
  if (!escenaPortatil) {
    import('./escena-portatil.js').then((m) => { escenaPortatil = m.iniciarPortatil(); }).catch(() => {});
  } else escenaPortatil.reanudar();
}

async function mostrarConsola(vista, params) {
  const def = VISTAS[vista];
  if (escenaPortatil) escenaPortatil.suspender();
  if (limpiarVista) { limpiarVista(); limpiarVista = null; }
  let mod;
  try { mod = await def.cargar(); } catch (e) { console.error(e); return; }
  cambiar(() => {
    zonaInicio.hidden = true; zonaConsola.hidden = false;
    $('[data-title]').textContent = def.titulo;
    $('[data-crumb]').textContent = `Consola · ${def.crumb}`;
    $$('[data-nav]').forEach((a) => (a.dataset.nav === vista ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    const fresco = viewEl.cloneNode(false);   // contenedor nuevo: sin escuchas de la vista anterior
    fresco.classList.remove('view-enter');
    viewEl.replaceWith(fresco);
    viewEl = fresco;
    const r = mod.render(viewEl, { params, irA });
    limpiarVista = typeof r === 'function' ? r : null;
    void viewEl.offsetWidth;
    viewEl.classList.add('view-enter');
  });
  document.title = `${def.titulo} · Equipa`;
  $('[data-sidebar]').classList.remove('is-open');
  $('[data-menu]').setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
  if (document.activeElement && document.activeElement !== document.body && !zonaConsola.contains(document.activeElement)) $('[data-title]').focus({ preventScroll: true });
}

export function irA(hash) { if (location.hash === hash) { rutaActual = ''; route(); } else location.hash = hash; }
window.addEventListener('hashchange', route);

// Enlaces internos de la portada: scroll nativo sin tocar el hash del enrutador.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-scroll]');
  if (!a) return;
  const target = document.querySelector(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
});

// Barra superior de la portada: se vuelve sólida al bajar.
const topnav = $('[data-topnav]');
const onScroll = () => topnav.classList.toggle('is-solid', window.scrollY > 24);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ------------------------------------------------------------------ datos en vivo
function pintarVivo() {
  const k = kpis();
  const set = (sel, v) => $$(`[data-live="${sel}"]`).forEach((n) => { n.textContent = v; });
  if (store.error && !store.cargadoEn) {
    set('nota', 'Sin conexión con la base de datos. Revisa que los contenedores estén arriba.');
  } else if (store.cargadoEn) {
    set('disponibles', k.disponibles); set('activos', k.activos); set('vencidos', k.vencidos);
    set('badge-total', k.total); set('badge-vencidos', k.vencidos);
    set('nota', `Datos en vivo desde PostgreSQL · actualizado a las ${hora(store.cargadoEn)}`);
  }
  // Estado del servicio en la barra lateral
  const st = $('[data-status]');
  const ok = Boolean(store.salud && store.salud.status === 'ok' && !store.error);
  st.classList.toggle('is-down', !ok);
  $('[data-status-text]').textContent = ok ? 'API y base de datos en línea' : 'Sin conexión con la API';
  $('[data-status-detail]').textContent = ok ? `${store.salud.version} · ${store.salud.tablas} tablas · ${store.salud.vistas} vistas` : 'docker compose up -d --wait';
  const badge = $('[data-count="vencidos"]');
  badge.hidden = !k.vencidos; badge.textContent = k.vencidos;
}
onChange(pintarVivo);

$('[data-refresh]').addEventListener('click', () => refresh());
// Actualización periódica suave (otra persona puede estar prestando a la vez).
setInterval(() => { if (!document.hidden) refresh(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

// ------------------------------------------------------------------ menú móvil
$('[data-menu]').addEventListener('click', (e) => {
  const sb = $('[data-sidebar]');
  const open = !sb.classList.contains('is-open');
  sb.classList.toggle('is-open', open);
  e.currentTarget.setAttribute('aria-expanded', String(open));
});

// ------------------------------------------------------------------ paleta de comandos (Ctrl+K)
let paleta = null;
function abrirPaleta() {
  if (paleta) return;
  const back = document.createElement('div'); back.className = 'overlay';
  const box = document.createElement('div'); box.className = 'palette';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Buscar');
  box.innerHTML = `${icon('search', 'icon icon-search')}<input type="search" placeholder="Busca un equipo por código, marca o modelo, o una acción…" aria-label="Buscar" aria-controls="pal-list" autocomplete="off"><ul id="pal-list" role="listbox"></ul>`;
  document.body.append(back, box);
  requestAnimationFrame(() => { back.classList.add('is-open'); box.classList.add('is-open'); });
  const input = box.querySelector('input'); const list = box.querySelector('ul');
  const acciones = [
    { t: 'Nuevo préstamo', s: 'Acción', i: 'plus', go: () => irA('#/prestamos') },
    { t: 'Registrar equipo', s: 'Acción', i: 'box', go: () => formularioEquipo(null) },
    ...Object.entries(VISTAS).map(([k, v]) => ({ t: `Ir a ${v.titulo}`, s: 'Navegación', i: 'arrow', go: () => irA(`#/${k}`) })),
    { t: 'Ir a la portada', s: 'Navegación', i: 'arrow', go: () => irA('#/') },
  ];
  let sel = 0, items = [];
  const pintar = () => {
    const q = input.value.trim().toLowerCase();
    const equipos = store.equipos.filter((e) => !q || `${e.codigo_inventario} ${e.marca} ${e.modelo} ${e.categoria}`.toLowerCase().includes(q))
      .slice(0, 8).map((e) => ({ t: `${e.codigo_inventario} · ${e.marca} ${e.modelo}`, s: e.categoria, i: 'cube', go: () => abrirEquipo(e.id_equipo) }));
    items = [...acciones.filter((a) => !q || a.t.toLowerCase().includes(q)), ...equipos];
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.innerHTML = items.length ? items.map((it, i) => `<li><button type="button" role="option" aria-selected="${i === sel}" data-i="${i}">${icon(it.i)}<span>${esc(it.t)}</span><small>${esc(it.s)}</small></button></li>`).join('')
      : '<li class="empty"><b>Sin resultados</b><span>Prueba con el código de inventario, por ejemplo INV-POR-001.</span></li>';
  };
  const cerrar = () => { if (!paleta) return; paleta = null; back.classList.remove('is-open'); box.classList.remove('is-open'); setTimeout(() => { back.remove(); box.remove(); }, 230); };
  const elegir = (i) => { const it = items[i]; cerrar(); if (it) setTimeout(it.go, 60); };
  input.addEventListener('input', () => { sel = 0; pintar(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); pintar(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); pintar(); }
    else if (e.key === 'Enter') { e.preventDefault(); elegir(sel); }
    else if (e.key === 'Escape') cerrar();
  });
  list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) elegir(+b.dataset.i); });
  back.addEventListener('click', cerrar);
  paleta = { cerrar };
  pintar(); input.focus();
}
$('[data-palette-open]').addEventListener('click', abrirPaleta);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (paleta) paleta.cerrar(); else abrirPaleta(); }
});

// ------------------------------------------------------------------ arranque
initTilt(document);
initReveal(document);
pintarVivo();
refresh();
route();
