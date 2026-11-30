// Utilidades de interfaz: escape, formato, íconos, avisos, modal, panel lateral, confirmación,
// inclinación de tarjetas y entrada al hacer scroll. Sin estilos en línea (CSP): solo clases y
// variables CSS escritas con setProperty.
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="/img/iconos.svg#i-${name}"/></svg>`;
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const TZ = 'America/Bogota';
const fFecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
const fFechaHora = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ });
const fHora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const rel = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
export const fecha = (v) => (v ? fFecha.format(new Date(v)) : '—');
export const fechaHora = (v) => (v ? fFechaHora.format(new Date(v)) : '—');
export const hora = (v) => (v ? fHora.format(new Date(v)) : '—');
export function relativo(v) {
  if (!v) return '—';
  const diff = (new Date(v) - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'hace un momento';
  if (abs < 3600) return rel.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rel.format(Math.round(diff / 3600), 'hour');
  return rel.format(Math.round(diff / 86400), 'day');
}
export const iniciales = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

// ------------------------------------------------------------------ avisos
export function toast(titulo, mensaje = '', tipo = 'ok', extra = '') {
  const box = $('[data-toasts]');
  const el = document.createElement('div');
  el.className = `toast ${tipo === 'err' ? 'err' : ''}`;
  if (tipo === 'err') el.setAttribute('role', 'alert');
  el.innerHTML = `<span class="ico">${icon(tipo === 'err' ? 'alert' : 'check')}</span><div><b>${esc(titulo)}</b>${mensaje ? `<p>${esc(mensaje)}</p>` : ''}${extra ? `<p><code>${esc(extra)}</code></p>` : ''}</div>`;
  box.append(el);
  const close = () => { el.classList.add('is-out'); setTimeout(() => el.remove(), 230); };
  setTimeout(close, tipo === 'err' ? 7000 : 4200);
  el.addEventListener('click', close);
}
export function toastError(err, titulo = 'No se pudo completar') {
  toast(titulo, err.message, 'err', err.status ? `HTTP ${err.status}${err.sqlstate ? ` · ${err.sqlstate}` : ''}` : '');
}

// ------------------------------------------------------------------ capas (modal / panel)
let openLayer = null;
function trapFocus(container, event) {
  if (event.key !== 'Tab') return;
  const items = $$('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', container).filter((n) => !n.hidden && n.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

function layer(kind, { titulo, cuerpo, pie = '', ancho }) {
  closeLayer();
  const back = document.createElement('div');
  back.className = 'overlay';
  const box = document.createElement('div');
  box.className = kind;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'layer-title');
  if (kind === 'modal') {
    box.innerHTML = `<div class="modal-head"><h2 id="layer-title">${titulo}</h2><button class="btn btn-ghost btn-icon" type="button" data-close aria-label="Cerrar">${icon('x')}</button></div><div class="modal-body">${cuerpo}</div>${pie ? `<div class="modal-foot">${pie}</div>` : ''}`;
  } else {
    box.innerHTML = `<div class="drawer-head"><div>${titulo}</div><button class="btn btn-ghost btn-icon" type="button" data-close aria-label="Cerrar">${icon('x')}</button></div><div class="drawer-body">${cuerpo}</div>`;
  }
  const previous = document.activeElement;
  document.body.append(back, box);
  requestAnimationFrame(() => { back.classList.add('is-open'); box.classList.add('is-open'); });
  const onKey = (e) => { if (e.key === 'Escape') closeLayer(); else trapFocus(box, e); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', () => closeLayer());
  box.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeLayer(); });
  openLayer = { back, box, onKey, previous };
  setTimeout(() => { const f = box.querySelector('[autofocus], input, select, textarea, .btn-primary, [data-close]'); if (f) f.focus(); }, 30);
  return box;
}
export function closeLayer() {
  if (!openLayer) return;
  const { back, box, onKey, previous } = openLayer;
  openLayer = null;
  document.removeEventListener('keydown', onKey);
  back.classList.remove('is-open'); box.classList.remove('is-open');
  setTimeout(() => { back.remove(); box.remove(); }, 330);
  if (previous && previous.isConnected) previous.focus();
}
export const modal = (o) => layer('modal', o);
export const drawer = (o) => layer('drawer', o);

export function confirmar({ titulo, mensaje, accion = 'Confirmar', peligro = false }) {
  return new Promise((resolve) => {
    const box = modal({
      titulo: esc(titulo), cuerpo: `<p>${esc(mensaje)}</p>`,
      pie: `<button class="btn" type="button" data-no>Cancelar</button><button class="btn ${peligro ? 'btn-danger' : 'btn-primary'}" type="button" data-si>${esc(accion)}</button>`,
    });
    let done = false;
    const finish = (v) => { if (done) return; done = true; resolve(v); closeLayer(); };
    box.querySelector('[data-si]').addEventListener('click', () => finish(true));
    box.querySelector('[data-no]').addEventListener('click', () => finish(false));
    const obs = new MutationObserver(() => { if (!box.isConnected) { obs.disconnect(); if (!done) { done = true; resolve(false); } } });
    obs.observe(document.body, { childList: true });
  });
}

// Botón ocupado durante una petición (evita el doble envío).
export async function conBoton(btn, fn) {
  if (btn.getAttribute('aria-busy') === 'true') return undefined;
  btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
  try { return await fn(); } finally { btn.removeAttribute('aria-busy'); btn.disabled = false; }
}

// ------------------------------------------------------------------ movimiento de interfaz
// Responsable único: escribe --rx/--ry/--mx/--my en las tarjetas [data-tilt]; CSS las anima.
export function initTilt(root = document) {
  if (root.__tilt) return;
  root.__tilt = true;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  root.addEventListener('pointermove', (e) => {
    if (!fine.matches || reduceMotion.matches) return;
    const el = e.target.closest('[data-tilt]');
    if (!el) return;
    const b = el.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
    el.style.setProperty('--ry', `${((px - 0.5) * 6).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - py) * 6).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  }, { passive: true });
  root.addEventListener('pointerout', (e) => {
    const el = e.target.closest && e.target.closest('[data-tilt]');
    if (el && !el.contains(e.relatedTarget)) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }
  }, { passive: true });
}

let revealObs = null;
export function initReveal(root = document) {
  const items = $$('.reveal:not(.is-in)', root);
  if (!('IntersectionObserver' in window) || reduceMotion.matches) { items.forEach((n) => n.classList.add('is-in')); return; }
  revealObs = revealObs || new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); revealObs.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  items.forEach((n) => revealObs.observe(n));
}

// Transición corta entre vistas donde el navegador la admite.
export function transicion(fn) {
  if (document.startViewTransition && !reduceMotion.matches && !document.hidden) {
    const vt = document.startViewTransition(fn);
    vt.ready.catch(() => {}); vt.finished.catch(() => {});   // abortada (pestaña oculta): fn ya se aplicó
    return vt;
  }
  fn();
  return null;
}
