// The boats' wakes from above (v2/render/farWake.js, v2/living/farWakes.js): every boat under way draws a V on the 19.5° cusp lines
// that widens and fades (it tapers), white foam at the bow that breaks up as it fades; a drifting boat leaves nothing; the slick holds behind a boat on
// its track and breaks up along it (never a ruled line); a powered boat's wash is white close astern; every share lies inside its
// track's box (the shader's early out); the tracks are recorded every 25 m, laid back only a few steps for a boat first seen under way
// (never across the shore), dropped once the boat is gone or the eye comes down, the nearest ones first; the lake's boats are gathered
// from the living lake's plug-ins. The look on the GPU: v2/tests/pages/waterAir.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAR_WAKE, FAR_WAKE_WGSL, packFarWake, farWakeAt } from '../render/farWake.js';
import { lakeVessels, createWakeTracks } from '../living/farWakes.js';
import { lintWgsl } from '../engine/wgsl-lint.js';

// a straight run east at v m/s, the boat at x = 0 at t = 0: a point every 25 m behind it (passed run / v s ago)
const run = (v, n = FAR_WAKE.points, dz = 0) => {
  const pts = new Float32Array(FAR_WAKE.points * 4);
  for (let k = 0; k < n; k++) pts.set([-25 * k, dz, -25 * k / v, v], 4 * k);
  return { pts, n };
};
const at = (tracks, x, z) => farWakeAt(packFarWake(tracks, 0), x, z);
// a share's mean and its largest value along x0..x1 at z (the breakup moves any one point's share by up to FAR_WAKE.breakK)
const along = (tracks, j, x0, x1, z = 0) => { let s = 0, m = 0, n = 0; for (let x = x0; x <= x1; x += 1, n++) { const v = at(tracks, x, typeof z === 'function' ? z(x) : z)[j]; s += v; m = Math.max(m, v); } return { mean: s / n, max: m }; };

test('every boat under way draws a V on the cusp lines (0.354 × the run since it passed), nothing inside it', () => {
  for (const [v, min] of [[2.5, 0.1], [9, 0.25]]) {
    for (const back of [20, 60]) {
      const off = FAR_WAKE.armK * back, arm = (side) => along([run(v)], 1, -back - 10, -back + 10, (x) => -side * FAR_WAKE.armK * x).mean;
      assert.ok(arm(1) > min && arm(-1) > min, `${v} m/s: the arms ${back} m astern at ±${off.toFixed(1)} m (${arm(1).toFixed(2)}, ${arm(-1).toFixed(2)})`);
      assert.ok(at([run(v)], -back, off * 0.4)[1] < 0.05, `${v} m/s: inside the V, ${back} m astern`);
    }
  }
});

test('the arms break into short crests: along 30 m of one arm the share swings by over half', () => {
  const v = 6, vals = [];
  for (let x = -70; x <= -40; x += 1) vals.push(at([run(v)], x, -FAR_WAKE.armK * x)[1]);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  assert.ok(hi > 0.4 && lo < 0.5 * hi, `${lo.toFixed(2)} to ${hi.toFixed(2)}`);
});

test('the V tapers: its arms fade with the time since the boat passed, and none for a drifting boat', () => {
  const v = 3, arm = (back) => { const off = FAR_WAKE.armK * back; let m = 0; for (let x = -back - 3; x <= -back + 3; x += 0.5) m = Math.max(m, at([run(v)], x, off)[1]); return m; };
  assert.ok(arm(15) > arm(150) && arm(150) > arm(330), `${arm(15).toFixed(2)} > ${arm(150).toFixed(2)} > ${arm(330).toFixed(2)}`);
  assert.ok(arm(330) < 0.25, 'faint two minutes on');
  for (let x = -200; x < 0; x += 5) for (const z of [-30, -8, -2, 0, 2, 8, 30]) assert.deepEqual(at([run(0.5)], x, z).slice(1).map((s) => s < 0.02), [true, true], `a drifting boat at (${x}, ${z})`);
});

