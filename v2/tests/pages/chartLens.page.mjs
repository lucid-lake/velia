// The map follows the activity (v2/ui/chart/chartLenses.js, mapScreen.js pickLens) on the real v2 page, 1280 × 720, mouse:
//   load      the page opens on Sail's lens (Starts · Anchorages), framed as before, and nothing glides
//   pick      Tessie pressed: the chart glides (0.9 s) to Emerald Bay, chips Dive spots · Sightings, her deep starts only;
//   note      her sighting is a note on the chart ("Tessie seen here"): no ring, hover, pointer or card; a click there opens nothing;
//             Sail pressed: back to the starts' frame
//   card      her dive spot's card: one action, "Dive in here", and no Sail word
//   overview  zoomed past 30 m a pixel: no activity disc, each start named by its place; Sail picked on the panel glides to its starts
//   toggles   after the trip through Tessie's lens, Sail's Depth · Marks · Wind are all back
//   legend    the key at the bar's end lists only what the chart draws
//   play      as Tessie in play: her mark, the boat a quiet second mark whose card reads "Back to the boat"; the map's boat layer off
//   menu      on the boat in play, Tessie picked on the menu's panel: her lens at once (her dive spot reads "Dive in here"; a place and the
//             open water offer no Sail verb); Sail picked again: Sail's lens
//   cost      the dynamic layer's p95 under 1.5 ms a frame with her lens
// Run by `npm run test:pages:v2 -- chartLens` (LAKESHORE_BASE set), or node v2/tests/pages/chartLens.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, mapHintSeen: true, sailHereSeen: true })); } catch {} };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&chartground=webp&tessie=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.services?.get('liveChart')?.shown, null, { timeout: 240000 });
await page.waitForTimeout(1500);
const lc = (f, a) => page.evaluate(f, a);
const st = () => lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'); const s = c.state; return { ...s, chips: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[data-layer]')].map((b) => b.getAttribute('aria-label')) }; });
const SAIL_WORDS = ['Start here', 'Set as target', 'Anchor here', 'Start a race here', 'Sail here', 'Plan route', 'Be Tessie'];

let s = await st();
check(s.lens === 'boat' && s.chips.join(' · ') === 'Starts · Anchorages', `load: Sail's lens and chips (${s.lens}, ${s.chips.join(' · ')})`);
const v0 = s.view; await page.waitForTimeout(1000); s = await st();
check(Math.abs(s.view.mpp - v0.mpp) < 1e-6 && Math.abs(s.view.cx - v0.cx) < 1e-3, `load: nothing glides (${v0.mpp.toFixed(2)} → ${s.view.mpp.toFixed(2)} m/px)`);
check(s.view.mpp > 10 && s.view.mpp < 30, `load: framed on the starts as before (${s.view.mpp.toFixed(1)} m/px)`);

