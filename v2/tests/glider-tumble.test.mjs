// The crash's motion (v2/sim/glider/tumble.js): each craft into a crown, the lake and the ground, at its cruise and at its top speed.
// The parts come to rest within 5 m of the contact (of the wingtip a branch caught), above the ground or afloat, the pilot upright
// or hanging, and the same hit plays the same way twice. The beats of real footage: a tip caught and the leading edge broken in a
// crown, the pilot hanging under it; the paraglider's canopy deflated over the crown with the pilot hanging below; a shallow fast
// arrival skipping once on the lake; the pilot's head up out of the water. The cost: the steps a crash's frame runs, under 0.3 ms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTumble, TUMBLE } from '../sim/glider/tumble.js';
import { arcadeSpeeds } from '../sim/glider/arcade.js';
import { budget } from '../../tests/helpers/budget.mjs';

// a stand of 32 m crowns over flat ground 10 m up; the lake; open ground
const WORLDS = {
  trees: { surfaceAt: (x, z) => (Math.abs(x) < 40 && Math.abs(z) < 40 ? 32 : 10), height: () => 10, y: 31.6 },
  water: { surfaceAt: () => 0, height: () => -8, y: 1.0 },
  ground: { surfaceAt: () => 10, height: () => 10, y: 11.0 },
};
const SPAN = { hang: 9.9, para: 8.8, sailplane: 15 };
function hit(craft, where, speed, { seed = 7, gammaDeg = 15, bank = -0.3 } = {}) {
  const W = WORLDS[where], g = gammaDeg * Math.PI / 180;
  const pose = { x: 0, y: W.y, z: 0, heading: 0, pitch: -0.1, bank, upright: 0, swing: { roll: 0, pitch: 0 } };
  return createTumble({ craft, pose, vel: [0, -speed * Math.sin(g), -speed * Math.cos(g)], surfaceAt: W.surfaceAt, height: W.height, into: where, seed });
}

test('every craft into a crown, the lake and the ground, slow and fast: at rest within 5 m of the hit, above the ground or afloat, the pilot upright or hanging', () => {
  const rows = [];
  for (const craft of ['hang', 'para', 'sailplane']) for (const where of ['trees', 'water', 'ground']) {
    const S = arcadeSpeeds(craft);
    for (const speed of [S.cruiseMs, S.topMs]) {
      const tb = hit(craft, where, speed), o = tb.at(TUMBLE.maxS, {}), parts = tb.parts(TUMBLE.maxS), W = WORLDS[where];
      assert.ok(tb.rest, `${craft} ${where} ${speed.toFixed(0)} m/s: settled`);
      // still: no part moved more than 0.2 m/s over the last record
      const v = Math.max(...tb.speeds(TUMBLE.maxS));
      assert.ok(v < 0.2, `${craft} ${where}: at rest (${v.toFixed(2)} m/s)`);
      const d = Math.hypot(o.x, o.z), tip = /^tip/.test(tb.stats().caught ?? '');
      assert.ok(d <= 5 + (tip ? SPAN[craft] / 2 : 0), `${craft} ${where} ${speed.toFixed(0)} m/s: ${d.toFixed(1)} m from the hit`);
      for (const p of parts) {
        const g = W.height(p.x, p.z);
        if (g >= 0) assert.ok(p.y - p.r >= g - 0.02, `${craft} ${where}: ${p.name} above the ground (${(p.y - p.r - g).toFixed(2)} m)`);
        // afloat: the wing, the canopy, the hull and the head at the surface; the frame and the body may hang under them
        else assert.ok(p.y > (['wing', 'tip', 'canopy', 'head'].includes(p.kind) ? -0.6 : -2.5), `${craft} ${where}: ${p.name} afloat (${p.y.toFixed(2)} m)`);
      }
      const by = (n) => parts.find((p) => p.name === n);
      if (craft !== 'sailplane') {
        const pelvis = by('pelvis') ?? by('seat'), chest = by('chest'), head = by('head');
        assert.ok(chest.y - pelvis.y > 0.15, `${craft} ${where}: the pilot upright or hanging (the chest ${(chest.y - pelvis.y).toFixed(2)} m over the hips)`);
        if (where === 'water') assert.ok(head.y > -0.05, `${craft}: the pilot's head out of the water (${head.y.toFixed(2)} m)`);
      }
      rows.push(`${craft} ${where} ${speed.toFixed(0)}: ${d.toFixed(1)} m`);
    }
  }
  console.log(`# ${rows.join('; ')}`);
});

test('the same hit plays the same way twice; another seed, another play', () => {
  const a = hit('hang', 'trees', 17, { seed: 3 }).parts(2.5), b = hit('hang', 'trees', 17, { seed: 3 }).parts(2.5);
  assert.deepEqual(a, b);
  const others = [4, 5, 6, 8, 9].map((s) => hit('hang', 'trees', 17, { seed: s }).parts(2.5));
  assert.ok(others.some((c) => c.some((p, i) => Math.abs(p.x - a[i].x) + Math.abs(p.y - a[i].y) + Math.abs(p.z - a[i].z) > 0.01)), 'a seed picks which parts the branches catch');
});

