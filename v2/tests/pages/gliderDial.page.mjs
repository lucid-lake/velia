// The glider's flight dials on the real page (live, not a capture), v2/ui/aircraftDial.js:
//   desktop   Launch: the moving map in the top-left spot and the flight instrument in the top-right (ui/activityDials.js); the
//             instrument reads the flight: the airspeed in knots (the arcade's path speed), the height above the lake and over the ground, the climb
//             (amber in the launch thermal's lift) in figures under the hub, clear of the speed needle; the H panel shows the
//             glider's keys and its dial's tips, no Esc row; T back to the boat hides both dials; full ink all flight (Calm's idle
//             never dims them); low over the lake the arcade's flow arc runs round the face
//   iPad      the instrument stacks under the map (a tablet's spots)
// Run by `npm run test:pages:v2 -- gliderDial` (LAKESHORE_BASE set), or node v2/tests/pages/gliderDial.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { rho } from '../../sim/glider/flight.js';
import { RHO0, POLARS } from '../../sim/glider/polars.js';
import { dialSpotsPx } from '../../ui/activityDials.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' })); } catch {} };
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const KN = 1.852 / 3.6;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
async function open(ipad = false) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 45000, polling: 16 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) } : null; }, sel);
// the dial's reading and the flight's, in one frame
const read = (page) => page.evaluate(() => { const d = document.querySelector('#lk-fly .fd-air'), g = window.__velia.played.get('glider').stats().craft;
  return { speed: +d.dataset.speed, height: +d.dataset.height, agl: d.dataset.agl === '' ? null : +d.dataset.agl, climb: d.dataset.climb, lift: d.hasAttribute('data-lift'), band: d.dataset.band, g }; });
