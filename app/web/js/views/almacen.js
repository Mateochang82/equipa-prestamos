// Almacén 3D: visor interactivo del inventario con filtros por estado, ficha al pasar el cursor
// y una lista accesible equivalente (teclado y lectores de pantalla) debajo del visor.
import { store, onChange, estadoEquipo, ESTADOS, prestamoDe, iconoDe } from '../store.js';
import { esc, icon, $, reduceMotion } from '../ui.js';
import { abrirEquipo } from './equipo.js';

const ORDEN = ['ok', 'busy', 'late', 'mant', 'baja'];

export function render(root) {
  const activos = new Set(ORDEN);
  root.innerHTML = `
    <section class="warehouse" data-wh aria-label="Almacén 3D del inventario">
      <div class="wh-hud">
        <div class="wh-legend" role="group" aria-label="Filtrar por estado" data-legend></div>
        <div class="wh-tools">
          <span class="wh-help">Arrastra para girar · clic en un equipo para ver su ficha</span>
          <button class="btn btn-glass btn-sm btn-icon" type="button" data-zoom="0.85" aria-label="Acercar">${icon('plus')}</button>
          <button class="btn btn-glass btn-sm btn-icon" type="button" data-zoom="1.18" aria-label="Alejar"><span class="minus" aria-hidden="true"></span></button>
          <button class="btn btn-glass btn-sm" type="button" data-recentrar>${icon('refresh')} Recentrar</button>
          <button class="btn btn-glass btn-sm" type="button" data-pausa aria-pressed="false">${icon('pause')} <span>Pausar giro</span></button>
        </div>
      </div>
      <div class="wh-tip" data-tip role="presentation"></div>
      <div class="wh-fallback" data-fb><div><div class="stage-loading is-on"></div><p data-fb-txt>Cargando el almacén 3D…</p></div></div>
    </section>
    <section class="card panel" aria-labelledby="t-lista3d">
      <div class="panel-head"><div><h3 id="t-lista3d">Equipos por estantería</h3><p>La misma información del visor, navegable con teclado</p></div></div>
      <div class="shelf-list" data-lista></div>
    </section>`;

  const wh = $('[data-wh]', root), tip = $('[data-tip]', root);
  let escena = null, vivo = true, firma = '';

  const pintarLeyenda = () => {
    const cuenta = Object.fromEntries(ORDEN.map((k) => [k, 0]));
    store.equipos.forEach((e) => { cuenta[estadoEquipo(e)] += 1; });
    $('[data-legend]', root).innerHTML = ORDEN.filter((k) => cuenta[k]).map((k) => `<button type="button" class="wh-chip" data-est="${k}" aria-pressed="${activos.has(k)}"><i class="dot-${k}"></i>${ESTADOS[k].txt} · ${cuenta[k]}</button>`).join('');
  };
  const pintarLista = () => {
    $('[data-lista]', root).innerHTML = store.categorias.map((c) => {
      const eqs = store.equipos.filter((e) => e.id_categoria === c.id_categoria);
      if (!eqs.length) return '';
      return `<div class="shelf"><h4>${icon(iconoDe(c.nombre))} ${esc(c.nombre)} <small>${eqs.length}</small></h4><div class="shelf-items">${eqs.map((e) => {
        const s = estadoEquipo(e);
        return `<button class="shelf-item is-${s}" type="button" data-ver="${e.id_equipo}" ${activos.has(s) ? '' : 'data-dim'}><i class="dot-${s}" aria-hidden="true"></i><span><b>${esc(e.codigo_inventario)}</b><small>${ESTADOS[s].txt}</small></span></button>`;
      }).join('')}</div></div>`;
    }).join('');
  };
  const pintar = () => {
    if (!store.cargadoEn) return;
    pintarLeyenda(); pintarLista();
    const f = store.equipos.map((e) => `${e.id_equipo}:${estadoEquipo(e)}`).join('|');
    if (escena && f !== firma) escena.actualizar(store.equipos, store.categorias);
    firma = f;
  };

  const alPasar = (eq, x, y) => {
    if (!eq) { tip.classList.remove('is-on'); return; }
    const s = estadoEquipo(eq), p = prestamoDe(eq.id_equipo);
    tip.innerHTML = `<b>${esc(eq.codigo_inventario)}</b>${esc(eq.marca)} ${esc(eq.modelo)}<br><span class="chip ${ESTADOS[s].chip}">${ESTADOS[s].txt}</span>${p ? `<br><small>${esc(p.estudiante)}${p.vencido ? ` · ${p.dias_atraso} d de atraso` : ''}</small>` : ''}`;
    tip.style.setProperty('left', `${x}px`); tip.style.setProperty('top', `${y}px`);
    tip.classList.add('is-on');
  };

  async function arrancar() {
    if (!store.cargadoEn) return;
    try {
      escena = await import('../escena-almacen.js').then((m) => m.iniciarAlmacen(wh, { equipos: store.equipos, categorias: store.categorias, alElegir: abrirEquipo, alPasar }));
      if (!vivo) { escena.liberar(); escena = null; return; }
      escena.filtrar(activos.size === ORDEN.length ? null : activos);
      if (reduceMotion.matches) escena.pausar(true);
    } catch (e) {
      console.warn(e);
      $('[data-fb-txt]', root).textContent = 'Este navegador no puede mostrar el almacén 3D (WebGL2). La lista de abajo tiene la misma información.';
      root.querySelector('.wh-fallback .stage-loading')?.remove();
    }
  }

  root.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-est]');
    if (chip) {
      const k = chip.dataset.est;
      // Primer clic: aislar ese estado. Con un solo estado activo, volver a todos.
      if (activos.size === ORDEN.length) { activos.clear(); activos.add(k); }
      else if (activos.has(k) && activos.size === 1) ORDEN.forEach((x) => activos.add(x));
      else if (activos.has(k)) activos.delete(k); else activos.add(k);
      if (escena) escena.filtrar(activos.size === ORDEN.length ? null : activos);
      pintarLeyenda(); pintarLista();
      return;
    }
    const z = e.target.closest('[data-zoom]'); if (z && escena) { escena.zoom(+z.dataset.zoom); return; }
    if (e.target.closest('[data-recentrar]') && escena) { escena.recentrar(); return; }
    const pb = e.target.closest('[data-pausa]');
    if (pb && escena) { const v = pb.getAttribute('aria-pressed') !== 'true'; pb.setAttribute('aria-pressed', String(v)); pb.querySelector('span').textContent = v ? 'Reanudar giro' : 'Pausar giro'; escena.pausar(v); return; }
    const ver = e.target.closest('[data-ver]'); if (ver) abrirEquipo(+ver.dataset.ver);
  });

  pintar();
  let arrancado = false;
  const off = onChange(() => { pintar(); if (!arrancado && store.cargadoEn) { arrancado = true; arrancar(); } });
  if (store.cargadoEn) { arrancado = true; arrancar(); }
  return () => { vivo = false; off(); if (escena) { escena.liberar(); escena = null; } };
}