await page.click('#lk-load button[data-vb=tessie]');
await page.waitForTimeout(300);
const mid = await st();
await page.waitForTimeout(1100);
s = await st();
check(s.lens === 'tessie' && s.chips.join(' · ') === 'Dive spots · Sightings', `pick: Tessie's lens and chips (${s.chips.join(' · ')})`);
check(mid.view.mpp < v0.mpp && mid.view.mpp > s.view.mpp, `pick: a glide, not a cut (${v0.mpp.toFixed(1)} → ${mid.view.mpp.toFixed(1)} → ${s.view.mpp.toFixed(2)} m/px)`);
const freeX = s.view.cx + (s.insets.left / 2) * s.view.mpp;
check(s.view.mpp < 4 && Math.hypot(freeX - 400, s.view.cz + 400) < 400, `pick: Emerald Bay framed beside the panel (${s.view.mpp.toFixed(2)} m/px at ${freeX.toFixed(0)}, ${s.view.cz.toFixed(0)})`);
const kinds = s.pois.map((p) => p.kind), bps = s.pois.filter((p) => p.kind === 'birthplace').map((p) => p.id);
check(bps.includes('bp-fannette') && bps.includes('bp-narrows') && !kinds.includes('anchorage') && !kinds.includes('buoy'), `pick: her dive spots, no Sail marks (${s.pois.map((p) => p.id).join(', ')})`);
// the sighting: a note written on the chart, never a point: no ring, no hover, no pointer, no card (a tap there is the map's)
const note = s.notes?.[0];
check(note?.shown && /^Tessie (often )?seen here/.test(note.text) && !kinds.includes('seen'), `note: "${note?.text}" is drawn as a note, not a point (${JSON.stringify(note)})`);
if (note) {
  const at = await lc(() => { const r = document.querySelector('.lk-livechart canvas').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await page.mouse.move(at.x + note.px, at.y + note.py); await page.waitForTimeout(350);
  const hov = await lc(() => ({ hover: window.__velia.m4.ui.services.get('liveChart').state.hover, cursor: getComputedStyle(document.querySelector('.lk-livechart canvas')).cursor, snapped: window.__velia.m4.ui.services.get('liveChart').ux?.snapped ?? null }));
  check(hov.hover == null && hov.cursor !== 'pointer' && hov.snapped == null, `note: no hover, no pointer, no snap over its spot (${JSON.stringify(hov)})`);
  await page.mouse.click(at.x + note.px, at.y + note.py); await page.waitForTimeout(700);
  const c = await lc(() => window.__velia.m4.ui.services.get('liveChart').state);
  check(!c.card && c.lens === 'tessie' && c.selected == null, `note: a click on it opens no card and dives nowhere (${JSON.stringify(c.card)})`);
  await page.mouse.move(at.x + 800, at.y + 640);   // off the note, clear of the map's edge bands (a rest at an edge pans the map)
}

{   // the layers switch in her lens: Sightings shows her notes alone (no card), a second tap on it ends it
  const sw = () => lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return { layers: c.ux.layers, card: c.state.card, checked: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[aria-checked=true]')].map((b) => b.dataset.layer), notes: c.state.notes.filter((t) => t.shown).length }; });
  await page.click('.lk-livechart .lkc-lsw button[data-layer=seen]'); await page.waitForTimeout(900);
  const a = await sw();
  await page.click('.lk-livechart .lkc-lsw button[data-layer=seen]'); await page.waitForTimeout(400);
  const b = await sw();
  check(a.layers.join() === 'seen' && a.checked.join() === 'seen' && !a.card && a.notes >= 1 && b.layers.length === 2 && b.checked.length === 0, `switch: Sightings shows her notes alone, no card; a second tap returns the normal view (${JSON.stringify(a)} → ${JSON.stringify(b)})`);
}
await lc(() => window.__velia.m4.ui.services.get('liveChart').select('bp-narrows')); await page.waitForTimeout(300);
const card = await lc(() => ({ ...window.__velia.m4.ui.services.get('liveChart').state.card, text: document.querySelector('.lk-livechart .lkc-card').innerText }));
check(card.name === 'The narrows' && card.action === 'Dive in here' && /m of water/.test(card.text), `card: her dive spot reads "Dive in here" (${JSON.stringify(card)})`);
check(!SAIL_WORDS.some((w) => card.text.includes(w)), 'card: no Sail word on her card');
await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));

await lc(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 4000, z: -12000 }, mpp: 70, animate: false })); await page.waitForTimeout(500);
s = await st();
const named = s.labels.filter((l) => l.shown).map((l) => l.id);
check(s.overview && !s.pois.some((p) => p.kind === 'hub') && named.includes('n-place-emerald-bay'), `overview: no activity disc, her dive spots named by their place (${named.filter((n) => n.startsWith('n-place-')).join(', ')})`);
await page.click('#lk-load button[data-vb=halcyon]'); await page.waitForTimeout(1300);
s = await st();
check(s.lens === 'boat' && await lc(() => document.querySelector('#lk-load button[data-vb=halcyon]').getAttribute('aria-checked') === 'true') && s.view.mpp > 10 && s.view.mpp < 30, `overview: Sail picked on the panel glides to its starts (${s.lens}, ${s.view.mpp.toFixed(1)} m/px)`);
// the round trip: Sail's toggles (Depth · Marks · Wind · Services) are all back after Tessie's lens, and the chart draws them
const tgs = () => lc(() => ({ shown: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[data-sailor]')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')), sailor: window.__velia.m4.ui.services.get('liveChart').ux?.sailor }));
const back = await tgs();
check(back.shown.join(' · ') === 'Depth · Marks · Wind · Services' && back.sailor?.marks === true && back.sailor?.wind === true, `round trip: Marks, Wind and Services are back on Sail (${back.shown.join(' · ')}; ${JSON.stringify(back.sailor)})`);

// no legend on the map (2026-12-02): the layers switch's choices are named by their words
check(s.legend === null && await lc(() => !document.querySelector('.lk-livechart .lkc-layers, .lk-livechart .lkc-legend')), 'switch: no legend panel and no popover on the map');

