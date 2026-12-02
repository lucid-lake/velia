// The crew moves as a person does (v2/render/boat/crew.js GAIT, PELVIS, CREW_RULES): when she walks the pelvis is carried between
// her feet, nearer the one that bears her weight than the one in the air, never still under a step, at a careful cadence; and she crosses the
// cockpit only when a sailor would: a tack under sail, not the bow swinging through the wind under engine with the jib furled.
// Her weight balances the boat: the more the heel, the further to windward her hips. Read from the rig's targets (the hips and
// the ankles the figure is posed to), in the HULL frame (x starboard, z aft).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatCrew, CREW_RULES, crewMayCross, HALCYON } from '../render/boat/crew.js';
import { CREW_ENGINE_SEAT } from '../sim/crewWeight.js';

const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const sole = HALCYON.sole + 0.085, H = 1 / 60;
// a tack under sail (the bow through the wind at t 2-3.6 s), and the same swing of the bow under engine, the jib furled
const tack = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0, jibSheet: 0.4, aws: 6, awa: -sw * 40 * DEG }; };
const engine = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 1 * DEG * sw, pitch: 0, boom: 0.05 * sw, rudder: 0.2, furl: 1, aws: 5, awa: -sw * 60 * DEG, dock: { docked: false, side: 0, motoring: true } }; };
function run(f, T) {
  const C = createBoatCrew({ idle: false }), F = [];
  for (let t = 0; t < T; t += H) { C.step(H, f(t)); const X = C.targets('crew', 1), mv = C.state.mv; F.push({ t, mv, u: mv?.u ?? -1, side: C.state.at.s, shift: [...C.state.gait.shift], hip: [...X.hip], feet: X.feet.map((p) => [...p]) }); }
  return F;
}
const crossings = (F) => new Set(F.filter((x) => x.mv?.cross).map((x) => x.mv)).size;

test('the rule table: a row for each situation; under engine with the jib furled no reason to cross but the lines while tied up', () => {
  for (const r of ['tack', 'prep', 'trim', 'hike', 'lines', 'engine', 'balance']) assert.ok(CREW_RULES.some((x) => x.reason === r), `a row for ${r}`);
  const furled = { furled: true, docked: false }, sail = { furled: false, docked: false };
  for (const r of ['tack', 'prep', 'trim', 'balance', 'hike']) assert.equal(crewMayCross(r, furled), false, `${r} under engine`);
  assert.equal(crewMayCross('tack', sail), true); assert.equal(crewMayCross('trim', sail), true);
  assert.equal(crewMayCross('balance', sail), false, 'a balance change is a weight shift, not a crossing');
  assert.equal(crewMayCross('lines', { furled: true, docked: true }), true); assert.equal(crewMayCross('lines', furled), false, 'under way: the coil on her own side');
});

test('under engine, the jib furled: the bow through the wind moves her nowhere; under sail a tack is one crossing', () => {
  for (const dir of [1, -1]) {
    const E = run(engine(dir), 12), s0 = E[120].side;
    assert.equal(crossings(E), 0, `${dir}: under engine she crossed`);
    assert.ok(E.slice(120).every((x) => x.side === s0), `${dir}: under engine she changed sides`);
    const S = run(tack(dir), 12);
    assert.equal(crossings(S), 1, `${dir}: a tack is one crossing (${crossings(S)})`);
    assert.notEqual(S.at(-1).side, S[120].side, `${dir}: she ends on the new windward side`);
  }
});

