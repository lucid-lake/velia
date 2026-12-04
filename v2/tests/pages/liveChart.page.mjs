// The live chart on the real v2 page (on by default since Phase 2b) (Phase 2a; v2/ui/chart/liveChart.js), 1280 × 720, mouse:
//   open      N opens the menu, the same screen (Phase 2b): the full-window chart behind the panel in place of the enlarged one; the ground
//             drawn (the shipped WebP under ?chartground=webp); the view follows the boat, centred in what the panel leaves
//   zoom      the wheel zooms about the pointer (the world point under it stays), − zooms out, + in
//   pan       a drag pans and un-follows the boat; the ⌖ chip shows; a click on it follows again
//   hover     the pointer over a pin rings it and lifts its name
//   select    a click opens the small card with one action, "Start here"; Esc closes the card first, the chart stays
//   sail      "Start here" moves her to The narrows under the veil and the chart closes
//   cost      one touch read a frame at most (a work count, gated); the draw's p95 against 1.5 ms (reported; --strict gates it)
//   follow    in play, the chart open and following her for 30 s of test time under NAV, at game speed 1 and 2: the drawn layer
//             slides between redraws (chartFollow.js), the names are laid out at most twice a second, the chart's frame p95 is under
//             1.5 ms, the wind grid samples in slices of 1 ms at most and not while she only drifts across it; the chart hidden: no
//             chart work at all (draws, layouts, wind frames, samples)
// The pages run on the test clock (lib/harness.mjs): the chart's own loop runs on the same frames (engine/frameDriver.js side), so a
// wait is test time (pause: and as much wall time, for CSS and the pointer).
// Run by `npm run test:pages:v2 -- liveChart` (LAKESHORE_BASE set), or node v2/tests/pages/liveChart.page.mjs --base http://127.0.0.1:<port>
import { pickMode } from './pick.mjs';
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'mode=sail&hour=15&seed=1&attract=0&chartground=webp&birth=fannette';
const HOME = () => window.__veliaLoading?.state === 'home' && !!window.__velia?.m4?.ui && !!window.__velia.m4.front?.birthplaceCard && document.getElementById('lk-load').dataset.build !== 'wait';
const CHART_PLAY = () => { const l = window.__velia.m4.ui.services.get('liveChart'); return !!(l?.shown && l.state.ground !== 'none' && l.state.mode === 'play'); };
const openChart = () => { const t = window.__velia.m4.ui.chart.chart.toggle; t.shown = true; t.pin(); };   // the chart dial opens the menu: the same screen
// a page under way in Sail: the home card, Set sail, the veil gone
async function underWay(query) {
  const t = await h.boot({ person: true, settings: { ...SEEN, mapHintSeen: true }, query, ready: HOME, warm: 0.6 });
  await pickMode(t.page, 'sail');   // the panel: Set sail starts the selected mode
  await t.until(() => window.__veliaLoading.state === 'gone', null, { what: 'under way', within: 60 });
  await t.wait(1000);
  return t;
}
const t = await underWay(Q);
const { page, errors } = t;
const pause = (ms) => t.pause(ms);
const lc = (f) => page.evaluate(f);
const st = () => lc(() => window.__velia.m4.ui.services.get('liveChart')?.state ?? null);
await page.evaluate(openChart);   // the chart takes the keys once it is focused
await t.until(CHART_PLAY, null, { what: 'open: the chart in play', within: 30 });
await page.focus('.lk-livechart');
await pause(400);
let s = await st();
check(s && s.w === 1280 && s.h === 720 && s.ground === 'webp', `open: the full-window chart, its ground drawn (${s?.w}×${s?.h}, ${s?.ground})`);
check(await lc(() => getComputedStyle(document.querySelector('.lk-chart .big')).display === 'none'), 'open: the old enlarged chart is not shown');
const b0 = await lc(() => { const b = window.__velia.boat.state; return { x: b.x, z: b.z }; });
check(s.following && Math.hypot(s.view.cx + (s.insets.left / 2) * s.view.mpp - b0.x, s.view.cz - b0.z) < 30, `open: the view follows the boat, centred in what the panel leaves (${s.view.cx.toFixed(0)}, ${s.view.cz.toFixed(0)} vs ${b0.x.toFixed(0)}, ${b0.z.toFixed(0)}; inset ${s.insets.left})`);