test('the bow\'s white: on the V close to the hull for a fast boat (a sailboat\'s little), gone half a minute back', () => {
  const white = (v, back) => along([run(v)], 2, -back - 5, -back + 5, (x) => -FAR_WAKE.armK * x).max;
  assert.ok(white(9, 12) > 0.15, `a runabout's bow wash ${white(9, 12).toFixed(2)}`);
  assert.ok(white(3, 8) < 0.15, `a sailboat's little ${white(3, 8).toFixed(2)}`);
  assert.ok(white(9, 12) > white(3, 12), 'more for a faster boat');
  assert.ok(white(3, 90) < 0.03, 'gone 30 s back');
  assert.ok(at([run(9)], 1, 0)[2] < 0.1, 'none ahead of the bow');
});

test('the slick holds behind a boat on its track, as strong as the boat is fast, and breaks up along it', () => {
  const s = (v, x, z = 0) => at([run(v)], x, z)[0], near = along([run(5)], 0, -40, -5).max, far = along([run(5)], 0, -330, -290).max;
  assert.ok(near > 0.6 && far > 0.4, `astern ${near.toFixed(2)}, 300 m ${far.toFixed(2)}`);
  assert.equal(s(5, -150, 60), 0, '60 m off the track');
  assert.equal(s(5, 40), 0, 'ahead of the boat');
  assert.ok(s(0.3, -30) === 0, 'a drifting boat leaves none');
  // along 300 m of slick the share swings (the breakup), so it never reads as a ruled line
  const line = []; for (let x = -320; x <= -20; x += 4) line.push(s(5, x) / Math.exp(25 * x / 5 / 200 / 25));
  const lo = Math.min(...line), hi = Math.max(...line);
  assert.ok(lo < 0.6 * hi, `along the track: ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
});

test('a powered boat\'s wash is white close astern, breaking up as it fades; 300 m back none', () => {
  assert.ok(along([run(9)], 2, -25, -6).max > 0.25, 'the wash close astern');
  assert.ok(along([run(9)], 2, -30, -15, 3).max < 0.1, 'about its beam wide (3 m out, inside the V)');
  assert.equal(at([run(9)], -300, 0)[2], 0, 'none 300 m back');
  // a minute's run astern the white is foam in patches: some of the track clear, none of it a solid strip
  const w = []; for (let x = -120; x <= -40; x += 1) w.push(at([run(9)], x, 0)[2]);
  assert.ok(w.filter((v) => v < 0.02).length > 10 && Math.max(...w) > 0.05, `${w.filter((v) => v < 0.02).length} of ${w.length} clear`);
});

test('every share lies inside its track\'s box (the shader skips a box)', () => {
  const b = run(2), turned = new Float32Array(b.pts);
  for (let k = 0; k < b.n; k++) { turned[4 * k] = b.pts[4 * k + 1] + 400; turned[4 * k + 1] = b.pts[4 * k]; }
  const tr = [run(9), { pts: turned, n: b.n }];
  const rows = packFarWake(tr, 0), boxes = [0, 1].map((i) => rows.slice((1 + i) * 4, (2 + i) * 4));
  for (let x = -700; x < 700; x += 11) for (let z = -500; z < 500; z += 11) {
    const s = farWakeAt(rows, x, z);
    if (s.some((v) => v > 0)) assert.ok(boxes.some((bx) => x >= bx[0] && z >= bx[1] && x <= bx[2] && z <= bx[3]), `(${x}, ${z}) outside every box`);
  }
  assert.equal(packFarWake([], 0)[0], 0, 'no boats: nothing evaluated');
});

const pts = (tr) => Array.from({ length: tr.n }, (_, k) => Array.from(tr.pts.slice(4 * k, 4 * k + 4)));
test('a track: laid back a few steps for a new boat (never across the shore), a point every 25 m, new when the boat jumps, dropped when it is gone', () => {
  const T = createWakeTracks({ depthAt: (x) => (x < -40 ? 0 : 30) });   // the shore 40 m west
  const boat = { key: 'a', x: 0, z: 0, heading: Math.PI / 2, v: 5 };   // heading east at 5 m/s
  T.update([boat], 0);
  const laid = pts(T.nearest(0, 0)[0]);
  assert.ok(laid.length > 1 && laid.length <= 1 + FAR_WAKE.layBack, `${laid.length} points laid`);
  assert.ok(laid.every(([x], k) => k === 0 || x < laid[k - 1][0]), 'laid back west of the boat');
  assert.ok(laid.every(([x]) => x >= -40), 'never across the shore');
  const T2 = createWakeTracks();
  T2.update([{ ...boat }], 0);
  assert.equal(T2.nearest(0, 0)[0].n, 1 + FAR_WAKE.layBack, 'open water: the lay-back is short');
  for (let s = 1; s <= 30; s++) T2.update([{ ...boat, x: 5 * s }], s);
  const tr = pts(T2.nearest(0, 0)[0]);
  assert.deepEqual(tr[0].slice(0, 3), [150, 0, 30], 'the boat now');
  assert.ok(Math.abs(tr[1][0] - 125) < 1e-4 && Math.abs(tr[1][2] - 25) < 1e-4, 'a point 25 m back, passed 5 s ago');
  assert.ok(tr.length <= FAR_WAKE.points);
  T2.update([{ ...boat, x: 700 }], 30.1);
  const jumped = pts(T2.nearest(0, 0)[0]);
  assert.ok(jumped.length === 1 + FAR_WAKE.layBack && jumped.every(([x]) => x > 600), 'a boat placed anew 550 m on: a new track, not one long segment back to the old place');
  T2.update([], 31);
  assert.equal(T2.nearest(0, 0).length, 0, 'gone');
  T.clear();
  assert.equal(T.nearest(0, 0).length, 0, 'cleared');
});

test('the nearest boats, nearest first, at most FAR_WAKE.boats of them', () => {
  const T = createWakeTracks();
  const boats = Array.from({ length: 12 }, (_, i) => ({ key: i, x: 1000 - 90 * i, z: 0, heading: 0, v: 3 }));
  T.update(boats, 0);
  const near = T.nearest(0, 0).map((tr) => tr.pts[0]);
  assert.equal(near.length, FAR_WAKE.boats);
  const want = boats.map((b) => b.x).sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, FAR_WAKE.boats);
  assert.deepEqual(near, want);
});

test('the lake\'s boats under way, gathered from the living lake (the player\'s own first), each keyed by its own object, at its bow', () => {
  const b1 = { id: 'b1', phys: { state: { x: 1, z: 2, heading: 0.5, u: 2 } } }, tourBoat = { x: 5, z: 6, heading: 1, v: 2 }, p1 = { id: 'p1', x: 9, z: 10, heading: 2, v: 8, C: { length: 6.6 } };
  const plugins = new Map(Object.entries({
    busy: { active: true, liveBoats: [b1, { id: 'b2', phys: { state: { x: 3, z: 4, heading: 0, u: 0.1 } } }] },
    tour: { sim: { active: true, boat: tourBoat } },
    paddle: { sim: { routed: false, boat: { x: 7, z: 8, heading: 0, v: 3 } } },
    power: { sim: { live: [p1] } },
  }));
  const out = [];
  const keys = lakeVessels(plugins, out, { x: 0, z: 0, heading: 0, u: 3 }).map((b) => b.key);
  assert.deepEqual(keys, ['own', b1, tourBoat, p1], 'the stopped sailboat and the wheeler at her pier left out');
  assert.ok(Math.abs(out[0].z + 3) < 1e-9 && Math.abs(out[0].x) < 1e-9, 'the player\'s heading north: the V starts 3 m north of the middle');
  assert.ok(Math.hypot(out[3].x - 9, out[3].z - 10) > 2.7 && Math.hypot(out[3].x - 9, out[3].z - 10) < 2.8, 'a runabout\'s 0.42 of its 6.6 m forward');
  const first = out[0];
  lakeVessels(plugins, out, null);
  assert.equal(out.length, 3);
  assert.equal(out[0], first, 'the list\'s records reused frame to frame');
});

test('the WGSL lints', () => {
  assert.deepEqual(lintWgsl(FAR_WAKE_WGSL(2, 19)), []);
});
