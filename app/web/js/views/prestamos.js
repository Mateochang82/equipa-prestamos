// Préstamos: asistente de tres pasos (estudiante → equipo disponible → plazo) que llama a
// CALL sp_prestar_equipo, y lista de préstamos activos con devolución (CALL sp_devolver_equipo).
import { api } from '../api.js';
import { store, onChange, refresh, iconoDe } from '../store.js';
import { esc, icon, $, fechaHora, relativo, iniciales, conBoton, toast, toastError } from '../ui.js';
import { abrirEquipo, devolver } from './equipo.js';
import { vacio, cargando } from './panel.js';
import { sesionActual } from './usuarios.js';

export function render(root, { params }) {
  const sel = { est: null, eq: params.get('equipo') ? +params.get('equipo') : null, dias: null, obs: '', qEst: '', qEq: '' };
  let filtro = params.get('filtro') === 'vencidos' ? 'vencidos' : 'todos';
  let ultimo = null;

  root.innerHTML = `
    <section class="wizard">
      <div class="card panel">
        <div class="panel-head"><div><h3>Nuevo préstamo</h3><p>Un estudiante activo, un equipo físico disponible</p></div></div>
        <div class="steps-bar" aria-hidden="true"><span data-paso="1"></span><span data-paso="2"></span><span data-paso="3"></span></div>
        <div class="form">
          <div class="field"><label for="q-est">1 · Estudiante</label>
            <label class="field-search">${icon('search')}<input id="q-est" type="search" data-q-est placeholder="Nombre, código o programa"></label>
            <div class="pick-list" role="radiogroup" aria-label="Estudiantes" data-estudiantes></div></div>
          <div class="field"><label for="q-eq">2 · Equipo disponible</label>
            <label class="field-search">${icon('search')}<input id="q-eq" type="search" data-q-eq placeholder="Código, marca o categoría"></label>
            <div class="pick-list" role="radiogroup" aria-label="Equipos disponibles" data-equipos></div></div>
          <div class="field"><label for="dias">3 · Plazo: <b data-dias-label>—</b></label><input class="range" id="dias" type="range" min="1" max="7" value="7" data-dias disabled><span class="hint" data-dias-hint>Elige un equipo para ver el máximo de su categoría.</span></div>
          <div class="field"><label for="obs">Observación <span class="hint">(opcional)</span></label><input id="obs" maxlength="255" data-obs placeholder="Ej.: con cargador y estuche"></div>
        </div>
      </div>
      <aside class="summary" aria-live="polite" data-resumen></aside>
    </section>

    <section class="card panel" aria-labelledby="t-lista">
      <div class="panel-head"><div><h3 id="t-lista">Préstamos activos</h3><p>Ordenados por días de atraso, calculados para hoy</p></div>
        <div class="segmented" role="group" aria-label="Filtro" data-filtro><button type="button" data-f="todos" aria-pressed="${filtro === 'todos'}">Todos</button><button type="button" data-f="vencidos" aria-pressed="${filtro === 'vencidos'}">Con atraso</button></div></div>
      <div data-activos></div>
    </section>`;

  const pick = (attrs, avatar, titulo, sub, checked, disabled = false) =>
    `<button class="pick" type="button" role="radio" ${attrs} aria-checked="${checked}" ${disabled ? 'aria-disabled="true" disabled' : ''}>${avatar}<span class="txt"><b>${esc(titulo)}</b><small>${esc(sub)}</small></span></button>`;

  const pintarEstudiantes = () => {
    const q = sel.qEst.toLowerCase();
    const lista = store.estudiantes.filter((s) => !q || `${s.nombres} ${s.apellidos} ${s.codigo} ${s.programa}`.toLowerCase().includes(q));
    $('[data-estudiantes]', root).innerHTML = lista.length ? lista.map((s) => pick(`data-est="${s.id_estudiante}"`, `<span class="avatar">${esc(iniciales(`${s.nombres} ${s.apellidos}`))}</span>`,
      `${s.nombres} ${s.apellidos}`, `${s.codigo} · ${s.programa}${s.activo ? '' : ' · inactivo'}`, sel.est === s.id_estudiante, !s.activo)).join('')
      : '<p class="hint">Sin coincidencias.</p>';
  };
  const pintarEquipos = () => {
    const q = sel.qEq.toLowerCase();
    const libres = store.equipos.filter((e) => e.disponible && (!q || `${e.codigo_inventario} ${e.marca} ${e.modelo} ${e.categoria}`.toLowerCase().includes(q)));
    if (sel.eq && !store.equipos.find((e) => e.id_equipo === sel.eq && e.disponible)) sel.eq = null;
    $('[data-equipos]', root).innerHTML = libres.length ? libres.map((e) => pick(`data-eq="${e.id_equipo}"`, `<span class="avatar avatar-teal">${icon(iconoDe(e.categoria))}</span>`,
      `${e.marca} ${e.modelo}`, `${e.codigo_inventario} · ${e.categoria} · hasta ${e.dias_max_prestamo} días`, sel.eq === e.id_equipo)).join('')
      : `<p class="hint">${q ? 'Sin coincidencias.' : 'No hay equipos disponibles en este momento.'}</p>`;
  };
  const pintarResumen = () => {
    const s = store.estudiantes.find((x) => x.id_estudiante === sel.est);
    const e = store.equipos.find((x) => x.id_equipo === sel.eq);
    const range = $('[data-dias]', root);
    if (e) {
      range.disabled = false; range.max = e.dias_max_prestamo;
      if (sel.dias === null || sel.dias > e.dias_max_prestamo) sel.dias = e.dias_max_prestamo;
      range.value = sel.dias;
      $('[data-dias-hint]', root).textContent = `Máximo de la categoría ${e.categoria}: ${e.dias_max_prestamo} días.`;
    } else { range.disabled = true; $('[data-dias-hint]', root).textContent = 'Elige un equipo para ver el máximo de su categoría.'; }
    $('[data-dias-label]', root).textContent = e ? `${sel.dias} día${sel.dias === 1 ? '' : 's'}` : '—';
    const pasos = [Boolean(s), Boolean(e), Boolean(s && e)];
    root.querySelectorAll('[data-paso]').forEach((n, i) => n.classList.toggle('is-on', pasos[i]));
    const limite = e ? new Date(Date.now() + sel.dias * 86400000) : null;
    $('[data-resumen]', root).innerHTML = `
      <span class="eyebrow">Resumen</span>
      <dl><div><dt>Estudiante</dt><dd>${s ? esc(`${s.nombres} ${s.apellidos}`) : 'Sin elegir'}</dd></div>
        <div><dt>Equipo</dt><dd>${e ? esc(`${e.codigo_inventario} · ${e.marca} ${e.modelo}`) : 'Sin elegir'}</dd></div>
        <div><dt>Devolver a más tardar</dt><dd>${limite ? fechaHora(limite) : '—'}</dd></div></dl>
      <button class="btn btn-accent btn-lg" type="button" data-prestar ${s && e ? '' : 'disabled'}>${icon('check')} Registrar préstamo</button>
      <p class="hint hint-dark">La base bloquea el equipo, fija la fecha límite y el trigger registra la apertura en la misma transacción.</p>
      ${ultimo ? `<div class="callout info">${icon('check')}<div><b>Préstamo #${ultimo.id_prestamo} registrado</b><br><a href="#/historial?prestamo=${ultimo.id_prestamo}">Ver sus eventos</a></div></div>` : ''}`;
  };
  const pintarActivos = () => {
    const cont = $('[data-activos]', root);
    if (!store.cargadoEn) { cont.innerHTML = cargando(); return; }
    const lista = store.activos.filter((p) => filtro === 'todos' || p.vencido).sort((a, b) => b.dias_atraso - a.dias_atraso);
    cont.innerHTML = lista.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Estudiante</th><th>Equipo</th><th class="hide-sm">Prestado</th><th>Vence</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>
      ${lista.map((p) => `<tr><td class="num">${p.id_prestamo}</td><td><b>${esc(p.estudiante)}</b><span class="sub">${esc(p.codigo_estudiante)} · ${esc(p.programa)}</span></td>
        <td><button class="tag is-${p.vencido ? 'late' : 'busy'}" type="button" data-equipo="${p.id_equipo}">${esc(p.codigo_inventario)}</button><span class="sub">${esc(p.equipo)}</span></td>
        <td class="hide-sm">${fechaHora(p.fecha_prestamo)}</td><td>${fechaHora(p.fecha_limite)}<span class="sub">${relativo(p.fecha_limite)}</span></td>
        <td>${p.vencido ? `<span class="chip chip-late">${p.dias_atraso} d de atraso</span>` : '<span class="chip chip-busy">Al día</span>'}</td>
        <td><div class="row-actions"><button class="btn btn-sm" type="button" data-devolver="${p.id_prestamo}">${icon('return')} Devolver</button></div></td></tr>`).join('')}
    </tbody></table></div>` : vacio('check', filtro === 'vencidos' ? 'Ningún préstamo con atraso' : 'No hay préstamos activos', 'Todo en orden.');
  };
  const pintarTodo = () => { if (!store.cargadoEn) return; pintarEstudiantes(); pintarEquipos(); pintarResumen(); pintarActivos(); };

  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-q-est]')) { sel.qEst = e.target.value.trim(); pintarEstudiantes(); }
    if (e.target.matches('[data-q-eq]')) { sel.qEq = e.target.value.trim(); pintarEquipos(); }
    if (e.target.matches('[data-dias]')) { sel.dias = +e.target.value; pintarResumen(); }
    if (e.target.matches('[data-obs]')) sel.obs = e.target.value;
  });
  root.addEventListener('click', async (e) => {
    const est = e.target.closest('[data-est]'); if (est && !est.disabled) { sel.est = +est.dataset.est; pintarEstudiantes(); pintarResumen(); return; }
    const eq = e.target.closest('[data-eq]'); if (eq) { sel.eq = +eq.dataset.eq; sel.dias = null; pintarEquipos(); pintarResumen(); return; }
    const f = e.target.closest('[data-f]'); if (f) { filtro = f.dataset.f; root.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', String(b === f))); pintarActivos(); return; }
    const ver = e.target.closest('[data-equipo]'); if (ver) { abrirEquipo(+ver.dataset.equipo); return; }
    const dev = e.target.closest('[data-devolver]'); if (dev) { devolver(+dev.dataset.devolver, dev); return; }
    const btn = e.target.closest('[data-prestar]');
    if (btn) {
      await conBoton(btn, async () => {
        try {
          const p = await api('/prestamos', { method: 'POST', body: { id_estudiante: sel.est, id_equipo: sel.eq, dias: sel.dias, observacion: sel.obs.trim() || null, id_usuario: sesionActual()?.id_usuario ?? null } });
          ultimo = p;
          toast('Préstamo registrado', `#${p.id_prestamo} · vence ${fechaHora(p.fecha_limite)}. El trigger registró la apertura.`);
          Object.assign(sel, { eq: null, dias: null, obs: '' });
          const o = $('[data-obs]', root); if (o) o.value = '';
          await refresh();
        } catch (err) {
          toastError(err, err.status === 409 ? 'El equipo ya no está disponible' : 'No se pudo prestar');
          await refresh();
        }
      });
    }
  });
  pintarTodo();
  if (!store.cargadoEn) pintarActivos();
  return onChange(pintarTodo);
}
