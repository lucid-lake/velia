// The marina's opening overview (v2/ui/marinaIntro.js, main.js placeCamera) on the real page, from the home card's Set sail at the
// marina's slip (?arrival=1: the page tests run in an automated browser, where it is off by default):
//   - armed behind the home card: the camera is already on the overview (the loading card lifted onto it)
//   - the overview frame shows her and the gap (and the free wall's head) on screen, above a desktop's cockpit; the crew drawn
//   - it holds still, the pilot waits; then one move down into the Boat view, the pilot casting off during it; 5-8 s in all
//   - a key during the hold shortens it (the Boat view within about 2.5 s), no jump on the next frame
//   - the first throttle touch during the hold casts off and shortens it
//   - Reduce Motion skips it; ?arrival=0 never arms it
// MARINA_INTRO_SHOTS=<dir> also writes a still of the overview frame.
// Run by `npm run test:pages:v2 -- marinaIntro` (LAKESHORE_BASE set), or node v2/tests/pages/marinaIntro.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const SHOTS = process.env.MARINA_INTRO_SHOTS ?? null;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile: 'sail' })); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const Q = 'mode=sail&hour=17.5&seed=1&attract=0&chatter=0&windspeed=5&winddir=225';
const BERTH = [12897.15, 1.5, -552.81], GAP = [12886.7, 1, -568.1], HEAD = [12887.4, 1.4, -579.6];   // src/waters/tahoe-emerald.json, v2/assets/towns/harbour.json
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
const open = async (url, { reduced = false } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);   // a person's browser: the home card's own path
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front && window.__velia.intro, null, { timeout: 240000 });
  await page.waitForTimeout(800);
  return { ctx, page, errors };
};
const until = async (page, fn, ms = 20000) => { const t0 = Date.now(); for (;;) { if (await page.evaluate(fn)) return true; if (Date.now() - t0 > ms) return false; await page.waitForTimeout(30); } };
// the eye, her distance, the intro's and the pilot's state, and where her berth, the gap and the wall's head fall on the screen (x, y: −1..1, y up)
const read = (page, pts = {}) => page.evaluate((pts) => {
  const V = window.__velia, c = V.camera, s = V.boat.sim.phys.state, cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const f = c.fwd, r = [-f[2], 0, f[0]], rl = Math.hypot(...r); r[0] /= rl; r[2] /= rl;
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], t = Math.tan((c.fov * Math.PI) / 360), aspect = cv.clientWidth / cv.clientHeight;
  const ndc = (p) => { const d = p.map((v, i) => v - c.eye[i]), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; return [(d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / z / t / aspect, (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / z / t, z]; };
  return { eye: [...c.eye], d: Math.hypot(c.eye[0] - s.x, c.eye[2] - s.z), y: c.eye[1], dHer: Math.hypot(c.eye[0] - s.x, c.eye[1], c.eye[2] - s.z), intro: V.intro.state, pilot: V.sailOut?.()?.state ?? null,
    berthed: V.sea?.berthed ?? null, crew: V.stats().crew?.figures ?? null, at: Object.fromEntries(Object.entries(pts).map(([k, p]) => [k, ndc(p)])) };
}, pts);
const onScreen = ([x, y, z]) => z > 0 && Math.abs(x) < 0.95 && y > -0.62 && y < 0.92;   // in the frame, above a desktop's cockpit, under the top bar
const fmt = (p) => p.slice(0, 2).map((v) => v.toFixed(2)).join(', ');

try {
  {
    const { ctx, page, errors } = await open(`${BASE}/?${Q}&arrival=1`);
    const r0 = await read(page);
    check(r0.intro.phase === 'armed' && r0.y > 60, `on the card: armed, the camera already on the overview (${r0.intro.phase}, eye ${r0.y.toFixed(0)} m up)`);
    await pickMode(page, 'sail');
    check(await until(page, () => window.__velia.intro.state.phase === 'hold' && window.__velia.intro.state.t > 1.0), 'it plays on Set sail and holds');
    const r1 = await read(page, { her: BERTH, gap: GAP, head: HEAD });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/marina-intro-overview.png` });
    check(onScreen(r1.at.her) && onScreen(r1.at.gap) && onScreen(r1.at.head), `the overview shows her (${fmt(r1.at.her)}), the gap (${fmt(r1.at.gap)}) and the wall's head (${fmt(r1.at.head)})`);
    check(r1.at.her[1] < r1.at.gap[1] && r1.at.gap[1] < r1.at.head[1], 'the way out reads bottom to top: her berth, the gap, the wall\'s head');
    check(r1.dHer < 160 && r1.crew > 0, `the crew drawn from the overview (${r1.dHer.toFixed(0)} m, ${r1.crew} figures)`);
    check(r1.pilot === 'armed' && r1.berthed, `the pilot waits in the hold (${r1.pilot}, berthed ${r1.berthed})`);
    const t0 = Date.now();
    const cast = await until(page, () => ['astern', 'turn', 'out'].includes(window.__velia.sailOut?.()?.state), 9000);
    const r2 = await read(page);
    check(cast && r2.intro.phase === 'descend', `the pilot casts off during the move (${r2.pilot}, ${r2.intro.phase} at ${r2.intro.t} s)`);
    check(await until(page, () => window.__velia.intro.state.phase === 'done', 9000), 'it ends');
    const r3 = await read(page);
    check(r3.intro.endedBy === 'time' && r3.intro.t >= 5 && r3.intro.t <= 8.2 && (Date.now() - t0) / 1000 < 9, `in the Boat view after ${r3.intro.t} s of its clock`);
    await page.waitForTimeout(300);
    const r4 = await read(page);
    check(r4.d < 18 && r4.y < 6, `the Boat view after it (the marina view: ${r4.d.toFixed(1)} m off, eye ${r4.y.toFixed(1)} m)`);
    check(!errors.length, `no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.intro.state.phase === 'hold' && window.__velia.intro.state.t > 0.5);
    const a = await read(page);
    await page.keyboard.press('Shift');   // a key with nothing of its own
    const b = await page.evaluate(() => window.__velia.intro.state);
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const c = await read(page);
    const jump = Math.hypot(...c.eye.map((v, i) => v - a.eye[i]));
    check(b.phase === 'descend' && b.skipped, `a key in the hold starts the move at once (${b.phase}, skipped ${b.skipped})`);
    check(jump < 8, `no jump: the eye moved ${jump.toFixed(2)} m over the next frames`);
    const t0 = Date.now();
    check(await until(page, () => window.__velia.intro.state.phase === 'done', 6000) && (Date.now() - t0) / 1000 < 3.5, `in the Boat view within about 2.5 s (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.intro.state.phase === 'hold' && window.__velia.intro.state.t > 0.3 && window.__velia.sea?.berthed);
    await page.evaluate(() => document.activeElement?.blur?.());   // the Set sail button let go of the keys
    await page.keyboard.press('Minus');   // the first throttle touch
    const off = await until(page, () => !window.__velia.sea.berthed, 4000);
    const b = await page.evaluate(() => window.__velia.intro.state);
    check(off && b.skipped, `a throttle touch in the hold casts off and shortens it (berthed ${!off}, skipped ${b.skipped})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`, { reduced: true });
    const r0 = await read(page);
    await pickMode(page, 'sail');
    await page.waitForTimeout(1500);
    const r = await read(page);
    check(r0.intro.phase !== 'armed' && !['hold', 'descend'].includes(r.intro.phase) && r.d < 18, `Reduce Motion skips it (${r0.intro.phase} → ${r.intro.phase}; ${r.d.toFixed(1)} m off)`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=0`);
    check((await page.evaluate(() => window.__velia.intro.state.phase)) === 'off', '?arrival=0: off');
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
