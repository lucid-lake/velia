// The boats' long wakes from above (v2/render/farWake.js, v2/living/farWakes.js): the slick holds hundreds of metres behind a boat and
// stays on its track; a fast boat's V lies on the 19.5° cusp lines and a sailboat makes none; a powered boat's wash is white close
// behind it; every share lies inside its track's box (the shader's early out); the tracks are recorded every 25 m, laid back along the
// heading for a boat first seen under way (never across the shore) and dropped once the boat is gone; the lake's boats are gathered from
// the living lake's plug-ins. The look on the GPU: v2/tests/pages/waterAir.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAR_WAKE, FAR_WAKE_WGSL, packFarWake, farWakeAt } from '../render/farWake.js';
import { lakeVessels, createWakeTracks } from '../living/farWakes.js';
import { lintWgsl } from '../engine/wgsl-lint.js';

// a straight run east at v m/s: the boat at x = 0 now, a point every 25 m behind it (its age the run / v)
const run = (v, n = FAR_WAKE.points) => Array.from({ length: n }, (_, k) => [-25 * k, 0, 25 * k / v, v]);

test('a sailboat\'s slick holds 300 m behind it, on its track only, and it makes no V', () => {
  const rows = packFarWake([run(2.5)]);
  assert.ok(farWakeAt(rows, -10, 0)[0] > 0.9, 'just astern');
  assert.ok(farWakeAt(rows, -300, 0)[0] > 0.4, '300 m astern');
  assert.equal(farWakeAt(rows, -150, 60)[0], 0, '60 m off the track');
  assert.equal(farWakeAt(rows, 40, 0)[0], 0, 'ahead of the boat');
  for (let x = -350; x < 0; x += 7) for (const z of [-80, -30, -5, 5, 30, 80]) assert.equal(farWakeAt(rows, x, z)[1], 0, `no V at (${x}, ${z})`);
});

test('a fast boat\'s V lies on the cusp lines (0.354 × the run since it passed), its wash white close astern', () => {
  const v = 9, rows = packFarWake([run(v)]);
  for (const back of [60, 150, 250]) {
    const off = FAR_WAKE.armK * back;   // the run since the boat passed this point is `back`
    assert.ok(farWakeAt(rows, -back, off)[1] > 0.4 && farWakeAt(rows, -back, -off)[1] > 0.4, `the arms ${back} m astern at ±${off.toFixed(0)} m`);
    assert.ok(farWakeAt(rows, -back, off * 0.5)[1] < 0.05, `inside the V, ${back} m astern`);
  }
  assert.ok(farWakeAt(rows, -8, 0)[2] > 0.7, 'the wash close astern');
  assert.ok(farWakeAt(rows, -300, 0)[2] <= FAR_WAKE.pale, 'only the pale line 300 m back');
});

test('every share lies inside its track\'s box (the shader skips a box)', () => {
  const tr = [run(9), run(2).map(([x, z, a, v]) => [z + 400, x, a, v])];
  const rows = packFarWake(tr), boxes = [0, 1].map((i) => rows.slice((1 + i) * 4, (2 + i) * 4));
  for (let x = -700; x < 700; x += 11) for (let z = -500; z < 500; z += 11) {
    const s = farWakeAt(rows, x, z);
    if (s.some((v) => v > 0)) assert.ok(boxes.some((b) => x >= b[0] && z >= b[1] && x <= b[2] && z <= b[3]), `(${x}, ${z}) outside every box`);
  }
  assert.equal(packFarWake([])[0], 0, 'no boats: nothing evaluated');
});

test('a track: a point every 25 m, laid back along the heading for a new boat (never across the shore), dropped when the boat is gone', () => {
  const T = createWakeTracks({ depthAt: (x) => (x < -200 ? 0 : 30) });   // the shore 200 m west
  // a boat heading east (90°) at 5 m/s from x = 0
  T.update([{ id: 'a', x: 0, z: 0, heading: Math.PI / 2, v: 5 }], 0);
  const laid = T.nearest(0, 0, 0)[0];
  assert.ok(laid.length > 3 && laid.every(([x], k) => k === 0 || x < laid[k - 1][0]), 'laid back west of the boat');
  assert.ok(laid.every(([x]) => x >= -200), 'never across the shore');
  for (let s = 1; s <= 30; s++) T.update([{ id: 'a', x: 5 * s, z: 0, heading: Math.PI / 2, v: 5 }], s);
  const tr = T.nearest(0, 0, 30)[0];
  assert.deepEqual(tr[0].slice(0, 3), [150, 0, 0], 'the boat now, age 0');
  assert.ok(Math.abs(tr[1][0] - 125) < 1e-9 && Math.abs(tr[1][2] - 5) < 1e-9, 'a point 25 m back, 5 s old');
  assert.ok(tr.length <= FAR_WAKE.points);
  T.update([], 31);
  assert.equal(T.nearest(0, 0, 31).length, 0, 'gone');
});

test('the lake\'s boats under way, gathered from the living lake (the player\'s own first)', () => {
  const plugins = new Map(Object.entries({
    busy: { active: true, liveBoats: [{ id: 'b1', phys: { state: { x: 1, z: 2, heading: 0.5, u: 2 } } }, { id: 'b2', phys: { state: { x: 3, z: 4, heading: 0, u: 0.1 } } }] },
    tour: { sim: { active: true, boat: { x: 5, z: 6, heading: 1, v: 2 } } },
    paddle: { sim: { routed: false, boat: { x: 7, z: 8, heading: 0, v: 3 } } },
    power: { sim: { live: [{ id: 'p1', x: 9, z: 10, heading: 2, v: 8 }] } },
  }));
  const ids = lakeVessels(plugins, [], { x: 0, z: 0, heading: 0, u: 3 }).map((b) => b.id);
  assert.deepEqual(ids, ['own', 'busy:b1', 'tour', 'power:p1'], 'the stopped sailboat and the wheeler at her pier left out');
});

test('the WGSL lints', () => {
  assert.deepEqual(lintWgsl(FAR_WAKE_WGSL(2, 19)), []);
});
