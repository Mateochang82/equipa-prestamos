// Recorrido de la web Equipa con Playwright (Chromium sin interfaz).
//   - capturas a 1440, 1024 y 390 px de la portada y las seis vistas de la consola;
//   - portada con movimiento reducido;
//   - errores de consola, errores de página y violaciones de CSP;
//   - flujo completo por la interfaz: registrar equipo → prestar → duplicado 409 → devolver → historial.
// Uso (Playwright no es dependencia del proyecto; se usa una instalación existente):
//   $env:NODE_PATH="<carpeta>\node_modules"; $env:BASE="http://localhost:8099"; node tests/web/recorrido.cjs
// Escribe capturas y un informe en docs/web/capturas/ y tests/resultados/web_<fecha>.md.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:8000';
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'web', 'capturas');
const RUN = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
fs.mkdirSync(OUT, { recursive: true });

const log = [];
const resultados = [];
const say = (m) => { console.log(m); log.push(m); };
const check = (nombre, ok, ev = '') => { resultados.push([nombre, ok]); say(`[${ok ? 'OK ' : 'FALLA'}] ${nombre}${ev ? `  ->  ${ev}` : ''}`); };

const VISTAS = ['panel', 'almacen', 'inventario', 'prestamos', 'historial', 'sistema'];
const ANCHOS = [
  { n: '1440', viewport: { width: 1440, height: 900 } },
  { n: '1024', viewport: { width: 1024, height: 768 } },
  { n: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

function vigilar(page, errores) {
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`consola: ${m.text()}`); });
  page.on('pageerror', (e) => errores.push(`página: ${e.message}`));
  page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`));
  });
}

async function esperarEscena(page, sel, ms = 15000) {
  try {
    await page.waitForFunction((s) => { const n = document.querySelector(s); return n && (n.classList.contains('is-live') || n.classList.contains('is-ready') || ['fallback', 'static'].includes(n.dataset.state)); }, sel, { timeout: ms });
  } catch { /* se informa abajo */ }
  return page.evaluate((s) => { const n = document.querySelector(s); return n ? { live: n.classList.contains('is-live') || n.classList.contains('is-ready'), state: n.dataset.state || (n.classList.contains('is-3d') ? '3d' : 'poster'), escena: n.escena || null } : null; }, sel);
}

(async () => {
  // La consola exige sesión: el recorrido entra como admin (usuarios de prueba en sql/08_usuarios.sh).
  const sesion = await (await fetch(`${BASE}/sesion`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre_usuario: 'admin', clave: 'Admin2026!' }) })).json();
  const conSesion = async (ctx) => { await ctx.addInitScript((v) => sessionStorage.setItem('equipa.usuario', v), JSON.stringify(sesion)); return ctx; };
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  say(`# Recorrido web · ${new Date().toISOString()} · ${BASE}`);

  // ---------------------------------------------------------------- capturas por ancho
  for (const a of ANCHOS) {
    const ctx = await conSesion(await browser.newContext({ viewport: a.viewport, isMobile: a.isMobile, hasTouch: a.hasTouch, deviceScaleFactor: a.deviceScaleFactor || 1, locale: 'es-CO', timezoneId: 'America/Bogota' }));
    const page = await ctx.newPage();
    const errores = [];
    vigilar(page, errores);
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('[data-welcome-video]').readyState >= 1);
    const video = await page.locator('[data-welcome-video]').evaluate((v) => ({ paused: v.paused, time: v.currentTime, controls: v.controls, duration: v.duration }));
    check(`${a.n}px · bienvenida: video con controles, sin reproducción automática`, video.paused && video.time === 0 && video.controls && video.duration > 0);
    check(`${a.n}px · bienvenida: continuación principal oculta antes del final`, !await page.locator('[data-welcome-enter]').isVisible());
    check(`${a.n}px · bienvenida: sin desplazamiento horizontal`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(OUT, `${a.n}-00-bienvenida.png`) });
    await page.click('[data-welcome-skip]');
    await page.waitForFunction(() => /\d/.test(document.querySelector('[data-live="disponibles"]').textContent));
    const esc = await esperarEscena(page, '#escenario');
    check(`${a.n}px · portada: escena 3D del campus`, esc && esc.live, JSON.stringify(esc && { live: esc.live, ms: esc.escena && esc.escena.msPorCuadro, llamadas: esc.escena && esc.escena.llamadas, fijado: esc.escena && esc.escena.pinned }));
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(OUT, `${a.n}-01-portada.png`) });
    const anchoDoc = await page.evaluate(() => document.documentElement.scrollWidth);
    check(`${a.n}px · sin desplazamiento horizontal en portada`, anchoDoc <= a.viewport.width, `${anchoDoc}px`);
    await page.evaluate(() => document.querySelectorAll('.reveal').forEach((n) => n.classList.add('is-in')));
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `${a.n}-02-portada-completa.png`), fullPage: true });
    await page.evaluate(() => document.querySelector('#recorrido').scrollIntoView({ behavior: 'instant' }));
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2.2));
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, `${a.n}-02b-recorrido.png`) });
    for (const sel of ['#consola', '#pruebalo']) {
      await page.evaluate((q) => document.querySelector(q).scrollIntoView({ behavior: 'instant' }), sel);
      if (sel === '#pruebalo') { await page.click('[data-lab-run]'); await page.waitForTimeout(1300); }
      else await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `${a.n}-02${sel === '#consola' ? 'c-consola' : 'd-laboratorio'}.png`) });
    }
    for (const [i, v] of VISTAS.entries()) {
      await page.goto(`${BASE}/#/${v}`);
      await page.waitForFunction(() => !document.querySelector('[data-zone="consola"]').hidden);
      await page.waitForTimeout(v === 'almacen' ? 0 : 900);
      if (v === 'almacen') { const w = await esperarEscena(page, '[data-wh]'); check(`${a.n}px · almacén 3D activo`, w && w.live, JSON.stringify(w && { live: w.live })); await page.waitForTimeout(1800); }
      await page.screenshot({ path: path.join(OUT, `${a.n}-${String(i + 3).padStart(2, '0')}-${v}.png`) });
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      if (ancho > a.viewport.width) check(`${a.n}px · ${v}: sin desplazamiento horizontal`, false, `${ancho}px`);
    }
    check(`${a.n}px · sin errores de consola, página ni CSP`, errores.length === 0, errores.slice(0, 4).join(' | '));
    await ctx.close();
  }

  // ---------------------------------------------------------------- movimiento reducido
  {
    const ctx = await conSesion(await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }));
    const page = await ctx.newPage();
    await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => { const n = document.querySelector('#escenario'); const e = n.escena; return { fijado: n.classList.contains('is-pinned'), cuadros: e ? e.cuadros : null, panelesVisibles: document.querySelectorAll('[data-flow]:not([hidden])').length }; });
    await page.waitForTimeout(1500);
    const st2 = await page.evaluate(() => { const e = document.querySelector('#escenario').escena; return e ? e.cuadros : null; });
    check('Movimiento reducido: maqueta quieta (sin bucle), recorrido sin fijar, contenido visible', !st.fijado && st.cuadros === st2 && st.panelesVisibles === 1, JSON.stringify({ ...st, cuadrosDespues: st2 }));
    await page.screenshot({ path: path.join(OUT, '1440-10-portada-movimiento-reducido.png') });
    await ctx.close();
  }

  // ---------------------------------------------------------------- flujo completo por la interfaz
  {
    const ctx = await conSesion(await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CO', timezoneId: 'America/Bogota' }));
    const page = await ctx.newPage();
    const errores = []; vigilar(page, errores);
    const codigo = `WEB-${RUN.slice(8)}`;
    await page.goto(`${BASE}/#/inventario`);
    await page.click('[data-nuevo]');
    await page.fill('#f-codigo', codigo); await page.fill('#f-marca', 'Lenovo'); await page.fill('#f-modelo', 'IdeaPad Web');
    await page.selectOption('#f-cat', { label: 'Portátil · 7 días' });
    await page.click('[data-guardar]');
    await page.waitForSelector('.toast >> text=Equipo registrado');
    check('UI · registrar equipo (POST /equipos)', true, codigo);
    await page.fill('[data-q]', codigo);
    await page.waitForSelector(`.equip >> text=${codigo}`);
    await page.click(`.equip >> text=${codigo}`);
    await page.waitForSelector('.drawer.is-open');
    await page.click('.drawer a:has-text("Prestar")');
    await page.waitForSelector('[data-estudiantes] .pick');
    await page.click('[data-estudiantes] .pick:not([disabled]) >> nth=0');
    const elegido = await page.getAttribute(`[data-eq][aria-checked="true"]`, 'data-eq');
    check('UI · el equipo llega preseleccionado desde su ficha', Boolean(elegido));
    await page.click('[data-prestar]');
    await page.waitForSelector('.toast >> text=Préstamo registrado');
    const idp = await page.textContent('.summary .callout b');
    check('UI · prestar (CALL sp_prestar_equipo)', /Préstamo #\d+/.test(idp), idp);
    // duplicado: la API debe rechazarlo aunque la interfaz ya no lo ofrezca
    const dup = await page.evaluate(async (id) => (await fetch('/prestamos', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JSON.parse(sessionStorage.getItem('equipa.usuario')).token}` }, body: JSON.stringify({ id_estudiante: 2, id_equipo: +id }) })).status, elegido);
    check('UI · préstamo duplicado del mismo equipo → 409', dup === 409, String(dup));
    await page.click(`tr:has-text("${codigo}") [data-devolver]`);
    await page.waitForSelector('.toast >> text=Devolución registrada');
    check('UI · devolver (CALL sp_devolver_equipo)', true);
    await page.goto(`${BASE}/#/historial?prestamo=${idp.match(/\d+/)[0]}`);
    await page.waitForSelector('.corte-res .timeline li >> nth=1');
    const tipos = await page.$$eval('.corte-res .timeline b', (n) => n.map((x) => x.textContent.split(' ')[0]));
    check('UI · historial muestra Préstamo y Devolución (triggers)', tipos.join(',') === 'Préstamo,Devolución', tipos.join(','));
    await page.screenshot({ path: path.join(OUT, '1440-11-historial-flujo.png') });
    await page.goto(`${BASE}/#/inventario`);
    await page.fill('[data-q]', codigo);
    await page.click(`.equip >> text=${codigo}`);
    await page.click('.drawer [data-borrar]');
    await page.click('.modal [data-si]');
    await page.waitForSelector('.toast.err');
    check('UI · eliminar un equipo con historial → la FK lo protege', true);
    // prueba de concurrencia en vivo
    await page.goto(`${BASE}/#/sistema`);
    await page.selectOption('[data-c-n]', '5');
    await page.click('[data-c-run]'); await page.click('.modal [data-si]');
    await page.waitForSelector('.race-sum');
    const ok = await page.$$eval('.lane.is-ok', (n) => n.length); const no = await page.$$eval('.lane.is-no', (n) => n.length);
    check('UI · concurrencia en vivo: 1 aceptada y 4 rechazadas', ok === 1 && no === 4, `${ok}/${no}`);
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, '1440-12-concurrencia.png') });
    check('UI · flujo sin errores de consola ni CSP', errores.filter((e) => !/409|422|Failed to load resource/.test(e)).length === 0, errores.slice(0, 3).join(' | '));
    await ctx.close();
  }

  await browser.close();
  const okN = resultados.filter((r) => r[1]).length;
  say(`\n## Resumen: ${okN}/${resultados.length} comprobaciones OK`);
  const res = path.join(ROOT, 'tests', 'resultados', `web_${RUN}.md`);
  fs.writeFileSync(res, log.join('\n') + '\n', 'utf8');
  console.log(`Informe: ${res}`);
  process.exit(okN === resultados.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
