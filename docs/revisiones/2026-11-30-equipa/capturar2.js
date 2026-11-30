// Segunda pasada: portada revelada con scroll lento, recortes ampliados y medidas del DOM.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = __dirname;
const URL = 'http://localhost:8098/';
const exe = process.env.LOCALAPPDATA + '/ms-playwright/chromium-1254/chrome-win64/chrome.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];

async function slowReveal(page) {
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y < h; y += 250) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 260)); }
  });
  await wait(1200);
}

(async () => {
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--enable-gpu'] });

  // 1440: secciones de la portada una a una, ya reveladas
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(URL, { waitUntil: 'networkidle' });
    await wait(2500);
    await page.screenshot({ path: path.join(OUT, '1440-z-hero-derecha-x2.png'), clip: { x: 720, y: 180, width: 720, height: 560 } });
    await slowReveal(page);
    for (const id of ['como', 'reglas', 'arquitectura', 'quien']) {
      const ok = await page.evaluate((id) => { const el = document.getElementById(id) || document.querySelector(`[id*="${id}"]`); if (!el) return false; el.scrollIntoView(); return el.id; }, id);
      out.push(`sección ${id}: ${ok}`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(600);
    await page.screenshot({ path: path.join(OUT, '1440-b2-portada-completa-revelada.png'), fullPage: true });
    // Números de fondo de las tarjetas «Para quién»
    out.push('Números ::before en .audience .step: ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.audience .step')].map((n) => getComputedStyle(n, '::before').content))));
    out.push('Números ::before en .steps .step: ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.steps .step')].map((n) => getComputedStyle(n, '::before').content))));
    // Escenario del portátil: tamaño del canvas frente a su contenedor
    out.push('Stage 1440: ' + JSON.stringify(await page.evaluate(() => { const s = document.querySelector('.stage'); const r = s.getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height, overflow: getComputedStyle(s).overflow }; })));

    // Panel: tabla de préstamos activos
    await page.goto(URL + '#/panel', { waitUntil: 'networkidle' });
    await wait(1500);
    out.push('Tabla panel 1440: ' + JSON.stringify(await page.evaluate(() => { const w = document.querySelector('.table-wrap'); const t = w && w.querySelector('table'); return w ? { wrapClient: w.clientWidth, tableScroll: t.scrollWidth, overflowX: getComputedStyle(w).overflowX } : null; })));
    const tw = await page.$('.table-wrap');
    if (tw) await tw.screenshot({ path: path.join(OUT, '1440-z-panel-tabla.png') });

    // Historial: selector de préstamo y fecha
    await page.goto(URL + '#/historial', { waitUntil: 'networkidle' });
    await wait(1500);
    out.push('Historial select/fecha 1440: ' + JSON.stringify(await page.evaluate(() => { const s = document.querySelector('[data-c-id]').getBoundingClientRect(); const f = document.querySelector('[data-c-fecha]').getBoundingClientRect(); const col = document.querySelector('[data-c-id]').parentElement.getBoundingClientRect(); return { selectX: [s.left, s.right], fechaX: [f.left, f.right], columna: [col.left, col.right] }; })));
    const fr = await page.$('.form-row');
    if (fr) await fr.screenshot({ path: path.join(OUT, '1440-z-historial-form.png') });

    // Almacén: medida de cuánto ocupa la escena
    await ctx.close();
  }

  // 390: portada revelada y almacén ampliado
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(URL, { waitUntil: 'networkidle' });
    await wait(2500);
    await slowReveal(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(600);
    await page.screenshot({ path: path.join(OUT, '390-b2-portada-completa-revelada.png'), fullPage: true });
    out.push('Desborde horizontal 390 portada: ' + await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
    await page.goto(URL + '#/almacen', { waitUntil: 'networkidle' });
    await wait(4000);
    const wh = await page.$('.warehouse');
    if (wh) await wh.screenshot({ path: path.join(OUT, '390-z-almacen-escena.png') });
    for (const v of ['panel', 'inventario', 'historial', 'sistema']) {
      await page.goto(URL + '#/' + v, { waitUntil: 'networkidle' });
      await wait(1200);
      out.push(`Desborde horizontal 390 ${v}: ` + await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
    }
    await page.goto(URL + '#/panel', { waitUntil: 'networkidle' });
    await wait(1200);
    await page.screenshot({ path: path.join(OUT, '390-b2-panel-completo.png'), fullPage: true });
    await ctx.close();
  }

  // 1024: panel (tabla) para ver el punto de quiebre intermedio
  {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await ctx.newPage();
    await page.goto(URL + '#/panel', { waitUntil: 'networkidle' });
    await wait(1500);
    out.push('Tabla panel 1024: ' + JSON.stringify(await page.evaluate(() => { const w = document.querySelector('.table-wrap'); const t = w && w.querySelector('table'); return w ? { wrapClient: w.clientWidth, tableScroll: t.scrollWidth } : null; })));
    await ctx.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'medidas.txt'), out.join('\n') + '\n');
  console.log(out.join('\n'));
})();
