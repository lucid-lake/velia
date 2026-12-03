// Skills v2's passives (?tessierpg=1): Pounce (v2/sim/tessiePounce.js) fires itself, the leap at the end of a Dash at a boat 10 m to the
// rank's reach within ±20°, the slap on a hull within the rank's reach of her back half; one at a time, then the cooldown; never a kayak,
// a boat in its grace, a boat in front of her mouth (the bite's), or from too deep. Nimble (sim/tessiePlay.js nimble()) tightens her
// turn by rank. On the real sims: the busy lake's sailboats, her body, her controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { steadyWind } from '../../src/sim/boat.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createBusyLake } from '../living/busyLake.js';
import { birthplaceRows } from '../sim/regions.js';
import { createTessie } from '../sim/tessie.js';
import { createTessiePlay, PLAY, mediumK, turnRate } from '../sim/tessiePlay.js';
import { createTessiePlayer, PASSIVE_LINE, POUNCE_LINE, SURGE_LINES } from '../living/tessiePlayer.js';
import { BOUNTY } from '../sim/tessieBounty.js';
import { NIMBLE_RANKS, RPG_SKILLS_TABLE, createSkills } from '../sim/tessieSkills.js';
import { POUNCE, POUNCE_RANKS, pounceLeap, pounceSlap, leapLined } from '../sim/tessiePounce.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BIRTHPLACES = birthplaceRows(JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')));
const DEG = Math.PI / 180, DT = 1 / 30, deep = () => 40, KN = 0.514444;
const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const ALL = (pounce = 1, nimble = 1) => ({ dash: 1, sonar: 1, lure: 1, nimble, pounce });
const save = (ranks = ALL(), trials = null, xp = 1045) => memStore({ [BOUNTY.key]: JSON.stringify({ _v: BOUNTY.v, xp, ranks, ...(trials ? { trials } : {}) }) });

// her on the real busy lake (10 kn: the boats sail upright enough that only point-blank slaps tip them), far from the Halcyon
function rig({ storage = save(), ms = 10 * KN, at = { x: 2000, z: 2000 }, kayaks = () => null } = {}) {
  const L = createBusyLake({ seed: 1, birthplaces: BIRTHPLACES, depthAt: deep, windAt: steadyWind(ms, 225), tier: 'full', starts: [] });
  const S = { x: 460, z: -50, heading: 0, u: 0, v: 0, yawRate: 0 };
  let t = 0; for (let i = 0; i < 30 / DT; i++) { L.post(S, DT, t, { hour: 13 }); t += DT; }
  const wind = { pattern: null, base: { dirDeg: 225, speedMs: ms }, setLevel() { return 1; }, sample(x, z, tt) { const v = steadyWind(ms, 225)(x, z, tt); return { vx: v.vx, vz: v.vz }; } };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, headless: true });
  const sim = createTessie({ seed: 1, depthAt: deep });
  const plugin = { sim, render: { ready: true }, playing: false, revenge: null, boatFor: null, playDip: 1, playK: 1 };
  const P = createTessiePlayer({ plugin, B, depthAt: deep, headless: true, veil: () => {}, storage, rpg: true, busy: () => L, kayaks, slowBreach: () => false, day: () => '2026-07-04' });
  const bb = { x: B.state.x, z: B.state.z, heading: 0, speed: 0 }, view = { x: at.x, z: at.z + 40, yaw: 0, hHalf: 0.6 };
  sim.ambush(at.x, at.z, 0, 0.2); sim.hunt(false);
  for (let k = 0; k < 6 / DT; k++) sim.step(DT, { playing: true, boat: bb, view });
  P.camera(DT, { pos: [at.x, 3, at.z + 20], target: [at.x, 1, at.z], fov: 55 });
  P.swap.step(DT, { on: true, shown: true, distM: 50 });
  assert.ok(P.become('swap').ok);
  const step = (secs, each = null) => { for (let k = 0; k < Math.round(secs / DT); k++) { const th = P.threat(); L.post(S, DT, t, { hour: 13, others: th ? [th] : [] }); t += DT; sim.step(DT * (plugin.playK ?? 1), { playing: true, boat: bb, view }); P.step(DT); if (each?.() === true) return true; } return false; };
  return { P, L, sim, step, boats: () => [...L.liveBoats] };
}
// a boat d m abeam of her middle (by her back half), its hull along her body, upright
const beside = (b, sim, d, side = 1) => { const c = sim.state.centre, psi = sim.state.nose.psi, q = b.phys.state; q.x = c[0] + Math.cos(psi) * d * side; q.z = c[1] + Math.sin(psi) * d * side; q.heading = psi; q.heel = 0; b.phys.p = 0; };
// a boat d m ahead of her nose, broadside to her
const ahead = (b, sim, d) => { const n = sim.state.nose, q = b.phys.state; q.x = n.x + Math.sin(n.psi) * d; q.z = n.z - Math.cos(n.psi) * d; q.heading = n.psi + Math.PI / 2; };
const park = (P, L, sim) => { for (const b of L.liveBoats) { const q = b.phys.state; if (Math.hypot(q.x - sim.state.nose.x, q.z - sim.state.nose.z) < 120) { q.x += 600; q.z += 600; } } };