// in play as Tessie
await page.click('#lk-load button[data-vb=tessie]'); await page.waitForTimeout(1200);
await page.click('#lk-load .lk-links .lk-go');
const inPlay = await page.waitForFunction(() => window.__veliaLoading?.state === 'gone' && window.__velia.m4.ui.services.get('played')?.as === 'tessie', null, { timeout: 120000 }).then(() => true, () => false);
check(inPlay, 'play: Dive in plays her');
if (inPlay) {
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  s = await st();
  const pose = await lc(() => window.__velia.m4.ui.services.get('played').pose());
  check(s.lens === 'tessie' && s.mode === 'play' && s.pois.some((p) => p.kind === 'second'), `play: her lens, the boat as a second mark (${s.pois.map((p) => p.id).join(', ')})`);
  check(Number.isFinite(pose.heading) && Math.hypot(s.view.cx + (s.insets.left / 2) * s.view.mpp - pose.x, s.view.cz - pose.z) < 40, `play: the view centres on her, not the boat (${pose.x.toFixed(0)}, ${pose.z.toFixed(0)})`);
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select('second')); await page.waitForTimeout(250);
  check((await st()).card?.action === 'Back to the boat', 'play: the boat\'s card reads "Back to the boat"');
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));
  const stats = await lc(() => window.__velia.m4.ui.services.get('liveChart').stats());
  const STRICT = process.env.LAKESHORE_STRICT === '1';   // the wall time gates only on a quiet machine (--strict); the work counts always
  const timeNote = STRICT ? '' : ', logged: not gated without --strict';
  check(stats.draws > 10 && (!STRICT || stats.drawMsP95 < 1.5), `cost: ${stats.draws} draws, p95 ${stats.drawMsP95} ms, max ${stats.drawMsMax} ms (budget 1.5 ms${timeNote})`);
  const work = `${stats.layouts} layouts, ${stats.nameBuilds} name builds and ${stats.rowBuilds} row builds in ${stats.draws} draws`;
  check(stats.layouts < stats.draws && stats.nameBuilds <= stats.layouts && stats.rowBuilds < stats.draws, `cost: ${work}`);
  await lc(() => window.__velia.m4.ui.services.get('liveChart').runAction('second'));
  const back = await page.waitForFunction(() => window.__velia.m4.ui.services.get('played')?.as === 'boat', null, { timeout: 10000 }).then(() => true, () => false);
  check(back, 'play: "Back to the boat" brings the boat back');
  if (back) {
    // the menu in play on the boat, Tessie picked on its panel: the map takes her lens at once, so no card offers a Sail verb
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__veliaLoading?.state === 'menu' && window.__velia.m4.ui.services.get('liveChart').shown, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(900);
    const l0 = (await st()).lens;
    await page.click('#lk-load button[data-vb=tessie]'); await page.waitForTimeout(900);
    s = await st();
    check(l0 === 'boat' && s.lens === 'tessie' && s.mode === 'play', `menu: Tessie picked in play gives the map her lens (${l0} → ${s.lens}, ${s.mode})`);
    const words = async () => (await lc(() => ({ ...window.__velia.m4.ui.services.get('liveChart').state.card, text: document.querySelector('.lk-livechart .lkc-card')?.innerText ?? '' })));
    await lc(() => window.__velia.m4.ui.services.get('liveChart').select('bp-narrows')); await page.waitForTimeout(300);
    const dive = await words();
    check(dive.action === 'Dive in here' && !SAIL_WORDS.some((w) => dive.text.includes(w)), `menu: her dive spot's card reads "Dive in here", no Sail word (${JSON.stringify(dive.action)})`);
    await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null)); await page.waitForTimeout(200);
    const place = s.pois.find((p) => p.kind === 'place');
    if (place) {
      await lc((id) => window.__velia.m4.ui.services.get('liveChart').select(id), place.id); await page.waitForTimeout(300);
      const pc = await words();
      check(!SAIL_WORDS.some((w) => pc.text.includes(w)), `menu: a place's card (${place.id}) offers no Sail verb (${JSON.stringify(pc.action)})`);
      await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null)); await page.waitForTimeout(200);
    }
    const wp = await lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'), l = c.state.insets.left ?? 0, m = c.state.view.mpp; c.setView({ center: { x: 500 - (l / 2) * m, z: -500 }, mpp: m, animate: false }); return c.toClient(500, -500); });
    await page.waitForTimeout(300); await page.mouse.click(wp.x, wp.y); await page.waitForTimeout(500);
    const wc = await lc(() => ({ ...window.__velia.m4.ui.services.get('liveChart').state, text: document.querySelector('.lk-livechart .lkc-card')?.innerText ?? '' }));
    check(wc.card && (wc.water?.actions ?? []).length === 0 && !SAIL_WORDS.some((w) => wc.text.includes(w)), `menu: the open water's card under her lens offers no Sail verb (${JSON.stringify(wc.water)})`);
    await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));
    await page.click('#lk-load button[data-vb=halcyon]'); await page.waitForTimeout(600);
    check((await st()).lens === 'boat', 'menu: Sail picked again gives Sail\'s lens back');
  }
}
check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
