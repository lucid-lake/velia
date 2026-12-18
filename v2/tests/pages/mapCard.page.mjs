// The card on the live map (Phase 2b; v2/ui/chart/mapScreen.js, liveChart.js), on the real v2 page:
//   1280 × 720, mouse   the entrance: the live chart fills the window behind the slim left panel (VELIA, the voyage line, the mode pill,
//                       CHART LOG KEYS SETUP, one foot row); the first visit is one tap (Sail): the map zooms into the Off Fannette pin and she
//                       starts there on open water, under way; on a bay page (BAY: ?birth=fannette, as a pick on another detail level reloads the page) a pin
//                       tapped is the pick (the voyage line follows) and Sail then starts there; the zoom-in runs (about 0.9 s) and the page
//                       ends in play; reduced motion is a cut
//   in play             Esc opens the same screen centred on the boat, the panel never covers her, the ground is glass over the live lake;
//                       a pin's one action, Start here, moves her and closes the menu; Esc closes the map's card first
//   keyboard            the map is a tab stop: Tab walks the pins, Enter opens one's card
//   ?livechart=0        today's card with its mini chart (one release)
//   844 × 390, 667 × 375, touch   the phone card (layout A) keeps its thumb column; the chart sits in the left box; the first visit is one
//                       tap; in play the map is opaque with the lake paused; a pin then Start here moves her
// Run by `npm run test:pages:v2 -- mapCard` (LAKESHORE_BASE set), or node v2/tests/pages/mapCard.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';
import { coverBox, CONTROLS_PX } from '../../ui/chart/chartModel.js';
import { LAKE_BOX } from '../../ui/lakeBox.js';
import { WIDE } from '../../ui/chart/ground.js';
import { WIDE_BAKE } from '../../ui/chart/sheetData.js';
const PHONE_COVER = coverBox(WIDE_BAKE.phone.box, WIDE.fadeM);   // the ground a phone draws (the far ground less its fade, the extent north and south)

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;   // [--shots <dir>]: the race pin's card, one still
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const DESK = { viewport: { width: 1280, height: 720 } };
const phone = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });

async function open(opt, query = '?mode=sail&hour=15&seed=1&attract=0&chartground=webp', { live = true } = {}) {
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
  await page.goto(`${BASE}/${query}`, { waitUntil: 'load' });
  await page.waitForFunction((l) => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front?.birthplaceCard && (!l || window.__velia.m4.ui.services.get('mapScreen')), live, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000 });
  // the cold load's hold (ui/loadWords.js, 2026-11-21): the card stays hidden (visibility) under the still, the facts
  // and a phone's advice (each line its 3 s turn) until the card's layout is there; a tap before it lifts lands on nothing
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-lk-hold'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const lakeCentre = (page) => page.evaluate((B) => { const c = window.__velia.m4.ui.services.get('liveChart'), r = document.querySelector('.lk-livechart canvas').getBoundingClientRect(), q = c.toClient((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2); return { x: q.x - r.left, y: q.y - r.top }; }, LAKE_BOX);
const boat = (page) => page.evaluate(() => { const s = window.__velia.boat.state; return { x: s.x, z: s.z }; });
const voyage = (page) => page.evaluate(() => document.querySelector('#lk-load .lk-sum').innerText.replace(/\s+/g, ' ').replace(/^Lake and boat: /, '').trim());
const chartState = (page) => page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return { ...c.state, shown: c.shown }; });
const pinAt = (page, id) => page.evaluate((id) => { const r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === id); return window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z); }, id);
const rect = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }, sel);
const near = (b, [x, z], m = 90) => Math.hypot(b.x - x, b.z - z) < m;
const PLACE = { fannette: [210, 50], narrows: [800, -910], harbour: [12897.15, -552.81] };
// the starts the first view frames (within 18 km of Off Fannette: v2/ui/chart/chartModel.js FRAME.nearM); the north shore's two are pins past the view
const NEAR = ['bp-fannette', 'bp-narrows', 'bp-ski-run', 'bp-harbour'];
// a page that starts in the bay (the first visit starts Off Fannette in the bay too; a pin picked on the entrance in another
// level reloads the page, and WELCOMED would wipe that pick): the tests of the bay's pins start here
const BAY = '?mode=sail&hour=15&seed=1&attract=0&chartground=webp&birth=fannette';
// the panel (desktop, tablet): a mode press selects it and Set sail starts it (owner, 2026-11-18: "bring back the ENTER / RESUME button");
// the phone card: a tap on the mode enters it
const goShown = (page) => page.evaluate(() => !!document.querySelector('#lk-load .lk-go')?.getClientRects().length);
const sailClick = (page, tap = false) => pickMode(page, 'sail', { tap });
// the panel's float plan: the ledger's rows (waters, vessel, start, the ship's clock, the weather and wind)
// the vessel row: the chosen button; the starts: the lit tile's name (its words, not Tessie's mark's title)
const ledger = (page) => page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-ledger > .lr')].filter((b) => b.getClientRects().length).map((b) => {
  if (b.matches('.sl')) { const n = b.querySelector('[aria-checked=true] .nm b'); return n ? [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join('').trim() : ''; }
  return (b.querySelector('.v') ?? b.querySelector('[data-vb][aria-checked=true]')).textContent.trim(); }));

// ---------------- the opening view after a pick: always the whole lake ----------------
{
  const { ctx, page } = await open(DESK, '?mode=sail&hour=15&seed=1&attract=0&chartground=webp&birth=tahoe-city');
  const panel = await rect(page, '#lk-load .lk-card'), want = [panel.w + (1280 - CONTROLS_PX - panel.w) / 2, 360];
  const a = await lakeCentre(page), m0 = (await chartState(page)).view.mpp;
  check(Math.abs(a.x - want[0]) <= 1.5 && Math.abs(a.y - want[1]) <= 1.5, `reload on Off Tahoe City: still the whole lake, centred (${a.x.toFixed(1)}, ${a.y.toFixed(1)} for ${want[0].toFixed(1)}, ${want[1]})`);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.services.get('mapScreen'), null, { timeout: 240000 });
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-lk-hold'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const b = await lakeCentre(page), m1 = (await chartState(page)).view.mpp;
  check(Math.abs(b.x - want[0]) <= 1.5 && Math.abs(b.y - want[1]) <= 1.5 && Math.abs(m1 - m0) < 1e-6, `a second reload: the same whole-lake view (${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${m1.toFixed(2)} m/px)`);
  await ctx.close();
}

