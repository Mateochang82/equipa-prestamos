// Sistema: salud de la base, los ocho objetos programables y una prueba de concurrencia en vivo.
import { api } from '../api.js';
import { store, onChange, refresh } from '../store.js';
import { esc, icon, $, conBoton, toast, toastError, confirmar } from '../ui.js';

const OBJETOS = [
  ['Función', 'fn_equipo_disponible(id)', 'Disponibilidad derivada: ACTIVO y sin préstamo abierto.', 'Inventario, almacén 3D, portada'],
  ['Función', 'fn_dias_atraso(id, corte)', 'Días de atraso a una fecha de corte; nunca negativo.', 'Panel, préstamos, historial'],
  ['Procedimiento', 'sp_prestar_equipo', 'Valida, bloquea el equipo (FOR UPDATE) e inserta el préstamo.', 'Nuevo préstamo · POST /prestamos'],
  ['Procedimiento', 'sp_devolver_equipo', 'Rechaza una segunda devolución y registra la fecha.', 'Botón Devolver'],
  ['Vista', 'vw_catalogo_equipos', 'Equipo + categoría + disponibilidad.', 'Inventario · GET /equipos'],
  ['Vista multitabla', 'vw_prestamos_activos', '5 tablas: préstamo, estudiante, programa, equipo, categoría.', 'Panel · préstamos activos'],
  ['Trigger', 'trg_prestamo_apertura', 'Registra APERTURA (y DEVOLUCION si se inserta ya cerrado).', 'Historial · bitácora'],
  ['Trigger', 'trg_prestamo_devolucion', 'Registra DEVOLUCION una sola vez; rechaza cambios posteriores.', 'Historial · bitácora'],
];

export function render(root) {
  root.innerHTML = `
    <section class="kpis" data-salud aria-label="Salud del sistema"></section>
    <section class="card panel" aria-labelledby="t-conc">
      <div class="panel-head"><div><h3 id="t-conc">Prueba de concurrencia en vivo</h3><p>Envía varias solicitudes de préstamo a la vez sobre el mismo equipo libre. La base de datos debe aceptar solo una.</p></div></div>
      <div class="toolbar">
        <select class="select" data-c-eq aria-label="Equipo para la prueba"></select>
        <select class="select" data-c-n aria-label="Número de solicitudes simultáneas"><option value="2">2 solicitudes</option><option value="5" selected>5 solicitudes</option><option value="10">10 solicitudes</option></select>
        <button class="btn btn-accent" type="button" data-c-run>${icon('zap')} Lanzar a la vez</button>
      </div>
      <div class="race" data-race aria-live="polite"></div>
    </section>
    <section class="card panel" aria-labelledby="t-obj">
      <div class="panel-head"><div><h3 id="t-obj">Lógica en la base de datos</h3><p>Los ocho objetos programables y dónde se ven en la consola</p></div><a class="btn btn-sm" href="/docs" target="_blank" rel="noopener">${icon('ext')} API (/docs)</a></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Tipo</th><th>Objeto</th><th class="hide-sm">Qué hace</th><th>Dónde se ve</th></tr></thead><tbody>
        ${OBJETOS.map(([t, n, q, d]) => `<tr><td><span class="chip chip-plain">${t}</span></td><td class="code">${n}</td><td class="hide-sm">${q}</td><td>${d}</td></tr>`).join('')}
      </tbody></table></div>
    </section>`;

  const pintar = () => {
    const s = store.salud;
    $('[data-salud]', root).innerHTML = s ? `
      <article class="card kpi ok"><span class="ico">${icon('db')}</span><span>Motor</span><b class="kpi-text">${esc(s.version)}</b><small>Base ${esc(s.database)}</small></article>
      <article class="card kpi"><span class="ico">${icon('layers')}</span><span>Tablas</span><b>${s.tablas}</b><small>En tercera forma normal</small></article>
      <article class="card kpi"><span class="ico">${icon('grid')}</span><span>Vistas</span><b>${s.vistas}</b><small>Catálogo y préstamos activos</small></article>
      <article class="card kpi"><span class="ico">${icon('shield')}</span><span>Rol de la API</span><b class="kpi-text">prestamos_api</b><small>Sin superusuario · no puede borrar la bitácora</small></article>`
      : `<div class="callout">${icon('alert')} Sin conexión con la API.</div>`;
    const sel = $('[data-c-eq]', root);
    const prev = sel.value;
    const libres = store.equipos.filter((e) => e.disponible);
    sel.innerHTML = libres.length ? libres.map((e) => `<option value="${e.id_equipo}" ${String(e.id_equipo) === prev ? 'selected' : ''}>${esc(e.codigo_inventario)} · ${esc(e.marca)} ${esc(e.modelo)}</option>`).join('') : '<option value="">No hay equipos libres</option>';
  };

  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-c-run]');
    if (!btn) return;
    const id = +$('[data-c-eq]', root).value; const n = +$('[data-c-n]', root).value;
    if (!id) return;
    const eq = store.equipos.find((x) => x.id_equipo === id);
    const ok = await confirmar({ titulo: 'Lanzar la prueba', mensaje: `Se enviarán ${n} solicitudes de préstamo simultáneas sobre ${eq.codigo_inventario}, una por estudiante activo. Si una se acepta, el préstamo se devolverá al final para dejar el equipo libre. Los eventos quedan en la bitácora, como en cualquier operación real.`, accion: 'Lanzar' });
    if (!ok) return;
    await conBoton(btn, async () => {
      const estudiantes = store.estudiantes.filter((s) => s.activo);
      const race = $('[data-race]', root);
      race.innerHTML = Array.from({ length: n }, (_, i) => `<div class="lane" data-lane="${i}"><span>Solicitud ${i + 1} · ${esc(estudiantes[i % estudiantes.length].nombres)}</span><i class="lane-bar"></i><b>…</b></div>`).join('');
      const t0 = performance.now();
      const res = await Promise.all(Array.from({ length: n }, (_, i) => api('/prestamos', { method: 'POST', body: { id_estudiante: estudiantes[i % estudiantes.length].id_estudiante, id_equipo: id } })
        .then((p) => ({ i, ok: true, p, ms: performance.now() - t0 }))
        .catch((err) => ({ i, ok: false, err, ms: performance.now() - t0 }))));
      res.forEach((r) => {
        const lane = race.querySelector(`[data-lane="${r.i}"]`);
        lane.classList.add(r.ok ? 'is-ok' : 'is-no');
        lane.querySelector('b').textContent = r.ok ? `201 · préstamo #${r.p.id_prestamo}` : `${r.err.status} · ${r.err.sqlstate || ''} ${r.err.message}`;
      });
      const ganador = res.find((r) => r.ok);
      race.insertAdjacentHTML('beforeend', `<p class="race-sum"><b>${res.filter((r) => r.ok).length} aceptada</b> y ${res.filter((r) => !r.ok).length} rechazadas en ${Math.round(Math.max(...res.map((r) => r.ms)))} ms. ${ganador ? 'Devolviendo el préstamo de prueba…' : ''}</p>`);
      if (ganador) {
        try { await api(`/prestamos/${ganador.p.id_prestamo}/devolucion`, { method: 'POST', body: { observacion: 'Prueba de concurrencia en vivo' } }); race.querySelector('.race-sum').insertAdjacentText('beforeend', ' Listo: el equipo vuelve a estar disponible.'); }
        catch (err) { toastError(err); }
      }
      toast('Prueba terminada', 'Un único préstamo abierto, como exige el índice único parcial.');
      await refresh();
    }).catch(toastError);
  });

  pintar();
  return onChange(pintar);
}
