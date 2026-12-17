// The glider's gusts drawn on the real page (live): Sail draws none; a flying hang glider fills the drawn gusts' uniform from its
// own field (the surface wind's direction and speed, the eye, the waves), the lake under it changes where the field's gusts are
// (the step's own change measured beside it), and back on the boat the uniform is zero again.
// Run by `npm run test:pages:v2 -- gliderGusts` (LAKESHORE_BASE set), or node v2/tests/pages/gliderGusts.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '', glider: 'hang' })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const Q = 'seed=1&windspeed=8&winddir=270&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
// one sim step with the drawn gusts on or held off, then the lake ahead of the wing (a band of the screen from 150 to 350 px down)
const SHOT = async (page, on) => {
  await page.evaluate(async (on) => {
    const V = window.__velia, g = V.terrain.gust;
    g.__write ??= g.write;
    if (on) g.write = g.__write; else { g.write = () => {}; g.off(); }
    await V.renderOnce();
  }, on);
  const png = PNG.sync.read(await page.screenshot({ type: 'png', clip: { x: 0, y: 150, width: 960, height: 200 } }));
  return png.data;
};
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4); };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => window.__velia.terrain.gust.on === false), 'Sail: no gusts drawn');
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); if (g?.state === 'stand') window.__velia.played.get('glider').runNow(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 60000, polling: 50 });
  await page.evaluate(() => window.__velia.played.get('glider').place({ x: 3600, y: 230, z: -2300, heading: 4.6 }));
  await page.waitForTimeout(2500);
  const head = await page.evaluate(() => { const V = window.__velia, g = V.terrain.gust, r = g.rows, s = V.played.get('glider').stats(); return { on: g.on, ux: r[0], uz: r[1], U: r[2], sea: r[3], eye: [r[5], r[6], r[7]], wave: r[8] !== 0 || r[9] !== 0, gust: s.air?.gust ?? null }; });
  check(head.on && Math.abs(Math.hypot(head.ux, head.uz) - 1) < 1e-3 && head.ux > 0.9 && head.U > 3 && head.sea > 0, `flying: the uniform carries the west wind, its speed and the lake's gust RMS (${JSON.stringify(head)})`);
  check(Math.abs(head.eye[1] - 230) < 30 && head.wave, 'the eye and the field\'s waves');
  check(head.gust && head.gust.sw > 0 && head.gust.sh > head.gust.sw, `the wing's gusts (${JSON.stringify(head.gust)})`);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });   // the loop stopped: one sim step a frame
  await page.waitForTimeout(300);
  await page.evaluate(async () => { for (let i = 0; i < 600; i++) await window.__velia.renderOnce(); });   // 10 s: the swing a place() starts settled
  const a = await SHOT(page, false), b = await SHOT(page, false), c = await SHOT(page, true);
  const noise = diff(a, b), drawn = diff(b, c);
  check(drawn > 1.5 * noise + 0.5, `the lake changes where the gusts are drawn: ${drawn.toFixed(2)} vs the step's own ${noise.toFixed(2)}`);
  const back = await page.evaluate(async () => {
    const V = window.__velia; V.terrain.gust.write = V.terrain.gust.__write;
    await V.renderOnce();
    const was = V.terrain.gust.on;
    V.played.get('glider').back({ cut: true });
    for (let i = 0; i < 120 && V.played.as !== 'boat'; i++) await V.renderOnce();
    for (let i = 0; i < 10; i++) await V.renderOnce();
    return { was, as: V.played.as, on: V.terrain.gust.on };
  });
  check(back.was && back.as === 'boat' && back.on === false, `back on the boat: the uniform is zero (${JSON.stringify(back)})`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
  await ctx.close();
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderGusts: ${fails} failed` : 'gliderGusts: all passed');
process.exit(fails ? 1 : 0);
