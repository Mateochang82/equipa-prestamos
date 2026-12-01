// Ficha de equipo (panel lateral), formulario de alta/edición, baja y devolución.
// Lo usan el inventario, el almacén 3D, el panel y la paleta de comandos.
import { api } from '../api.js';
import { store, refresh, estadoEquipo, prestamoDe, ESTADOS, iconoDe } from '../store.js';
import { esc, icon, drawer, modal, closeLayer, confirmar, conBoton, toast, toastError, fecha, fechaHora } from '../ui.js';

export function chipEstado(eq) {
  const s = ESTADOS[estadoEquipo(eq)];
  return `<span class="chip ${s.chip}">${s.txt}</span>`;
}

export async function abrirEquipo(id) {
  let eq = store.equipos.find((e) => e.id_equipo === id);
  if (!eq) { try { eq = await api(`/equipos/${id}`); } catch (e) { toastError(e); return; } }
  const p = prestamoDe(id);
  const st = estadoEquipo(eq);
  const box = drawer({
    titulo: `<span class="crumb"><span class="tag is-${st}">${esc(eq.codigo_inventario)}</span>${esc(eq.categoria)}</span><h2 id="layer-title">${esc(eq.marca)} ${esc(eq.modelo)}</h2>`,
    cuerpo: `
      <div class="toolbar">${chipEstado(eq)}<span class="chip chip-plain">${icon(iconoDe(eq.categoria))} Préstamo de hasta ${eq.dias_max_prestamo} días</span></div>
      ${p ? `<div class="callout ${p.vencido ? '' : 'info'}">${icon(p.vencido ? 'alert' : 'clock')}<div><b>${p.vencido ? `Con ${p.dias_atraso} día(s) de atraso` : 'Prestado'}</b><br>${esc(p.estudiante)} · ${esc(p.programa)}<br>Vence ${fechaHora(p.fecha_limite)}</div></div>` : ''}
      <dl class="kv">
        <dt>Código</dt><dd class="code">${esc(eq.codigo_inventario)}</dd>
        <dt>Serie</dt><dd>${esc(eq.numero_serie || 'Sin serie registrada')}</dd>
        <dt>Estado físico</dt><dd>${esc(eq.estado)}</dd>
        <dt>Adquirido</dt><dd>${fecha(eq.fecha_adquisicion)}</dd>
      </dl>
      <div class="toolbar">
        ${st === 'ok' ? `<a class="btn btn-primary" href="#/prestamos?equipo=${eq.id_equipo}">${icon('swap')} Prestar</a>` : ''}
        ${p ? `<button class="btn btn-teal" type="button" data-devolver="${p.id_prestamo}">${icon('return')} Registrar devolución</button>` : ''}
        <button class="btn" type="button" data-editar data-solo-admin>${icon('edit')} Editar</button>
        <button class="btn btn-danger" type="button" data-borrar data-solo-admin>${icon('trash')} Eliminar</button>
      </div>
      <div><h3 class="panel-title">Historial</h3><div data-hist><div class="skeleton"></div></div></div>`,
  });
  box.querySelector('[data-editar]').addEventListener('click', () => formularioEquipo(eq));
  box.querySelector('[data-borrar]').addEventListener('click', (e) => eliminarEquipo(eq, e.currentTarget));
  const dev = box.querySelector('[data-devolver]');
  if (dev) dev.addEventListener('click', (e) => devolver(+dev.dataset.devolver, e.currentTarget));
  box.querySelector('a[href^="#/prestamos"]')?.addEventListener('click', () => closeLayer());
  try {
    const hist = await api(`/equipos/${id}/historial`);
    const cont = box.querySelector('[data-hist]');
    if (!cont) return;
    cont.innerHTML = hist.length ? timeline(hist) : `<div class="empty"><span class="ico">${icon('history', 'icon icon-lg')}</span><b>Sin préstamos todavía</b><span>Los eventos aparecen aquí cuando el trigger los registra.</span></div>`;
  } catch (e) {
    const cont = box.querySelector('[data-hist]');
    if (cont) cont.innerHTML = `<div class="callout">${icon('alert')} ${esc(e.message)}</div>`;
  }
}

export function timeline(eventos) {
  return `<ol class="timeline">${eventos.map((ev) => `
    <li><span class="dot ${ev.tipo === 'DEVOLUCION' ? 'dev' : ''}">${icon(ev.tipo === 'DEVOLUCION' ? 'return' : 'swap')}</span>
      <div><b>${ev.tipo === 'DEVOLUCION' ? 'Devolución' : 'Préstamo'} #${ev.id_prestamo}</b>
      <time datetime="${esc(ev.fecha_evento)}">${fechaHora(ev.fecha_evento)}</time>
      <p>${esc(ev.detalle || '')}</p>${ev.estudiante ? `<small>${esc(ev.estudiante)}${ev.codigo_inventario ? ` · ${esc(ev.codigo_inventario)}` : ''}</small>` : ''}</div></li>`).join('')}</ol>`;
}

