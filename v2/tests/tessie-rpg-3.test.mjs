// The Tessie RPG, phase 3 (?tessierpg=1): Lure and Sonar by rank. Behaviour on the real sims: the busy lake's sailboats turn curious
// toward her lure (one that saw her does not), the kayakers and the glass boat turn too, the ranks change the range and the times, the
// ping marks every boat in range and none beyond, a free trial is spent only by a real use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { steadyWind } from '../../src/sim/boat.js';
import { createBusyLake } from '../living/busyLake.js';
import { createTourBoat } from '../sim/tourBoat.js';
import { createKayakFleet } from '../sim/kayaks.js';
import { makeTerrain } from './helpers/ground.mjs';
import { birthplaceRows } from '../sim/regions.js';
import { createTessie, TESSIE } from '../sim/tessie.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createTessiePlayer } from '../living/tessiePlayer.js';
import { BOUNTY } from '../sim/tessieBounty.js';
import { LURE_RANKS, SONAR_RANKS, createSkills, RPG_SKILLS_TABLE } from '../sim/tessieSkills.js';
import { LURE, lureTargets, curiousHeading, lureSplashes } from '../sim/tessieLure.js';
import { CURIOUS, lookCourse, lookSide } from '../sim/curious.js';
import { SONAR, sonarPing, rimMarks, pulseR, pulseU, sonarTicks, sonarLine } from '../sim/tessieSonar.js';
import { wrap } from '../../src/sim/core/math.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WATERS = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const BIRTHPLACES = birthplaceRows(WATERS);
const DEG = Math.PI / 180, DT = 1 / 30, deep = () => 40, WIND_FROM = 225;
const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
// level 5 by default (4 points): today's sight rules (phase 6: the lake grows wary from level 6)
const save = (ranks, trials = null, xp = 70) => memStore({ [BOUNTY.key]: JSON.stringify({ _v: BOUNTY.v, xp, ranks: { dash: 1, sonar: 1, ...ranks }, ...(trials ? { trials } : {}) }) });
const offTo = (b, p) => Math.abs(wrap(Math.atan2(p.x - b.x, -(p.z - b.z)) - b.heading));

// the busy lake with its boats out (the first tick spawns them), the Halcyon's state far away
function lake() {
  const L = createBusyLake({ seed: 1, birthplaces: BIRTHPLACES, depthAt: deep, windAt: steadyWind(6, WIND_FROM), tier: 'full', starts: [] });
  const S = { x: 460, z: -50, heading: 0, u: 0, v: 0, yawRate: 0 };
  let t = 0;
  for (let i = 0; i < 60; i++) { L.post(S, DT, t, { hour: 13 }); t += DT; }
  return { L, S, t };
}
// a point `d` m abeam of a boat, on its leeward side (so the turn toward it is never into the wind)
function abeam(q, d) {
  const from = WIND_FROM * DEG, pts = [1, -1].map((sg) => ({ x: q.x + Math.sin(q.heading + sg * Math.PI / 2) * d, z: q.z - Math.cos(q.heading + sg * Math.PI / 2) * d }));
  return pts.sort((a, b) => Math.abs(wrap(Math.atan2(b.x - q.x, -(b.z - q.z)) - from)) - Math.abs(wrap(Math.atan2(a.x - q.x, -(a.z - q.z)) - from)))[0];
}

