// The player has the boat and the camera from the first frame after Set sail (the home card still fading out over the lake), on the
// real page, the home card's own path with the short arrival on (?arrival=1: a person's browser):
//   - the three shore starts (Off Tahoe City, Zephyr Cove, Sand Harbor), a steering key held from 0.3 s after Set sail: within 2 frames
//     the helm hears it (the rudder moves, the opening ends by a hand), the opening shot yields (the follow camera's chase on); the
//     heading turns the steered way within 1.5 s. Before the key, the opening shot holds: the camera off her shore-side bow, the
//     same angle at every shore start (sim/birthplace.js BIRTH.along.camDeg). A hand is read off the boat: her hand count grows
//     (B.handCount) and the rudder, or the main's own sheet, is the player's
//   - at the shore starts also a drag on the water (the camera yields within 2 frames of the drag's first move), the sheet keys (the
//     hand on the main within 2 frames) and the camera key: the pick dips to dark (ui/camDip.js), the view cuts on the dark frame
//     (CAM_DIP.outS after the key) and the opening has yielded by the first frame that fades back in
//   - a phone (landscape, touch): the flat controls' steer arc swept at 0.3 s is a hand on the helm within 2 frames of the press, the
//     rudder after it
//   - the approved starts (Off Fannette, Lakeside Marina, Off Ski Run): a steering key at 0.3 s moves the rudder within 2 frames
// A frame is one the page drew (a phone draws every 2nd vsync of 60 Hz), counted from the input's first event
// Run by `npm run test:pages:v2 -- openingTakeover`, or node v2/tests/pages/openingTakeover.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';
import { CAM_DIP } from '../../ui/camDip.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile: 'sail' })); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
// the first input's time (any key, a finger's press, a pointer's or finger's move, in the window's capture phase before anyone else's)
// and a sample each frame the page draws
const PROBE = () => {
  window.__inAt = null;
  // a pointer's move with a button down (a drag), not a hover; a finger's press (the steer ring takes the helm on it)
  for (const t of ['keydown', 'touchstart', 'pointermove', 'touchmove']) {
    addEventListener(t, (e) => { if (window.__inAt == null && window.__armed && (t !== 'pointermove' || e.buttons)) window.__inAt = performance.now(); }, true);
  }
};
// a sample on each frame the page drew (its frame count grew: a phone draws every 2nd vsync, engine/pacer.js), after the page's own
// frame in the same callback
const LOG = () => {
  const V = window.__velia; V.__log = []; let seen = V.frames;
  const f = () => {
    requestAnimationFrame(f);
    if (V.frames === seen) return;
    seen = V.frames;
    const B = V.boat.sim, s = B.phys.state, row = B.row();
    V.__log.push({ t: performance.now(), hd: s.heading * 180 / Math.PI, rud: row.rudder, sheet: row.sheetDeg, hand: B.handCount, chase: B.follow.chase, cam: V.birthCam.active, open: V.opening.active,
      yaw: ((((B.follow.yaw - s.heading) * 180 / Math.PI) + 540) % 360) - 180, view: V.m4?.views?.k ?? 0, flat: V.m4?.ui?.flat?.helm ?? null, card: document.getElementById('lk-load')?.dataset.state });
  };
  requestAnimationFrame(f);
};
const Q = 'mode=sail&hour=15&seed=1&attract=0&kayaks=0&chatter=0&arrival=1';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
const PHONE = { viewport: { width: 874, height: 402 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' };
// open the start's page on the home card, press Set sail (a tap on a phone), wait 0.3 s, give the input; → the frames from the input on
async function run(id, input, { phone = false } = {}) {
  const ctx = await browser.newContext(phone ? PHONE : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN); await page.addInitScript(PROBE);
  await page.goto(`${BASE}/?${Q}&birth=${id}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front && window.__velia.birthCam, null, { timeout: 240000 });
  await page.waitForTimeout(800);
  await page.evaluate(LOG);
  await pickMode(page, 'sail', { tap: phone });
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => window.__velia.__log.at(-1));
  await page.evaluate(() => { window.__armed = true; });
  let release = async () => {};
  if (input === 'steer') { await page.keyboard.down('KeyA'); release = () => page.keyboard.up('KeyA'); }
  else if (input === 'sheet') { await page.keyboard.down('KeyS'); release = () => page.keyboard.up('KeyS'); }
  else if (input === 'camera') await page.keyboard.press('KeyC');
  else if (input === 'drag') { await page.mouse.move(700, 380); await page.mouse.down(); await page.mouse.move(900, 380, { steps: 8 }); release = () => page.mouse.up(); }
  else if (input === 'arc') {   // the flat controls' steer arc (ui/flat.js), as phoneButtons.page.mjs sweeps it: clockwise, to starboard
    const L = await page.evaluate(() => window.__velia.m4.ui.flat.layout), pt = (a) => [L.pl.x + L.pl.side * L.steer.r * Math.cos(a * Math.PI / 180), L.pl.y - L.steer.r * Math.sin(a * Math.PI / 180)];
    const cdp = await ctx.newCDPSession(page), pts = Array.from({ length: 11 }, (_, i) => pt(50 - 2 * i));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const [x, y] of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await page.waitForTimeout(16); }
    release = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await page.waitForTimeout(1500);
  await release();
  const r = await page.evaluate(() => ({ at: window.__inAt, log: window.__velia.__log }));
  await ctx.close();
  const after = r.log.filter((q) => q.t >= (r.at ?? Infinity));
  return { before, after, errors, at: r.at };
}
// the index of the first frame the page drew after the input where ok(frame) holds (0 = the first one), or null
const firstAt = (frames, ok) => { const i = frames.findIndex(ok); return i < 0 ? null : i; };
const fmt = (i) => (i == null ? 'never' : `frame ${i + 1}`);
const dh = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;
const SHORE = ['tahoe-city', 'zephyr-cove', 'sand-harbor'];

try {
  const yaws = [];
  for (const id of SHORE) {
    const { before, after, errors, at } = await run(id, 'steer');
    check(at != null && after.length > 3, `${id}: the key reached the page (${after.length} frames after it)`);
    check(before.cam && !before.chase && before.open, `${id}: before the key the opening shot holds (camera ${before.cam}, chase ${before.chase}, card ${before.card})`);
    yaws.push(before.yaw);
    const helm = firstAt(after, (q) => q.hand > before.hand && q.rud < -0.01), cam = firstAt(after, (q) => q.chase && !q.cam && !q.open);
    check(helm != null && helm <= 1, `${id}: the helm answers the key within 2 frames (${fmt(helm)}; card ${after[0]?.card})`);
    check(cam != null && cam <= 1, `${id}: the opening yields: the follow camera's chase on, the opening ended by the hand (${fmt(cam)})`);
    const turn = dh(after[0].hd, after.at(-1).hd);
    check(turn < -1, `${id}: she turns to port with the key (${turn.toFixed(1)}° in ${((after.at(-1).t - after[0].t) / 1000).toFixed(1)} s)`);
    check(!errors.length, `${id}: no page errors (${errors.join(' | ').slice(0, 160) || 'none'})`);
  }
  check(yaws.every((y) => Math.abs(Math.abs(y) - 55) < 3), `the same opening framing at every shore start: the camera ${yaws.map((y) => y.toFixed(0)).join(', ')}° off the bow toward the shore`);
  {
    const { after } = await run('zephyr-cove', 'drag');
    const i = firstAt(after, (q) => q.chase && !q.cam);
    check(i != null && i <= 1, `zephyr-cove: a drag on the water yields the opening camera within 2 frames of its first move (${fmt(i)})`);
  }
  {
    const { before, after } = await run('sand-harbor', 'sheet');
    const i = firstAt(after, (q) => q.hand > before.hand && q.sheet != null && !q.open && q.chase);
    check(before.sheet == null && i != null && i <= 1,
      `sand-harbor: a sheet key is a hand on the main within 2 frames and ends the opening (${fmt(i)}; the crew's sheet before it: ${before.sheet == null})`);
  }
  {
    const { after, at } = await run('tahoe-city', 'camera');
    const i = firstAt(after, (q) => q.chase && !q.cam), v = firstAt(after, (q) => q.view > 0);
    // the dip's fade out runs on the frames' own time: dark on the first frame CAM_DIP.outS after the first one that heard the key (2 frames' slack)
    const dark = firstAt(after, (q) => q.t - after[0].t >= CAM_DIP.outS * 1000);
    const cutMs = v == null ? '-' : (after[v].t - at).toFixed(0);
    check(v != null && dark != null && v <= dark + 2,
      `tahoe-city: the camera key cuts to the next view when its dip is dark (the view from ${fmt(v)}, ${cutMs} ms after the key; the fade out's ${CAM_DIP.outS * 1000} ms over by ${fmt(dark)})`);
    check(i != null && v != null && i <= v + 1, `tahoe-city: the opening yields with the cut, by the first frame that fades in (${fmt(i)}; the view from ${fmt(v)})`);
  }
  {
    const { before, after, at } = await run('sand-harbor', 'arc', { phone: true });
    const i = firstAt(after, (q) => q.flat != null && !q.open), c = firstAt(after, (q) => q.chase && !q.cam), r = after.find((q) => q.rud > before.rud + 0.01);
    check(at != null && i != null && i <= 1, `a phone at sand-harbor: the steer arc is a hand on the helm within 2 frames and ends the opening (${fmt(i)})`);
    check(!!r && r.t - at < 250, `a phone at sand-harbor: the rudder follows the sweep (${r ? `${(r.t - at).toFixed(0)} ms` : 'never'} after the first touch, as the arc's angle builds)`);
    check(c != null && c <= 1, `a phone at sand-harbor: the opening camera yields to the finger (${fmt(c)})`);
  }
  for (const id of ['fannette', 'harbour', 'ski-run']) {
    const { before, after, errors } = await run(id, 'steer');
    const i = firstAt(after, (q) => q.hand > before.hand && q.rud < -0.01);
    check(i != null && i <= 1, `${id}: a steering key at 0.3 s moves the rudder within 2 frames (${fmt(i)})`);
    check(!errors.length, `${id}: no page errors (${errors.join(' | ').slice(0, 160) || 'none'})`);
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
