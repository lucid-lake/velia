// The marina's way out on the real page (v2/sim/sailOut.js; ?sailout=1: an automated browser leaves her in the slip otherwise):
//   desktop and phone, no input   after the arrival the pilot casts off and motors her out through the gap to open water; then the
//                                 sails up just outside the mouth, the engine off, under way, the player's (her own clock at ?speed=4); no new on-screen
//                                 element; the skipper's row carries the pilot's line while it runs; no page errors; the Boat view
//                                 the marina view in the basin, never nearer her than the guard, the crew drawn; the close chase once out
//   desktop, a steer key          the A key on the way out: the pilot lets go at once, the engine still running
//   back in the slip mid-way    Start again or the marina's pin while the pilot is on the way out: a fresh pilot casts off again
//   phone, a throttle tap         a real tap on the throttle ring while she backs out: the pilot lets go (the player has the lever)
//   a person's first sail         (no ?sailout: a real browser) the pilot's line while she goes out, the first sail's intro after it
//   the way home                  Sail here to the marina with a status line up: the pilot's own line still shows
//   the gennaker on a fresh start  flying at Fannette, then the marina pin, the first card's move or Start again: bagged and not drawn
//   already in                    tied up in the slip (no pilot), Sail here on Lakeside Marina: "She is already in." on the skipper's row, nothing moves
// Run by `npm run test:pages:v2 -- sailOut` (LAKESHORE_BASE set), or node v2/tests/pages/sailOut.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const DESK = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const Q = 'mode=sail&hour=13&seed=1&once=0&noload=1&fv=1&hm=0&chatter=0&music=0&tessie=0&birth=harbour&sailout=1&hand=1';
const ENTRANCE = [12886.7, -568.1];

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open(device, q = '') {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?${Q}${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready && window.__velia.sea && window.__velia.m4?.ui && window.__velia.sailOut, null, { timeout: 240000, polling: 200 });
  return { ctx, page, errors };
}
const st = (page) => page.evaluate((e) => {
  const V = window.__velia, P = V.sailOut(), s = V.boat.sim.state;
  return { state: P?.state ?? null, why: P?.why ?? null, engine: V.sea.state.engine, furl: +(s.furl ?? 1).toFixed(2), sog: +s.sog.toFixed(2), far: Math.hypot(s.x - e[0], s.z - e[1]), mode: V.sea.tackle.mode, hint: V.m4.ui.hint?.el?.textContent ?? '', elements: [...document.querySelectorAll('body *')].filter((el) => !el.closest('.lk-hint')).length };
}, ENTRANCE);
const camAt = (page) => page.evaluate(() => { const V = window.__velia, st = V.stats(), s = V.boat.sim.state, e = st.eye, hv = V.boat.sim.pose?.heave ?? 0; return { d: Math.hypot(e[0] - s.x, e[1] - hv, e[2] - s.z), flat: Math.hypot(e[0] - s.x, e[2] - s.z), hid: st.crew?.hidden ?? null, k: V.boat.sim.marinaK, fair: V.boat.sim.marinaView?.ok ?? null, basin: !!V.sea.inBasin }; });
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(() => true, () => false);

