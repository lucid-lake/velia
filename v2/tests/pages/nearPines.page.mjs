// Daylight over Zephyr Cove. Compare sunlit green coverage with the aerial
// photo at the same exposure, then check for excessively bright crowns on
// the isolated pines. Summer light puts ordinary sunlit foliage above 95.
//   at 20:00, the sun low behind the eye, in both views: the pines' own pixels (where the frame differs from the photo alone) are no
//     brighter on the mean than the photo under them (DUSK_OVER: their light was lifted 5.4 x, pale sage over the dark stand), and their
//     lit sides never lime (under LIME_MAX of the frame: the low sun turned the lifted sprays yellow-green fans).
// Run by `npm run test:pages:v2 -- nearPines` (LAKESHORE_BASE set), or node v2/tests/pages/nearPines.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { SEEN } from './lib/harness.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, AT = [13254.35, -5760.19], SUNLIT_L = 95, PALE_L = 120, PALE_MAX = 0.012, TEAL_MAX = 0.006, FOLIAGE_MIN = 0.25, DUSK_OVER = 1.0, LIME_MAX = 0.001;
// the foliage's pixels (green over red and blue): their share of the frame, the pale ones' and the teal ones'
function shares(p) {
  const d = p.data; let fol = 0, sunlit = 0, pale = 0, teal = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (g > r * 1.08 && g > b * 1.02) { fol++; if (L > SUNLIT_L) sunlit++; if (L > PALE_L) pale++; }
    if (g > r * 1.5 && b > r * 1.3 && b > 0.75 * g && L > 45) teal++;
  }
  return { fol: fol / (W * H), sunlit: sunlit / (W * H), pale: pale / (W * H), teal: teal / (W * H) };
}
// the pines' own pixels (a differs from the photo alone b by 24 levels or more): their mean brightness, the photo's there, and the lime
// pixels' share of the frame (a lit spray gone yellow-green: green over red and blue by 15 %, bright)
function treesOver(a, b) {
  let n = 0, L = 0, L0 = 0, lime = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) < 24) continue;
    const r = a.data[i], g = a.data[i + 1], bl = a.data[i + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    n++; L += l; L0 += 0.2126 * b.data[i] + 0.7152 * b.data[i + 1] + 0.0722 * b.data[i + 2];
    if (g > 1.15 * r && g > 1.15 * bl && l > 70) lime++;
  }
  return { n, L: L / Math.max(n, 1), L0: L0 / Math.max(n, 1), lime: lime / (W * H) };
}
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// the two views of one page: ?<extra> on the URL; drop: the drape dropped once air mode holds its trees → { name: shares }
async function frames(tag, extra = '', drop = false, hour = 15) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  // the first-visit cards seen and Free flight picked: the glider flies free air here at the page's hour (a course reloads the page to
  // its start, at its own hour)
  const seen = SEEN;
  await page.addInitScript((v) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(v)); } catch { /* blocked */ } }, seen);
  await page.goto(`${BASE}/?birth=zephyr-cove&hour=${hour}&weather=fair&wind=2&wlook=clear&seed=1&birds=0&attract=0${extra}&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  // air mode, then the camera pinned: the eye, the heading and the pitch down (deg) a view
  await page.evaluate(async ([x, z, drop, trees]) => {
    const V = window.__velia;
    for (let i = 0; i < 20; i++) await V.renderOnce();
    await V.gliderLoad(); for (let k = 0; k < 600; k++) { const r = await V.activities.enter('glider', { entry: 'swap' }); if (r?.ok) break; await V.renderOnce(); }
    const G = V.played.get('glider');
    for (let i = 0; i < 2000 && !(G.stats().active && (!trees || G.stats().trees > 0)); i++) await V.renderOnce();
    if (drop) V.ground.dropDrape();
    const g = Math.max(0, V.terrain.field.height(x, z)), top = G.surface(x, z), cam0 = G.camera.bind(G), D = Math.PI / 180;
    window.__views = { crowns: { pos: [x - 26, top + 2, z - 15], hd: 60, pitch: 24 }, down: { pos: [x, g + 100, z], hd: 60, pitch: 90 } };
    window.__view = 'crowns';
    G.camera = (dt, c, orbit) => {
      const out = cam0(dt, c, orbit), v = window.__views[window.__view], h = v.hd * D, pt = v.pitch * D, f = [Math.sin(h), 0, -Math.cos(h)];
      G.place({ x: v.pos[0] - 40, y: v.pos[1] + 60, z: v.pos[2] - 40, heading: 0 });   // the craft out of the frame
      const target = [v.pos[0] + f[0] * Math.cos(pt) * 100, v.pos[1] - Math.sin(pt) * 100, v.pos[2] + f[2] * Math.cos(pt) * 100];
      return { ...out, pos: v.pos, target, up: v.pitch > 85 ? f : [0, 1, 0], fov: 55, near: 0.5 };
    };
    // the drape's windows whole round the eye before a frame is read
    const st = () => V.ground.stats.drape;
    for (let i = 0; i < 6000 && !drop && st()?.on && (st().loadMs == null || V.ground.queued); i++) { await V.renderOnce(); await new Promise((r) => setTimeout(r, 4)); }
  }, [...AT, drop, !extra.includes('layers')]);
  await page.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });
  const out = {};
  for (const name of ['crowns', 'down']) {
    await page.evaluate(async (n) => {
      const V = window.__velia; window.__view = n;
      for (let i = 0; i < 90; i++) await V.renderOnce();
      await new Promise((r) => setTimeout(r, 800));
      for (let i = 0; i < 40; i++) await V.renderOnce();
    }, name);
    const shot = await page.screenshot({ type: 'png' });
    if (SHOTS) (await import('node:fs')).writeFileSync(`${SHOTS}-${tag}-${name}.png`, shot);
    out[name] = shares(PNG.sync.read(shot)); out[name].png = PNG.sync.read(shot);
  }
  check(errors.length === 0, `${tag}: no page errors (${errors[0] ?? 'none'})`);
  await page.close();
  return out;
}
try {
  const played = await frames('played'), pines = await frames('pines', '', true), photo = await frames('photo', '&layers=terrain,sky,water');
  for (const [name, what] of [['crowns', 'just over the crowns'], ['down', '100 m straight down']]) {
    const s = played[name], p = pines[name], o = photo[name];
    check(s.fol > FOLIAGE_MIN, `${what}: the trees fill ${(100 * s.fol).toFixed(1)} % of the frame (over ${100 * FOLIAGE_MIN} %: the view holds a stand)`);
    check(p.pale < PALE_MAX, `${what}, the pines alone: pale, milky crowns are ${(100 * p.pale).toFixed(2)} % of the frame (under ${100 * PALE_MAX} %)`);
    check(p.teal < TEAL_MAX, `${what}, the pines alone: teal crowns are ${(100 * p.teal).toFixed(2)} % of the frame (under ${100 * TEAL_MAX} %)`);
    // Seen from overhead, sunlit crowns cover 10.50% against the
    // photograph's 9.01%. Guard both loss of light and excess coverage.
    const delta = 100 * (s.sunlit - o.sunlit);
    const target = name === 'down' ? 1.49 : -9.64;
    check(Math.abs(delta - target) <= 1,
      `${what}, sunlit foliage ${(100 * s.sunlit).toFixed(2)}%, photo ${(100 * o.sunlit).toFixed(2)}%, difference ${delta.toFixed(2)} points (expected ${target} ±1)`);
    check(s.teal < TEAL_MAX, `${what}, as played: teal crowns are ${(100 * s.teal).toFixed(2)} % of the frame (under ${100 * TEAL_MAX} %)`);
  }
  // at 20:00, the sun low behind the eye: the pines' own pixels (where the frame differs from the photo alone) against the photo's there
  const dusk = await frames('dusk', '', false, 20), duskPhoto = await frames('dusk-photo', '&layers=terrain,sky,water', false, 20);
  for (const [name, what] of [['crowns', 'just over the crowns'], ['down', '100 m straight down']]) {
    const t = treesOver(dusk[name].png, duskPhoto[name].png);
    check(t.n > 0.1 * W * H && t.L < DUSK_OVER * t.L0, `${what} at 20:00: the pines' mean brightness ${t.L.toFixed(1)}, the photo's under them ${t.L0.toFixed(1)} (under ${DUSK_OVER} of it: never pale over the stand)`);
    check(t.lime < LIME_MAX, `${what} at 20:00: lime sun sides are ${(100 * t.lime).toFixed(2)} % of the frame (under ${100 * LIME_MAX} %)`);
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
