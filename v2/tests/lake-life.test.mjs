// Lake life (v2/sim/lakeLife.js and the regions' `cast`): every timetabled craft has a home, a timetable and a story; one scheduler
// says where each is in its day and the craft's own driver moves it (v2/sim/paddleWheeler.js, v2/sim/tourBoat.js,
// v2/living/powerTraffic.js). Behaviour only: deterministic timetables, homes (one craft each), the no-wake legs (600 ft of the shore
// and Emerald Bay at 5 mph), the night berths, a busy dusk at the default start, the big boats kept apart in the bay's channel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { lifeOf, lifeAt, nextDep, outAt, castProblems, hoursOf, LIFE } from '../sim/lakeLife.js';
import { castOf, trafficOf, birthplaceRows } from '../sim/regions.js';
import { createPaddleWheeler, paddleLaps, paddleLapS, paddleRoute, paddleRunFor, pierDistance, PADDLE_RUN } from '../sim/paddleWheeler.js';
import { createTourBoat, routeLoop, tourTimetable, tourPhase, tourLapS, tourDay, placeAt, birthPhase, TOUR, TOUR_ROUTE, TOUR_HOME } from '../sim/tourBoat.js';
import { createPowerTraffic, POWER, loopOfRow } from '../living/powerTraffic.js';
import { channelAt } from '../terrain/channel.js';
import { decodePlanGrid, planChart } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const W = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const PIERS = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')).piers;
let chartC = null;
const chart = () => (chartC ??= planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/ui/planChart.bin'))))), chartInputs(JSON.parse(readFileSync(resolve(ROOT, 'v2/cruise/chartWorld.json'), 'utf8')))));
const CAST = castOf(W), TRAFFIC = trafficOf(W), row = (id) => TRAFFIC.find((t) => t.id === id);
const lapSOf = (c) => (c.id === 'glass' ? () => tourLapS() : row(c.id)?.kind === 'paddle' ? paddleLapS(row(c.id)) : () => 0);
const life = (id) => { const c = CAST.find((x) => x.id === id); return lifeOf(c, { lapS: lapSOf(c) }); };
const NO_WAKE = Object.freeze({ shoreM: 183, mph5Kn: 5 * 0.868976 });   // 600 ft; 5 mph in knots
const BAY = Object.freeze({ centre: W.regions.find((r) => r.id === 'emerald-bay').centre, r: W.regions.find((r) => r.id === 'emerald-bay').radiusM });
const inBay = (x, z) => Math.hypot(x - BAY.centre[0], z - BAY.centre[1]) < BAY.r;

test('the table: every power-driven craft (the paddle-wheelers, Velia Travel, the runabouts, the jet skis) has a cast row with a home, a timetable and a story; no faults; no two share a home', async () => {
  assert.deepEqual(castProblems(CAST, { lapS: lapSOf, traffic: TRAFFIC }), []);
  const ids = new Set(CAST.map((c) => c.id));
  for (const t of TRAFFIC) assert.ok(ids.has(t.id), `${t.id}: a cast row`);
  assert.ok(ids.has('glass'), 'Velia Travel');
  for (const c of CAST) assert.ok(['pier', 'berth', 'slip', 'ball', 'dock'].includes(c.home.kind) && c.home.name, `${c.id}: ${c.home.kind}`);
  // the check finds a shared home, a run with no time to get home, a craft with neither runs nor hours out
  const g = CAST.find((c) => c.id === 'glass'), r = CAST.find((c) => c.id === 'runabout-a');
  assert.ok(castProblems([g, { ...r, home: { ...r.home, at: [g.home.at[0] + 3, g.home.at[1]] } }], { lapS: lapSOf, traffic: TRAFFIC }).some((p) => /shares/.test(p)));
  assert.ok(castProblems([{ ...g, runs: [{ dep: '09:00' }, { dep: '09:30' }] }], { lapS: lapSOf, traffic: TRAFFIC }).some((p) => /not home/.test(p)));
  assert.ok(castProblems([{ ...g, runs: [{ dep: '22:30' }] }], { lapS: lapSOf, traffic: TRAFFIC }).some((p) => /ends after/.test(p)));
  assert.ok(castProblems([{ ...r, out: [] }], { lapS: lapSOf, traffic: TRAFFIC }).some((p) => /one of them/.test(p)));
  // the homes are real places: the big boats' at a pier, the moored craft's at a moored row
  const { rowsOf } = await import('../sim/mooredFleet.js');
  const moored = rowsOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/moored.json'), 'utf8')));
  for (const c of CAST) {
    // a paddle-wheeler lies off her pier's head (her stop is clear of its piles; the landing's own pier is the place plan's, not in the
    // piers file); the rest at a pier, a dock or a Keys slip, or on a moored row
    const pierM = c.home.kind === 'pier' ? 120 : 60;
    if (c.home.kind === 'pier' || c.home.kind === 'berth' || c.home.kind === 'dock' || (c.home.kind === 'slip' && c.region === 'south-lake')) assert.ok(pierDistance(PIERS, c.home.at[0], c.home.at[1], 1000) <= pierM, `${c.id}: ${pierDistance(PIERS, c.home.at[0], c.home.at[1], 1000).toFixed(0)} m from a pier`);
    else assert.ok(moored.some((m) => m.kind !== 'ball' && Math.hypot(m.x - c.home.at[0], m.z - c.home.at[1]) < 1), `${c.id}: her moored row`);
  }
});

test('the scheduler: deterministic; home, boarding, on a run (seconds since her departure), home again till the next; tomorrow\'s first after the last', () => {
  const Z = life('paddle-zephyr');
  assert.deepEqual(lifeAt(Z, 12), lifeAt(Z, 12));
  assert.equal(lifeAt(Z, 9).state, 'home'); assert.equal(lifeAt(Z, 9).due, 11);
  assert.equal(lifeAt(Z, 10.75).state, 'boarding');
  const r = lifeAt(Z, 12); assert.equal(r.state, 'run'); assert.equal(r.lap, 'main'); assert.ok(Math.abs(r.tIn - 3600) < 1e-6);
  assert.equal(lifeAt(Z, 18.75).lap, 'dinner', 'the dinner run at the default start');
  const n = lifeAt(Z, 22); assert.equal(n.state, 'home'); assert.ok(Math.abs(n.due - 35) < 1e-9, 'tomorrow 11:00 (unwrapped)');
  assert.equal(nextDep(Z, 30).dep, 35, 'unwrapped hours stay in their frame');
  assert.equal(hoursOf('18:45'), 18.75);
  // the power craft: out in their hours only
  const A = life('runabout-a');
  assert.equal(outAt(A, 12), true); assert.equal(outAt(A, 15), false); assert.equal(outAt(A, 18.75), true); assert.equal(outAt(A, 22), false);
});

test('the no-wake water: every leg of every timetabled craft within 600 ft (183 m) of the shore or in Emerald Bay is slow, and slow is 5 mph or under', () => {
  const C = chart();
  assert.ok(POWER.power.slowKn <= NO_WAKE.mph5Kn && POWER.jetski.slowKn <= NO_WAKE.mph5Kn && PADDLE_RUN.speedKn <= NO_WAKE.mph5Kn && TOUR.speedKn <= NO_WAKE.mph5Kn);
  const routes = [['glass', routeLoop(TOUR_ROUTE)]];
  for (const t of TRAFFIC) for (const [k, r] of Object.entries(t.kind === 'paddle' ? paddleLaps(t) : { main: null })) routes.push([`${t.id}:${k}`, r ? routeLoop(r) : loopOfRow(t)]);
  let n = 0;
  for (const [id, loop] of routes) for (const g of loop.seg) {
    if (!g.fast) continue;
    const w = TRAFFIC.find((t) => id.startsWith(`${t.id}:`))?.weave?.[0] ?? 0;
    for (let d = 0; d <= g.L; d += 20) {
      const x = g.a[0] + (g.b[0] - g.a[0]) * d / g.L, z = g.a[1] + (g.b[1] - g.a[1]) * d / g.L; n++;
      assert.ok(C.shoreAt(x, z) - w >= NO_WAKE.shoreM, `${id}: a fast leg ${C.shoreAt(x, z).toFixed(0)} m off the shore at (${x.toFixed(0)}, ${z.toFixed(0)})`);
      assert.ok(!inBay(x, z), `${id}: a fast leg in Emerald Bay at (${x.toFixed(0)}, ${z.toFixed(0)})`);
    }
  }
  assert.ok(n > 1000, `${n} samples`);
});

test('the paddle-wheeler\'s laps: each leg in 4 m of water and 80 m off the shore (the bay\'s channel: on its 4 m floor; alongside her own pier head), 60 m off every start; her pier stop first', () => {
  const C = chart(), starts = birthplaceRows(W);
  for (const t of TRAFFIC.filter((r) => r.kind === 'paddle')) for (const [k, lap] of Object.entries(paddleLaps(t))) {
    assert.equal(lap[0].stop, 'pier', `${t.id}:${k} starts at her pier`);
    for (let i = 0; i < lap.length; i++) {
      const a = lap[i].at, b = lap[(i + 1) % lap.length].at, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d <= L; d += 20) {
        const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L;
        const alongside = Math.hypot(x - lap[0].at[0], z - lap[0].at[1]) < 60;   // alongside her own pier head (the pier is about 100 m long)
        assert.ok(C.depthAt(x, z) >= 4 && (alongside || C.shoreAt(x, z) >= 80), `${t.id}:${k} leg ${i}: (${x.toFixed(0)}, ${z.toFixed(0)}) ${C.depthAt(x, z).toFixed(1)} m, ${C.shoreAt(x, z).toFixed(0)} m off`);
        for (const s of starts) assert.ok(Math.hypot(x - s.x, z - s.z) >= 60, `${t.id}:${k} leg ${i} by the ${s.id} start`);
      }
    }
  }
});