try {
  for (const [name, dev] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page, errors } = await open(dev, '&speed=4');
    check(await until(page, () => window.__velia.sea.tackle.mode === 'docked', null, 60000), `${name}: tied up in the slip once the piers are in`);
    await page.waitForTimeout(3000);   // the page's lazy surfaces built
    const before = (await st(page)).elements;
    check(await until(page, () => window.__velia.sailOut()?.running, null, 30000), `${name}: the pilot casts off by itself`);
    const hints = new Set();
    for (let i = 0; i < 40; i++) { const s = await st(page); if (s.hint) hints.add(s.hint); if (!s.state || s.state === 'astern' || s.state === 'turn') await page.waitForTimeout(250); else break; }
    check([...hints].some((h) => /Heading out to open water/.test(h)), `${name}: the pilot's line on the skipper's row (${[...hints].join(' | ')})`);
    check(await page.evaluate(() => window.__velia.calmStart()), `${name}: Tessie held quiet while the pilot runs`);
    // the Boat view on the way out (sim/camTilt.js BOAT_MARINA, CAM_GUARD): the far view's pose while she is in the basin, never nearer
    // her middle than the guard, the crew drawn every sample
    const cams = [];
    for (let i = 0; i < 900 && (await st(page)).state !== 'done'; i++) { cams.push(await camAt(page)); await page.waitForTimeout(200); }
    check((await st(page)).state === 'done', `${name}: on open water, the pilot done`);
    const nearest = Math.min(...cams.map((c) => c.d)), hidden = cams.filter((c) => c.hid === 'on board'), inB = cams.filter((c) => c.basin);
    check(nearest >= 10.2 && !hidden.length, `${name}: the eye never nearer her middle than ${nearest.toFixed(1)} m, the crew drawn throughout (${hidden.length} of ${cams.length} samples hidden)`);
    check(inB.length > 10 && inB.every((c) => c.k === 1 && c.d < 18 && c.fair), `${name}: in the basin the marina view, every sample, within 18 m of her (${inB.length}; farthest ${Math.max(...inB.map((c) => c.d)).toFixed(1)} m; ${inB.filter((c) => !c.fair).length} with no fair pick)`);
    check(await page.evaluate(() => window.__velia.calmStart()), `${name}: and still quiet just after the hand-over`);
    await page.waitForTimeout(3000);
    const s = await st(page), ce = await camAt(page);
    // Phone frames the full mast at 3.05 hull lengths plus follow lag. Keep it distinct from Far (3.95) and desktop Close (1.15).
    const close = dev === PHONE ? ce.flat > 26 && ce.flat < 35 : ce.flat < 16;
    check(ce.k === 0 && close, `${name}: out on the lake, the close chase again (${ce.flat.toFixed(1)} m off)`);
    check(s.far > 40 && s.engine === 'off' && s.furl < 0.1 && s.sog > 0.8 && s.mode === 'free', `${name}: sails up, the engine off, under way ${s.far.toFixed(0)} m out (${JSON.stringify({ engine: s.engine, furl: s.furl, sog: s.sog })})`);
    check(s.elements === before, `${name}: no new on-screen element (${s.elements}, ${before} tied up)`);
    if (name === 'desktop') check(await until(page, () => !window.__velia.calmStart(), null, 40000), 'desktop: the calm ends a minute (game time) after the hand-over: Tessie as before');
    check(errors.length === 0, `${name}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(DESK);
    check(await until(page, () => window.__velia.sailOut()?.state === 'out', null, 120000), 'desktop: the pilot on the way out');
    await page.mouse.click(640, 300);
    await page.keyboard.down('KeyA'); await page.waitForTimeout(300); await page.keyboard.up('KeyA');
    await page.waitForTimeout(300);
    const s = await st(page);
    check(s.state === 'taken' && s.why === 'hand' && s.engine === 'running', `desktop: the A key hands her over, the engine running (${JSON.stringify({ state: s.state, why: s.why, engine: s.engine })})`);
    const ca = await camAt(page);
    check(!ca.basin || ca.k === 1, `desktop: the camera stays far while she is still in the basin after the hand-over (${JSON.stringify({ basin: ca.basin, k: ca.k })})`);
    await ctx.close();
  }
  for (const [how, act] of [['Start again', () => window.__velia.knockdown.again()], ['the marina pin', () => window.__velia.birthplaces.moveTo('harbour')]]) {
    // back in the slip while the pilot is still on the way out: a fresh pilot casts off again (the old one used to read the move as
    // the player's hand and leave her tied up for good)
    const { ctx, page, errors } = await open(DESK, '&speed=4');
    check(await until(page, () => ['turn', 'out'].includes(window.__velia.sailOut()?.state), null, 120000), `${how}: the pilot on the way out`);
    await page.evaluate(() => { window.__p0 = window.__velia.sailOut(); });
    await page.evaluate(act);
    check(await until(page, () => window.__velia.sea.berthed, null, 10000), `${how}: back in the slip`);
    const fresh = await until(page, () => { const p = window.__velia.sailOut(); return !!p && p !== window.__p0 && p.running && p.state === 'astern'; }, null, 60000);
    const s = await st(page);
    check(fresh, `${how}: a fresh pilot casts off from the slip (${JSON.stringify({ state: s.state, why: s.why, mode: s.mode })})`);
    check(errors.length === 0, `${how}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(PHONE);
    check(await until(page, () => window.__velia.sailOut()?.state === 'astern', null, 120000), 'phone: the pilot backing her out');
    const ring = await page.evaluate(() => { const F = window.__velia.m4.ui.flat; return { L: F.layout }; });
    const P = ring.L.pr, M = ring.L.main, a = (M.a0 + 5) * Math.PI / 180;
    const [sx, sy] = await page.evaluate((q) => (window.__veliaTurn ? window.__veliaTurn.toScreen(q[0], q[1]) : q), [P.x + P.side * M.r * Math.cos(a), P.y - M.r * Math.sin(a)]);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 0 }] });
    await page.waitForTimeout(70);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    const s = await st(page);
    check(s.state === 'taken' && s.why === 'hand', `phone: a tap on the throttle ring hands her over (${JSON.stringify({ state: s.state, why: s.why })})`);
    await ctx.close();
  }
  {
    // the way home: Sail here to the marina from Off Ski Run with a status line up at that moment (a first find's, a gust's): the
    // pilot's one line still shows on the skipper's row (it used to wait 4 s behind the status line and drop)
    const ctx = await browser.newContext(DESK), page = await ctx.newPage();
    await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
    await page.goto(`${BASE}/?${Q.replace('birth=harbour', 'birth=ski-run')}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.ready && window.__velia.sea && window.__velia.m4?.ui?.hint && window.__velia.sailHomeStart, null, { timeout: 240000, polling: 200 });
    await page.waitForTimeout(3000);
    const r = await page.evaluate(() => { window.__velia.m4.ui.hint.flash('A status line', { secs: 6 }); return window.__velia.sailHomeStart(); });
    const line = /Bringing her in to her berth|Too much wind to bring her alongside/;
    let shown = '';
    for (let i = 0; i < 60 && !shown; i++) { await page.waitForTimeout(250); shown = await page.evaluate(() => { const h = window.__velia.m4.ui.hint; return h.current === 'note' ? h.el.textContent : ''; }); if (!line.test(shown)) shown = ''; }
    check(r.ok && !!shown, `home: the pilot's line shows after a status line (${JSON.stringify(r)}: "${shown}")`);
    await ctx.close();
  }
  {
    // already in: tied up in her slip (?sailout=0: no pilot), the chart's Sail here on Lakeside Marina answers "She is already in." on the
    // skipper's row and sets no mark (it used to say ok, put a NAV mark at the mouth and leave her tied up)
    const ctx = await browser.newContext(DESK), page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
    await page.goto(`${BASE}/?${Q.replace('sailout=1', 'sailout=0')}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.ready && window.__velia.sea && window.__velia.m4?.ui?.services && window.__velia.sailOut, null, { timeout: 240000, polling: 200 });
    check(await until(page, () => window.__velia.sea.tackle.mode === 'docked', null, 60000), 'already in: tied up in the slip');
    await page.waitForTimeout(3000);
    const r = await page.evaluate(() => { const ct = window.__velia.m4.ui.services.get('chartTarget'); return ct.sailHere({ x: 12886.7, z: -568.1, name: 'Lakeside Marina' }); });
    let shown = '';
    for (let i = 0; i < 20 && !shown; i++) { await page.waitForTimeout(250); shown = await page.evaluate(() => window.__velia.m4.ui.hint.el?.textContent ?? ''); if (!/She is already in/.test(shown)) shown = ''; }
    await page.waitForTimeout(3000);
    const s = await st(page);
    check(!r.ok && r.text === 'She is already in.' && !!shown && s.mode === 'docked' && s.sog < 0.05 && errors.length === 0, `already in: "She is already in." on the row, still tied up, not moving (${JSON.stringify({ r, shown, mode: s.mode })})`);
    await ctx.close();
  }
  {
    // a person's first visit, as firstSail.page.mjs seeds it, with the marina picked (?birth=harbour): the pilot runs without the flag; its line first, the intro after it
    const ctx = await browser.newContext(DESK), page = await ctx.newPage();
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, profile: 'new', crewTrim: true, pilot: true, shoalAssist: true, autoReef: true, hints: true, words: 'both', proMode: false, introShown: false, goalDone: false, proOffered: true, cruiseOffered: false })); localStorage.setItem('lakeshore.calm.v1', '{"told":true}'); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } });
    await page.goto(`${BASE}/?mode=sail&hour=13&seed=1&attract=0&arrival=0&tessie=0&speed=4&birth=harbour`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.firstSail && window.__velia.m4.front && window.__velia.sailOut, null, { timeout: 240000, polling: 200 });
    await page.waitForTimeout(1500);
    await pickMode(page, 'sail');
    check(await until(page, () => window.__velia.sailOut()?.running, null, 60000), 'person: the pilot runs on a first visit (no flag)');
    const seen = [];
    for (let i = 0; i < 400; i++) {
      const s = await st(page);
      if (s.hint && seen[seen.length - 1] !== s.hint) seen.push(s.hint);
      if (s.state === 'done' && seen.length > 1 && i > 8) break;
      await page.waitForTimeout(500);
    }
    const iPilot = seen.findIndex((h) => /Heading out to open water/.test(h)), iIntro = seen.findIndex((h) => /Steer with A and D|Drag the wheel to steer/.test(h));
    check(iPilot === 0 && iIntro > iPilot, `person: the pilot's line first, then the first sail's intro (${seen.join(' | ')})`);
    await ctx.close();
  }
  // the gennaker flying at another birthplace, then a fresh start: the slip (the marina's pin, the first card's instant move) or Start
  // again: the sail in its bag in the physics and in the drawing (the renderer's reused drawn pose kept the flying sail drawn in the slip)
  const gkSt = (page) => page.evaluate(() => { const V = window.__velia; return { up: V.boat.sim.gennakerUp, gk: !!V.boat.state.gk, drawn: V.boat.render.stats.gennaker, berthed: !!V.sea.berthed }; });
  for (const [how, act, slip] of [['the marina pin', () => window.__velia.birthplaces.moveTo('harbour'), true], ['the first card\'s move', () => window.__velia.birthplaces.moveTo('harbour', { instant: true }), true], ['Start again', () => window.__velia.knockdown.again(), false]]) {
    const ctx = await browser.newContext(DESK), page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
    await page.goto(`${BASE}/?${Q.replace('birth=harbour', 'birth=fannette')}&gennaker=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.ready && window.__velia.sea && window.__velia.birthplaces && window.__velia.boat?.render, null, { timeout: 240000, polling: 200 });
    await page.waitForTimeout(1500);
    const a = await gkSt(page);
    check(a.up && a.drawn, `gennaker, ${how}: flying and drawn before (${JSON.stringify(a)})`);
    await page.evaluate(act);
    await page.waitForTimeout(1500);   // the veil's 0.8 s and a few frames
    const b = await gkSt(page);
    check(!b.up && !b.gk && !b.drawn && (!slip || b.berthed), `gennaker, ${how}: in its bag after, physics and drawing${slip ? ', tied up in the slip' : ''} (${JSON.stringify(b)})`);
    check(errors.length === 0, `gennaker, ${how}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
