// Arranque de Equipa: enrutador por hash, portada con datos en vivo, consola y paleta de comandos.
import { store, refresh, onChange, kpis } from './store.js';
import { $, $$, esc, icon, hora, initTilt, initReveal, transicion, closeLayer, toast } from './ui.js';
import { abrirEquipo, formularioEquipo } from './views/equipo.js';
import { iniciarBienvenida } from './bienvenida.js';
import { pintarSesionLateral, sesionActual, guardarSesion } from './views/usuarios.js';
import { api } from './api.js';

document.documentElement.classList.add('js');

const VISTAS = {
  panel: { titulo: 'Panel', crumb: 'Operación', cargar: () => import('./views/panel.js') },
  almacen: { titulo: 'Almacén 3D', crumb: 'Operación', cargar: () => import('./views/almacen.js') },
  inventario: { titulo: 'Inventario', crumb: 'Operación', cargar: () => import('./views/inventario.js') },
  prestamos: { titulo: 'Préstamos', crumb: 'Operación', cargar: () => import('./views/prestamos.js') },
  historial: { titulo: 'Historial', crumb: 'Seguimiento', cargar: () => import('./views/historial.js') },
  sistema: { titulo: 'Sistema', crumb: 'Seguimiento', cargar: () => import('./views/sistema.js') },
  usuarios: { titulo: 'Usuarios', crumb: 'Administración', nivel: 2, cargar: () => import('./views/usuarios.js') },
};

const zonaInicio = $('[data-zone="inicio"]');
const zonaConsola = $('[data-zone="consola"]');
const zonaBienvenida = $('[data-zone="bienvenida"]');
const zonaLogin = $('[data-zone="login"]');
let destinoTrasIngreso = 'panel';
const bienvenida = iniciarBienvenida();
pintarSesionLateral();
let viewEl = $('[data-view]');
let limpiarVista = null;
let portada = null;
let rutaActual = '';
let primeraRuta = true;   // la primera vista se pinta sin transición
const cambiar = (fn) => { if (primeraRuta) { primeraRuta = false; fn(); } else transicion(fn); };

// ------------------------------------------------------------------ enrutador
function parseHash() {
  if (!location.hash) return { vista: 'bienvenida', params: new URLSearchParams() };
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
  if (vista === 'bienvenida') { mostrarBienvenida(); return; }
  bienvenida.suspender();
  $('.skip-link').href = '#contenido-inicio';
  if (!vista || !VISTAS[vista]) { mostrarInicio(); return; }
  // La consola exige sesión: sin token válido se muestra la pantalla de ingreso.
  if (!sesionActual()) { destinoTrasIngreso = raw(); mostrarIngreso(); return; }
  if ((VISTAS[vista].nivel || 1) > sesionActual().nivel) {
    toast('Sin permiso', `Tu rol ${sesionActual().rol} (nivel ${sesionActual().nivel}) no puede abrir ${VISTAS[vista].titulo}.`, 'err');
    location.replace('#/panel'); return;
  }
  await mostrarConsola(vista, params);
}

function raw() { return location.hash.startsWith('#/') ? location.hash.slice(2) : 'panel'; }

function mostrarIngreso() {
  if (limpiarVista) { limpiarVista(); limpiarVista = null; }
  if (portada) portada.suspender();
  cambiar(() => { zonaBienvenida.hidden = true; zonaInicio.hidden = true; zonaConsola.hidden = true; zonaLogin.hidden = false; });
  document.title = 'Iniciar sesión · Equipa';
  window.scrollTo(0, 0);
  $('#in-user').focus({ preventScroll: true });
}

$('[data-ingreso]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = $('[data-ingresar]');
  const d = Object.fromEntries(new FormData(form));
  const err = $('[data-ingreso-error]');
  err.textContent = '';
  if (!d.nombre_usuario.trim() || !d.clave) { err.textContent = 'Escribe usuario y clave.'; return; }
  btn.disabled = true;
  try {
    const u = await api('/sesion', { method: 'POST', body: { nombre_usuario: d.nombre_usuario.trim().toLowerCase(), clave: d.clave } });
    guardarSesion(u);
    form.reset();
    zonaLogin.hidden = true;
    rutaActual = null;
    if (location.hash === `#/${destinoTrasIngreso}`) route(); else location.hash = `#/${destinoTrasIngreso}`;
  } catch (ex) {
    err.textContent = ex.message;
  } finally {
    btn.disabled = false;
  }
});