// zoom: the wheel about the pointer
const before = await lc(() => { const l = window.__velia.m4.ui.services.get('liveChart'), v = l.state.view; return { mpp: v.mpp, wx: v.cx + (900 - 640) * v.mpp, wz: v.cz + (250 - 360) * v.mpp }; });
await page.mouse.move(900, 250);
await page.mouse.wheel(0, -300); await pause(500);
s = await st();
const under = { x: s.view.cx + (900 - 640) * s.view.mpp, z: s.view.cz + (250 - 360) * s.view.mpp };
check(s.view.mpp < before.mpp * 0.6 && Math.hypot(under.x - before.wx, under.z - before.wz) < 3 * s.view.mpp, `zoom: the wheel zooms in about the pointer (${before.mpp.toFixed(2)} → ${s.view.mpp.toFixed(2)} m/px; the point under it moved ${Math.hypot(under.x - before.wx, under.z - before.wz).toFixed(1)} m)`);
check(!s.following, 'zoom: a zoom about the pointer leaves the boat');
await page.focus('.lk-livechart'); { const m0 = s.view.mpp; await page.keyboard.press('Minus'); await pause(450);
  s = await st(); check(s.view.mpp > m0 * 1.3, `zoom: − zooms out a step (${m0.toFixed(2)} → ${s.view.mpp.toFixed(2)} m/px)`); }
// the whole bay (the map's 1-3 keys went: the wheel, + − and the buttons zoom)
await lc(() => { const c = window.__velia.m4.ui.services.get('liveChart'), v = c.state.view; c.setView({ center: { x: v.cx, z: v.cz }, mpp: 6.5, animate: false }); });
await pause(450);
s = await st();
// the boat over the map: her words are plain haloed text (no plate) and never sit at full strength on a name or a pin; she reserves no room
await pause(400);
const bw = await lc(() => { const el = document.querySelector('.lk-livechart .lkp-cb'), w = el?.querySelector('.inr'); if (!w) return null; const cs = getComputedStyle(w), r = w.getBoundingClientRect(), a = +cs.opacity;
  const over = window.__velia.m4.ui.services.get('liveChart').marks().filter((m) => r.right > m[0] && r.left < m[2] && r.bottom > m[1] && r.top < m[3]).length;
  return { bg: cs.backgroundColor, border: cs.borderTopWidth, blur: cs.backdropFilter, a, over, side: el.dataset.words }; });
check(bw && /rgba\(0, 0, 0, 0\)|transparent/.test(bw.bg) && bw.border === '0px' && (!bw.blur || bw.blur === 'none'), `the boat's words: no plate behind them (${JSON.stringify(bw)})`);
check(bw && (bw.over === 0 || bw.a < 0.5), `the boat's words: clear of every name and pin, or faded where they would cover one (${bw?.over} under them, opacity ${bw?.a}, ${bw?.side})`);
await page.keyboard.press('Equal'); await pause(450);
const s2 = await st();
check(s2.view.mpp < s.view.mpp * 0.75, `zoom: + zooms in (${s.view.mpp.toFixed(2)} → ${s2.view.mpp.toFixed(2)})`);
const bayNames = s.labels.filter((l) => l.shown).map((l) => l.id);
// zoom 1 is the whole lake (the chart's full extent): the lake's own name and her start's show; the bay's small names (class C) do not
check(['n-tahoe', 'n-bp-fannette'].every((n) => bayNames.includes(n)) && !bayNames.includes('n-beach'), `names: the whole lake shows the lake's name and her start's, no class C (${bayNames.join(', ')})`);

// pan: a drag, the chip, back to the boat
const p0 = (await st()).view;
await page.mouse.move(700, 400); await page.mouse.down(); await page.mouse.move(600, 380, { steps: 6 }); await page.mouse.up(); await pause(200);
s = await st();
check(!s.following && Math.abs(s.view.cx - (p0.cx + 100 * p0.mpp)) < 2 * p0.mpp, `pan: the drag moves the map with the hand (${(s.view.cx - p0.cx).toFixed(0)} m east)`);
check(await lc(() => !document.querySelector('.lk-livechart .lkc-rc').hidden), 'pan: the ⌖ chip shows while off the boat');
await page.click('.lk-livechart .lkc-rc'); await pause(600);
s = await st();
check(s.following && await lc(() => document.querySelector('.lk-livechart .lkc-rc').hidden), 'pan: the chip follows the boat again and goes');