// the player as her, on the real busy lake: she rises at `at` (her nose there, heading `heading`), the swap made
function rig({ storage, at, heading = 0, traffic = () => [], tour = () => null, kayaks = () => null, world = lake() } = {}) {
  const wind = { pattern: null, base: { dirDeg: 200, speedMs: 6 }, setLevel() { return 1; }, sample(x, z, t) { const v = steadyWind(6, 200)(x, z, t); return { vx: v.vx, vz: v.vz }; } };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, headless: true });
  const sim = createTessie({ seed: 1, depthAt: deep });
  const plugin = { sim, render: { ready: true }, playing: false, revenge: null, boatFor: null, playDip: 1 };
  const P = createTessiePlayer({ plugin, B, depthAt: deep, headless: true, veil: () => {}, storage, rpg: true, busy: () => world.L, traffic, tour, kayaks, day: () => '2026-07-04' });
  const b0 = { x: B.state.x, z: B.state.z, heading: 0, speed: 0 };
  sim.ambush(at.x, at.z, heading, 0.2); sim.hunt(false);
  for (let k = 0; k < 6 / DT; k++) sim.step(DT, { playing: true, boat: b0, view: { x: at.x, z: at.z + 40, yaw: 0, hHalf: 0.6 } });
  P.camera(DT, { pos: [at.x, 3, at.z + 20], target: [at.x, 1, at.z], fov: 55 });
  P.swap.step(DT, { on: true, shown: true, distM: 50 });
  const r = P.become('swap');
  assert.ok(r.ok, JSON.stringify(r));
  const step = (secs, each = null) => {
    for (let k = 0; k < Math.round(secs / DT); k++) {
      const th = P.threat();
      world.L.post(world.S, DT, world.t, { hour: 13, others: th ? [th] : [] }); world.t += DT;
      sim.step(DT, { playing: true, boat: b0, view: { x: at.x, z: at.z + 40, yaw: 0, hHalf: 0.6 } });
      P.step(DT);
      each?.();
    }
  };
  return { P, sim, world, step, her: () => sim.state.nose };
}

test('the rank tables: Lure 120/150/180/210 m, 2/3/4/6 boats, look 60/45/35/25 m for 15/20/25/30 s, every 20 s; Sonar 300/360/420/480 m, marks 8/10/12/14 s, every 25 s (rank 4: 15 s)', () => {
  assert.deepEqual(LURE_RANKS.slice(1).map((r) => [r.rangeM, r.boats, r.lookM, r.curiousS, r.everyS, r.tack, r.halcyon]), [[120, 2, 60, 15, 20, false, false], [150, 3, 45, 20, 20, false, false], [180, 4, 35, 25, 20, true, false], [210, 6, 25, 30, 20, true, true]]);
  assert.deepEqual(SONAR_RANKS.slice(1).map((r) => [r.rangeM, r.markS, r.everyS, r.seen, r.tail]), [[300, 8, 25, false, false], [360, 10, 25, true, false], [420, 12, 25, true, true], [480, 14, 15, true, true]]);
  for (const r of [...LURE_RANKS.slice(1), ...SONAR_RANKS.slice(1)]) assert.ok(Math.abs(r.activeS + r.cooldownS - r.everyS) < 1e-9, 'the slot ring: amber then dim, from the press to ready = everyS');
  // the slot rings: a press fires once, then nothing until everyS has passed
  const S = createSkills(RPG_SKILLS_TABLE);
  S.rank('sonar', 4);
  assert.equal(S.press('sonar'), true); assert.equal(S.state('sonar').phase, 'active');
  for (let t = 0; t < 14.9; t += 0.1) S.step(0.1);
  assert.equal(S.press('sonar'), false, 'still cooling at 14.9 s');
  S.step(0.2); assert.equal(S.state('sonar').phase, 'ready'); assert.equal(S.press('sonar'), true);
});

