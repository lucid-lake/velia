// The Breach engine (v2/sim/tessieBreach.js and the controller's run and arc, v2/sim/tessiePlay.js): skills v2's Pounce leap reuses
// its arc, its landing and its beside-wave (the held Breach skill retired; Pounce's own tests: v2/tests/tessie-pounce.test.mjs). Her fall
// within the landing window knocks the boat down; beside it a wave heels it to 35° (rank 4: one heeled past 12° goes over); never on a
// kayak (4 m off); her play clock 0.5x for 0.8 s about the apex (never under ?slowbreach=0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessie } from '../sim/tessie.js';
import { createTessiePlay } from '../sim/tessiePlay.js';
import { BREACH, BREACH_RANKS, ARC_S, ARC_FALL_S, APEX_S, breachTarget, breachSlowK, breachLanding, breachBeside, footDist } from '../sim/tessieBreach.js';
import { SURGE } from '../sim/tessieSurge.js';
import { parseV2Flags } from '../engine/flags.js';

const DEG = Math.PI / 180, DT = 1 / 30;

test('the engine\'s table (Pounce\'s leap reuses its arc and landing; v2/tests/tessie-pounce.test.mjs): landing window 3/4/5/6 m, 30 m spook from rank 3, the beside knock at rank 4', () => {
  assert.deepEqual(BREACH_RANKS.slice(1).map((r) => [r.everyS, r.windowM, r.spookM, r.besideKnock]), [[60, 3, 20, false], [52, 4, 20, false], [45, 5, 30, false], [40, 6, 30, true]]);
  assert.equal(ARC_S, 1.6, 'a 1.6 s arc');
  assert.ok(Math.abs(BREACH.slow.k - 0.5) < 1e-9 && Math.abs(BREACH.slow.s - 0.8) < 1e-9);
  assert.equal(parseV2Flags('?slowbreach=0').slowbreach, false, 'the flag row: ?slowbreach=0 turns the slow clock off');
  assert.equal(parseV2Flags('').slowbreach, true);
});

test('the pure rules: the target in the cone, the lock first, HIDDEN over shallow water, the slow clock, 4 m off a kayak, the beside wave', () => {
  const her = { x: 0, z: 0, psi: 0 };   // facing north (−z)
  const list = [
    { id: 'a', kind: 'sail', x: 0, z: -50, heading: 0 },
    { id: 'b', kind: 'sail', x: 20, z: -30, heading: 0 },   // 33.7° off: in the cone
    { id: 'c', kind: 'sail', x: 30, z: -20, heading: 0 },   // 56° off: out
    { id: 'd', kind: 'sail', x: 0, z: -70, heading: 0 },    // 70 m: out
    { id: 's', kind: 'sup', x: 1, z: -10, heading: 0 },
  ];
  assert.equal(breachTarget(her, list)?.id, 'b', 'the nearest in the ±35° cone within 60 m (never a paddleboard)');
  assert.equal(breachTarget(her, list, { lockId: 'a' })?.id, 'a', 'the locked one first');
  assert.equal(breachTarget(her, list, { lockId: 'c' })?.id, 'b', 'a lock outside the cone does not count');
  assert.equal(breachTarget(her, [{ id: 'k', kind: 'kayak', x: 0, z: -30 }])?.id, 'k', 'she may run at a kayak (and lands off it)');
  const shallow = (x, z) => (z < -40 ? 12 : 40);
  assert.equal(breachTarget(her, list, { lockId: 'a', hidden: true, depthAt: shallow })?.id, 'b', 'from HIDDEN: never a boat over water under 20 m');
  assert.equal(breachTarget(her, list, { lockId: 'a', hidden: false, depthAt: shallow })?.id, 'a', 'not hidden: the shallow one is fair');
  assert.equal(breachTarget(her, [list[0]], { hidden: true, depthAt: () => 19.9 }), null);
  // the slow clock: 0.5 only within ±0.2 s of her clock about the apex (0.8 s real), never in a race, never under ?slowbreach=0
  const L = (t, o = {}) => ({ kind: 'skill', phase: 'breach', t, ...o });
  assert.equal(breachSlowK(L(APEX_S)), 0.5); assert.equal(breachSlowK(L(APEX_S + 0.19)), 0.5); assert.equal(breachSlowK(L(APEX_S - 0.25)), 1);
  assert.equal(breachSlowK(L(APEX_S), { race: true }), 1, 'never in a race'); assert.equal(breachSlowK(L(APEX_S), { off: true }), 1, '?slowbreach=0');
  assert.equal(breachSlowK(L(APEX_S, { kind: 'free' })), 1, 'the free breach keeps her clock'); assert.equal(breachSlowK(L(APEX_S, { phase: 'run' })), 1);
  // 4 m off a kayak: a fall on it moves aside until its footprint keeps 4 m off the hull
  const kay = { id: 'k', kind: 'kayak', x: 0, z: -5, heading: Math.PI / 2, L: 3.4, B: 0.85 };
  const f = breachLanding({ x: 0, z: -3, psi: 0 }, [kay]);
  assert.ok(f.moved > 0 && footDist(f, kay) >= BREACH.kayakOffM - 1e-6, `moved ${f.moved.toFixed(2)} m, ${footDist(f, kay).toFixed(2)} m off`);
  assert.equal(breachLanding({ x: 30, z: 0, psi: 0 }, [kay]).moved, 0, 'clear already: untouched');
  // beside: a boat whose hull is outside the window but within BREACH.besideM heels to 35° away from her; rank 4 knocks one past 12°
  const boat = (heelDeg) => ({ id: 'z', kind: 'sail', x: 10, z: -4.5, heading: 0, L: 8.5, B: 3, heelDeg });
  const fall = { x: 0, z: 0, psi: 0 };   // her footprint along x = 0: the hull 8.5 m off
  const b1 = breachBeside(fall, [boat(5)], BREACH_RANKS[1]);
  assert.ok(b1 && b1.heelDeg === 35 && !b1.knock && b1.side === 1, `heels away from her (she lies to its port side): ${JSON.stringify(b1)}`);
  assert.equal(breachBeside(fall, [boat(15)], BREACH_RANKS[3]).knock, false, 'rank 3: a leaning boat only heels');
  const b4 = breachBeside(fall, [boat(-15)], BREACH_RANKS[4]);
  assert.ok(b4.knock && b4.side === -1, 'rank 4: past 12° it goes over, the way it leans');
  assert.equal(breachBeside(fall, [boat(SURGE.overDeg - 1)], BREACH_RANKS[4]).knock, false, 'under 12°: a heel only');
  assert.equal(breachBeside(fall, [{ ...boat(0), x: 20 }], BREACH_RANKS[1]), null, 'farther than BREACH.besideM: nothing');
  assert.equal(breachBeside({ x: 7, z: 0, psi: 0 }, [boat(0)], BREACH_RANKS[4]), null, 'inside the window it is a hit, not a beside');
});