// hover and select a pin: The narrows
await lc(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: 800, z: -880 }, mpp: 3, animate: false }));
await pause(300);
const at = await lc(() => window.__velia.m4.ui.services.get('liveChart').toClient(800, -910));
await page.mouse.move(at.x + 3, at.y - 2); await pause(450);
s = await st();
const name = s.labels.find((l) => l.id === 'n-bp-narrows');
check(s.hover === 'bp-narrows' && name?.alpha > 0.9, `hover: the pin rings and its name is up (${s.hover}, name ${name?.alpha})`);
await page.mouse.click(at.x + 3, at.y - 2); await pause(350);
s = await st();
check(s.card?.name === 'The narrows' && s.card.action === 'Start here', `select: the small card with one action (${JSON.stringify(s.card)})`);
await page.keyboard.press('Escape'); await pause(250);
s = await st();
check(!s.card && await lc(() => window.__velia.m4.ui.services.get('liveChart').shown), 'select: Esc closes the card first; the chart stays');
// a still chart builds nothing again: redraws read the rows, the names and their layout as they were (work counts, gated always)
{
  const w0 = await lc(() => window.__velia.m4.ui.services.get('liveChart').stats());
  for (let i = 0; i < 5; i++) { await lc(() => window.__velia.m4.ui.services.get('liveChart').resize()); await pause(120); }
  const w1 = await lc(() => window.__velia.m4.ui.services.get('liveChart').stats()), d = (k) => w1[k] - w0[k];
  check(d('draws') >= 4 && d('rowBuilds') === 0 && d('nameBuilds') === 0 && d('layouts') === 0, `still: ${d('draws')} redraws, ${d('rowBuilds')} row builds, ${d('nameBuilds')} name builds, ${d('layouts')} layouts`);
  check(w1.islands === 1, `the island sensed from the terrain (${w1.islands})`);
}
await page.mouse.click(at.x + 3, at.y - 2); await pause(300);
const stats = await lc(() => window.__velia.m4.ui.services.get('liveChart').stats());
await page.click('.lk-livechart .lkc-card .go');
await t.until(() => window.__velia.birthplaces.current === 'narrows', null, { what: 'sail: at The narrows', within: 15 });
await pause(1500);
const b1 = await lc(() => { const b = window.__velia.boat.state; return { x: b.x, z: b.z }; });
check(Math.hypot(b1.x - 800, b1.z + 910) < 120, `sail: Start here moves her to The narrows (${b1.x.toFixed(0)}, ${b1.z.toFixed(0)})`);
check(await lc(() => !window.__velia.m4.ui.services.get('liveChart').shown && !window.__velia.m4.ui.services.get('chart').chart.toggle.pinned), 'sail: the chart closes so the move is seen');
check(stats.touchReadsMax <= 1 && stats.touchReads < stats.draws, `cost: one touch read a frame at most, fewer reads than draws (${stats.touchReads} reads in ${stats.draws} draws; most ${stats.touchReadsMax} a frame)`);   // a work count: gated always
check(stats.draws > 10, `cost: the chart drew (${stats.draws} draws)`);
h.budget(stats.drawMsP95, 1.5, `cost: the draw's p95 over ${stats.draws} draws (max ${stats.drawMsMax} ms)`);   // a wall-clock time: reported, gated with --strict
check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await t.close();

// ---------------- follow: the chart open in play, following her under NAV for 30 s of test time ----------------
const FOLLOW_S = 30, FRAME_MS = 1.5;
const work = (last = [300, 120]) => t2.eval(([n, k]) => { const l = window.__velia.m4.ui.services.get('liveChart'), s = l.stats(n, k), w = s.wind; const b = window.__velia.boat.state;
  return { draws: s.draws, layouts: s.layouts, nameBuilds: s.nameBuilds, rowBuilds: s.rowBuilds, groundDraws: s.groundDraws, frames: s.frames, slides: s.slides, frameMsP95: s.frameMsP95, drawMsP95: s.drawMsP95,
    following: l.state.following, shown: l.shown, kn: b.sog / 0.514444, wind: w ? { frames: w.frames, samples: w.grid.samples, slices: w.grid.slices, sliceMax: w.windSampleMs.max, sliceP95: w.windSampleMs.p95, running: w.running } : null }; }, last, 'the chart\'s work');