test('the pure rules: who a lure reaches, the curious heading out of the no-go cone, the splashes seeded, the ping and the rim', () => {
  const her = { x: 0, z: 0 }, list = [{ id: 'a', kind: 'sail', x: 100, z: 0 }, { id: 'b', kind: 'sail', x: 0, z: 160 }, { id: 'h', kind: 'halcyon', x: 50, z: 0 }, { id: 'k', kind: 'kayak', x: 0, z: -30 }, { id: 's', kind: 'sup', x: 10, z: 0 }, { id: 'w', kind: 'sail', x: -60, z: 0 }];
  assert.deepEqual(lureTargets(her, list, { rangeM: 120, seen: (id) => id === 'w' }).map((t) => t.id), ['k', 'a'], 'in range, not seen, no Halcyon below rank 4, no paddleboard');
  assert.deepEqual(lureTargets(her, list, { rangeM: 180, halcyon: true }).map((t) => t.id), ['k', 'h', 'w', 'a', 'b']);
  const h = curiousHeading({ x: 0, z: 0, heading: 0 }, { x: 0, z: -100 }, 0);   // the ring dead upwind
  assert.ok(Math.abs(Math.abs(wrap(h)) - LURE.noGoDeg * DEG) < 1e-9, 'into the wind: the cone edge (a close reach toward it)');
  assert.ok(Math.abs(curiousHeading({ x: 0, z: 0 }, { x: 100, z: 0 }, 0) - Math.PI / 2) < 1e-9, 'off the wind: straight at it');
  assert.deepEqual(lureSplashes(5, 5), lureSplashes(5, 5), 'the splashes are seeded (no random)');
  assert.ok(lureSplashes(0, 0).every(([x, z]) => Math.hypot(x, z) <= LURE.splashM));
  const ping = sonarPing(her, list, { rangeM: 120 });
  assert.deepEqual(ping.map((m) => m.id), ['k', 'h', 'w', 'a'], 'every boat within range, nearest first; a paddleboard is no boat');
  const rim = rimMarks({ x: 0, z: 0, psi: 0 }, list, (id) => id === 'a' || id === 'k');
  assert.deepEqual(rim.map((m) => [m.id, Math.round(m.a / DEG)]), [['a', 90], ['k', 0]], 'bearings from her heading (east is 90° on her right; ahead is 0)');
});

// a lured boat followed for `secs`: its speed, its heading's turn rate, its nearest pass of the boil, whether it was curious
function follow(L, S, t0, b, at, secs) {
  let t = t0, minU = Infinity, maxRate = 0, nearest = Infinity, h0 = b.phys.state.heading, curiousS = 0, prev = b.phys.state.heading, rates = [];
  for (let i = 0; i < secs / DT; i++) {
    L.post(S, DT, t, { hour: 13 }); t += DT;
    const q = b.phys.state;
    const on = !!b.curious && t >= b.curious.from;
    if (on) { curiousS += DT; minU = Math.min(minU, q.u ?? 0); if (b.curious.look) nearest = Math.min(nearest, Math.hypot(q.x - at.x, q.z - at.z)); }
    if (on) rates.push(wrap(q.heading - prev) / DT); prev = q.heading;
  }
  // the turn rate over 1 s windows (the helm's own wobble averaged out)
  for (let i = 0; i + 30 <= rates.length; i += 15) maxRate = Math.max(maxRate, Math.abs(rates.slice(i, i + 30).reduce((a, r) => a + r, 0) / 30));
  return { t, minU, maxRate: maxRate / DEG, nearest, turned: Math.abs(wrap(b.phys.state.heading - h0)) / DEG, curiousS };
}

test('skills v2\'s Lure on a busy-lake sailboat: she notices after the delay, bears off by herself (at most 6°/s), passes the boil slowly at the look distance, never under 1.5 m/s, then sails on', () => {
  const { L, S, t } = lake();
  const b = [...L.liveBoats].sort((p, q) => (q.phys.state.u ?? 0) - (p.phys.state.u ?? 0))[0], q = b.phys.state, at = abeam(q, 150);
  const h0 = q.heading;
  assert.ok(L.lure(b.id, { ...at, s: 40, notice: 2.5, lookM: 60 }));
  const pre = follow(L, S, t, b, at, 2.3);
  assert.ok(Math.abs(wrap(q.heading - h0)) < 6 * DEG, `before she notices: her own course (${(wrap(q.heading - h0) / DEG).toFixed(1)}°)`);
  const r = follow(L, S, pre.t, b, at, 110);
  assert.ok(r.curiousS > 40, `curious: her sail over, then her look time from the first pass (${r.curiousS.toFixed(1)} s)`);
  assert.ok(r.maxRate <= 7, `a gradual turn, at most about 6°/s over any second (${r.maxRate.toFixed(1)}°/s)`);
  assert.ok(r.minU >= CURIOUS.minMs - 0.05, `never stops dead: at least 1.5 m/s while curious (${r.minU.toFixed(2)} m/s)`);
  assert.ok(r.nearest > 60 * 0.55 && r.nearest < 60 * 1.6, `passes the boil at about the look distance (${r.nearest.toFixed(1)} m of 60)`);
  assert.equal(b.curious, null, 'the look time over: her own course again');
});

