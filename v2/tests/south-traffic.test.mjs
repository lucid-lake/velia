// South Lake's traffic (phase C; v2/sim/paddleWheeler.js routed, v2/living/powerTraffic.js, v2/living/powerBoats.js,
// v2/render/smallCraft*.js, src/core/features.js paddleWheeler + powerBoats, v2/sim/tessieHits.js kinds): the paddle-wheeler met within
// 2 minutes of the Ski Run start and moving as a real boat; no contact with the player or a pier over a long run; deep water only; the
// region's loading (nothing new for a bay start but her); determinism by ?hour and ?seed; the Tessie kinds. Behaviour only.
// (The routes' 4 m / 80 m rule: v2/tests/busy-lake.test.mjs, 'every traffic route on the chart'.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createPaddleWheeler, paddleRoute, paddleLaps, paddleLapS, paddleRunFor, paddleBirthTau, pierDistance, PADDLE, PADDLE_RUN } from '../sim/paddleWheeler.js';
import { lifeOf, lifeAt } from '../sim/lakeLife.js';
import { routeLoop, pointAt } from '../sim/tourBoat.js';
import { createPowerTraffic, POWER, loopOfRow, roosterTail } from '../living/powerTraffic.js';
import { nearestVoice, powerGain } from '../living/powerBoats-sound.js';
import { buildCraft, buildCraftMeshes, SLOT, VF, lodFor, DRAW_M, JET } from '../render/smallCraftMesh.js';
import { createTessieHits, hitRule, HIT_RULE } from '../sim/tessieHits.js';
import { trafficOf, birthplaceRows, castOf } from '../sim/regions.js';
import { birthPose } from '../sim/birthplace.js';
import { dayWind } from '../../src/sim/wind.js';
import { decodePlanGrid, planChart } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';
import { createFeatures, POLICIES } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';
import { LAKE_PLUGINS } from '../living/lakePlugins.js';
import { budget } from '../../tests/helpers/budget.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WATERS = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const PIERS = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')).piers;
let chartC = null;
const chart = () => (chartC ??= planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/ui/planChart.bin'))))), chartInputs(JSON.parse(readFileSync(resolve(ROOT, 'v2/cruise/chartWorld.json'), 'utf8')))));
const depthAt = (x, z) => chart().depthAt(x, z);
// the lake's paddle-wheeler (Zephyr Cove's): her run to Emerald Bay passes Off Ski Run on the way out and back
const PADDLE_ROW = trafficOf(WATERS, 'paddle')[0], ROUTE = paddleRoute(PADDLE_ROW), LAPS = paddleLaps(PADDLE_ROW), PK = paddleRunFor(PADDLE_ROW);
const LIFE = lifeOf(castOf(WATERS).find((c) => c.id === PADDLE_ROW.id), { lapS: paddleLapS(PADDLE_ROW) });
const HOME = ROUTE[0].at;
const paddle = (o) => createPaddleWheeler({ route: ROUTE, laps: LAPS, life: LIFE, K: PK, depthAt, ...o });
const SKI = birthplaceRows(WATERS).find((b) => b.id === 'ski-run');
const KN = 0.514444, DEG = Math.PI / 180;
const poseAt = (hour, seed) => birthPose(SKI, { windDeg: dayWind(hour, { seed }).dirDeg, depthAt });
const still = (x, z, heading = 0) => ({ x, z, heading, u: 0, v: 0, yawRate: 0 });
// the distance between two hulls as oriented boxes (her L × B, the player's 8.5 × 3), sampled on the player's outline
const hullGap = (a, aL, aB, b, bL = 8.5, bB = 3) => {
  const fa = [Math.sin(a.heading), -Math.cos(a.heading)], fb = [Math.sin(b.heading), -Math.cos(b.heading)];
  let d = Infinity;
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) {
    const px = b.x + fb[0] * (i / 4) * bL / 2 + -fb[1] * s * bB / 2, pz = b.z + fb[1] * (i / 4) * bL / 2 + fb[0] * s * bB / 2;
    const dx = px - a.x, dz = pz - a.z, al = Math.abs(dx * fa[0] + dz * fa[1]) - aL / 2, ac = Math.abs(-dx * fa[1] + dz * fa[0]) - aB / 2;
    d = Math.min(d, Math.hypot(Math.max(0, al), Math.max(0, ac)) + Math.min(0, Math.max(al, ac)));
  }
  return d;
};

// ---- the paddle-wheeler ----
test('her run: one paddle-wheeler on the south of the lake (Zephyr Cove\'s); her run to Emerald Bay passes about 1 km off Ski Run out and back, twice a day (4 passes); 10 kn in open water (her row\'s fastKn), 4 kn on the slow legs; unnamed', () => {
  assert.deepEqual(trafficOf(WATERS, 'paddle').map((r) => r.region).filter((r) => r === 'south-lake' || r === 'zephyr-cove'), ['zephyr-cove'], 'Ski Run\'s own paddle-wheeler is retired: one on the south of the lake');
  assert.equal(PADDLE_ROW.region, 'zephyr-cove');
  const loop = routeLoop(ROUTE), marina = [12140, 215];   // Ski Run Marina's pier
  assert.ok(loop.length > 32000 && loop.length < 42000, `${loop.length.toFixed(0)} m`);
  // the passes: her line within 2 km of Ski Run Marina's pier (out 1.3 km, back 1.7 km), at least once out and once back, on each Emerald Bay run of her day
  const passes = [];
  for (let s = 0, near = false; s < loop.length; s += 25) { const p = pointAt(loop, s), d = Math.hypot(p.x - marina[0], p.z - marina[1]); if (d < 2000 && !near) passes.push(s); near = d < 2000; }
  assert.equal(passes.length, 2, `${passes.length} passes a run`);
  const runs = LIFE.runs.filter((r) => r.lap === 'main');
  assert.equal(runs.length * passes.length, 4, 'four passes a day');
  assert.equal(PADDLE_RUN.fastKn, 8); assert.equal(PADDLE_RUN.speedKn, 4); assert.equal(paddleRunFor(PADDLE_ROW).fastKn, 10, 'Zephyr Cove\'s: 10 kn, so her main lap (167.9 minutes) is home for the 14:30\'s boarding');
  assert.ok(!JSON.stringify(PADDLE_ROW).match(/Queen|Dixie|Rose/), 'no real vessel\'s name');
});