// ---------------- 1280 × 720 ----------------
{
  const { ctx, page, errors } = await open(DESK, BAY);
  const s = await chartState(page), panel = await rect(page, '#lk-load .lk-card');
  check(s.shown && s.mode === 'entrance' && s.w === 1280 && s.h === 720, `desk: the live chart fills the window behind the card (${s.w}×${s.h}, ${s.mode}, shown ${s.shown})`);
  check(panel && panel.l === 0 && panel.t === 0 && panel.h === 720 && panel.w >= 300 && panel.w <= 360, `desk: the card is the slim left panel, full height (${panel?.w}×${panel?.h})`);
  check(s.insets.left === Math.round(panel.w) || Math.abs(s.insets.left - panel.w) < 2, `desk: the chart keeps the panel's width clear (inset ${s.insets.left})`);
  const parts = await page.evaluate(() => {
    const vis = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    return { word: vis('#lk-load .lk-word'), hero: vis('#lk-load .lk-hero'), free: !!document.querySelector('#lk-load .lk-free'), sum: vis('#lk-load .lk-ledger [data-lr=place] [data-st]'), picks: vis('#lk-load .lk-picks') || vis('#lk-load .lk-row.plan'),
      links: [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((b) => b.getClientRects().length).map((b) => [b.getBoundingClientRect(), b.innerText.trim()]).sort((p, q) => p[0].top - q[0].top || p[0].left - q[0].left).map((p) => p[1]),
      oneRow: (() => { const r = [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect()); return r.length > 0 && r.every((x) => Math.abs(x.top - r[0].top) < 2 && x.height <= 44); })(), go: document.querySelector('#lk-load .lk-go')?.getClientRects().length ? document.querySelector('#lk-load .lk-go').innerText.trim() : null, sup: vis('#lk-load .lk-sup'), gh: vis('#lk-load .lk-foot .lk-gh'), about: vis('#lk-load .lk-news'),
      ver: document.querySelector('#lk-load .lk-ver')?.dataset.short ?? null, mini: vis('#lk-load .lk-bp') };
  });
  check(parts.word && parts.hero && !parts.free && parts.sum && parts.picks && parts.sup && parts.gh && parts.about && !parts.mini, `desk: VELIA, the slogan (no "Free · no sign-up", 2026-11-24), the float plan, the mode pill and the foot are there; the card's mini chart is not (${JSON.stringify(parts)})`);
  check(parts.links.join(' ').toLowerCase() === 'setup keys photobook logbook' && parts.oneRow, `desk: SETUP KEYS PHOTOBOOK LOGBOOK in one row, no CHART (the screen is the chart) (${parts.links.join(' ')})`);
  check(/^set sail$/i.test(parts.go ?? ''), `desk: Set sail is the panel's one primary action (${parts.go})`);
  const foot = await page.evaluate(() => { const f = document.querySelector('#lk-load .lk-foot'), c = document.querySelector('#lk-load .lk-card').getBoundingClientRect(); return [...f.children].filter((e) => e.getClientRects().length).every((e) => e.getBoundingClientRect().right <= c.right + 1); });
  check(foot, 'desk: the foot is one row inside the panel');
  const lg = await ledger(page);
  check(lg.length === 3 && /^Sail/.test(lg[0]) && lg[1] === 'Off Fannette' && /^4 Jul · 15:0\d · (Clear|Fair|Storm)( · (\d+ kn )?[NESW]{1,2})?$/.test(lg[2]), `desk: the float plan's rows (owner, 2026-11-20): activity, start, one conditions row: the clock, the weather and wind (${lg.join(' | ')})`);
  // the opening view (2026-12-05): the whole lake, its box centred in the free part (the panel on the left, the + / − column on the right),
  // every start in view, whichever start is chosen (wholeLakeView, chartModel.js)
  const free = { l: panel.w, r: 1280 - CONTROLS_PX, t: 0, b: 720 };
  const pins = s.pois.filter((p) => p.kind === 'birthplace');
  check(pins.length >= 7 && pins.every((p) => p.px >= free.l && p.px <= free.r && p.py >= free.t && p.py <= free.b), `desk: every start is a pin in the free part of the map (${pins.map((p) => `${p.id}@${p.px | 0},${p.py | 0}`).join(' ')})`);
  const lakeAt = await lakeCentre(page), want = [free.l + (free.r - free.l) / 2, 360];
  check(Math.abs(lakeAt.x - want[0]) <= 1.5 && Math.abs(lakeAt.y - want[1]) <= 1.5, `desk: the lake's centre (${lakeAt.x.toFixed(1)}, ${lakeAt.y.toFixed(1)}) is the free part's (${want[0].toFixed(1)}, ${want[1]})`);
  check(s.sheets.includes('lake') && s.labels.some((l) => l.id === 'n-tahoe' && l.shown), `desk: the first view is on the drawn paper (the lake's sheet), Lake Tahoe named on it (${s.sheets.join(', ')})`);

  // the lake fact left the map (2026-12-03): nothing prints over the pins
  check(!(await page.evaluate(() => !!document.querySelector('.lkc-fact'))), 'desk: no lake fact line on the map or the panel');

  // the owner's help for a map you may not know moves: the + / − pair, the crosshair cursor, the one-time hint
  check(await page.evaluate(() => document.querySelector('.lkc-hint').textContent === 'Scroll to zoom · drag or W A S D to move'), 'help: the hint reads "Scroll to zoom · drag or W A S D to move" on a desktop');
  check(await page.evaluate(() => window.__velia.m4.front.home && !!document.querySelector('.lkc-ctl .lkc-zb[aria-label="Zoom in"]') && !!document.querySelector('.lkc-ctl .lkc-zb[aria-label="Zoom out"]')), 'help: the + and − buttons stand over the recentre chip');
  const m0 = (await chartState(page)).view.mpp;
  await page.click('.lkc-zb[aria-label="Zoom in"]'); await page.waitForTimeout(500);
  const m1 = (await chartState(page)).view.mpp;
  await page.click('.lkc-zb[aria-label="Zoom out"]'); await page.waitForTimeout(500);
  const m2 = (await chartState(page)).view.mpp;
  check(m1 < m0 * 0.8 && m2 > m1 * 1.3, `help: + zooms in and − zooms out (${m0.toFixed(2)} → ${m1.toFixed(2)} → ${m2.toFixed(2)})`);
  await page.focus('.lkc-zb[aria-label="Zoom in"]');
  check(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Zoom in'), 'help: the buttons take the keyboard focus');
  check(await page.evaluate(() => getComputedStyle(document.querySelector('.lk-livechart canvas')).cursor === 'crosshair'), 'help: the crosshair over the map at rest (owner 2026-11-18: the hand only while dragging; mapUx.page.mjs checks the drag)');
  await page.mouse.move(900, 500); await page.mouse.down(); await page.mouse.move(850, 480, { steps: 4 });
  check(await page.evaluate(() => document.querySelector('.lk-livechart').hasAttribute('data-drag') && getComputedStyle(document.querySelector('.lk-livechart canvas')).cursor === 'grabbing'), 'help: grabbing while dragging');
  await page.mouse.up();
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.show(false); c.show(true); });
  check(await page.evaluate(() => document.querySelector('.lkc-hint').textContent === 'Scroll to zoom · drag or W A S D to move' && document.querySelector('.lkc-hint').hasAttribute('data-on')), 'help: the usage line stays, and shows again on every open (never faded, never marked seen)');
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); const b = window.__velia.m4.ui.services.get('birthplace'); c.setView({ center: { x: 700, z: -500 }, mpp: 3.5, animate: false }); });

  // a pin tapped is the pick; Sail then starts there
  const at = await pinAt(page, 'fannette');
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(350);
  await page.mouse.click(at.x, at.y); await page.waitForTimeout(500);
  const sel = await chartState(page);
  check(sel.selected === 'bp-fannette' && sel.card?.action === 'Start here', `desk: a pin opens its card with one action (${sel.selected}, ${sel.card?.action})`);
  check(await page.evaluate(() => window.__velia.birthplaces.chosen === 'fannette' && window.__velia.birthplaces.current === 'fannette'), 'desk: tapping the pin is the pick');
  check((await ledger(page))[1] === 'Off Fannette', `desk: the float plan's start row follows (${(await ledger(page))[1]})`);
  check(near(await boat(page), PLACE.fannette), `desk: she is at Off Fannette before Sail (${JSON.stringify(await boat(page))})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check((await chartState(page)).card === null && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'home'), 'desk: Esc closes the pin card first; the card stays');

  // Sail: the zoom into the pin, the lake, play
  await page.evaluate(() => {
    window.__zoom = [];
    const root = document.getElementById('lk-load'), c = window.__velia.m4.ui.services.get('liveChart'), t0 = performance.now();
    const f = () => { window.__zoom.push([Math.round(performance.now() - t0), root.dataset.state, +c.state.view.mpp.toFixed(3)]); if (window.__zoom.length < 70) setTimeout(f, 40); };
    f();
  });
  await sailClick(page);
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const z = await page.evaluate(() => window.__zoom), out = z.filter((r) => r[1] === 'out');
  const first = out[0]?.[2], last = out.at(-1)?.[2];
  check(out.length >= 8 && first > last * 1.2 && last <= 1.7, `zoom: on the mode press the map zooms into the pin as the shell fades (${first} → ${last} m/px over ${out.length} samples)`);
  const t = out.find((r) => r[2] <= 1.62)?.[0] ?? 9999, t0 = out[0]?.[0] ?? 0;
  check(t - t0 <= 1100, `zoom: it settles within about a second of the press (${t - t0} ms)`);
  check(near(await boat(page), PLACE.fannette, 120), `play: Sail starts at the picked pin (${JSON.stringify(await boat(page))})`);
  const f0 = await page.evaluate(() => window.__velia.frames); await page.waitForTimeout(1200);
  check(await page.evaluate((f) => window.__velia.frames > f + 10 && !document.documentElement.hasAttribute('data-lake-paused'), f0), 'play: the lake draws on (a desktop never pauses it)');
  check(!(await chartState(page)).shown, 'play: the chart stops when the shell is gone (no frame loop)');

  // Esc: the same screen, the boat clear of the panel
  await page.waitForTimeout(3000);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  const m = await chartState(page), mp = await rect(page, '#lk-load .lk-card'), b = await boat(page);
  const bpx = await page.evaluate(({ x, z }) => window.__velia.m4.ui.services.get('liveChart').toClient(x, z), b);
  check(m.shown && m.mode === 'play' && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'menu'), `menu: Esc opens the same screen over the lake (mode ${m.mode})`);
  check(bpx.x > mp.r + 40 && bpx.x < 1280 - 40 && bpx.y > 40 && bpx.y < 680, `menu: the boat is on the map, clear of the panel (boat at ${bpx.x | 0}, ${bpx.y | 0}; the panel ends at ${mp.r | 0})`);
  check(Math.abs(bpx.x - (mp.r + (1280 - mp.r) / 2)) < 60, `menu: centred in what the panel leaves (${bpx.x | 0} vs ${(mp.r + (1280 - mp.r) / 2) | 0})`);
  check(await page.evaluate(() => document.querySelector('.lk-livechart').hasAttribute('data-glass') && getComputedStyle(document.querySelector('.lk-livechart')).backdropFilter.includes('blur')), 'menu: the water is glass over the live lake (90 %, blurred)');
  const f1 = await page.evaluate(() => window.__velia.frames); await page.waitForTimeout(800);
  check(await page.evaluate((f) => window.__velia.frames > f + 5, f1), 'menu: the lake keeps rendering under the glass on a desktop');

  // a pin in play: Start here
  const vk = await pinAt(page, 'narrows');
  await page.mouse.move(vk.x, vk.y); await page.waitForTimeout(300); await page.mouse.click(vk.x, vk.y); await page.waitForTimeout(400);
  check(await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'menu') && (await chartState(page)).card?.action === 'Start here', 'menu: a click on a pin opens its card, Start here; the menu stays open');
  const logos = await page.evaluate(() => [...document.querySelectorAll('.lkc-card .lg svg')].map((e) => ({ l: e.getAttribute('aria-label'), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })));
  const clear = (name) => logos.some((q) => q.l === name && q.h >= 15);
  check(clear('A Sail start') && clear('A start'), `menu: a start's card carries its pin and its activity logo beside the title, clear at 15 px or more (${JSON.stringify(logos)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  check((await chartState(page)).card === null && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'menu'), 'menu: Esc closes the map\'s card first, the menu stays');
  await page.mouse.click(vk.x, vk.y); await page.waitForTimeout(400);
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForFunction(() => window.__velia.birthplaces.current === 'narrows', null, { timeout: 15000 });
  await page.waitForTimeout(1800);
  check(near(await boat(page), PLACE.narrows, 140), `menu: Start here moves her to The narrows (${JSON.stringify(await boat(page))})`);
  check(await page.evaluate(() => ['gone'].includes(document.getElementById('lk-load').dataset.state) || document.getElementById('lk-load').hasAttribute('data-off')), 'menu: the menu closes so the move is seen');
  check(errors.length === 0, `desk: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- the first visit: one tap ----------------
{
  const { ctx, page, errors } = await open(DESK);
  const lg0 = await ledger(page), pinOn = await page.evaluate(() => window.__velia.birthplaces.current);
  check(pinOn === 'fannette' && lg0[1] === 'Off Fannette', `first visit: the lit pin and the float plan's start row are Off Fannette (${pinOn}, ${lg0[1]})`);
  await page.evaluate(() => {
    window.__zoom = [];
    const root = document.getElementById('lk-load'), c = window.__velia.m4.ui.services.get('liveChart');
    const f = () => { const v = c.state.view; window.__zoom.push([root.dataset.state, v.cx, v.cz, v.mpp]); if (window.__zoom.length < 70) setTimeout(f, 40); };
    f();
  });
  await sailClick(page);   // one tap
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const zo = (await page.evaluate(() => window.__zoom)).filter((r) => r[0] === 'out').at(-1);
  check(!!zo && Math.hypot(zo[1] - PLACE.fannette[0], zo[2] - PLACE.fannette[1]) < 20 && zo[3] <= 1.7, `first visit: the map zooms into the Off Fannette pin (${JSON.stringify(zo)})`);
  const way = await page.evaluate(() => ({ berthed: !!window.__velia.sea?.berthed, sog: window.__velia.boat.state.sog ?? 0 }));
  check(near(await boat(page), PLACE.fannette) && !way.berthed && way.sog > 1, `first visit: one tap (Sail) and she sails Off Fannette on open water, way on (${JSON.stringify(await boat(page))}, ${JSON.stringify(way)})`);
  check(errors.length === 0, `first visit: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- the panel's go button and float plan (owner, 2026-11-18) ----------------
{
  const { ctx, page, errors } = await open(DESK, BAY);
  await page.click('#lk-load .lk-pick[data-mode=cruise]'); await page.waitForTimeout(300);
  const sel = await page.evaluate(() => ({ st: document.getElementById('lk-load').dataset.state, lit: document.querySelector('#lk-load .lk-pick[aria-checked=true]')?.dataset.mode }));
  check(sel.st === 'home' && sel.lit === 'cruise', `go: a mode press on the panel selects it and stays on the entrance (${JSON.stringify(sel)})`);
  await page.click('#lk-load .lk-pick[data-mode=sail]'); await page.waitForTimeout(200);
  // the conditions plate: the one conditions row (owner, 2026-11-20) opens it beside the panel (Time of day, Weather, Wind); Esc closes it first
  await page.click('#lk-load .lk-ledger [data-lr=cond]'); await page.waitForTimeout(400);
  const pl = await page.evaluate(() => { const p = document.querySelector('#lk-load .lk-cond'), c = document.querySelector('#lk-load .lk-card').getBoundingClientRect(), b = p?.getBoundingClientRect();
    return { shown: !!p && !p.hidden, left: b ? b.left - c.right : null, groups: [...(p?.querySelectorAll('[role=radiogroup]') ?? [])].map((g) => g.getAttribute('aria-label')), times: [...(p?.querySelectorAll('[data-pc^="time:"]') ?? [])].map((t) => t.textContent),
      bg: p ? getComputedStyle(p).backgroundColor : null, ink: p ? getComputedStyle(p).color : null, cut: [...(p?.querySelectorAll('button, h3 > *, .nm, .rg') ?? [])].filter((e) => e.checkVisibility() && (() => { const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(), b = e.getBoundingClientRect(); return t.width > b.width + 1 || (getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1); })()).map((e) => e.textContent.trim()),
      expanded: document.querySelector('#lk-load [data-lr=cond]').getAttribute('aria-expanded') }; });
  check(pl.shown && pl.left >= 0 && pl.left < 30 && pl.groups.join() === 'Time of day,Weather,Wind' && pl.times.join() === 'Dawn,Midday,Golden,Night' && pl.expanded === 'true', `plate: the conditions row opens the quick picks beside the panel (${JSON.stringify(pl)})`);
  check(pl.bg === 'rgba(228, 218, 198, 0.97)' && !pl.cut.length, `plate: the chart's sand paper; no text cut (${pl.bg}; ${pl.cut.join(', ')})`);
  check(pl.ink === 'rgb(28, 35, 64)', `plate: navy ink on the sand, not the in-game sheet's cream (${pl.ink})`);
  // the sun on the plate drags too: let go near 13:00, the clock goes to Midday
  {
    const g = await page.evaluate(() => { const a = document.querySelector('#lk-load .lk-cond .arc').getBoundingClientRect(); return { l: a.left, t: a.top, w: a.width }; });
    const xAt = (h) => g.l + 6 + (g.w - 12) * h / 24;
    await page.mouse.move(xAt(9), g.t + 40); await page.mouse.down(); await page.mouse.move(xAt(12.6), g.t + 22, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(1500);
    const hd = await page.evaluate(() => ((window.__velia.m4.ui.services.get('conditions').hour() % 24) + 24) % 24);
    check(hd >= 13 && hd < 13.2, `plate: the sun dragged near noon lands on Midday (${hd.toFixed(2)})`);
  }
  const h0 = await page.evaluate(() => window.__velia.m4.ui.services.get('conditions').hour());
  await page.click('#lk-load .lk-cond [data-pc="time:night"]'); await page.waitForTimeout(1500);
  const h1 = await page.evaluate(() => window.__velia.m4.ui.services.get('conditions').hour());
  check(((h1 % 24) + 24) % 24 > 22 && ((h1 % 24) + 24) % 24 < 23, `plate: Night sets the clock before she sails (${h0.toFixed(2)} → ${h1.toFixed(2)})`);
  check(/22:3\d( ·|$)/.test((await ledger(page))[2]), `plate: the conditions row reads the new time (${(await ledger(page))[2]})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check(await page.evaluate(() => document.querySelector('#lk-load .lk-cond').hidden && document.getElementById('lk-load').dataset.state === 'home'), 'plate: Esc closes the plate first; the panel stays');
  // phase 0: every row opens the same side plate; one at a time; captions on the groups
  const plate = () => page.evaluate(() => { const p = document.querySelector('#lk-load .lk-cond'), c = document.querySelector('#lk-load .lk-card').getBoundingClientRect(), b = p?.getBoundingClientRect();
    return { shown: !!p && !p.hidden, kind: p?.dataset.kind ?? null, left: b ? b.left - c.right : null, caps: [...(p?.querySelectorAll('h3') ?? [])].map((x) => x.textContent), cells: [...(p?.querySelectorAll('[data-pc]') ?? [])].map((x) => `${(x.querySelector('.nm') ?? x).textContent.trim()}${x.disabled ? '(off)' : ''}${x.getAttribute('aria-checked') === 'true' ? '*' : ''}`),
      open: [...document.querySelectorAll('#lk-load .lk-ledger .lr[aria-expanded=true]')].map((x) => x.dataset.lr) }; });
  await page.click('#lk-load .lk-ledger [data-lr=cond]'); await page.waitForTimeout(300);
  const pc = await plate();
  check(pc.kind === 'cond' && pc.caps.join() === 'Time of day,Weather,Wind', `plates: the conditions plate wears its captions (${pc.caps.join()})`);
  await page.click('#lk-load .lk-ledger [data-vb=halcyon]'); await page.waitForTimeout(300);   //: the vessel row's buttons (no plate)
  const vb = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-ledger [data-lr=vessel] [data-vb]')].map((b) => `${b.textContent.trim()}${b.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
  check(!(await plate()).shown && vb.join() === 'Saila 28 ft sloop*,Tessiethe lake monster,Glidersilent flight over the lake', `the vessel row: Sail | Tessie | Glider, Sail chosen; a press closes the open plate and opens none (${vb.join('|')})`);
  // the activity legend and its options in the chart's language: no fill over an activity, the chosen one's amber cartouche; the chosen
  // option's cell amber (the option row's one fill, no pip); Set sail the card's other amber fill
  {
    const ac = await page.evaluate(() => { const am = (c) => c === 'rgb(247, 192, 96)', root = document.getElementById('lk-load');
      const tabs = [...root.querySelectorAll('.lk-ledger [data-vb]')].map((b) => ({ fill: getComputedStyle(b).backgroundColor, disc: getComputedStyle(b.querySelector('svg .cart')).fill, on: b.getAttribute('aria-checked') === 'true',
        cut: [...b.querySelectorAll('.nm b, .nm i')].some((t) => t.scrollWidth > t.clientWidth + 1) }));
      const picks = [...root.querySelectorAll('.lk-row.plan .lk-pick')].map((b) => ({ fill: getComputedStyle(b).backgroundColor, pip: getComputedStyle(b, '::before').backgroundColor, on: b.getAttribute('aria-checked') === 'true' }));
      const fills = [...root.querySelectorAll('.lk-card *')].filter((e) => e.checkVisibility() && am(getComputedStyle(e).backgroundColor) && e.getBoundingClientRect().width > 40).map((e) => e.className);
      return { tabs, picks, fills, am: tabs.map((t) => am(t.disc)), pm: picks.map((p) => p.on === am(p.fill) && !am(p.pip)) }; });
    check(ac.tabs.every((t) => !/247, 192/.test(t.fill) && !t.cut) && ac.am.join() === 'true,false,false' && ac.pm.every(Boolean)
      && ac.fills.length === 2 && ac.fills.some((c) => /lk-go/.test(c)) && ac.fills.some((c) => /lk-pick/.test(c)),
      `activity legend and its options: one amber cartouche, the chosen mode's cell the option row's one amber fill (no pip), Set sail the other (${JSON.stringify(ac)})`);
  }
  await page.click('#lk-load .lk-ledger [data-lr=cond]'); await page.waitForTimeout(300);
  await page.mouse.click(900, 400); await page.waitForTimeout(250);
  check(!(await plate()).shown && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'home'), 'plates: a click outside closes the plate');
  // the starts on the card: a tile per start Just sail can use, Off Fannette with Tessie's mark; a pick selects its pin like a click (the
  // entrance picks it); no start
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-ledger [data-lr=place] [data-st]')].map((x) => `${x.querySelector('.nm b').textContent.trim()}${x.querySelector('.tg') ? '~' : ''}${x.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
  check(tiles.length === 7 && tiles.includes('Zephyr Cove') && tiles.includes('Off Ski Run') && tiles.includes('Lakeside Marina') && tiles.some((c) => /^Off Fannette\b.*~\*?$/.test(c)) && !tiles.includes('Surprise me'),
    `starts: the card lists the birthplaces, no Surprise me (${tiles.join('|')})`);
  await page.click('#lk-load .lk-ledger [data-st="fannette"]'); await page.waitForTimeout(900);
  const afterPick = await page.evaluate(() => ({ sel: window.__velia.m4.ui.services.get('liveChart').state.selected, chosen: window.__velia.m4.ui.services.get('birthplace').chosen, st: document.getElementById('lk-load').dataset.state,
    lit: document.querySelector('#lk-load .lk-ledger [data-st][aria-checked=true]')?.dataset.st }));
  check(afterPick.sel === 'bp-fannette' && afterPick.chosen === 'fannette' && afterPick.st === 'home' && afterPick.lit === 'fannette', `starts: a tile's pick selects and lights its pin and its tile and does not start (${JSON.stringify(afterPick)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // Set sail: the first visit's one press; the mode is remembered
  await page.click('#lk-load .lk-go');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1')).lastMode === 'sail'), 'go: Set sail enters the selected mode and remembers it (settings lastMode)');
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  const rs = await page.evaluate(() => ({ st: document.getElementById('lk-load').dataset.state, go: document.querySelector('#lk-load .lk-go')?.innerText.trim(), focus: document.activeElement?.classList.contains('lk-go') }));
  check(rs.st === 'menu' && /^resume$/i.test(rs.go) && rs.focus, `menu: Resume stands where Set sail was and takes the focus (${JSON.stringify(rs)})`);
  await page.click('#lk-load .lk-go'); await page.waitForTimeout(800);
  check(await page.evaluate(() => !window.__velia.m4.front.home.isOpen), 'menu: Resume goes back to the lake');
  // the cockpit's chart dial opens the same screen (owner, 2026-11-18)
  const dial = await page.evaluate(() => { const b = document.querySelector('.lk-inst[data-k=chart]'); if (!b) return false; b.click(); return true; });
  await page.waitForTimeout(1200);
  check(dial && await page.evaluate(() => window.__velia.m4.front.home.isOpen && window.__velia.m4.ui.services.get('liveChart').state.mode === 'play' && !window.__velia.m4.ui.services.get('chart')?.chart?.toggle?.pinned), 'dial: a click on the chart dial opens the live map with the panel (the menu), not the old enlarged chart');
  check(errors.length === 0, `go: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- Start here enters (owner, 2026-11-19): a click selects, the card's button, Enter and a double click start ----------------
for (const how of ['button', 'dblclick', 'keyboard']) {
  const { ctx, page, errors } = await open(DESK, BAY);
  const state = () => page.evaluate(() => ({ st: document.getElementById('lk-load').dataset.state, mode: window.__velia?.mode?.now?.() ?? null }));
  await page.click('#lk-load .lk-pick[data-mode=cruise]'); await page.waitForTimeout(300);   // selects cruise, does not start
  await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.setView({ center: { x: 700, z: -500 }, mpp: 3.5, animate: false }); });
  const at = await pinAt(page, 'fannette');
  if (how === 'dblclick') { await page.mouse.dblclick(at.x, at.y); }
  else {
    await page.mouse.move(at.x, at.y); await page.waitForTimeout(300); await page.mouse.click(at.x, at.y); await page.waitForTimeout(500);
    const one = await state();
    check(one.st === 'home' && (await chartState(page)).card?.action === 'Start here' && await page.evaluate(() => window.__velia.birthplaces.chosen === 'fannette'), `enter/${how}: a single click selects the pin and opens its card, nothing starts (${JSON.stringify(one)})`);
    check((await ledger(page))[1] === 'Off Fannette', `enter/${how}: the start row follows (${(await ledger(page))[1]})`);
    if (how === 'button') await page.click('.lk-livechart .lkc-card .go');
    else { await page.waitForFunction(() => document.activeElement?.classList.contains('go') && !!document.activeElement.closest('.lkc-card'), null, { timeout: 4000 }); await page.keyboard.press('Enter'); }
  }
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const end = await state();
  check(end.mode === 'cruise' && near(await boat(page), PLACE.fannette, 120), `enter/${how}: it starts at Off Fannette in the selected mode (${JSON.stringify(end)}, ${JSON.stringify(await boat(page))})`);
  check(errors.length === 0, `enter/${how}: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}
// in play: a double click on a pin is Start here (the move, the menu closes); a bay page, so The narrows' pin is in the menu's view
{
  const { ctx, page, errors } = await open(DESK, BAY);
  await sailClick(page);
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  const vk = await pinAt(page, 'narrows');
  await page.mouse.dblclick(vk.x, vk.y);
  await page.waitForFunction(() => window.__velia.birthplaces.current === 'narrows', null, { timeout: 15000 });
  await page.waitForTimeout(1800);
  check(near(await boat(page), PLACE.narrows, 140), `menu: a double click on a pin moves her there (${JSON.stringify(await boat(page))})`);
  check(await page.evaluate(() => ['gone'].includes(document.getElementById('lk-load').dataset.state) || document.getElementById('lk-load').hasAttribute('data-off')), 'menu: and the menu closes');
  check(errors.length === 0, `menu dblclick: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- the keyboard (a bay page: Enter on a bay pin picks it) ----------------
{
  const { ctx, page, errors } = await open(DESK, BAY);
  await page.evaluate(() => document.querySelector('#lk-load .lk-pick[data-mode=sail]').focus());
  check(await page.evaluate(() => document.activeElement?.dataset?.mode === 'sail'), 'keys: the mode cells take the focus');
  await page.focus('.lk-livechart');
  check(await page.evaluate(() => document.activeElement?.classList.contains('lkc')), 'keys: the map is a tab stop');
  await page.keyboard.press('Tab'); await page.waitForTimeout(250);
  const walked = (await chartState(page)).focus;
  check(!!walked, `keys: Tab on the map walks its points (${walked})`);
  await page.keyboard.press('Tab'); await page.waitForTimeout(150);
  check((await chartState(page)).focus !== walked, 'keys: the next Tab goes to the next point');
  // Enter on a far pin (South Lake) loads its level and Enter on the lit start starts the sail: the card test walks back to a bay pin
  for (let i = 0; i < 5 && !['bp-narrows'].includes((await chartState(page)).focus); i++) { await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(150); }
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  check((await chartState(page)).card != null, 'keys: Enter on a point opens its card');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check((await chartState(page)).card === null && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'home'), 'keys: Esc closes the card first');
  const v0 = (await chartState(page)).view;
  await page.focus('.lk-livechart'); await page.keyboard.press('Equal'); await page.waitForTimeout(500);
  check((await chartState(page)).view.mpp < v0.mpp * 0.8, 'keys: + zooms the map from the keyboard');
  check(errors.length === 0, `keys: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- reduced motion: a cut ----------------
{
  const { ctx, page } = await open({ ...DESK, reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__zoom = [];
    const root = document.getElementById('lk-load'), c = window.__velia.m4.ui.services.get('liveChart');
    const f = () => { window.__zoom.push([root.dataset.state, +c.state.view.mpp.toFixed(3)]); if (window.__zoom.length < 30) setTimeout(f, 30); };
    f();
  });
  await sailClick(page);
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  const out = (await page.evaluate(() => window.__zoom)).filter((r) => r[0] === 'out');
  check(out.length > 0 && out.every((r) => r[1] <= 1.7), `reduced motion: the zoom is a cut (${out.slice(0, 3).map((r) => r[1]).join(', ')})`);
  await ctx.close();
}

// ---------------- ?livechart=0: the panel card with no live chart behind it ----------------
{
  const { ctx, page, errors } = await open(DESK, '?mode=sail&hour=15&seed=1&attract=0&livechart=0', { live: false });
  const r = await page.evaluate(() => ({ host: !!document.querySelector('.lk-livechart'), mini: !!document.querySelector('#lk-load .lk-bp .lk-bp-plate'), attr: document.documentElement.dataset.mapCard ?? null, w: document.querySelector('#lk-load .lk-card').getBoundingClientRect().width }));
  check(!r.host && r.attr === null && r.w > 280 && r.w <= 320, `?livechart=0: the panel card (the page's first paint, 2026-12-02: no older wide card), no live chart (${JSON.stringify(r)})`);
  const mk = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-bp-pin svg.tg')].map((e) => `${e.closest('.lk-bp-pin').dataset.id}:${e.getAttribute('aria-label')}`));
  check(mk.join() === "fannette:Tessie's water", `?livechart=0: the card's chart carries Tessie's tiny logo on the Off Fannette pin alone (${mk.join()})`);
  check(errors.length === 0, `?livechart=0: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- the panel's grouping at three sizes (owner, 2026-11-18); every pin named ----------------
const stack = (page) => page.evaluate(() => {
  const r = (q) => { const e = document.querySelector(q); const b = e?.getBoundingClientRect(); return b && b.width ? { t: b.top, b: b.bottom } : null; };
  const links = [...document.querySelectorAll('#lk-load .lk-links > .lk-link')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect());
  return { by: r('#lk-load .lk-hero'), sum: r('#lk-load .lk-ledger [data-lr=vessel]'), plan: r('#lk-load .lk-ledger [data-lr=cond]'), linkT: Math.min(...links.map((l) => l.top)), linkB: Math.max(...links.map((l) => l.bottom)), foot: r('#lk-load .lk-foot'), h: innerHeight };
});
const grouped = (g) => g.by.b <= g.sum.t && g.sum.b <= g.plan.t && g.plan.b <= g.linkT && g.linkB <= g.foot.t && g.foot.b <= g.h && g.foot.b > g.h - 70 && g.sum.t - g.by.b < 70 && g.linkT - g.plan.b < 60;
for (const [w, h] of [[1280, 720], [1920, 1080], [1280, 650]]) {
  const { ctx, page, errors } = await open({ viewport: { width: w, height: h } });
  const g = await stack(page), st = await chartState(page);
  check(grouped(g), `${w}×${h}: the header, the float plan, the pill, Set sail and SETUP KEYS PHOTOBOOK LOGBOOK are one block under it, nothing overlaps, the foot is at the bottom (${JSON.stringify(g)})`);
  const row1 = await page.evaluate(() => { const r = [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect()), c = document.querySelector('#lk-load .lk-card').getBoundingClientRect();
    return { n: r.length, one: r.every((x) => Math.abs(x.top - r[0].top) < 2 && x.height <= 44), inside: r.every((x) => x.left >= c.left && x.right <= c.right) }; });
  check(row1.n === 4 && row1.one && row1.inside, `${w}×${h}: the four extras fit one row inside the panel, no wrap (${JSON.stringify(row1)})`);
  // the all-birthplaces view (owner, 2026-11-24): every pin drawn and pickable; a crowded bay pin may lose its label but is named on hover
  // and once zoomed to the bay; the region names and Off Ski Run stay labelled at the default view
  const ALL = ['fannette', 'narrows', 'ski-run', 'harbour'];   // the near starts (NEAR)
  const lab = (s2, id) => s2.labels.find((l) => l.id === id);
  check(ALL.every((id) => st.pois.some((p) => p.id === `bp-${id}` && p.px >= 0 && p.px <= w && p.py >= 0 && p.py <= h)), `${w}×${h}: all the pins drawn in the view (${st.pois.filter((p) => p.kind === 'birthplace').map((p) => p.id).join(', ')})`);
  check(['n-tahoe'].every((id) => lab(st, id)?.shown && lab(st, id).alpha > 0.5), `${w}×${h}: Lake Tahoe labelled at the whole-lake default view (the starts' own names wait for a closer zoom) (${['n-tahoe'].map((id) => `${id}:${lab(st, id)?.shown}`).join(' ')})`);
  const hovers = [];
  for (const id of ALL.map((q) => `bp-${q}`)) {
    const at = await page.evaluate((id) => { const c = window.__velia.m4.ui.services.get('liveChart'); const p = c.state.pois.find((q) => q.id === id); if (!p) return null; const r = c.el.getBoundingClientRect(); return { x: r.left + p.px, y: r.top + p.py }; }, id);
    if (!at) { hovers.push(`${id}:none`); continue; }
    await page.mouse.move(at.x, at.y); await page.waitForTimeout(450);
    const s2 = await chartState(page), nid = `n-${id}`;
    hovers.push(`${id}:${s2.hover === id && (lab(s2, nid)?.alpha ?? 0) > 0.5 ? 'ok' : `hover=${s2.hover} a=${lab(s2, nid)?.alpha}`}`);
  }
  await page.mouse.move(w - 140, h - 60); await page.waitForTimeout(300);   // parked on the map's middle (a corner is an edge band: the map would move)
  check(hovers.every((x) => x.endsWith(':ok') || x === 'bp-narrows:hover=bp-fannette a=undefined'),   // the whole lake puts the narrows' pin 17 px from Fannette's: the nearer one takes the hover
     `${w}×${h}: every pin is pickable and named on hover (Fannette Island, a place, is drawn and named from the bay's zoom) (${hovers.join(' ')})`);
  await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 250, z: -350 }, mpp: 3.2, animate: false })); await page.waitForTimeout(900);
  const sz = await chartState(page), bayNames = ['n-bp-fannette', 'n-bp-narrows', 'n-fannette'];
  check(bayNames.every((id) => lab(sz, id)?.shown && lab(sz, id).alpha > 0.5), `${w}×${h}: zoomed to the bay (3.2 m/px) the bay's pins and Fannette Island are labelled (${bayNames.map((id) => `${id}:${lab(sz, id)?.shown}`).join(' ')})`);
  if (h === 650) {
    await sailClick(page); await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 }); await page.waitForTimeout(3000);
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    const gm = await stack(page);
    check(grouped(gm), `${w}×${h}: the in-game menu is the same (${JSON.stringify(gm)})`);
  }
  check(errors.length === 0, `${w}×${h}: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- phones: layout A with the chart in the left box ----------------
for (const [w, h] of [[844, 390], [667, 375]]) {
  const { ctx, page, errors } = await open(phone(w, h), BAY);
  const s = await chartState(page), box = await rect(page, '.lk-livechart'), sail = await rect(page, '#lk-load .lk-pick[data-mode=sail]');
  check(await page.evaluate(() => document.documentElement.dataset.mapCard === 'box' && document.documentElement.dataset.fPhoneCard === 'on'), `${w}×${h}: the phone card (layout A) with the chart in its box`);
  check(s.shown && s.mode === 'entrance' && !!box && box.w >= 200 && box.l >= 8 && box.r <= sail.l && box.t >= 60 && box.b <= h, `${w}×${h}: the map sits in the left box clear of the thumb column (${JSON.stringify(box)}; Sail starts at ${sail?.l | 0})`);
  check(sail.h >= 44 && sail.h <= 56 && sail.w >= 120 && sail.w <= 180, `${w}×${h}: Sail is a compact pill sized to its word (owner 2026-11-19: "too big"; ${sail.w | 0}×${sail.h | 0})`);
  // one chart on the card (owner 2026-11-19: "two layers of chart"): no N3 engraving, light or neatlines behind the live map
  check(await page.evaluate(() => { const c = document.querySelector('#lk-load .lk-card'), vis = (e) => !!e && getComputedStyle(e).display !== 'none';
    return !vis(c.querySelector(':scope > .lk-art-n')) && !vis(c.querySelector(':scope > .lk-art')) && getComputedStyle(c, '::before').display === 'none' && getComputedStyle(c, '::after').display === 'none'; }), `${w}×${h}: one chart on the card (no engraved art or neatlines behind the map)`);
  const zr = await rect(page, '.lkc-zb[aria-label="Zoom in"]');
  check(zr && zr.w >= 44 && zr.h >= 44, `${w}×${h}: the + and − buttons are thumb size (${zr?.w | 0}×${zr?.h | 0})`);
  check(await page.evaluate(() => document.querySelector('.lkc-hint').textContent === 'Pinch to zoom · drag to move'), `${w}×${h}: the hint says "Pinch to zoom · drag to move"`);
  check(!(await rect(page, '.lk-livechart .lkc-surprise')), `${w}×${h}: no Surprise me button on the map`);
  // the layer column keeps to the box (the fit rule): toggles leave from the bottom, Services first; every toggle still shown inside the box
  const col = await page.evaluate(() => { const box = document.querySelector('.lk-livechart').getBoundingClientRect(), tg = [...document.querySelectorAll('.lk-livechart .lkc-lsw [data-sailor]')];
    const shown = tg.filter((b) => b.offsetHeight > 0).map((b) => b.getBoundingClientRect());
    return { order: tg.map((b) => b.dataset.sailor).join(), gone: tg.map((b) => b.hasAttribute('data-nofit') || b.offsetHeight === 0), inside: shown.every((r) => r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5) }; });
  const firstGone = col.gone.indexOf(true);
  check(col.order === 'depth,marks,wind,services' && col.inside && (firstGone < 0 || col.gone.slice(firstGone).every(Boolean)), `${w}×${h}: the layer column fits the box, toggles leaving from the bottom, Services first; any left inside the box (${JSON.stringify(col)})`);
  const pins = s.pois.filter((p) => p.kind === 'birthplace' && !p.id.startsWith('bp-zephyr'));   // every birthplace, Off Ski Run clear of the box's right column (layers, + and −); Zephyr Cove past the framed four
  check(pins.length === 4 && pins.every((p) => NEAR.includes(p.id)) && pins.every((p) => p.px >= 0 && p.px <= box.w - 56 && p.py >= 0 && p.py <= box.h), `${w}×${h}: the four near pins are in the box, clear of its buttons (${pins.map((p) => `${p.id}@${p.px | 0},${p.py | 0}`).join(' ')})`);
  // the widest zoom is the one at which the drawn ground fills the box (2026-12-04): no sand band on any side, the opening view on the chosen start
  {
    const { ctx: c2, page: pg } = await open(phone(w, h), BAY);   // its own page: the probes move the view
    const probe = (view) => pg.evaluate(([v, E]) => { const c = window.__velia.m4.ui.services.get('liveChart'), r = document.querySelector('.lk-livechart canvas').getBoundingClientRect(), cz = (E.z0 + E.z1) / 2, cx = (E.x0 + E.x1) / 2;
      if (v) { c.setView({ center: v === 'north' ? { x: cx, z: E.z0 } : v === 'south' ? { x: cx, z: E.z1 } : { x: cx, z: cz }, mpp: 1e6, animate: false }); }
      const w = c.toClient(E.x0, cz).x - r.left, e = c.toClient(E.x1, cz).x - r.left, n = c.toClient(cx, E.z0).y - r.top, so = c.toClient(cx, E.z1).y - r.top;
      return { w, e, n, so, bw: r.width, bh: r.height, mpp: c.state.zoom.max }; }, [view, PHONE_COVER]);
    const o = await probe(null), st = await pinAt(pg, 'fannette'), br = await rect(pg, '.lk-livechart');
    check(o.w <= 0.5 && o.e >= o.bw - 0.5, `${w}×${h}: at the opening view the drawn ground reaches both sides of the box, no sand band (west ${o.w.toFixed(1)}, east ${(o.bw - o.e).toFixed(1)} px in)`);
    check(st.x - br.l >= 0 && st.x - br.l <= br.w - 56 && st.y - br.t >= 0 && st.y - br.t <= br.h, `${w}×${h}: the opening view holds the chosen start, clear of the box's buttons (${(st.x - br.l) | 0}, ${(st.y - br.t) | 0} in ${br.w | 0}×${br.h | 0})`);
    if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${w}x${h}-opening.png` });
    const wide = await probe('wide'); if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${w}x${h}-widest.png` });
    const nth = await probe('north'); if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${w}x${h}-north.png` });
    const sth = await probe('south');
    check(wide.w <= 0.5 && wide.e >= wide.bw - 0.5 && wide.mpp > 40 && wide.mpp < 160, `${w}×${h}: the widest zoom (${wide.mpp.toFixed(1)} m/px) fills the box with the drawn ground`);
    check(nth.n <= 0.5 && nth.w <= 0.5 && nth.e >= nth.bw - 0.5, `${w}×${h}: panned to the north end the ground still fills the box (top edge at ${nth.n.toFixed(1)} px)`);
    check(sth.so >= sth.bh - 0.5 && sth.w <= 0.5 && sth.e >= sth.bw - 0.5, `${w}×${h}: panned to the south end the ground still fills the box (bottom edge at ${(sth.bh - sth.so).toFixed(1)} px in)`);
    await c2.close();
  }
  // a pin then Sail (two taps); the first visit's one tap is checked on desktop and below
  const at = await pinAt(page, 'narrows');
  await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(500);
  check(await page.evaluate(() => window.__velia.birthplaces.chosen === 'narrows') && /narrows/i.test(await voyage(page)), `${w}×${h}: a tap on a pin picks it (${await voyage(page)})`);
  await sailClick(page, true);
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  check(near(await boat(page), [800, -910], 120), `${w}×${h}: Sail (the second tap) starts at The narrows (${JSON.stringify(await boat(page))})`);
  // in play: the menu map is opaque, the lake sleeps; a pin, then Start here
  await page.evaluate(() => window.__velia.m4.front.home.open()); await page.waitForTimeout(1200);
  const m = await chartState(page);
  check(m.shown && m.mode === 'play' && await page.evaluate(() => !document.querySelector('.lk-livechart').hasAttribute('data-glass') && document.documentElement.hasAttribute('data-lake-paused')), `${w}×${h}: in play the menu map is opaque and the lake is paused`);
  const f0 = await page.evaluate(() => window.__velia.frames); await page.waitForTimeout(700);
  check(await page.evaluate((f) => window.__velia.frames <= f + 1, f0), `${w}×${h}: no lake frames are drawn while the menu is up`);
  await page.evaluate(() => { const r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === 'fannette'); window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: r.x, z: r.z }, mpp: 3.5, animate: false }); });
  await page.waitForTimeout(300);
  const tp = await pinAt(page, 'fannette');
  await page.touchscreen.tap(tp.x, tp.y); await page.waitForTimeout(500);
  const card = await rect(page, '.lk-livechart .lkc-card .go');
  check(!!card && card.h >= 44 && (await chartState(page)).card?.action === 'Start here', `${w}×${h}: a tap on a pin shows its card; Start here is 44 px or more (${card?.h | 0})`);
  await page.touchscreen.tap(card.l + card.w / 2, card.t + card.h / 2);
  await page.waitForFunction(() => window.__velia.birthplaces.current === 'fannette', null, { timeout: 15000 });
  await page.waitForTimeout(2000);
  check(near(await boat(page), PLACE.fannette, 140), `${w}×${h}: Start here moves her to Off Fannette (${JSON.stringify(await boat(page))})`);
  check(await page.evaluate(() => !document.documentElement.hasAttribute('data-lake-paused')), `${w}×${h}: the lake wakes when the menu closes`);
  check(errors.length === 0, `${w}×${h}: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- the race pins (owner 2026-11-19: only in Regatta): the Races layer, a pin's card, Race here ----------------
{
  const { ctx, page, errors } = await open(DESK, '?mode=sail&hour=15&seed=1&attract=0&chartground=webp&tessie=1');
  await sailClick(page);
  await page.waitForFunction(() => window.__velia?.birthplaces?.current, null, { timeout: 60000 });
  await page.waitForTimeout(3500);
  const menu = () => page.evaluate(() => window.__velia.m4.ui.services.get('menu').open());
  const pinsNow = () => page.evaluate(() => ({ pins: window.__velia.m4.ui.services.get('liveChart').state.pois.filter((p) => p.kind === 'racePin').map((p) => p.id).sort(),
    bar: [...document.querySelectorAll('.lkc-lsw button[data-layer]')].map((b) => b.dataset.layer).join() }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  let s = await pinsNow();
  check(s.pins.length === 0 && s.bar === 'birthplaces,anchorages', `pins: in Sail there are no race pins and no Races layer (${s.pins.length} pins; bar ${s.bar})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  // into Regatta (no hub), then the menu: the pins and the layer
  await page.evaluate(() => window.__velia.mode.go('regatta', { hub: false, deal: false }));
  await page.waitForFunction(() => window.__velia.regatta?.r?.on, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await menu(); await page.waitForTimeout(1500);
  s = await pinsNow();
  check(['rp-pass-the-channel', 'rp-tea-house-run', 'rp-tessies-deep'].every((id) => s.pins.includes(id)) && s.pins.every((id) => id.startsWith('rp-')) && s.bar === 'birthplaces,anchorages,races', `pins: in Regatta each place race has its pin and the bar a Races layer (${s.pins}; ${s.bar})`);
  await page.click('.lkc-lsw button[data-layer=birthplaces]'); await page.waitForTimeout(400);   // the layers switch over + and −
  check((await pinsNow()).pins.length === 0, 'pins: a choice shows its kind alone and hides the race pins');
  await page.evaluate(() => document.querySelector('.lk-livechart')?.focus());
  for (let i = 0; i < 3 && await page.evaluate(() => !!window.__velia.m4.ui.services.get('liveChart').state.card); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }   // the card's close
  await page.waitForTimeout(300);
  check((await pinsNow()).pins.length >= 3, 'pins: the normal view, race pins and all, returns when the choice\'s card closes');
  const q = await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'), p = c.state.pois.find((x) => x.id === 'rp-tea-house-run'), r = document.querySelector('.lk-livechart canvas').getBoundingClientRect(); return { x: r.left + p.px, y: r.top + p.py }; });
  await page.mouse.move(q.x, q.y); await page.waitForTimeout(300); await page.mouse.click(q.x, q.y); await page.waitForTimeout(500);
  const card = await page.evaluate(() => ({ s: window.__velia.m4.ui.services.get('liveChart').state.card, line: document.querySelector('.lkc-card .w')?.textContent ?? '' }));
  check(card.s?.name === 'Tea House Run' && card.s.action === 'Race here' && /\d\.\d\d km · about \d min/.test(card.line), `pins: a click on a pin opens its card: name, length, minutes, Race here (${JSON.stringify(card)})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/race-pin-card.png` });
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForFunction(() => window.__velia.regatta?.r?.placeRace?.id === 'tea-house-run', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const race = await page.evaluate(() => { const R = window.__velia.regatta.r; return { on: R.on, hub: !!R.hubOpen, rivals: R.session?.rivals?.length ?? null, menu: document.getElementById('lk-load').dataset.state, mode: window.__velia._stats().mode }; });
  check(race.on && !race.hub && race.rivals === 4 && race.mode === 'regatta' && race.menu !== 'menu', `pins: Race here starts Tea House Run in Regatta, no hub, the menu closed (${JSON.stringify(race)})`);
  check(errors.length === 0, `pins: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nmapCard: all pass');
process.exit(fails ? 1 : 0);