test('the pure course: the tangent to the look circle far off, round it near, upwind: watch from her course (ranks 1–2) or one tack (ranks 3–4)', () => {
  const s = { x: 0, z: 0, heading: 0 }, at = { x: 100, z: -200 };
  assert.equal(lookSide(s, at), 1, 'the boil to her starboard');
  const far = lookCourse(s, { ...at, lookM: 60, side: 1 }, Math.PI);   // the wind from the south: a run
  assert.ok(Math.abs(far.heading - (Math.atan2(100, 200) - Math.asin(60 / Math.hypot(100, 200)))) < 1e-9 && !far.look, 'the tangent: the boil passes 60 m off her starboard side');
  const near = lookCourse({ x: 40, z: -200, heading: 0 }, { ...at, lookM: 60, side: 1 }, Math.PI);
  assert.ok(near.look && Math.abs(wrap(near.heading - 0)) < 1e-9, 'on the circle: round it, the boil abeam');
  // the boil dead upwind (the wind from the north)
  const up = { x: 0, z: -200, lookM: 60, side: 1 }, sN = { x: 0, z: 0, heading: 50 * DEG };   // close-hauled on the board with the wind on her port bow
  assert.deepEqual(lookCourse(sN, { ...up, tack: false }, 0), { heading: null, look: false, upwind: true, tack: 0 }, 'ranks 1–2: she holds her course and watches');
  const t3 = lookCourse({ ...sN, heading: -50 * DEG }, { ...up, x: 60, tack: true }, 0);
  assert.equal(t3.tack, 1, 'ranks 3–4: the boil across the wind: one tack toward it');
  assert.equal(lookCourse({ ...sN, heading: -50 * DEG }, { ...up, x: 60, tack: true, tacked: true }, 0).tack, 0, 'only once');
});

test('as her, a Lure press: a boil off her side; the rank\'s nearest boats (2 at rank 1) notice after 1.5–4 s; the free try spent; no lines', () => {
  const world = lake(), b = world.L.liveBoats[0], q = b.phys.state, at = abeam(q, 90);
  const { P, step, sim } = rig({ storage: save({ sonar: 1, lure: 0 }), at, heading: Math.atan2(q.x - at.x, -(q.z - at.z)), world });
  step(0.2);
  assert.equal(P.bounty.state().trials.lure, 5);
  assert.equal(P.pressSlot('lure'), 'fire');
  const lg = P.stats().log.lure, boats = lg.ids.filter((id) => !id.startsWith('k:'));
  assert.ok(boats.length >= 1 && boats.length <= LURE_RANKS[1].boats, `at most 2 boats at rank 1 (${JSON.stringify(lg)})`);
  for (const id of lg.ids) assert.ok(lg.notice[id] >= 1.5 && lg.notice[id] <= 4, `${id} notices after ${lg.notice[id]} s`);
  const c = sim.state.centre;
  assert.ok(Math.abs(Math.hypot(lg.boil.x - c[0], lg.boil.z - c[1]) - LURE.boilM) < 1.5, `the boil 15 m off her side (${JSON.stringify(lg.boil)})`);
  assert.equal(P.bounty.state().trials.lure, 4, 'a real use: one free try spent');
  assert.equal(P.pressSlot('lure'), 'idle', 'cooling: nothing happens');
  assert.ok(P.stats().rpg.boil, 'the boil lasts');
  step(4.2);
  const looking = P.stats().rpg.looking;
  assert.ok(looking.length >= 1, `they look (the "?" on the dial) (${JSON.stringify(looking)})`);
  const lb = world.L.liveBoats.find((o) => o.id === boats[0]);
  assert.ok(lb.curious && lb.curious.look !== undefined, 'the boat is curious, sailing a passing course');
});