test('a hero passes within the first minute: a first birth at Off Ski Run while her Emerald Bay run is out places her within that run so she starts 300 m off or more and comes within 400 m of the player\'s reach (every speed he may make) inside 60 s', () => {
  const t0 = performance.now();
  for (const hour of [11.2, 13.3, 15, 16.5]) for (const seed of [1, 7, 42]) {
    assert.equal(lifeAt(LIFE, hour).state, 'run', `${hour} h: out on her run`);
    const pose = poseAt(hour, seed), birth = { x: pose.x, z: pose.z, headingDeg: pose.headingDeg, look: SKI.look };
    for (const u of [2, 3.25, 4.5]) {
      const S = paddle({ hour, seed, birth });
      const h = pose.headingDeg * DEG, d0 = Math.hypot(S.boat.x - pose.x, S.boat.z - pose.z);
      assert.ok(d0 >= 300, `${hour} h seed ${seed}: she starts ${d0.toFixed(0)} m off`);
      let dmin = Infinity;
      for (let i = 1; i <= 60 * 10; i++) { S.post(0.1, null, { hour }); const t = i * 0.1; dmin = Math.min(dmin, Math.hypot(S.boat.x - pose.x - Math.sin(h) * u * t, S.boat.z - pose.z + Math.cos(h) * u * t)); }
      assert.ok(dmin <= 400, `${hour} h seed ${seed} at ${u} m/s: nearest ${dmin.toFixed(0)} m in the first minute`);
    }
  }
  // not out on a run that passes here: no shift (at her pier she stays there; the 18:45 dinner stop is inside the rule's reach: v2/tests/dinner-route.test.mjs)
  for (const hour of [10.5]) {
    const pose = poseAt(hour, 1), b = { x: pose.x, z: pose.z, headingDeg: pose.headingDeg, look: SKI.look };
    const A = paddle({ hour, seed: 1, birth: b }), B = paddle({ hour, seed: 1 });
    assert.deepEqual([A.boat.x, A.boat.z], [B.boat.x, B.boat.z], `${hour} h: her timetable's place`);
  }
  budget(performance.now() - t0, 4000, 'twelve births, 36 one-minute runs');
});

test('the cheat is on when, not on motion: without the birth shift she is not met within a minute; with it she runs at her 10 kn or less, turns at 2.6°/s or less and eases her speed (no jumps)', () => {
  const pose = poseAt(16.5, 1), birth = { x: pose.x, z: pose.z, headingDeg: pose.headingDeg, look: SKI.look };
  const meet = (b) => { const S = paddle({ hour: 16.5, seed: 1, birth: b }); let d = Infinity; for (let i = 0; i < 600; i++) { S.post(0.1, null, { hour: 16.5 }); d = Math.min(d, Math.hypot(S.boat.x - pose.x, S.boat.z - pose.z)); } return d; };
  assert.ok(meet(null) > 400, `no shift: nearest ${meet(null).toFixed(0)} m (her timetable alone puts her elsewhere)`);
  const S = paddle({ hour: 16.5, seed: 1, birth });
  let last = { h: S.boat.heading, v: S.boat.v }, vmax = 0, rmax = 0, amax = 0;
  for (let i = 0; i < 20 * 60 * 10; i++) {
    S.post(0.1, null, { hour: 16.5 });
    vmax = Math.max(vmax, S.boat.v);
    rmax = Math.max(rmax, Math.abs(Math.atan2(Math.sin(S.boat.heading - last.h), Math.cos(S.boat.heading - last.h))) / 0.1);
    amax = Math.max(amax, Math.abs(S.boat.v - last.v) / 0.1);
    last = { h: S.boat.heading, v: S.boat.v };
  }
  assert.ok(vmax <= paddleRunFor(PADDLE_ROW).fastKn * KN + 1e-6, `top speed ${(vmax / KN).toFixed(2)} kn`);
  assert.ok(rmax <= PADDLE_RUN.yawRate * DEG + 1e-6, `turn ${(rmax / DEG).toFixed(2)}°/s`);
  assert.ok(amax <= PADDLE_RUN.decel * PADDLE_RUN.hardDecel + 1e-6, `speed change ${amax.toFixed(3)} m/s²`);
});

test('a whole round (about 170 minutes): deep water under her and her look ahead, never within 25 m of a pier but her own, alongside her pier head and away again', () => {
  const S = createPaddleWheeler({ route: ROUTE, hour: 12, seed: 3, depthAt, piers: PIERS, K: PK });
  const T = S.timetable().period;
  let dmin = Infinity, pmin = Infinity, stops = 0, wasStop = S.boat.mode === 'stop';
  for (let t = 0; t < T + 60; t += 0.25) {
    S.post(0.25);
    const fx = Math.sin(S.boat.heading), fz = -Math.cos(S.boat.heading);
    for (const f of [-20, 0, 20]) dmin = Math.min(dmin, depthAt(S.boat.x + fx * f, S.boat.z + fz * f));
    if (Math.hypot(S.boat.x - HOME[0], S.boat.z - HOME[1]) > 120) pmin = Math.min(pmin, pierDistance(PIERS, S.boat.x, S.boat.z, 300) - PADDLE.beam / 2);   // her own landing: alongside
    if (S.boat.mode === 'stop' && !wasStop) stops++;
    wasStop = S.boat.mode === 'stop';
  }
  assert.ok(dmin >= 4, `the shallowest under her ${dmin.toFixed(1)} m`);
  assert.ok(pmin >= 25, `the nearest pier ${pmin.toFixed(0)} m off her side`);
  assert.ok(stops >= 1, 'she stopped at the pier and left again');
});

test('the player is kept clear of: parked on her course or crossing her bow, she slows, backs her wheel and bends away; her hull never touches his', () => {
  const loop = routeLoop(ROUTE);
  // parked on her line at six places round the route (open water, off Ski Run, in the bay, near her pier)
  for (const sAt of [1500, 6000, 9000, 17000, 26000, loop.length - 600]) {
    const S = createPaddleWheeler({ route: ROUTE, hour: 12, seed: 1, depthAt, piers: PIERS });
    // lay her 600 m before the place on her own route, under way
    const s = (sAt - 600 + loop.length) % loop.length;
    const p0 = loop.seg.find((g) => s >= g.s0 && s <= g.s0 + g.L) ?? loop.seg[0], f0 = (s - p0.s0) / p0.L;
    Object.assign(S.boat, { x: p0.a[0] + (p0.b[0] - p0.a[0]) * f0, z: p0.a[1] + (p0.b[1] - p0.a[1]) * f0, heading: Math.atan2(p0.b[0] - p0.a[0], -(p0.b[1] - p0.a[1])), v: 8 * KN, s, mode: 'run' });
    const sg = loop.seg.find((g) => sAt >= g.s0 && sAt <= g.s0 + g.L) ?? loop.seg[0], fg = (sAt - sg.s0) / sg.L;
    const P = still(sg.a[0] + (sg.b[0] - sg.a[0]) * fg, sg.a[1] + (sg.b[1] - sg.a[1]) * fg, 1.0);
    let gap = Infinity;
    for (let i = 0; i < 4 * 60 * 10; i++) { S.post(0.1, P); P.u = 0; P.v = 0; gap = Math.min(gap, hullGap(S.boat, PADDLE.length - 4, PADDLE.beam, P)); }
    assert.ok(gap > 3, `parked at s ${sAt}: her hull came within ${gap.toFixed(1)} m`);
    assert.ok(S.stats.yields >= 1, `parked at s ${sAt}: she yielded`);
  }
  // crossing her bow at 3 m/s, 150 m ahead
  const S = createPaddleWheeler({ route: ROUTE, hour: 12, seed: 1, depthAt });
  Object.assign(S.boat, { mode: 'run' });
  const h = S.boat.heading, fx = Math.sin(h), fz = -Math.cos(h);
  const P = { x: S.boat.x + fx * 150 - fz * 60, z: S.boat.z + fz * 150 + fx * 60, heading: h - Math.PI / 2, u: 3, v: 0, yawRate: 0 };
  let gap = Infinity;
  for (let i = 0; i < 600; i++) { S.post(0.1, P); P.x += Math.sin(P.heading) * 3 * 0.1; P.z -= Math.cos(P.heading) * 3 * 0.1; gap = Math.min(gap, hullGap(S.boat, PADDLE.length - 4, PADDLE.beam, P)); }
  assert.ok(gap > 3, `crossing: ${gap.toFixed(1)} m`);
});

