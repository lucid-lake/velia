// The marina's opening fly-over (v2/ui/marinaIntro.js, main.js placeCamera) on the real page, from the home card's Set sail at the
// marina's slip (?arrival=1: the page tests run in an automated browser, where it is off by default):
//   - armed behind the home card: the camera is already on the opening pose (the loading card lifted onto it)
//   - 1 s in, the frame shows her and the gap (and the free wall's head) on screen, above a desktop's cockpit; the crew drawn
//   - the camera never stops before it lands; the pilot waits, then casts off as it comes down; 9 s in all
//   - a key during it shortens it (the Boat view within about 2.5 s), no jump on the next frame
//   - the first throttle touch during it casts off and shortens it
//   - a mouse drag or a wheel during it takes the camera (it ends, easing into the Boat view) and the pilot goes on
//   - a drag or a wheel after it, still in the basin, keeps the camera with the player (the marina view stays off)
//   - Reduce Motion skips it; ?arrival=0 never arms it
// MARINA_INTRO_SHOTS=<dir> also writes a still 1 s in.
// Run by `npm run test:pages:v2 -- marinaIntro` (LAKESHORE_BASE set), or node v2/tests/pages/marinaIntro.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';
import { budget } from '../../../tests/helpers/budget.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const SHOTS = process.env.MARINA_INTRO_SHOTS ?? null;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile: 'sail' })); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const Q = 'mode=sail&hour=17.5&seed=1&attract=0&chatter=0&windspeed=5&winddir=225&birth=harbour';   // the marina picked (the first visit starts on open water Off Fannette)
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
    check(r0.intro.phase === 'armed' && r0.y > 60, `on the card: armed, the camera already on the opening pose (${r0.intro.phase}, eye ${r0.y.toFixed(0)} m up)`);
    await page.evaluate(() => { const R = (window.__eyes = []); const f = () => { const V = window.__velia; if (V.intro.state.phase === 'move') R.push([performance.now(), V.intro.state.tau, ...V.camera.eye]); if (V.intro.state.phase !== 'done') requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await pickMode(page, 'sail');
    check(await until(page, () => window.__velia.intro.state.phase === 'move' && window.__velia.intro.state.t > 1.0), 'it plays on Set sail');
    const r1 = await read(page, { her: BERTH, gap: GAP, head: HEAD });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/marina-intro-1s.png` });
    check(onScreen(r1.at.her) && onScreen(r1.at.gap) && onScreen(r1.at.head), `the overview shows her (${fmt(r1.at.her)}), the gap (${fmt(r1.at.gap)}) and the wall's head (${fmt(r1.at.head)})`);
    check(r1.at.her[1] < r1.at.gap[1] && r1.at.gap[1] < r1.at.head[1], 'the way out reads bottom to top: her berth, the gap, the wall\'s head');
    check(r1.dHer < 160 && r1.crew > 0, `the crew drawn from the overview (${r1.dHer.toFixed(0)} m, ${r1.crew} figures)`);
    check(r1.pilot === 'armed' && r1.berthed, `the pilot waits in the opening (${r1.pilot}, berthed ${r1.berthed})`);
    const cast = await until(page, () => ['astern', 'turn', 'out'].includes(window.__velia.sailOut?.()?.state), 9000);
    const r2 = await read(page);
    check(cast && r2.intro.phase === 'move', `the pilot casts off as it comes down (${r2.pilot}, ${r2.intro.phase} at ${r2.intro.t} s)`);
    check(await until(page, () => window.__velia.intro.state.phase === 'done', 9000), 'it ends');
    const r3 = await read(page);
    check(r3.intro.endedBy === 'time' && r3.intro.t >= 7 && r3.intro.t <= 9.2, `in the Boat view after ${r3.intro.t} s of its clock`);
    // never still: over every 100 ms of the path (the first 0.3 s and the last 0.6 s aside: its ease in and the landing) the eye moved
    const E = await page.evaluate(() => window.__eyes), still = [];
    for (let i = 0, j = 0; i < E.length; i++) { while (j < E.length && E[j][0] - E[i][0] < 100) j++; if (j >= E.length) break; if (E[i][1] < 0.3 || E[j][1] > 9 - 0.6) continue; const d = Math.hypot(E[j][2] - E[i][2], E[j][3] - E[i][3], E[j][4] - E[i][4]); if (d < 0.05) still.push(`${E[i][1].toFixed(2)} s`); }
    check(E.length > 100 && still.length === 0, `the camera never stops before it lands (${E.length} frames; still at ${still.slice(0, 4).join(', ') || 'none'})`);
    await page.waitForTimeout(300);
    const r4 = await read(page);
    check(r4.d < 18 && r4.y < 6, `the Boat view after it (the marina view: ${r4.d.toFixed(1)} m off, eye ${r4.y.toFixed(1)} m)`);
    check(!errors.length, `no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.intro.state.phase === 'move' && window.__velia.intro.state.t > 0.5);
    const a = await read(page);
    await page.keyboard.press('Shift');   // a key with nothing of its own
    const b = await page.evaluate(() => window.__velia.intro.state);
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const c = await read(page);
    const jump = Math.hypot(...c.eye.map((v, i) => v - a.eye[i]));
    check(b.phase === 'move' && b.skipped, `a key during it speeds it up at once (${b.phase}, skipped ${b.skipped})`);
    check(jump < 8, `no jump: the eye moved ${jump.toFixed(2)} m over the next frames`);
    const t0 = Date.now();
    const ended = await until(page, () => window.__velia.intro.state.phase === 'done', 6000), sec = (Date.now() - t0) / 1000;
    check(ended, `in the Boat view after the key (${sec.toFixed(1)} s)`);
    budget(sec, 3.5, 'the Boat view after the key, about 2.5 s', 's');
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.intro.state.phase === 'move' && window.__velia.intro.state.t > 4.5);
    await page.mouse.move(640, 360); await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(640 + i * 14, 360 + i * 2); await page.waitForTimeout(16); }
    await page.mouse.up();
    const b = await page.evaluate(() => window.__velia.intro.state);
    check(b.phase === 'hand' || (b.phase === 'done' && b.endedBy === 'camera'), `a drag during the overview takes the camera (${b.phase}, ${b.endedBy})`);
    check(await until(page, () => window.__velia.intro.state.phase === 'done', 3000), 'it eases into the live view');
    await page.waitForTimeout(4000);
    const r = await read(page);
    check(['astern', 'turn', 'out', 'hoist', 'reach', 'done'].includes(r.pilot) && r.pilot !== 'taken', `the pilot goes on motoring her out (${r.pilot})`);
    check(r.intro.endedBy === 'camera' && r.d < 40, `the camera is the player's (${r.d.toFixed(1)} m off)`);
    const free = await page.evaluate(() => window.__velia.boat.sim.marinaFree);
    await page.mouse.wheel(0, 300); await page.waitForTimeout(600);
    const r2 = await read(page);
    check(free !== undefined && r2.d > r.d - 1, `a wheel zooms it (${r.d.toFixed(1)} to ${r2.d.toFixed(1)} m)`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`);
    await pickMode(page, 'sail');
    await until(page, () => window.__velia.intro.state.phase === 'move' && window.__velia.intro.state.t > 0.3 && window.__velia.sea?.berthed);
    await page.evaluate(() => document.activeElement?.blur?.());   // the Set sail button let go of the keys
    await page.keyboard.press('Minus');   // the first throttle touch
    const off = await until(page, () => !window.__velia.sea.berthed, 4000);
    const b = await page.evaluate(() => window.__velia.intro.state);
    check(off && b.skipped, `a throttle touch during it casts off and shortens it (berthed ${!off}, skipped ${b.skipped})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${BASE}/?${Q}&arrival=1`, { reduced: true });
    const r0 = await read(page);
    await pickMode(page, 'sail');
    await page.waitForTimeout(1500);
    const r = await read(page);
    check(r0.intro.phase !== 'armed' && r.intro.phase !== 'move' && r.d < 18, `Reduce Motion skips it (${r0.intro.phase} → ${r.intro.phase}; ${r.d.toFixed(1)} m off)`);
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
