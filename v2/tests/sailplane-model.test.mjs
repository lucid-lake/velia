// The sailplane's Blender models (v2/assets/gliders, tools/gliders/build_sailplane.py) and the parts the shaders move on them: the
// winglets at the flight's span, the gear doors under the belly swinging open on their outer hinges as the wheels come down, the
// cockpit's red yaw string taped on the glass ahead, streaming aft and swung by the slip (render/yawString.js), at rest when no air
// streams it; the fuselage Blender models on the figures (its subdivision surface, the fin's fillet) and the occlusion it bakes; the
// build's temporary folder kept inside renders/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WING, WINGLET, WHEELS, DOOR, CANOPY, YAW_STRING, TAIL, FRAME_CODE, bodyAt, bulgeAt, wingAt, BODY } from '../render/sailplaneMesh.js';
import { GLIDER_WGSL, SAIL_GEAR, WOOL, createGliderRender } from '../render/glider.js';
import { yawSwing, yawRest, YAW } from '../render/yawString.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { POLARS } from '../sim/glider/polars.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { tmpDir } from '../../tools/gliders/build.mjs';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { sailMesh, sailCockpit, verts, glassY } from './helpers/sailplane.mjs';
import { loadCraftsFromDisk } from './helpers/crafts.mjs';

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
    const gap = v.p[1] - glassY(v.p[0], v.p[2]);
    assert.ok(gap > 0 && gap < 0.004 && Math.abs(v.p[0]) < YAW_STRING.curlM + YAW_STRING.w,
      `lying on the outside of the modelled glass at ${v.p.map((x) => x.toFixed(3))}: ${(gap * 1000).toFixed(1)} mm`);
  }
  const zAt = (u) => wool.filter((v) => Math.abs(v.u - u) < 1e-6).map((v) => v.p[2]);
  assert.ok(Math.abs(Math.min(...zAt(0)) - (CANOPY.z0 + YAW_STRING.at)) < 0.002 && Math.max(...zAt(1)) > Math.max(...zAt(0)) + 0.9 * YAW_STRING.len, 'taped at its front, trailing aft');
  // a strand thinning to its frayed end and bowed across as wool lies, never an even straight rod
  const xs = (u) => wool.filter((v) => Math.abs(v.u - u) < 1e-6).map((v) => v.p[0]), width = (u) => Math.max(...xs(u)) - Math.min(...xs(u)), mid = (u) => (Math.max(...xs(u)) + Math.min(...xs(u))) / 2;
  assert.ok(YAW_STRING.w >= 0.004, `a strand of wool, never a hairline: ${YAW_STRING.w * 1000} mm at the tape`);
  assert.ok(Math.abs(width(0) - YAW_STRING.w) < 2e-4 && Math.abs(width(1) - YAW_STRING.w * YAW_STRING.tipW) < 2e-4 && YAW_STRING.tipW < 0.6,
    `${(width(0) * 1000).toFixed(1)} mm wide at the tape, ${(width(1) * 1000).toFixed(1)} mm at its free end`);
  assert.ok(Math.abs(mid(1) - mid(0) - YAW_STRING.curlM) < 5e-4 && YAW_STRING.curlM > 0.003, `bowed ${((mid(1) - mid(0)) * 1000).toFixed(1)} mm across`);
  // the vertex shader's whole line: the free end swung across by tan(swing) of its length (the swing from its own channel of the record,
  // GI[GR].z, the others apart), the taped end held; its flutter by the airspeed
  const x = (z, u, swing, V = 0) => {
    const S = wgslScope(W, 'let along = max(p.z'), { along } = S.lets(['along'], { p: { z } });
    const row = { x: 0.11, y: 0.93, z: swing, w: 9 / 31 }, r3 = { x: 1, y: 0, z: V, w: 9 / 31 }, GI = new Proxy([], { get: (t, k) => (k === '3' ? r3 : row) });
    return S.expr('p.x += ', { along, uc: { x: u }, GI, tan: Math.tan });   // the shift across the glass
  };
  assert.equal(x(CANOPY.z0 + YAW_STRING.at, 0, 0.3), 0, 'the taped end held');
  assert.ok(Math.abs(x(CANOPY.z0 + YAW_STRING.at + YAW_STRING.len, 1, 0.3) - YAW_STRING.len * Math.tan(0.3)) < 1e-6, `the free end swung ${x(CANOPY.z0 + YAW_STRING.at + YAW_STRING.len, 1, 0.3)}`);
  assert.ok(Math.abs(x(CANOPY.z0 + YAW_STRING.at + YAW_STRING.len, 1, 0)) < 1e-9, 'still with no swing and no air');
  const flutter = (V) => { const S = wgslScope(W, 'let along = max(p.z'), { along } = S.lets(['along'], { p: { z: CANOPY.z0 } }), r = { x: 0, y: 0, z: 0, w: 0 }, r3 = { x: 1, y: 0, z: V, w: 0 };
    return S.expr('p.x += ', { along, uc: { x: 1 }, GI: new Proxy([], { get: (t, k) => (k === '3' ? r3 : r) }), tan: Math.tan }); };
  assert.ok(flutter(0) === 0 && Math.abs(flutter(30)) > 0.3 * YAW_STRING.flutterM && Math.abs(flutter(60) - 1.5 * flutter(30)) < 1e-9, `its flutter in the air: ${flutter(30)}`);
  assert.ok(BODY.noseZ < CANOPY.z0, 'ahead of the pilot under the glass');
});

