// Portada de Equipa. Adaptación de la presentación de ACM Systems (FERIA_OPERACIONES/static/modulos/
// presentacion.js) al dominio de préstamos: maqueta 3D diferida, recorrido fijado con scroll nativo,
// selector de seis pasos y reproducción guiada; además, cifras en vivo, tres ventanas de la consola
// (solo lectura) y un laboratorio de concurrencia que corre en el navegador (no escribe en la base).
import { store, onChange, kpis, estadoEquipo, ESTADOS } from './store.js';
import { esc, fechaHora, relativo } from './ui.js';
import { cargarThree } from './three-comun.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 961px)');
let iniciada = null;

export function iniciarPortada() {
  if (iniciada) { iniciada.reanudar(); return iniciada; }
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const stage = $('#escenario');
  const journey = $('#recorrido');
  const canvas = stage.querySelector('.eq-stage-canvas');
  const poster = stage.querySelector('.eq-poster');
  const flowButtons = $$('[data-step]');
  const flowPanels = $$('[data-flow]');
  const flowProgress = $('[data-flow-progress]');
  const play = $('[data-play]');
  const playText = $('[data-play-text]');
  const LAST = flowButtons.length - 1;
  let scene = null, pinned = false, current = 0, ticking = false, playing = false, playTimer = 0, activa = true, stageVisible = true;

  function switchPanel(button, buttons, panels, target, animate) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    panels.forEach((p) => { p.hidden = p !== target; p.classList.remove('eq-switched'); });
    if (animate && !reduced.matches) { target.classList.add('eq-switched'); target.addEventListener('animationend', () => target.classList.remove('eq-switched'), { once: true }); }
  }
  function showStage(i, animate) {
    if (i === current) return;
    current = i;
    switchPanel(flowButtons[i], flowButtons, flowPanels, flowPanels[i], animate);
    flowProgress.style.setProperty('transform', `scaleX(${(i + 1) / flowButtons.length})`);
  }
  const metrics = () => { const top = journey.getBoundingClientRect().top + window.scrollY; const vh = window.innerHeight; return { top, vh, span: Math.max(1, journey.offsetHeight - vh) }; };
  function goTo(i, animate = true) {
    if (pinned) { const m = metrics(); window.scrollTo({ top: m.top + m.span * (i + 0.5) / flowButtons.length, behavior: reduced.matches ? 'instant' : 'smooth' }); }
    else { showStage(i, animate); sync(); }
  }
  function sync() {
    ticking = false;
    if (!scene || !activa) return;
    const m = metrics(); const y = window.scrollY;
    let overview, progress;
    if (pinned) {
      progress = clamp(clamp((y - m.top) / m.span, 0, 1) * flowButtons.length - 0.5, 0, LAST);
      const t = clamp((y - (m.top - m.vh * 0.92)) / (m.vh * 0.8), 0, 1);
      overview = 1 - t * t * (3 - 2 * t);
      showStage(Math.round(progress), true);
    } else { progress = current; overview = y > m.top - m.vh * 0.45 ? 0 : 1; }
    const box = poster.getBoundingClientRect(); const view = canvas.getBoundingClientRect();
    scene.set({ overview, progress, hero: { x: (box.left + box.width / 2 - view.left) / view.width, y: (box.top + box.height / 2 - view.top) / view.height, span: 0.8 * box.width / view.width } });
  }
  const requestSync = () => { if (!ticking) { ticking = true; requestAnimationFrame(sync); } };
  function layoutScene() {
    if (!scene) return;
    scene.setStageFrame(wide.matches ? { x: 0.69, y: 0.47, span: 0.27 } : { x: 0.5, y: 0.36, span: 0.62 });
    scene.resize(); sync();
  }

  flowButtons.forEach((b, i) => b.addEventListener('click', (e) => { stopPlay(false); goTo(i, e.detail > 0); }));
  const previewButtons = $$('[data-preview]');
  const previewPanels = $$('[data-preview-panel]');
  previewButtons.forEach((b) => b.addEventListener('click', (e) => switchPanel(b, previewButtons, previewPanels, $(`#preview-${b.dataset.preview}`), e.detail > 0)));
  [previewButtons, flowButtons].forEach((buttons) => buttons.forEach((b, i) => b.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (i + step + buttons.length) % buttons.length;
    buttons[next].focus({ preventScroll: true }); buttons[next].click();
  })));

  function stopPlay(done) {
    if (!playing && !done) return;
    playing = false; clearTimeout(playTimer);
    play.classList.remove('is-playing');
    playText.textContent = done ? 'Repetir recorrido' : 'Reproducir recorrido';
  }
  function startPlay() {
    playing = true; play.classList.add('is-playing'); playText.textContent = 'Pausar recorrido';
    let i = current >= LAST ? 0 : current;
    goTo(i);
    const next = () => { if (!playing) return; if (i >= LAST) { stopPlay(true); return; } i += 1; goTo(i); playTimer = setTimeout(next, 3800); };
    playTimer = setTimeout(next, 3400);
  }
  play.addEventListener('click', () => (playing ? stopPlay(false) : startPlay()));
  window.addEventListener('wheel', () => stopPlay(false), { passive: true });
  window.addEventListener('touchmove', () => stopPlay(false), { passive: true });

  // ---------------------------------------------------------------- maqueta diferida
  function fallback() {
    if (scene) { scene.dispose(); scene = null; }
    stopPlay(false); pinned = false; play.hidden = true;
    stage.classList.remove('is-3d', 'is-pinned', 'is-ready', 'can-pick');
  }
  function supportsWebGL() {
    try { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false; const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); return true; } catch { return false; }
  }
  async function boot() {
    if (new URLSearchParams(location.search).get('3d') === '0' || !supportsWebGL()) return;
    try {
      performance.mark('maqueta:carga');
      const [THREE, mod] = await Promise.all([cargarThree(), import('./escena-campus.js')]);
      stage.classList.add('is-3d');
      pinned = !reduced.matches;
      stage.classList.toggle('is-pinned', pinned);
      scene = mod.createCampus(THREE, canvas, { still: reduced.matches, onLost: fallback });
      play.hidden = false;
      layoutScene(); vivo();
      if (!document.hidden && activa) scene.start();
      requestAnimationFrame(() => { stage.classList.add('is-ready'); performance.measure('maqueta: lista', 'maqueta:carga'); });
      Object.defineProperty(stage, 'escena', { configurable: true, get: () => (scene ? { ...scene.metricas, pinned, paso: current } : null) });
    } catch (e) { console.warn('Maqueta 3D no disponible:', e); fallback(); }
  }
  if (document.readyState === 'complete') setTimeout(boot, 60);
  else window.addEventListener('load', () => setTimeout(boot, 120), { once: true });

  window.addEventListener('scroll', requestSync, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(layoutScene));
  wide.addEventListener('change', layoutScene);
  document.addEventListener('visibilitychange', () => { if (scene) (document.hidden || !activa ? scene.stop() : stageVisible && scene.start()); });
  new IntersectionObserver((en) => { stageVisible = en[0].isIntersecting; if (scene) (stageVisible && !document.hidden && activa ? scene.start() : scene.stop()); }).observe(stage);

  let pointerEvent = null;
  function readPointer() {
    const e = pointerEvent; pointerEvent = null;
    if (!scene || !e) return;
    const blocked = e.target.closest('a, button, .eq-flow-panel, .eq-hero-copy');
    const i = blocked ? -1 : scene.pick(e.clientX, e.clientY);
    scene.setHover(i);
    stage.classList.toggle('can-pick', i >= 0);
    scene.setPointer((e.clientX / innerWidth - 0.5) * 1.2, (0.5 - e.clientY / innerHeight) * 1.2);
  }
  stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; if (!pointerEvent) requestAnimationFrame(readPointer); pointerEvent = e; });
  stage.addEventListener('pointerleave', () => { if (scene) { scene.setHover(-1); scene.setPointer(0, 0); } stage.classList.remove('can-pick'); });
  stage.addEventListener('click', (e) => {
    if (!scene || e.target.closest('a, button, .eq-flow-panel')) return;
    const i = scene.pick(e.clientX, e.clientY);
    if (i < 0) return;
    stopPlay(false);
    if (!pinned) journey.scrollIntoView({ behavior: 'instant' });
    goTo(i);
  });

  // Navegación: marca la sección visible
  const links = $$('[data-pres-nav] a');
  const secciones = links.map((a) => document.querySelector(a.getAttribute('href')));
  const navObs = new IntersectionObserver((en) => en.forEach((x) => {
    if (!x.isIntersecting) return;
    links.forEach((a, k) => (secciones[k] === x.target ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
  }), { rootMargin: '-45% 0px -50% 0px' });
  secciones.forEach((s) => s && navObs.observe(s));

  // ---------------------------------------------------------------- datos en vivo
  function vivo() {
    if (!store.cargadoEn) return;
    const k = kpis();
    if (scene) scene.setLive({ disponibles: k.disponibles, activos: k.activos, vencidos: k.vencidos, total: k.total, estados: store.equipos.slice(0, 20).map(estadoEquipo) });
    const set = (i, txt) => { const n = document.querySelector(`[data-paso-live="${i}"]`); if (n) n.textContent = txt; };
    set(0, `Ahora: ${k.disponibles} de ${k.total} equipos disponibles.`);
    set(1, `Ahora: ${store.salud?.estudiantes_activos ?? '—'} estudiantes habilitados para pedir.`);
    set(3, `Ahora: ${k.activos} préstamos activos, ${k.vencidos} con atraso.`);
    const dev = store.eventos.filter((e) => e.tipo === 'DEVOLUCION').length;
    set(4, `Últimos eventos: ${dev} devoluciones registradas recientemente.`);
    set(5, `Ahora: ${store.salud?.eventos ?? '—'} eventos en la bitácora.`);
    pintarVentanas(k);
  }
  function pintarVentanas(k) {
    const pct = k.total ? Math.round((k.disponibles / k.total) * 100) : 0;
    $('#preview-almacen').innerHTML = `
      <div class="eq-panel-heading"><p>vw_catalogo_equipos · ${store.categorias.length} categorías</p><h3>Cada equipo tiene su estado.</h3></div>
      <div class="eq-big"><div><span>Disponibles ahora</span><strong>${k.disponibles}<small>de ${k.total}</small></strong></div><p>${pct} % del inventario está en el estante. La disponibilidad se calcula con cada consulta.</p></div>
      <div class="eq-tiles">${store.equipos.slice(0, 15).map((e) => { const s = estadoEquipo(e); return `<div class="eq-tile is-${s}"><b>${esc(e.codigo_inventario)}</b>${esc(ESTADOS[s].txt)}<i></i></div>`; }).join('')}</div>`;
    const act = [...store.activos].sort((a, b) => b.dias_atraso - a.dias_atraso);
    $('#preview-prestamos').innerHTML = `
      <div class="eq-panel-heading"><p>vw_prestamos_activos · fn_dias_atraso</p><h3>Quién tiene qué, y hasta cuándo.</h3></div>
      <div class="eq-big"><div><span>Préstamos activos</span><strong>${k.activos}<small>${k.vencidos} con atraso</small></strong></div><p>Ordenados por días de atraso, calculados para hoy.</p></div>
      <ul class="eq-list">${act.slice(0, 5).map((p) => `<li><div><strong>${esc(p.estudiante)}</strong><span>${esc(p.codigo_inventario)} · ${esc(p.equipo)} · vence ${relativo(p.fecha_limite)}</span></div>${p.vencido ? `<span class="chip chip-late">${p.dias_atraso} d de atraso</span>` : '<span class="chip chip-busy">Al día</span>'}</li>`).join('') || '<li><div><strong>No hay préstamos activos</strong><span>Todos los equipos están en el estante.</span></div></li>'}</ul>`;
    $('#preview-bitacora').innerHTML = `
      <div class="eq-panel-heading"><p>evento_prestamo · escrita por triggers</p><h3>Cada paso deja su huella.</h3></div>
      <div class="eq-big"><div><span>Eventos registrados</span><strong>${store.salud?.eventos ?? '—'}</strong></div><p>Apertura y devolución, una sola vez por préstamo.</p></div>
      <ul class="eq-list">${store.eventos.slice(0, 5).map((e) => `<li><div><strong>${e.tipo === 'DEVOLUCION' ? 'Devolución' : 'Préstamo'} #${e.id_prestamo} · ${esc(e.codigo_inventario)}</strong><span>${esc(e.estudiante)} · ${fechaHora(e.fecha_evento)} · ${esc(e.usuario_bd)}</span></div><span class="chip ${e.tipo === 'DEVOLUCION' ? 'chip-ok' : 'chip-busy'}">${e.tipo}</span></li>`).join('')}</ul>`;
  }
  onChange(vivo); vivo();

  // ---------------------------------------------------------------- laboratorio (en el navegador)
  const lab = { n: $('[data-lab-n]'), out: $('[data-lab-out]'), grid: $('[data-lab-grid]'), ok: $('[data-lab-ok]'), no: $('[data-lab-no]'), msg: $('[data-lab-msg]'), run: $('[data-lab-run]') };
  const pintarGrid = (n) => {
    lab.grid.innerHTML = Array.from({ length: n }, (_, i) => `<i data-i="${i}">${i + 1}</i>`).join('');
    lab.grid.querySelectorAll('i').forEach((t, i) => t.style.setProperty('--i', i));
    lab.ok.textContent = '—'; lab.no.textContent = '—'; lab.msg.textContent = 'Pulsa «Lanzar a la vez».';
  };
  lab.n.addEventListener('input', () => { lab.out.textContent = lab.n.value; pintarGrid(+lab.n.value); });
  lab.run.addEventListener('click', () => {
    const n = +lab.n.value; pintarGrid(n);
    const tiles = [...lab.grid.querySelectorAll('i')];
    const gana = Math.floor(Math.random() * n);
    lab.run.disabled = true;
    tiles.forEach((t) => t.setAttribute('data-s', 'wait'));
    lab.msg.textContent = 'Todas llegan a la vez; la primera transacción bloquea el equipo…';
    setTimeout(() => {
      tiles.forEach((t, i) => { t.setAttribute('data-s', i === gana ? 'ok' : 'no'); t.textContent = i === gana ? '201' : '409'; });
      lab.ok.textContent = '1'; lab.no.textContent = String(n - 1);
      lab.msg.textContent = `La solicitud ${gana + 1} se llevó el equipo; las otras ${n - 1} encontraron el préstamo abierto.`;
      lab.run.disabled = false; lab.run.textContent = 'Lanzar otra vez';
    }, reduced.matches ? 0 : 900);
  });
  pintarGrid(+lab.n.value);

  iniciada = {
    suspender() { activa = false; stopPlay(false); if (scene) scene.stop(); },
    reanudar() { activa = true; if (scene) { layoutScene(); if (!document.hidden && stageVisible) scene.start(); } },
  };
  return iniciada;
}
