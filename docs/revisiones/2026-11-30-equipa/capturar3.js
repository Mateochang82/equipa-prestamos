// Tercera pasada: recortes a 390 px (pie del hero y enlaces de arquitectura).
const { chromium } = require('playwright');
const path = require('path');
const OUT = __dirname;
const exe = process.env.LOCALAPPDATA + '/ms-playwright/chromium-1254/chrome-win64/chrome.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8098/', { waitUntil: 'networkidle' });
  await wait(2500);
  await page.evaluate(() => window.scrollTo(0, 820));
  await wait(800);
  await page.screenshot({ path: path.join(OUT, '390-z-hero-final.png') });
  await page.evaluate(() => document.getElementById('arquitectura').scrollIntoView());
  await wait(400);
  await page.evaluate(() => window.scrollBy(0, 300));
  await wait(1200);
  await page.screenshot({ path: path.join(OUT, '390-z-arquitectura.png') });
  await browser.close();
})();
