// Panel: prioridades del día, indicadores, préstamos activos, disponibilidad por categoría y bitácora.
import { store, onChange, kpis } from '../store.js';
import { esc, icon, fecha, relativo, iniciales } from '../ui.js';
import { abrirEquipo, devolver, timeline } from './equipo.js';

export function render(root) {
  const pintar = () => {
    if (!store.cargadoEn) { root.innerHTML = cargando(); return; }
    const k = kpis();
    const hoy = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' }).format(new Date());
    const pct = k.total ? Math.round((k.disponibles / k.total) * 100) : 0;
    const porCat = store.categorias.map((c) => {
      const eqs = store.equipos.filter((e) => e.id_categoria === c.id_categoria);
      return { nombre: c.nombre, total: eqs.length, disp: eqs.filter((e) => e.disponible).length };
    });
    const max = Math.max(1, ...porCat.map((c) => c.total));
    const activos = [...store.activos].sort((a, b) => b.dias_atraso - a.dias_atraso);
    root.innerHTML = `
      <section class="welcome" aria-labelledby="w-title">
        <div>
          <span class="eyebrow">${esc(hoy)}</span>
          <h2 id="w-title">Tu inventario, <em>en un vistazo.</em></h2>
          <p>Lo que necesita atención hoy, según la base de datos.</p>
          <div class="priorities">
            <a class="priority ${k.vencidos ? '' : 'is-zero'}" href="#/prestamos?filtro=vencidos"><b>${k.vencidos}</b><span>Préstamos con atraso<small>Contactar y registrar la devolución</small></span></a>
            <a class="priority ${k.activos ? '' : 'is-zero'}" href="#/prestamos"><b>${k.activos}</b><span>Préstamos activos<small>Equipos fuera del estante</small></span></a>
            <a class="priority ${k.fuera ? '' : 'is-zero'}" href="#/inventario?estado=fuera"><b>${k.fuera}</b><span>Fuera de servicio<small>En mantenimiento o de baja</small></span></a>
          </div>
        </div>
        <div class="welcome-actions">
          <a class="btn btn-accent btn-lg" href="#/prestamos">${icon('plus')} Nuevo préstamo</a>
          <a class="btn btn-glass btn-lg" href="#/almacen">${icon('cube')} Ver almacén 3D</a>
        </div>
      </section>

      <section class="kpis" aria-label="Indicadores">
        ${kpi('box', 'Equipos en inventario', k.total, `${store.categorias.length} categorías`, '')}
        ${kpi('check', 'Disponibles ahora', k.disponibles, `${pct}% del inventario`, 'ok')}
        ${kpi('swap', 'Préstamos activos', k.activos, 'vw_prestamos_activos', 'busy')}
        ${kpi('alert', 'Con atraso', k.vencidos, k.vencidos ? 'Requieren seguimiento' : 'Todo al día', 'late')}
      </section>

      <div class="grid-2">
        <section class="card panel" aria-labelledby="t-activos">
          <div class="panel-head"><div><h3 id="t-activos">Préstamos activos</h3><p>Ordenados por días de atraso (fn_dias_atraso)</p></div><a class="btn btn-sm" href="#/prestamos">Ver todos</a></div>
          ${activos.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Estudiante</th><th>Equipo</th><th class="hide-sm">Vence</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>
            ${activos.slice(0, 6).map((p) => `<tr>
              <td><b class="nowrap">${esc(p.estudiante)}</b><span class="sub">${esc(p.codigo_estudiante)}</span></td>
              <td><button class="btn btn-ghost btn-sm" type="button" data-equipo="${p.id_equipo}">${esc(p.codigo_inventario)}</button><span class="sub">${esc(p.equipo)}</span></td>
              <td class="hide-sm nowrap">${fecha(p.fecha_limite)}<span class="sub">${relativo(p.fecha_limite)}</span></td>
              <td>${p.vencido ? `<span class="chip chip-late">${p.dias_atraso} d de atraso</span>` : '<span class="chip chip-busy">Al día</span>'}</td>
              <td><div class="row-actions"><button class="btn btn-sm btn-teal" type="button" data-devolver="${p.id_prestamo}">${icon('return')} Devolver</button></div></td></tr>`).join('')}
          </tbody></table></div>` : vacio('swap', 'No hay préstamos activos', 'Todos los equipos están en el estante.')}
        </section>

        <section class="card panel" aria-labelledby="t-disp">
          <div class="panel-head"><div><h3 id="t-disp">Disponibilidad</h3><p>Desde vw_catalogo_equipos</p></div></div>
          <div class="disp-wrap">
            <div class="ring" role="img" aria-label="${pct}% del inventario disponible">
              <svg viewBox="0 0 150 150" aria-hidden="true"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14a3a1"/><stop offset="1" stop-color="#5fd0c8"/></linearGradient></defs>
                <circle class="track" cx="75" cy="75" r="60"/><circle class="val" cx="75" cy="75" r="60" stroke-dasharray="${(2 * Math.PI * 60).toFixed(1)}" stroke-dashoffset="${((1 - pct / 100) * 2 * Math.PI * 60).toFixed(1)}"/></svg>
              <div class="label"><b>${pct}%</b><span>disponible</span></div>
            </div>
            <div class="bars">
              ${porCat.map((c) => `<div class="bar-row"><span class="name">${esc(c.nombre)}</span><span class="bar-track" role="img" aria-label="${c.disp} de ${c.total} disponibles"><i class="ok bar-w-${Math.round((c.disp / max) * 20)}"></i><i class="busy bar-w-${Math.round(((c.total - c.disp) / max) * 20)}"></i></span><span class="val">${c.disp}/${c.total}</span></div>`).join('')}
              <div class="legend"><span><i class="lg-ok"></i>Disponibles</span><span><i class="lg-busy"></i>Prestados o fuera de servicio</span></div>
            </div>
          </div>
        </section>
      </div>

      <section class="card panel" aria-labelledby="t-bit">
        <div class="panel-head"><div><h3 id="t-bit">Actividad reciente</h3><p>Bitácora evento_prestamo · la escriben los triggers</p></div><a class="btn btn-sm" href="#/historial">Historial completo</a></div>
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

function kpi(ico, label, val, sub, tone) {
  return `<article class="card kpi tilt ${tone}" data-tilt><span class="ico">${icon(ico)}</span><span>${esc(label)}</span><b class="${val ? '' : 'is-zero'}">${val}</b><small>${esc(sub)}</small></article>`;
}
export function vacio(ico, t, s) { return `<div class="empty"><span class="ico">${icon(ico, 'icon icon-lg')}</span><b>${esc(t)}</b><span>${esc(s)}</span></div>`; }
export function cargando() { return `<div class="kpis">${'<div class="card kpi"><div class="skeleton sk-a"></div><div class="skeleton sk-b"></div></div>'.repeat(4)}</div>`; }
void iniciales;