// her place on her route at s, under way at her leg's speed (open water or a slow leg)
const layAt = (S, loop, s) => {
  const p = pointAt(loop, s), g = loop.seg.find((q) => s >= q.s0 && s <= q.s0 + q.L);
  Object.assign(S.boat, { x: p.x, z: p.z, heading: Math.atan2(p.dx, -p.dz), v: (g.fast ? PK.fastKn : PK.speedKn) * KN, s, mode: 'run' });
  return S.boat.v;
};
test('power gives way to sail: the player crossing her bow off Ski Run (out and back) and in Emerald Bay; she acts early (300 m off, '
  + 'or at once when he starts nearer), passes 60 m clear hull to hull, turns on an eased helm and bends on an eased drift (no snap), '
  + 'and rejoins her route', () => {
  const loop = routeLoop(ROUTE), dt = 0.1;
  for (const sAt of [6000, 30500, 17500, 20500]) for (const u of [2, 5]) for (const ang of [-90, 90, -60]) {
    const S = paddle({ hour: 12, seed: 1 }), v0 = layAt(S, loop, sAt);
    // he sails straight for the point she would reach in 100 s, crossing her line there
    const pm = pointAt(loop, sAt + v0 * 100), ph = Math.atan2(pm.dx, -pm.dz) + ang * DEG;
    const P = { x: pm.x - Math.sin(ph) * u * 100, z: pm.z + Math.cos(ph) * u * 100, heading: ph, u, v: 0, sog: u, cog: ph, yawRate: 0 };
    const d0 = Math.hypot(S.boat.x - P.x, S.boat.z - P.z);
    let gap = Infinity, firstM = null, rate = 0, rateMax = 0, yawAcc = 0, h0 = S.boat.heading, latV = 0, latAcc = 0;
    for (let t = 0; t < 400; t += dt) {
      S.post(dt, P);
      latAcc = Math.max(latAcc, Math.abs(S.boat.latV - latV) / dt); latV = S.boat.latV;
      P.x += Math.sin(ph) * u * dt; P.z -= Math.cos(ph) * u * dt;
      gap = Math.min(gap, hullGap(S.boat, PADDLE.length - 4, PADDLE.beam, P));
      if (S.boat.yielding && firstM == null) firstM = Math.hypot(S.boat.x - P.x, S.boat.z - P.z);
      const r = Math.atan2(Math.sin(S.boat.heading - h0), Math.cos(S.boat.heading - h0)) / dt; h0 = S.boat.heading;
      if (t > dt) yawAcc = Math.max(yawAcc, Math.abs(r - rate) / dt);
      rate = r; rateMax = Math.max(rateMax, Math.abs(r));
    }
    const at = `s ${sAt}, ${u} m/s at ${ang}°`;
    assert.ok(S.stats.giveWays >= 1 && firstM >= Math.min(300, d0 - 10), `${at}: she gave way from ${firstM?.toFixed(0)} m (he started ${d0.toFixed(0)} m off)`);
    assert.ok(gap >= 60, `${at}: her hull came within ${gap.toFixed(1)} m of his`);
    assert.ok(rateMax <= PK.yawRate * DEG + 1e-6, `${at}: turn ${(rateMax / DEG).toFixed(2)}°/s`);
    assert.ok(yawAcc <= PK.yawRate * DEG / PK.helm.helmS * 2 + 1e-6, `${at}: her turn rate eased (${(yawAcc / DEG).toFixed(2)}°/s²)`);
    assert.ok(latAcc <= PK.giveWay.latAcc + 1e-9, `${at}: her bend's drift eased (${latAcc.toFixed(3)} m/s²)`);
    assert.ok(Math.abs(S.boat.lat) < 0.5 && !S.boat.yielding, `${at}: back on her route (bend ${S.boat.lat.toFixed(1)} m)`);
  }
});

test('in narrow water (the bay\'s mouth both ways, its west-end turn) no plan may pass 115 m clear, yet she never touches him; '
  + 'and when he turns into her during a give-way she still slows for him (stopped by the time he is closest, unless he never comes within 100 m)', () => {
  const loop = routeLoop(ROUTE), dt = 0.1;
  const run = (sAt, u, ang, chase = null) => {
    const S = paddle({ hour: 12, seed: 1 }), v0 = layAt(S, loop, sAt);
    const pm = pointAt(loop, sAt + v0 * 100);
    let ph = Math.atan2(pm.dx, -pm.dz) + ang * DEG;
    const P = { x: pm.x - Math.sin(ph) * u * 100, z: pm.z + Math.cos(ph) * u * 100, heading: ph, u, v: 0, sog: u, cog: ph, yawRate: 0 };
    let gap = Infinity, dmin = Infinity, vAt = null;
    for (let t = 0; t < 300; t += dt) {
      // chase: from this second on he steers straight at her bow
      if (chase != null && t >= chase) ph = Math.atan2(S.boat.x + Math.sin(S.boat.heading) * 25 - P.x, -(S.boat.z - Math.cos(S.boat.heading) * 25 - P.z));
      Object.assign(P, { heading: ph, cog: ph });
      S.post(dt, P);
      P.x += Math.sin(ph) * u * dt; P.z -= Math.cos(ph) * u * dt;
      gap = Math.min(gap, hullGap(S.boat, PADDLE.length - 4, PADDLE.beam, P));
      const d = Math.hypot(S.boat.x - P.x, S.boat.z - P.z);
      if (d < dmin) { dmin = d; vAt = S.boat.v; }
    }
    return { gap, dmin, vAt };
  };
  for (const sAt of [16600, 18950, 21650]) for (const u of [1, 2, 4]) for (const ang of [-90, 60, 180]) {
    const { gap } = run(sAt, u, ang);
    assert.ok(gap > 3, `s ${sAt}, ${u} m/s at ${ang}°: her hull came within ${gap.toFixed(1)} m of his`);
  }
  // a slow player head-on in the bay (1 m/s: a kayak, a sailboat in light air) reaches her only after her 3-minute look ahead: a stop
  // that looks clear inside it must not pass, so she bends past him under way instead of stopping in his path
  for (const sAt of [18600, 20200]) {
    const { gap } = run(sAt, 1, 180);
    assert.ok(gap > 30, `s ${sAt}, 1 m/s head-on: her hull came within ${gap.toFixed(1)} m of his`);
  }
  for (const sAt of [6000, 17500, 20500, 30500]) {
    const { dmin, vAt } = run(sAt, 4, 90, 40);
    assert.ok(dmin >= 100 || vAt < 0.2, `s ${sAt}: he turned into her 40 s into her give-way; ${dmin.toFixed(1)} m centre to centre at ${vAt.toFixed(2)} m/s`);
  }
});

