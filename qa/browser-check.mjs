import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin = process.env.GUIDE_URL || 'http://127.0.0.1:5173';
const folder = process.env.QA_OUTPUT || 'artifacts/browser-local';
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const report = { origin, checkedAt: new Date().toISOString(), checks: [], skipped: 0 };
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('pageerror', e => consoleErrors.push(e.message));
  await page.goto(origin, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForFunction(() => window.__guide?.mapState === '3d', { timeout: 120000 });
  const real3d = await page.evaluate(() => {
    const g = window.__guide;
    return { terrain: g.map.getTerrain(), samples: g.terrainSamples, routes: g.data.routes.length, coords: g.data.routes.map(r => r.geometry.coordinates.length) };
  });
  assert.ok(real3d.terrain?.source && real3d.samples.some(s => Number.isFinite(s.elevation) && s.elevation > 30), 'real DEM must return nonzero terrain');
  assert.equal(real3d.routes, 2); assert.ok(real3d.coords.every(n => n >= 100));
  report.checks.push({ name: 'real-terrain-and-tracks', ...real3d });
  for (const width of [360, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    await page.waitForTimeout(500);
    const metrics = await page.evaluate(() => ({
      width: innerWidth, scroll: document.documentElement.scrollWidth,
      bodyFont: parseFloat(getComputedStyle(document.body).fontSize),
      badButtons: [...document.querySelectorAll('button:not([hidden])')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('.maplibregl-control-container') && (r.width < 43 || r.height < 43); }).map(el => el.textContent.trim())
    }));
    assert.ok(metrics.scroll <= width + 1, `horizontal overflow at ${width}: ${metrics.scroll}`);
    assert.ok(metrics.bodyFont >= 16); assert.deepEqual(metrics.badButtons, [], 'touch targets too small');
    await page.screenshot({ path: `${folder}/${width}-page.png`, fullPage: true });
    report.checks.push({ name: 'responsive', ...metrics });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#route-select').selectOption('mc_2');
  assert.equal(await page.evaluate(() => window.__guide.selectedRoute), 'mc_2');
  await page.locator('#route-select').selectOption('all');
  await page.locator('[data-category="camp"]').click();
  assert.equal(await page.locator('[data-category="camp"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-locate]').first().click();
  await page.waitForTimeout(900);
  assert.ok(await page.evaluate(() => !!window.__guide.lastLocated), 'route-book map link failed');
  await page.locator('#map-fullscreen').click();
  assert.ok(await page.evaluate(() => !!document.fullscreenElement || document.querySelector('#map-shell').classList.contains('is-expanded')));
  await page.keyboard.press('Escape');
  report.checks.push({ name: 'route-filter-category-locate-fullscreen', passed: true });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'text scaling causes overflow');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  assert.deepEqual(consoleErrors, [], 'uncaught browser errors');
  await context.close();
  const negative = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await negative.route('**/terrain/**', route => route.abort('failed'));
  const failedPage = await negative.newPage();
  await failedPage.goto(origin, { waitUntil: 'networkidle', timeout: 90000 });
  await failedPage.waitForFunction(() => window.__guide?.mapState === 'degraded', { timeout: 30000 });
  assert.ok((await failedPage.locator('#map-status').innerText()).match(/二维|地形|加载/));
  assert.ok(await failedPage.locator('#itinerary').isVisible());
  await failedPage.screenshot({ path: `${folder}/negative-dem-fallback.png`, fullPage: true });
  report.checks.push({ name: 'negative-dem-failure-visible-and-guide-readable', passed: true });
  await negative.close();
  console.log('BROWSER PASS', JSON.stringify(report));
} finally {
  await writeFile(`${folder}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