try {
  {
    const { ctx, page, errors } = await open();
    const S = dialSpotsPx({ w: 1280, h: 720 }), map = await box(page, '#lk-fly .fd-map'), air = await box(page, '#lk-fly .fd-air');
    check(map && Math.abs(map.x - S.left.x) <= 2 && Math.abs(map.w - S.size) <= 2, `the moving map in the left spot (${JSON.stringify(map)} vs ${JSON.stringify(S.left)}, ${S.size} px)`);
    check(air && Math.abs(air.x - S.right.x) <= 2 && Math.abs(air.y - map.y) <= 1 && Math.abs(air.w - S.size) <= 2, `the flight instrument in the right spot (${JSON.stringify(air)} vs ${JSON.stringify(S.right)})`);
    const place = await page.evaluate(() => document.querySelector('#lk-fly .fd-map').dataset.place);
    check(/Zephyr/.test(place ?? ''), `the map names the place under the wing (${place})`);
    const r = await read(page), mode = await page.evaluate(() => window.__velia.played.get('glider').stats().mode), h = r.g.y - POLARS.hang.footM;
    const ias = (mode === 'arcade' ? r.g.airspeed : r.g.airspeed * Math.sqrt(rho(r.g.y) / RHO0)) / KN;   // the arcade's dial reads its path speed (the table's km/h), PRO's the pitot's
    check(mode === 'arcade' && Math.abs(r.speed - ias) <= 1.5, `airspeed (${mode}): the dial ${r.speed} kn, the flight's ${ias.toFixed(1)} kn`);
    check(Math.abs(r.height - h) <= 3 && r.agl != null && r.agl < r.height, `height: ${r.height} m above the lake (the flight ${h.toFixed(0)} m), ${r.agl} m over the ground`);
    // circling in the launch thermal: the climb reads up and lights amber
    await page.evaluate(() => window.__velia.played.get('glider').hold(['KeyD'])); await page.waitForTimeout(1400);   // the keys' moderate bank: about the turn 0.7 s of full bank made
    await page.evaluate(() => window.__velia.played.get('glider').hold([]));
    let lift = null;   // the dial lit and the flight climbing in the same frame (the dial's vario lags the flight's)
    for (let i = 0; i < 40 && !lift; i++) { await page.waitForTimeout(250); const q = await read(page); if (q.lift && q.g.climb > 0) lift = q; }
    check(!!lift && /^\+\d/.test(lift.climb) && lift.g.climb > 0, `in the thermal the climb reads up, amber (${lift ? `${lift.climb} m/s, the flight ${lift.g.climb}` : 'never'})`);
    // the climb figures as drawn (the font in use) inside the box the unit test keeps the speed needle out of (66 ± 21.2 in the face's units)
    const fig = await page.evaluate(() => { const b = document.querySelector('#lk-fly .fd-air .vr').getBBox(); return { x0: +b.x.toFixed(1), x1: +(b.x + b.width).toFixed(1) }; });
    check(fig.x0 >= 66 - 21.2 && fig.x1 <= 66 + 21.2, `the climb figures within the needle-free box under the hub (${fig.x0} to ${fig.x1}, box 44.8 to 87.2)`);
    const op = await page.evaluate(() => getComputedStyle(document.querySelector('#lk-fly .fd-air')).opacity);
    check(op === '1', `in flight the instrument is at full ink, never Calm-dimmed (${op})`);
    // low over the lake the flow fills, and the dial's thin amber arc runs round from the scale's zero as far as it is full
    await page.evaluate(() => { const b = window.__velia.boat.state, G = window.__velia.played.get('glider'); G.place({ x: b.x + 10, y: 6, z: b.z, heading: 0 }); G.hold([]); });
    await page.waitForTimeout(2500);
    const fl = await page.evaluate(() => ({ flow: window.__velia.played.get('glider').stats().arcade?.flow ?? 0, d: document.querySelector('#lk-fly .fd-air .fl')?.getAttribute('d') ?? '' }));
    const fn = (fl.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number), chord = fn.length >= 4 ? Math.hypot(fn.at(-2) - fn[0], fn.at(-1) - fn[1]) : 0;
    check(fl.flow > 0.3 && chord > 20, `low over the lake the flow arc shows (flow ${fl.flow}, the arc's chord ${chord.toFixed(1)} units: ${fl.d})`);
    // H: the glider's keys and the dial's tips, no Esc row
    if (!(await page.evaluate(() => window.__velia.m4.ui.keyHelp.isOpen))) { await page.keyboard.press('KeyH'); await page.waitForTimeout(300); }
    const help = await page.evaluate(() => ({ keys: [...document.querySelectorAll('#lk-help dt:not(.tip)')].map((d) => d.dataset.row), tips: [...document.querySelectorAll('#lk-help dt.tip')].map((d) => d.textContent), text: document.getElementById('lk-help').textContent }));
    check(help.keys.join() === 'g-bank,g-pitch,g-brake,g-view,g-smoke,g-again,switch' && help.tips.length === 3 && help.tips.some((t) => /flow/.test(t)) && !/esc/i.test(help.text), `the H panel: the arcade's flight keys (the drop and the smoke too) and three tips, no Esc (${help.keys.join(', ')} | ${help.tips.join(' | ')})`);
    await page.keyboard.press('KeyT');
    await page.waitForFunction(() => window.__velia.played.as === 'boat', null, { timeout: 5000 });
    await page.waitForTimeout(300);
    check(await page.evaluate(() => document.getElementById('lk-fly').hidden), 'T, back to the boat: the flight dials are gone');
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(true);
    const map = await box(page, '#lk-fly .fd-map'), air = await box(page, '#lk-fly .fd-air');
    check(map && air && Math.abs(air.x - map.x) <= 1 && air.y > map.y + map.w, `iPad: the instrument stacked under the map (${JSON.stringify(map)}, ${JSON.stringify(air)})`);
    const r = await read(page);
    check(r.speed > 10 && r.height > 50, `iPad: it reads the flight (${r.speed} kn, ${r.height} m)`);
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