test('a boat that saw her is not lured; a kayaker notices, paddles in to the rank\'s distance and drifts, looking', () => {
  const her = { x: 0, z: 0 }, list = [{ id: 'a', kind: 'sail', x: 100, z: 0 }, { id: 'w', kind: 'sail', x: -60, z: 0 }];
  assert.deepEqual(lureTargets(her, list, { rangeM: 120, seen: (id) => id === 'w' }).map((t) => t.id), ['a'], 'the one that saw her ignores it');
  const START = { x: 1200, z: -1050, heading: 251 * DEG };
  const bt = { ...START, u: 0, v: 0, sog: 0, yawRate: 0 };
  const F = createKayakFleet({ terrain: makeTerrain(), seed: 1, start: START, boat: () => ({ ...bt, x: bt.x + 400 }), heightAt: () => 0, hour: () => 9, wind: () => 1.5 });
  const [it] = [...F.live.values()], a = it.a;
  const cam = () => ({ x: a.x, z: a.z + 30, fwdX: 0, fwdZ: -1, hHalf: 0.6 });
  for (let i = 0; i < 30; i++) F.step(DT, cam());
  const p = { x: a.x + Math.sin(a.heading + Math.PI / 2) * 60, z: a.z - Math.cos(a.heading + Math.PI / 2) * 60 };
  const off0 = offTo(a, p);
  const ids = F.lure(p.x, p.z, 120, 40, { arriveM: 16, wait: () => 2 });
  assert.ok(ids.includes(it.slot.id), 'lured');
  for (let i = 0; i < 1.5 / DT; i++) F.step(DT, cam());
  assert.ok(Math.abs(offTo(a, p) - off0) < 12 * DEG, 'not yet: she has not noticed');
  for (let i = 0; i < 40 / DT; i++) F.step(DT, cam());
  const d = Math.hypot(a.x - p.x, a.z - p.z);
  assert.ok(d > 10 && d < 24, `paddled in to about 16 m and drifting there (${d.toFixed(1)} m)`);
});

test('the glass boat underway: her skipper notices, leaves the route (at most 100 m) to pass it slowly (2 kn as she passes), then back to her route', () => {
  const T = createTourBoat({ depthAt: () => 20, hour: 13, seed: 1 });
  T.chase({ stop: 'fannette', holdS: 0, preS: 0 });
  let t = 0;
  for (let i = 0; i < 40 / DT; i++) { T.post(null, DT, t); t += DT; }
  const g = T.boat, p = { x: g.x + Math.sin(g.heading + Math.PI / 2) * 70 + Math.sin(g.heading) * 60, z: g.z - Math.cos(g.heading + Math.PI / 2) * 70 - Math.cos(g.heading) * 60 };
  const h0 = g.heading;
  assert.ok(T.lure(p.x, p.z, 30, 120, { lookM: 45, wait: 2 }));
  for (let i = 0; i < 1.8 / DT; i++) { T.post(null, DT, t); t += DT; }
  assert.ok(Math.abs(wrap(g.heading - h0)) < 4 * DEG, 'not yet');
  let slowest = Infinity, nearest = Infinity;
  for (let i = 0; i < 30 / DT && T.curious; i++) { T.post(null, DT, t); t += DT; nearest = Math.min(nearest, Math.hypot(g.x - p.x, g.z - p.z)); slowest = Math.min(slowest, g.v); }
  assert.ok(nearest < 80, `she came over to look (${nearest.toFixed(0)} m)`);
  assert.ok(slowest <= 2 * 0.5144 + 0.3 && slowest > 0.5, `about 2 kn as she passes, never stopped (${(slowest / 0.5144).toFixed(1)} kn)`);
  for (let i = 0; i < 30 / DT; i++) { T.post(null, DT, t); t += DT; }
  assert.equal(T.curious, null, 'then her route again');
});