test('the rank table: leap 18/22/26/30 m, landing 3/4/5/6 m, slap 8/10/12/14 m, heel 35/38/41/45°, swell 40/48/56/64 m, cooldown 20/17/14/12 s', () => {
  assert.deepEqual(POUNCE_RANKS.slice(1).map((r) => [r.leapM, r.windowM, r.slapM, r.heelDeg, r.ringM, r.everyS]), [[18, 3, 8, 35, 40, 20], [22, 4, 10, 38, 48, 17], [26, 5, 12, 41, 56, 14], [30, 6, 14, 45, 64, 12]]);
  assert.deepEqual(POUNCE_RANKS.slice(1).map((r) => r.besideKnock), [false, false, false, true], 'rank 4: the leap\'s beside-wave knocks a leaning boat');
  assert.equal(POUNCE.liftS, 0.6, 'the tail lifts 0.6 s (the Tail Surge\'s wind-up was 1.2 s)');
  assert.deepEqual(RPG_SKILLS_TABLE.pounce.keys, [], 'no key');
  for (let rank = 1; rank <= 4; rank++) {
    const S = createSkills(RPG_SKILLS_TABLE), every = POUNCE_RANKS[rank].everyS;
    S.rank('pounce', rank); assert.equal(S.press('pounce'), true);
    for (let t = 0; t < every - 0.15; t += 0.1) S.step(0.1);
    assert.equal(S.press('pounce'), false, `rank ${rank}: cooling just before ${every} s`);
    S.step(0.2); assert.equal(S.press('pounce'), true, `rank ${rank}: ready ${every} s after it fired`);
  }
});

