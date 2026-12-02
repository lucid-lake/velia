// The crew crosses the cockpit on planned footsteps (v2/render/boat/crewSteps.js, crew.js PACE, PELVIS, STEP): the feet first, the
// pelvis carried between them. Read from the posed figure (tests/helpers/crew-walk-probe.mjs: the joints as the skin is drawn),
// through a tack from each side, a tack under more heel, a cross from seat to seat and a trip to the far winch and back. Every
// frame she is on her feet: the pelvis at most 0.20 m ahead of the planted foot along her way, and on one foot at most 0.20 m from
// that foot any way (the weight goes over the new foot before the old one lifts, at the lift too); a swinging leg's knee bent 20° or
// more (never a straight leg reaching for the sole); never both knees straight; never the pelvis the front-most point of her; the
// torso within 22° of the world's up. A planted ankle stays within 2 cm of where it was set down. A crossing takes 3.5 s or
// less, in at most 6 steps at a walking cadence, and every foot is set down on clear sole (not in the wheel's box, not under a seat).
// Under heel (a tack at 14° and at 20°, either way) a hand is on a hold (render/boat/crewHolds.js: the winch, the coaming, a seat's
// edge, the pedestal guard, the binnacle) in 80 % or more of the crossing's frames, the arm no longer than hers; no hand (the wrist,
// the fingers) inside the boat (the sole, a seat, the coaming, a winch's drum, the binnacle, the guard's instruments, the wheel's rim).
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, tack, measure, line } from './helpers/crew-walk-probe.mjs';
import { footClear, planSteps, routeOf, STEPS, FLOOR } from '../render/boat/crewSteps.js';
import { holdAt, WHEEL } from '../render/boat/crewHolds.js';

const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const coil = (dir) => (t) => ({ heel: 0, pitch: 0, boom: 0.3 * dir, rudder: 0, jibSheet: 0.4, furl: 1, dock: { docked: t <= 3, side: dir, motoring: true } });
const trim = (dir) => (t) => ({ heel: 0.15 * dir, pitch: 0, boom: 0.4 * dir, rudder: 0, sheet: 0.5 - 0.12 * clamp(t - 2, 0, 5) });
const SCENES = { 'a tack': [tack, 12], 'a tack at 20° of heel': [(d) => tack(d, 20), 12], 'seat to seat': [coil, 7.5], 'the far winch and back': [trim, 18] };