test('her clear water is read for the lap she is on: a flee on the dinner lap after one on the main lap bends only as far as the '
  + 'dinner lap\'s water allows, on an eased drift', () => {
  // a home pier at the origin; the main lap runs north, the dinner lap south, each back on its east side; shoal water 15 m west of the
  // dinner lap's southbound leg (her starboard there), deep water everywhere else; she flees to starboard at s 1000 on each lap
  const row = { route: [{ at: [0, 0], stop: 'pier' }, [0, -3000], [400, -3000], [400, -200]],
    laps: { dinner: [{ at: [0, 0], stop: 'pier' }, [0, 3000], [400, 3000], [400, 200]] } };
  const life = lifeOf({ id: 'p', runs: [{ dep: '10:00' }, { dep: '11:00', lap: 'dinner' }] }, { lapS: paddleLapS(row) });
  const S = createPaddleWheeler({ route: paddleRoute(row), laps: paddleLaps(row), life, hour: 9.9, seed: 1, depthAt: (x, z) => (z > 300 && x < -15 ? 1 : 30) });
  const hit = {}, dt = 0.1;
  let latV = 0, latAcc = 0, latMax = 0;
  for (let t = 0; t < 3 * 3600 && !(hit.dinner && !S.boat.react); t += dt) {
    if (S.boat.mode === 'run' && !S.boat.home && S.boat.s > 1000 && S.boat.s < 1100 && !hit[S.lap]) { hit[S.lap] = true; S.hit('paddle', 'splash', -1, { flee: 1 }); }
    S.post(dt, null, { hour: 9.9 + t / 3600 });
    if (hit.dinner && S.boat.react) { latAcc = Math.max(latAcc, Math.abs(S.boat.latV - latV) / dt); latMax = Math.max(latMax, S.boat.lat); }
    latV = S.boat.latV;
  }
  assert.ok(hit.main && hit.dinner, 'a flee on each lap');
  assert.ok(latMax <= 10.1, `the dinner lap's flee bent ${latMax.toFixed(1)} m (10 m of clear water)`);
  assert.ok(latAcc <= PADDLE_RUN.giveWay.latAcc + 1e-9, `the bend's drift eased (${latAcc.toFixed(3)} m/s²)`);
});

// one lap from her departure; he crosses her bow 100 s ahead of her at 3 m/s once she reaches s on her lap (none: undisturbed)
const lapRun = (run, sAt = null, ang = 90) => {
  const S = paddle({ hour: run.dep - 0.01, seed: 1 }), dt = 0.25;
  let P = null, tP = 0, left = false, lagMax = 0;
  for (let t = 0; t < 4 * 3600; t += dt) {
    const hour = run.dep - 0.01 + t / 3600;
    if (sAt != null && !P && !tP && left && S.boat.mode === 'run' && S.boat.s >= sAt && S.boat.s < sAt + 50) {
      const h = S.boat.heading, mx = S.boat.x + Math.sin(h) * S.boat.v * 100, mz = S.boat.z - Math.cos(h) * S.boat.v * 100, ph = h + ang * DEG;
      P = { x: mx - Math.sin(ph) * 300, z: mz + Math.cos(ph) * 300, heading: ph, u: 3, v: 0, sog: 3, cog: ph, yawRate: 0 }; tP = t;
    }
    if (P) { P.x += Math.sin(P.heading) * 3 * dt; P.z -= Math.cos(P.heading) * 3 * dt; if (t > tP + 600) P = null; }
    S.post(dt, P, { hour });
    lagMax = Math.max(lagMax, S.boat.lagS);
    if (!S.boat.home) left = true;
    if (left && S.boat.home) return { home: hour, lagMax, giveWays: S.stats.giveWays };
  }
  return null;
};
test('her timetable holds through a give-way: time lost on the open lake or in Emerald Bay is made up on the open lake (home within '
  + '30 s of an undisturbed run); after her last open leg (no-wake water) it stays lost, home within 2 minutes of it and boarding '
  + 'on time for her next run; the main lap and the dinner lap', () => {
  const runs = LIFE.runs, main = runs.find((r) => r.lap === 'main'), next = runs[runs.indexOf(main) + 1], dinner = runs.find((r) => r.lap === 'dinner');
  // s on each lap: the open lake out, Emerald Bay, the last slow leg into her pier (main); the open lake, the last slow leg (dinner)
  const cases = [[main, 4000, -90, 30], [main, 16300, 90, 30], [main, 36950, -90, 120], [dinner, 9500, 90, 30], [dinner, 11950, -90, 120]];
  const plain = new Map([main, dinner].map((r) => [r, lapRun(r)]));
  for (const [r, p] of plain) assert.ok(p && p.giveWays === 0, `${r.lap}: undisturbed, no give-way`);
  for (const [r, sAt, ang, within] of cases) {
    const x = lapRun(r, sAt, ang), at = `${r.lap} lap, crossed at s ${sAt}`;
    assert.ok(x && x.giveWays >= 1 && x.lagMax > 3, `${at}: she gave way and fell ${x?.lagMax.toFixed(0)} s behind`);
    const off = (x.home - plain.get(r).home) * 3600;
    assert.ok(Math.abs(off) <= within, `${at}: home ${off.toFixed(0)} s off the undisturbed run (${within} s allowed)`);
    if (r === main) assert.ok(x.home < next.dep - next.board, `${at}: home before her next run boards`);
  }
});

test('deterministic: the same ?hour and ?seed lay her and run her the same; another seed or hour lays her elsewhere', () => {
  const run = (hour, seed, birth = null) => { const S = createPaddleWheeler({ route: ROUTE, hour, seed, birth, depthAt }); for (let i = 0; i < 600; i++) S.post(0.1); return [S.boat.x, S.boat.z, S.boat.heading, S.boat.v].map((v) => +v.toFixed(6)); };
  assert.deepEqual(run(15, 1), run(15, 1));
  assert.notDeepEqual(run(15, 1), run(15, 2));
  assert.notDeepEqual(run(15, 1), run(11, 1));
  const b = { x: SKI.x, z: SKI.z, headingDeg: 95 };
  assert.deepEqual(run(15, 4, b), run(15, 4, b), 'a birth: the same shift');
  assert.equal(paddleBirthTau(b, { seed: 4, loop: routeLoop(ROUTE), K: PK }), paddleBirthTau(b, { seed: 4, loop: routeLoop(ROUTE), K: PK }));
});

