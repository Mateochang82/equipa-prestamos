// Inventario: CRUD de equipos con búsqueda, filtros por estado y categoría, y vista en tarjetas o tabla.
import { store, onChange, estadoEquipo, prestamoDe, iconoDe } from '../store.js';
import { esc, icon, $ } from '../ui.js';
import { abrirEquipo, formularioEquipo, eliminarEquipo, chipEstado } from './equipo.js';
import { vacio, cargando } from './panel.js';

const FILTROS = [['todos', 'Todos'], ['ok', 'Disponibles'], ['prestados', 'Prestados'], ['late', 'Con atraso'], ['fuera', 'Fuera de servicio']];
let modo = 'tarjetas';

export function render(root, { params }) {
  const st = { q: '', cat: '', estado: params.get('estado') || 'todos' };
  root.innerHTML = `
    <div class="toolbar">
      <label class="field-search">${icon('search')}<span class="sr-only">Buscar equipo</span><input type="search" data-q placeholder="Código, marca o modelo"></label>
      <select class="select" data-cat aria-label="Categoría"><option value="">Todas las categorías</option></select>
      <div class="segmented" role="group" aria-label="Estado" data-estado>${FILTROS.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === st.estado}">${t}</button>`).join('')}</div>
      <span class="spacer"></span>
      <div class="segmented" role="group" aria-label="Vista" data-modo>
        <button type="button" data-m="tarjetas" aria-pressed="${modo === 'tarjetas'}">${icon('grid')}<span class="sr-only">Tarjetas</span></button>
        <button type="button" data-m="tabla" aria-pressed="${modo === 'tabla'}">${icon('list')}<span class="sr-only">Tabla</span></button>
      </div>
      <button class="btn btn-primary" type="button" data-nuevo data-solo-admin>${icon('plus')} Registrar equipo</button>
    </div>
    <p class="result-count" data-count aria-live="polite"></p>
    <div data-lista></div>`;

  const lista = $('[data-lista]', root);
  const selCat = $('[data-cat]', root);

  const coincide = (e) => {
    const s = estadoEquipo(e);
    if (st.estado === 'ok' && s !== 'ok') return false;
    if (st.estado === 'prestados' && !(s === 'busy' || s === 'late')) return false;
    if (st.estado === 'late' && s !== 'late') return false;
    if (st.estado === 'fuera' && !(s === 'mant' || s === 'baja')) return false;
    if (st.cat && String(e.id_categoria) !== st.cat) return false;
    if (st.q && !`${e.codigo_inventario} ${e.marca} ${e.modelo} ${e.numero_serie || ''}`.toLowerCase().includes(st.q)) return false;
    return true;
  };

  const pintar = () => {
    if (!store.cargadoEn) { lista.innerHTML = cargando(); return; }
    if (selCat.options.length === 1) selCat.insertAdjacentHTML('beforeend', store.categorias.map((c) => `<option value="${c.id_categoria}">${esc(c.nombre)}</option>`).join(''));
    const eqs = store.equipos.filter(coincide);
    $('[data-count]', root).textContent = `${eqs.length} de ${store.equipos.length} equipos`;
    if (!eqs.length) {
      lista.innerHTML = vacio('search', 'Ningún equipo coincide', 'Cambia los filtros o registra un equipo nuevo.');
      return;
    }
    if (modo === 'tarjetas') {
      lista.innerHTML = `<div class="equip-grid">${eqs.map((e) => {
        const s = estadoEquipo(e); const p = prestamoDe(e.id_equipo);
        return `<button class="equip tilt is-${s}" type="button" data-tilt data-ver="${e.id_equipo}" aria-label="${esc(`${e.codigo_inventario}, ${e.marca} ${e.modelo}`)}">
          <span class="equip-top"><span class="glyph">${icon(iconoDe(e.categoria), 'icon icon-lg')}</span>${chipEstado(e)}</span>
          <span><strong class="equip-name">${esc(e.marca)} ${esc(e.modelo)}</strong><span class="tag is-${s}">${esc(e.codigo_inventario)}</span></span>
          <span class="meta"><span>${esc(e.categoria)}</span><span>${p ? esc(p.estudiante.split(' ')[0]) + (p.vencido ? ` · ${p.dias_atraso} d` : '') : `hasta ${e.dias_max_prestamo} días`}</span></span>
        </button>`; }).join('')}</div>`;
    } else {
      lista.innerHTML = `<div class="card table-wrap"><table class="data"><thead><tr><th>Equipo</th><th class="hide-sm">Categoría</th><th class="hide-sm">Serie</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>
        ${eqs.map((e) => `<tr><td><b>${esc(e.marca)} ${esc(e.modelo)}</b><span class="sub code">${esc(e.codigo_inventario)}</span></td><td class="hide-sm">${esc(e.categoria)}</td><td class="hide-sm">${esc(e.numero_serie || '—')}</td><td>${chipEstado(e)}</td>
          <td><div class="row-actions"><button class="btn btn-sm" type="button" data-ver="${e.id_equipo}">${icon('eye')}<span class="sr-only">Ver</span></button><button class="btn btn-sm" type="button" data-solo-admin data-editar="${e.id_equipo}">${icon('edit')}<span class="sr-only">Editar</span></button><button class="btn btn-sm btn-danger" type="button" data-solo-admin data-borrar="${e.id_equipo}">${icon('trash')}<span class="sr-only">Eliminar</span></button></div></td></tr>`).join('')}
      </tbody></table></div>`;
    }
  };

  root.addEventListener('input', (e) => { if (e.target.matches('[data-q]')) { st.q = e.target.value.trim().toLowerCase(); pintar(); } });
  root.addEventListener('change', (e) => { if (e.target.matches('[data-cat]')) { st.cat = e.target.value; pintar(); } });
  root.addEventListener('click', (e) => {
    const f = e.target.closest('[data-estado] button');
    if (f) { st.estado = f.dataset.k; root.querySelectorAll('[data-estado] button').forEach((b) => b.setAttribute('aria-pressed', String(b === f))); pintar(); return; }
    const m = e.target.closest('[data-modo] button');
    if (m) { modo = m.dataset.m; root.querySelectorAll('[data-modo] button').forEach((b) => b.setAttribute('aria-pressed', String(b === m))); pintar(); return; }
    if (e.target.closest('[data-nuevo]')) { formularioEquipo(null); return; }
    const ver = e.target.closest('[data-ver]'); if (ver) { abrirEquipo(+ver.dataset.ver); return; }
    const ed = e.target.closest('[data-editar]'); if (ed) { formularioEquipo(store.equipos.find((x) => x.id_equipo === +ed.dataset.editar)); return; }
    const del = e.target.closest('[data-borrar]'); if (del) eliminarEquipo(store.equipos.find((x) => x.id_equipo === +del.dataset.borrar), del);
  });
  pintar();
  return onChange(pintar);
}