test('crossing on planned footsteps: the pelvis over the feet, bent swing legs, planted feet still, 3.5 s or less, clear sole', () => {
  for (const [name, [f, T]] of Object.entries(SCENES)) for (const dir of [1, -1]) {
    const F = run(f(dir), T), r = measure(F, (m) => m.cross), tag = `${name} from ${dir > 0 ? 'port' : 'starboard'}`;
    console.log(`${tag}: ${line(r)}`);
    assert.ok(r.moves.length >= 1 && r.n > 30, `${tag}: she crossed (${r.n} frames on her feet)`);
    assert.ok(r.lead <= 0.2, `${tag}: the pelvis ${r.lead.toFixed(2)} m ahead of the planted foot at ${r.leadAt?.toFixed(2)} s`);
    assert.ok(r.sup <= 0.2, `${tag}: on one foot the pelvis ${r.sup.toFixed(2)} m from it at ${r.supAt?.toFixed(2)} s (at a lift ${r.lift.toFixed(2)} m)`);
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

// the boat's solids a hand must stay out of (HULL frame, m; models/boat/cockpit.json, render/boat/instruments.js, v2/notes/boat.md)
const SOLIDS = [
  ['the sole', (p) => p[1] < 0.48],
  ['a forward seat', (p) => Math.abs(p[0]) > 0.815 && Math.abs(p[0]) < 1.26 && p[2] > 1.46 && p[2] < 1.91 && p[1] < 1.04],
  ['an aft seat', (p) => Math.abs(p[0]) > 1.11 && Math.abs(p[0]) < 1.24 && p[2] > 1.99 && p[2] < 3.31 && p[1] < 1.04],
  ['the coaming', (p) => Math.abs(p[0]) > 1.28 && Math.abs(p[0]) < 1.4 && p[1] < 1.19 && p[1] > 1.04],
  ['a winch drum', (p) => Math.hypot(Math.abs(p[0]) - 1.33, p[2] - 2.65) < 0.08 && p[1] > 1.2 && p[1] < 1.39],
  ['the binnacle', (p) => Math.abs(p[0]) < 0.09 && p[2] > 2.36 && p[2] < 2.54 && p[1] < 1.35 && p[1] > 1.0],
  ['the wind pod', (p) => Math.abs(p[0]) < 0.06 && p[2] > 2.31 && p[2] < 2.35 && p[1] > 1.31 && p[1] < 1.36],
  ['the VHF set', (p) => p[0] > 0.12 && p[0] < 0.225 && p[2] > 2.3 && p[2] < 2.345 && p[1] > 1.24 && p[1] < 1.3],
  ['the wheel\'s rim', (p) => { const dx = p[0] - WHEEL.at[0], dy = p[1] - WHEEL.at[1], r = Math.hypot(dx, dy); return Math.hypot(r - WHEEL.r, p[2] - WHEEL.at[2]) < 0.025; }],
];
const inside = (p) => SOLIDS.find(([, f]) => f(p))?.[0] ?? null;
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('a hand on the boat as she crosses under heel: hand over hand along the holds, her own arm\'s length, no hand inside the boat', () => {
  for (const heel of [14, 20]) for (const dir of [1, -1]) {
    const F = run(tack(dir, heel), 12), tag = `a tack at ${heel}° from ${dir > 0 ? 'port' : 'starboard'}`;
    const arm0 = Math.min(...F.flatMap((x) => x.arms.map(([s, e, w]) => d3(s, e) + d3(e, w))));   // her arm, unstretched
    let n = 0, on = 0, longest = 0, gap = 0, maxK = 0; const ids = new Set(), hits = [];
    for (const x of F) {
      if (!x.mv?.cross) { gap = 0; continue; }
      for (const [, , w, tip] of x.arms) for (const p of [w, tip]) { const s = inside(p); if (s) hits.push(`${s} at ${x.t.toFixed(2)} s (${p.map((v) => v.toFixed(2))})`); }
      if (Math.abs(x.heel) <= 8 * DEG) continue;
      n++;
      const held = x.arms.map(([s, e, w]) => { const k = (d3(s, e) + d3(e, w)) / arm0, id = holdAt(w); if (id) maxK = Math.max(maxK, k); return id && k <= 1.03 ? id : null; });
      if (held[0] || held[1]) { on++; gap = 0; held.forEach((id) => id && ids.add(id)); } else longest = Math.max(longest, (++gap) / 60);
    }
    console.log(`${tag}: a hand on a hold in ${(100 * on / n).toFixed(0)}% of ${n} frames (longest without ${longest.toFixed(2)} s), holds ${[...ids].join(', ')}; the arm on a hold at most ${((maxK - 1) * 100).toFixed(1)}% over its length`);
    assert.ok(on / n >= 0.8, `${tag}: a hand on a hold in only ${(100 * on / n).toFixed(0)}% of the crossing's frames`);
    assert.ok(ids.has('guardBar') || ids.has('uprightS') || ids.has('uprightP'), `${tag}: a hand on the pedestal guard as she passes it (${[...ids].join(', ')})`);
    assert.ok(longest <= 0.5, `${tag}: ${longest.toFixed(2)} s with no hand on (one hand always on, a hand at a time between holds)`);
    assert.deepEqual(hits.slice(0, 6), [], `${tag}: a hand inside ${hits.length} times`);
  }
  // (the far winch and back, at 8.6° of heel: logged, its way aft beside the wheel has few holds an arm can reach clear of the rim)
  const F = run(trim(1), 18); let n = 0, on = 0;
  for (const x of F) if (x.mv?.cross && Math.abs(x.heel) > 8 * DEG) { n++; if (x.arms.some(([, , w]) => holdAt(w))) on++; }
  console.log(`the far winch and back at 8.6°: a hand on a hold in ${(100 * on / n).toFixed(0)}% of ${n} frames`);
});

test('the crossing line beside the guard under heel: aft to zNear across the centreline, the steps still on clear sole', () => {
  const BOW = -Math.PI / 2, mid = (P) => [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2];
  const rail = (s) => (s < 0 ? [[-0.52, 1.87], [-0.52, 2.13]] : [[0.52, 2.13], [0.52, 1.87]]), winch = (s) => [[s * 0.82 - 0.11, 2.65], [s * 0.82 + 0.11, 2.65]];
  for (const s of [1, -1]) for (const [A, B] of [[rail(s), rail(-s)], [winch(s), rail(-s)]]) {
    const R = routeOf(mid(A), mid(B), FLOOR, 2.12), mids = R.filter((p) => Math.abs(p[0]) < 0.3);
    assert.ok(R.some((p) => Math.abs(p[1] - 2.12) < 1e-9), `the route crosses at z 2.12 (${JSON.stringify(R)})`);
    assert.equal(mids.length, 0, 'no route point on the centreline itself: a straight run across');
    const P = planSteps({ A, B, yawW: BOW, yawB: s > 0 ? 0 : Math.PI, route: R, lead: s > 0 ? 0 : 1 });
    for (const q of P) assert.ok(footClear(q.x, q.z, 0.0), `a step onto ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
    assert.ok(P.length <= 6, `${P.length} steps`);
  }
  assert.deepEqual(routeOf([-0.52, 2.0], [0.52, 2.0]), [[-0.52, 2.0], [0.52, 2.0]], 'without it: straight across, as before');
});