let t2 = null;
for (const speed of [1, 2]) {
  t2 = await underWay(`${Q}&speed=${speed}`);
  await t2.eval(() => { const ct = window.__velia.m4.ui.services.get('chartTarget'), b = window.__velia.boat.state; return ct.sailHere({ x: b.x + 1500, z: b.z - 1500 }); }, null, 'NAV to a mark 2 km off');   // NAV sails her there
  await t2.wait(10000);
  await t2.eval(openChart, null, 'open the chart');
  await t2.until(CHART_PLAY, null, { what: 'follow: the chart in play', within: 30 });
  await t2.until(() => { const w = window.__velia.m4.ui.services.get('liveChart').stats().wind; return !!w?.running && w.grid.samples >= 640; }, null, { what: 'follow: the wind grid filled', within: 10 });
  await t2.wait(1000);
  const a = await work();
  await t2.wait(FOLLOW_S * 1000);
  const b0 = await work(), b = await work([Math.max(1, b0.draws - a.draws), Math.max(1, b0.wind.slices - a.wind.slices)]), d = (k) => b[k] - a[k], wd = (k) => b.wind[k] - a.wind[k];   // the times over this run's draws and slices alone
  const tag = `follow at game speed ${speed} (${b.kn.toFixed(1)} kn, ${FOLLOW_S} s, ${d('frames')} frames)`;
  console.log(`${tag}: ${JSON.stringify({ draws: d('draws'), layouts: d('layouts'), nameBuilds: d('nameBuilds'), rowBuilds: d('rowBuilds'), groundDraws: d('groundDraws'), slides: d('slides'), frameMsP95: b.frameMsP95, drawMsP95: b.drawMsP95,
    wind: { frames: wd('frames'), samples: wd('samples'), slices: wd('slices'), sliceP95: b.wind.sliceP95, sliceMax: b.wind.sliceMax } })}`);
  check(a.following && b.following && d('frames') >= FOLLOW_S * 29, `${tag}: the chart follows her on every test frame`);
  check(d('draws') <= FOLLOW_S * 10 && d('draws') >= FOLLOW_S * 2 && d('slides') > d('draws'), `${tag}: ${d('draws')} redraws, the layer slid ${d('slides')} times between them`);
  check(d('layouts') <= FOLLOW_S * 2, `${tag}: ${d('layouts')} name layouts (at most 2 a second); ${d('nameBuilds')} name builds, ${d('rowBuilds')} row builds`);
  h.ceiling(b.drawMsP95, FRAME_MS, `${tag}: the draw's p95 over its ${d('draws')} redraws`);   // gated: the draw's budget
  h.ceiling(b.frameMsP95, FRAME_MS, `${tag}: the chart's frame p95 over the last 300 frames (its whole work a frame, the redraws among them)`);
  check(b.wind && wd('frames') >= FOLLOW_S * 19 && wd('frames') <= FOLLOW_S * 31, `${tag}: the streaks ran ${wd('frames')} frames (20 to 30 a second)`);
  // the grid is sampled again when the wind there changes 1 m/s (a gust) or the view moves 20 px, never on a 2 Hz clock (60 a run)
  check(b.wind && wd('samples') <= 24 * 640, `${tag}: the wind grid sampled ${wd('samples')} times (${(wd('samples') / 640).toFixed(1)} fields) in ${wd('slices')} slices`);
  // a slice stops at its 0.5 ms budget; one sample can still run past it when the wind module builds a lee tile for a new 5° bin
  // (src/sim/wind.js bin(): 2 to 30 ms, once per tile): the longest is printed, the slices' p95 gated
  h.ceiling(b.wind?.sliceP95, 1, `${tag}: the wind slices' p95 (the longest ${b.wind?.sliceMax} ms)`);
  if (speed === 2) {
    // hidden: the chart closed, she sails on; nothing of the chart runs
    await t2.page.keyboard.press('Escape');
    await t2.until(() => !window.__velia.m4.ui.services.get('liveChart').shown, null, { what: 'hidden: the chart closes', within: 10 });
    await t2.wait(500);
    const c = await work(); await t2.wait(10000); const e = await work();
    const z = ['draws', 'layouts', 'frames', 'slides', 'nameBuilds', 'rowBuilds'].map((k) => [k, e[k] - c[k]]).concat([['wind frames', e.wind.frames - c.wind.frames], ['wind samples', e.wind.samples - c.wind.samples]]);
    check(z.every(([, v]) => v === 0) && !e.wind.running, `hidden: no chart work in 10 s (${z.map(([k, v]) => `${k} ${v}`).join(', ')})`);
  }
  check(!t2.errors.length, `${tag}: no page errors${t2.errors.length ? `: ${t2.errors.slice(0, 3).join(' | ')}` : ''}`);
  await t2.close();
}
await h.done();