test('Tessie: a paddle-wheeler target is splashed, never knocked down', () => {
  const S = createPaddleWheeler({ route: ROUTE, hour: 12, seed: 1, depthAt });
  const [e] = S.targets();
  assert.equal(e.kind, 'paddle'); assert.equal(hitRule('paddle'), 'soak');
  assert.equal(S.hit(e.id, 'knock'), false, 'no knockdown for a 46 m hull');
  assert.equal(S.hit(e.id, hitRule('paddle')), true); assert.equal(S.stats.splashes, 1);
});

// ---- the runabouts and the jet ski ----
// the Keys runabouts and Ski Run's jet ski (the page also makes the charter and the evening boats: lake-life.test.mjs)
const ROWS = trafficOf(WATERS).filter((r) => r.region === 'south-lake' && ['runabout-a', 'runabout-b', 'jetski'].includes(r.id));
// at 13:00 all three are out (their cast rows' hours: v2/sim/lakeLife.js)
const traffic = (o = {}) => createPowerTraffic({ rows: ROWS, seed: 1, hour: 13, depthAt, piers: PIERS, ...o });
// Sail the initial reach for 90 seconds. A helm input at first sight
// changes the player's track without moving a waypoint or a traffic boat.
function sailPast(id, seed, u, turn = 0, hour = 13) {
  const place = birthplaceRows(WATERS).find((b) => b.id === id);
  const rows = trafficOf(WATERS).filter((r) => r.region === place.region);
  const birth = birthPose(place, { windDeg: dayWind(hour, { seed }).dirDeg, depthAt });
  const T = traffic({ rows, seed, birth, hour });
  const rad = Math.PI / 180, P = { x: birth.x, z: birth.z, heading: birth.headingDeg * rad, u, v: 0, yawRate: 0 };
  const distance = (b) => Math.hypot(b.x - P.x, b.z - P.z);
  const fast = T.live.filter((b) => b.kind === 'jetski' || b.row.kn?.[0] > POWER.power.slowKn);
  const closest = { jetski: Infinity, power: Infinity };
  for (const b of fast) assert.ok(distance(b) >= 250, b.id + ' too close at launch');
  let helm = null;
  for (let i = 0; i < 900; i++) {
    if (helm === null && fast.some((b) => distance(b) < 145)) helm = i;
    P.yawRate = helm !== null && i - helm < 60 ? turn * 5 * rad : 0;
    P.heading += P.yawRate * 0.1;
    P.x += u * Math.sin(P.heading) * 0.1;
    P.z -= u * Math.cos(P.heading) * 0.1;
    T.post(P, 0.1, i * 0.1, { hour });
    for (const b of fast) closest[b.kind] = Math.min(closest[b.kind], distance(b));
  }
  return closest;
}

test('both kinds of fast traffic pass near the first reach without crowding launch', () => {
  for (const id of ['ski-run', 'zephyr-cove', 'tahoe-city']) {
    for (const u of [2, 3.25, 4.5]) {
      const pass = sailPast(id, 1, u);
      for (const d of Object.values(pass)) assert.ok(d > 45 && d < 200, id + ' ' + JSON.stringify(pass));
    }
  }
  assert.ok(sailPast('ski-run', 1, 3.25, 0, 18.75).jetski < 200);
});

test('a close crossing leaves room to steer away and a fast sloop can hold course without being blocked', () => {
  const held = sailPast('ski-run', 7, 3.25);
  assert.ok(held.jetski > 30 && held.jetski < 55);
  assert.ok(sailPast('ski-run', 7, 3.25, -1).jetski > held.jetski + 10);
  assert.ok(sailPast('ski-run', 9, 3.25).power < 55);
  for (const seed of [7, 9, 29]) for (const turn of [-1, 0, 1]) {
    const pass = sailPast('ski-run', seed, 4.5, turn);
    assert.ok(Math.min(pass.jetski, pass.power) > 25, JSON.stringify({ seed, turn, pass }));
  }
});

test('two runabouts out of the Keys and a jet ski: generic, by code; runabouts 15–23 kn, the jet ski cruising 12–18 kn with bursts to 25; the runabouts idle out of the no-wake water and plane up (bow up over the hump, then flatter); the jet ski weaves', () => {
  const T = traffic();
  assert.deepEqual(T.boats.map((b) => b.kind).sort(), ['jetski', 'power', 'power']);
  for (const b of T.boats.filter((o) => o.kind === 'power')) {
    const first = Array.isArray(b.row.route[0]) ? b.row.route[0] : b.row.route[0].at;
    assert.ok(Math.hypot(first[0] - 8100, first[1] - 1400) < 200, `${b.id}: her loop starts at the Keys' channel`);
    assert.ok(b.row.kn[0] >= 15 && b.row.kn[1] <= 25);
  }
  // a runabout from the channel mouth: 5 kn on the slow leg, then the throttle: the bow rises past 5° over the hump, settles under 3.5° planing
  const row = ROWS.find((r) => r.id === 'runabout-a'), T2 = createPowerTraffic({ rows: [row], seed: 1, hour: 13, depthAt });
  const b = T2.boats[0]; Object.assign(b, { s: 0, x: 8020, z: 1440, heading: Math.atan2(-170, 390), v: 5 * KN });
  let humpMax = 0, planeTrim = null, vmax = 0, slowSeen = false;
  for (let i = 0; i < 150 * 20; i++) {
    T2.post(null, 0.05, i * 0.05, { hour: 13 });
    const kn = b.v / KN; vmax = Math.max(vmax, kn);
    if (b.s < 300 && kn < 6) slowSeen = true;
    if (kn > 8 && kn < 14) humpMax = Math.max(humpMax, b.trim / DEG);
    if (kn > 15 && b.plane > 0.9) planeTrim = b.trim / DEG;
  }
  assert.ok(slowSeen, 'idling out of the channel');
  assert.ok(humpMax > 5, `over the hump the bow rises ${humpMax.toFixed(1)}°`);
  assert.ok(planeTrim != null && planeTrim < humpMax - 1.5, `planing she flattens to ${planeTrim?.toFixed(1)}° (the hump ${humpMax.toFixed(1)}°)`);
  assert.ok(vmax >= 15 && vmax <= 23.5, `top ${vmax.toFixed(1)} kn`);
  // the jet ski: a recreational pace (cruising 12–18 kn most of the time, bursts to 23–25 kn), gentle S-curves (her heading swings
  // either way at 3°/s or more, never past 16°/s), the speed eased (under 1 m/s² of change), bow up at speed, rolled into the curves
  // (15:15: on her loop, a quarter of an hour into her hour on the hire sheet)
  const J = createPowerTraffic({ rows: [ROWS.find((r) => r.kind === 'jetski')], seed: 1, hour: 15.25, depthAt }), j = J.boats[0];
  let left = 0, right = 0, jmax = 0, ymax = 0, amax = 0, cruise = 0, n = 0, last = j.v, trimAt = 0, heelMax = 0, leanMax = 0;
  for (let i = 0; i < 600 * 20; i++) {
    J.post(null, 0.05, i * 0.05, { hour: 15.25 });
    if (i < 200) { last = j.v; continue; }
    const kn = j.v / KN; n++; if (kn >= 11.5 && kn <= 18.5) cruise++;
    if (j.yawRate > 3 * DEG) right++; if (j.yawRate < -3 * DEG) left++;
    jmax = Math.max(jmax, kn); ymax = Math.max(ymax, Math.abs(j.yawRate)); amax = Math.max(amax, Math.abs(j.v - last) / 0.05); last = j.v;
    if (kn > 12) trimAt = Math.max(trimAt, j.trim / DEG); heelMax = Math.max(heelMax, Math.abs(j.heel)); leanMax = Math.max(leanMax, Math.abs(j.lean));
  }
  assert.ok(left > 300 && right > 300, `S-curves: ${left} ticks to port, ${right} to starboard`);
  assert.ok(cruise / n > 0.7, `cruising 12–18 kn ${(100 * cruise / n).toFixed(0)} % of the time`);
  assert.ok(jmax >= 22 && jmax <= 25.5, `bursts to ${jmax.toFixed(1)} kn`);
  assert.ok(ymax <= 16 * DEG, `yaw at most ${(ymax / DEG).toFixed(1)}°/s`);
  assert.ok(amax <= 1.0, `speed change at most ${amax.toFixed(2)} m/s²`);
  assert.ok(trimAt >= 3, `bow up ${trimAt.toFixed(1)}° at speed`);
  assert.ok(heelMax > 4 * DEG && heelMax <= 14 * DEG + 1e-9 && leanMax > heelMax * 0.5, `rolled ${(heelMax / DEG).toFixed(1)}° into the curves, the rider leaning ${(leanMax / DEG).toFixed(1)}° more`);
});

