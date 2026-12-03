// The map's cursor reading, edge pan, layers, wake and the water's card on the real v2 page (owner go 2026-11-18), 1280 × 720, a mouse,
// then a phone at 844 × 390:
//   cursor    the system crosshair is the map's pointer (no grab hand at rest), the hand only while a drag holds it; no drawn crosshair:
//             the reading sits beside the pointer with no lag, and reads a point within 22 px
//   edge      the map moves while the mouse rests at its edge (edgePan.js): the panel always open at 300 px; a hand crossing the west
//             band to the panel moves nothing; none over the Layers button; the right edge moves it east with a chevron cursor; resting in the
//             west band (just right of the panel) moves it west; the phone has none
//   wake      a short sail leaves a wake; Setup › Sail › your wake › forget clears it; reload voyages: only the last 3 are kept and drawn
//             (newest full, then 60 %, 30 %), a 4th reload drops the oldest
//   layers    one round Layers button tops the + / − column (their size, tinted to land or water under it); Enter opens its popover
//             (focus inside, toggles with aria-checked, the legend at its foot), Esc folds it; no bar over the map
//   where to  the popover's toggles are Birthplaces · Anchorages; a toggle shows its kind alone (a lit point too: the anchorage she is in) and opens the nearest
//             card, Sail here first; a second tap the next nearest, never the card open now; the card's close restores; the wake needs no chip
//   water     a click on open water opens its card (Sail here, Plan route) and the menu stays open; Sail here sets Sail's
//             mark and NAV sails to it; Plan route and Make this the destination draw the route (the panel lists it); on land both refuse
//   phone     the same Layers button (44 px) opens the same popover inside the box; a toggle works
// Run by `npm run test:pages:v2 -- mapUx`, or node v2/tests/pages/mapUx.page.mjs --base http://127.0.0.1:<port> [--shots <dir>]
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, mapHintSeen: true })); } catch {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = '?mode=sail&hour=15&seed=1&attract=0&chartground=webp&arrival=0';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const wait = (page, ms) => page.waitForTimeout(ms);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

async function open(opt, q = Q) {
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
  await page.goto(`${BASE}/${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.services.get('mapScreen'), null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000 });
  // the cold load's hold (ui/loadWords.js, 2026-11-21): the card stays hidden (visibility) under the still, the facts
  // and a phone's advice (each line its 3 s turn) until the card's layout is there; a tap before it lifts lands on nothing
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-lk-hold'), null, { timeout: 60000 });
  await wait(page, 1500);
  return { ctx, page, errors };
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
  await page.keyboard.press('KeyN');
  await page.waitForFunction(() => { const l = window.__velia.m4.ui.services.get('liveChart'); return l?.shown && l.state.mode === 'play'; }, null, { timeout: 30000 });
  await wait(page, 900);
};
const closeMenu = async (page) => { await page.evaluate(() => window.__velia.m4.ui.services.get('menu')?.close?.()); await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 15000 }).catch(() => {}); await wait(page, 400); };
// the Layers popover (the button over + and −): open it, then a row
const openLayers = async (page) => { if (await page.evaluate(() => document.querySelector('.lk-livechart .lkc-lyb')?.getAttribute('aria-expanded') !== 'true')) { await page.click('.lk-livechart .lkc-lyb'); await wait(page, 200); } };
const pick = async (page, id) => { await openLayers(page); await page.click(`.lk-livechart .lkc-layers button[data-layer=${id}]`); };
const escCard = async (page) => { for (let i = 0; i < 3 && (await lc(page)).card; i++) { await page.keyboard.press('Escape'); await wait(page, 200); } };   // Esc folds the popover first, then closes the card
const auto = async (page) => { const r = await page.evaluate(() => { const h = window.__velia.m4.ui.services.get('apHud'), k = h.buttons.key.getBoundingClientRect(), G = h.geometry; return { x: k.x + k.width / 2 + G.ri + G.moon / 2, y: k.y + k.height / 2 }; }); await page.mouse.click(r.x, r.y); };

// ---------------- desktop ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
  // the entrance: the system crosshair is the pointer; the reading sits beside it at once (no drawn crosshair, no lag)
  check(await page.evaluate(() => !!document.querySelector('.lk-livechart .lkc-ctl > .lkc-lyb:first-child') && !!document.querySelector('.lk-livechart .lkc-layers[hidden]') && !!document.querySelector('.lk-livechart .lkc-rd') && !document.querySelector('.lk-livechart .lkc-xh')), 'entrance: the Layers button tops the + / − column (its popover folded, no bar over the map) and the cursor reading is on; no drawn crosshair');
  {   // the Layers button: the zoom buttons' size and look, just over +; it takes the tint of what is under it
    const g = await page.evaluate(() => { const l = document.querySelector('.lk-livechart .lkc-lyb'), z = document.querySelector('.lk-livechart .lkc-zb'), a = l.getBoundingClientRect(), b = z.getBoundingClientRect();
      return { lw: a.width, lh: a.height, zw: b.width, zh: b.height, dx: Math.abs((a.x + a.width / 2) - (b.x + b.width / 2)), gap: b.y - (a.y + a.height), under: [...document.querySelectorAll('.lk-livechart .lkc-ctl > button:not([hidden])')].map((x) => x.dataset.under) }; });
    check(g.lw === g.zw && g.lh === g.zh && g.dx < 0.5 && g.gap >= 4 && g.gap <= 12 && g.under.every((u) => u === 'water' || u === 'land'), `layers: one round button, the + button's size, centred just over it; every round control tinted to what is under it (${JSON.stringify(g)})`);
  }
  {   // the keys: the Layers button takes focus, Enter opens the popover (focus on its first row), the rows are toggles with aria-checked, Esc folds it (focus back)
    await page.focus('.lk-livechart .lkc-lyb'); await page.keyboard.press('Enter'); await wait(page, 200);
    const k1 = await page.evaluate(() => { const p = document.querySelector('.lk-livechart .lkc-layers'), a = document.activeElement; return { open: !p.hidden, exp: document.querySelector('.lk-livechart .lkc-lyb').getAttribute('aria-expanded'), inside: p.contains(a), rows: [...p.querySelectorAll('button[data-layer]')].map((b) => `${b.getAttribute('role')}:${b.getAttribute('aria-checked')}`), legend: [...p.querySelectorAll('.lkc-legend-in li')].map((l) => l.textContent) }; });
    check(k1.open && k1.exp === 'true' && k1.inside && k1.rows.length === 2 && k1.rows.every((r) => r === 'checkbox:false') && k1.legend.length >= 1, `keys: Enter on Layers opens the popover, focus inside; two toggles (aria-checked) and the legend (${JSON.stringify(k1)})`);
    await page.keyboard.press('Escape'); await wait(page, 200);
    const k2 = await page.evaluate(() => ({ open: !document.querySelector('.lk-livechart .lkc-layers').hidden, focus: document.activeElement?.classList.contains('lkc-lyb'), menu: window.__veliaLoading.state }));   // the start screen stays (state home)
    check(!k2.open && k2.focus && k2.menu === 'home', `keys: Esc folds the popover, focus back on Layers, the menu stays (${JSON.stringify(k2)})`);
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
  await page.mouse.move(800, 360, { steps: 3 }); await page.mouse.move(200, 380, { steps: 6 }); await wait(page, 1000); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - v0.cx) < 0.01 && Math.abs(s.view.cz - v0.cz) < 0.01, `edge: crossing the west band to the panel moves nothing (${JSON.stringify(s.edge)}; moved ${(s.view.cx - v0.cx).toFixed(1)} m)`);
  await shot(page, 'edge-1-to-the-panel-no-scroll');
  const chip = await page.evaluate(() => { const r = document.querySelector('.lk-livechart .lkc-lyb').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(800, 360, { steps: 4 }); await page.mouse.move(chip.x, chip.y, { steps: 6 }); await wait(page, 1000); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - v0.cx) < 0.01 && Math.abs(s.view.cz - v0.cz) < 0.01, `edge: over the Layers button near the right edge the map stays (${JSON.stringify(s.edge)})`);
  await page.mouse.move(800, 360, { steps: 4 }); await page.mouse.move(1278, 360, { steps: 6 }); await wait(page, 60); s = await lc(page);
  const passing = s.view.cx - v0.cx;
  await wait(page, 440); s = await lc(page);
  const moving = s.edge.dir, chevron = /^url\("data:image\/svg\+xml/.test(await cursorCss(page));
  await wait(page, 600); s = await lc(page);   // the whole bay's view reaches the paper's east edge soon: there it stops and the cue goes
  check(moving === 'e' && s.view.cx - v0.cx > 50 && Math.abs(passing) < 0.01, `edge: at the right edge the map moves east after the delay (still at 0.06 s: ${passing.toFixed(1)} m; then ${(s.view.cx - v0.cx).toFixed(0)} m, ${moving})`);
  check(chevron, 'edge: the chevron cursor while it moves');
  await page.mouse.move(800, 360, { steps: 3 }); await wait(page, 120); s = await lc(page);
  const vStop = s.view.cx; await wait(page, 300); s = await lc(page);
  check(!s.edge.dir && Math.abs(s.view.cx - vStop) < 0.01 && await cursorCss(page) === 'crosshair', 'edge: back on the middle it stops at once, the crosshair again');
  await page.mouse.down(); await page.mouse.move(980, 360, { steps: 5 });
  check(await cursorCss(page) === 'grabbing', `cursor: the hand only while a drag holds the map (${await cursorCss(page)})`);
  await page.mouse.up(); await wait(page, 200);
  check(await cursorCss(page) === 'crosshair', 'cursor: back to the crosshair on release');

  // a short sail: her wake
  await pickMode(page, 'sail');   // the panel: Set sail starts the selected mode (owner, 2026-11-18)
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForFunction(() => (window.__velia.m4.ui.services.get('mapWake')?.count ?? 0) >= 18, null, { timeout: 120000, polling: 500 }).catch(() => {});   // about 220 m sailed
  const wn = await page.evaluate(() => window.__velia.m4.ui.services.get('mapWake').count);
  check(wn >= 4, `wake: a short sail leaves her wake (${wn} points, one each 12 m)`);
  await openMenu(page);
  await page.mouse.move(160, 450); await wait(page, 200);
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'), b = window.__velia.boat.state; c.setView({ center: { x: b.x - 70, z: b.z }, mpp: 1.4, animate: false }); });
  await wait(page, 700);
  await shot(page, '02-menu-wake-after-sail');
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ mpp: 3.2, animate: false }); c.recentre(); }); await wait(page, 700);

  // the west band, just right of the always-open panel: resting there moves the map west, like the other edges
  await page.mouse.move(700, 400, { steps: 4 }); await wait(page, 200); s = await lc(page);
  const vL = s.view, west = s.insets.left + 6;
  await page.mouse.move(west, 410, { steps: 6 }); await wait(page, 1100); s = await lc(page);
  check(s.edge.dir === 'w' && vL.cx - s.view.cx > 50 && s.insets.left >= 298, `edge: resting at the panel's edge (x ${west}) moves the map west; the panel stays (${(vL.cx - s.view.cx).toFixed(0)} m, ${s.edge.dir})`);
  await shot(page, 'edge-2-west-band-scrolling');
  await page.mouse.move(160, 450, { steps: 3 }); await wait(page, 300); s = await lc(page);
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

  // "where to?" (2026-11-25; the Layers popover since 2026-12-02): exactly Birthplaces · Anchorages; a chip shows its kind alone AND opens the nearest one's card,
  // Sail here first; a second tap the next nearest; the normal view returns when the card closes
  const barWords = () => page.evaluate(() => [...document.querySelectorAll('.lk-livechart .lkc-layers button[data-layer]')].map((b) => b.dataset.layer).join());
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
      pressed: [...document.querySelectorAll('.lkc-layers button[aria-checked=true]')].map((x) => x.dataset.layer) }; }, [id]);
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
    await escCard(page); await wait(page, 400);   // the card's close: Esc (the first folds the popover)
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
  await page.waitForFunction(() => window.__velia.m4.ui.services.get('pilot').mode === 'to', null, { timeout: 20000 }).catch(() => {});
  const a0 = await page.evaluate(() => { const p = window.__velia.m4.ui.services.get('pilot'), s = p.state, b = window.__velia.boat.state; return { mode: p.mode, d: s.target ? Math.hypot(s.target.x - b.x, s.target.z - b.z) : null }; });
  if (a0.mode === 'to') await page.waitForFunction((d0) => { const s = window.__velia.m4.ui.services.get('pilot').state, b = window.__velia.boat.state; return s.target && Math.hypot(s.target.x - b.x, s.target.z - b.z) < d0 - 10; }, a0.d, { timeout: 30000, polling: 500 }).catch(() => {});
  const a1 = await page.evaluate(() => { const s = window.__velia.m4.ui.services.get('pilot').state, b = window.__velia.boat.state; return s.target ? Math.hypot(s.target.x - b.x, s.target.z - b.z) : null; });
  check(a0.mode === 'to' && a1 != null && a1 < a0.d - 10, `NAV: sails to the chart's target (${a0.mode}; ${a0.d?.toFixed(0)} → ${a1?.toFixed(0)} m)`);
  await auto(page); await wait(page, 300);   // NAV off: the helm is the player's again
  await page.evaluate(() => window.__velia.beacon?.mark?.clear?.());

  // Plan route, then Make this the destination: the route draws (dashed, numbered); the panel lists it with Sail route and Clear route
  await openMenu(page);
  await page.evaluate(() => window.__velia.m4.ui.services.get('chart').planReady);
  const p1 = await spot(page, { dist: 300, lo: 8, wp: true });
  await clickAt(page, p1);
  await page.locator('.lk-livechart .lkc-card .more button[data-act=planRoute]').click();
  await page.waitForFunction(() => !window.__velia.m4.ui.services.get('liveChart').state.card, null, { timeout: 30000 }).catch(() => {});
  await wait(page, 300);
  const p2 = await spot(page, { dist: 280, lo: 8, from: p1, avoid: [p1], wp: true });
  await clickAt(page, p2);
  c = await lc(page);
  check(c.water?.actions.join() === 'addStop,makeDest', `route: a planned route's water card offers Add stop · Make this the destination (${c.water?.actions.join(', ')})`);
  await page.locator('.lk-livechart .lkc-card .more button[data-act=makeDest]').click();
  await page.waitForFunction(() => !window.__velia.m4.ui.services.get('liveChart').state.card, null, { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => (window.__velia.m4.ui.services.get('chart').course?.route ?? []).length >= 2, null, { timeout: 5000 }).catch(() => {});   // the second waypoint lands a beat after the card closes
  await wait(page, 300);
  const route = await page.evaluate(() => window.__velia.m4.ui.services.get('chart').course?.route ?? []);
  check(route.length === 2 && Math.hypot(route[0].x - p1.x, route[0].z - p1.z) < 60 && Math.hypot(route[1].x - p2.x, route[1].z - p2.z) < 60, `route: a destination and a new one after it, the route drawn through them (${route.map((w) => `${w.x.toFixed(0)},${w.z.toFixed(0)}`).join(' → ')})`);
  await page.mouse.move(160, 450); await wait(page, 300);
  const list = await page.evaluate(() => { const r = document.querySelector('#lk-load .lk-route'); return r && !r.hidden && r.getClientRects().length ? { n: r.querySelectorAll('li').length, go: !r.querySelector('[data-ra=go]').hidden, x: r.querySelectorAll('li .x').length } : null; });
  check(list?.n === 2 && list.go && list.x === 2, `route: the panel lists the two points, each with an x, and Sail route (${JSON.stringify(list)})`);
  await shot(page, '12-route-two-waypoints');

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
  // Clear route (the panel's list)
  await page.click('#lk-load .lk-route [data-ra=clear]'); await wait(page, 500);
  check((await page.evaluate(() => window.__velia.m4.ui.services.get('chart').course?.route.length ?? -1)) === 0, 'route: the panel\'s Clear route clears it');
  check(await page.evaluate(() => document.querySelector('#lk-load .lk-route')?.hidden === true), 'route: the panel\'s list goes with it');

  // Setup › Sail › your wake › forget
  await page.evaluate(() => window.__velia.m4.front.home.show('settings', false)); await wait(page, 400);
  await page.click('#lk-load .pg[data-page=settings] .tab[data-tab=sail]'); await wait(page, 300);
  const row = await page.evaluate(() => { const b = document.querySelector('#lk-load [data-set=wake] button'); const r = b?.getBoundingClientRect(); return b ? { text: b.textContent, vis: r.width > 0 && r.bottom <= innerHeight } : null; });
  check(row?.text === 'forget' && row.vis, `Setup: Sail › your wake › forget is on the page (${JSON.stringify(row)})`);
  await shot(page, '14-setup-forget-wake');
  await page.click('#lk-load [data-set=wake] button'); await wait(page, 200);
  const after = await page.evaluate(() => ({ n: window.__velia.m4.ui.services.get('mapWake').count, text: document.querySelector('#lk-load [data-set=wake] button').textContent, stored: localStorage.getItem('lakeshore.wake.v2') }));
  check(after.n <= 1 && after.text === 'forgotten' && after.stored === '{"v":2,"voyages":[]}', `Setup: forget clears the wake (she sails on: a new wake may start) (${JSON.stringify(after)})`);
  check(errors.length === 0, `desktop: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
// ---------------- the wake keeps the last 3 voyages (owner, 2026-11-19): reload four times, a voyage each ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
  const sail = (n) => page.evaluate((n) => { const w = window.__velia.m4.ui.services.get('mapWake'); for (let i = 0; i <= 30; i++) w.sample(-300 + i * 14, -420 + n * 150 - i * 6); w.save(); }, n);   // a 420 m line, a row apart for each voyage
  const keep = () => page.evaluate(() => { const w = window.__velia.m4.ui.services.get('mapWake'); return { voyages: w.voyages.length, firsts: w.voyages.map((o) => o.segs[0][0][1]), stored: JSON.parse(localStorage.getItem('lakeshore.wake.v2')).voyages.length }; });
  const reload = async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.services.get('mapScreen'), null, { timeout: 240000 });
    await page.waitForFunction(() => document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000 });
    await wait(page, 1200);
  };
  await page.evaluate(() => localStorage.removeItem('lakeshore.wake.v2'));
  await reload();   // a clean start
  await sail(0); await reload();
  await sail(1); await reload();
  let k = await keep();
  check(k.voyages === 2 && k.stored === 2, `wake: two reloaded voyages are both kept (${JSON.stringify(k)})`);
  await sail(2); await reload();
  k = await keep();
  check(k.voyages === 3 && k.stored === 3, `wake: three voyages are kept (${JSON.stringify(k)})`);
  await reload();   // a reload that never sails adds none
  check((await keep()).voyages === 3, 'wake: a reload with no sailing keeps the same three');
  await sail(3); await reload();   // the 4th voyage drops the oldest
  k = await keep();
  check(k.voyages === 3 && k.stored === 3 && k.firsts.join() === [-270, -120, 30].join(), `wake: the 4th voyage drops the oldest, the newest 3 stay in order (${JSON.stringify(k)})`);
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ center: { x: -100, z: -240 }, mpp: 2.6, animate: false }); }); await wait(page, 900);
  await shot(page, '17-wake-last-three-voyages');
  check(errors.length === 0, `wake voyages: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
// ---------------- a phone: the box's Layers button ----------------
{
  const { ctx, page, errors } = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
  await page.evaluate(() => { const w = window.__velia.m4.ui.services.get('mapWake'); const seg = []; for (let i = 0; i <= 40; i++) seg.push([140 + i * 14, -140 - i * 12]); w.seed([seg]); });
  await wait(page, 1300);
  const b = await page.evaluate(() => { const e = document.querySelector('.lk-livechart .lkc-lyb'); const r = e?.getBoundingClientRect(); return e ? { w: r.width, h: r.height, x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; });
  check(b && b.w >= 44 && b.h >= 44 && await page.evaluate(() => !!document.querySelector('.lk-livechart .lkc-ctl > .lkc-lyb:first-child')), `phone: one Layers button in the box, 44 px, over + and − as on a desktop (${JSON.stringify(b)})`);
  check((await lc(page)).edge?.on === false, 'phone: no edge pan (a finger has no hover)');
  await shot(page, '15-phone-wake-layers-button');
  if (b) await page.touchscreen.tap(b.x, b.y);
  await wait(page, 300);
  const grid = await page.evaluate(() => { const g = document.querySelector('.lk-livechart .lkc-layers'), r = g.getBoundingClientRect(), box = document.querySelector('.lk-livechart').getBoundingClientRect(); const bs = [...g.querySelectorAll('button[data-layer]')].map((x) => x.getBoundingClientRect());
    return { shown: !g.hidden, minH: Math.min(...bs.map((q) => q.height)), inBox: r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.left >= box.left - 1, legend: !!g.querySelector('.lkc-legend-in li') }; });
  check(grid.shown && grid.minH >= 44 && grid.inBox && grid.legend, `phone: the popover opens inside the box, every toggle 44 px, the legend under them (${JSON.stringify(grid)})`);
  await shot(page, '16-phone-layers-grid');
  const t = await page.evaluate(() => { const r = document.querySelector('.lkc-layers button[data-layer=anchorages]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.touchscreen.tap(t.x, t.y); await wait(page, 400);
  check((await lc(page)).ux.layers.join() === 'anchorages', 'phone: a toggle works (Anchorages alone)');
  check(await page.evaluate(() => [...document.querySelectorAll('.lk-livechart .lkc-layers button[data-layer]')].map((b) => b.dataset.layer).join() === 'birthplaces,anchorages'), 'phone: the popover holds the same two toggles (Birthplaces, Anchorages)');
  const pc = await lc(page);
  check(/^an-/.test(pc.selected ?? '') && pc.card?.action != null, `phone: a chip tap opens the nearest card too (${pc.selected}, ${JSON.stringify(pc.card)})`);
  check(errors.length === 0, `phone: no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
