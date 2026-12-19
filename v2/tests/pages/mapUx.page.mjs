// The map's cursor reading, edge pan, layers, wake and the water's card on the real v2 page (owner go 2026-11-18), 1280 × 720, a mouse,
// then a phone at 844 × 390:
//   cursor    the system crosshair is the map's pointer (no grab hand at rest), the hand only while a drag holds it; no drawn crosshair:
//             the reading sits beside the pointer with no lag, and reads a point within 22 px
//   edge      the map moves while the mouse rests at its edge (edgePan.js): the panel always open at 300 px; a hand crossing the west
//             band to the panel moves nothing; none over the layers switch; the right edge moves it east with a chevron cursor; resting in the
//             west band (just right of the panel) moves it west; the phone has none
//   wake      a short sail leaves a wake; Setup has no wake row (no forget); seeded voyages: only the last 3 are kept and drawn
//             (newest full, then 60 %, 30 %); the keep rule itself is a node test
//   layers    round icon buttons top the + / − column (their size and style, each tinted to land or water under it): the choices a
//             radiogroup, the arrows move, Enter picks, Esc clears; no bar over the map; a hover or focus label names each, a tap flashes it
//   where to  the switch's choices are Birthplaces · Anchorages; a choice shows its kind alone (a lit point too: the anchorage she is in) and opens the nearest
//             card, Sail here first; a second tap the next nearest, never the card open now; the card's close restores; the wake needs no chip
//   water     a click on open water opens its card (Sail here, Plan route) and the menu stays open; Sail here sets Sail's
//             mark and NAV sails to it; Plan route and Make this the destination draw the route: numbered pins, each leg's label on the map, the pill's totals,
//             no list in the menu card; a pin's card removes its stop; Space on the pill's focused Sail route sails it (the map keeps its
//             keys off the pill); the pill's Clear clears it; on land both refuse
//   full      the map's Full screen button over + and − (the top bar's Full toggle, one shared state): enters, follows the top bar and Esc, hidden without the API
//   phone     the same switch (44 px wide) in the same place; a choice works
// Every page runs on the test clock (lib/harness.mjs), the chart's own loop (its glides, the edge pan) on the same frames. A wait is
// test time and at least as much wall time (pause: CSS and the flashes' timers). A sim-paced wait (the short sail, NAV) is bounded in
// test time. Frame times are reported, not gated (budget); the far ground is counted in frames.
// Run by `npm run test:pages:v2 -- mapUx`, or node v2/tests/pages/mapUx.page.mjs --base http://127.0.0.1:<port> [--shots <dir>]
import { pickMode } from './pick.mjs';
import { mkdirSync } from 'node:fs';
import { harness, SEEN } from './lib/harness.mjs';

const argv = process.argv.slice(2);
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const h = await harness();
const { check } = h;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'mode=sail&hour=15&seed=1&attract=0&chartground=webp&arrival=0&hand=1';   // hand=1: the crew leaves the sheets, so the boat sits still and no live voyage joins the wake
const T = new WeakMap();   // page → its harness page
const wait = (page, ms) => T.get(page).pause(ms);
// a page wait on the test clock: pred holds within `within` s of test time (the sim) and the step's wall budget (loads)
const until = (page, what, pred, arg = null, within = 30) => T.get(page).until(pred, arg, { what, within });
// the pointer moved in steps with a test frame after each, as a hand moves over a running display (the chart's loop, and its edge
// pan's arming, step on the test frames: a move with no frame between its steps would reach the chart as one jump)
const mouseAt = new WeakMap();
const glideMouse = async (page, x, y, steps = 1) => {
  const [x0, y0] = mouseAt.get(page) ?? [x, y];
  for (let i = 1; i <= steps; i++) { await page.mouse.move(x0 + ((x - x0) * i) / steps, y0 + ((y - y0) * i) / steps); await T.get(page).sailFor(1 / 30); }
  mouseAt.set(page, [x, y]);
};
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

// ready: the home card, built, and the cold load's hold lifted (ui/loadWords.js: the card stays hidden under the still, the facts
// and a phone's advice until the card's layout is there; a tap before it lifts lands on nothing)
const HOME = () => window.__veliaLoading?.state === 'home' && !!window.__velia.m4?.ui?.services.get('mapScreen') && document.getElementById('lk-load').dataset.build !== 'wait' && !document.documentElement.hasAttribute('data-lk-hold');
async function open({ viewport: { width, height }, ...context }, q = Q, init = null) {
  const t = await h.boot({ viewport: [width, height], context, person: true, settings: { ...SEEN, mapHintSeen: true }, init: init ? [[init]] : [], query: q, ready: HOME, warm: 0 });
  T.set(t.page, t);
  await wait(t.page, 1500);
  return { ctx: t.ctx, page: t.page, errors: t.errors, t };
}
const lc = (page) => page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return { ...c.state, ux: c.ux ? { layers: c.ux.layers, snapped: c.ux.snapped, cursor: c.ux.cursor } : null }; });
const cursorCss = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.lk-livechart > canvas')).cursor);
const toClient = (page, x, z) => page.evaluate(([a, b]) => window.__velia.m4.ui.services.get('liveChart').toClient(a, b), [x, z]);
// a spot on the chart in view, in the free area, with depth in [lo, hi] m, nearest dist m from the boat on the first bearing that has one
const spot = (page, { lo = 6, hi = 1e9, dist = 260, from = null, avoid = [], wp = false } = {}) => page.evaluate(([lo, hi, dist, from, avoid, wp]) => {
  const ct = window.__velia.m4.ui.services.get('chartTarget'), c = window.__velia.m4.ui.services.get('liveChart'), b = from ?? window.__velia.boat.state, st = c.state;
  for (const r of [dist, dist * 0.7, dist * 1.4, dist * 0.45, dist * 2]) for (let k = 0; k < 72; k++) {
    const a = (k / 72) * Math.PI * 2, x = b.x + Math.sin(a) * r, z = b.z - Math.cos(a) * r, d = ct.depth(x, z), q = c.toClient(x, z);
    if (!(d >= lo && d <= hi)) continue;
    if (q.x < st.insets.left + 60 || q.x > st.w - 90 || q.y < 80 || q.y > st.h - 90) continue;
    if (avoid.some((p) => Math.hypot(p.x - x, p.z - z) < 120)) continue;
    if (st.pois.some((p) => Math.hypot(p.px - q.x, p.py - q.y) < 40)) continue;
    if (wp && ct.canWaypoint({ x, z }) === false) continue;   // a waypoint the navigator takes (clear of the shore, a way there)
    return { x, z, d };
  }
  return null;
}, [lo, hi, dist, from, avoid, wp]);
const clickAt = async (page, p) => { if ((await lc(page)).card) { await page.keyboard.press('Escape'); await wait(page, 200); } const q = await toClient(page, p.x, p.z); await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.up(); await wait(page, 650); };
const cardState = (page) => lc(page).then((s) => s.card);
const menuOpen = (page) => page.evaluate(() => window.__veliaLoading.state === 'menu' && !document.getElementById('lk-load').hasAttribute('data-off'));
const openMenu = async (page) => {
  await page.evaluate(() => { const t = window.__velia.m4.ui.chart.chart.toggle; t.shown = true; t.pin(); });   // the chart dial's pin (no N key on v2)
  await until(page, 'the menu\'s chart open', () => { const l = window.__velia.m4.ui.services.get('liveChart'); return l?.shown && l.state.mode === 'play'; });
  await wait(page, 900);
};
const closeMenu = async (page) => { await page.evaluate(() => window.__velia.m4.ui.services.get('menu')?.close?.()); await h.maybe(until(page, 'the menu closed', () => window.__veliaLoading.state === 'gone', null, 15), 'the menu closed'); await wait(page, 400); };
// the layers switch (one vertical switch over + and −): a tap on a choice; Esc clears the card (the switch's own Esc only with focus on it)
const pick = async (page, id) => { await page.click(`.lk-livechart .lkc-lsw button[data-layer=${id}]`); };
const escCard = async (page) => { await page.evaluate(() => document.querySelector('.lk-livechart')?.focus()); for (let i = 0; i < 3 && (await lc(page)).card; i++) { await page.keyboard.press('Escape'); await wait(page, 200); } };
const auto = async (page) => { const r = await page.evaluate(() => { const h = window.__velia.m4.ui.services.get('apHud'), k = h.buttons.key.getBoundingClientRect(), G = h.geometry; return { x: k.x + k.width / 2 + G.ri + G.moon / 2, y: k.y + k.height / 2 }; }); await page.mouse.click(r.x, r.y); };

