// The glider's clouds on the real page (live, not a capture): the page opens Clear; the glider picked and flying, the sky goes Fair
// (the glider sky) and the key turns to air mode, its slab on the thermals' ceiling, a cumulus over the strong thermals round the
// craft; from 2,000 m a cloud below the horizon is drawn (white, not the land under it: the key holds the full sphere); back on the
// boat the sky is Clear again and the key is Sail's.
// Run by `npm run test:pages:v2 -- gliderClouds` (LAKESHORE_BASE set), or node v2/tests/pages/gliderClouds.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, glider: 'hang' })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const Q = 'seed=1&wind=2&attract=0&fv=1&once=0&chatter=0&hour=13&mute=1&stage=off&cinema=0&birth=fannette';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const frames = (page, n) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r)); }, n);
const cloudStats = (page) => page.evaluate(() => { const c = window.__velia._stats().clouds; return { air: c.air, full: c.full, sky: window.__velia.weatherMenu.current() }; });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  const sail = await cloudStats(page);
  check(sail.sky === 'clear' && sail.air === null, `the page opens Clear, the key Sail's (${JSON.stringify(sail)})`);
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(300);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); if (g?.state === 'stand') window.__velia.played.get('glider').runNow(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 90000, polling: 16 });
  // the deck eases from Clear to Fair (about 10 s on the scene clock): the thermal clouds grow with it
  await page.waitForFunction(() => window.__velia._stats().clouds.air?.weight === 1, null, { timeout: 60000, polling: 200 });
  const air = await cloudStats(page);
  check(air.sky === 'fair' && air.air.base === 1100 && air.air.clouds > 5, `aloft: the glider sky (Fair), the slab on the 1,100 m ceiling, clouds over the thermals (${JSON.stringify(air)})`);
  // from 2,000 m toward the strongest cloud 3 to 5 km off: its body under the horizon is drawn
  const aim = await page.evaluate(() => {
    const g = window.__velia.played.get('glider'), s = g.sky(), p = g.stats().craft?.p ?? g.pose();
    const x0 = p.x, z0 = p.z;
    const c = s.clouds.slice(0, s.n).filter((o) => o.w > 0.9 && Math.hypot(o.x - x0, o.z - z0) > 1500 && Math.hypot(o.x - x0, o.z - z0) < 6000).sort((a, b) => b.rM - a.rM)[0];
    if (!c) return null;
    const d = Math.hypot(c.x - x0, c.z - z0), ux = (c.x - x0) / d, uz = (c.z - z0) / d, back = 3500;
    g.place({ x: c.x - ux * back, y: 2000, z: c.z - uz * back, heading: Math.atan2(ux, -uz) });
    return { x: c.x, z: c.z, rM: c.rM, topM: c.topM };
  });
  check(!!aim, `a full cloud within reach to look down on (${JSON.stringify(aim)})`);
  if (aim) {
    await frames(page, 150);   // a full key cycle and more from the new place
    const px = await page.evaluate((c) => {
      const V = window.__velia, s = V._stats(), e = s.eye, l = s.look, cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const f = [l[0] - e[0], l[1] - e[1], l[2] - e[2]], fl = Math.hypot(...f); f.forEach((v, i) => { f[i] = v / fl; });
      const r = [-f[2], 0, f[0]], rl = Math.hypot(...r); r.forEach((v, i) => { r[i] = v / rl; });
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      const q = [c.x - e[0], 1100 + 0.3 * c.topM - e[1], c.z - e[2]], zc = q[0] * f[0] + q[1] * f[1] + q[2] * f[2];
      const t = Math.tan((s.fovDeg * Math.PI) / 360), asp = cv.width / cv.height;
      const sx = (q[0] * r[0] + q[1] * r[1] + q[2] * r[2]) / (zc * t * asp), sy = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / (zc * t);
      return { x: (sx * 0.5 + 0.5) * cv.width, y: (0.5 - sy * 0.5) * cv.height, w: cv.width, h: cv.height, below: q[1] < 0, elevDeg: +(Math.atan2(q[1], Math.hypot(q[0], q[2])) * 180 / Math.PI).toFixed(1) };
    }, aim);
    const shot = await page.screenshot({ type: 'png', clip: { x: Math.round(px.x * 1280 / px.w) - 3, y: Math.round(px.y * 720 / px.h) - 3, width: 7, height: 7 } });
    const lum = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let L = 0, S = 0;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); L += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; S += mx ? (mx - mn) / mx : 0; }
      const n = d.length / 4; return { luma: +(L / n).toFixed(3), sat: +(S / n).toFixed(3) };
    }, shot.toString('base64'));
    check(px.below && px.x > 0 && px.x < px.w && px.y > 0 && px.y < px.h, `the cloud's body sits under the horizon, in the frame (${JSON.stringify(px)})`);
    check(lum.luma > 0.6 && lum.sat < 0.25, `it is drawn: white cloud, not the land under it (${JSON.stringify(lum)})`);
  }
  await page.keyboard.press('KeyT');
  await page.waitForFunction(() => window.__velia.played.as === 'boat', null, { timeout: 30000, polling: 100 });
  await frames(page, 5);
  const back = await cloudStats(page);
  check(back.sky === 'clear' && back.air === null, `back on the boat: Clear again, the key Sail's (${JSON.stringify(back)})`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
  await ctx.close();
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderClouds: ${fails} failed` : 'gliderClouds: all passed');
process.exit(fails ? 1 : 0);
