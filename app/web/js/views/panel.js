// Panel: lo que el encargado del mostrador necesita al llegar.
// 1) La barra de inventario: cada segmento es un estado, con el ancho proporcional a sus equipos.
// 2) Qué necesita atención (el foco de la vista) y la acción recomendada.
// 3) Disponibilidad por categoría y actividad reciente.
import { store, onChange, kpis, estadoEquipo } from '../store.js';
import { esc, icon, fecha, relativo } from '../ui.js';
import { abrirEquipo, devolver, timeline } from './equipo.js';

const SEGMENTOS = [
  ['ok', 'Disponibles', '#/inventario?estado=ok'],
  ['busy', 'Prestados', '#/prestamos'],
  ['late', 'Con atraso', '#/prestamos?filtro=vencidos'],
  ['mant', 'Mantenimiento', '#/inventario?estado=fuera'],
  ['baja', 'De baja', '#/inventario?estado=fuera'],
];

export function render(root) {
  const pintar = () => {
    if (!store.cargadoEn) { root.innerHTML = cargando(); return; }
    const k = kpis();
    const conteo = { ok: 0, busy: 0, late: 0, mant: 0, baja: 0 };
    store.equipos.forEach((e) => { conteo[estadoEquipo(e)] += 1; });
    const atrasados = store.activos.filter((p) => p.vencido).sort((a, b) => b.dias_atraso - a.dias_atraso);
    const pronto = store.activos.filter((p) => !p.vencido && new Date(p.fecha_limite) - Date.now() < 2 * 86400000);
    const asuntos = atrasados.length + pronto.length + (conteo.mant ? 1 : 0);
    const hoy = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' }).format(new Date());
    const pct = k.total ? Math.round((k.disponibles / k.total) * 100) : 0;
    const porCat = store.categorias.map((c) => { const eqs = store.equipos.filter((e) => e.id_categoria === c.id_categoria); return { nombre: c.nombre, total: eqs.length, disp: eqs.filter((e) => e.disponible).length }; });
    const max = Math.max(1, ...porCat.map((c) => c.total));
    const peor = atrasados[0];

    root.innerHTML = `
      <div class="panel-intro">
        <p><b>${esc(hoy.charAt(0).toUpperCase() + hoy.slice(1))}.</b> ${asuntos ? `${asuntos} ${asuntos === 1 ? 'asunto necesita' : 'asuntos necesitan'} atención.` : 'Todo está al día.'}</p>
        <a class="btn" href="#/almacen">${icon('cube')} Ver el almacén 3D</a>
      </div>

      <section class="card inv" aria-labelledby="t-inv">
        <div class="inv-head">
          <div class="inv-total"><span id="t-inv">Equipos en inventario</span><b>${k.total}<small>${pct} % disponible ahora</small></b></div>
        </div>
        <div class="inv-bar" role="img" aria-label="${SEGMENTOS.map(([s, n]) => `${n}: ${conteo[s]}`).join(', ')}">
          ${SEGMENTOS.filter(([s]) => conteo[s]).map(([s]) => `<i class="s-${s}" data-peso="${conteo[s]}"></i>`).join('')}
        </div>
        <div class="inv-legend">
          ${SEGMENTOS.map(([s, n, href]) => `<a class="inv-item s-${s}" href="${href}"><span>${n}</span><b class="${conteo[s] ? '' : 'is-zero'}">${conteo[s]}</b></a>`).join('')}
        </div>
      </section>

      <div class="grid-2">
        <div class="stack">
        <section class="card" aria-labelledby="t-atencion">
          <div class="attention-head"><h3 id="t-atencion">Qué necesita atención</h3><p>Préstamos con atraso, los que vencen en menos de dos días y los equipos en mantenimiento.</p></div>
          ${asuntos ? `<ul class="attention">
            ${atrasados.map((p) => `<li><div><strong>${esc(p.estudiante)} lleva ${p.dias_atraso} ${p.dias_atraso === 1 ? 'día' : 'días'} de atraso</strong>
                <p><button class="tag is-late" type="button" data-equipo="${p.id_equipo}">${esc(p.codigo_inventario)}</button> ${esc(p.equipo)}, venció el ${fecha(p.fecha_limite)}</p></div>
              <div class="row-actions"><button class="btn btn-sm" type="button" data-devolver="${p.id_prestamo}">${icon('return')} Registrar devolución</button></div></li>`).join('')}
            ${pronto.map((p) => `<li class="is-amber"><div><strong>${esc(p.estudiante)} debe devolver ${relativo(p.fecha_limite)}</strong>
                <p><button class="tag is-busy" type="button" data-equipo="${p.id_equipo}">${esc(p.codigo_inventario)}</button> ${esc(p.equipo)}</p></div>
              <div class="row-actions"><button class="btn btn-sm" type="button" data-devolver="${p.id_prestamo}">${icon('return')} Registrar devolución</button></div></li>`).join('')}
            ${conteo.mant ? `<li class="is-amber"><div><strong>${conteo.mant} ${conteo.mant === 1 ? 'equipo está' : 'equipos están'} en mantenimiento</strong><p>No se pueden prestar hasta que vuelvan al estado activo.</p></div>
              <div class="row-actions"><a class="btn btn-sm" href="#/inventario?estado=fuera">Ver equipos</a></div></li>` : ''}
          </ul>` : vacio('check', 'Nada pendiente', 'No hay atrasos ni vencimientos próximos.')}
        </section>
        <section class="card panel" aria-labelledby="t-bit">
          <div class="panel-head"><div><h3 id="t-bit">Actividad reciente</h3><p>La base de datos registra cada préstamo y cada devolución</p></div><a class="btn btn-sm" href="#/historial">Ver el historial</a></div>
          ${store.eventos.length ? timeline(store.eventos.slice(0, 5)) : vacio('history', 'Sin actividad', 'Los eventos aparecen con el primer préstamo.')}
        </section>
        </div>

        <div class="stack">
          ${peor ? `<section class="recommend" aria-labelledby="t-rec"><span class="eyebrow">Acción recomendada</span>
            <h3 id="t-rec">Recuperar el ${esc(peor.equipo)} que tiene ${esc(peor.estudiante.split(' ')[0])}</h3>
            <p>Es el préstamo con más atraso: ${peor.dias_atraso} días. Al registrar la devolución, el equipo vuelve a estar disponible.</p>
            <button class="btn" type="button" data-devolver="${peor.id_prestamo}">Registrar la devolución</button></section>`
            : `<section class="recommend"><span class="eyebrow">Acción recomendada</span><h3>No hay préstamos con atraso</h3><p>Todos los equipos prestados están dentro del plazo.</p><a class="btn" href="#/prestamos">Registrar un préstamo</a></section>`}
          <section class="card panel" aria-labelledby="t-disp">
            <div class="panel-head"><div><h3 id="t-disp">Disponibilidad por categoría</h3><p>Equipos en el estante sobre el total</p></div></div>
            <div class="bars">
              ${porCat.map((c) => `<div class="bar-row"><span class="name">${esc(c.nombre)}</span><span class="bar-track" role="img" aria-label="${c.disp} de ${c.total} disponibles"><i class="ok bar-w-${Math.round((c.disp / max) * 20)}"></i><i class="busy bar-w-${Math.round(((c.total - c.disp) / max) * 20)}"></i></span><span class="val">${c.disp}/${c.total}</span></div>`).join('')}
              <div class="legend"><span><i class="lg-ok"></i>Disponibles</span><span><i class="lg-busy"></i>Fuera del estante</span></div>
            </div>
          </section>
        </div>
      </div>`;

    // El ancho de cada segmento se escribe por CSSOM (la CSP no admite estilos en línea).
    root.querySelectorAll('[data-peso]').forEach((seg) => seg.style.setProperty('flex-grow', seg.dataset.peso));
  };

  root.addEventListener('click', (e) => {
    const eq = e.target.closest('[data-equipo]');
    if (eq) { abrirEquipo(+eq.dataset.equipo); return; }
    const dev = e.target.closest('[data-devolver]');
    if (dev) devolver(+dev.dataset.devolver, dev);
  });
  pintar();
  return onChange(pintar);
}

export function vacio(ico, t, s) { return `<div class="empty"><span class="ico">${icon(ico, 'icon icon-lg')}</span><b>${esc(t)}</b><span>${esc(s)}</span></div>`; }
export function cargando() { return `<div class="kpis">${'<div class="card kpi"><div class="skeleton sk-a"></div><div class="skeleton sk-b"></div></div>'.repeat(4)}</div>`; }