test('the night berths: at 23:00 the paddle-wheeler lies alongside her pier and Velia Travel at her Keys berth, no running lights, her lights off, her kayaks tied (none cast off); she leaves at her first departure', () => {
  const out = new Float32Array(256);
  for (const id of ['paddle-zephyr']) {
    const t = row(id), S = createPaddleWheeler({ route: paddleRoute(t), laps: paddleLaps(t), life: life(id), hour: 23, seed: 2, K: paddleRunFor(t), depthAt: () => 20 });
    assert.ok(S.boat.home && S.boat.mode === 'stop', `${id}: at home`);
    assert.ok(Math.hypot(S.boat.x - t.route[0].at[0], S.boat.z - t.route[0].at[1]) < 1, `${id}: at her pier`);
    assert.equal(S.lights(out, 0, { sunElevDeg: -25 }), 0, `${id}: no running lights`);
    for (let i = 0; i < 600; i++) S.post(0.5, null, { hour: 23 + i / 7200 });
    assert.ok(S.boat.home && S.boat.v === 0, `${id}: still there`);
  }
  const G = life('glass'), T = createTourBoat({ depthAt: () => 20, hour: 23, seed: 2, life: G });
  assert.ok(T.boat.home && Math.hypot(T.boat.x - TOUR_HOME.at[0], T.boat.z - TOUR_HOME.at[1]) < 1, 'Velia Travel at her berth');
  for (let i = 0; i < 1200; i++) T.post(null, 0.5, i * 0.5, () => 240, { hour: 23 + i / 7200 });
  assert.ok(T.boat.home && T.kayaks.every((k) => !k.free), 'her kayaks stay tied at her berth');
  assert.equal(T.lights(out, 0, { sunElevDeg: -25 }), 0, 'no lights at her berth');
  // morning: she casts off at her first departure and is under way on her tour
  const M = createTourBoat({ depthAt: () => 20, hour: 8.9, seed: 2, life: G });
  assert.ok(M.boat.home);
  for (let i = 0; i < 4000; i++) M.post(null, 0.25, i * 0.25, () => 240, { hour: 8.9 + i * 0.25 / 3600 + (i > 100 ? 0.2 : 0) });
  assert.ok(!M.boat.home && M.boat.mode === 'run' && M.boat.v > 1, 'away on her tour');
});

