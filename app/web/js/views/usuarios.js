// Usuarios: quién opera la consola (ADMIN o PRESTADOR), con la clave cifrada en la base,
// inicio de sesión contra fn_autenticar y el conteo de préstamos que registró cada uno.
import { api } from '../api.js';
import { esc, icon, $, fechaHora, conBoton, toast, toastError, modal, closeLayer } from '../ui.js';
import { vacio } from './panel.js';

const CLAVE = 'equipa.usuario';
export const sesionActual = () => { try { return JSON.parse(sessionStorage.getItem(CLAVE)); } catch { return null; } };
export const guardarSesion = (u) => { if (u) sessionStorage.setItem(CLAVE, JSON.stringify(u)); else sessionStorage.removeItem(CLAVE); pintarSesionLateral(); };

export function pintarSesionLateral() {
  const s = sesionActual();
  document.documentElement.dataset.nivel = s ? String(s.nivel) : '0';
  const el = document.querySelector('[data-sesion]');
  if (!el) return;
  const u = sesionActual();
  el.innerHTML = u ? `${icon('users')} <span><b>${esc(u.nombre_usuario)}</b> · ${esc(u.rol)} (nivel ${u.nivel})</span>` : `${icon('lock')} <span>Sin sesión · solo consulta</span>`;
}

export function render(root) {
  let usuarios = [];
  root.innerHTML = `
    <div class="grid-2">
      <section class="card panel" aria-labelledby="t-ses">
        <div class="panel-head"><div><h3 id="t-ses">Sesión</h3><p>La clave se compara dentro de PostgreSQL con fn_autenticar</p></div></div>
        <div data-ses></div>
      </section>
      <section class="card panel" aria-labelledby="t-rol">
        <div class="panel-head"><div><h3 id="t-rol">Niveles de seguridad</h3><p>Tablas rol, usuario y sesion; los valida la base con fn_usuario_de_sesion</p></div></div>
        <ul class="hint user-roles">
          <li><b>Nivel 0 · sin sesión</b>: solo consultar.</li>
          <li><b>Nivel 1 · PRESTADOR</b>: además, registrar préstamos y devoluciones. Cada préstamo guarda qué usuario lo registró (prestamo.id_usuario).</li>
          <li><b>Nivel 2 · ADMIN</b>: además, crear, editar y eliminar equipos y administrar usuarios.</li>
          <li>La sesión es un token que vence en 8 horas; la base guarda solo su hash SHA-256.</li>
          <li>La clave se guarda solo como hash bcrypt (pgcrypto). La API no puede leer esa columna.</li>
          <li>Los usuarios no se borran: se desactivan, para no perder quién prestó cada equipo.</li>
        </ul>
      </section>
    </div>
    <div class="toolbar user-toolbar"><p class="result-count" data-count aria-live="polite"></p><span class="spacer"></span>
      <button class="btn btn-primary" type="button" data-nuevo>${icon('plus')} Crear usuario</button></div>
    <div data-lista><div class="skeleton"></div></div>`;

  const lista = $('[data-lista]', root);

  const pintarSesion = () => {
    const u = sesionActual();
    const box = $('[data-ses]', root);
    if (u) {
      box.innerHTML = `<p>Sesión iniciada como <b>${esc(u.nombre_completo)}</b> (<span class="code">${esc(u.nombre_usuario)}</span>, ${esc(u.rol)}, nivel ${u.nivel}).</p>
        <p class="hint">Los préstamos que registres quedan a su nombre.</p>
        <button class="btn" type="button" data-salir>${icon('x')} Cerrar sesión</button>`;
      $('[data-salir]', box).addEventListener('click', async () => { try { await api('/sesion', { method: 'DELETE' }); } catch { /* ya vencida */ } guardarSesion(null); toast('Sesión cerrada'); location.hash = '#/panel'; });
      return;
    }
    box.innerHTML = `<form class="form" data-login novalidate>
        <div class="form-row">
          <div class="field"><label for="l-user">Usuario</label><input id="l-user" name="nombre_usuario" autocomplete="username" required maxlength="30" placeholder="prestador1"></div>
          <div class="field"><label for="l-pass">Clave</label><input id="l-pass" name="clave" type="password" autocomplete="current-password" required maxlength="72"></div>
        </div>
        <button class="btn btn-primary" type="submit" data-entrar>${icon('lock')} Iniciar sesión</button>
        <p class="hint" data-login-error role="alert"></p>
      </form>`;
    const form = $('[data-login]', box);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      conBoton($('[data-entrar]', box), async () => {
        const d = Object.fromEntries(new FormData(form));
        try {
          const u = await api('/sesion', { method: 'POST', body: { nombre_usuario: d.nombre_usuario.trim().toLowerCase(), clave: d.clave } });
          guardarSesion(u); pintarSesion(); cargar();
          toast('Sesión iniciada', `${u.nombre_completo} · ${u.rol}`);
        } catch (err) {
          $('[data-login-error]', box).innerHTML = `<span class="callout">${icon('alert')} ${esc(err.message)}</span>`;
        }
      });
    });
  };

  const pintar = () => {
    $('[data-count]', root).textContent = `${usuarios.length} usuarios registrados`;
    if (!usuarios.length) { lista.innerHTML = vacio('users', 'No hay usuarios', 'Crea el primero con «Crear usuario».'); return; }
    lista.innerHTML = `<div class="card table-wrap"><table class="data"><thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th class="hide-sm">Préstamos registrados</th><th class="hide-sm">Último acceso</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>
      ${usuarios.map((u) => `<tr><td><b>${esc(u.nombre_completo)}</b><span class="sub code">${esc(u.nombre_usuario)}</span></td>
        <td><span class="tag">${esc(u.rol)}</span></td>
        <td>${u.activo ? '<span class="chip chip-ok">Activo</span>' : '<span class="chip chip-plain">Inactivo</span>'}</td>
        <td class="hide-sm">${u.prestamos_registrados}</td>
        <td class="hide-sm">${u.ultimo_acceso ? fechaHora(u.ultimo_acceso) : '—'}</td>
        <td><button class="btn btn-sm" type="button" data-toggle="${u.id_usuario}">${u.activo ? 'Desactivar' : 'Activar'}</button></td></tr>`).join('')}
      </tbody></table></div>`;
  };

  const cargar = async () => {
    const s = sesionActual();
    if (!s || s.nivel < 2) {
      $('[data-count]', root).textContent = '';
      lista.innerHTML = vacio('lock', 'Solo el administrador ve la lista de usuarios', 'Inicia sesión con un usuario ADMIN (nivel 2) para crear, activar o desactivar usuarios.');
      return;
    }
    try { usuarios = await api('/usuarios'); pintar(); } catch (e) { if (e.status === 401) guardarSesion(null); toastError(e, 'No se pudieron cargar los usuarios'); }
  };

  lista.addEventListener('click', (e) => {
    const b = e.target.closest('[data-toggle]');
    if (!b) return;
    const u = usuarios.find((x) => x.id_usuario === +b.dataset.toggle);
    conBoton(b, async () => {
      try {
        const r = await api(`/usuarios/${u.id_usuario}`, { method: 'PATCH', body: { activo: !u.activo } });
        toast(r.activo ? 'Usuario activado' : 'Usuario desactivado', r.nombre_usuario);
        await cargar();
      } catch (err) { toastError(err); }
    });
  });

  $('[data-nuevo]', root).addEventListener('click', () => formularioUsuario(cargar));
  pintarSesion();
  cargar();
}