test('ten minutes at the Ski Run start with the player parked in their way: deep water (3 m) under them, 30 m off every pier, never touching the player, the runabouts and the jet ski passing in view', () => {
  const pose = poseAt(15, 1), birth = { x: pose.x, z: pose.z, headingDeg: pose.headingDeg, look: SKI.look };
  const T = traffic({ birth });
  assert.ok(T.boats.find((b) => b.id === 'jetski').born, 'the jet ski is shifted to pass in view');
  const P = still(pose.x, pose.z, pose.headingDeg * DEG);
  const seen = {}; let dep = Infinity, pier = Infinity, gap = Infinity;
  const t0 = performance.now();
  for (let i = 0; i < 600 * 20; i++) {
    T.post(P, 0.05, i * 0.05, { hour: 15 });
    for (const b of T.live) {
      dep = Math.min(dep, depthAt(b.x, b.z)); pier = Math.min(pier, pierDistance(PIERS, b.x, b.z, 200));
      const d = Math.hypot(b.x - P.x, b.z - P.z); gap = Math.min(gap, hullGap(b, b.C.length, b.C.beam, P));
      if (i < 90 * 20 && d < 500) seen[b.id] = true;
    }
  }
  budget(performance.now() - t0, 1500, '12,000 ticks of three boats');
  assert.ok(dep >= 3, `shallowest ${dep.toFixed(1)} m`);
  assert.ok(pier >= 30, `nearest pier ${pier.toFixed(0)} m`);
  assert.ok(gap > 10, `nearest to the player's hull ${gap.toFixed(1)} m`);
  assert.ok(seen.jetski && seen['runabout-b'], `within 500 m in the first 90 s: ${Object.keys(seen).join()}`);
  // the player parked right on a runabout's line: she gives way (slows and turns), no contact
  const row = ROWS.find((r) => r.id === 'runabout-b'), T3 = createPowerTraffic({ rows: [row], seed: 1, hour: 15, depthAt }), b = T3.boats[0];
  const L = loopOfRow(row); Object.assign(b, { s: 2500, x: 9800, z: -350, heading: Math.atan2(1200, -100), v: 20 * KN });
  const Q = still(10500, -408, 0); let g2 = Infinity;
  for (let i = 0; i < 120 * 20; i++) { T3.post(Q, 0.05, i * 0.05, { hour: 15 }); g2 = Math.min(g2, hullGap(b, b.C.length, b.C.beam, Q)); }
  assert.ok(g2 > 10 && T3.stats.evades >= 1, `parked on her line: ${g2.toFixed(1)} m, ${T3.stats.evades} evasions (loop ${L.length.toFixed(0)} m)`);
});

test('they give way to the paddle-wheeler (her right of way) and to each other; out by day only; a race stands them down', () => {
  const row = ROWS.find((r) => r.id === 'runabout-b'), T = createPowerTraffic({ rows: [row], seed: 1, hour: 15, depthAt }), b = T.boats[0];
  Object.assign(b, { s: 2500, x: 9800, z: -350, heading: Math.atan2(1200, -100), v: 20 * KN });
  const pw = { x: 10600, z: -420, heading: -Math.PI / 2, u: 4, m: POWER.avoid.paddleM };
  let gap = Infinity;
  for (let i = 0; i < 90 * 20; i++) { T.post(null, 0.05, i * 0.05, { hour: 15, others: [pw] }); pw.x -= 4 * 0.05; gap = Math.min(gap, hullGap(b, b.C.length, b.C.beam, pw, PADDLE.length, PADDLE.beam)); }
  assert.ok(gap > 20, `past the paddle-wheeler at ${gap.toFixed(1)} m`);
  const N = traffic(); N.post(null, 0.1, 0, { hour: 21 }); assert.equal(N.live.length, 0, 'night: home');
  const R = traffic(); R.post(null, 0.1, 0, { hour: 13, race: true }); assert.equal(R.live.length, 0, 'a race: none');
});

test('deterministic by ?hour and ?seed; the tiers: 3 boats full, 2 lite (the jet ski and the runabout past Ski Run), none off', () => {
  const run = (o) => { const T = traffic(o); for (let i = 0; i < 400; i++) T.post(null, 0.05, i * 0.05, { hour: 13 }); return T.boats.map((b) => [b.id, +b.x.toFixed(5), +b.z.toFixed(5), +b.v.toFixed(5)]); };
  assert.deepEqual(run({}), run({}));
  assert.notDeepEqual(run({}), run({ seed: 2 }));
  assert.notDeepEqual(run({}), run({ hour: 11 }));
  const live = (tier) => { const T = traffic({ tier }); T.post(null, 0.05, 0, { hour: 13 }); return T.live.map((b) => b.id).sort(); };
  assert.equal(live('full').length, 3); assert.deepEqual(live('lite'), ['jetski', 'runabout-b']); assert.equal(live('off').length, 0);
});

