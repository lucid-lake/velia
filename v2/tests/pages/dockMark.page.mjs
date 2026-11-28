// The berth seen on the real page (docking phase 2: v2/sim/berthMark.js, drawn by v2/render/harbour.js in the harbour's dynamic draw):
//   desktop, ?birth=harbour&dock=1   tied up at the north dock: no outline; the − key casts off and she backs out: still none (the berth
//                                    she left waits); out past the entrance and back in, slow, 15 m off her berth: its dashed outline
//                                    shows (the berth outlined, the harbour's dynamic draw carries it); no new on-screen element
//                                    (the speed and distance rules themselves: v2/tests/berth-mark.test.mjs); the dock look eases
//                                    the Boat view up while it shows and back out of the basin
//   desktop, ?birth=harbour          the flag off (the default): never an outline
// Run by `npm run test:pages:v2 -- dockMark` (LAKESHORE_BASE set), or node v2/tests/pages/dockMark.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const DESK = { viewport: { width: 1280, height: 720 } };
const Q = 'mode=sail&hour=13&seed=1&once=0&noload=1&fv=1&hm=0&chatter=0&music=0&windspeed=3&winddir=200&speed=4&birth=harbour';
const BERTH = { x: 12897.15, z: -552.81, headingDeg: 118.22 };   // the north dock's alongside berth (src/waters/tahoe-emerald.json)

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open(q) {
  const ctx = await browser.newContext(DESK);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready && window.__velia.sea && window.__velia.m4?.ui && window.__velia.boat?.sim?.t > 1, null, { timeout: 240000, polling: 200 });
  return { ctx, page, errors };
}
const st = (page) => page.evaluate((b) => {
  const V = window.__velia, s = V.boat.sim.state, m = V.berthMark;
  return { mode: V.sea.tackle.mode, off: Math.hypot(s.x - b.x, s.z - b.z), sog: s.sog, shown: m?.shown ? `${m.shown.kind} ${m.shown.id}` : null, free: m?.berths.length ?? null, dyn: V.harbour.stats.dynVerts, draws: V.harbour.stats.draws, dockK: V.boat.sim.dockK, elements: [...document.querySelectorAll('body *')].filter((e) => !e.closest('.lk-hint')).length };   // the skipper's row's words aside
}, BERTH);
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
// a place on the water (B.place, no berth: free, at rest): m along the berth's heading from it (− astern), and across (+ starboard)
const placeAt = (page, along, across, headingDeg, speed = 0.6) => page.evaluate(([b, al, ac, hd, sp]) => {
  const h = b.headingDeg * Math.PI / 180, x = b.x + Math.sin(h) * al + Math.cos(h) * ac, z = b.z - Math.cos(h) * al + Math.sin(h) * ac;
  window.__velia.boat.sim.place({ x, z, headingDeg: hd, speed: sp });
}, [BERTH, along, across, headingDeg, speed]);

try {
  {
    const { ctx, page, errors } = await open(`${Q}&dock=1`);
    check(await until(page, () => window.__velia.sea.tackle.mode === 'docked', null, 60000), 'made fast in the slip once the piers are in');
    check(await until(page, () => (window.__velia.berthMark?.berths.length ?? 0) > 0, null, 20000), 'the free berths are in');
    await page.waitForTimeout(5000);   // the page's lazy surfaces (the chart, the logbook, the binoculars) built
    let s = await st(page);
    check(s.free === 10 && s.shown === null, `tied up: no outline (${s.free} free berths; shown ${s.shown})`);
    const docked = s.elements;
    await page.mouse.click(640, 300);
    await page.keyboard.press('Minus');
    check(await until(page, () => window.__velia.sea.tackle.mode === 'free', null, 5000), 'the first throttle touch casts off');
    check(await until(page, (b) => { const q = window.__velia.boat.sim.state; return Math.hypot(q.x - b.x, q.z - b.z) > 4; }, BERTH, 30000), 'she backs out');
    s = await st(page);
    check(s.shown === null, `backing out of her berth: no box round her (${s.shown}, ${s.off.toFixed(1)} m off)`);
    // out past the freestanding wall (the entrance faces north), then back inside, slow, 15 m astern of her berth heading for it
    await placeAt(page, -30, -30, 200, 1.0);
    await page.waitForTimeout(600);
    s = await st(page);
    check(s.shown === null, `outside the basin, 40 m off: none (${s.shown})`);
    await placeAt(page, -10, 1.5, BERTH.headingDeg, 0.6);
    check(await until(page, () => !!window.__velia.berthMark.shown, null, 5000), 'back in slow, 10 m astern of her berth: the outline shows');
    await page.waitForTimeout(500);
    s = await st(page);
    check(s.shown === 'alongside 0' && s.dyn > 100 && s.draws === 2, `the outline at her berth, in the harbour's dynamic draw (${s.shown}; ${s.dyn} verts, ${s.draws} draws)`);
    await until(page, () => window.__velia.boat.sim.dockK === 1, null, 3000); s = await st(page);
    check(s.dockK === 1, `the dock look: the Boat view up and back while the outline shows (weight ${s.dockK})`);
    await placeAt(page, -30, -30, 200, 1.0);
    check(await until(page, () => window.__velia.boat.sim.dockK === 0, null, 5000), 'out of the basin: the view eased back');
    await placeAt(page, -10, 1.5, BERTH.headingDeg, 0.6);
    await until(page, () => window.__velia.boat.sim.dockK === 1, null, 5000);
    check(s.elements === docked, `no new on-screen element (${s.elements}, tied up ${docked})`);
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(Q);
    await until(page, () => window.__velia.sea.tackle.mode === 'docked', null, 60000);
    await page.mouse.click(640, 300); await page.keyboard.press('Minus');
    await placeAt(page, -10, 1.5, BERTH.headingDeg, 0.6);
    await page.waitForTimeout(1000);
    const s = await st(page);
    check(s.free === null && s.shown === null && s.dockK === 0, `the flag off: no outline, no dock look (${JSON.stringify({ free: s.free, shown: s.shown, dockK: s.dockK })})`);
    check(errors.length === 0, `flag off: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
