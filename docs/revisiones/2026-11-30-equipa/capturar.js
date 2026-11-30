// Capturas del crítico visual (solo lectura de la web; no crea ni modifica datos).
// Uso: NODE_PATH="D:/Mateo/YOUR iDEa/node_modules" node capturar.js
const { chromium } = require('playwright');
const path = require('path');
const OUT = __dirname;
const URL = 'http://localhost:8098/';
const exe = process.env.LOCALAPPDATA + '/ms-playwright/chromium-1254/chrome-win64/chrome.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function revealAll(page) {
  // Recorre la página para disparar las entradas por scroll y vuelve arriba.
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y < h; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); }
    window.scrollTo(0, 0);
  });
  await wait(900);
}

(async () => {
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--enable-gpu'] });
  const logs = [];
  const shot = async (page, name, opts = {}) => page.screenshot({ path: path.join(OUT, name), ...opts });

  for (const vp of [{ w: 1440, h: 1000 }, { w: 390, h: 844 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${vp.w}] ${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[${vp.w}] pageerror: ${e.message}`));
    await page.goto(URL, { waitUntil: 'networkidle' });
    await wait(2500);
    await shot(page, `${vp.w}-a-portada-primer-pantallazo.png`);
    await revealAll(page);
    await shot(page, `${vp.w}-b-portada-completa.png`, { fullPage: true });
    // pie
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await wait(700);
    await shot(page, `${vp.w}-c-portada-pie.png`);

    for (const v of ['panel', 'almacen', 'inventario', 'prestamos', 'historial', 'sistema']) {
      await page.goto(URL + '#/' + v, { waitUntil: 'networkidle' });
      await wait(v === 'almacen' ? 3500 : 1400);
      await shot(page, `${vp.w}-v-${v}.png`);
    }
    // Panel completo para ver la tabla de préstamos activos
    await page.goto(URL + '#/panel', { waitUntil: 'networkidle' });
    await wait(1400);
    await shot(page, `${vp.w}-v-panel-completo.png`, { fullPage: true });
    await ctx.close();
  }

  // Movimiento reducido, escritorio
  const ctxR = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const pr = await ctxR.newPage();
  await pr.goto(URL, { waitUntil: 'networkidle' });
  await wait(1500);
  await shot(pr, '1440-r-portada-movimiento-reducido.png');
  await pr.goto(URL + '#/almacen', { waitUntil: 'networkidle' });
  await wait(2500);
  await shot(pr, '1440-r-almacen-movimiento-reducido.png');
  await ctxR.close();

  // Recorrido con teclado desde la portada: primeras 8 paradas de Tab
  const ctxK = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const pk = await ctxK.newPage();
  await pk.goto(URL, { waitUntil: 'networkidle' });
  await wait(1500);
  const paradas = [];
  for (let i = 1; i <= 9; i++) {
    await pk.keyboard.press('Tab');
    await wait(250);
    paradas.push(await pk.evaluate(() => { const a = document.activeElement; return `${a.tagName.toLowerCase()} «${(a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 40)}»`; }));
    if (i === 2 || i === 7) await shot(pk, `1440-k-tab-${i}.png`);
  }
  logs.push('Tab: ' + paradas.join(' -> '));
  await ctxK.close();

  await browser.close();
  require('fs').writeFileSync(path.join(OUT, 'consola-y-teclado.txt'), logs.join('\n') + '\n');
  console.log(logs.join('\n'));
})();