test('as her, a Sonar ping marks every boat within range and none beyond; the rank sets the range and the mark time; the boats near hear it', () => {
  const her = { x: 2000, z: 2000 };
  const ring = [[40, 0], [150, 90], [270, 180], [330, 270], [400, 45], [450, 135], [530, 225]];
  const boats = ring.map(([d, a], i) => ({ id: `p${i}`, kind: 'power', x: her.x + Math.sin(a * DEG) * d, z: her.z - Math.cos(a * DEG) * d, heading: 0, L: 6.6, B: 2.4 }));
  const traffic = () => [{ targets: () => boats.map((b) => ({ ...b })), hit: () => false }];
  const world = lake();
  const { P, step } = rig({ storage: save({ lure: 1, sonar: 1 }), at: her, traffic, world });
  step(0.1);
  assert.equal(P.pressSlot('sonar'), 'fire');
  const s1 = P.stats();
  const marked = s1.log.sonar.ids.filter((id) => id.startsWith('p')).sort();
  assert.deepEqual(marked, ['p0', 'p1', 'p2'], 'rank 1: within 300 m (40, 150, 270 m), none beyond (330, 400, 450, 530 m)');
  assert.equal(s1.log.sonar.rangeM, 300); assert.equal(s1.log.sonar.markS, 8);
  assert.deepEqual(s1.rpg.marks.filter((id) => id.startsWith('p')).sort(), marked);
  assert.equal(s1.rpg.ping.rangeM, 300);
  assert.ok(s1.log.sonar.heard.includes('p0') && !s1.log.sonar.heard.includes('p1'), 'the boat 40 m off hears it (the seen tick), the one at 150 m does not');
  assert.equal(s1.log.sonar.line, `Sonar: ${s1.log.sonar.ids.length} boats found for 8 s.`, 'the skipper\'s line says how many, for how long');
  step(8.2);
  assert.equal(P.stats().rpg.ping, null, 'the marks last 8 s'); assert.deepEqual(P.stats().rpg.marks, []);
  // rank 4: 480 m, 14 s, every 15 s
  const r4 = rig({ storage: save({ lure: 1, sonar: 4 }, null, 100), at: her, traffic, world: lake() }); r4.step(0.1);
  r4.P.pressSlot('sonar');
  const s4 = r4.P.stats();
  assert.deepEqual(s4.log.sonar.ids.filter((id) => id.startsWith('p')).sort(), ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'], 'rank 4: within 480 m');
  assert.equal(s4.log.sonar.markS, 14); assert.equal(s4.rpg.ping.tail, true, 'rank 3 and up: a heading tail per ring');
  r4.step(13.8); assert.ok(r4.P.stats().rpg.ping, 'still marked at 13.9 s');
  r4.step(1.3); assert.equal(r4.P.pressSlot('sonar'), 'fire', 'ready again 15 s from the press');
});

test('a free Sonar trial: spent on a real ping only (not while cooling, not on a ping that marks nothing); at 0 the slot is locked and the press does nothing', () => {
  const her = { x: 2000, z: 2000 };
  const st = save({ lure: 1, sonar: 0 }, { lure: 5, sonar: 2, surge: 5, breach: 5 });
  let near = false;   // a runabout 100 m off her, or nothing within the ping's 300 m
  const traffic = () => (near ? [{ targets: () => [{ id: 'p0', kind: 'power', x: her.x + 100, z: her.z, heading: 0, L: 6.6, B: 2.4 }], hit: () => false }] : []);
  const { P, step } = rig({ storage: st, at: her, traffic, world: lake() });
  step(0.1);
  assert.equal(P.pressSlot('sonar'), 'fire', 'a ping with nothing in range still fires (and cools)'); assert.equal(P.bounty.state().trials.sonar, 2, 'nothing marked: none spent');
  step(25.1); near = true;
  assert.equal(P.pressSlot('sonar'), 'fire'); assert.equal(P.bounty.state().trials.sonar, 1);
  assert.equal(P.pressSlot('sonar'), 'idle'); assert.equal(P.bounty.state().trials.sonar, 1, 'cooling: none spent');
  step(25.1);
  assert.equal(P.pressSlot('sonar'), 'fire'); assert.equal(P.bounty.state().trials.sonar, 0);
  step(25.1);
  assert.equal(P.pressSlot('sonar'), 'idle', 'no trials left: locked'); assert.equal(P.bounty.state().trials.sonar, 0);
  assert.ok(SONAR.hearM === 60);
});

test('rank 4 also lures the Halcyon: her skipper turns toward the ring instead of fleeing, then flees again', () => {
  const world = lake();
  const probe = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind: { pattern: null, base: { dirDeg: 200, speedMs: 6 }, setLevel() { return 1; }, sample: () => ({ vx: 0, vz: 0 }) }, headless: true });
  const at = { x: probe.state.x + 150, z: probe.state.z };
  const r1 = rig({ storage: save({ lure: 3 }), at, world });
  r1.step(0.1); r1.P.pressSlot('lure');
  assert.ok(!r1.P.stats().log.lure.ids.includes('halcyon'), 'rank 3: the skipper keeps fleeing');
  const r4 = rig({ storage: save({ lure: 4 }, null, 270), at, world: lake() });
  r4.step(0.1); r4.P.pressSlot('lure');
  assert.ok(r4.P.stats().log.lure.ids.includes('halcyon'), `rank 4: the Halcyon is lured (${JSON.stringify(r4.P.stats().log.lure)})`);
  assert.equal(r4.P.stats().rpg.halcyonLure, true);
  r4.step(34.5);
  assert.equal(r4.P.stats().rpg.halcyonLure, false, 'he notices, looks 30 s, then the flee again');
});