test('the yaw string is drawn as wool yarn: wide enough to read from the seat, lying in a double bend, a frayed tuft at its end, fluttering in two beats; a matte red-orange, never a ruled pure-red line', () => {
  const at = (u, x = 1) => { const S = wgslScope(W, 'let mid = '); return S.lets(['mid', 'side', 'half', 'lie'], { uc: { x: u }, p: { x } }); };
  assert.ok(2 * at(0).half >= 0.006 && 2 * at(0.8).half >= 0.004, `the yarn ${(2000 * at(0).half).toFixed(1)} mm wide at the tape, ${(2000 * at(0.8).half).toFixed(1)} mm near its end (a hairline read as a laser)`);
  assert.ok(at(1).half > at(0.85).half + 0.001, 'a frayed tuft at the free end');
  assert.equal(at(0.5, -1).side, -1); assert.equal(at(0.5, 1).side, 1);
  // the centre line against the straight chord from the tape to the free end: off it to both sides (a double bend), by 2 mm or more
  const us = Array.from({ length: 21 }, (_, i) => i / 20), off = us.map((u) => at(u).lie - at(1).lie * u);
  assert.ok(Math.max(...off) > 0.002 && Math.min(...off) < -0.002, `the lie's offsets from a ruled line: ${(1000 * Math.min(...off)).toFixed(1)} to ${(1000 * Math.max(...off)).toFixed(1)} mm`);
  // its flutter at 30 m/s: the free end's swing over a second, 5 mm or more peak to peak, and not one pure beat (its peaks differ)
  const fl = (t) => { const S = wgslScope(W, 'let along = max(p.z'), { along } = S.lets(['along'], { p: { z: CANOPY.z0 } }), r = { x: 0, y: 0, z: 0, w: t }, r3 = { x: 1, y: 0, z: 30, w: t };
    return S.expr('p.x += ', { along, uc: { x: 1 }, GI: new Proxy([], { get: (o, k) => (k === '3' ? r3 : r) }), tan: Math.tan }); };
  const ys = Array.from({ length: 600 }, (_, i) => fl(i / 600)), peaks = ys.filter((y, i) => i > 0 && i < 599 && y > ys[i - 1] && y >= ys[i + 1]);
  assert.ok(Math.max(...ys) - Math.min(...ys) >= 0.005, `the free end flutters ${(1000 * (Math.max(...ys) - Math.min(...ys))).toFixed(1)} mm`);
  assert.ok(Math.max(...peaks) - Math.min(...peaks) > 0.001, 'an uneven flutter, never one metronome beat');
  assert.ok(WOOL.dye[1] / WOOL.dye[0] > 0.06 && WOOL.dye[0] > 5 * WOOL.dye[1] && WOOL.ply.dark > 0.2 && WOOL.round > 0.3, `matte red-orange yarn with plies and round flanks (${WOOL.dye})`);
});

