// A GPU lost during the load (the field's Intel iGPUs on WebGL2: the context lost in the sky's precompute, then a timeout):
// classic/src/core/gpu.js marks the device (classic/src/ui/gpuRecover.js markBootLoss), the tab's recovery reloads it, and
// that load skips the sky's precompute (src/core/features.js plainSky) and reaches play on the plain sky, the helm lit;
// ?sky=full then builds it again and clears the mark.
// Real Chrome, the WebGL2 backend (?backend=gl); the loss is WEBGL_lose_context on the page's context at the probe step.
// Needs the private Vite (bare imports): npm run test:pages -- bootLoss, or
//   LAKESHORE_BASE=http://127.0.0.1:<port> node tests/pages/bootLoss.page.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.env.LAKESHORE_BASE;
const skip = (!BASE && 'no LAKESHORE_BASE (run through npm run test:pages)') || (!existsSync(CHROME) && 'no Chrome');

// before any page script, on the first load of the tab only: keep the page's WebGL2 context and lose it once the boot
// reaches the probe step
const LOSE_AT_PROBE = () => {
  if (sessionStorage.getItem('test.lost')) return;
  const real = HTMLCanvasElement.prototype.getContext;
  let gl = null;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const c = real.call(this, kind, ...rest);
    if (kind === 'webgl2' && this.isConnected && c) gl = c;
    return c;
  };
  const poll = setInterval(() => {
    if (!gl || window.__lakeshore?.diag?.bootStep !== 'probe') return;
    clearInterval(poll); sessionStorage.setItem('test.lost', '1');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }, 20);
};

test('a GPU lost during the load: the device is marked, the reload skips the sky precompute and reaches play; ?sky=full undoes it', { skip, timeout: 300000 }, async () => {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.addInitScript(LOSE_AT_PROBE);
    await page.goto(`${BASE}/?mode=sail&hour=12&backend=gl&gate=0&attract=0&welcome=0&first=0&metrics=0`, { waitUntil: 'load' });
    // the recovery's reload: the second document of the tab reaches play
    await page.waitForFunction(() => sessionStorage.getItem('test.lost') && window.__lakeshore?.diag?.bootStep === 'live', null, { timeout: 240000, polling: 250 });
    const r = await page.evaluate(() => ({
      mark: JSON.parse(localStorage.getItem('lakeshore.bootloss.v1') ?? 'null'),
      quirks: document.documentElement.dataset.quirks ?? '',
      sky: window.__lakeshore.diag.skyFallback ?? null,
      lost: window.__lakeshore.diag.gpuState,
      helmLit: !!window.__lakeshore.core?.hud?.scene?.getObjectByName('sky-fallback-sun'),
      lutBuilds: window.__lakeshore.core?.atmosphere?.lutNode?.builds ?? null,
    }));
    assert.ok(r.mark?.step && r.mark.step !== 'live', `the device marked with the boot step it died in (${JSON.stringify(r.mark)})`);
    assert.ok(r.quirks.split(' ').includes('boot-gpu-loss'), `the profile's quirk (${r.quirks})`);
    assert.equal(r.sky, 'a GPU loss in a recent load', 'the plain sky, by the policy');
    assert.equal(r.lutBuilds, 0, 'the reloaded page never starts the LUT build (classic/src/core/skyGuard.js counts them)');
    assert.equal(r.helmLit, true, 'the helm\'s objects get the plain light too (the empty LUTs drew them black)');
    assert.equal(r.lost, 'ok', 'the reloaded page has a live GPU');
    // ?sky=full: the full sky on the marked device, and the mark cleared
    await page.goto(`${BASE}/?mode=sail&hour=12&backend=gl&gate=0&attract=0&welcome=0&first=0&metrics=0&sky=full`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__lakeshore?.diag?.bootStep === 'live', null, { timeout: 240000, polling: 250 });
    const f = await page.evaluate(() => ({
      mark: localStorage.getItem('lakeshore.bootloss.v1'),
      sky: window.__lakeshore.diag.skyFallback ?? null,
      lutBuilds: window.__lakeshore.core?.atmosphere?.lutNode?.builds ?? null,
    }));
    assert.deepEqual(f, { mark: null, sky: null, lutBuilds: f.lutBuilds }, '?sky=full: no mark, no plain sky');
    assert.ok(f.lutBuilds >= 1, `?sky=full builds the LUTs (${f.lutBuilds})`);
  } finally { await browser.close(); }
});