test('the pure rules: the leap\'s window (Dash, 10 m to the reach, ±20°, closing 8 m/s, not deep), the slap\'s zone (back half, nose up, never the bite\'s cone), never a kayak or a boat in grace', () => {
  const r1 = POUNCE_RANKS[1], her = { x: 0, z: 0, psi: 0, speed: 19 };   // facing north (−z), dashing
  const boat = (id, x, z, o = {}) => ({ id, kind: 'sail', x, z, heading: Math.PI / 2, u: 3, L: 8.5, B: 3, ...o });
  const o = { dashing: true, nose: 4, water: 40 };
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, o)?.b.id, 'a', '14.5 m to its hull, dead ahead: leaps');
  assert.equal(pounceLeap(her, [boat('a', 0, -10)], r1, o), null, '8.5 m: the bite\'s, not the leap\'s');
  assert.equal(pounceLeap(her, [boat('a', 0, -22)], r1, o), null, '20.5 m: out of rank 1\'s 18 m');
  assert.equal(pounceLeap(her, [boat('a', 0, -22)], POUNCE_RANKS[2], o)?.b.id, 'a', 'rank 2 reaches 22 m');
  assert.equal(pounceLeap(her, [boat('a', 8, -16)], r1, o), null, '27° off her heading: no');
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, { ...o, dashing: false }), null, 'no Dash: no leap');
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, { ...o, dashing: false, sinceDash: 0.3 })?.b.id, 'a', 'within 0.5 s of the Dash\'s end');
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, { ...o, dashing: false, sinceDash: 0.6 }), null);
  assert.equal(pounceLeap({ ...her, speed: 6 }, [boat('a', 0, -16)], r1, o), null, 'closing at 6 m/s: no');
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, { ...o, nose: 11 }), null, 'deeper than 10 m: no');
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, { ...o, water: 5 }), null, 'over 5 m of water: no');
  assert.equal(pounceLeap(her, [boat('k', 0, -16, { kind: 'kayak', L: 3.4, B: 0.85 })], r1, o), null, 'never a kayak');
  assert.equal(pounceLeap(her, [boat('a', 0, -16)], r1, { ...o, grace: () => true }), null, 'never a boat in its grace');
  assert.equal(leapLined(her, [boat('a', 0, -16)], r1, { nose: 4, water: 40 })?.b.id, 'a', 'the cue reads the same window (no Dash needed)');
  // the slap: her back half from (0, 9.5) to (0, 19) (her nose at the origin), a boat beside it
  const back = [[0, 9.5], [0, 12], [0, 15], [0, 19]], side = (x, z = 13) => ({ id: 's', kind: 'sail', x, z, heading: 0, L: 8.5, B: 3 });
  const so = { nose: 1, her };
  assert.equal(pounceSlap(back, [side(9)], r1, so)?.b.id, 's', '7.5 m off her back half: slaps');
  assert.equal(pounceSlap(back, [side(11)], r1, so), null, '9.5 m: out of rank 1\'s 8 m');
  assert.equal(pounceSlap(back, [side(11)], POUNCE_RANKS[2], so)?.b.id, 's', 'rank 2 reaches 10 m');
  assert.equal(pounceSlap(back, [side(9)], r1, { ...so, nose: 4 }), null, 'her nose 4 m down: no slap');
  assert.equal(pounceSlap(back, [{ id: 'm', kind: 'sail', x: 0, z: -5, heading: Math.PI / 2, L: 8.5, B: 3 }, side(9)], r1, so)?.b.id, 's', 'the boat in front of her mouth is the bite\'s; the one by her tail is slapped');
  assert.equal(pounceSlap(back, [{ id: 'm', kind: 'sail', x: 0, z: 2, heading: Math.PI / 2, L: 8.5, B: 3 }], r1, so)?.b.id, 'm', 'behind her nose (not in the bite\'s cone): slapped');
  assert.equal(pounceSlap(back, [{ id: 'm', kind: 'sail', x: 0, z: -4, heading: Math.PI / 2, L: 8.5, B: 3 }], r1, { ...so, her: { x: 0, z: 0, psi: 0 } }), null, 'only a boat in front of her mouth: never Pounce\'s');
  assert.equal(pounceSlap(back, [{ ...side(4), kind: 'kayak', L: 3.4, B: 0.85 }], r1, so), null, 'never a kayak');
});

test('as her: a Dash at a boat ahead leaps by itself and lands across it within the window (a knockdown, scored); a free try spent only then; then the cooldown', () => {
  const r = rig({ storage: save({ dash: 1, sonar: 1, lure: 1, nimble: 0, pounce: 0 }, null, 1045) });   // Pounce locked: its 5 free tries
  r.step(0.5); park(r.P, r.L, r.sim);
  const b = r.boats()[0];
  ahead(b, r.sim, 18.5); r.step(DT);
  assert.equal(r.P.stats().rpg.cue, b.id, 'a leap lined up: the corners\' cue on it');
  assert.equal(r.P.bounty.state().trials.pounce, 5);
  assert.equal(r.P.pressSlot('dash'), 'fire');
  r.step(0.1);
  r.step(5, () => !!r.P.stats().log.leap?.fall);
  const lp = r.P.stats().log.leap;
  assert.ok(lp && lp.target === b.id && lp.d <= 18 + 4.25 + 1.5, `the leap fired at it (${JSON.stringify(lp)})`);
  assert.ok(lp.fall?.ok, `it landed within the window and knocked it down (${JSON.stringify(lp.fall)})`);
  assert.equal(r.P.bounty.state().byType.sail.wrecked, 1, 'scored');
  assert.equal(r.P.bounty.state().trials.pounce, 4, 'one free try spent: it fired on a boat');
  assert.ok(r.P.stats().tipsWant.includes(POUNCE_LINE.kind) || r.P.stats().log.tips.includes(POUNCE_LINE.kind), 'the first time: "Dash at a boat and she pounces."');
  const ph = r.P.stats().rpg.pounce.phase;
  assert.ok(ph === 'active' || ph === 'cool', `the slot runs amber, then cools (${ph})`);
  r.step(POUNCE_RANKS[1].everyS - (lp.fall.at - lp.at) - 1);
  assert.notEqual(r.P.stats().rpg.pounce.phase, 'ready', 'still cooling');
  r.step(1.5); assert.equal(r.P.stats().rpg.pounce.phase, 'ready', `ready ${POUNCE_RANKS[1].everyS} s after it fired`);
});

