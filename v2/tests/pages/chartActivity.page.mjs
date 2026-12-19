// The chart follows the activity (v2/ui/chart/chartLenses.js LENSES.glider, liveChart.js, flightLayer.js, mapScreen.js) on the real
// v2 page at Emerald Bay, 1280 × 720, mouse:
//   sail      a route to the narrows sailed: the menu's chart draws Sail's lens (the route's line, the wind's knots, the boat): the
//             owner's screenshot's chart, kept as it was
//   glider    the top bar's pick stands the hang glider on the bay's launch ramp, its run flies it; the menu's chart is its lens: no route, no route pin, no pilot line, no wind knots,
//             no map boat with her speed (its starts offer Launch here: gliderStarts.page.mjs); the craft's own mark, its heights in metres under it, its track, its air (the thermals the
//             sim holds, the bay's north wall, its launch, the glide's reach); the boat a quiet second mark whose card reads "Back to
//             the boat"; the water's card offers no Sail verb; the flight dials' map draws the air too
//   swap      the paraglider picked aloft (the craft control's hot swap): the mark is the paraglider's at once
//   sailplane after the boat, a fresh sailplane launch over the bay's water: its heights clear of the boxes and of "EMERALD BAY"
//   names     each glider frame: the heights touch no shown name (each name's box from the chart's label rows)
//   back      "Back to the boat" lands the boat back; the menu's chart is Sail's again, its route back
//   tessie    as Tessie: her lens, her mark and her own track, no route, no wind knots, no map boat
// Run by `npm run test:pages:v2 -- chartActivity` (LAKESHORE_BASE set), or node v2/tests/pages/chartActivity.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const t = await h.boot({ person: true, settings: { ...SEEN, glider: 'hang', mapHintSeen: true, sailHereSeen: true }, query: 'mode=sail&hour=14&seed=1&attract=0&chartground=webp&birth=fannette&mute=1&chatter=0',
  ready: () => window.__veliaLoading?.state === 'home' && window.__velia.m4?.ui?.services?.get('liveChart')?.shown, warm: 1.5 });
const { page, errors } = t;
const lc = (f, a) => page.evaluate(f, a);
const st = () => lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'), s = c.state, k = c.stats();
  const mb = document.querySelector('.lk-livechart .lkp-boat .lkp-cb');
  return { ...s, routeLine: k.routeLine.length, navLine: k.navLine.length, mapBoat: !!mb && mb.style.visibility !== 'hidden' && !!mb.getClientRects().length, kinds: s.pois.map((p) => p.kind) }; });
