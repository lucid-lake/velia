// The map follows the activity (v2/ui/chart/chartLenses.js, mapScreen.js pickLens) on the real v2 page, 1280 × 720, mouse:
//   load      the page opens on Sail's lens (Starts · Anchorages), on the whole lake centred in the free part, and nothing glides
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
//   cost      work counts on still frames with her lens: the chart draws, but makes no ground raster and no name sprite (the ink
//             height reads a draw are printed); the draw's p95 against 1.5 ms is reported (gated with --strict), with one coarse ceiling
// The page runs on the test clock (lib/harness.mjs), the chart's own loop on the same frames; its glides are waited for by state
// (gliding, lens, card), never by a fixed time.
// Run by `npm run test:pages:v2 -- chartLens` (LAKESHORE_BASE set), or node v2/tests/pages/chartLens.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';
import { CONTROLS_PX } from '../../ui/chart/chartModel.js';
import { LAKE_BOX } from '../../ui/lakeBox.js';

const h = await harness();
const { check } = h;
const COARSE_MS = 16;   // the coarse ceiling on the draw's p95: a frame at 60 Hz, which a loaded machine still meets
const t = await h.boot({ person: true, settings: { ...SEEN, mapHintSeen: true, sailHereSeen: true }, query: 'mode=sail&hour=15&seed=1&attract=0&chartground=webp&tessie=1',
  ready: () => window.__veliaLoading?.state === 'home' && window.__velia.m4?.ui?.services?.get('liveChart')?.shown, warm: 1.5 });
const { page, errors } = t;
// wait on the chart's state (its own frames): pred(state) in the page, with the wall budget of a step
const chartUntil = (what, pred, arg = null) => t.until(new Function('arg', `const s = window.__velia.m4.ui.services.get('liveChart').state; return (${pred})(s, arg);`), arg, { what, within: 30 });
const lc = (f, a) => page.evaluate(f, a);
const st = () => lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'); const s = c.state; return { ...s, chips: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[data-layer]')].map((b) => b.getAttribute('aria-label')) }; });
const SAIL_WORDS = ['Start here', 'Set as target', 'Anchor here', 'Start a race here', 'Sail here', 'Plan route', 'Be Tessie'];

let s = await st();
check(s.lens === 'boat' && s.chips.join(' · ') === 'Starts · Anchorages', `load: Sail's lens and chips (${s.lens}, ${s.chips.join(' · ')})`);
const v0 = s.view; await t.wait(1000); s = await st();
check(Math.abs(s.view.mpp - v0.mpp) < 1e-6 && Math.abs(s.view.cx - v0.cx) < 1e-3, `load: nothing glides (${v0.mpp.toFixed(2)} → ${s.view.mpp.toFixed(2)} m/px)`);
{   // the opening view: the whole lake, its box's centre in the middle of what the panel and the control column leave, every start in it
  const o = await lc((B) => {
    const c = window.__velia.m4.ui.services.get('liveChart'), r = document.querySelector('.lk-livechart canvas').getBoundingClientRect();
    const q = c.toClient((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2);
    return { x: q.x - r.left, y: q.y - r.top, w: r.width, h: r.height };
  }, LAKE_BOX);
  const free = { l: s.insets.left, r: o.w - CONTROLS_PX }, want = [(free.l + free.r) / 2, o.h / 2];
  const pins = s.pois.filter((p) => p.kind === 'birthplace');
  const centred = Math.abs(o.x - want[0]) <= 1.5 && Math.abs(o.y - want[1]) <= 1.5;
  const allIn = pins.length >= 7 && pins.every((p) => p.px >= free.l && p.px <= free.r && p.py >= 0 && p.py <= o.h);
  check(centred && allIn, `load: the whole lake, centred in the free part (${s.view.mpp.toFixed(1)} m/px; its centre ${o.x.toFixed(1)}, ${o.y.toFixed(1)} `
    + `for ${want[0].toFixed(1)}, ${want[1]}), all ${pins.length} starts in it`);
}
const aria = await lc(() => document.querySelector('.lk-livechart[role=application]').getAttribute('aria-label'));
check(/^Chart of Emerald Bay, South Lake Tahoe, Zephyr Cove, Tahoe City and Sand Harbor: /.test(aria), `load: the chart's label names its regions (${aria.slice(0, 80)})`);

await page.click('#lk-load button[data-vb=tessie]');
await chartUntil('pick: the glide under way', '(s, m) => s.view.mpp !== m', v0.mpp);
const mid = await st();
await chartUntil('pick: the glide ends on her lens', '(s) => !s.gliding && s.lens === "tessie"');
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
  await page.mouse.move(at.x + note.px, at.y + note.py); await t.wait(350);
  const hov = await lc(() => ({ hover: window.__velia.m4.ui.services.get('liveChart').state.hover, cursor: getComputedStyle(document.querySelector('.lk-livechart canvas')).cursor, snapped: window.__velia.m4.ui.services.get('liveChart').ux?.snapped ?? null }));
  check(hov.hover == null && hov.cursor !== 'pointer' && hov.snapped == null, `note: no hover, no pointer, no snap over its spot (${JSON.stringify(hov)})`);
  await page.mouse.click(at.x + note.px, at.y + note.py); await t.wait(700);
  const c = await lc(() => window.__velia.m4.ui.services.get('liveChart').state);
  check(!c.card && c.lens === 'tessie' && c.selected == null, `note: a click on it opens no card and dives nowhere (${JSON.stringify(c.card)})`);
  await page.mouse.move(at.x + 800, at.y + 640);   // off the note, clear of the map's edge bands (a rest at an edge pans the map)
}