test('home from a run: a paddle-wheeler that comes alongside her pier waits there for her next departure (her lap for it), then runs it', () => {
  const t = row('paddle-zephyr'), L = life('paddle-zephyr');
  // the main lap's last minutes (out 11:00): she arrives, lies there; 17:50 takes her out on the dinner lap
  const S = createPaddleWheeler({ route: paddleRoute(t), laps: paddleLaps(t), life: L, hour: 11 + (L.runs[0].end - 11) - 0.05, seed: 1, K: paddleRunFor(t), depthAt: () => 20 });
  assert.equal(S.lap, 'main');
  let h = L.runs[0].end - 0.05;
  for (let i = 0; i < 6000 && !S.boat.home; i++) { h += 0.5 / 3600; S.post(0.5, null, { hour: h }); }
  assert.ok(S.boat.home, 'home'); assert.ok(Math.abs(S.boat.due - 14.5) < 1e-9, 'till 14:30');
  for (let i = 0; i < 20; i++) S.post(0.5, null, { hour: 17.8 });   // the clock past 14:30 (time-lapse): she leaves on the 14:30's lap
  assert.ok(!S.boat.home);
  const D = createPaddleWheeler({ route: paddleRoute(t), laps: paddleLaps(t), life: L, hour: 17.6, seed: 1, K: paddleRunFor(t), depthAt: () => 20 });
  assert.equal(D.lap, 'dinner', 'boarding for the dinner run: her next lap is the dinner lap');
  for (let i = 0; i < 400; i++) D.post(0.5, null, { hour: 17.85 + i / 7200 });
  assert.equal(D.lap, 'dinner'); assert.equal(D.boat.mode, 'run');
});