export function formularioEquipo(eq) {
  const nuevo = !eq;
  const v = eq || { codigo_inventario: '', numero_serie: '', id_categoria: store.categorias[0]?.id_categoria, marca: '', modelo: '', estado: 'ACTIVO', fecha_adquisicion: '' };
  const box = modal({
    titulo: nuevo ? 'Registrar equipo' : `Editar ${esc(eq.codigo_inventario)}`,
    cuerpo: `<form class="form" novalidate data-form>
      <div class="form-row">
        <div class="field"><label for="f-codigo">Código de inventario</label><input id="f-codigo" name="codigo_inventario" required maxlength="20" value="${esc(v.codigo_inventario)}" placeholder="INV-POR-010" autofocus></div>
        <div class="field"><label for="f-serie">Número de serie <span class="hint">(opcional)</span></label><input id="f-serie" name="numero_serie" maxlength="60" value="${esc(v.numero_serie || '')}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="f-marca">Marca</label><input id="f-marca" name="marca" required maxlength="60" value="${esc(v.marca)}"></div>
        <div class="field"><label for="f-modelo">Modelo</label><input id="f-modelo" name="modelo" required maxlength="80" value="${esc(v.modelo)}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label for="f-cat">Categoría</label><select id="f-cat" name="id_categoria">${store.categorias.map((c) => `<option value="${c.id_categoria}" ${c.id_categoria === v.id_categoria ? 'selected' : ''}>${esc(c.nombre)} · ${c.dias_max_prestamo} días</option>`).join('')}</select></div>
        <div class="field"><label for="f-estado">Estado físico</label><select id="f-estado" name="estado">${['ACTIVO', 'MANTENIMIENTO', 'BAJA'].map((s) => `<option ${s === v.estado ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="f-fecha">Fecha de adquisición <span class="hint">(vacía = hoy${nuevo ? '' : '; se conserva la registrada'})</span></label><input id="f-fecha" type="date" name="fecha_adquisicion" value="${esc(v.fecha_adquisicion || '')}"></div>
      <p class="hint" data-form-error role="alert"></p>
    </form>`,
    pie: `<button class="btn" type="button" data-close>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>${icon('check')} ${nuevo ? 'Registrar' : 'Guardar cambios'}</button>`,
  });
  const form = box.querySelector('[data-form]');
  const guardar = box.querySelector('[data-guardar]');
  const enviar = () => conBoton(guardar, async () => {
    const data = Object.fromEntries(new FormData(form));
    let ok = true;
    form.querySelectorAll('.field').forEach((f) => { f.classList.remove('has-error'); f.querySelector('.error')?.remove(); });
    for (const k of ['codigo_inventario', 'marca', 'modelo']) {
      if (!data[k].trim()) { ok = false; const f = form.querySelector(`[name="${k}"]`).closest('.field'); f.classList.add('has-error'); f.insertAdjacentHTML('beforeend', '<span class="error">Obligatorio</span>'); }
    }
    if (!ok) return;
    const body = { codigo_inventario: data.codigo_inventario.trim(), numero_serie: data.numero_serie.trim() || null, id_categoria: +data.id_categoria,
      marca: data.marca.trim(), modelo: data.modelo.trim(), estado: data.estado, fecha_adquisicion: data.fecha_adquisicion || null };
    try {
      const res = await api(nuevo ? '/equipos' : `/equipos/${eq.id_equipo}`, { method: nuevo ? 'POST' : 'PUT', body });
      closeLayer();
      toast(nuevo ? 'Equipo registrado' : 'Cambios guardados', `${res.codigo_inventario} · ${res.marca} ${res.modelo}`);
      await refresh();
    } catch (e) {
      box.querySelector('[data-form-error]').innerHTML = `<span class="callout">${icon('alert')} ${esc(e.message)}</span>`;
    }
  });
  guardar.addEventListener('click', enviar);
  form.addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); enviar(); } });
}

export async function eliminarEquipo(eq, btn) {
  const ok = await confirmar({ titulo: `¿Eliminar ${eq.codigo_inventario}?`, mensaje: 'Solo se puede borrar un equipo sin historial. Si tiene préstamos registrados, la base de datos lo impide para conservar la trazabilidad.', accion: 'Eliminar', peligro: true });
  if (!ok) return;
  try {
    await api(`/equipos/${eq.id_equipo}`, { method: 'DELETE' });
    toast('Equipo eliminado', `${eq.codigo_inventario} ya no está en el inventario.`);
    closeLayer();
    await refresh();
  } catch (e) { toastError(e, 'La base de datos protegió el equipo'); }
  void btn;
}

export async function devolver(idPrestamo, btn) {
  return conBoton(btn || document.createElement('button'), async () => {
    try {
      const r = await api(`/prestamos/${idPrestamo}/devolucion`, { method: 'POST', body: {} });
      toast('Devolución registrada', r.dias_atraso > 0 ? `Se devolvió con ${r.dias_atraso} día(s) de atraso. El trigger dejó el evento en la bitácora.` : 'A tiempo. El trigger dejó el evento en la bitácora.');
      closeLayer();
      await refresh();
      return r;
    } catch (e) { toastError(e); return null; }
  });
}