{   // the layers switch in her lens: Sightings shows her notes alone (no card), a second tap on it ends it
  const sw = () => lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return { layers: c.ux.layers, card: c.state.card, checked: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[aria-checked=true]')].map((b) => b.dataset.layer), notes: c.state.notes.filter((t) => t.shown).length }; });
  const layersAre = (n) => t.until((k) => window.__velia.m4.ui.services.get('liveChart').ux.layers.join() === k, n, { what: `switch: the layers ${n}`, within: 10 });
  await page.click('.lk-livechart .lkc-lsw button[data-layer=seen]'); await h.maybe(layersAre('seen'), 'switch: Sightings alone'); await t.wait(500);
  const a = await sw();
  await page.click('.lk-livechart .lkc-lsw button[data-layer=seen]'); await h.maybe(t.until(() => window.__velia.m4.ui.services.get('liveChart').ux.layers.length === 2, null, { what: 'switch: both layers back', within: 10 }), 'switch: both layers back');
  const b = await sw();
  check(a.layers.join() === 'seen' && a.checked.join() === 'seen' && !a.card && a.notes >= 1 && b.layers.length === 2 && b.checked.length === 0, `switch: Sightings shows her notes alone, no card; a second tap returns the normal view (${JSON.stringify(a)} → ${JSON.stringify(b)})`);
}
await lc(() => window.__velia.m4.ui.services.get('liveChart').select('bp-narrows')); await h.maybe(chartUntil('card: open', '(s) => !!s.card'), 'card: open');
const card = await lc(() => ({ ...window.__velia.m4.ui.services.get('liveChart').state.card, text: document.querySelector('.lk-livechart .lkc-card').innerText }));
check(card.name === 'The narrows' && card.action === 'Dive in here' && /m of water/.test(card.text), `card: her dive spot reads "Dive in here" (${JSON.stringify(card)})`);
check(!SAIL_WORDS.some((w) => card.text.includes(w)), 'card: no Sail word on her card');
await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));

