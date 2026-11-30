// Panel: resumen al estilo de la aplicación ACM Systems. Tira de estaciones isométricas con los conteos
// reales, «Qué necesita atención», «Qué se recomienda», disponibilidad por categoría y actividad reciente.
import { store, onChange, kpis, estadoEquipo } from '../store.js';
import { esc, icon, fecha, relativo } from '../ui.js';
import { abrirEquipo, devolver, timeline } from './equipo.js';

// ---------------------------------------------------------------- dibujos isométricos (SVG propio)
const S = 15, CX = 110, CY = 58;
const P = (x, y, z) => [CX + (x - z) * 0.866 * S, CY + (x + z) * 0.5 * S - y * S];
const pts = (a) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
function caja(x, y, z, w, h, d, [top, left, right], stroke = '#1b2a41') {
  const v = (dx, dy, dz) => P(x + dx, y + dy, z + dz);
  return `<polygon points="${pts([v(0, h, 0), v(w, h, 0), v(w, h, d), v(0, h, d)])}" fill="${top}" stroke="${stroke}" stroke-width=".8" stroke-linejoin="round"/>`
    + `<polygon points="${pts([v(0, 0, d), v(w, 0, d), v(w, h, d), v(0, h, d)])}" fill="${left}" stroke="${stroke}" stroke-width=".8" stroke-linejoin="round"/>`
    + `<polygon points="${pts([v(w, 0, 0), v(w, 0, d), v(w, h, d), v(w, h, 0)])}" fill="${right}" stroke="${stroke}" stroke-width=".8" stroke-linejoin="round"/>`;
}
const PAPEL = ['#fbfaf7', '#e6e2d8', '#d4cfc2'], METAL = ['#a7b3c2', '#7d8aa0', '#5b6a80'], MENTA = ['#a9e8e3', '#5fd0c8', '#14a3a1'];
const AMBAR = ['#ffd9a3', '#f0a046', '#c98232'], CORAL = ['#f8c9c0', '#ef8f80', '#c8574a'], KRAFT = ['#d9bb91', '#b88a5a', '#8a6440'], OSCURO = ['#3a4659', '#1b2a41', '#0b1424'];
const base = () => caja(-3.2, 0, -1.6, 6.4, 0.35, 3.2, ['#f1eee7', '#d6d1c5', '#e3dfd5']);
const DIBUJOS = {
  disponibles: () => base() + caja(-2.2, 0.35, -0.6, 0.15, 2.6, 0.15, METAL) + caja(1.9, 0.35, -0.6, 0.15, 2.6, 0.15, METAL)
    + caja(-2.2, 1.2, -0.7, 4.3, 0.12, 1.2, METAL) + caja(-2.2, 2.3, -0.7, 4.3, 0.12, 1.2, METAL)
    + caja(-1.8, 1.32, -0.5, 1, 0.75, 0.8, MENTA) + caja(-0.4, 1.32, -0.5, 1, 0.75, 0.8, KRAFT) + caja(1, 1.32, -0.5, 0.8, 0.75, 0.8, MENTA)
    + caja(-1.6, 2.42, -0.5, 1.1, 0.6, 0.8, KRAFT) + caja(0.2, 2.42, -0.5, 1, 0.6, 0.8, MENTA),
  prestados: () => base() + caja(-1.6, 0.35, -0.2, 3.2, 0.14, 2.0, ['#dfe6e8', '#b9c4c8', '#c9d3d6'])
    + caja(-1.6, 0.49, -0.35, 3.2, 1.9, 0.12, ['#c9d3d6', '#c9d3d6', '#9fb0b5'])
    + `<polygon points="${pts([P(-1.45, 0.62, -0.22), P(1.45, 0.62, -0.22), P(1.45, 2.25, -0.22), P(-1.45, 2.25, -0.22)])}" fill="#0f1719"/>`
    + `<polygon points="${pts([P(-1.2, 1.6, -0.21), P(-0.2, 1.6, -0.21), P(-0.2, 2.0, -0.21), P(-1.2, 2.0, -0.21)])}" fill="#ffbe74"/>`
    + `<polygon points="${pts([P(0, 1.6, -0.21), P(1.2, 1.6, -0.21), P(1.2, 2.0, -0.21), P(0, 2.0, -0.21)])}" fill="#9ee6ce"/>`,
  atraso: () => base() + caja(-0.35, 0.35, -0.35, 0.7, 0.9, 0.7, METAL)
    + `<ellipse cx="${P(0, 2.4, 0)[0]}" cy="${P(0, 2.4, 0)[1]}" rx="24" ry="24" fill="#fbfdfb" stroke="#ed9b86" stroke-width="4"/>`
    + `<path d="M${P(0, 2.4, 0)[0]} ${P(0, 2.4, 0)[1]} l0 -14 M${P(0, 2.4, 0)[0]} ${P(0, 2.4, 0)[1]} l10 6" stroke="#152626" stroke-width="2.6" stroke-linecap="round"/>`
    + caja(1.3, 0.35, 0.2, 1.4, 0.8, 1, CORAL),
  mant: () => base() + caja(-1.8, 0.35, -0.6, 2.2, 1.1, 1.4, PAPEL)
    + caja(0.8, 0.35, -0.4, 1.3, 0.5, 1, METAL)
    + `<path d="M${P(1.2, 1.3, 0)[0]} ${P(1.2, 1.3, 0)[1]} l22 -26" stroke="#587177" stroke-width="5" stroke-linecap="round"/><circle cx="${P(1.2, 1.3, 0)[0] + 24}" cy="${P(1.2, 1.3, 0)[1] - 28}" r="6" fill="none" stroke="#587177" stroke-width="4"/>`,
  baja: () => base() + caja(-1.4, 0.35, -0.8, 2.8, 1.4, 1.6, OSCURO)
    + `<path d="M${P(-0.9, 0.7, 0.8)[0]} ${P(-0.9, 0.7, 0.8)[1]} L${P(0.9, 1.5, 0.8)[0]} ${P(0.9, 1.5, 0.8)[1]} M${P(-0.9, 1.5, 0.8)[0]} ${P(-0.9, 1.5, 0.8)[1]} L${P(0.9, 0.7, 0.8)[0]} ${P(0.9, 0.7, 0.8)[1]}" stroke="#ed9b86" stroke-width="3" stroke-linecap="round"/>`,
  eventos: () => base() + [0, 1, 2, 3].map((i) => caja(-1.6, 0.35 + i * 0.16, -0.9 + i * 0.05, 2.4, 0.12, 1.6, PAPEL)).join('')
    + caja(1.2, 0.35, -0.2, 0.8, 0.25, 0.8, AMBAR) + caja(1.45, 0.6, 0.05, 0.3, 0.9, 0.3, METAL) + caja(1.3, 1.5, -0.1, 0.6, 0.3, 0.6, AMBAR),
};
const dibujo = (k) => `<svg viewBox="0 0 220 112" aria-hidden="true">${DIBUJOS[k]()}</svg>`;

