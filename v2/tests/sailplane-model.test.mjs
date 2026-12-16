// The sailplane's Blender models (v2/assets/gliders, tools/gliders/build_sailplane.py) and the parts the shaders move on them: the
// winglets at the flight's span, the gear doors under the belly swinging open on their outer hinges as the wheels come down, and the
// cockpit's red yaw string taped on the glass ahead, streaming aft and swung by the slip (render/yawString.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WING, WINGLET, WHEELS, DOOR, CANOPY, YAW_STRING, bodyAt, bulgeAt, BODY } from '../render/sailplaneMesh.js';
import { GLIDER_WGSL, SAIL_GEAR } from '../render/glider.js';
import { yawSwing, YAW } from '../render/yawString.js';
import { SLOT } from '../render/gliderMesh.js';
import { POLARS } from '../sim/glider/polars.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { sailMesh, sailCockpit, verts } from './helpers/sailplane.mjs';

const W = GLIDER_WGSL('');

test('the winglets rise from the wing\'s tips to the flight\'s span: each tip\'s top WINGLET.h over the wing, canted out, within 2 % of the span', () => {
  const near = verts(sailMesh(), 'near').filter((v) => v.slot === SLOT.sailWing);
  for (const sx of [1, -1]) {
    const tip = near.filter((v) => sx * v.p[0] > WING.spanM / 2 * WINGLET.from - 0.01);
    const xs = tip.map((v) => sx * v.p[0]), ys = tip.map((v) => v.p[1]);
    assert.ok(Math.abs(2 * Math.max(...xs) - POLARS.sailplane.spanM) / POLARS.sailplane.spanM < 0.02, `the span ${(2 * Math.max(...xs)).toFixed(3)} m`);
    assert.ok(Math.max(...ys) - Math.min(...ys) > 0.9 * WINGLET.h, `the ${sx > 0 ? 'right' : 'left'} winglet ${(Math.max(...ys) - Math.min(...ys)).toFixed(2)} m tall`);
  }
});

test('the gear doors: two over each bay under the belly, shut flush with the wheels up, swung open DOOR.openDeg on their outer hinges with them down', () => {
  const doors = verts(sailMesh(), 'near').filter((v) => v.slot === SLOT.sailBody && v.c >= DOOR.code - 0.5);
  for (const w of ['main', 'nose']) {
    const bay = doors.filter((v) => Math.abs(v.p[2] - WHEELS[w].z) <= SAIL_GEAR.door[w][1] + 1e-4);
    assert.ok(bay.some((v) => v.p[0] > 0) && bay.some((v) => v.p[0] < 0), `the ${w} bay's two doors`);
    for (const v of bay) { const b = bodyAt(v.p[2]); assert.ok(v.p[1] < b.yc - 0.8 * b.low && Math.abs(v.p[0]) <= SAIL_GEAR.door[w][0], `under the belly at ${v.p.map((x) => x.toFixed(3))}`); }
  }
  // the vertex shader's swing: about the door's hinge (u its x, the code less c its height), by the gear's share
  const S = (v, gear) => { const L = wgslScope(W, 'let hy = ').lets(['hy', 'da'], { uc: { x: v.u, y: v.c }, GI: Array(64).fill({ z: gear }) });
    const q = [v.p[0] - v.u, v.p[1] - L.hy]; return [v.u + q[0] * Math.cos(L.da) - q[1] * Math.sin(L.da), L.hy + q[0] * Math.sin(L.da) + q[1] * Math.cos(L.da)]; };
  const inner = doors.filter((v) => v.p[0] > 0).reduce((a, v) => (Math.abs(v.p[0] - v.u) > Math.abs(a.p[0] - a.u) ? v : a));
  const up = S(inner, 0), down = S(inner, 1);
  assert.ok(Math.hypot(up[0] - inner.p[0], up[1] - inner.p[1]) < 1e-9, 'shut with the wheels up');
  const a0 = Math.atan2(inner.p[1] - (DOOR.code - inner.c), inner.p[0] - inner.u), a1 = Math.atan2(down[1] - (DOOR.code - inner.c), down[0] - inner.u);
  assert.ok(Math.abs(Math.abs(a1 - a0) * 180 / Math.PI - DOOR.openDeg) < 0.5 && down[1] < inner.p[1] - 0.02, `open ${(Math.abs(a1 - a0) * 180 / Math.PI).toFixed(1)}°, its free edge down`);
});

