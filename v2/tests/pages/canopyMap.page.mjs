// Air mode's canopy map (render/canopyMap.js): the shadow falls where the sun says. A lone pine (30 m, crown radius 4 m) is drawn
// alone by the map's own pipeline (__velia.forest.canopyMap.probe) at three sun heights; the tip of its shadow (where the cover
// along the sun's line through the stem falls through half of its own darkness short of it) lands within 1 m of the point the sun
// gives (the foot plus the height over the sun's tangent, away from the sun), and the crown's shade sits round the foot.
// Run by `npm run test:pages:v2 -- canopyMap` (LAKESHORE_BASE set), or node v2/tests/pages/canopyMap.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const DEG = Math.PI / 180;
const TREE = { x: 1000.4, z: -500.3, h: 30, r: 3, layer: 0 };
const SUNS = [[65, 200], [35, 250], [12, 290]];   // elevation, azimuth (deg, from north toward east)
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?hour=13&seed=1&headless=1&birth=fannette`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  check(await page.evaluate(() => !!window.__velia.forest?.canopyMap), 'the forest has a canopy map (a desktop capture)');
  for (const [el, az] of SUNS) {
    // toward the sun: x east, z south (the world's frame: north is −z)
    const s = [Math.cos(el * DEG) * Math.sin(az * DEG), Math.sin(el * DEG), -Math.cos(el * DEG) * Math.cos(az * DEG)];
    const m = await page.evaluate(([t, s]) => window.__velia.forest.canopyMap.probe(t, s, { size: 384 }), [TREE, s]);
    const want = [TREE.x - s[0] / s[1] * TREE.h, TREE.z - s[2] / s[1] * TREE.h];
    // the shadow's cover along the line from the foot away from the sun, 0.1 m steps, bilinear in the map
    const at = (x, z) => {
      const fx = (x - m.x0) / m.texel - 0.5, fz = (z - m.z0) / m.texel - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const g = (a, b) => m.shadow[Math.min(m.n - 1, Math.max(0, b)) * m.n + Math.min(m.n - 1, Math.max(0, a))];
      return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
    };
    const dir = [want[0] - TREE.x, want[1] - TREE.z], L = Math.hypot(...dir), ux = dir[0] / L, uz = dir[1] / L;
    let peak = 0; for (let d = 0; d < L; d += 0.5) peak = Math.max(peak, at(TREE.x + ux * d, TREE.z + uz * d));
    // the tip against the shadow's own darkness near it (the far shadow is softer and thinner: the sun's disc, the needles' light)
    let near = 0; for (let d = 0.6 * L; d < 0.85 * L; d += 0.25) near = Math.max(near, at(TREE.x + ux * d, TREE.z + uz * d));
    let tip = 0; for (let d = 0; d < L + 20; d += 0.1) if (at(TREE.x + ux * d, TREE.z + uz * d) >= 0.5 * near) tip = d;
    const got = [TREE.x + ux * tip, TREE.z + uz * tip], off = Math.hypot(got[0] - want[0], got[1] - want[1]);
    check(peak > 0.3 && off <= 1, `sun ${el} deg up: the shadow's tip ${off.toFixed(2)} m from the sun's point (${L.toFixed(1)} m from the foot; cover ${peak.toFixed(2)})`);
    const fi = Math.floor((TREE.x - m.x0) / m.texel), fj = Math.floor((TREE.z - m.z0) / m.texel);
    check(m.shade[fj * m.n + fi] > 0.5, `sun ${el} deg up: the crown's shade at its foot (${m.shade[fj * m.n + fi].toFixed(2)})`);
  }
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