test('the yaw string\'s taped end on the canopy\'s outer face (within 1 cm of the modelled glass) under a clear tape tab; swung by a slip, its free end lies on the pane, never in the air', () => {
  const ck = verts(sailCockpit(), 'cockpit'), wool = ck.filter((v) => v.slot === SLOT.wool), root = wool.filter((v) => v.u === 0);
  const gap = (p) => p[1] - glassY(p[0], p[2]);
  assert.ok(root.length > 0, 'its taped end');
  for (const { p } of root) assert.ok(gap(p) >= 0 && gap(p) < 0.01, `the taped end ${(gap(p) * 1000).toFixed(1)} mm off the glass at ${p.map((x) => x.toFixed(3))}`);
  // the tape: a tab on the glass across the wool's end, over it
  const tape = ck.filter((v) => v.slot === SLOT.frame && Math.round(v.u) === FRAME_CODE.tape), r = root[0].p;
  const xs = tape.map((v) => v.p[0]), zs = tape.map((v) => v.p[2]);
  assert.ok(tape.length > 0 && tape.every((v) => gap(v.p) > 0 && gap(v.p) < 0.005), 'the tape on the glass');
  assert.ok(Math.max(...xs) - Math.min(...xs) > 0.015 && Math.min(...xs) < r[0] && Math.max(...xs) > r[0] && Math.min(...zs) < r[2] && Math.max(...zs) > r[2], 'a tab across the wool\'s end');
  assert.ok(YAW_STRING.tapeLiftM > YAW_STRING.liftM, 'the tape over the wool');
  // the vertex shader's whole move of the free end: across by the slip (p.x), down the pane's curve as it goes (p.y)
  const R = BODY.rows, sailSec = (z) => { let s = [R[0][1], R[0][2], R[0][3]];
    for (let i = 1; i < R.length; i++) { const t = Math.min(1, Math.max(0, (z - R[i - 1][0]) / (R[i][0] - R[i - 1][0]))); s = s.map((x, k) => x + (R[i][k + 1] - x) * t); }
    return { x: s[0], y: s[1], z: s[2] + bulgeAt(z) }; };
  const swung = (v, swing) => {
    const S = wgslScope(W, 'let along = max(p.z'), { along } = S.lets(['along'], { p: { z: v.p[2] } }), row = { x: 0, y: 0, z: swing, w: 0 }, r3 = { x: 1, y: 0, z: 0, w: 0 };
    const x = v.p[0] + S.expr('p.x += ', { along, uc: { x: v.u }, GI: new Proxy([], { get: (t, k) => (k === '3' ? r3 : row) }), tan: Math.tan });
    const L = S.lets(['sec', 'q'], { p: { x, z: v.p[2] }, sailSec });
    return [x, v.p[1] - S.expr('p.y -= ', L), v.p[2]];
  };
  for (const swing of [0.6, -0.6]) for (const v of wool.filter((w) => w.u === 1)) {
    const p = swung(v, swing);
    assert.ok(Math.abs(p[0]) > 0.1 && gap(p) > -0.002 && gap(p) < 0.01, `swung ${swing}: the free end at x ${p[0].toFixed(3)}, ${(gap(p) * 1000).toFixed(1)} mm off the pane`);
  }
});

