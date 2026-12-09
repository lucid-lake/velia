// Small craft and rentals on the one scheduler (v2/sim/lakeLife.js, the regions' `cast`): the power craft run their way from home to
// their loop and back (v2/living/powerTraffic.js), the jet skis go out by the hour on the hire sheet, the day boats come in, anchor on
// a rode and leave (v2/sim/anchoredBoats.js SMALL_ANCHOR), the charter trolls at dawn, the kayakers go out in sessions from their beach
// (launch, goal, rest, back: v2/sim/paddleSessions.js), the paddleboards in their hours. Behaviour only: homes, timetables, sessions,
// the no-wake water, no collisions with the moorings, the marks or the player's start, a busy dusk, nothing stepped far away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { lifeOf, lifeAt, countOut, sessionsOut, outOf, hoursOf, castProblems } from '../sim/lakeLife.js';
import { castOf, trafficOf, birthplaceRows } from '../sim/regions.js';
import { createPowerTraffic, POWER, wayOut, wayIn, loopOfRow } from '../living/powerTraffic.js';
import { SMALL_ANCHOR, smallSwingRadius, ANCHORED_BOATS } from '../sim/anchoredBoats.js';
import { sessionPlan, sessionAt } from '../sim/paddleSessions.js';
import { residentKayaks, residentSups, laneDay, REGIONS, KAYAK_LIFE } from '../living/busyLake.js';
import { polyline } from '../../src/sim/kayaks/routes.js';
import { pierDistance } from '../sim/paddleWheeler.js';
import { decodePlanGrid, planChart } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';
import { regionDepths } from '../../tools/birthplace-check.mjs';
import { createSupFleet } from '../sim/sup.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const W = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const PIERS = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')).piers;
let chartC = null;
const chart = () => (chartC ??= planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/ui/planChart.bin'))))), chartInputs(JSON.parse(readFileSync(resolve(ROOT, 'v2/cruise/chartWorld.json'), 'utf8')))));
const CAST = castOf(W), TRAFFIC = trafficOf(W), STARTS = birthplaceRows(W), KN = 0.514444;
const castRow = (id) => CAST.find((c) => c.id === id), row = (id) => TRAFFIC.find((t) => t.id === id);
const regionRows = (region) => TRAFFIC.filter((t) => t.region === region && (t.kind === 'power' || t.kind === 'jetski'));
const LEVEL = { 'emerald-bay': null };   // the bay's depth: the chart's grid (its level is the bay's own); the others: their level
const leg = (a, b, step, f) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0; d <= L; d += step) f(a[0] + (b[0] - a[0]) * d / Math.max(L, 1e-9), a[1] + (b[1] - a[1]) * d / Math.max(L, 1e-9)); };
let moorC = null;
const moored = async () => (moorC ??= (await import('../sim/mooredFleet.js')).rowsOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/moored.json'), 'utf8'))));
const still = (x, z) => ({ x, z, heading: 0, u: 0 });

test('the hire sheet: sessions compile to hours out (the jet skis on the hour, back before the next); every new craft has a home, a timetable and a story', () => {
  assert.deepEqual(sessionsOut({ every: '1:00', from: '09:00', to: '11:00', len: 45 }), [[9, 9.75], [10, 10.75]]);
  for (const id of ['jetski', 'jetski-zephyr', 'tc-jetski']) {
    const w = outOf(castRow(id)); assert.ok(w.length >= 9 && w.every(([a, b]) => b - a < 1 && Number.isInteger(a)), `${id}: ${w.length} sessions on the hour`);
    const L = lifeOf(castRow(id)); assert.equal(lifeAt(L, 9.5).state, 'out'); assert.equal(lifeAt(L, 9.9).state, 'home');
  }
  const ids = ['charter-ski-run', 'evening-ski-run-a', 'evening-ski-run-b', 'pontoon-zephyr-a', 'pontoon-zephyr-b', 'day-sand-1', 'evening-sand-3', 'day-bay-1', 'evening-bay-3'];
  for (const id of ids) { const c = castRow(id); assert.ok(c && c.home && c.story && outOf(c).length, id); assert.ok(row(id), `${id}: a traffic row`); }
  assert.ok(castProblems([castRow('jetski'), { ...castRow('jetski'), id: 'x', out: [['09:00', '10:00']] }], { traffic: [row('jetski'), { id: 'x' }] }).some((p) => /one of them/.test(p)), 'sessions and hours out: one of them');
});

test('their ways from home to the loop: on water (1 m or more), in the no-wake water at 5 mph, 50 m off every start, clear of the other moored boats and the piers but their own', async () => {
  const levels = await regionDepths(), M = await moored(), C = chart();
  let n = 0;
  for (const t of TRAFFIC.filter((r) => (r.kind === 'power' || r.kind === 'jetski') && !r.anchor)) {
    const c = castRow(t.id), w = wayOut(t, c); assert.ok(w, `${t.id}: a way out`);
    const home = c.home.at, depth = levels[t.region] ? levels[t.region].depthAt : (x, z) => C.depthAt(x, z);
    for (let i = 0; i + 1 < w.path.pts.length; i++) leg(w.path.pts[i], w.path.pts[i + 1], 4, (x, z) => {
      n++; const nearHome = Math.hypot(x - home[0], z - home[1]);
      assert.ok(depth(x, z) >= 1 || nearHome < 20, `${t.id}: (${x.toFixed(0)}, ${z.toFixed(0)}) ${depth(x, z).toFixed(1)} m`);
      for (const s of STARTS) assert.ok(Math.hypot(s.x - x, s.z - z) >= 50, `${t.id}: by the ${s.id} start`);
      if (nearHome > 15) for (const m of M) assert.ok(Math.hypot(m.x - x, m.z - z) >= 8, `${t.id}: (${x.toFixed(0)}, ${z.toFixed(0)}) a moored ${m.kind} ${Math.hypot(m.x - x, m.z - z).toFixed(1)} m off`);
      if (nearHome > 40) assert.ok(pierDistance(PIERS, x, z, 200) >= 15, `${t.id}: (${x.toFixed(0)}, ${z.toFixed(0)}) by a pier`);
    });
  }
  assert.ok(n > 500, `${n} samples`);
  assert.ok(POWER.power.slowKn <= 5 * 0.869 && POWER.jetski.slowKn <= 5 * 0.869, 'her way at 5 mph or under');
});

test('home to the loop and back, in sight: a Zephyr Cove runabout casts off her ball at 11:00, runs her way at 5 mph, planes on her loop; at her hours\' end she comes back along it to her ball; her moored boat is hidden only while she is out; never a jump', () => {
  const rows = regionRows('zephyr-cove').filter((r) => r.id === 'runabout-zephyr'), c = castRow('runabout-zephyr'), home = c.home.at;
  const T = createPowerTraffic({ rows, cast: CAST, hour: 10.95, depthAt: () => 20 }), b = T.boats[0];
  assert.equal(b.phase, 'home'); assert.deepEqual(T.away(), [], 'at home: her moored row shows her');
  const P = still(home[0] - 150, home[1]);   // the player 150 m off her ball
  let h = 10.95, prev = [b.x, b.z], worst = 0, slowMax = 0, planed = false;
  for (let i = 0; i < 20 * 1800; i++) {
    h += 0.05 / 3600; T.post(P, 0.05, i * 0.05, { hour: h });
    worst = Math.max(worst, Math.hypot(b.x - prev[0], b.z - prev[1]) - (b.v + 0.3) * 0.05); prev = [b.x, b.z];
    if (b.phase === 'out') slowMax = Math.max(slowMax, b.v / KN);
    if (b.phase === 'loop' && b.v / KN > 12) planed = true;
  }
  assert.ok(planed, 'out on her loop, planing'); assert.ok(slowMax <= POWER.power.slowKn + 0.3, `her way at ${slowMax.toFixed(1)} kn`);
  assert.deepEqual(T.away(), [home], 'out: her moored row is hidden');
  // 15:00: her hours end with the player near her: she comes home by her way, at a crawl at the end
  const E = createPowerTraffic({ rows, cast: CAST, hour: 14.9, depthAt: () => 20 }), e = E.boats[0];
  h = 14.9; let near = Infinity; prev = [e.x, e.z]; worst = 0;
  for (let i = 0; i < 20 * 2400 && e.phase !== 'home'; i++) {
    h += 0.05 / 3600; E.post(still(e.x + 200, e.z), 0.05, i * 0.05, { hour: h });
    if (e.phase !== 'home') { worst = Math.max(worst, Math.hypot(e.x - prev[0], e.z - prev[1]) - (e.v + 0.3) * 0.05); prev = [e.x, e.z]; }
    if (e.phase === 'back') near = Math.min(near, Math.hypot(e.x - home[0], e.z - home[1]));
  }
  assert.equal(e.phase, 'home', `home by ${h.toFixed(2)} h`); assert.ok(near < 3, `onto her ball (${near.toFixed(1)} m)`);
  assert.ok(worst < 0.05, `no jump (${worst.toFixed(3)} m past her speed)`);
  assert.deepEqual(E.away(), []);
});

test('the jet skis on the hire sheet: out on the hour, back at the dock before the next hour, out again; a docked ski is drawn at her dock, bow in, not stepped', () => {
  const T = createPowerTraffic({ rows: regionRows('south-lake').filter((r) => r.id === 'jetski'), cast: CAST, hour: 9.55, depthAt: () => 20 }), j = T.boats[0], home = castRow('jetski').home.at;
  let h = 9.55, homeAt = null, outAgain = null;
  for (let i = 0; i < 20 * 2400; i++) {
    h += 0.05 / 3600; T.post(still(home[0] - 300, home[1]), 0.05, i * 0.05, { hour: h });
    if (homeAt == null && j.phase === 'home') homeAt = h;
    if (homeAt != null && outAgain == null && j.phase !== 'home') outAgain = h;
  }
  assert.ok(homeAt != null && homeAt < 10.02, `at her dock by ${homeAt?.toFixed(3)} h`);
  assert.ok(outAgain != null && outAgain >= 10 && outAgain < 10.02, `out again at ${outAgain?.toFixed(3)} h`);
  const N = createPowerTraffic({ rows: regionRows('south-lake').filter((r) => r.id === 'jetski'), cast: CAST, hour: 22, depthAt: () => 20 }), n = N.boats[0];
  assert.ok(n.docked && N.drawn.length === 1 && N.live.length === 0, 'at night: drawn at her dock, not out');
  const x0 = n.x; for (let i = 0; i < 50; i++) N.post(null, 0.05, i * 0.05, { hour: 22 }); assert.equal(n.x, x0, 'not stepped');
});

test('the day boats at anchor: in their region at its edge (out of the player\'s sight), in at 5 mph, anchored on a rode swung downwind (her middle within the swing circle), no riding light by day, a white one at night; out again at their hour', () => {
  const rows = regionRows('sand-harbor'), T = createPowerTraffic({ rows, cast: CAST, hour: 10.4, depthAt: () => 12 });
  const b = T.boats.find((o) => o.id === 'day-sand-1'), a = b.anchor, P = still(14223, -27196);
  assert.equal(b.phase, 'away');
  let h = 10.4, vmax = 0, settled = false, prev = null, worst = 0;
  for (let i = 0; i < 20 * 1800; i++) {
    h += 0.05 / 3600; T.post(P, 0.05, i * 0.05, { hour: h, windFromDeg: () => 225 });
    if (b.phase === 'in') vmax = Math.max(vmax, b.v / KN);
    if (b.live && prev) worst = Math.max(worst, Math.hypot(b.x - prev[0], b.z - prev[1]) - (b.v + 0.6) * 0.05);
    prev = b.live ? [b.x, b.z] : null;
  }
  assert.equal(b.phase, 'anchored'); assert.ok(vmax <= POWER.power.slowKn + 0.3 && vmax > 3, `in at ${vmax.toFixed(1)} kn`);
  const r = smallSwingRadius('runabout', 12), d = Math.hypot(b.x - a[0], b.z - a[1]);
  assert.ok(Math.abs(d - r) < 2, `on her rode: ${d.toFixed(1)} m off the anchor (swing ${r.toFixed(1)} m)`);
  const down = Math.atan2(b.x - a[0], -(b.z - a[1])) * 180 / Math.PI; assert.ok(Math.abs(((down - 45 + 540) % 360) - 180) < 25, `downwind of it (${down.toFixed(0)} degrees)`);
  assert.ok(worst < 0.1, `no jump (${worst.toFixed(3)} m)`);
  const glow = new Float32Array(8 * 32);
  assert.equal(T.lights(glow, 0, { sunElevDeg: 30 }), 0, 'no riding light by day');
  assert.ok(T.lights(glow, 0, { sunElevDeg: -10 }) >= 1, 'a riding light at night');
  // far from the player she is not stepped (cost ~0)
  const x0 = b.x; T.post(still(0, 0), 0.05, 1e4, { hour: h, windFromDeg: () => 90 }); assert.equal(b.x, x0);
  // she leaves at her hour: the player far, she is simply gone; the player near, she motors out
  const L = createPowerTraffic({ rows, cast: CAST, hour: 15.45, depthAt: () => 12 }), l = L.boats.find((o) => o.id === 'day-sand-1');
  assert.equal(l.phase, 'anchored');
  L.post(still(l.x + 100, l.z), 0.05, 0, { hour: 15.51 }); assert.equal(l.phase, 'leave', 'seen: she motors out');
  L.post(still(0, 0), 0.05, 0.05, { hour: 15.52 }); assert.equal(l.phase, 'away', 'unseen: gone');
});

test('the day boats\' ways in and anchors: on water, 100 m off every start, outside the keep-outs; each anchor 150 m off the starts, her swing clear of every other anchor, the moorings, the sloops at anchor and the kayakers\' lanes', async () => {
  const levels = await regionDepths(), C = chart(), M = await moored(), discs = W.regions.flatMap((r) => r.keepOut ?? []);
  const anchors = TRAFFIC.filter((t) => t.anchor), lanes = W.regions.flatMap((r) => [...(r.kayaks ?? []), ...(r.sups ?? [])]);
  assert.ok(anchors.length >= 18, `${anchors.length} day boats`);
  for (const t of anchors) {
    const depth = levels[t.region] ? levels[t.region].depthAt : (x, z) => C.depthAt(x, z), P = wayIn(t).pts, homeReal = castRow(t.id).home.kind !== 'away';
    for (let i = 0; i + 1 < P.length; i++) leg(P[i], P[i + 1], 5, (x, z) => {
      const atHome = homeReal && Math.hypot(x - P[0][0], z - P[0][1]) < 40;
      assert.ok(depth(x, z) >= 2 || atHome, `${t.id}: (${x.toFixed(0)}, ${z.toFixed(0)}) ${depth(x, z).toFixed(1)} m`);
      for (const s of STARTS) assert.ok(Math.hypot(s.x - x, s.z - z) >= 100, `${t.id}: by the ${s.id} start`);
      for (const [cx, cz, kr] of discs) assert.ok(Math.hypot(x - cx, z - cz) >= kr, `${t.id}: in the keep-out at (${cx}, ${cz})`);
    });
    const [ax, az] = t.anchor, kind = t.kit === 'pontoon' ? 'pontoon' : 'runabout', R = SMALL_ANCHOR[kind].maxR + 4;
    assert.ok(depth(ax, az) >= 2, `${t.id}: ${depth(ax, az).toFixed(1)} m at her anchor`);
    for (const s of STARTS) assert.ok(Math.hypot(s.x - ax, s.z - az) >= 150, `${t.id}: anchored by the ${s.id} start`);
    for (const o of anchors) if (o !== t) assert.ok(Math.hypot(o.anchor[0] - ax, o.anchor[1] - az) >= 2 * R, `${t.id} and ${o.id}: swing circles apart`);
    for (const m of M) assert.ok(Math.hypot(m.x - ax, m.z - az) >= R + 12, `${t.id}: a moored boat in her swing`);
    for (const s of ANCHORED_BOATS.filter((q) => q.at)) assert.ok(Math.hypot(s.at[0] - ax, s.at[1] - az) >= R + 45, `${t.id}: by the sloop at anchor ${s.id}`);
    for (const k of lanes) { const p = polyline(k.lane, true); for (let s = 0; s < p.length; s += 5) { const q = p.at(s); assert.ok(Math.hypot(q.x - ax, q.z - az) >= R + 10, `${t.id}: on ${k.id}'s lane`); } }
  }
});

test('the charter: a cruiser out of Ski Run Marina at first light, trolling the drop-off at 2-3 kn; home for lunch; not out at the default hour', () => {
  const t = row('charter-ski-run'), L = lifeOf(castRow('charter-ski-run'));
  assert.equal(t.kit, 'cruiser'); assert.ok(t.kn[0] >= 2 && t.kn[1] <= 3);
  for (const h of [6.5, 9, 14]) assert.equal(lifeAt(L, h).state, 'out', `${h}`);
  for (const h of [11.5, 18.75]) assert.equal(lifeAt(L, h).state, 'home', `${h}`);
  const T = createPowerTraffic({ rows: [t], cast: CAST, hour: 8, depthAt: () => 30 }), b = T.boats[0];
  assert.equal(b.phase, 'loop');
  for (let i = 0; i < 20 * 120; i++) T.post(null, 0.05, i * 0.05, { hour: 8 });
  assert.ok(b.v / KN >= 1.8 && b.v / KN <= 3.2 && b.plane < 0.05, `trolling at ${(b.v / KN).toFixed(1)} kn`);
});

test('a busy dusk and a quiet night: at 19:00 each start\'s craft (under way and at anchor) are at least noon\'s; the default hour has the dusk boats out; none at 23:00; a phone gets fewer (no day boats at anchor, the tier\'s one craft)', () => {
  for (const region of ['south-lake', 'zephyr-cove', 'tahoe-city', 'sand-harbor', 'emerald-bay']) {
    const rows = regionRows(region), n = (h, o = {}) => createPowerTraffic({ rows, cast: CAST, hour: h, depthAt: () => 20, ...o }).live.length;
    assert.ok(n(19) >= n(12), `${region}: ${n(19)} at 19:00, ${n(12)} at noon`);
    assert.equal(n(23), 0, `${region}: none out at night`);
    assert.ok(n(18.75, { tier: 'phone', anchored: false }) <= 1, `${region}: a phone`);
  }
  const at = (region, h) => createPowerTraffic({ rows: regionRows(region), cast: CAST, hour: h, depthAt: () => 20 }).live;
  assert.ok(at('sand-harbor', 12).filter((b) => b.phase === 'anchored').length >= 4, 'Sand Harbor at noon: the coves fill with anchored boats');
  assert.ok(at('sand-harbor', 19).filter((b) => b.phase === 'anchored').length >= 5, 'Sand Harbor at 19:00: the sunset boats');
  assert.ok(at('emerald-bay', 13).filter((b) => b.phase === 'anchored').length >= 2, 'Emerald Bay at 13:00: the day boats off Vikingsholm');
  assert.ok(at('zephyr-cove', 13.5).some((b) => b.row.kit === 'pontoon'), 'Zephyr Cove at 13:30: a rental pontoon out');
});

test('the kayakers\' sessions: from their beach out to the lane, a rest at its goal, back to the beach; more out in the calm morning than mid-afternoon, at least as many at 19:00 as at noon, none at night; a session\'s path on water and 60 m off every start', () => {
  const C = chart();
  const plan = sessionPlan([[0, 0], [100, 0], [100, 100], [0, 100]], [-50, 50], { restS: 100, speedMs: 1 });
  assert.equal(plan.pts[0][0], -50); assert.ok(plan.goalS > 0 && plan.goalS < plan.L);
  assert.deepEqual(sessionAt(plan, plan.goalS + 50), { s: plan.goalS, restLeft: 50, done: false });
  assert.equal(sessionAt(plan, plan.runS + 1).done, true);
  const lanes = new Map(W.regions.flatMap((r) => (r.kayaks ?? []).map((k) => [k.id, k]))), byRegion = {};
  for (const c of CAST.filter((q) => q.drives === 'kayak')) {
    const { plan: P, life } = laneDay(lanes.get(c.id), c), n = 1 + (lanes.get(c.id).mate ? 1 : 0) + (lanes.get(c.id).crew?.length ?? 0);
    (byRegion[c.region] ??= []).push({ life, n });
    for (const r of life.runs) assert.ok(r.end <= 21, `${c.id}: home by 21:00 (${r.end.toFixed(2)})`);
    for (let i = 0; i < P.pts.length; i++) leg(P.pts[i], P.pts[(i + 1) % P.pts.length], 5, (x, z) => {
      assert.ok(C.depthAt(x, z) > 0.3, `${c.id}: (${x.toFixed(0)}, ${z.toFixed(0)}) on water`);
      for (const s of STARTS) assert.ok(Math.hypot(s.x - x, s.z - z) >= 60, `${c.id}: by the ${s.id} start`);
    });
  }
  const out = (region, h) => byRegion[region].reduce((a, q) => a + (lifeAt(q.life, h).state === 'run' ? q.n : 0), 0);
  for (const region of Object.keys(byRegion)) {
    assert.ok(out(region, 19) >= out(region, 12), `${region}: ${out(region, 19)} at 19:00, ${out(region, 12)} at noon`);
    assert.equal(out(region, 22) + out(region, 6), 0, `${region}: none at night`);
  }
  const all = (h) => Object.keys(byRegion).reduce((a, r) => a + out(r, h), 0);
  assert.ok(all(8.25) + all(9) > all(15) + all(15.75), `morning ${all(8.25) + all(9)}, afternoon ${all(15) + all(15.75)}`);
  // the fleet's slots: out only on a session, placed on its path at the clock; the guided tour, a guide and five in one group
  const slots = residentKayaks(REGIONS, birthplaceRows(W), { seed: 1, hour: 11.5, polyline, loaded: 'sand-harbor' }).filter((s) => s.region === 'sand-harbor');
  const tour = slots.filter((s) => s.route.id === 'kayak-bonsai-tour');
  assert.equal(tour.length, 6); assert.ok(tour.every((s) => s.group === 'kayak-bonsai-tour' && s.out(11.5) && !s.out(12.5)));
  const a = tour[0].at(11.5), b2 = tour[0].at(11.6); assert.ok(b2.s0 >= a.s0 || b2.restLeft > 0, 'on along the path');
});

test('the paddleboards: out in their hours, in and out only out of sight', () => {
  const slots = residentSups(REGIONS, birthplaceRows(W), { seed: 1, hour: 13, polyline, loaded: 'south-lake', max: 4 });
  assert.ok(slots.length && slots.every((s) => s.out), 'their hours from their cast rows');
  let h = 13, far = false;
  const F = createSupFleet({ slots, hour: () => h, farFrom: () => far });
  F.step(0.1); const n0 = F.marks().length; assert.ok(n0 > 0);
  h = 15; F.step(0.1); assert.equal(F.marks().length, n0, 'their hours over, but seen: still out');
  far = true; F.step(0.1); assert.ok(F.marks().length < n0, 'out of sight: in');
  // the evening: a row's hours run past the day's (SUP.hours ends 19:00); the board goes out on her row, not the day's clock
  const eve = slots.filter((s) => s.out(19.75));
  assert.ok(eve.length, 'a board out at 19:45 on her row');
  const G = createSupFleet({ slots: eve, hour: () => 19.75 }); G.step(0.1);
  assert.equal(G.marks().length, eve.length, 'out at 19:45, past the day\'s 19:00');
  const N = createSupFleet({ slots: eve.map((s) => ({ ...s, out: undefined })), hour: () => 19.75 }); N.step(0.1);
  assert.equal(N.marks().length, 0, 'a board with no row keeps the day\'s hours');
});

test('the anchoredBoats kinds: a runabout\'s and a pontoon\'s rode (a short scope, a swing kept in its range); the sloops keep theirs', () => {
  for (const k of ['runabout', 'pontoon']) { assert.equal(smallSwingRadius(k, 0), SMALL_ANCHOR[k].minR); assert.equal(smallSwingRadius(k, 100), SMALL_ANCHOR[k].maxR); }
  assert.ok(smallSwingRadius('runabout', 4) > SMALL_ANCHOR.runabout.minR);
  assert.ok(ANCHORED_BOATS.every((r) => !String(r.anchorage).includes('Sand Harbor')), 'Sand Harbor\'s boats at anchor are its day boats now');
});

test('Regatta\'s spectators: three runabouts and pontoons anchored outside every place race\'s course, near its start: 110 m or more off every leg and line, on 6 m of water or more, 60 m off the shore, clear of the keep-outs; static, head to the wind, drawn in the race only', async () => {
  const { PLACE_RACES } = await import('../sim/racePlaces.js'), { spectatorsOf, spectatorBoats } = await import('../regatta/spectators.js');
  const C = chart(), discs = W.regions.flatMap((r) => r.keepOut ?? []);
  const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
  for (const r of PLACE_RACES) {
    const S = spectatorsOf(r.id); assert.equal(S.length, 3, r.id); assert.ok(S.some((s) => s.kit === 'pontoon') && S.some((s) => s.kit !== 'pontoon'), `${r.id}: runabouts and a pontoon`);
    const sc = [(r.start.a[0] + r.start.b[0]) / 2, (r.start.a[1] + r.start.b[1]) / 2], f = r.finish, fc = f.centre ?? [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
    const pts = [sc, ...r.legs.map((l) => (l.kind === 'gate' ? [(l.green[0] + l.red[0]) / 2, (l.green[1] + l.red[1]) / 2] : l.at)), fc];
    const segs = pts.slice(1).map((p, i) => [pts[i], p]).concat([[r.start.a, r.start.b]], f.a ? [[f.a, f.b]] : [], r.shortcut ? [[pts[0], r.shortcut.safeVia], [r.shortcut.safeVia, pts[1]]] : []);
    for (const s of S) {
      assert.ok(Math.min(...segs.map(([a, b]) => segD(s.at, a, b))) >= 110, `${r.id}: a spectator on the course`);
      assert.ok(C.depthAt(...s.at) >= 6 && C.shoreAt(...s.at) >= 60, `${r.id}: ${C.depthAt(...s.at).toFixed(1)} m, ${C.shoreAt(...s.at).toFixed(0)} m off`);
      for (const [cx, cz, kr] of discs) assert.ok(Math.hypot(s.at[0] - cx, s.at[1] - cz) >= kr, `${r.id}: in a keep-out`);
      assert.ok(Math.hypot(s.at[0] - sc[0], s.at[1] - sc[1]) <= 800, `${r.id}: near the start`);
    }
    const B = spectatorBoats(r.id, () => 200); assert.ok(B.every((b) => b.v === 0 && b.docked && Math.abs(b.heading * 180 / Math.PI - 200) <= 8.01), `${r.id}: static, head to the wind`);
  }
});