test('a busy dusk at the default start (18:45): the big boats are out, and at 19:00 each start\'s power craft are as many as at noon', () => {
  for (const id of ['paddle-zephyr', 'glass']) assert.equal(lifeAt(life(id), 18.75).state, 'run', `${id} out at 18:45`);
  for (const region of ['south-lake', 'zephyr-cove', 'tahoe-city']) {
    const rows = TRAFFIC.filter((t) => t.region === region && t.kind !== 'paddle');
    const count = (h) => { const T = createPowerTraffic({ rows, cast: CAST, hour: h, depthAt: () => 20 }); return T.live.length; };
    assert.ok(count(19) >= count(12), `${region}: ${count(19)} at 19:00, ${count(12)} at noon`);
    assert.ok(count(18.75) >= 2, `${region}: ${count(18.75)} out at 18:45`);
    assert.equal(count(23), 0, `${region}: none out at night`);
  }
});

test('the power craft leave for home and come out only out of the player\'s sight (700 m), on their hours', () => {
  const rows = TRAFFIC.filter((t) => t.region === 'south-lake' && t.kind !== 'paddle');
  const T = createPowerTraffic({ rows, cast: CAST, hour: 14.4, depthAt: () => 20 });
  const a = T.boats.find((b) => b.id === 'runabout-a');
  assert.ok(a.live, 'out at 14:24');
  T.post({ x: a.x + 50, z: a.z, heading: 0 }, 0.05, 0, { hour: 14.6 });   // 14:36: her hours are over, but the player is beside her
  assert.ok(a.live, 'she does not vanish in front of him');
  T.post({ x: a.x + 2000, z: a.z, heading: 0 }, 0.05, 0.05, { hour: 14.6 });
  assert.ok(!a.live, 'gone home once he is far');
});