$('[data-logout]').addEventListener('click', async () => {
  try { await api('/sesion', { method: 'DELETE' }); } catch { /* ya vencida */ }
  guardarSesion(null);
  location.hash = '#/panel';
});

// Si la sesión guardada venció o fue cerrada en la base, se descarta al cargar.
if (sesionActual()) api('/sesion').catch((e) => { if (e.status === 401) { guardarSesion(null); rutaActual = null; route(); } });

function mostrarBienvenida() {
  if (limpiarVista) { limpiarVista(); limpiarVista = null; }
  if (portada) portada.suspender();
  cambiar(() => { zonaLogin.hidden = true; zonaInicio.hidden = true; zonaConsola.hidden = true; zonaBienvenida.hidden = false; });
  $('.skip-link').href = '#contenido-bienvenida';
  document.title = 'Bienvenidos · Equipa';
  bienvenida.mostrar();
  window.scrollTo(0, 0);
}

function mostrarInicio() {
  if (limpiarVista) { limpiarVista(); limpiarVista = null; }
  cambiar(() => {
    zonaLogin.hidden = true; zonaBienvenida.hidden = true; zonaConsola.hidden = true; zonaInicio.hidden = false;
    if (!portada) import('./portada.js').then((m) => { if (!zonaInicio.hidden) portada = m.iniciarPortada(); }).catch((e) => console.error(e));
    else portada.reanudar();
    $('#hero-title').focus({ preventScroll: true });
  });
  document.title = 'Equipa · Préstamos de equipos para campus';
  window.scrollTo(0, 0);
}

async function mostrarConsola(vista, params) {
  const def = VISTAS[vista];
  if (portada) portada.suspender();
  if (limpiarVista) { limpiarVista(); limpiarVista = null; }
  let mod;
  try { mod = await def.cargar(); } catch (e) { console.error(e); return; }
  cambiar(() => {
    zonaLogin.hidden = true; zonaBienvenida.hidden = true; zonaInicio.hidden = true; zonaConsola.hidden = false;
    $('[data-title]').textContent = def.titulo;
    $('[data-crumb]').textContent = def.crumb;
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
  if (a.classList.contains('skip-link')) target.focus({ preventScroll: true });
});


// ------------------------------------------------------------------ datos en vivo
function pintarVivo() {
  const k = kpis();
  const set = (sel, v) => $$(`[data-live="${sel}"]`).forEach((n) => { n.textContent = v; });
  if (store.error && !store.cargadoEn) {
    set('nota', 'Sin conexión con la base de datos. Revisa que los contenedores estén arriba.');
  } else if (store.cargadoEn) {
    set('disponibles', k.disponibles); set('activos', k.activos); set('vencidos', k.vencidos);
    set('nota', `En vivo desde PostgreSQL, ${hora(store.cargadoEn)}`);
  }
  $$('[data-live="nota"]').forEach((n) => n.classList.toggle('is-down', Boolean(store.error && !store.cargadoEn)));
  // Estado del servicio en la barra lateral
  const st = $('[data-status]');
  const ok = Boolean(store.salud && store.salud.status === 'ok' && !store.error);
  st.classList.toggle('is-down', !ok);
  $('[data-status-text]').textContent = ok ? 'Base de datos en línea' : 'Sin conexión con la API';
  $('[data-status-detail]').textContent = ok ? `${store.salud.version}, ${store.salud.tablas} tablas y ${store.salud.vistas} vistas` : 'docker compose up -d --wait';
  const badge = $('[data-count="vencidos"]');
  badge.hidden = !k.vencidos; badge.textContent = k.vencidos;
}
onChange(pintarVivo);

$('[data-refresh]').addEventListener('click', () => refresh());
// Actualización periódica suave (otra persona puede estar prestando a la vez).
setInterval(() => { if (!document.hidden) refresh(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });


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
    ...((sesionActual()?.nivel || 0) >= 2 ? [{ t: 'Registrar equipo', s: 'Acción', i: 'box', go: () => formularioEquipo(null) }] : []),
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
  if (!zonaBienvenida.hidden) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (paleta) paleta.cerrar(); else abrirPaleta(); }
});

// ------------------------------------------------------------------ arranque
initTilt(document);
initReveal(document);
pintarVivo();
refresh();
route();