function formularioUsuario(alGuardar) {
  const box = modal({
    titulo: 'Crear usuario',
    cuerpo: `<form class="form" novalidate data-form>
      <div class="form-row">
        <div class="field"><label for="u-user">Usuario</label><input id="u-user" name="nombre_usuario" required maxlength="30" placeholder="prestador3" autofocus><span class="hint">Minúsculas, números, punto o guion; sin espacios.</span></div>
        <div class="field"><label for="u-rol">Rol</label><select id="u-rol" name="rol"><option>PRESTADOR</option><option>ADMIN</option></select></div>
      </div>
      <div class="field"><label for="u-nombre">Nombre completo</label><input id="u-nombre" name="nombre_completo" required maxlength="120" placeholder="Prestador 3"></div>
      <div class="field"><label for="u-clave">Clave <span class="hint">(mínimo 6 caracteres; se guarda cifrada)</span></label><input id="u-clave" name="clave" type="password" autocomplete="new-password" required minlength="6" maxlength="72"></div>
      <p class="hint" data-form-error role="alert"></p>
    </form>`,
    pie: `<button class="btn" type="button" data-close>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>${icon('check')} Crear usuario</button>`,
  });
  const form = box.querySelector('[data-form]');
  const guardar = box.querySelector('[data-guardar]');
  const enviar = () => conBoton(guardar, async () => {
    const d = Object.fromEntries(new FormData(form));
    const body = { nombre_usuario: d.nombre_usuario.trim().toLowerCase(), nombre_completo: d.nombre_completo.trim(), rol: d.rol, clave: d.clave };
    try {
      const r = await api('/usuarios', { method: 'POST', body });
      closeLayer();
      toast('Usuario creado', `${r.nombre_usuario} · ${r.rol}`);
      await alGuardar();
    } catch (e) {
      box.querySelector('[data-form-error]').innerHTML = `<span class="callout">${icon('alert')} ${esc(e.message)}</span>`;
    }
  });
  guardar.addEventListener('click', enviar);
  form.addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
}