test('the first birth moves her only within the run she is on: Velia Travel on her sunset run at 18:45 is seen from the bay; boarding at the Keys she stays there', () => {
  const G = life('glass'), los = () => true, fan = birthplaceRows(W).find((b) => b.id === 'fannette');
  const d = tourDay(G, 18.75); assert.ok(d.lap, 'on her sunset run');
  const tau = birthPhase(fan, { seed: 1, los, ...d.lap });
  assert.ok(tau >= d.lap.from && tau < d.lap.to, 'inside the lap');
  const T = createTourBoat({ depthAt: () => 20, tauS: tau, life: G, hour: 18.75 });
  assert.ok(Math.hypot(T.boat.x - fan.x, T.boat.z - fan.z) <= 1500, 'near the start');
  assert.equal(tourDay(G, 18.6).lap, null, 'boarding: no shift');
});

test('the big boats keep apart in Emerald Bay\'s channel: on their timetables Velia Travel and the Zephyr Cove paddle-wheeler are never within 10 minutes of each other in it', () => {
  const zt = row('paddle-zephyr'), K = paddleRunFor(zt), Z = life('paddle-zephyr'), G = life('glass');
  const loops = Object.fromEntries(Object.entries(paddleLaps(zt)).map(([k, r]) => [k, routeLoop(r)])), gloop = routeLoop();
  const where = (L, h, loopOf, KK) => { const st = lifeAt(L, h); if (st.state !== 'run') return null; const loop = loopOf(st.lap), tt = tourTimetable(loop, KK); return placeAt(tourPhase(0, 1, loop, KK, tt.rows[0].stopS + st.tIn), loop); };
  const inCh = (p) => p && channelAt(p.x, p.z).d < 80;
  const zIn = [], gIn = [];
  for (let h = 6; h < 23; h += 30 / 3600) { if (inCh(where(Z, h, (k) => loops[k], K))) zIn.push(h); if (inCh(where(G, h, () => gloop, TOUR))) gIn.push(h); }
  assert.ok(zIn.length > 0 && gIn.length > 0, 'both use the channel');
  let gap = Infinity; for (const a of zIn) for (const b of gIn) gap = Math.min(gap, Math.abs(a - b) * 60);
  assert.ok(gap >= 10, `${gap.toFixed(1)} min apart at the closest`);
});

test('cost ~0 where nobody is: a craft at home is not stepped; the far starts make no paddle-wheeler and no glass boat (their plug-ins\' rows)', async () => {
  const { LAKE_PLUGINS } = await import('../living/lakePlugins.js');
  const pad = LAKE_PLUGINS.find((p) => p.id === 'paddle'), tour = LAKE_PLUGINS.find((p) => p.id === 'tour');
  const ctx = (levelKey) => ({ boatOn: true, levelKey, flags: {}, feature: () => ({ tier: 'full' }) });
  for (const k of ['tahoe-city', 'sand-harbor', 'incline-village']) { assert.equal(pad.on(ctx(k)), false, `${k}: no paddle-wheeler`); assert.equal(tour.on(ctx(k)), false, `${k}: no glass boat`); }
  for (const k of ['bay', 'south-lake']) assert.equal(tour.on(ctx(k)), true, `${k}: the glass boat`);
  for (const k of ['bay', 'south-lake', 'zephyr-cove']) assert.equal(pad.on(ctx(k)), true, `${k}: a paddle-wheeler`);
  // the power craft at home: not live, not stepped (their tick stays near nothing)
  const rows = TRAFFIC.filter((t) => t.region === 'south-lake' && t.kind !== 'paddle'), T = createPowerTraffic({ rows, cast: CAST, hour: 23, depthAt: () => 20 });
  const before = T.boats.map((b) => [b.x, b.z]);
  for (let i = 0; i < 100; i++) T.post(null, 0.05, i * 0.05, { hour: 23 });
  assert.deepEqual(T.boats.map((b) => [b.x, b.z]), before);
});

test('every run is home by the end of the day; the hours the cast keeps are the one day\'s', () => {
  for (const c of CAST) { const L = lifeOf(c, { lapS: lapSOf(c) }); for (const r of L.runs) assert.ok(r.end <= LIFE.dayEndH, `${c.id} ${r.dep}`); }
});