const chartUntil = (what, pred, arg = null) => t.until(new Function('arg', `const s = window.__velia.m4.ui.services.get('liveChart').state; return (${pred})(s, arg);`), arg, { what, within: 30 });
// the craft's heights touch no box of the room it keeps clear of (the air, the mark, the points, the chart's corners); the mark the hero's size
const tagClear = (ft) => !!ft && ft.room.every((k) => ft.box[2] <= k[0] || ft.box[0] >= k[2] || ft.box[3] <= k[1] || ft.box[1] >= k[3]);
const heroMark = (ft) => !!ft?.mark && ft.mark[2] - ft.mark[0] >= 28;
// the shown names whose box (anchor, alignment, angle) the heights touch
const namesUnder = (s) => {
  const t = s.flightTag?.box;
  return !t ? [] : s.labels.filter((l) => l.shown && l.alpha > 0 && l.w).filter((l) => {
    const x0 = l.align === 'left' ? 0 : l.align === 'right' ? -l.w : -l.w / 2, a = ((l.angle ?? 0) * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
    const q = [[x0, -l.h / 2], [x0 + l.w, -l.h / 2], [x0, l.h / 2], [x0 + l.w, l.h / 2]].map(([x, y]) => [l.x + x * c - y * n, l.y + x * n + y * c]);
    const b = [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
    return !(t[2] <= b[0] || t[0] >= b[2] || t[3] <= b[1] || t[1] >= b[3]);
  }).map((l) => l.id);
};
const SAIL_WORDS = ['Start here', 'Set as target', 'Anchor here', 'Start a race here', 'Sail here', 'Plan route', 'Add stop', 'Be Tessie'];
const openMenu = async (what) => {
  await page.keyboard.press('Escape');
  await t.until(() => window.__veliaLoading?.state === 'menu' && !!window.__velia.m4.ui.services.get('liveChart').shown, null, { what, within: 15 });
  await chartUntil(`${what}: still`, '(s) => !s.gliding'); await t.wait(400);
};
const closeMenu = async () => { await lc(() => window.__velia.m4.ui.services.get('menu').close()); await t.until(() => window.__veliaLoading?.state === 'gone', null, { what: 'the menu shut', within: 10 }); };

// ---- Sail: the route to the narrows, as in the owner's screenshot ----
await page.click('#lk-load .lk-links .lk-go');
await t.until(() => window.__veliaLoading?.state === 'gone' && window.__velia.m4.ui.services.get('played')?.as === 'boat', null, { what: 'sail: under way', within: 60, timeout: 120000 });
await t.wait(1500);
const planned = await lc(async () => { const ct = window.__velia.m4.ui.services.get('chartTarget'); const a = await ct.planRoute({ x: 1000, z: -930, name: 'The narrows' }); const b = ct.sailRoute(); return { a: !!a?.ok, b: !!b?.ok }; });
await t.wait(1000);
await openMenu('sail: the menu');
let s = await st();
check(planned.a && planned.b && s.lens === 'boat' && s.routeLine > 0 && /^\d+ kn$/.test(s.wind ?? ''), `sail: Sail's lens draws the route and the wind's knots (${s.lens}, route ${s.routeLine} pts, wind ${s.wind})`);
check(s.mapBoat && s.mark === 'mapBoat', `sail: the map's boat with her speed (${s.mark}, map boat ${s.mapBoat})`);
await closeMenu();

// ---- the glider, from the top bar's pick ----
await lc(() => window.__velia.activities.pick('glider'));
// the pick puts the hang glider live: on the bay's hill launch ramp ('stand', gliderLaunch.page.mjs) or flying; then the ramp's run, as a held W starts it
const live = !!await h.maybe(t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && !!g?.active && ['stand', 'aloft'].includes(g.state); }, null, { what: 'glider: live', within: 60, timeout: 180000, step: 0.25 }), 'glider: live');
const flying = live && !!await h.maybe(t.until(() => { const G = window.__velia.played.get('glider'), g = G.stats(); if (g.state === 'stand') G.runNow(); return g.active && g.state === 'aloft'; }, null, { what: 'glider: aloft', within: 10, step: 0.25 }), 'glider: aloft');
check(flying, `glider: the top bar's pick flies it (live ${live}: on the ramp or flying, then the run off its lip)`);
if (flying) {
  // A headwind can delay the first 20 m of ground track beyond six seconds.
  await t.until(() => window.__velia.played.get('glider').trail().length >= 2, null, { what: 'glider: track behind it', within: 15, step: 0.25 });
  const air = await lc(() => !!document.querySelector('#lk-fly .fd-map')?.hasAttribute('data-air'));
  check(air, 'glider: the flight dials\' map draws its air');
  await openMenu('glider: the menu');
  s = await st();
  check(s.lens === 'glider', `glider: the menu's chart takes its lens (${s.lens})`);
  check(s.routeLine === 0 && s.navLine === 0 && !s.kinds.some((k) => ['anchorage', 'racePin', 'buoy'].includes(k)), `glider: no route, no pilot line, no anchorage or race pin (route ${s.routeLine}, nav ${s.navLine}; ${[...new Set(s.kinds)].join(', ')})`);
  check(s.wind === null && !s.mapBoat && !/kn/.test(s.flight?.status ?? 'kn'), `glider: no boat speed and no knots (wind ${s.wind}, map boat ${s.mapBoat}, status "${s.flight?.status}")`);
  check(s.mark === 'craft:hang' && /^\d+ m · \d+ m AGL · [+−]?\d+\.\d m\/s$/.test(s.flight?.status ?? ''), `glider: the hang glider's mark and its heights under it (${s.mark}, "${s.flight?.status}")`);
  check(tagClear(s.flightTag) && heroMark(s.flightTag), `glider: the heights clear of every drawn box, the mark ${s.flightTag?.mark ? Math.round(s.flightTag.mark[2] - s.flightTag.mark[0]) : '?'} px (${JSON.stringify(s.flightTag?.box)} of ${s.flightTag?.room.length} boxes)`);
  check(namesUnder(s).length === 0, `glider: the heights over no shown name (${namesUnder(s).join() || 'none'})`);
  const f = s.flight ?? {};
  check(s.track === 'glider' && f.track >= 2, `glider: its own track (${s.track}, ${f.track} points)`);
  check(f.thermals >= 1 && f.launch && f.reach > 1000 && f.ridges?.some((r) => r.id === 'emerald-north'), `glider: its air: ${f.thermals} thermals, the launch, the reach ${f.reach} m, ridges ${JSON.stringify(f.ridges)}`);
  check(s.kinds.includes('second'), 'glider: the boat a quiet second mark');
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select('second')); await h.maybe(chartUntil('glider: the boat\'s card', '(s) => !!s.card'), 'glider: the boat\'s card');
  check((await st()).card?.action === 'Back to the boat', 'glider: the boat\'s card reads "Back to the boat"');
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));
  const wc = await lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'); c.openWater(500, -500); return { water: c.state.water, text: document.querySelector('.lk-livechart .lkc-card')?.innerText ?? '' }; });
  check(wc.water && wc.water.actions.length === 0 && !SAIL_WORDS.some((w) => wc.text.includes(w)), `glider: the water's card offers no Sail verb (${JSON.stringify(wc.water?.actions)})`);
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null));
  await closeMenu();
  // the hot swap: the paraglider aloft
  const sw = await lc(() => window.__velia.played.get('glider').switchCraft('para'));
  await h.maybe(t.until(() => { const g = window.__velia.played.get('glider').stats(); return g.craftId === 'para' && g.state === 'aloft'; }, null, { what: 'swap: the paraglider aloft', within: 20 }), 'swap');
  await t.wait(1000);
  await openMenu('swap: the menu');
  s = await st();
  check(sw && s.lens === 'glider' && s.mark === 'craft:para' && s.routeLine === 0, `swap: the paraglider's mark at once, still no route (${s.mark})`);
  check(tagClear(s.flightTag) && heroMark(s.flightTag), `swap: the heights clear of every drawn box (${JSON.stringify(s.flightTag?.box)})`);
  check(namesUnder(s).length === 0, `swap: the heights over no shown name (${namesUnder(s).join() || 'none'})`);
  // the sailplane picked aloft too: saved, the next launch flies it
  await closeMenu();
  const sp = await lc(() => window.__velia.played.get('glider').switchCraft('sailplane'));
  check(sp, 'swap: the sailplane picked aloft');
  await openMenu('swap: the sailplane\'s menu');
  // back to the boat from its card
  await lc(() => window.__velia.m4.ui.services.get('liveChart').runAction('second'));
  const back = !!await h.maybe(t.until(() => window.__velia.played.as === 'boat', null, { what: 'back: the boat', within: 15 }), 'back: the boat');
  check(back, 'back: "Back to the boat" brings the boat back');
  if (back) {
    await t.wait(1500);
    await openMenu('back: the menu');
    s = await st();
    check(s.lens === 'boat' && s.routeLine > 0 && !!s.wind && s.flight === null && s.flightTag === null && s.mark === 'mapBoat', `back: Sail's chart again, its route and wind back, no glider air (${s.lens}, route ${s.routeLine}, wind ${s.wind}, ${s.mark})`);
    await closeMenu();
    // the sailplane, the last craft picked: a fresh launch, its tow released over the bay's open water by "EMERALD BAY"
    await lc(() => window.__velia.activities.pick('glider'));
    const sailAloft = () => {
      const g = window.__velia.played.get?.('glider')?.stats?.();
      return window.__velia.played.as === 'glider' && g?.craftId === 'sailplane' && g.state === 'aloft';
    };
    if (await h.maybe(t.until(sailAloft, null, { what: 'sailplane: aloft', within: 60, timeout: 180000, step: 0.25 }), 'sailplane: aloft')) {
      await t.wait(1000);
      await openMenu('sailplane: the menu');
      s = await st();
      check(s.mark === 'craft:sailplane' && tagClear(s.flightTag) && namesUnder(s).length === 0,
        `sailplane: its heights clear of every drawn box and shown name (${s.mark}, ${namesUnder(s).join() || 'none'}, ${JSON.stringify(s.flightTag?.box)})`);
      await closeMenu();
    }
  }
}

// ---- Tessie ----
await lc(() => window.__velia.activities.pick('tessie'));
const asHer = !!await h.maybe(t.until(() => window.__velia.played.as === 'tessie', null, { what: 'tessie: played', within: 60, timeout: 180000, step: 0.25 }), 'tessie: played');
check(asHer, 'tessie: the pick plays her');
if (asHer) {
  await page.keyboard.down('KeyW'); await t.wait(8000); await page.keyboard.up('KeyW');
  await openMenu('tessie: the menu');
  s = await st();
  check(s.lens === 'tessie' && s.mark === 'tessie' && s.track === 'tessie', `tessie: her lens, her mark, her own track (${s.lens}, ${s.mark}, ${s.track})`);
  check(s.routeLine === 0 && s.navLine === 0 && s.wind === null && !s.mapBoat && s.flight === null, `tessie: no boat route, pilot line, wind knots or map boat (route ${s.routeLine}, wind ${s.wind}, map boat ${s.mapBoat})`);
}
check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await h.done();