test('Tessie: power and jetski are targets; a runabout is knocked down (heeled hard, righted, on her way); the jet ski\'s rider is splashed only (he ducks, never in the water)', () => {
  assert.equal(HIT_RULE.power, 'rock'); assert.equal(hitRule('jetski'), 'splash'); assert.equal(hitRule('paddle'), 'soak'); assert.equal(hitRule('still'), null);
  const T = traffic(); T.post(null, 0.05, 0, { hour: 13 });
  const list = T.targets(); assert.deepEqual(list.map((e) => e.kind).sort(), ['jetski', 'power', 'power']);
  const H = createTessieHits(), r = list.find((e) => e.kind === 'power');
  const n = { x: r.x - Math.sin(r.heading) * 30, z: r.z + Math.cos(r.heading) * 30, psi: r.heading };
  assert.equal(H.aim(n, list, 0)?.id, r.id, 'in the corners');
  const f = H.fall({ x: r.x, z: r.z, psi: r.heading }, list, 1); assert.equal(f.hit?.id, r.id, 'the fall lands on her');
  // a paddle-wheeler in the list: aimed and hit as a target too
  const P = { id: 'paddle', kind: 'paddle', x: 0, z: -40, heading: Math.PI / 2, u: 4, L: 42, B: 10 };
  assert.equal(createTessieHits().aim({ x: 0, z: 0, psi: 0 }, [P], 0)?.id, 'paddle');
  // the knockdown: heeled past 30°, upright again and under way within 12 s
  const b = T.boats.find((o) => o.id === r.id);
  assert.equal(T.hit(b.id, 'knock', 1), true);
  let peak = 0; for (let i = 0; i < 12 * 20; i++) { T.post(null, 0.05, 0.05 * (i + 1), { hour: 13 }); peak = Math.max(peak, Math.abs(b.heel)); }
  assert.ok(peak > 30 * DEG, `heeled ${(peak / DEG).toFixed(0)}°`); assert.ok(Math.abs(b.heel) < 12 * DEG && b.knockT == null, 'righted');
  // the jet ski: knock refused, splash ducks the rider and slows her; never capsized
  const j = T.boats.find((o) => o.kind === 'jetski');
  assert.equal(T.hit(j.id, 'knock'), false, 'no knockdown for the jet ski');
  const v0 = j.v; assert.equal(T.hit(j.id, 'splash'), true); assert.ok(j.v < v0);
  let duck = 0, heel = 0; for (let i = 0; i < 60; i++) { T.post(null, 0.05, 20 + 0.05 * i, { hour: 13 }); duck = Math.max(duck, j.duck); heel = Math.max(heel, Math.abs(j.heel)); }
  assert.ok(duck > 0.8 && heel < 25 * DEG, `the rider ducks (${duck.toFixed(2)}), the ski stays upright (${(heel / DEG).toFixed(0)}°)`);
  // her clearance ellipses: Tessie's body never passes through them
  const spine = new Float32Array(8 * 4); for (let i = 0; i < 4; i++) { spine[i * 8] = j.x; spine[i * 8 + 1] = -0.2; spine[i * 8 + 2] = j.z + i * 0.3; }
  assert.ok(createTessieHits().holdOff(spine, 1, [{ ...list.find((e) => e.kind === 'jetski'), x: j.x, z: j.z }]) > 0, 'pushed out of the jet ski');
});

// ---- their drawing and sound ----
test('the models: the runabout (render/runaboutMesh.js) under way at its four levels with a figure at the helm to L2; a detailed jet ski about 3.2 m under 3.5 k triangles (far under 600): a pointed bow, the sponson ledge, two-tone deck, raised bars, mirrors, the cushion, footwells, grab handle, the pump\'s nozzle, the rider in a buoyancy aid and a helmet', () => {
  const known = new Set(Object.values(SLOT));
  const tris = {};
  const look = (a, label, want, figure) => {
    assert.equal(a.length % (VF * 3), 0);
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], rider = 0;
    for (let i = 0; i < a.length; i += VF) { for (let k = 0; k < 3; k++) { assert.ok(Number.isFinite(a[i + k])); lo[k] = Math.min(lo[k], a[i + k]); hi[k] = Math.max(hi[k], a[i + k]); } assert.ok(known.has(a[i + 6]), `slot ${a[i + 6]}`); if (a[i + 6] >= SLOT.rider && a[i + 6] <= SLOT.glove) rider++; }
    const L = hi[2] - lo[2]; assert.ok(L > want[0] && L < want[1], `${label}: ${L.toFixed(2)} m`);
    assert.equal(rider > 0, figure, `${label}: a figure aboard ${figure}`);
    tris[label] = a.length / VF / 3;
  };
  for (const kit of ['bowrider', 'wake']) for (let l = 0; l < 4; l++) look(buildCraft('power', { lod: l, kit }), `${kit}-L${l}`, kit === 'wake' ? [6.9, 8.2] : [6.4, 7.8], l < 3);
  for (const lod of ['near', 'far']) look(buildCraft('jetski', { lod }), `jetski-${lod}`, [3.1, 3.7], true);
  assert.ok(tris['bowrider-L0'] <= 9000 && tris['bowrider-L3'] <= 40, JSON.stringify(tris));
  assert.ok(tris['jetski-near'] >= 1500 && tris['jetski-near'] <= 3500 && tris['jetski-far'] <= 600 && tris['jetski-far'] * 4 < tris['jetski-near'], JSON.stringify(tris));
  // the jet ski's parts by their slots and places
  const a = buildCraft('jetski', { lod: 'near' }), slots = new Set(); const at = (pred) => { for (let i = 0; i < a.length; i += VF) if (pred(a[i], a[i + 1], a[i + 2], a[i + 6])) return true; return false; };
  for (let i = 0; i < a.length; i += VF) slots.add(a[i + 6]);
  for (const k of ['hood', 'deck', 'mat', 'seatDark', 'seat', 'metal', 'glass', 'vest', 'helmet', 'glove', 'skin', 'trunks']) assert.ok(slots.has(SLOT[k]), `jet ski: ${k}`);
  let bowW = 0; for (let i = 0; i < a.length; i += VF) if (a[i + 6] === SLOT.hull && a[i + 2] < -JET.L / 2 + 0.05) bowW = Math.max(bowW, Math.abs(a[i]));
  assert.ok(bowW < 0.08, `a pointed bow (${bowW.toFixed(3)} m wide at the stem)`);
  assert.ok(at((x, y, z, s) => s === SLOT.metal && z > JET.L / 2 && Math.abs(x) < 0.1 && y < 0.2), 'the nozzle at the stern');
  assert.ok(at((x, y, z, s) => s === SLOT.mat && Math.abs(x) > 0.25 && Math.abs(y - JET.footY) < 1e-6), 'the footwells beside the seat');
  assert.ok(at((x, y, z, s) => s === SLOT.glass && Math.abs(x) > 0.3 && y > 0.6), 'a mirror pair');
  assert.ok(at((x, y, z, s) => s === SLOT.glove && y > JET.barY - 0.1 && Math.abs(z - JET.barZ) < 0.1), 'hands on the bars');
  // A detailed rider replaces every part of the fallback figure. Straps,
  // visor and shoes left in hull slots once hung in space as the rider leaned.
  assert.ok(!at((x, y, z, s) => y > 1.12 && (s < SLOT.rider || s > SLOT.glove)));
  assert.ok(!at((x, y, z, s) => s === SLOT.dark && Math.abs(x) < 0.42 && y < 0.39 && Math.abs(z) < 0.15));
  assert.ok(at((x, y, z, s) => s === SLOT.mat && z > JET.L / 2 && y > 0.23), 'boarding step');
  assert.ok(at((x, y, z, s) => s === SLOT.helmet && y > 1.2), 'a helmet');
  // the kits that go out: the bowrider, the wake boat, the classic launch, the charter's cruiser and the pontoon (the moored fleet's own), four levels each
  assert.deepEqual(Object.keys(buildCraftMeshes().runs),
    ['bowrider', 'wake', 'classic', 'cruiser', 'pontoon'].flatMap((k) => [0, 1, 2, 3].map((l) => `power:${k}-L${l}`)).concat(['jetski-near', 'jetski-far']));
  assert.equal(lodFor('power', 40), 0); assert.equal(lodFor('power', 100), 1); assert.equal(lodFor('power', 310, 1), 1); assert.equal(lodFor('power', 310), 2); assert.equal(lodFor('power', 40, null, { noL0: true }), 1);
  assert.equal(lodFor('jetski', 100), 'near'); assert.equal(lodFor('jetski', 210, 'near'), 'near'); assert.equal(lodFor('jetski', 210), 'far');
  assert.ok(DRAW_M.lite.power < DRAW_M.full.power);
  assert.ok(!Object.keys(SLOT).some((k) => /name|text|glyph|letter|logo|livery|brand/i.test(k)));
});