test('from the seat the canopy\'s sheen follows its smooth surface (glassN), never the mesh\'s rows: its normal within 8° of the modelled '
  + 'glass over the windscreen and turning smoothly along it over the hood', () => {
  const R = BODY.rows, sailSec = (z) => { let s = [R[0][1], R[0][2], R[0][3]];
    for (let i = 1; i < R.length; i++) { const t = Math.min(1, Math.max(0, (z - R[i - 1][0]) / (R[i][0] - R[i - 1][0]))); s = s.map((x, k) => x + (R[i][k + 1] - x) * t); }
    return { x: s[0], y: s[1], z: s[2] + bulgeAt(z) }; };
  const y = (x, z) => { const S = wgslScope(W, 'fn glassY('), L = S.lets(['s'], { sailSec, x, z }); return S.expr('return ', { ...L, x, z }); };
  // glassN's own slopes on glassY (over 4 mm across, its reach along), the normal of the airframe's frame before it turns to the world's
  const nA = (x, z) => { const a = wgslScope(W, 'fn glassN(').lets(['dx', 'dz', 'na'], { glassY: y, p: { x, z }, normalize: (q) => q }).na, l = Math.hypot(...a); return a.map((q) => q / l); };
  // the seat's sheen reads the angle on glassN, not the mesh's normal n
  const I = wgslScope(W, 'let ns = glassN(v.lp)').lets(['ns', 'nv'], { glassN: () => [0, 1, 0], v: { lp: 0 }, V: [0, 1, 0], n: [1, 0, 0], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] });
  assert.equal(I.nv, 1, 'the sheen\'s angle on the smooth surface');
  const G = verts(sailMesh(), 'glass').filter((v) => v.p[2] > CANOPY.z0 + 0.05 && v.p[2] < CANOPY.z0 + 0.4 && Math.abs(v.p[0]) < 0.15);
  assert.ok(G.length > 20, `${G.length} points of the windscreen`);
  for (const v of G) {
    const a = nA(v.p[0], v.p[2]), m = Math.hypot(...v.n), c = Math.abs(a[0] * v.n[0] + a[1] * v.n[1] + a[2] * v.n[2]) / m;
    assert.ok(c > Math.cos(8 * Math.PI / 180), `at ${v.p.map((q) => q.toFixed(3))}: ${(Math.acos(Math.min(1, c)) * 180 / Math.PI).toFixed(1)}° off the glass`);
  }
  // over the hood, where the sky shows through the windscreen: the normal turns under 1.2° a centimetre, and that turn itself changes
  // by under 0.25° from one centimetre to the next (an interpolated mesh normal turns in steps at its rows: rings of sheen)
  const turn = (z) => { const a = nA(0.05, z), b = nA(0.05, z + 0.01); return Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI; };
  let worst = 0, jump = 0;
  for (let z = CANOPY.z0 + 0.1; z < CANOPY.z0 + 0.45; z += 0.01) { worst = Math.max(worst, turn(z)); jump = Math.max(jump, Math.abs(turn(z + 0.01) - turn(z))); }
  assert.ok(worst < 1.2 && jump < 0.25, `turning ${worst.toFixed(2)}° a centimetre at most, its change ${jump.toFixed(2)}°`);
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
  // the lag's own time at any frame rate: mid-response (0.3 s in) and settled alike
  const mid = (hz) => run(hz, 0, 0, undefined, 0.3);
  assert.ok(Math.abs(mid(30) - mid(120)) < 0.005 && Math.abs(mid(30)) > 0.3 * Math.abs(slip) && Math.abs(mid(30)) < 0.8 * Math.abs(slip), `0.3 s in at 30 and 120 Hz: ${mid(30).toFixed(4)}, ${mid(120).toFixed(4)}`);
  assert.ok(Math.abs(run(30, 0) - run(120, 0)) < 0.01, `settled at 30 and 120 Hz: ${run(30, 0).toFixed(4)}, ${run(120, 0).toFixed(4)}`);
});

