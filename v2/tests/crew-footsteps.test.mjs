// The crew crosses the cockpit on planned footsteps (v2/render/boat/crewSteps.js, crew.js PACE, PELVIS, STEP): the feet first, the
// pelvis carried between them. Read from the posed figure (tests/helpers/crew-walk-probe.mjs: the joints as the skin is drawn),
// through a tack from each side, a tack under more heel, a cross from seat to seat and a trip to the far winch and back. Every
// frame she is on her feet: the pelvis at most 0.25 m ahead of the planted foot along her way; a swinging leg's knee bent 20° or
// more (never a straight leg reaching for the sole); never both knees straight; never the pelvis the front-most point of her; the
// torso within 22° of the world's up. A planted ankle stays within 2 cm of where it was set down. A crossing takes 3.5 s or
// less, in at most 6 steps at a walking cadence, and every foot is set down on clear sole (not in the wheel's box, not under a seat).
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, tack, measure, line } from './helpers/crew-walk-probe.mjs';
import { footClear, planSteps, routeOf, STEPS } from '../render/boat/crewSteps.js';

const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const coil = (dir) => (t) => ({ heel: 0, pitch: 0, boom: 0.3 * dir, rudder: 0, jibSheet: 0.4, furl: 1, dock: { docked: t <= 3, side: dir, motoring: true } });
const trim = (dir) => (t) => ({ heel: 0.15 * dir, pitch: 0, boom: 0.4 * dir, rudder: 0, sheet: 0.5 - 0.12 * clamp(t - 2, 0, 5) });
const SCENES = { 'a tack': [tack, 12], 'a tack at 20° of heel': [(d) => tack(d, 20), 12], 'seat to seat': [coil, 7.5], 'the far winch and back': [trim, 18] };

test('crossing on planned footsteps: the pelvis over the feet, bent swing legs, planted feet still, 3.5 s or less, clear sole', () => {
  for (const [name, [f, T]] of Object.entries(SCENES)) for (const dir of [1, -1]) {
    const F = run(f(dir), T), r = measure(F, (m) => m.cross), tag = `${name} from ${dir > 0 ? 'port' : 'starboard'}`;
    console.log(`${tag}: ${line(r)}`);
    assert.ok(r.moves.length >= 1 && r.n > 30, `${tag}: she crossed (${r.n} frames on her feet)`);
    assert.ok(r.lead <= 0.25, `${tag}: the pelvis ${r.lead.toFixed(2)} m ahead of the planted foot at ${r.leadAt?.toFixed(2)} s`);
    assert.ok(r.swingKnee <= 160, `${tag}: a swinging leg's knee at ${r.swingKnee.toFixed(0)}° at ${r.swingAt?.toFixed(2)} s (straight)`);
    assert.equal(r.straight, 0, `${tag}: ${r.straight} frames with both knees straight`);
    assert.equal(r.tummy, 0, `${tag}: ${r.tummy} frames with the pelvis the front-most point`);
    assert.ok(r.tilt <= 22, `${tag}: the torso ${r.tilt.toFixed(0)}° off the world's up`);
    assert.ok(r.slide < 0.02, `${tag}: a planted foot moved ${(r.slide * 100).toFixed(1)} cm (at ${r.slideAt?.toFixed(2)} s)`);
    for (const m of r.moves) {
      const s = m.t1 - m.t0;
      assert.ok(s <= 3.5, `${tag}: ${m.id} took ${s.toFixed(2)} s`);
      assert.ok(m.steps >= 3 && m.steps <= 6, `${tag}: ${m.id} in ${m.steps} steps`);
      assert.ok(m.steps / s <= 2.2, `${tag}: ${m.id} at ${(m.steps / s).toFixed(2)} steps a second (fast legs)`);
    }
    for (const [x, z, t] of r.planted) assert.ok(footClear(x, z, 0.03), `${tag}: a foot set down at ${x.toFixed(2)}, ${z.toFixed(2)} (${t.toFixed(2)} s): not clear sole`);
  }
});

test('the step plan: the wheel\'s box and the seats are not sole; steps within a person\'s reach, never crossing the legs, onto the new stance', () => {
  assert.equal(footClear(0, 2.0), true, 'the sole forward of the wheel');
  assert.equal(footClear(0, 2.5), false, 'the wheel\'s pedestal'); assert.equal(footClear(0.2, 2.95), false, 'the helmsman\'s place');
  assert.equal(footClear(0.9, 1.9), false, 'under the side seat'); assert.equal(footClear(0.82, 2.65), true, 'the winch stance');
  const BOW = -Math.PI / 2, mid = (P) => [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2];
  const rail = (s) => (s < 0 ? [[-0.52, 1.87], [-0.52, 2.13]] : [[0.52, 2.13], [0.52, 1.87]]), winch = (s) => [[s * 0.82 - 0.11, 2.65], [s * 0.82 + 0.11, 2.65]];
  for (const s of [1, -1]) for (const [name, A, B, yawW, yawB, most] of [['seat to seat', rail(s), rail(-s), BOW, s > 0 ? 0 : Math.PI, 4], ['winch to the far seat', winch(s), rail(-s), BOW, s > 0 ? 0 : Math.PI, 6]]) {
    const lead = s > 0 ? 0 : 1, P = planSteps({ A, B, yawW, yawB, route: routeOf(mid(A), mid(B)), lead }), pos = [[...A[0]], [...A[1]]];
    assert.ok(P.length >= 3 && P.length <= most, `${name} ${s}: ${P.length} steps`);
    for (const q of P) {
      const o = pos[1 - q.f], dx = q.x - o[0], dz = q.z - o[1];
      assert.ok(footClear(q.x, q.z), `${name} ${s}: a step onto ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
      assert.ok(Math.hypot(dx / STEPS.sepMax, dz / STEPS.sepFwd) <= STEPS.lastK + 0.05, `${name} ${s}: a step ${Math.hypot(dx, dz).toFixed(2)} m from the other foot`);   // (facing the bow: x to her side, z ahead)
      if (!q.last) assert.ok(dx * (q.f === 1 ? 1 : -1) >= STEPS.minGap - 1e-6, `${name} ${s}: the legs crossed`);
      pos[q.f] = [q.x, q.z];
    }
    for (const g of [0, 1]) assert.ok(Math.hypot(pos[g][0] - B[g][0], pos[g][1] - B[g][1]) < 1e-9, `${name} ${s}: foot ${g} ends on the new stance`);
  }
});
