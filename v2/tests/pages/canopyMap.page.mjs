// Air mode's canopy map (render/canopyMap.js): the shadow falls where the sun says. A lone pine (30 m, crown radius 4 m) is drawn
// alone by the map's own pipeline (__velia.forest.canopyMap.probe) at three sun heights; the tip of its shadow (where the cover
// along the sun's line through the stem falls through half of its own darkness short of it) lands within 1 m of the point the sun
// gives (the foot plus the height over the sun's tangent, away from the sun), and the crown's shade sits round the foot. Under a
// sun lower than the map's cap (16 deg) the shadow stops growing: its tip lands within 1 m of the capped reach. Two trees whose
// shadows overlap build up darker shade there than either alone (the map adds, it does not keep the darker).
// Run by `npm run test:pages:v2 -- canopyMap` (LAKESHORE_BASE set), or node v2/tests/pages/canopyMap.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const DEG = Math.PI / 180;
const TREE = { x: 1000.4, z: -500.3, h: 30, r: 3, layer: 0 };
const SUNS = [[65, 200], [35, 250], [18, 290], [8, 290]];   // elevation, azimuth (deg, from north toward east); 8: under the cap
const K_MAX = 3.5;   // render/canopyMap.js CANOPY_MAP.kMax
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
    const kx = -s[0] / s[1], kz = -s[2] / s[1], kl = Math.hypot(kx, kz), cap = kl > K_MAX ? K_MAX / kl : 1;
    const want = [TREE.x + kx * cap * TREE.h, TREE.z + kz * cap * TREE.h];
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
    check(peak > 0.3 && off <= 1, `sun ${el} deg up${cap < 1 ? ' (capped)' : ''}: the shadow's tip ${off.toFixed(2)} m from the sun's point (${L.toFixed(1)} m from the foot; cover ${peak.toFixed(2)})`);
    const fi = Math.floor((TREE.x - m.x0) / m.texel), fj = Math.floor((TREE.z - m.z0) / m.texel);
    check(m.shade[fj * m.n + fi] > 0.5, `sun ${el} deg up: the crown's shade at its foot (${m.shade[fj * m.n + fi].toFixed(2)})`);
  }
  {
    // two pines, the second 8 m down the first's shadow: where the two shadows lie on each other the map is darker than either alone
    const el = 30, az = 250, s = [Math.cos(el * DEG) * Math.sin(az * DEG), Math.sin(el * DEG), -Math.cos(el * DEG) * Math.cos(az * DEG)];
    const L = Math.hypot(s[0], s[2]), ux = -s[0] / L, uz = -s[2] / L;
    const B = { ...TREE, x: TREE.x + ux * 8, z: TREE.z + uz * 8 };
    const probe = (t) => page.evaluate(([t, s]) => window.__velia.forest.canopyMap.probe(t, s, { size: 384 }), [t, s]);
    const [mA, mB, mAB] = [await probe([TREE]), await probe([B]), await probe([TREE, B])];
    // every map is centred on its first tree's foot: read each at world points
    const read = (m, x, z) => m.shadow[Math.floor((z - m.z0) / m.texel) * m.n + Math.floor((x - m.x0) / m.texel)];
    let worst = Infinity, gain = 0;
    for (let d = 30; d <= 44; d += 2) {
      const x = TREE.x + ux * d, z = TREE.z + uz * d, a = read(mA, x, z), b = read(mB, x, z), ab = read(mAB, x, z);
      if (a > 0.15 && b > 0.15) { worst = Math.min(worst, ab - Math.min(1, a + b)); gain = Math.max(gain, ab - Math.max(a, b)); }
    }
    check(worst > -0.05 && gain > 0.15, `two overlapping shadows add: at most ${(-worst).toFixed(2)} under the sum, up to ${gain.toFixed(2)} over the darker one`);
  }
  {
    // a shrub's record is not in the map (air mode draws no shrubs: its shade would be a dark disc on the open ground); the same
    // record as a tree is
    const s = [0.3, 0.8, 0.5], sum = (m) => m.shade.reduce((a, b) => a + b, 0) + m.shadow.reduce((a, b) => a + b, 0);
    const probe = (t) => page.evaluate(([t, s]) => window.__velia.forest.canopyMap.probe(t, s, { size: 128 }), [t, s]);
    const bush = { ...TREE, h: 1.8, r: 2.2, layer: 6 }, mTree = await probe({ ...bush, layer: 0 }), mBush = await probe({ ...bush, shrub: true });
    check(sum(mTree) > 1 && sum(mBush) === 0, `a shrub casts no shade and no shadow into the map (${sum(mBush).toFixed(2)}; the same record as a tree ${sum(mTree).toFixed(1)})`);
  }
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