test('the string at rest when no air streams it (on the ground, banked on its wheel and a wingtip) and after a jump in the attitude (a new start, Try again), never a flick', () => {
  const s = { h: null, b: 0, swing: 0 };
  for (let i = 0; i < 200; i++) yawSwing(s, { heading: 0, bank: 0.12, V: 0 }, i ? 1 / 60 : 0);
  assert.equal(s.swing, 0, 'still on the ground at rest');
  const t = { h: null, b: 0, swing: 0 };
  for (let i = 0; i < 120; i++) yawSwing(t, { heading: 0, bank: 0.5, V: 25 }, i ? 1 / 60 : 0);
  assert.ok(t.swing < -0.2, `a slip swings it ${t.swing.toFixed(3)}`);
  assert.equal(yawSwing(t, { heading: 2.5, bank: 0, V: 25 }, 1 / 60), 0, 'a jump: at rest at once');
  assert.ok(Math.abs(yawSwing(t, { heading: 2.5, bank: 0, V: 25 }, 1 / 60)) < 1e-9, 'and level flight from the new place, no flick');
  assert.equal(yawRest(t), 0); assert.equal(t.h, null, 'forgets its frame');
});

test('the render rests the string when the sailplane is not flown (another craft, nothing drawn), so its next flight starts it still', async () => {
  await loadCraftsFromDisk();
  globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  const obj = () => ({ createView: () => ({}) });
  const device = new Proxy({ createBuffer: obj, queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => obj()) });
  const R = createGliderRender({ device, reg: { shader: () => ({}), add() {}, get: () => ({}), group: () => null }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }',
    sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' }, shadow: { view: {}, sampler: {}, buffer: {} }, height: null });
  const fly = (craft, t, bank) => { R.update({ craft, x: 0, y: 500, z: 0, heading: 0, pitch: 0, bank, V: 25, t }, null, 0, [0, 501, 20], 1000); return R.stats.yaw; };
  let t = 0; for (let i = 0; i < 60; i++) fly('sailplane', (t += 1 / 30), 0.5);
  assert.ok(R.stats.yaw < -0.2, `slipping: ${R.stats.yaw.toFixed(3)}`);
  fly('hang', (t += 1 / 30), 0); assert.equal(R.stats.yaw, 0, 'another craft: at rest');
  assert.equal(fly('sailplane', (t += 1 / 30), 0), 0, 'the sailplane again: still');
  for (let i = 0; i < 30; i++) fly('sailplane', (t += 1 / 30), 0.5);
  R.update(null, null, 0, [0, 0, 0], 1000); assert.equal(fly('sailplane', (t += 1 / 30), 0.5), 0, 'after a frame with nothing drawn: still');
});

test('the model build\'s temporary folder (it is emptied): refused when empty or not inside a renders/ folder, so it never empties the checkout', () => {
  for (const bad of ['', '  ', '.', '..', 'renders', 'v2/assets', '/tmp/x']) assert.throws(() => tmpDir(bad), /renders/, `--tmp "${bad}" refused`);
  assert.ok(tmpDir('renders/gliders-build').endsWith('renders/gliders-build'), 'a folder inside renders/');
  // run from inside a renders/ folder, an empty value (the current folder) is refused all the same
  const here = process.cwd(), d = resolve(here, 'renders/gliders-tmp-test'); mkdirSync(d, { recursive: true });
  try { process.chdir(d); assert.throws(() => tmpDir(''), /renders/, 'an empty --tmp from inside renders/'); } finally { process.chdir(here); rmSync(d, { recursive: true, force: true }); }
});

