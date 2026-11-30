// Historial: bitácora de eventos (triggers) con filtros y consulta de un préstamo con
// fn_dias_atraso a cualquier fecha de corte.
import { api } from '../api.js';
import { store, onChange } from '../store.js';
import { esc, icon, $, fecha, fechaHora, conBoton, toastError } from '../ui.js';
import { timeline } from './equipo.js';
import { vacio } from './panel.js';

export function render(root, { params }) {
  let tipo = 'todos';
  let eventos = [];
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  root.innerHTML = `
    <div class="grid-2">
      <section class="card panel" aria-labelledby="t-ev">
        <div class="panel-head"><div><h3 id="t-ev">Bitácora de eventos</h3><p>Escrita automáticamente por la base de datos en cada préstamo y devolución</p></div>
          <div class="segmented" role="group" aria-label="Tipo" data-tipo><button type="button" data-t="todos" aria-pressed="true">Todos</button><button type="button" data-t="APERTURA" aria-pressed="false">Aperturas</button><button type="button" data-t="DEVOLUCION" aria-pressed="false">Devoluciones</button></div></div>
        <div data-eventos><div class="skeleton"></div></div>
      </section>
      <section class="card panel" aria-labelledby="t-corte">
        <div class="panel-head"><div><h3 id="t-corte">Atraso a una fecha de corte</h3><p>Los días de atraso de un préstamo a la fecha que elijas</p></div></div>
        <form class="form" data-corte novalidate>
          <div class="form-row">
            <div class="field"><label for="c-id">Préstamo</label><select id="c-id" class="select" data-c-id></select></div>
            <div class="field"><label for="c-fecha">Fecha de corte</label><input id="c-fecha" type="date" value="${hoy}" data-c-fecha></div>
          </div>
          <button class="btn btn-primary" type="submit" data-c-btn>${icon('calendar')} Calcular</button>
        </form>
        <div data-c-res class="corte-res"></div>
      </section>
    </div>`;

  const pintarEventos = () => {
    const lista = eventos.filter((e) => tipo === 'todos' || e.tipo === tipo);
    $('[data-eventos]', root).innerHTML = lista.length ? timeline(lista) : vacio('history', 'Sin eventos de este tipo', 'Registra un préstamo para ver la bitácora en acción.');
  };
  const cargarEventos = async () => {
    try { eventos = await api('/eventos/recientes?limite=100'); pintarEventos(); } catch (e) { $('[data-eventos]', root).innerHTML = `<div class="callout">${icon('alert')} ${esc(e.message)}</div>`; }
  };
  const pintarSelector = () => {
    const s = $('[data-c-id]', root);
    const ids = [...new Set(eventos.map((e) => e.id_prestamo))].sort((a, b) => b - a);
    const actual = s.value || params.get('prestamo') || '';
    s.innerHTML = ids.map((id) => { const ev = eventos.find((x) => x.id_prestamo === id); return `<option value="${id}" ${String(id) === String(actual) ? 'selected' : ''}>#${id} · ${esc(ev.codigo_inventario)} · ${esc(ev.estudiante)}</option>`; }).join('');
  };
  const calcular = async (btn) => conBoton(btn || document.createElement('button'), async () => {
    const id = $('[data-c-id]', root).value; const f = $('[data-c-fecha]', root).value;
    if (!id) return;
    try {
      const [p, evs] = await Promise.all([api(`/prestamos/${id}?fecha_corte=${encodeURIComponent(f)}`), api(`/prestamos/${id}/eventos`)]);
      $('[data-c-res]', root).innerHTML = `
        <div class="corte-big ${p.dias_atraso > 0 ? 'is-late' : ''}"><b>${p.dias_atraso}</b><span>día(s) de atraso al ${fecha(`${p.fecha_corte}T12:00:00-05:00`)}</span></div>
        <dl class="kv"><dt>Prestado</dt><dd>${fechaHora(p.fecha_prestamo)}</dd><dt>Fecha límite</dt><dd>${fechaHora(p.fecha_limite)}</dd><dt>Devuelto</dt><dd>${p.fecha_devolucion ? fechaHora(p.fecha_devolucion) : 'Sigue abierto'}</dd></dl>
        ${timeline(evs.map((ev) => ({ ...ev })))}`;
    } catch (e) { toastError(e); }
  });

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]');
    if (t) { tipo = t.dataset.t; root.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', String(b === t))); pintarEventos(); }
  });
  root.addEventListener('submit', (e) => { e.preventDefault(); calcular($('[data-c-btn]', root)); });
  root.addEventListener('change', (e) => { if (e.target.matches('[data-c-id], [data-c-fecha]')) calcular(); });

  cargarEventos().then(() => { pintarSelector(); calcular(); });
  return onChange(() => { if (store.cargadoEn) cargarEventos().then(pintarSelector); });
}