await lc(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 4000, z: -12000 }, mpp: 70, animate: false })); await h.maybe(chartUntil('overview: the places named', '(s) => s.overview && s.labels.some((l) => l.shown && l.id.startsWith("n-place-"))'), 'overview: the places named');
s = await st();
const named = s.labels.filter((l) => l.shown).map((l) => l.id);
check(s.overview && !s.pois.some((p) => p.kind === 'hub') && named.includes('n-place-emerald-bay'), `overview: no activity disc, her dive spots named by their place (${named.filter((n) => n.startsWith('n-place-')).join(', ')})`);
await page.click('#lk-load button[data-vb=halcyon]'); await h.maybe(chartUntil('overview: the glide to Sail\'s starts', '(s) => s.lens === "boat" && !s.gliding'), 'overview: Sail\'s glide');
s = await st();
check(s.lens === 'boat' && await lc(() => document.querySelector('#lk-load button[data-vb=halcyon]').getAttribute('aria-checked') === 'true') && s.view.mpp > 10 && s.view.mpp < 30, `overview: Sail picked on the panel glides to its starts (${s.lens}, ${s.view.mpp.toFixed(1)} m/px)`);
// the round trip: Sail's toggles (Depth · Marks · Wind · Services) are all back after Tessie's lens, and the chart draws them
const tgs = () => lc(() => ({ shown: [...document.querySelectorAll('.lk-livechart .lkc-lsw button[data-sailor]')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')), sailor: window.__velia.m4.ui.services.get('liveChart').ux?.sailor }));
const back = await tgs();
check(back.shown.join(' · ') === 'Depth · Marks · Wind · Services' && back.sailor?.marks === true && back.sailor?.wind === true, `round trip: Marks, Wind and Services are back on Sail (${back.shown.join(' · ')}; ${JSON.stringify(back.sailor)})`);

// no legend on the map (2026-12-02): the layers switch's choices are named by their words
check(s.legend === null && await lc(() => !document.querySelector('.lk-livechart .lkc-layers, .lk-livechart .lkc-legend')), 'switch: no legend panel and no popover on the map');

// in play as Tessie
await page.click('#lk-load button[data-vb=tessie]'); await h.maybe(chartUntil('play: her lens', '(s) => s.lens === "tessie" && !s.gliding'), 'play: her lens');
await page.click('#lk-load .lk-links .lk-go');
const inPlay = !!await h.maybe(t.until(() => window.__veliaLoading?.state === 'gone' && window.__velia.m4.ui.services.get('played')?.as === 'tessie', null, { what: 'play: Dive in', within: 60, timeout: 120000, step: 0.25 }), 'play: Dive in');
check(inPlay, 'play: Dive in plays her');
if (inPlay) {
  await t.wait(2500);
  await page.keyboard.press('Escape');
  await h.maybe(chartUntil('play: the map open on her', '(s) => s.mode === "play" && !s.gliding && s.pois.some((p) => p.kind === "second")'), 'play: the map open');
  await t.wait(500);
  s = await st();
  const pose = await lc(() => window.__velia.m4.ui.services.get('played').pose());
  check(s.lens === 'tessie' && s.mode === 'play' && s.pois.some((p) => p.kind === 'second'), `play: her lens, the boat as a second mark (${s.pois.map((p) => p.id).join(', ')})`);
  check(Number.isFinite(pose.heading) && Math.hypot(s.view.cx + (s.insets.left / 2) * s.view.mpp - pose.x, s.view.cz - pose.z) < 40, `play: the view centres on her, not the boat (${pose.x.toFixed(0)}, ${pose.z.toFixed(0)})`);
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select('second')); await h.maybe(chartUntil('play: the boat\'s card', '(s) => !!s.card'), 'play: the boat\'s card');
  check((await st()).card?.action === 'Back to the boat', 'play: the boat\'s card reads "Back to the boat"');
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));
  {   // the cost: work counts over 3 s of still frames (the view held, the sim running), then the draw's times
    await chartUntil('cost: the view still', '(s) => !s.gliding');
    await t.wait(200);   // the chart draws the card's close (its loop runs on the test frames: nothing is drawn between two evaluates)
    const a = await lc(() => window.__velia.m4.ui.services.get('liveChart').stats());
    await t.wait(3000);
    const b = await lc(() => window.__velia.m4.ui.services.get('liveChart').stats());
    const draws = b.draws - a.draws, ground = b.groundDraws - a.groundDraws, sprites = b.sprites - a.sprites, ink = b.inkSamples - a.inkSamples;
    check(draws > 0 && ground === 0 && sprites === 0, `cost: ${draws} draws on still frames, ${ground} ground rasters, ${sprites} name sprites made (${(ink / Math.max(1, draws)).toFixed(1)} ink height reads a draw)`);
    h.budget(b.drawMsP95, 1.5, `cost: the draw's p95 over ${b.draws} draws (max ${b.drawMsMax} ms)`);
    h.ceiling(b.drawMsP95, COARSE_MS, 'cost: the draw\'s p95');
    const work = `${b.layouts} layouts, ${b.nameBuilds} name builds and ${b.rowBuilds} row builds in ${b.draws} draws`;   // the names' work, counted since load (chartNames.js)
    check(b.layouts < b.draws && b.nameBuilds <= b.layouts && b.rowBuilds < b.draws, `cost: ${work}`);
  }
  await lc(() => window.__velia.m4.ui.services.get('liveChart').runAction('second'));
  const back = !!await h.maybe(t.until(() => window.__velia.m4.ui.services.get('played')?.as === 'boat', null, { what: 'play: back to the boat', within: 10 }), 'play: back to the boat');
  check(back, 'play: "Back to the boat" brings the boat back');
  if (back) {
    // the menu in play on the boat, Tessie picked on its panel: the map takes her lens at once, so no card offers a Sail verb
    await t.wait(1500);
    await page.keyboard.press('Escape');
    await h.maybe(t.until(() => window.__veliaLoading?.state === 'menu' && window.__velia.m4.ui.services.get('liveChart').shown, null, { what: 'menu: open in play', within: 15 }), 'menu: open in play');
    await h.maybe(chartUntil('menu: the chart still', '(s) => !s.gliding'), 'menu: the chart still');
    const l0 = (await st()).lens;
    await page.click('#lk-load button[data-vb=tessie]'); await h.maybe(chartUntil('menu: her lens', '(s) => s.lens === "tessie" && !s.gliding'), 'menu: her lens');
    s = await st();
    check(l0 === 'boat' && s.lens === 'tessie' && s.mode === 'play', `menu: Tessie picked in play gives the map her lens (${l0} → ${s.lens}, ${s.mode})`);
    const words = async () => (await lc(() => ({ ...window.__velia.m4.ui.services.get('liveChart').state.card, text: document.querySelector('.lk-livechart .lkc-card')?.innerText ?? '' })));
    await lc(() => window.__velia.m4.ui.services.get('liveChart').select('bp-narrows')); await h.maybe(chartUntil('menu: her dive spot\'s card', '(s) => !!s.card'), 'menu: the dive card');
    const dive = await words();
    check(dive.action === 'Dive in here' && !SAIL_WORDS.some((w) => dive.text.includes(w)), `menu: her dive spot's card reads "Dive in here", no Sail word (${JSON.stringify(dive.action)})`);
    await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null)); await h.maybe(chartUntil('menu: the card shut', '(s) => !s.card'), 'menu: the card shut');
    const place = s.pois.find((p) => p.kind === 'place');
    if (place) {
      await lc((id) => window.__velia.m4.ui.services.get('liveChart').select(id), place.id); await h.maybe(chartUntil('menu: the place\'s card', '(s) => !!s.card'), 'menu: the place card');
      const pc = await words();
      check(!SAIL_WORDS.some((w) => pc.text.includes(w)), `menu: a place's card (${place.id}) offers no Sail verb (${JSON.stringify(pc.action)})`);
      await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null)); await h.maybe(chartUntil('menu: the card shut', '(s) => !s.card'), 'menu: the card shut');
    }
    const wp = await lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'), l = c.state.insets.left ?? 0, m = c.state.view.mpp; c.setView({ center: { x: 500 - (l / 2) * m, z: -500 }, mpp: m, animate: false }); return c.toClient(500, -500); });
    await t.wait(300); await page.mouse.click(wp.x, wp.y); await h.maybe(chartUntil('menu: the water\'s card', '(s) => !!s.card'), 'menu: the water card');
    const wc = await lc(() => ({ ...window.__velia.m4.ui.services.get('liveChart').state, text: document.querySelector('.lk-livechart .lkc-card')?.innerText ?? '' }));
    check(wc.card && (wc.water?.actions ?? []).length === 0 && !SAIL_WORDS.some((w) => wc.text.includes(w)), `menu: the open water's card under her lens offers no Sail verb (${JSON.stringify(wc.water)})`);
    await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));
    await page.click('#lk-load button[data-vb=halcyon]'); await h.maybe(chartUntil('menu: Sail\'s lens back', '(s) => s.lens === "boat"'), 'menu: Sail\'s lens');
    check((await st()).lens === 'boat', 'menu: Sail picked again gives Sail\'s lens back');
  }
}
check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await h.done();