test('the occlusion Blender baked: dark in the wing\'s root and under the canopy\'s lip, open on the nose and the wing\'s outer skin, at the near and mid levels; none on the glass or the cockpit', () => {
  const M = sailMesh(), ao = (run) => verts(M, run).map((v, i) => ({ ...v, ao: M.data[(M.runs[run].first + i) * VF + 9] }));
  const near = ao('near'), mid = ao('mid'), root = wingAt(0.042, 0.5, true);
  for (const [name, V, reach] of [['near', near, 0.15], ['mid', mid, 0.35]]) {
    const at = (p, r) => V.filter((v) => Math.hypot(v.p[0] - p[0], v.p[1] - p[1], v.p[2] - p[2]) < r);
    const corner = at(root, reach).filter((v) => v.slot === SLOT.sailWing || v.slot === SLOT.sailBody), tip = at(wingAt(0.8, 0.5, true), 0.3), nose = at([0, -0.05, BODY.noseZ + 0.3], 0.2);
    const mean = (a) => a.reduce((s, v) => s + v.ao, 0) / a.length;
    assert.ok(corner.length && mean(corner) < 0.85 && Math.min(...corner.map((v) => v.ao)) < 0.6, `${name}: the root's corner ${mean(corner).toFixed(2)}`);
    assert.ok(tip.length && mean(tip) > 0.97 && nose.length && mean(nose) > 0.9, `${name}: the open skin ${mean(tip).toFixed(2)}, the nose ${mean(nose).toFixed(2)}`);
  }
  for (const [run, V] of [['glass', ao('glass')], ['inside', ao('inside')], ['far', ao('far')]]) assert.ok(V.every((v) => v.ao === 1), `none on ${run}`);
  const C = sailCockpit(); for (let i = 0; i < C.count; i++) assert.equal(C.data[i * VF + 9], 1, 'none in the cockpit model');
});

test('the fuselage is Blender\'s subdivision surface on the figures\' sections: on them within a few millimetres, its rings twice as fine as the cage\'s (no facet over 12° round a section); the fin faired into the boom', () => {
  const body = verts(sailMesh(), 'near').filter((v) => v.slot === SLOT.sailBody);
  for (const z of [-2.3, -1.0, 0.4, 2.0]) {
    const ring = body.filter((v) => Math.abs(v.p[2] - z) < 0.08 && v.p[1] < bodyAt(v.p[2]).yc - 0.02 && v.c < 1 && v.n[0] * v.p[0] + v.n[1] * (v.p[1] - bodyAt(v.p[2]).yc) > 0);   // the belly by z (its skin: no door, no fairing)
    const off = ring.map((v) => { const b = bodyAt(v.p[2]); return Math.abs((Math.abs(v.p[0]) / b.a) ** b.e + (Math.abs(v.p[1] - b.yc) / b.low) ** b.e - 1); });
    assert.ok(ring.length > 10 && Math.max(...off) < 0.08, `on the section at z ${z} (${Math.max(...off).toFixed(3)} of its superellipse)`);
    const a = ring.map((v) => Math.atan2(v.n[1], v.n[0])).sort((p, q) => p - q), gaps = a.slice(1).map((x, i) => x - a[i]).filter((d) => d > 1e-4);
    assert.ok(Math.max(...gaps) < 12 * Math.PI / 180, `round at z ${z}: ${(Math.max(...gaps) * 180 / Math.PI).toFixed(1)}° between neighbours`);
  }
  // the fin's fillet: skin over the boom's top beside the fin's root, out from the fin's side, from its leading edge to its trailing
  const R = TAIL.finRoot, fil = body.filter((v) => v.p[2] > R.z0 && v.p[2] < R.z0 + R.c && Math.abs(v.p[0]) > 0.01 && v.p[1] > bodyAt(v.p[2]).yc + bodyAt(v.p[2]).top - 0.01 && v.p[1] < 0.35);
  assert.ok(fil.some((v) => v.p[0] > 0.03) && fil.some((v) => v.p[0] < -0.03) && fil.some((v) => v.p[1] > bodyAt(v.p[2]).yc + bodyAt(v.p[2]).top + 0.02), `the fin's fillet (${fil.length} vertices)`);
});
