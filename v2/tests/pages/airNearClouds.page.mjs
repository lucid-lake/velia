// The near cloud march on the real page (air mode, desktop tier): off for Sail, on for the glider with its grid under the pixel cap; the
// seam: one cumulus 4.3 km off, straddling the hand-over, draws the same whether the hand-over sits at 4,000 m or 2,200 m (two loads,
// the same pose: the whole sky's mean difference stays under a few levels, and the cloud is there); the near march's own cloud draws
// over the sky (the frame differs from the same pose with the march off).
// Run by `npm run test:pages:v2 -- airNearClouds` (LAKESHORE_BASE set), or node v2/tests/pages/airNearClouds.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '', glider: 'hang' })); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } };
const Q = 'seed=1&wind=2&attract=0&fv=1&once=0&chatter=0&hour=13&mute=1&stage=off&cinema=0&birth=fannette';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required'] });
const frames = (page, n) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r)); }, n);
const near = (page) => page.evaluate(() => window.__velia._stats().cloudsNear);

// the page flying the glider, held 4.3 km short of the strongest full cloud at 1,300 m (inside the slab's height), looking at it; returns the page
async function flyAt(ctx, extra) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log(`pageerror ${e}`); fails++; });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}&weather=fair${extra}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(800);
  return page;
}
async function enter(page) {
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(300);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); if (g?.state === 'stand') window.__velia.played.get('glider').runNow(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 90000, polling: 16 });
  await page.waitForFunction(() => window.__velia._stats().clouds.air?.weight === 1, null, { timeout: 60000, polling: 200 });
}
// hold the craft 4.3 km south of the strongest full cloud, heading north at 1,300 m, every frame
const hold = (page) => page.evaluate(() => {
  const g = window.__velia.played.get('glider'), s = g.sky();
  const c = s.clouds.slice(0, s.n).filter((o) => o.w > 0.9).sort((a, b) => b.rM - a.rM)[0];
  const pose = { x: c.x, y: 1300, z: c.z + 4300, heading: 0 };
  const tick = () => { g.place(pose); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return { cloud: [c.x, c.z, c.rM] };
});
// the sky's pixels (the top 55 % of the frame, the HUD's bar and dials masked) as a grey array
const shot = async (page) => {
  const png = await page.screenshot({ type: 'png', clip: { x: 200, y: 70, width: 880, height: 330 } });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, g = new Float32Array(d.length / 4);
    for (let i = 0; i < g.length; i++) g[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    return Array.from(g);
  }, png.toString('base64'));
};
const meanDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const bright = (a) => a.filter((v) => v > 190).length / a.length;

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // Sail: no near march
  let page = await flyAt(ctx, '');
  const sail = await near(page);
  check(sail && sail.on === false && sail.frames === 0, `Sail draws no near march (${JSON.stringify(sail)})`);
  // the glider: the march on, its grid under the cap, a quarter of it drawn a frame
  await enter(page);
  const held = await hold(page);
  await frames(page, 120);
  const air = await near(page);
  check(air.on === true && air.frames > 60, `aloft: the near march runs (${JSON.stringify(air)})`);
  check(air.grid[0] * air.grid[1] <= 5e5 && air.scale >= 2, `its grid ${air.grid} stays under 0.5 Mpx`);
  check(air.rays === Math.ceil(air.grid[0] / 2) * Math.ceil(air.grid[1] / 2) && air.rays <= 0.26e6, `one texel in four a frame: ${air.rays} rays`);
  const A = await shot(page);
  check(bright(A) > 0.01, `a cloud stands in the sky at ${held.cloud} (${(bright(A) * 100).toFixed(1)} % bright pixels)`);
  // the march's own cloud: the same pose with it off differs
  await page.evaluate(() => window.__velia.setLayers('terrain,rocks,forest,boat,kayaks,birds,water,sky,night,storm,fireworks,cockpit,towns,glider,smoke,canopymap,airfloor,airdensity'));
  await frames(page, 150);
  const off = await near(page);
  check(off.on === false, 'the layer switch drops the march');
  const B = await shot(page);
  await page.close();
  // the seam: the same pose with the hand-over at 2,200 m: the cloud (3.7 to 4.9 km off) now belongs to the key alone
  page = await flyAt(ctx, '&nearhand=2200');
  await enter(page); await hold(page); await frames(page, 180);
  const C = await shot(page);
  await page.close();
  // the control: the same pose and hand-over loaded again (the run-to-run difference of the page itself)
  page = await flyAt(ctx, '');
  await enter(page); await hold(page); await frames(page, 180);
  const A2 = await shot(page);
  const seam = meanDiff(A, C), far = meanDiff(A, B), floor = meanDiff(A, A2);
  check(seam < floor + 1.5, `the seam: a cloud at the hand-over reads the same at 4,000 m and 2,200 m (mean grey difference ${seam.toFixed(2)} of 255; the page against itself ${floor.toFixed(2)})`);
  check(Math.abs(bright(A) - bright(C)) < 0.02, `and holds as much cloud (${(bright(A) * 100).toFixed(1)} % against ${(bright(C) * 100).toFixed(1)} %)`);
  check(far > 1, `the march draws: the same page's frame differs from the same pose with it off (mean grey difference ${far.toFixed(2)})`);
  await page.close();
  await ctx.close();
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `airNearClouds: ${fails} failed` : 'airNearClouds: all passed');
process.exit(fails ? 1 : 0);