// ---------------- desktop ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
  // the entrance: the system crosshair is the pointer; the reading sits beside it at once (no drawn crosshair, no lag)
  check(await page.evaluate(() => !!document.querySelector('.lk-livechart .lkc-ctl > .lkc-lsw:first-child[role=radiogroup]') && !document.querySelector('.lk-livechart .lkc-layers, .lk-livechart .lkc-lyb') && !!document.querySelector('.lk-livechart .lkc-rd') && !document.querySelector('.lk-livechart .lkc-xh')), 'entrance: one vertical layers switch tops the + / − column (no bar over the map, no popover) and the cursor reading is on; no drawn crosshair');
  {   // the usage line stays: on screen, full ink, the same words after zooming, dragging and a long wait; never marked seen
    const hv = () => page.evaluate(() => { const h = document.querySelector('.lk-livechart .lkc-hint'), cs = getComputedStyle(h); return { t: h.textContent, on: h.hasAttribute('data-on'), op: cs.opacity, tr: cs.transitionDuration }; });
    const h0 = await hv();
    check(h0.t === 'Scroll to zoom · drag or W A S D to move' && h0.on && h0.op === '1', `usage line: shown at once, full ink (${JSON.stringify(h0)})`);
    await page.mouse.move(640, 360); await page.mouse.wheel(0, -300); await page.mouse.down(); await page.mouse.move(600, 340, { steps: 4 }); await page.mouse.up(); await wait(page, 5000);
    const h1 = await hv();
    check(h1.t === h0.t && h1.on && h1.op === '1', `usage line: still there after a zoom, a drag and 5 s (${JSON.stringify(h1)})`);
  }
  {   // the switch: round buttons in the + / − family (same size, ring, glass, shadow), each its icon (no words on them), evenly stacked over +; each tinted
    const g = await page.evaluate(() => { const l = document.querySelector('.lk-livechart .lkc-lsw'), z = document.querySelector('.lk-livechart .lkc-zb'), zr = z.getBoundingClientRect(), zs = getComputedStyle(z);
      const bs = [...l.querySelectorAll('button')].filter((x) => x.offsetHeight > 0), rs = bs.map((x) => x.getBoundingClientRect()), cs = bs.map((x) => getComputedStyle(x));
      const gaps = rs.slice(1).map((r, i) => +(r.y - rs[i].bottom).toFixed(1));
      return { n: bs.length, sizes: rs.map((r) => `${r.width}x${r.height}`), zw: zr.width, dx: Math.max(...rs.map((r) => Math.abs((r.x + r.width / 2) - (zr.x + zr.width / 2)))),
        family: cs.every((c) => c.borderRadius === zs.borderRadius && c.boxShadow.includes('10px') && c.borderTopWidth === zs.borderTopWidth), gaps, toZoom: +(zr.y - rs.at(-1).bottom).toFixed(1),
        icons: bs.every((x) => x.querySelector('svg') && !x.textContent.trim()), names: bs.map((x) => `${x.getAttribute('role') ?? ''}:${x.getAttribute('aria-label')}`), titles: bs.filter((x) => x.title).length,
        radios: bs.filter((x) => x.dataset.layer).map((x) => x.getAttribute('aria-checked')).join(), under: [...document.querySelectorAll('.lk-livechart .lkc-ctl button')].filter((x) => x.offsetHeight > 0).map((x) => x.dataset.under) }; });
    check(g.n === 7 && g.sizes.every((q) => q === `${g.zw}x${g.zw}`) && g.dx < 0.5 && g.family && g.gaps.every((x) => x === g.gaps[0]) && g.toZoom >= g.gaps[0] && g.toZoom <= 16 && g.icons && g.titles === 0
      && g.names.join() === 'radio:Starts,radio:Anchorages,:Depth,:Marks,:Wind,:Services,:Full screen' && g.radios === 'false,false' && g.under.every((u) => u === 'water' || u === 'land'),
      `layers: six round icon buttons and Full screen last the zoom buttons' size and style, evenly stacked over +, named for screen readers, every one tinted (${JSON.stringify(g)})`);
  }
  {   // Depth and Marks: two toggle rows under the two choices, both on, each a real toggle that hides its layer; the choice is remembered
    const rows = () => page.evaluate(() => { const bs = [...document.querySelectorAll('.lk-livechart .lkc-lsw [data-sailor]')]; return { names: bs.map((b) => `${b.getAttribute('aria-label')}:${b.getAttribute('aria-pressed')}`), shown: bs.every((b) => b.offsetHeight > 20 && !b.closest('[hidden]')), stored: localStorage.getItem('lakeshore.chartLayers') }; });
    const r0 = await rows();
    const tw = await page.evaluate(() => [...document.querySelectorAll('.lk-livechart .lkc-lsw button')].map((b) => b.getAttribute('aria-label')).join(' · '));
    check(tw === 'Starts · Anchorages · Depth · Marks · Wind · Services · Full screen', `the layer buttons, in order: ${tw}`);
    check(r0.names.join() === 'Depth:true,Marks:true,Wind:true,Services:false' && r0.shown, `sailor rows: Depth and Marks on, Wind on, Services off by default, in the same vertical switch (${JSON.stringify(r0)})`);
    await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 1000, z: -900 }, mpp: 3, animate: false }));
    await until(page, 'the sailor layer loaded', () => window.__velia.m4.ui.services.get('liveChart').stats().sailor.loaded);
    await wait(page, 600);
    const work = () => page.evaluate(() => { const s = window.__velia.m4.ui.services.get('liveChart').stats(); return { w: s.sailor.work, layers: s.sailor.layers, gd: s.groundDraws }; });
    const a = await work();
    check(a.w && a.w.segments > 500 && a.w.stamps > 5 && a.layers.depth && a.layers.marks, `sailor rows: both layers drew into the ground (${JSON.stringify(a)})`);
    await page.click('.lk-livechart .lkc-lsw [data-sailor=marks]'); await wait(page, 500);
    const b = await work(), rb = await rows();
    check(rb.names.join() === 'Depth:true,Marks:false,Wind:true,Services:false' && b.gd > a.gd && b.w.stamps === 0 && b.w.segments > 0 && JSON.parse(rb.stored).marks === false, `sailor rows: Marks off hides the marks and keeps the contours; remembered (${JSON.stringify([b, rb])})`);
    await page.click('.lk-livechart .lkc-lsw [data-sailor=depth]'); await wait(page, 500);
    const c = await work();
    check(c.w.segments === 0 && c.w.stamps === 0 && c.layers.depth === false, `sailor rows: both off draw nothing (${JSON.stringify(c)})`);
    await page.click('.lk-livechart .lkc-lsw [data-sailor=depth]'); await page.click('.lk-livechart .lkc-lsw [data-sailor=marks]'); await wait(page, 500);
    const d = await work();
    check(d.w.segments > 500 && d.w.stamps > 5, 'sailor rows: both back on');
  }
  {   // the hover label: resting on a button shows its name and state on a pill to its left (centred on it, clear of every control), a 150 ms fade; a click updates it; leaving hides it
    const tipAt = (sel) => page.evaluate((q) => { const t = document.querySelector('.lk-livechart .lkc-tip'), b = document.querySelector(q), tr = t.getBoundingClientRect(), br = b.getBoundingClientRect(), cs = getComputedStyle(t);
      const ctl = [...document.querySelectorAll('.lk-livechart .lkc-ctl button')].filter((x) => x.offsetHeight > 0).map((x) => x.getBoundingClientRect());
      return { words: window.__velia.m4.ui.services.get('liveChart').ux.tip, op: cs.opacity, fade: cs.transitionDuration, dy: Math.abs((tr.top + tr.height / 2) - (br.top + br.height / 2)), left: tr.right <= br.left - 6,
        clear: ctl.every((r) => tr.right <= r.left || tr.left >= r.right || tr.bottom <= r.top || tr.top >= r.bottom), hidden: t.getAttribute('aria-hidden') }; }, sel);
    const D = '.lk-livechart .lkc-lsw [data-sailor=depth]';
    const r = await page.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, D);
    await page.mouse.move(r.x - 120, r.y); await page.mouse.move(r.x, r.y, { steps: 3 }); await wait(page, 300);
    const t0 = await tipAt(D);
    check(t0.words === 'Depth · on' && t0.op === '1' && /^0\.15s/.test(t0.fade) && t0.dy < 1 && t0.left && t0.clear && t0.hidden === 'true', `hover label: "Depth · on" to the left of the button, centred on it, clear of the controls, 150 ms fade (${JSON.stringify(t0)})`);
    await page.mouse.down(); await page.mouse.up(); await wait(page, 200);
    const t1 = await tipAt(D);
    check(t1.words === 'Depth · off' && t1.op === '1', `hover label: a click turns Depth off and the label says so (${JSON.stringify(t1)})`);
    await page.mouse.down(); await page.mouse.up(); await wait(page, 200);
    await page.mouse.move(r.x - 300, r.y + 40, { steps: 3 }); await wait(page, 300);
    const t2 = await tipAt(D);
    check(t2.words === null && t2.op === '0', `hover label: gone when the pointer leaves (${JSON.stringify(t2)})`);
  }
  {   // Wind: on by default, the streaks run over the water (at most the desktop's 300) and the four buoys carry arrows; off, nothing runs and it is remembered; on again, they run
    const wst = () => page.evaluate(() => { const s = window.__velia.m4.ui.services.get('liveChart').stats(); return { w: s.wind, st: s.stations, layers: s.sailor.layers, stored: localStorage.getItem('lakeshore.chartLayers') }; });
    await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 5200, z: -19500 }, mpp: 20, animate: false }));
    await wait(page, 2500);
    const w1 = await wst();
    check(w1.w.running && w1.w.count > 40 && w1.w.count <= 300 && w1.w.drawn > 30 && w1.w.frames > 30 && w1.layers.wind === true, `wind: on by default, streaks run (${JSON.stringify(w1.w)})`);
    check(w1.w.streakMs.mean < 3 && w1.w.windSampleMs.max < 40 && w1.st >= 4, `wind: the streaks cost ${w1.w.streakMs.mean} ms a frame (max ${w1.w.streakMs.max}), a grid slice at most ${w1.w.windSampleMs.max} ms, ${w1.st} stations drawn`);
    {   // the streaks keep clear of the drawn names: no streak pixel inside a shown name's box
      const m = await page.evaluate(() => { const c = document.querySelector('.lk-livechart .lkc-wind'), g = c.getContext('2d'), k = c.width / c.clientWidth, st = window.__velia.m4.ui.services.get('liveChart').state;
        let boxes = 0, ink = 0, streaks = 0;
        for (const l of st.labels) { if (!l.shown || l.alpha < 0.9 || l.angle || !(l.w > 8)) continue; const x0 = l.align === 'left' ? l.x : l.align === 'right' ? l.x - l.w : l.x - l.w / 2, y0 = l.y - l.h / 2;
          const d = g.getImageData(Math.max(0, Math.round((x0 + 2) * k)), Math.max(0, Math.round((y0 + 2) * k)), Math.max(1, Math.round((l.w - 4) * k)), Math.max(1, Math.round((l.h - 4) * k))).data; boxes++; for (let i = 3; i < d.length; i += 4) if (d[i]) ink++; }
        const all = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < all.length; i += 4) if (all[i]) streaks++;
        return { boxes, ink, streaks, masked: window.__velia.m4.ui.services.get('liveChart').stats().wind.masked }; });
      check(m.boxes > 0 && m.ink === 0 && m.streaks > 500 && m.masked >= m.boxes, `wind: no streak inside any of ${m.boxes} drawn names (${JSON.stringify(m)})`);
    }
    await shot(page, 'wind-on');
    await page.click('.lk-livechart .lkc-lsw [data-sailor=wind]'); await wait(page, 600);
    const w2 = await wst(); await wait(page, 500); const w3 = await wst();
    check(w2.w.running === false && w3.w.frames === w2.w.frames && w3.layers.wind === false && JSON.parse(w3.stored).wind === false, 'wind: off, the loop and the frames stop, and off is remembered');
    await page.click('.lk-livechart .lkc-lsw [data-sailor=wind]'); await wait(page, 1500);
    const w4 = await wst();
    check(w4.w.running && w4.w.frames > 0 && w4.layers.wind === true, `wind: on again, the streaks run (${JSON.stringify({ running: w4.w.running, frames: w4.w.frames })})`);
  }
  {   // Services: off by default, its round button last in the column with its icon and label; on, South Lake's sites draw (a mark each, a
      // fuel dock's pump beside it up close) and their names stand clear of every other name and pin; remembered; off again, gone (the reload is the wake's, below)
    const SV = '.lk-livechart .lkc-lsw [data-sailor=services]';
    const svState = () => page.evaluate(() => { const st = window.__velia.m4.ui.services.get('liveChart').state;
      const box = (l) => { const x0 = l.align === 'left' ? l.x : l.align === 'right' ? l.x - l.w : l.x - l.w / 2; return [x0, l.y - l.h / 2, x0 + l.w, l.y + l.h / 2]; };
      const shown = st.labels.filter((l) => l.shown && l.alpha > 0.5 && Number.isFinite(l.x) && !l.angle && l.w), sv = shown.filter((l) => l.id.startsWith('n-sv-')), other = shown.filter((l) => !l.id.startsWith('n-sv-'));
      const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
      const pins = st.pois.filter((p) => p.kind === 'birthplace' || p.kind === 'buoy').map((p) => [p.px - 6, p.py - 6, p.px + 6, p.py + 6]);
      return { pois: st.pois.filter((p) => p.kind === 'service').map((p) => p.id), names: sv.map((l) => l.id), clashes: sv.flatMap((l) => [...other.filter((o) => hit(box(l), box(o))).map((o) => `${l.id}/${o.id}`), ...pins.filter((q) => hit(box(l), q)).map(() => `${l.id}/pin`)]),
        stored: localStorage.getItem('lakeshore.chartLayers'), pressed: document.querySelector('.lk-livechart .lkc-lsw [data-sailor=services]').getAttribute('aria-pressed') }; });
    const btn = await page.evaluate((q) => { const b = document.querySelector(q), r = b.getBoundingClientRect(), all = [...document.querySelectorAll('.lk-livechart .lkc-lsw button:not([data-full])')].filter((x) => x.offsetHeight > 0);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, last: all.at(-1) === b, svg: !!b.querySelector('svg path'), words: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') }; }, SV);
    check(btn.last && btn.svg && btn.words === '' && btn.pressed === 'false', `services: the last round button, an icon and no words, off by default (${JSON.stringify(btn)})`);
    await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 11000, z: 300 }, mpp: 2.2, animate: false })); await wait(page, 600);
    const off = await svState();
    check(off.pois.length === 0 && off.names.length === 0, `services: off, no site is drawn (${JSON.stringify(off.pois)})`);
    await page.mouse.move(btn.x - 120, btn.y); await page.mouse.move(btn.x, btn.y, { steps: 3 }); await wait(page, 300);
    const tip = await page.evaluate(() => { const t = document.querySelector('.lk-livechart .lkc-tip'); return { words: window.__velia.m4.ui.services.get('liveChart').ux.tip, name: t.querySelector('b').textContent, caps: getComputedStyle(t.querySelector('b')).fontVariantCaps, d: t.querySelector('.d').textContent, st: t.querySelector('i').textContent, op: getComputedStyle(t).opacity }; });
    check(tip.words === 'Services · off' && tip.caps === 'small-caps' && tip.d === 'marinas, fuel and ramps' && tip.st === 'off' && tip.op === '1', `services: the hover label "SERVICES — marinas, fuel and ramps · off" in the chart's small caps (${JSON.stringify(tip)})`);
    await shot(page, 'services-label');
    await page.mouse.down(); await page.mouse.up(); await wait(page, 700);
    const on = await svState(), tipOn = await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').ux.tip);
    check(on.pressed === 'true' && tipOn === 'Services · on' && JSON.parse(on.stored).services === true, `services: a click turns it on, the label says so, it is remembered (${on.stored})`);
    check(['sv-timber-cove', 'sv-ski-run', 'sv-el-dorado'].every((id) => on.pois.includes(id)) && on.names.length >= 1 && on.names.every((n) => on.pois.includes(n.slice(2))), `services: South Lake's sites drawn, those with room named (${on.pois.join()} | ${on.names.join()})`);
    check(on.clashes.length === 0, `services: no site's name over another name, a pin or a buoy (${on.clashes.join(' ')})`);
    await page.mouse.move(700, 400); await wait(page, 300);
    await shot(page, 'services-south-lake');
    await page.click(SV); await wait(page, 500);
    await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 11000, z: 300 }, mpp: 2.2, animate: false })); await wait(page, 500);
    const gone = await svState();
    check(gone.pressed === 'false' && gone.pois.length === 0 && JSON.parse(gone.stored).services === false, 'services: off again, every site goes and off is remembered');
  }
  {   // the map pans within the data: at the zooms narrower than the extent D moves the centre east; a held key stops at the data's edge, never past it; the widest zoom fills the view
    const lcv = () => page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'), el = document.querySelector('.lk-livechart'); return { ...c.state.view, w: el.clientWidth, h: el.clientHeight, pw: window.__velia.m4.ui.services.get('mapScreen').panelWidth() }; });
    const edges = (v) => ({ west: v.cx + (v.pw - v.w / 2) * v.mpp, east: v.cx + (v.w / 2) * v.mpp, north: v.cz - (v.h / 2) * v.mpp, south: v.cz + (v.h / 2) * v.mpp });
    const E = { x0: -6800, z0: -35200, x1: 16000, z1: 7100 };   // the data's extent (ground.js EXTENT.box)
    for (const mpp of [12, 6]) {
      await page.evaluate((m) => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 3000, z: -9000 }, mpp: m, animate: false }), mpp);
      await page.mouse.move(700, 400); await wait(page, 300);
      const a = await lcv();
      await page.keyboard.down('KeyD'); await wait(page, 500); await page.keyboard.up('KeyD'); await wait(page, 100);
      const b = await lcv();
      check(b.cx > a.cx + 50, `pan: holding D 0.5 s at ${a.mpp.toFixed(1)} m/px moves the centre east (${a.cx.toFixed(0)} to ${b.cx.toFixed(0)})`);
    }
    await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 3000, z: -30000 }, mpp: 6, animate: false }));
    await page.keyboard.down('KeyW'); await wait(page, 4000); await page.keyboard.up('KeyW'); await wait(page, 100);
    const north = edges(await lcv());
    check(Math.abs(north.north - E.z0) < 2, `pan: held W stops with the north edge of the view at the drawn ground's edge (${north.north.toFixed(0)} of ${E.z0})`);
    for (const [key, to] of [['KeyW', 'north'], ['KeyS', 'south']]) {   // the widest zoom is the whole lake: the extent's height fills the view, so no key moves it north or south, and no paper shows
      await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 4600, z: -14000 }, mpp: 1000, animate: false }));
      await page.keyboard.down(key); await wait(page, 1500); await page.keyboard.up(key); await wait(page, 100);
      const wide = await lcv(), we = edges(wide);
      check(Math.abs(we.north - E.z0) < 2 && Math.abs(we.south - E.z1) < 2, `widest zoom after ${key}: the whole lake stays in view, no paper ${to} (${wide.mpp.toFixed(1)} m/px, ${we.north.toFixed(0)}..${we.south.toFixed(0)} of ${E.z0}..${E.z1})`);
    }
  }
  {   // the keys: a radiogroup, one tab stop; the arrows move, Enter picks, Esc clears (the start screen stays)
    await page.focus('.lk-livechart .lkc-lsw button[data-layer=birthplaces]');
    await page.keyboard.press('ArrowDown'); await wait(page, 100);
    const k0 = await page.evaluate(() => ({ focus: document.activeElement?.dataset?.layer, tabs: [...document.querySelectorAll('.lk-livechart .lkc-lsw button')].map((b) => b.tabIndex), tip: window.__velia.m4.ui.services.get('liveChart').ux.tip }));
    check(k0.tip === 'Anchorages · off', `keys: the label follows keyboard focus (${k0.tip})`);
    await page.keyboard.press('Enter'); await wait(page, 700);
    const k1 = await page.evaluate(() => ({ checked: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[aria-checked=true]')].map((b) => b.dataset.layer), on: document.querySelector('.lk-livechart .lkc-lsw').hasAttribute('data-on'), layers: window.__velia.m4.ui.services.get('liveChart').ux.layers }));
    await page.keyboard.press('Escape'); await wait(page, 300);
    const k2 = await page.evaluate(() => ({ card: window.__velia.m4.ui.services.get('liveChart').state.card, checked: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[aria-checked=true]')].length, layers: window.__velia.m4.ui.services.get('liveChart').ux.layers.length, menu: window.__veliaLoading.state }));
    check(k0.focus === 'anchorages' && k1.checked.join() === 'anchorages' && k1.on && k1.layers.join() === 'anchorages' && k2.card === null && k2.checked === 0 && k2.layers === 2 && k2.menu === 'home', `keys: arrows move (${JSON.stringify(k0)}), Enter picks Anchorages (${JSON.stringify(k1)}), Esc clears to the normal view and closes its card, the screen stays (${JSON.stringify(k2)})`);
    if ((await lc(page)).card) await escCard(page);
  }
  check(await cursorCss(page) === 'crosshair', `cursor: the crosshair at rest, no grab hand (${await cursorCss(page)})`);
  await page.mouse.move(900, 300); await page.mouse.move(940, 340, { steps: 4 }); await wait(page, 120);
  let s = await lc(page);
  check(s.ux.cursor && Math.hypot(s.ux.cursor.x - 940, s.ux.cursor.y - 340) < 1.5 && s.ux.cursor.lines.length === 1 && /′ N/.test(s.ux.cursor.lines[0]), `reading: at the pointer at once, the position alone at the entrance (${JSON.stringify(s.ux.cursor)})`);
  await shot(page, '01-entrance-reading-latlong');

  // the edge pan at the entrance (the panel always open, 300 px): a hand crossing the west band to the panel moves nothing
  check(s.edge?.on === true, `edge: on for a desktop mouse (${JSON.stringify(s.edge)})`);
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ mpp: 2, animate: false }); }); await wait(page, 300);
  s = await lc(page);
  const v0 = s.view, panelR = s.insets.left;
  check(Math.abs(panelR - 300) < 2, `panel: the narrow 300 px at 1280 px (${panelR})`);
  await glideMouse(page, 800, 360, 3); await glideMouse(page, 200, 380, 6); await wait(page, 1000); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - v0.cx) < 0.01 && Math.abs(s.view.cz - v0.cz) < 0.01, `edge: crossing the west band to the panel moves nothing (${JSON.stringify(s.edge)}; moved ${(s.view.cx - v0.cx).toFixed(1)} m)`);
  await shot(page, 'edge-1-to-the-panel-no-scroll');
  const chip = await page.evaluate(() => { const r = document.querySelector('.lk-livechart .lkc-lsw').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await glideMouse(page, 800, 360, 4); await glideMouse(page, chip.x, chip.y, 6); await wait(page, 1000); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - v0.cx) < 0.01 && Math.abs(s.view.cz - v0.cz) < 0.01, `edge: over the layers switch near the right edge the map stays (${JSON.stringify(s.edge)})`);
  await glideMouse(page, 800, 360, 4); await glideMouse(page, 1278, 360, 6); await wait(page, 60); s = await lc(page);
  const passing = s.view.cx - v0.cx;
  await wait(page, 440); s = await lc(page);
  const moving = s.edge.dir, chevron = /^url\("data:image\/svg\+xml/.test(await cursorCss(page));
  await wait(page, 600); s = await lc(page);   // the whole bay's view reaches the paper's east edge soon: there it stops and the cue goes
  check(moving === 'e' && s.view.cx - v0.cx > 50 && Math.abs(passing) < 0.01, `edge: at the right edge the map moves east after the delay (still at 0.06 s: ${passing.toFixed(1)} m; then ${(s.view.cx - v0.cx).toFixed(0)} m, ${moving})`);
  check(chevron, 'edge: the chevron cursor while it moves');
  await glideMouse(page, 800, 360, 3); await wait(page, 120); s = await lc(page);
  const vStop = s.view.cx; await wait(page, 300); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - vStop) < 0.01 && await cursorCss(page) === 'crosshair', 'edge: back on the middle it stops at once, the crosshair again');
  await page.mouse.down(); await glideMouse(page, 980, 360, 5);
  check(await cursorCss(page) === 'grabbing', `cursor: the hand only while a drag holds the map (${await cursorCss(page)})`);
  await page.mouse.up(); await wait(page, 200);
  check(await cursorCss(page) === 'crosshair', 'cursor: back to the crosshair on release');

  // a short sail: her wake
  await pickMode(page, 'sail');   // the panel: Set sail starts the selected mode (owner, 2026-11-18)
  await until(page, 'wake: under way', () => window.__veliaLoading.state === 'gone', null, 60);
  await h.maybe(T.get(page).until(() => (window.__velia.m4.ui.services.get('mapWake')?.count ?? 0) >= 18, null, { what: 'wake: about 220 m sailed', within: 120, step: 1 }), 'wake: about 220 m sailed');
  const wn = await page.evaluate(() => window.__velia.m4.ui.services.get('mapWake').count);
  check(wn >= 4, `wake: a short sail leaves her wake (${wn} points, one each 12 m)`);
  await openMenu(page);
  await page.mouse.move(160, 450); await wait(page, 200);
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'), b = window.__velia.boat.state; c.setView({ center: { x: b.x - 70, z: b.z }, mpp: 1.4, animate: false }); });
  await wait(page, 700);
  await shot(page, '02-menu-wake-after-sail');
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ mpp: 3.2, animate: false }); c.recentre(); }); await wait(page, 700);

  // the west band, just right of the always-open panel: resting there moves the map west, like the other edges
  await glideMouse(page, 700, 400, 4); await wait(page, 200); s = await lc(page);
  const vL = s.view, west = s.insets.left + 6;
  await glideMouse(page, west, 410, 6); await wait(page, 1100); s = await lc(page);
  check(s.edge.dir === 'w' && vL.cx - s.view.cx > 50 && s.insets.left >= 298, `edge: resting at the panel's edge (x ${west}) moves the map west; the panel stays (${(vL.cx - s.view.cx).toFixed(0)} m, ${s.edge.dir})`);
  await shot(page, 'edge-2-west-band-scrolling');
  await glideMouse(page, 160, 450, 3); await wait(page, 300); s = await lc(page);
  const vP = s.view.cx; await wait(page, 300); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - vP) < 0.01, 'edge: onto the panel it stops at once');
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ mpp: 3.2, animate: false }); c.recentre(); }); await wait(page, 700);

  // the cursor's reading from the boat, and the magnet
  const w1 = await spot(page, { dist: 320 });
  if (w1) { const q = await toClient(page, w1.x, w1.z); await page.mouse.move(q.x, q.y, { steps: 4 }); await wait(page, 300); }
  s = await lc(page);
  check(!!s.ux.cursor && !s.ux.snapped && /°T {2}\d/.test(s.ux.cursor.lines[0]) && s.ux.cursor.lines.length === 2, `reading: on open water, the bearing and distance from the boat over the position, no snap (${JSON.stringify(s.ux.cursor?.lines)})`);
  await shot(page, '03-reading-bearing');
  const poi = s.pois.find((p) => p.px > s.insets.left + 60 && p.px < s.w - 120 && p.py > 80 && p.py < s.h - 90);
  if (poi) { await page.mouse.move(poi.px + 13, poi.py + 9, { steps: 5 }); await wait(page, 700); }
  s = await lc(page);
  const pNow = s.pois.find((p) => p.id === poi?.id);   // the map follows her: the point's place now
  const dSnap = pNow && s.ux.cursor ? Math.hypot(s.ux.cursor.x - pNow.px, s.ux.cursor.y - pNow.py) : null;
  check(poi && s.ux.snapped === poi.id && dSnap != null && dSnap < 4, `reading: reads ${poi?.id} 16 px away (snapped ${s.ux.snapped}, ${dSnap?.toFixed(1)} px off it)`);
  await shot(page, '04-reading-snap');
  await page.mouse.move(160, 450); await wait(page, 200);

  // "where to?" (2026-11-25; the layers switch since 2026-12-02): exactly Birthplaces · Anchorages; a chip shows its kind alone AND opens the nearest one's card,
  // Sail here first; a second tap the next nearest; the normal view returns when the card closes
  const barWords = () => page.evaluate(() => [...document.querySelectorAll('.lk-livechart .lkc-lsw button[data-layer]')].map((b) => b.dataset.layer).join());
  check(await barWords() === 'birthplaces,anchorages', `bar: exactly Birthplaces and Anchorages; no All, no Marks, no Wildlife, no Your wake (${await barWords()})`);
  // the overview, Airbnb-style (owner 2026-12-01, replacing "anchorages at every zoom"): at the widest zoom every birthplace pin shows and
  // no anchorage (but the one she is in: lit); from the middle zoom (6 m a px) the anchorages fade in and are tappable
  const inCue = () => page.evaluate(() => { const c = window.__velia.sea?.cue?.spot; return c ? `an-${Math.round(c.x)}-${Math.round(c.z)}` : null; });
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ mpp: c.state.zoom.max, animate: false }); });
  await wait(page, 900);
  s = await lc(page);
  const cue0 = await inCue(), wide = s.pois.filter((p) => p.kind === 'anchorage' && p.id !== cue0), bps = s.pois.filter((p) => p.kind === 'birthplace');
  check(wide.length === 0 && bps.length >= 1 && s.view.mpp >= s.zoom.max - 0.01, `overview: the pins show at the widest zoom, no anchorage (${bps.length} birthplaces, ${wide.length} anchorages at ${s.view.mpp.toFixed(1)} m/px)`);
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ center: { x: 300, z: 0 }, mpp: 5, animate: false }); });
  await wait(page, 900);
  s = await lc(page);
  const ans = s.pois.filter((p) => p.kind === 'anchorage' && p.px > s.insets.left + 20 && p.px < s.w - 60 && p.py > 70 && p.py < s.h - 60);
  check(ans.length >= 1, `middle zoom: anchorages show (${ans.length} at ${s.view.mpp.toFixed(1)} m/px)`);
  await page.mouse.move(160, 450);
  await shot(page, '07-overview-anchorages');
  if (ans.length) {
    const a = ans[0], cr = await page.evaluate(() => document.querySelector('.lk-livechart canvas').getBoundingClientRect().toJSON());
    await page.mouse.click(cr.left + a.px, cr.top + a.py); await wait(page, 700);
    check((await lc(page)).selected === a.id, `middle zoom: a tap on an anchorage glyph opens its card (${(await lc(page)).selected})`);
    await page.keyboard.press('Escape'); await wait(page, 300);
  }
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ mpp: 3.2, animate: false }); c.recentre(); }); await wait(page, 600);
  const where = (id) => page.evaluate(([id]) => { const c = window.__velia.m4.ui.services.get('liveChart'), b = window.__velia.boat.state, st = c.state;
    const at = (pid) => { const m = /^an-(-?\d+)-(-?\d+)$/.exec(pid); return m ? Math.hypot(+m[1] - b.x, +m[2] - b.z) : null; };
    const cue = window.__velia.sea?.cue?.spot, inAt = cue ? `an-${Math.round(cue.x)}-${Math.round(cue.z)}` : null;   // the anchorage she is in: lit, so always drawn
    return { sel: st.selected, card: st.card, layers: c.ux.layers, wake: c.ux.wakeOn(), kinds: [...new Set(st.pois.map((p) => p.kind))], inAt,
      alone: [...new Set(st.pois.filter((p) => p.id !== inAt).map((p) => p.kind))], dist: at(st.selected), shown: st.pois.filter((p) => p.id.startsWith('an-')).map((p) => at(p.id)),
      pressed: [...document.querySelectorAll('.lkc-lsw button[aria-checked=true]')].map((x) => x.dataset.layer) }; }, [id]);
  const PREFIX = { birthplaces: /^bp-/, anchorages: /^an-/ };
  for (const id of ['birthplaces', 'anchorages']) {
    s = await where(id);
    const normal = s.kinds.length, nv = (await lc(page)).view;   // the normal view's kinds, here (a later tap may glide far off)
    await pick(page, id); await wait(page, 900);
    s = await where(id);
    const ok = s.layers.length === 1 && s.layers[0] === id && PREFIX[id].test(s.sel ?? '') && s.card?.action === 'Sail here' && s.pressed.join() === id;
    // a lit point always shows (the current start's pin; the anchorage she is in, as at the marina start): the rest is the chip's kind alone
    check(ok && s.alone.every((k) => k === (id === 'anchorages' ? 'anchorage' : 'birthplace') || k === 'birthplace'), `where to: ${id} shows its kind alone, lit, and opens the nearest card with Sail here first (${s.sel}, ${JSON.stringify(s.card)}, kinds ${s.kinds}; in ${s.inAt ?? 'no anchorage'})`);
    check(s.wake === true, `where to: the wake is drawn with ${id} lit (no chip for it)`);
    if (id === 'anchorages') check(s.dist != null && s.shown.every((d) => d == null || d >= s.dist - 0.5), `where to: it is the nearest anchorage (${s.dist?.toFixed(0)} m; in view ${s.shown.map((d) => Math.round(d))})`);
    await shot(page, `0${id === 'birthplaces' ? 5 : 6}-where-to-${id}`);
    const first = s.sel;
    await pick(page, id); await wait(page, 900);
    const s2 = await where(id);
    check(s2.sel !== first && PREFIX[id].test(s2.sel ?? '') && s2.card?.action === 'Sail here', `where to: a second tap on ${id} goes to the next nearest (${first} → ${s2.sel})`);
    await escCard(page); await wait(page, 400);   // the card's close: Esc
    await page.evaluate((v) => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: v.cx, z: v.cz }, mpp: v.mpp, animate: false }), nv); await wait(page, 500);   // back where normal was counted
    s = await where(id);
    check(s.card === null && s.layers.length === 2 && s.pressed.length === 0 && s.kinds.length >= normal, `where to: Esc closes the card and the normal view returns, no chip lit (${s.kinds}; lit ${s.pressed})`);
  }
  // a tap on open water closes the card too, and the view returns
  await pick(page, 'anchorages'); await wait(page, 900);
  const wspot = await spot(page, { dist: 330, lo: 8 });
  if (wspot) {
    const q = await toClient(page, wspot.x, wspot.z); await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.up(); await wait(page, 700);
    s = await where('x');
    check(s.card === null && s.layers.length === 2, `where to: a tap on the water closes the card and the normal view returns (${JSON.stringify(s.card)}; lit ${s.pressed})`);
  }

  // the water's card: Set as target, then NAV sails there; the menu stays open on a click on the water
  await page.evaluate(() => window.__velia.beacon?.mark?.clear?.());
  const t1 = await spot(page, { dist: 380, lo: 8 });
  await clickAt(page, t1);
  let c = await cardState(page);
  check(c?.name === 'Open water' && c.action === 'Sail here' && !(await lc(page)).water?.actions.includes('waterTarget') && (await lc(page)).water?.actions.includes('planRoute'), `water: a click opens its card (Sail here · Plan route) (${JSON.stringify(c)})`);
  check(await menuOpen(page), 'water: a click on the water no longer closes the menu');
  await shot(page, '10-water-card');
  await page.click('.lk-livechart .lkc-card .go'); await wait(page, 400);
  const mk = await page.evaluate(() => window.__velia.beacon?.mark?.mark ?? null);
  check(mk && Math.hypot(mk.x - t1.x, mk.z - t1.z) < 8, `water: Sail here sets Sail's mark there (${mk ? `${mk.x.toFixed(0)}, ${mk.z.toFixed(0)}` : 'none'} vs ${t1.x.toFixed(0)}, ${t1.z.toFixed(0)})`);
  await page.mouse.move(160, 450); await wait(page, 300);
  await shot(page, '11-target-on-chart');
  await closeMenu(page);   // Sail here engaged NAV already (the chart's routing): no press of NAV
  await h.maybe(until(page, 'NAV: sailing to the target', () => window.__velia.m4.ui.services.get('pilot').mode === 'to', null, 20), 'NAV: sailing to the target');
  const a0 = await page.evaluate(() => { const p = window.__velia.m4.ui.services.get('pilot'), s = p.state, b = window.__velia.boat.state; return { mode: p.mode, d: s.target ? Math.hypot(s.target.x - b.x, s.target.z - b.z) : null }; });
  if (a0.mode === 'to') await h.maybe(until(page, 'NAV: 10 m nearer the target', (d0) => { const s = window.__velia.m4.ui.services.get('pilot').state, b = window.__velia.boat.state; return s.target && Math.hypot(s.target.x - b.x, s.target.z - b.z) < d0 - 10; }, a0.d, 30), 'NAV: nearer the target');
  const a1 = await page.evaluate(() => { const s = window.__velia.m4.ui.services.get('pilot').state, b = window.__velia.boat.state; return s.target ? Math.hypot(s.target.x - b.x, s.target.z - b.z) : null; });
  check(a0.mode === 'to' && a1 != null && a1 < a0.d - 10, `NAV: sails to the chart's target (${a0.mode}; ${a0.d?.toFixed(0)} → ${a1?.toFixed(0)} m)`);
  await auto(page); await wait(page, 300);   // NAV off: the helm is the player's again
  await page.evaluate(() => window.__velia.beacon?.mark?.clear?.());

  {   // a site's card in play (Services on): its name, what it offers and Sail here (Sail's route actions stand in for Set as target); Sail's mark goes to the site
    await openMenu(page);
    await page.click('.lk-livechart .lkc-lsw [data-sailor=services]'); await wait(page, 400);
    await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').focus('sv-camp-richardson')); await wait(page, 1500);
    const sc = await cardState(page);
    check(sc?.name === 'Camp Richardson Marina' && sc.action === 'Sail here', `services: in play a site's card offers Sail here (${JSON.stringify(sc)})`);
    const line = await page.evaluate(() => document.querySelector('.lk-livechart .lkc-card .w')?.textContent ?? '');
    check(line === 'Marina. Fuel, a boat ramp and a pump-out.', `services: the card says what the site offers ("${line}")`);
    await page.click('.lk-livechart .lkc-card .go'); await wait(page, 500);
    const tk = await page.evaluate(() => window.__velia.beacon?.mark?.mark ?? null);
    check(!!tk && Math.hypot(tk.x - 5261, tk.z - 1752) < 400, `services: Sail here puts Sail's mark at the marina (${tk ? `${tk.x.toFixed(0)}, ${tk.z.toFixed(0)}` : 'none'})`);
    await page.evaluate(() => window.__velia.beacon?.mark?.clear?.());
    if ((await lc(page)).card) await escCard(page);
    await page.click('.lk-livechart .lkc-lsw [data-sailor=services]'); await wait(page, 300);
    await closeMenu(page);
    if (await page.evaluate(() => window.__velia.m4.ui.services.get('pilot').mode === 'to')) await auto(page);   // NAV off: the helm is the player's again
  }
  // Plan route, then Make this the destination: the route draws (dashed, numbered pins, a label on each leg); the pill at the map's foot
  // holds its totals with Sail route and Clear; the menu card keeps no route list
  await openMenu(page);
  await page.evaluate(() => window.__velia.m4.ui.services.get('chart').planReady);
  const p1 = await spot(page, { dist: 300, lo: 8, wp: true });
  await clickAt(page, p1);
  await page.locator('.lk-livechart .lkc-card .more button[data-act=planRoute]').click();
  await h.maybe(until(page, 'route: the card closed', () => !window.__velia.m4.ui.services.get('liveChart').state.card), 'route: the card closed');
  await wait(page, 300);
  const p2 = await spot(page, { dist: 280, lo: 8, from: p1, avoid: [p1], wp: true });
  await clickAt(page, p2);
  c = await lc(page);
  check(c.water?.actions.join() === 'addStop,makeDest', `route: a planned route's water card offers Add stop · Make this the destination (${c.water?.actions.join(', ')})`);
  await page.locator('.lk-livechart .lkc-card .more button[data-act=makeDest]').click();
  await h.maybe(until(page, 'route: the card closed', () => !window.__velia.m4.ui.services.get('liveChart').state.card), 'route: the card closed');
  await h.maybe(until(page, 'route: the second waypoint', () => (window.__velia.m4.ui.services.get('chart').course?.route ?? []).length >= 2, null, 5), 'route: the second waypoint');   // the second waypoint lands a beat after the card closes
  await wait(page, 300);
  const route = await page.evaluate(() => window.__velia.m4.ui.services.get('chart').course?.route ?? []);
  check(route.length === 2 && Math.hypot(route[0].x - p1.x, route[0].z - p1.z) < 60 && Math.hypot(route[1].x - p2.x, route[1].z - p2.z) < 60, `route: a destination and a new one after it, the route drawn through them (${route.map((w) => `${w.x.toFixed(0)},${w.z.toFixed(0)}`).join(' → ')})`);
  await page.mouse.move(160, 450); await wait(page, 300);
  check(await page.evaluate(() => !document.querySelector('#lk-load .lk-card .lk-route, #lk-load .lk-card ol li .x')), 'route: the menu card has no route list');
  c = await lc(page);
  const pill = c.route?.pill, legs = c.route?.legs ?? [];
  check(!!pill && /^1 stop · \d+\.\d\d nm$/.test(pill.text) && pill.go, `route: the pill reads its totals with Sail route (${JSON.stringify(pill)})`);
  check(legs.length === 2 && legs.find((l) => l.next)?.kind !== 'none' && legs.some((l) => /^\d+\.\d\d nm/.test(l.text ?? '')), `route: the legs carry their labels on the map, the next leg always (${legs.map((l) => `${l.i}:${l.kind}:${l.text ?? ''}`).join(' | ')})`);
  // no leg label over a shown name, a pin, the pill or the map's controls
  const clash = await page.evaluate(() => {
    const ch = window.__velia.m4.ui.services.get('liveChart'), st = ch.state, el = document.querySelector('.lk-livechart'), r0 = el.getBoundingClientRect();
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const ctl = [...el.querySelectorAll('.lkc-ctl > *')].filter((b) => b.offsetWidth).map((b) => { const r = b.getBoundingClientRect(); return [r.left - r0.left, r.top - r0.top, r.right - r0.left, r.bottom - r0.top]; });
    const names = st.labels.filter((l) => l.shown && l.alpha > 0.5 && Number.isFinite(l.x) && l.angle === 0).map((l) => { const x0 = l.align === 'left' ? l.x : l.align === 'right' ? l.x - l.w : l.x - l.w / 2; return [x0 + 2, l.y - l.h / 2 + 2, x0 + l.w - 2, l.y + l.h / 2 - 2]; });
    const pins = st.route.stops.map((s) => [s.x - 6, s.y - 6, s.x + 6, s.y + 6]), pillB = st.route.pill?.box ? [st.route.pill.box] : [];
    const boat = [...el.querySelectorAll('.lkp-cb .plan, .lkp-cb .inr')].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0)
      .map((r) => [r.left - r0.left, r.top - r0.top, r.right - r0.left, r.bottom - r0.top]);   // the map boat's words (mapBoat.js)
    return st.route.legs.filter((l) => l.box).flatMap((l) => [...boat.filter((b) => hit(l.box, b)).map(() => `${l.i}: the boat's words`), ...ctl.filter((b) => hit(l.box, b)).map(() => `${l.i}: control`), ...names.filter((b) => hit(l.box, b)).map(() => `${l.i}: name`), ...pins.filter((b) => hit(l.box, b)).map(() => `${l.i}: pin`), ...pillB.filter((b) => hit(l.box, b)).map(() => `${l.i}: pill`)]);
  });
  check(!clash.length, `route: no leg label over a name, a pin, the pill, a control or the boat's own words (${clash.join(', ')})`);
  await shot(page, '12-route-two-waypoints');
  // zoomed far out the two stops merge into one badge; a tap on it zooms in until they split
  const vRoute = c.view;
  await page.evaluate(([x, z]) => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x, z }, mpp: 40, animate: false }), [(p1.x + p2.x) / 2, (p1.z + p2.z) / 2]); await wait(page, 500);
  const far = (await lc(page)).route?.stops ?? [];
  check(far.length === 1 && far[0].label === '1–2', `route: far out the stops merge into one badge (${far.map((g) => g.label).join(' ')}; ${(await lc(page)).view.mpp.toFixed(1)} m/px)`);
  if (far.length === 1) {
    const r0 = await page.evaluate(() => document.querySelector('.lk-livechart').getBoundingClientRect().toJSON());
    await page.mouse.click(r0.x + far[0].x, r0.y + far[0].y); await wait(page, 1300);
    const near = (await lc(page)).route?.stops ?? [];
    check(near.length === 2 && !(await cardState(page)), `route: a tap on the badge zooms in and splits it (${near.map((g) => g.label).join(' ')}; ${(await lc(page)).view.mpp.toFixed(1)} m/px)`);
  }
  await page.evaluate((v) => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: v.cx, z: v.cz }, mpp: v.mpp, animate: false }), vRoute); await wait(page, 400);

  // land: both refuse in plain words; nothing set
  const land = (await spot(page, { lo: -1e9, hi: -3, dist: 260 })) ?? (await spot(page, { lo: -1e9, hi: -3, dist: 600 }));   // the shore near her, or further off
  await clickAt(page, land);
  c = await cardState(page);
  check(c?.name === 'The shore', `land: the card names the shore (${c?.name})`);
  await page.click('.lk-livechart .lkc-card .go'); await wait(page, 300);
  c = await cardState(page);
  const mk2 = await page.evaluate(() => window.__velia.beacon?.mark?.mark ?? null);
  check(c?.say === 'That is dry land. Pick open water.' && !mk2, `land: Add stop refuses (${c?.say})`);
  await page.locator('.lk-livechart .lkc-card .more button[data-act=makeDest]').click(); await wait(page, 600);
  c = await cardState(page);
  const route2 = await page.evaluate(() => window.__velia.m4.ui.services.get('chart').course?.route ?? []);
  check(!!c?.say && route2.length === 2, `land: Make this the destination refuses (${c?.say})`);
  await shot(page, '13-land-refusal');
  await page.keyboard.press('Escape'); await wait(page, 200);
  check(await menuOpen(page) && !(await cardState(page)), 'Esc closes the card first; the menu stays');
  // a stop's pin: its card (the leg in, Remove stop); Remove stop drops it and the pill follows
  await clickAt(page, route[0]);
  c = await cardState(page);
  const legInfo = await page.locator('.lk-livechart .lkc-card .w').textContent() ?? '';
  // A single bearing would point across a shoal on a detour.
  const legWords = /Leg 1: \d+\.\d\d nm (?:· \d{3}°T|direct · \d+\.\d\d nm via bend)/;
  check(c?.name === 'Stop 1' && legWords.test(legInfo), `route: a stop's pin opens its card with its leg (${c?.name}, ${legInfo})`);
  await page.locator('.lk-livechart .lkc-card .more button[data-act=removeStop]').click(); await wait(page, 600);
  const route3 = await page.evaluate(() => window.__velia.m4.ui.services.get('chart').course?.route ?? []);
  c = await lc(page);
  check(route3.length === 1 && Math.hypot(route3[0].x - p2.x, route3[0].z - p2.z) < 60 && /^\d+\.\d\d nm$/.test(c.route?.pill?.text ?? ''), `route: Remove stop from its pin; the pill reads the one leg (${route3.length}; "${c.route?.pill?.text}")`);
  // the pill's buttons take their own keys: Space on a focused Sail route sails the route; no map row card opens, the map's row walk stays out
  // (a row walked to first: the map's own Space would open that row's card)
  await page.focus('.lk-livechart'); await page.keyboard.press('Tab'); await wait(page, 100);
  await page.focus('.lk-livechart .lkc-rt [data-ra=go]'); await page.keyboard.press('Space'); await wait(page, 500);
  c = await lc(page);
  check(c.route?.pill?.go === false && !(await cardState(page)), `route: Space on the pill's focused Sail route sails it, no row card (${JSON.stringify(c.route?.pill)}; card ${JSON.stringify(await cardState(page))})`);
  // Clear (the pill)
  await page.click('.lk-livechart .lkc-rt [data-ra=clear]'); await wait(page, 500);
  check((await page.evaluate(() => window.__velia.m4.ui.services.get('chart').course?.route.length ?? -1)) === 0, 'route: the pill\'s Clear clears it');
  check((await lc(page)).route?.pill === null && await page.evaluate(() => document.querySelector('.lk-livechart .lkc-rt')?.hidden === true), 'route: the pill goes with it');

  // Setup has no wake row: no Forget (the chart keeps the last 3 voyages)
  await page.evaluate(() => window.__velia.m4.front.home.show('settings', false)); await wait(page, 400);
  check(await page.evaluate(() => !document.querySelector('#lk-load [data-set=wake]')), 'Setup: no wake row, no forget button');
  check(errors.length === 0, `desktop: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
// ---------------- the wake draws the last 3 voyages: one seeded draw (the keep rule is in v2/tests/wake-store.test.mjs) ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } }, Q);
  // four voyages seeded oldest first, a 420 m line each, a row apart: the store keeps the newest 3 and the chart draws them
  const k = await page.evaluate(() => {
    const w = window.__velia.m4.ui.services.get('mapWake');
    w.seedVoyages([0, 1, 2, 3].map((n) => { const seg = []; for (let i = 0; i <= 30; i++) seg.push([-300 + i * 14, -420 + n * 150 - i * 6]); return [seg]; }));
    return { voyages: w.voyages.length, firsts: w.voyages.map((o) => o.segs[0][0][1]), stored: JSON.parse(localStorage.getItem('lakeshore.wake.v2')).voyages.length };
  });
  check(k.voyages === 3 && k.stored === 3 && k.firsts.join() === [-270, -120, 30].join(), `wake: four seeded voyages keep the newest 3 in order (${JSON.stringify(k)})`);
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ center: { x: -100, z: -240 }, mpp: 2.6, animate: false }); }); await wait(page, 900);
  await shot(page, '17-wake-last-three-voyages');
  check(errors.length === 0, `wake voyages: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
// ---------------- the keys pan the map on the menu's chart, from sailing (Esc), whatever has the focus ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
  const snap = () => page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'), B = window.__velia.boat.sim; return { ...c.state.view, rudder: B.ctl.rudder, sheet: B.hand.sheet, size: c.state.size, mode: c.state.mode, focus: document.activeElement?.className || document.activeElement?.tagName }; });
  // at the entrance first: the focus is on the card, not the map
  let a = await snap(); await page.keyboard.down('KeyD'); await wait(page, 500); await page.keyboard.up('KeyD'); let b = await snap();
  check(b.cx - a.cx > 30, `keys: at the entrance, holding D for 0.5 s moves the map east (${(b.cx - a.cx).toFixed(1)} m)`);
  await pickMode(page, 'sail');
  await until(page, 'keys: under way', () => window.__veliaLoading.state === 'gone', null, 20);
  await wait(page, 2000);
  await page.keyboard.press('Escape');
  await until(page, 'keys: the menu', () => window.__veliaLoading.state === 'menu', null, 15);
  await wait(page, 1200);
  for (const [code, axis, sign] of [['KeyD', 'cx', 1], ['KeyA', 'cx', -1], ['KeyW', 'cz', -1], ['KeyS', 'cz', 1], ['ArrowRight', 'cx', 1], ['ArrowUp', 'cz', -1]]) {
    await page.evaluate(() => { window.__heard = 0; if (!window.__hl) { window.__hl = (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code)) window.__heard++; }; addEventListener('keydown', window.__hl); } });   // the helm's own phase (bubble, after the chart's capture handler)
    a = await snap(); await page.keyboard.down(code); await wait(page, 500); await page.keyboard.up(code); b = await snap(); const heard = await page.evaluate(() => window.__heard);
    check((b[axis] - a[axis]) * sign > 30 && Math.abs(b.rudder - a.rudder) < 0.2 && heard === 0, `keys: Esc from sailing, hold ${code} 0.5 s: the map moves ${sign > 0 ? (axis === 'cx' ? 'east' : 'south') : (axis === 'cx' ? 'west' : 'north')} (${(b[axis] - a[axis]).toFixed(1)} m), the helm hears no key (heard ${heard}) and the rudder stays (rudder ${a.rudder.toFixed(3)} to ${b.rudder.toFixed(3)};  focus ${a.focus})`);
  }
  check((await snap()).size === 'menu', 'keys: the menu chart is the menu size (the pan is on there only)');
  check(errors.length === 0, `keys: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
// ---------------- zooming out on a first load: the far ground is in before the view gets there, faded in, no wait and no hard pop ----------------
{
  // the zoom over 3.5 s of test frames (the chart's loop runs on them): each mark's first frame and its time; each frame's wall time
  const zoomOut = (page) => page.evaluate(async () => {
    const c = window.__velia.m4.ui.services.get('liveChart'), far0 = c.state.wide.far, out = { gaps: [], far0 }, step = 1 / 30;
    c.setView({ center: { x: 4600, z: -14050 }, mpp: 1000, animate: true, duration: 0.6 });
    const seen = {}, mark = (k, frame) => { if (!(k in seen)) seen[k] = { ms: Math.round(frame * step * 1000), frame }; };
    for (let frame = 1; frame <= 105; frame++) {
      const w0 = performance.now(); await window.__velia.advance(step); out.gaps.push(performance.now() - w0);
      const s = c.state; if (s.view.mpp > 50) mark('widest', frame); if (s.wide.drawn) mark('farDrawn', frame); if (s.wide.far.fade >= 1) mark('faded', frame);
    }
    out.seen = seen; out.over50 = out.gaps.filter((x) => x > 50).length; out.max = Math.max(...out.gaps); out.far = c.state.wide.far; out.tier = c.state.wide.tier;
    return out;
  });
  const a = await open({ viewport: { width: 1280, height: 720 } }, Q);
  const reqA = []; a.page.on('response', (r) => { if (/far-sunlit|wide-phone|far-seam|north-sunlit/.test(r.url())) reqA.push(r.url().split('/').pop().split('?')[0]); });
  await wait(a.page, 3500);   // the page is idle after its first paint: the far ground comes in by itself
  const z = await zoomOut(a.page);
  check(z.far0.asked && z.far0.wide && z.far0.low, `zoom out: the far ground (small copy, then full) was fetched and decoded before the zoom (${JSON.stringify(z.far0)})`);
  check(z.seen.farDrawn != null && z.seen.farDrawn.frame <= 6, `zoom out: the far ground is on the chart within ${z.seen.farDrawn?.frame} frames of the zoom's start (${z.seen.farDrawn?.ms} ms)`);
  check(z.seen.faded != null && z.seen.faded.ms <= 1700 && z.far.fade === 1, `zoom out: the full copy has faded in by ${z.seen.faded?.ms} ms (the glide ends at ${z.seen.widest?.ms} ms)`);
  h.budget(z.max, 50, `zoom out: the longest frame gap (${z.over50} over 50 ms)`);
  await a.ctx.close();
  // as it is asked for with no idle time first: a zoom straight after the first paint asks as it starts, both copies together
  const b = await open({ viewport: { width: 1280, height: 720 } }, Q);
  const z2 = await zoomOut(b.page);
  check(z2.seen.faded != null && z2.seen.faded.ms <= 2500 && z2.far.wide, `zoom out at once: the far ground is in and faded by ${z2.seen.faded?.ms} ms (${JSON.stringify(z2.far)})`);
  await b.ctx.close();
  // Save-Data keeps the small copy
  const c = await open({ viewport: { width: 1280, height: 720 } }, Q, () => { Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true, effectiveType: '4g' }) }); });
  const reqC = []; c.page.on('response', (r) => { if (/far-sunlit|far-tablet|wide-phone|far-seam|north-sunlit/.test(r.url())) reqC.push(r.url().split('/').pop().split('?')[0]); });
  await wait(c.page, 3500); const z3 = await zoomOut(c.page);
  check(z3.tier === 'lite' && z3.far.wide && !reqC.some((u) => /far-sunlit|far-tablet|far-seam/.test(u)), `zoom out on Save-Data: the small copy alone (${z3.tier}; fetched ${reqC.join(',')})`);
  await c.ctx.close();
}
// ---------------- Full screen on the map: the top bar's Full toggle, one shared state ----------------
{
  const FB = '.lk-livechart .lkc-lsw button[data-full]', TOP = '.xt[data-x=fullscreen]';
  const st = (page) => page.evaluate(([f, t]) => { const b = document.querySelector(f), tb = document.querySelector(t); return { fs: !!document.fullscreenElement, mapPressed: b?.getAttribute('aria-pressed'), mapLabel: b?.getAttribute('aria-label'), topPressed: tb?.getAttribute('aria-pressed'), topWord: tb?.querySelector('.w')?.textContent, mapIcon: b?.querySelector('path')?.getAttribute('d') }; }, [FB, TOP]);
  // headless Chrome refuses requestFullscreen ("not granted"): the page's own Fullscreen API is stood in for by a fake that keeps document.fullscreenElement
  // and fires fullscreenchange as the browser does (Esc = the browser calling exitFullscreen); the code under test (the shared toggle) is the real one
  const FAKE = () => { let fe = null; const ch = () => document.dispatchEvent(new Event('fullscreenchange'));
    Object.defineProperty(Document.prototype, 'fullscreenElement', { get: () => fe, configurable: true });
    Element.prototype.requestFullscreen = function () { fe = this; ch(); return Promise.resolve(); };
    Document.prototype.exitFullscreen = function () { fe = null; ch(); return Promise.resolve(); }; };
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } }, Q, FAKE);
  const g = await page.evaluate((q) => { const b = document.querySelector(q), z = document.querySelector('.lk-livechart .lkc-zb'), r = b?.getBoundingClientRect(), zr = z.getBoundingClientRect(), cs = b && getComputedStyle(b), zs = getComputedStyle(z);
    return b ? { w: r.width, h: r.height, above: r.bottom <= zr.top, radius: cs.borderRadius, ring: cs.borderTopColor === zs.borderTopColor, bg: cs.backgroundColor === zs.backgroundColor, hidden: b.hidden || r.width === 0 } : null; }, FB);
  check(g && !g.hidden && g.w === 32 && g.h === 32 && g.above && g.ring && g.bg, `map Full: a 32 px round button above + and − in their ring and glass (${JSON.stringify(g)})`);
  const s0 = await st(page);
  check(s0.fs === false && s0.mapPressed === 'false' && s0.topPressed === 'false', `map Full: off at the start, the top bar's Full agrees (${JSON.stringify(s0)})`);
  await glideMouse(page, ...(await page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, FB)), 4);
  await wait(page, 400);
  const tip = await page.evaluate(() => { const t = document.querySelector('.lk-livechart .lkc-tip'); return { on: t.hasAttribute('data-on'), word: t.querySelector('b').textContent, d: t.querySelector('.d').textContent, state: t.querySelector('i').textContent }; });
  check(tip.on && tip.word === 'Full screen' && tip.d === 'whole window' && tip.state === 'off', `map Full: the hover label reads "Full screen — whole window · off" (${JSON.stringify(tip)})`);
  await shot(page, '16-map-full-hover');
  await page.click(FB); await wait(page, 800);
  const s1 = await st(page);
  check(s1.fs && s1.mapPressed === 'true' && s1.mapLabel === 'Exit full screen' && s1.topPressed === 'true' && s1.topWord === 'Exit' && s1.mapIcon !== s0.mapIcon, `map Full: a click enters full screen; the button and the top bar's Full both follow (${JSON.stringify(s1)})`);
  await page.evaluate(() => document.exitFullscreen()); await wait(page, 800);   // what Esc does: the browser leaves, the page hears fullscreenchange
  const s2 = await st(page);
  check(!s2.fs && s2.mapPressed === 'false' && s2.topPressed === 'false' && s2.mapIcon === s0.mapIcon, `map Full: the browser leaving full screen (Esc) puts both back (${JSON.stringify(s2)})`);
  await page.evaluate((t) => document.querySelector(t).click(), TOP); await wait(page, 800);
  const s3 = await st(page);
  check(s3.fs && s3.mapPressed === 'true', `map Full: the top bar's Full enters full screen and the map button follows (${JSON.stringify(s3)})`);
  await page.click(FB); await wait(page, 800);
  const s4 = await st(page);
  check(!s4.fs && s4.topPressed === 'false', `map Full: the map button leaves it again (${JSON.stringify(s4)})`);
  check(errors.length === 0, `map Full: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
  // where the API is missing (iPhone Safari): no button
  const m = await open({ viewport: { width: 1280, height: 720 } }, Q, () => { for (const o of [Element.prototype, Document.prototype]) for (const k of ['requestFullscreen', 'webkitRequestFullscreen', 'exitFullscreen', 'webkitExitFullscreen']) Object.defineProperty(o, k, { value: undefined, configurable: true }); });
  const gone = await m.page.evaluate((q) => { const b = document.querySelector(q); return { present: !!b, shown: !!b && b.getClientRects().length > 0 }; }, FB);
  check(gone.shown === false, `map Full: hidden where the Fullscreen API is missing (${JSON.stringify(gone)})`);
  await m.ctx.close();
}
// ---------------- a phone: the box's layers switch ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
  await page.evaluate(() => { const w = window.__velia.m4.ui.services.get('mapWake'); const seg = []; for (let i = 0; i <= 40; i++) seg.push([140 + i * 14, -140 - i * 12]); w.seed([seg]); });
  await wait(page, 1300);
  const b = await page.evaluate(() => { const e = document.querySelector('.lk-livechart .lkc-lsw'), box = document.querySelector('.lk-livechart').getBoundingClientRect(); const r = e?.getBoundingClientRect(); const bs = e ? [...e.querySelectorAll('button[data-layer]')].map((x) => x.getBoundingClientRect()) : [];
    return e ? { w: r.width, top: Math.round(r.top - box.top), inBox: r.top >= box.top - 1 && r.bottom <= box.bottom + 1, minH: Math.min(...bs.map((q) => q.height)), ids: [...e.querySelectorAll('button[data-layer]')].map((x) => x.dataset.layer).join(), first: !!document.querySelector('.lk-livechart .lkc-ctl > .lkc-lsw:first-child') } : null; });
  check(b && b.w >= 44 && b.minH >= 42 && b.inBox && b.first && b.ids === 'birthplaces,anchorages', `phone: the same switch over + and −, 44 px wide, each choice 42 px or more, inside the box (${JSON.stringify(b)})`);
  check((await lc(page)).edge?.on === false, 'phone: no edge pan (a finger has no hover)');
  check(await page.evaluate(() => !document.querySelector('.lk-livechart .lkc-lsw button[data-full]')), 'phone: no map Full button (the mapFull policy)');
  await shot(page, '15-phone-wake-layers-switch');
  const t = await page.evaluate(() => { const r = document.querySelector('.lkc-lsw button[data-layer=anchorages]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.touchscreen.tap(t.x, t.y); await wait(page, 400);
  check((await lc(page)).ux.layers.join() === 'anchorages', 'phone: a choice works (Anchorages alone)');
  const ft = () => page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').ux.tip);
  const f0 = await ft(); await wait(page, 1200); const f1 = await ft();
  check(f0 === 'Anchorages · on' && f1 === null, `phone: a tap flashes the label about 1.2 s (${f0}, then ${f1})`);
  const pc = await lc(page);
  check(/^an-/.test(pc.selected ?? '') && pc.card?.action != null, `phone: a choice opens the nearest card too (${pc.selected}, ${JSON.stringify(pc.card)})`);
  check(errors.length === 0, `phone: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
await h.done();