test('the leap reaches its rank: rank 4 lands across a boat 30 m ahead (from the surface and from 6 m down)', () => {
  for (const nose of [0, 6]) {
    const r = rig({ storage: save(ALL(4)) });
    if (nose) r.P.pin({ nose }); r.step(nose ? 4 : 0.5); r.P.pin(null); park(r.P, r.L, r.sim);
    const b = r.boats()[0]; ahead(b, r.sim, 32); b.phys.state.u = 0;
    r.P.pressSlot('dash'); r.step(6);
    const lp = r.P.stats().log.leap;
    assert.ok(lp && lp.d > 28 && lp.fall?.ok, `from ${nose} m: the leap from ${lp?.d} m lands across it (${JSON.stringify(lp?.fall)})`);
  }
});

test('as her (10 kn): a boat upright 4 m off her back half is slapped over; one 6.5 m off only heels and the line says why; the slap\'s tail lifts 0.6 s', () => {
  const near = rig();
  near.step(0.5); park(near.P, near.L, near.sim);
  const b = near.boats()[0];
  beside(b, near.sim, 4); near.step(DT);
  assert.equal(near.P.stats().log.pounce?.move, 'slap', `it fired itself (${JSON.stringify(near.P.stats().log.pounce)})`);
  assert.equal(near.P.stats().rpg.slapFx.phase, 'lift');
  near.step(0.5); assert.equal(near.P.stats().rpg.slapFx.phase, 'lift', 'the tail still up at 0.5 s');
  near.step(2.5);
  const sl = near.P.stats().log.slap.slap;
  assert.ok(sl && Math.abs(sl.at - near.P.stats().log.slap.at - POUNCE.liftS) < 0.05, `the slap 0.6 s after the lift (${JSON.stringify(near.P.stats().log.slap)})`);
  assert.deepEqual(sl.over, [b.id], 'over'); assert.equal(near.P.bounty.state().byType.sail.wrecked, 1);
  const far = rig();
  far.step(0.5); park(far.P, far.L, far.sim);
  const c = far.boats()[0];
  beside(c, far.sim, 6.5); far.step(DT);
  assert.equal(far.P.stats().log.pounce?.move, 'slap');
  far.step(3);
  const fs = far.P.stats().log.slap.slap;
  assert.equal(fs.knock, null, 'it only heels'); assert.ok(fs.heels.some((h) => h.id === c.id));
  assert.ok(far.P.stats().tipsWant.includes(SURGE_LINES.upright.kind), '"It only heeled. …" once');
});

test('fair: never from deep, never on a kayak, never twice within its cooldown, nothing while swimming clear; pressing 4 or 5 does nothing but its one line', () => {
  const r = rig();
  r.step(0.5); park(r.P, r.L, r.sim);
  const b = r.boats()[0];
  r.P.pin({ nose: 6 }); r.step(4);
  assert.ok(r.P.stats().ctl.nose > 4, `she is down (${r.P.stats().ctl.nose.toFixed(1)} m)`);
  beside(b, r.sim, 4); r.step(0.5);
  assert.equal(r.P.stats().log.pounce, undefined, 'her nose under 3 m: no slap');
  r.P.pin(null); r.P.pin({ nose: 0 }); r.step(5);
  beside(b, r.sim, 4); r.step(DT);
  assert.equal(r.P.stats().log.pounce?.move, 'slap', 'back at the surface: it fires');
  const at = r.P.stats().log.pounce.at;
  r.step(4); beside(b, r.sim, 5); r.step(2);
  assert.equal(r.P.stats().log.pounce.at, at, 'one Pounce, then its cooldown');
  // pressing a passive's slot: nothing happens but one line, once
  assert.equal(r.P.pressSlot('nimble'), 'idle'); assert.equal(r.P.pressSlot('pounce'), 'idle');
  assert.ok(r.P.stats().tipsWant.includes(PASSIVE_LINE.kind));
  assert.equal(PASSIVE_LINE.nimble, 'Nimble is always on: she turns tighter.');
});