test('the rooster tail: droplets thrown aft and up off the jet ski\'s pump, more and higher with her speed, none slow or knocked; deterministic', () => {
  const run = (kn, seed = 3) => { const b = { x: 0, z: 0, heading: 0, v: kn * KN, knockT: null }; let r = seed; const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296); const out = []; for (let i = 0; i < 20; i++) roosterTail(b, 0.05, rnd, (x, y, z, vx, vy, vz) => out.push({ x, y, z, vx, vy, vz })); return out; };
  assert.equal(run(4).length, 0, 'none at 4 kn');
  const mid = run(14), fast = run(25);
  assert.ok(fast.length > mid.length && mid.length > 10, `${mid.length} at 14 kn, ${fast.length} at 25 kn in 1 s`);
  const mean = (a, k) => a.reduce((m, d) => m + d[k], 0) / a.length;
  assert.ok(mean(fast, 'vy') > mean(mid, 'vy'), 'higher at speed');
  assert.ok(fast.every((d) => d.z > 1.4 && d.vz + 25 * KN > 5 && d.vy > 0), 'from the stern (heading north: aft is +z), thrown aft of her (relative to her way) and up');
  assert.deepEqual(run(20), run(20));
});

test('their engines: one voice on the nearest boat, faint at 300 m, silent past 600 m', () => {
  const v = nearestVoice([{ x: 100, z: 0, v: 10, kind: 'power' }, { x: 40, z: 0, v: 12, kind: 'jetski' }], [0, 0, 0]);
  assert.equal(v.boat.kind, 'jetski'); assert.ok(v.gain > 0.3);
  assert.ok(powerGain(300) > 0 && powerGain(300) < 0.1); assert.equal(powerGain(650), 0);
});

// ---- the region's loading and the policies ----
const fakeProfile = (win, gpu) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu }), on: () => () => {} });
const tierOf = (dev, gpu, flags = {}, headless = false) => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search: '' } }, gpu), doc: null }).configure({ headless, flags }).feature('powerBoats').tier;
test('loaded on selection: the runabouts and the jet ski only for a South Lake start (none for a bay start); a paddle-wheeler where one comes in sight (Tahoe City\'s own on the north shore); the power tiers by device', () => {
  const row = LAKE_PLUGINS.find((p) => p.id === 'power'), pad = LAKE_PLUGINS.find((p) => p.id === 'paddle');
  const ctx = (levelKey, tiers = {}) => ({ boatOn: true, levelKey, flags: {}, feature: (n) => ({ tier: tiers[n] ?? 'full' }) });
  assert.equal(row.on(ctx('south-lake')), true);
  assert.equal(row.on(ctx('bay')), true, 'a bay start: the bay\'s day boats at anchor (no traffic of its own)');
  assert.equal(row.on(ctx('incline-village')), false, 'Incline: none');
  assert.equal(row.on(ctx('south-lake', { powerBoats: 'off' })), false);
  assert.equal(pad.on(ctx('bay')), true, 'a paddle-wheeler on a bay start too (Zephyr Cove\'s, on her Emerald Bay run)');
  assert.equal(pad.on(ctx('tahoe-city')), true, 'the north shore: Tahoe City\'s own paddle-wheeler');
  for (const k of ['sand-harbor', 'incline-village']) assert.equal(pad.on(ctx(k)), false, `${k}: none comes within her draw distance`);
  for (const [dev, g, want] of [['desktop', 0, 'full'], ['desktop', 2, 'lite'], ['ipadPro', 3, 'lite'], ['iphoneTurned', 1, 'off'], ['androidSideways', 2, 'off']]) assert.equal(tierOf(dev, g), want, `${dev} L${g}`);
  assert.equal(tierOf('iphoneTurned', 1, {}, true), 'full', 'a capture: full');
  assert.equal(tierOf('desktop', 0, { power: '0' }), 'off'); assert.equal(tierOf('desktop', 0, { power: 'lite' }), 'lite');
  assert.ok(POLICIES.powerBoats.why.length > 20);
});

test('cost: the three boats\' tick and the paddle-wheeler\'s under 60 µs a tick on this machine (logged; strict under LAKESHORE_STRICT)', () => {
  const T = traffic(), S = createPaddleWheeler({ route: ROUTE, hour: 15, seed: 1, depthAt });
  const P = still(SKI.x, SKI.z);
  for (let i = 0; i < 600; i++) { T.post(P, 1 / 60, i / 60, { hour: 15 }); S.post(1 / 60, P); }
  const t0 = performance.now(), N = 3000;
  for (let i = 0; i < N; i++) { T.post(P, 1 / 60, 10 + i / 60, { hour: 15 }); S.post(1 / 60, P); }
  const us = (performance.now() - t0) * 1000 / N;
  budget(us / 1000, 0.06, `${us.toFixed(1)} µs a tick`);
  assert.ok(us < 2000, `${us.toFixed(1)} µs`);
});