test('the yaw string: red wool on the glass ahead of the pilot, taped at its front, its free end aft; swung across by the slip in the shader', () => {
  const wool = verts(sailCockpit(), 'cockpit').filter((v) => v.slot === SLOT.wool);
  assert.ok(wool.length > 0 && !verts(sailMesh(), 'near', 'inside', 'mid', 'far').some((v) => v.slot === SLOT.wool), 'in the cockpit model only');
  for (const v of wool) {
    const b = bodyAt(v.p[2]), glass = b.yc + b.top + bulgeAt(v.p[2]);
    assert.ok(Math.abs(v.p[1] - glass) < 0.006 && Math.abs(v.p[0]) < 0.01, `on the glass at ${v.p.map((x) => x.toFixed(3))}`);
  }
  const zAt = (u) => wool.filter((v) => Math.abs(v.u - u) < 1e-6).map((v) => v.p[2]);
  assert.ok(Math.min(...zAt(0)) >= CANOPY.z0 + YAW_STRING.at - 1e-4 && Math.max(...zAt(1)) > Math.max(...zAt(0)) + 0.9 * YAW_STRING.len, 'taped at its front, trailing aft');
  // the vertex shader: the free end swung across by tan(swing) of its length, the taped end held
  const x = (z, swing) => { const S = wgslScope(W, 'let along = max(p.z'); const { along } = S.lets(['along'], { p: { z } });
    return along * Math.tan(swing); };
  assert.equal(x(CANOPY.z0 + YAW_STRING.at, 0.3), 0, 'the taped end held');
  assert.ok(Math.abs(x(CANOPY.z0 + YAW_STRING.at + YAW_STRING.len, 0.3) - YAW_STRING.len * Math.tan(0.3)) < 1e-6, 'the free end swung');
  assert.ok(BODY.noseZ < CANOPY.z0, 'ahead of the pilot under the glass');
});

test('the slip the string shows: none in a coordinated turn, blown toward the high wing in a slip, the nose\'s adverse yaw on a roll; the same at any frame rate', () => {
  const g = 9.81, V = 25, bank = 0.5, coord = g * Math.tan(bank) / V;
  const run = (hz, w, roll = 0, s = { h: null, b: 0, swing: 0 }, secs = 3) => {
    let h = 0, b = bank;
    for (let i = 0; i <= secs * hz; i++) { yawSwing(s, { heading: h, bank: b, V }, i ? 1 / hz : 0); h += w / hz; b += roll / hz; }
    return s.swing;
  };
  assert.ok(Math.abs(run(60, coord)) < 1e-3, `a coordinated turn: ${run(60, coord).toFixed(4)} rad`);
  const slip = run(60, 0);
  assert.ok(slip < -0.1 && slip >= -YAW.maxRad, `banked right with no turn (a slip): the free end blown left ${slip.toFixed(3)} rad`);
  assert.ok(run(60, coord * 2) > 0.1, 'turning too fast for the bank (a skid): blown right');
  assert.ok(run(60, coord, 0.2, undefined, 0.5) < run(60, coord, 0, undefined, 0.5) - 0.02, 'rolling right: the nose yaws left, the string swings left');
  assert.ok(Math.abs(run(30, 0) - run(120, 0)) < 0.01, `30 and 120 Hz alike: ${run(30, 0).toFixed(4)}, ${run(120, 0).toFixed(4)}`);
});
