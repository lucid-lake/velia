// The short arrival (v2/ui/arrival.js, main.js placeCamera) on the real page, from the home card's Set sail at the marina's start
// (?arrival=1: the page tests run in an automated browser, where it is off by default):
//   - no film look: no letterbox bars, no lk-intro classes, the top bar and the cockpit up from the first frame
//   - the camera starts wider (further back and higher than the Boat view) and ends at the Boat view within 3 s
//   - a key ends it at once (the next frame is the Boat view); so does a click on the water
//   - the first throttle touch (−) during it casts off at the marina, and ends it
//   - Reduce Motion skips it; ?arrival=0 and a capture never play it
// ARRIVAL_SHOTS=<dir> also writes a still 0.3 s in.
// Run by `npm run test:pages:v2 -- arrival` (LAKESHORE_BASE set), or node v2/tests/pages/arrival.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const SHOTS = process.env.ARRIVAL_SHOTS ?? null;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile: 'sail' })); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const Q = 'hour=15&seed=1&attract=0&kayaks=0&chatter=0';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
const open = async (url, { reduced = false } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);   // a person's browser: the home card's own path
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front && window.__velia.arrival, null, { timeout: 240000 });
  await page.waitForTimeout(800);
  return { ctx, page, errors };
};
const until = async (page, fn, ms = 20000) => { const t0 = Date.now(); for (;;) { if (await page.evaluate(fn)) return true; if (Date.now() - t0 > ms) return false; await page.waitForTimeout(30); } };
// the eye's distance from her and its height; the arrival's state; the film look's traces; the top bar shown
const read = (page) => page.evaluate(() => {
  const V = window.__velia, st = V.stats(), s = V.boat.sim.phys.state, H = document.documentElement;
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.5; };
  return { d: Math.hypot(st.eye[0] - s.x, st.eye[2] - s.z), y: st.eye[1], a: V.arrival.state, bars: document.querySelectorAll('.lk-ibar').length, introCls: [...H.classList].filter((c) => c.startsWith('lk-intro')), bar: vis(document.querySelector('.lk-view')), sea: { berthed: V.sea?.berthed ?? null } };
});
const fmt = (r) => `${r.d.toFixed(1)} m off, eye ${r.y.toFixed(1)} m`;

try {
  {
    const { ctx, page, errors } = await open(`${BASE}/?mode=sail&${Q}&arrival=1`);
    const r0 = await read(page);
    check(r0.a.phase === 'idle', `on the card: waiting (${r0.a.phase})`);
    await pickMode(page, 'sail');
    check(await until(page, () => window.__velia.arrival.state.phase === 'playing' && window.__velia.arrival.state.t > 0.1), 'it plays on Set sail');
    const r1 = await read(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/arrival-0.3s.png` });
    check(r1.bars === 0 && r1.introCls.length === 0, `no film look: no bars, no lk-intro class (${r1.bars}, ${r1.introCls.join(' ') || 'none'})`);
    check(r1.bar, 'the top bar is up during it');
    check(r1.a.mode === 'sail' && r1.d > 20 && r1.y > 5, `the start is wider: further back and higher (${fmt(r1)} at ${r1.a.t} s)`);
    const t0 = Date.now();
    check(await until(page, () => window.__velia.arrival.state.phase === 'done', 6000), 'it ends');
    const r2 = await read(page);
    check(r2.a.endedBy === 'time' && r2.a.t <= 3.0 && (Date.now() - t0) / 1000 < 4, `at the Boat view within 3 s (${r2.a.t} s of its clock)`);
    await page.waitForTimeout(300);
    const r3 = await read(page);
    check(r3.d < 17 && r3.y < 5 && r3.d < r1.d - 3, `the Boat view after it (the close chase's marina framing in the slip: ${fmt(r3)})`);
    check(!errors.length, `no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?mode=sail&${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.arrival.state.t > 0.5);
    const a = await read(page);
    await page.keyboard.press('Shift');   // a key with nothing of its own
    const b = await page.evaluate(() => window.__velia.arrival.state);
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const c = await read(page);
    check(a.a.phase === 'playing' && b.phase === 'done' && b.endedBy === 'input', `a key ends it at once (at ${a.a.t} s: ${b.phase}, ${b.endedBy})`);
    check(c.d < 17 && c.d < a.d - 2, `the next frame is the Boat view, no ease out (${fmt(a)} → ${fmt(c)})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?mode=sail&${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.arrival.state.t > 0.4);
    await page.mouse.click(640, 300);
    const b = await page.evaluate(() => window.__velia.arrival.state);
    check(b.phase === 'done' && b.endedBy === 'input', `a click ends it at once (${b.phase}, ${b.endedBy})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?mode=sail&${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.arrival.state.t > 0.3 && window.__velia.sea?.berthed);
    const a = await read(page);
    await page.evaluate(() => document.activeElement?.blur?.());   // the Set sail button let go of the keys (no input: a click would end it first)
    await page.keyboard.press('Minus');   // the first throttle touch
    const off = await until(page, () => !window.__velia.sea.berthed, 4000);
    const b = await read(page);
    check(a.a.phase === 'playing' && a.sea.berthed, `tied up in the slip while it plays (${a.a.phase}, berthed ${a.sea.berthed})`);
    check(off && b.a.endedBy === 'input', `a throttle touch during it casts off and ends it (berthed ${b.sea.berthed}, ${b.a.endedBy})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?mode=sail&${Q}&arrival=1`, { reduced: true });
    await pickMode(page, 'sail');
    await page.waitForTimeout(1500);
    const r = await read(page);
    check(r.a.phase === 'done' && r.a.endedBy === 'reduced' && r.d < 17, `Reduce Motion skips it (${r.a.phase}, ${r.a.endedBy}; ${fmt(r)})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?mode=sail&${Q}&arrival=0`);
    await pickMode(page, 'sail');
    await page.waitForTimeout(800);
    check((await page.evaluate(() => window.__velia.arrival.state.phase)) === 'off', '?arrival=0: off');
    await page.goto(`${BASE}/?${Q}&headless=1&arrival=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
    check(await page.evaluate(() => window.__velia.arrival.enabled === false), 'a capture (?headless=1): off');
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