test('the beats: a tip caught and its leading edge folded in a crown, the pilot hanging; the canopy deflated over the crown; a shallow fast arrival skips once on the lake', () => {
  // the hang glider banked into the crowns: the low tip caught, the wing broken on its side and the pilot hanging under the keel
  const tb = hit('hang', 'trees', 17, { bank: -0.5 }), o = tb.at(TUMBLE.maxS, {});
  assert.match(tb.stats().caught, /^tip/, 'a tip caught first');
  assert.ok(o.fold < -0.05, `the struck (left) side folded: ${o.fold.toFixed(2)}`);
  assert.ok(o.upright > 0.5, `the pilot hanging, turned up from prone: ${o.upright.toFixed(2)}`);
  // the hit moves: the wing yaws and drops over the first second, not frozen at the contact
  const o1 = tb.at(0.6, {}), o0 = tb.at(0, {});
  assert.ok(Math.abs(o1.heading - o0.heading) > 0.05 || Math.abs(o1.pitch - o0.pitch) > 0.1, `the wing yaws or pitches through the hit: ${(o1.heading - o0.heading).toFixed(2)}, ${(o1.pitch - o0.pitch).toFixed(2)} rad`);
  // the paraglider: the canopy comes down and deflates; the pilot hangs from the crown, upright
  const p = hit('para', 'trees', 17), q = p.at(TUMBLE.maxS, {});
  assert.ok(q.fold > 0.3 && q.brake[0] === q.fold, `the canopy deflated: ${q.fold.toFixed(2)}`);
  assert.ok(q.limbs.hands.length === 2 && q.limbs.feet.length === 2, 'the pilot\'s hands and feet for the figure');
  // the lake: a shallow fast arrival bounces up once before it settles; a steep one goes in
  const rise = (tb2) => { let lo = Infinity, up = 0; for (let u = 0; u <= 0.6; u += 1 / 60) { const y = tb2.at(u, {}).y; lo = Math.min(lo, y); up = Math.max(up, y - lo); } return up; };
  const skip = rise(hit('hang', 'water', 20, { gammaDeg: 6, bank: 0 })), steep = rise(hit('hang', 'water', 20, { gammaDeg: 40, bank: 0 }));
  assert.ok(skip > 0.3 && steep < skip, `a skip off the lake: up ${skip.toFixed(2)} m (steep: ${steep.toFixed(2)} m)`);
});

test('the cost: a crash frame\'s steps under 0.3 ms', () => {
  const tb = hit('para', 'trees', 17), t0 = performance.now();
  let frames = 0;
  for (let u = 1 / 60; u <= 2.5; u += 1 / 60) { tb.at(u, {}); frames++; }
  const ms = (performance.now() - t0) / frames;
  budget(ms, 0.3, 'a crash frame\'s tumble');
  // the work a frame does: two steps of 120 Hz, each link solved iters times
  const st = tb.stats();
  assert.ok(st.steps <= frames * 2 + 2 && st.work / frames < 1200, `${st.steps} steps, ${(st.work / frames).toFixed(0)} link solves a frame`);
});

test('the drawing: the paraglider\'s collapsed canopy drawn in and slumped (PARA_COLLAPSE); the splash\'s foam a soft patch flat on the lake (FOAM_MOTE)', async () => {
  const { GLIDER_WGSL, PARA_COLLAPSE, FOAM_MOTE } = await import('../render/glider.js');
  const { wgslScope } = await import('./helpers/wgslEval.mjs');
  const src = GLIDER_WGSL('');
  const collapse = (k, q) => { const W = wgslScope(src, 'fn paraCollapse('), { k: kk } = W.lets(['k'], { GI: Array(64).fill({ w: k }) }); return kk > 0 ? W.args('return vec3f(', { q, k: kk }, [0, 1, 2]) : [q.x, q.y, q.z]; };
  const q = { x: 4, y: 6, z: 1 };
  assert.deepEqual(collapse(0, q), [4, 6, 1], 'flying: the canopy as it is');
  const c = collapse(1, q);
  assert.ok(Math.abs(c[0] - 4 * (1 - PARA_COLLAPSE.span)) < 1e-4 && Math.abs(c[1] - (6 - PARA_COLLAPSE.sagM)) < 1e-4 && Math.abs(c[2] - 1 * (1 - PARA_COLLAPSE.chord)) < 1e-4, `collapsed: the span and the chord drawn in, slumped: ${c}`);
  const foam = (kind, y) => wgslScope(src, '@vertex fn vsMote(').lets(['foam'], { kind, m: { y } }).foam;
  assert.ok(foam(3, 0.05) && !foam(3, 1.0) && !foam(2, 0.05), 'only the spray lying on the lake is foam');
  assert.ok(FOAM_MOTE.m >= 0.5 && FOAM_MOTE.alpha < 0.5, 'a soft wide patch, never a hard dot');
});