test('the gait: the pelvis over the stance foot through a step, moving with each step, at a walking cadence', () => {
  for (const dir of [1, -1]) {
    const F = run(tack(dir), 12), lifted = (p) => p[1] > sole + 0.025;
    let mid = 0, over = 0, far = 0, lifts = [], from = [null, null], t0 = null, t1 = 0;
    for (let i = 1; i < F.length; i++) {
      const x = F[i], p = F[i - 1]; if (!x.mv?.cross) continue;
      t0 ??= x.t; t1 = x.t;
      for (let f = 0; f < 2; f++) if (x.feet[f][1] > sole + 1e-4 && !(p.feet[f][1] > sole + 1e-4)) { from[f] = p.feet[f]; lifts.push(i); }
      const sw = [lifted(x.feet[0]), lifted(x.feet[1])];
      if (!(Math.abs(x.hip[0]) < 0.72 || x.hip[1] - HALCYON.sole >= 0.78)) continue;   // (on her feet, walking (upright, or crouched to the holds under heel): rising off and sitting onto a seat it bears her)
      if (sw[0] === sw[1]) continue;
      const w = sw[0] ? 0 : 1, s = 1 - w, dS = Math.hypot(x.hip[0] - x.feet[s][0], x.hip[2] - x.feet[s][2]), dW = Math.hypot(x.hip[0] - x.feet[w][0], x.hip[2] - x.feet[w][2]);
      const o = dW - dS;   // the pelvis nearer the stance foot than the one in the air: + over the stance foot's side
      mid++; if (o > -0.02) over++; far = Math.max(far, dS);
    }
    const share = over / mid, rate = lifts.length / (t1 - t0);
    let still = 0;
    for (let k = 0; k + 1 < lifts.length; k++) {   // the pelvis's path (not its net move: a side step sways it there and back) from a lift to the next
      if (!(Math.abs(F[lifts[k]].hip[0]) < 0.72 || F[lifts[k]].hip[1] - HALCYON.sole >= 0.75)) continue;   // (standing: on the seat it bears her)
      let path = 0; for (let i = lifts[k] + 1; i <= lifts[k + 1]; i++) path += Math.hypot(F[i].hip[0] - F[i - 1].hip[0], F[i].hip[2] - F[i - 1].hip[2]);
      if (path < 0.03) still++;
    }
    console.log(`${dir}: the pelvis on the stance foot's side in ${(100 * share).toFixed(0)}% of ${mid} single-support frames, at most ${far.toFixed(2)} m from it; ${lifts.length} steps in ${(t1 - t0).toFixed(1)} s (${rate.toFixed(2)}/s); steps with the pelvis still ${still}`);
    assert.ok(share >= 0.75, `${dir}: the pelvis on the stance foot's side in only ${(100 * share).toFixed(0)}% of the single-support frames`);
    assert.ok(far <= 0.36, `${dir}: the pelvis ${far.toFixed(2)} m from the foot that bears her (a foot lifted before the weight was near the other)`);
    assert.ok(rate <= 2.5, `${dir}: ${rate.toFixed(2)} steps a second (fast legs)`);
    assert.equal(still, 0, `${dir}: ${still} steps under a pelvis that did not move`);
  }
});

test('her weight balances the boat: the more the heel, the further to windward her hips (feet planted)', () => {
  const at = (deg) => { const C = createBoatCrew({ idle: false }); let X = null; for (let t = 0; t < 8; t += H) { C.step(H, { heel: deg * DEG, pitch: 0, boom: 0.42, rudder: 0, jibSheet: 0.4, aws: 7, awa: -40 * DEG }); X = C.targets('crew', 1); } return { out: -X.hip[0], side: C.state.at.s, mv: C.state.mv }; };
  const r = [3, 8, 14, 20].map(at);
  for (const x of r) { assert.equal(x.side, -1, 'on the windward (port) seat'); assert.equal(x.mv, null, 'no step across to balance'); }
  console.log(`hips outboard of the centreline: ${r.map((x) => x.out.toFixed(3)).join(', ')} m at 3, 8, 14, 20° of heel`);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].out > r[i - 1].out + 0.005, `more heel, further out (${r[i - 1].out.toFixed(3)} → ${r[i].out.toFixed(3)} m)`);
});

test('under engine, the jib furled: she sits on the engine seat the sim counts her weight on, facing aft; sails set, back to windward', () => {
  const C = createBoatCrew({ idle: false }); for (let t = 0; t < 8; t += H) C.step(H, engine(1)(0));
  let X = C.targets('crew', 1);
  assert.equal(C.state.at.k, 'centre');
  assert.ok(Math.abs(X.hip[0] - CREW_ENGINE_SEAT.x) < 0.05 && Math.abs(X.hip[2] - CREW_ENGINE_SEAT.z) < 0.05, `on the seat (${X.hip[0].toFixed(2)}, ${X.hip[2].toFixed(2)})`);
  assert.ok(Math.atan2(-X.across[0], X.across[2]) > 1.2, 'facing aft');
  // she walked there from a seat (the lines let go) and goes back to the windward rail once the jib is set
  for (let t = 0; t < 8; t += H) C.step(H, tack(1)(0));
  assert.equal(C.state.at.k, 'rail'); assert.equal(C.state.at.s, -1, 'the windward (port) rail');
});