test('skills v2\'s Sonar, made obvious: one cyan ring sweeping out in 1.6 s (r ∝ t^1.4), a soft tick as it reaches each boat (at most 8, higher for a small hull), the line', () => {
  assert.equal(SONAR.pulseS, 1.6); assert.equal(SONAR.pulseK, 1.4); assert.equal(SONAR.fadeS, 2);
  assert.equal(pulseR(300, 1), 300); assert.ok(Math.abs(pulseR(300, 0.5) - 300 * 0.5 ** 1.4) < 1e-9);
  assert.ok(Math.abs(pulseU(300, pulseR(300, 0.37)) - 0.37) < 1e-9, 'the ring reaches a boat when its radius passes it');
  const found = [{ d: 30, L: 3.4 }, { d: 70, L: 8.5 }, { d: 290, L: 12 }, ...Array.from({ length: 8 }, (_, i) => ({ d: 295 + i, L: 8.5 }))];
  const t = sonarTicks(found, 300);
  assert.equal(t.length, 8, 'at most 8 ticks');
  assert.ok(t.every((k, i) => i === 0 || k.at >= t[i - 1].at), 'nearest first, as the ring reaches them');
  assert.deepEqual([t[0].small, t[1].small], [true, false], 'a kayak ticks higher');
  assert.ok(Math.abs(t[2].at - 1.6 * pulseU(300, 290)) < 1e-3 && t[2].at < 1.6);
  assert.equal(sonarLine(6, 8), 'Sonar: 6 boats found for 8 s.'); assert.equal(sonarLine(1, 14), 'Sonar: 1 boat found for 14 s.'); assert.equal(sonarLine(0, 8), 'Sonar: no boats in range.');
});