test('Nimble: her turning circle by rank (under the water at cruise 12.6 → 11.0 → 9.7 → 8.7 → 7.9 m), a quicker pick-up, the tile lit while she turns tighter than her base', () => {
  const M = mediumK(PLAY.blend[1] + 1);   // under the water
  const want = [12.6, 11.0, 9.7, 8.7, 7.9];
  for (let rank = 0; rank <= 4; rank++) {
    const k = rank ? NIMBLE_RANKS[rank].turnK : 1, R = M.cruise / (turnRate(M, M.cruise) * k);
    assert.ok(Math.abs(R - want[rank]) < 0.06, `rank ${rank}: ${R.toFixed(2)} m`);
  }
  assert.deepEqual(NIMBLE_RANKS.slice(1).map((r) => [r.turnK, r.accK]), [[1.15, 1.1], [1.3, 1.2], [1.45, 1.3], [1.6, 1.4]]);
  // the controller: a hard left turn held 6 s under the water; the track's radius from three points on the circle
  const circle = (rank) => {
    const sim = createTessie({ seed: 3, depthAt: deep }), C = createTessiePlay({ sim, depthAt: deep });
    C.begin({ x: 0, z: 0, heading: 0 }); C.nimble(rank ? NIMBLE_RANKS[rank] : null);
    for (let i = 0; i < 60; i++) { sim.step(DT, { playing: true }); C.step(DT, {}); }
    const pts = [], tight = [];
    for (let i = 0; i < 14 / DT; i++) {
      const n = sim.state.nose, sink = C.state.nose < 5, turning = i >= 5 / DT;
      sim.step(DT, { playing: true });
      // W to cruise, then held hard left: the way re-read from her heading every step (the key alternates between two octants)
      C.step(DT, { move: turning ? (i % 2 ? [-1, 0] : [-1, 0.2]) : [0, 1], camYaw: turning ? n.psi : 0, sink });
      if (i > 8 / DT && i % 6 === 0) pts.push([sim.state.nose.x, sim.state.nose.z]);
      tight.push(!!C.state.tight);
    }
    // the radius from the points' spread about their centroid
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    return { R: pts.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cz), 0) / pts.length, tight: tight.some(Boolean) };
  };
  const r0 = circle(0), r4 = circle(4);
  assert.ok(r4.R < r0.R * 0.8, `rank 4 turns tighter (${r0.R.toFixed(1)} m → ${r4.R.toFixed(1)} m)`);
  assert.equal(r0.tight, false, 'no Nimble: never lit'); assert.equal(r4.tight, true, 'Nimble at work: the tile lit');
  // the pick-up: from a drift to 10 m/s under the water, sooner with Nimble
  const pickup = (rank) => {
    const sim = createTessie({ seed: 3, depthAt: deep }), C = createTessiePlay({ sim, depthAt: deep });
    C.begin({ x: 0, z: 0, heading: 0 }); C.nimble(rank ? NIMBLE_RANKS[rank] : null);
    for (let i = 0; i < 60; i++) { sim.step(DT, { playing: true }); C.step(DT, {}); }
    for (let i = 0; i < 3 / DT; i++) { sim.step(DT, { playing: true }); C.step(DT, { sink: C.state.nose < 5 }); }
    for (let i = 0; i < 6 / DT; i++) { sim.step(DT, { playing: true }); C.step(DT, { move: [0, 1], sink: C.state.nose < 5 }); if (sim.state.nose.speed >= 9) return i * DT; }
    return Infinity;
  };
  assert.ok(pickup(4) < pickup(0), `quicker to 9 m/s (${pickup(0).toFixed(2)} s → ${pickup(4).toFixed(2)} s)`);
});