export function render(root) {
  const pintar = () => {
    if (!store.cargadoEn) { root.innerHTML = cargando(); return; }
    const k = kpis();
    const conteo = { mant: 0, baja: 0 };
    store.equipos.forEach((e) => { const s = estadoEquipo(e); if (s in conteo) conteo[s] += 1; });
    const hoyIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const eventosHoy = store.eventos.filter((e) => new Date(e.fecha_evento).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }) === hoyIso).length;
    const atrasados = [...store.activos].filter((p) => p.vencido).sort((a, b) => b.dias_atraso - a.dias_atraso);
    const pronto = [...store.activos].filter((p) => !p.vencido && new Date(p.fecha_limite) - Date.now() < 2 * 86400000);
    const asuntos = atrasados.length + pronto.length + conteo.mant;
    const fechaLarga = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date());
    const pct = k.total ? Math.round((k.disponibles / k.total) * 100) : 0;
    const porCat = store.categorias.map((c) => { const eqs = store.equipos.filter((e) => e.id_categoria === c.id_categoria); return { nombre: c.nombre, total: eqs.length, disp: eqs.filter((e) => e.disponible).length }; });
    const max = Math.max(1, ...porCat.map((c) => c.total));
    const estaciones = [
      ['disponibles', 'Disponibles', k.disponibles, 'equipos en el estante', '#/inventario?estado=ok', ''],
      ['prestados', 'Prestados', k.activos - k.vencidos, 'préstamos al día', '#/prestamos', ''],
      ['atraso', 'Con atraso', k.vencidos, 'por devolver', '#/prestamos?filtro=vencidos', k.vencidos ? 'late' : ''],
      ['mant', 'Mantenimiento', conteo.mant, 'fuera de servicio', '#/inventario?estado=fuera', conteo.mant ? 'busy' : ''],
      ['baja', 'De baja', conteo.baja, 'retirados', '#/inventario?estado=fuera', ''],
      ['eventos', 'Bitácora', eventosHoy, 'eventos hoy', '#/historial', ''],
    ];
    const peor = atrasados[0];
    root.innerHTML = `
      <div class="panel-intro">
        <p><b>${esc(fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1))}.</b> ${asuntos ? `${asuntos} asunto${asuntos === 1 ? '' : 's'} necesita${asuntos === 1 ? '' : 'n'} atención.` : 'Todo está al día.'}</p>
        <div class="toolbar"><a class="btn" href="#/almacen">${icon('cube')} Ver almacén 3D</a><a class="btn btn-primary" href="#/prestamos">${icon('plus')} Nuevo préstamo</a></div>
      </div>

      <section class="card flowstrip" aria-label="Estado del inventario por estación">
        <div class="flowstrip-row">
          ${estaciones.map(([d, n, v, sub, href, tono]) => `<a class="flowstation" href="${href}">${dibujo(d)}
            <span class="flowstation-name">${n}${tono === 'late' ? '<span class="chip chip-late">Crítico</span>' : tono === 'busy' ? '<span class="chip chip-busy">Atención</span>' : ''}</span>
            <span class="flowstation-num"><b class="${v ? '' : 'is-zero'}">${v}</b><span>${sub}</span></span></a>`).join('')}
        </div>
        <div class="flowstrip-foot"><span>Conteos de hoy, calculados por la base al consultar.</span><a href="#/almacen">Abrir el almacén 3D →</a></div>
      </section>

      <div class="grid-2">
        <section class="card" aria-labelledby="t-atencion">
          <div class="attention-head"><h3 id="t-atencion">Qué necesita atención</h3><p>Préstamos con atraso, los que vencen pronto y los equipos en mantenimiento, de lo más urgente a lo menos.</p></div>
          ${atrasados.length || pronto.length || conteo.mant ? `<ul class="attention">
            ${atrasados.map((p) => `<li><div><strong>${esc(p.estudiante)} lleva ${p.dias_atraso} día${p.dias_atraso === 1 ? '' : 's'} de atraso</strong><p>${esc(p.codigo_inventario)} · ${esc(p.equipo)} · ${esc(p.programa)} · venció ${fecha(p.fecha_limite)}</p><span class="chip chip-late">Crítico</span></div>
              <div class="row-actions"><button class="btn btn-sm" type="button" data-equipo="${p.id_equipo}">Ver equipo</button><button class="btn btn-sm btn-primary" type="button" data-devolver="${p.id_prestamo}">${icon('return')} Registrar devolución</button></div></li>`).join('')}
            ${pronto.map((p) => `<li class="is-amber"><div><strong>${esc(p.codigo_inventario)} vence ${relativo(p.fecha_limite)}</strong><p>${esc(p.estudiante)} · ${esc(p.equipo)}</p><span class="chip chip-busy">Atención</span></div>
              <div class="row-actions"><button class="btn btn-sm" type="button" data-equipo="${p.id_equipo}">Ver equipo</button></div></li>`).join('')}
            ${conteo.mant ? `<li class="is-amber"><div><strong>${conteo.mant} equipo${conteo.mant === 1 ? '' : 's'} en mantenimiento</strong><p>No se pueden prestar hasta volver a ACTIVO.</p><span class="chip chip-busy">Atención</span></div><div class="row-actions"><a class="btn btn-sm" href="#/inventario?estado=fuera">Ver equipos</a></div></li>` : ''}
          </ul>` : vacio('check', 'Nada pendiente', 'No hay atrasos ni vencimientos próximos.')}
        </section>
        <div class="stack">
          ${peor ? `<section class="recommend" aria-labelledby="t-rec"><span class="eyebrow">Qué se recomienda</span>
            <h3 id="t-rec">Recuperar ${esc(peor.codigo_inventario)} de ${esc(peor.estudiante.split(' ')[0])}: ${peor.dias_atraso} días de atraso</h3>
            <p>Es el préstamo con más atraso. Al registrar la devolución el equipo queda disponible y la bitácora guarda el evento con sus días de atraso.</p>
            <button class="btn btn-primary" type="button" data-devolver="${peor.id_prestamo}">Registrar la devolución ${icon('arrow')}</button></section>`
            : `<section class="recommend"><span class="eyebrow">Qué se recomienda</span><h3>Todo al día</h3><p>No hay préstamos con atraso. Puedes registrar un préstamo nuevo.</p><a class="btn btn-primary" href="#/prestamos">Nuevo préstamo ${icon('arrow')}</a></section>`}
          <section class="card panel" aria-labelledby="t-disp">
            <div class="panel-head"><div><h3 id="t-disp">Disponibilidad</h3><p>Por categoría, en este momento</p></div></div>
            <div class="disp-wrap">
              <div class="ring" role="img" aria-label="${pct}% del inventario disponible">
                <svg viewBox="0 0 150 150" aria-hidden="true"><circle class="track" cx="75" cy="75" r="60"/><circle class="val" cx="75" cy="75" r="60" stroke-dasharray="${(2 * Math.PI * 60).toFixed(1)}" stroke-dashoffset="${((1 - pct / 100) * 2 * Math.PI * 60).toFixed(1)}"/></svg>
                <div class="label"><b>${pct}%</b><span>disponible</span></div>
              </div>
              <div class="bars">
                ${porCat.map((c) => `<div class="bar-row"><span class="name">${esc(c.nombre)}</span><span class="bar-track" role="img" aria-label="${c.disp} de ${c.total} disponibles"><i class="ok bar-w-${Math.round((c.disp / max) * 20)}"></i><i class="busy bar-w-${Math.round(((c.total - c.disp) / max) * 20)}"></i></span><span class="val">${c.disp}/${c.total}</span></div>`).join('')}
                <div class="legend"><span><i class="lg-ok"></i>Disponibles</span><span><i class="lg-busy"></i>Fuera del estante</span></div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <section class="card panel" aria-labelledby="t-bit">
        <div class="panel-head"><div><h3 id="t-bit">Actividad reciente</h3><p>Cada préstamo y devolución queda registrado automáticamente</p></div><a class="btn btn-sm" href="#/historial">Historial completo</a></div>
        ${store.eventos.length ? `<div class="activity">${timeline(store.eventos.slice(0, 6))}</div>` : vacio('history', 'Sin eventos', 'Aparecerán con el primer préstamo.')}
      </section>`;
  };

  root.addEventListener('click', (e) => {
    const eq = e.target.closest('[data-equipo]');
    if (eq) abrirEquipo(+eq.dataset.equipo);
    const dev = e.target.closest('[data-devolver]');
    if (dev) devolver(+dev.dataset.devolver, dev);
  });
  pintar();
  return onChange(pintar);
}

export function vacio(ico, t, s) { return `<div class="empty"><span class="ico">${icon(ico, 'icon icon-lg')}</span><b>${esc(t)}</b><span>${esc(s)}</span></div>`; }
export function cargando() { return `<div class="kpis">${'<div class="card kpi"><div class="skeleton sk-a"></div><div class="skeleton sk-b"></div></div>'.repeat(4)}</div>`; }
