// The harbour start on the real page (docking phase 1: v2/sim/birthplace.js berth rows, v2/sim/seamanship.js berth, v2/ui/flat.js):
//   desktop, ?birth=harbour   she opens tied up alongside Lakeside Marina's north dock (within 0.6 m of the berth, on its heading), the lines on, the
//                             engine off, the sails down; a few seconds of a 6 m/s wind later she is still there; the − key (the first
//                             throttle touch) casts off: the lines go, "Lines off." on the skipper's row, the engine starts, she backs
//                             out of the slip; Start again's place (B.place with the start's berth) puts her back in the slip, tied
//   phone (flat controls)     the same start; the right ring is the throttle ring at once (no drawer first), a real tap on its foot
//                             casts off and steps astern
//   both                      no new on-screen element: the page's element count (the skipper's row's words aside) is an open-water
//                             start's, and the same tied up, under way and back in the slip; no page errors
// Run by `npm run test:pages:v2 -- dockStart` (LAKESHORE_BASE set), or node v2/tests/pages/dockStart.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const DESK = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const Q = 'mode=sail&hour=13&seed=1&once=0&noload=1&fv=1&hm=0&chatter=0&music=0&windspeed=6&winddir=100&speed=4';
const BERTH = { x: 12897.15, z: -552.81, headingDeg: 118.22 };   // src/waters/tahoe-emerald.json harbour row

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open(device, birth) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?${Q}&birth=${birth}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready && window.__velia.sea && window.__velia.m4?.ui && window.__velia.boat?.sim?.t > 1, null, { timeout: 240000, polling: 200 });
  return { ctx, page, errors };
}
const st = (page) => page.evaluate((b) => {
  const V = window.__velia, s = V.boat.sim.state, sea = V.sea;
  return { mode: sea.tackle.mode, berthed: sea.berthed, engine: sea.state.engine, lever: sea.engine.lever, furl: +(V.boat.sim.ctl.furl ?? 0), off: Math.hypot(s.x - b.x, s.z - b.z), turn: Math.abs(((s.heading * 180 / Math.PI - b.headingDeg) % 360 + 540) % 360 - 180), sog: s.sog, hint: V.m4.ui.hint?.el?.textContent ?? '', elements: [...document.querySelectorAll('body *')].filter((e) => !e.closest('.lk-hint')).length };   // the skipper's row's words aside (an existing surface)
}, BERTH);
const until = (page, fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);

try {
  // the open-water start's element count, the reference for "no new element"
  const ref = {};
  for (const [name, dev] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page } = await open(dev, 'ski-run');
    await page.waitForTimeout(5000);   // as long as the harbour page below waits (its piers, then 3 s)
    ref[name] = (await st(page)).elements;
    await ctx.close();
  }
  for (const [name, dev] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page, errors } = await open(dev, 'harbour');
    check(await until(page, () => window.__velia.sea.tackle.mode === 'docked', null, 60000), `${name}: made fast once the piers are in`);
    let s = await st(page);
    check(s.berthed && s.off < 0.6 && s.turn < 2, `${name}: she opens in the slip (${s.off.toFixed(2)} m, ${s.turn.toFixed(2)} deg off the berth)`);
    check(s.engine === 'off' && s.lever === 0 && s.furl >= 0.99, `${name}: the engine off, the lever at N, the sails down (${s.engine}, ${s.lever}, furl ${s.furl})`);
    await page.waitForTimeout(3000);   // 12 s of sim at ?speed=4 in a 6 m/s wind from astern
    s = await st(page);
    check(s.mode === 'docked' && s.off < 0.6 && s.sog < 0.5, `${name}: still tied up in a 6 m/s wind, riding on her lines (${s.off.toFixed(2)} m off, ${s.sog.toFixed(2)} m/s)`);
    const docked = s.elements;
    check(docked === ref[name], `${name}: no new on-screen element: ${docked} elements tied up, an open-water start (Off Ski Run) ${ref[name]}`);
    await page.evaluate(() => { const sea = window.__velia.sea, say = sea.hooks.say; window.__said = []; sea.hooks.say = (id, k, d) => { window.__said.push(id); return say?.(id, k, d); }; });
    if (name === 'desktop') {
      await page.mouse.click(640, 300);   // focus the page (a click on the water, not a control)
      await page.keyboard.press('Minus');
    } else {
      const ring = await page.evaluate(() => { const F = window.__velia.m4.ui.flat, el = F.el, sr = el.querySelector('.side.r'); return { motor: F.motor && sr.classList.contains('motor'), aria: el.querySelector('.ring.sheet').getAttribute('aria-label'), L: F.layout }; });
      check(ring.motor && /throttle/.test(ring.aria ?? ''), `phone: tied up, the right ring is the throttle ring at once (${JSON.stringify({ motor: ring.motor, aria: ring.aria })})`);
      // a real tap on the ring's foot (phoneButtons.page.mjs's convention: the ring's angle from its own side, screen y up)
      const P = ring.L.pr, M = ring.L.main, a = (M.a0 + 5) * Math.PI / 180;
      const [sx, sy] = await page.evaluate((q) => (window.__veliaTurn ? window.__veliaTurn.toScreen(q[0], q[1]) : q), [P.x + P.side * M.r * Math.cos(a), P.y - M.r * Math.sin(a)]);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 0 }] });
      await page.waitForTimeout(70);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    check(await until(page, () => window.__velia.sea.tackle.mode === 'free', null, 5000), `${name}: the first throttle touch lets the lines go`);
    s = await st(page);
    check(!s.berthed && ['cranking', 'running'].includes(s.engine) && s.lever < -0.1, `${name}: the engine starts, the lever astern (${s.engine}, ${s.lever})`);
    const said = await page.evaluate(() => window.__said.slice());
    check(said[0] === 'castOff', `${name}: the crew's "Lines off." said to the skipper's row (${said.join(', ')}; the row shows "${s.hint}")`);
    check(await until(page, (b) => { const q = window.__velia.boat.sim.state; return Math.hypot(q.x - b.x, q.z - b.z) > 3; }, BERTH, 30000), `${name}: she backs out of the slip`);
    const free = (await st(page)).elements;
    check(free === docked, `${name}: no element added or taken by the cast-off (${docked} tied up, ${free} under way)`);
    // Start again (the knockdown's card) and the pin's move place her with the start's berth: back in the slip, tied
    await page.evaluate(() => { const p = window.__velia.birthplaces.pose('harbour'); window.__velia.boat.sim.place({ x: p.x, z: p.z, headingDeg: p.headingDeg, speed: p.speed, berth: p.berth }); });
    s = await st(page);
    check(s.berthed && s.mode === 'docked' && s.off < 0.05 && s.engine === 'off', `${name}: a reset at the harbour is back in the slip, tied up (${JSON.stringify({ mode: s.mode, off: s.off, engine: s.engine })})`);
    check(s.elements === docked, `${name}: back in the slip, the same elements (${s.elements})`);
    check(errors.length === 0, `${name}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