test('the controller: from 60 m she runs at 6 m, climbs and lands across a moving boat within 3 m (the tightest window), whatever its way', () => {
  for (const [hd, u, a] of [[Math.PI / 2, 3, 0], [0, 3.5, 0], [Math.PI, 4, 0], [Math.PI / 2, 4.5, 20], [-Math.PI / 4, 3, -25]]) {
    const depthAt = () => 40, sim = createTessie({ seed: 3, depthAt }), C = createTessiePlay({ sim, depthAt });
    C.begin({ x: 0, z: 0, heading: 0 });
    for (let i = 0; i < 60; i++) { sim.step(DT, { playing: true }); C.step(DT, {}); }
    const n = sim.state.nose;
    const boat = { id: 'b', kind: 'sail', x: n.x + Math.sin(n.psi + a * DEG) * 60, z: n.z - Math.cos(n.psi + a * DEG) * 60, heading: hd, u, L: 8.5, B: 3 };
    assert.equal(C.skillBreach(boat), true);
    let fall = null, deepest = 0, launch = null, slowS = 0;
    for (let i = 0; i < 15 / DT && !fall; i++) {
      boat.x += Math.sin(hd) * u * DT; boat.z -= Math.cos(hd) * u * DT;
      const k = breachSlowK(C.state.lunge); if (k < 1) slowS += DT;
      sim.step(DT * k, { playing: true }); C.step(DT * k, {}, { track: boat });
      if (C.state.lunge?.phase === 'run') deepest = Math.max(deepest, C.state.nose);
      for (const e of C.events) { if (e.type === 'fall') fall = e; if (e.type === 'launch') launch = e; }
    }
    assert.ok(deepest > 5.5 && deepest < 6.5, `the run at about 6 m (${deepest.toFixed(2)})`);
    assert.ok(launch && fall && fall.skill, 'launched and fell');
    assert.ok(footDist(fall, boat) <= BREACH_RANKS[1].windowM, `heading ${(hd / DEG).toFixed(0)}°, ${u} m/s, ${a}° off: ${footDist(fall, boat).toFixed(2)} m from the hull`);
    assert.ok(Math.abs(slowS - BREACH.slow.s) <= 2 * DT + 1e-9, `0.5x for 0.8 s real (${slowS.toFixed(3)} s)`);
  }
});
