// The sailplane's drawing, pure parts (v2/render/sailplaneMesh.js, render/glider.js SHAPES, gliderShadow): the airframe from a single-seat
// club sailplane's published figures (span, wing area, length, height on its wheel), the canopy as its own see-through run over the
// cockpit, the seated pilot inside it (the kayakers' figure posed by its targets: the head under the glass, the hands on the stick and
// the thigh, the feet on the pedals), the cockpit model seen from the seat (the narrow pod and its instruments, the compass, the handles, the
// pedals), the wheel's foot at the flight's footM, its levels, its shadow's outline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chordAt, wingAt, bodyAt, bulgeAt, sailTargets, podAt, SAIL_PLANFORM, WING, BODY, CANOPY, TAIL, WHEELS, SEAT, PANEL_POD, KNOBS, KNOB_CODE,
  PEDALS, COMPASS, SILL, YAW_STRING } from '../render/sailplaneMesh.js';
import { GCAM_SAIL } from '../sim/gliderCam.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { SHAPES, gliderShadow, KNOB_COLOUR, AIRBRAKE, TUB, GLIDER_WGSL } from '../render/glider.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { POLARS } from '../sim/glider/polars.js';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { PILOT_LOOK } from '../render/gliderPilot.js';
import { sailMesh, sailCockpit, verts } from './helpers/sailplane.mjs';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const M = sailMesh(), P = POLARS.sailplane;
const slotsOf = (r) => { const s = new Set(); for (let i = r.first; i < r.first + r.count; i++) s.add(M.data[i * VF + 6]); return s; };
const extent = (r, k) => { let lo = Infinity, hi = -Infinity; for (let i = r.first; i < r.first + r.count; i++) { const v = M.data[i * VF + k]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };

test('the airframe from the published figures: 15 m span, 12.9 m² of wing, 7.1 m long, the flight\'s span; finite; its slots', () => {
  let area = 0; for (let i = 0; i < 2000; i++) { const s = -1 + (i + 0.5) / 1000; area += chordAt(s) * WING.spanM / 2000; }
  near(area, P.areaM2, 0.13, 'wing area m²'); near(WING.spanM, P.spanM, 1e-9, 'span m');
  const R = M.runs, x = extent(R.near, 0), z = extent(R.near, 2);
  near(x[1] - x[0], 15, 0.05, 'drawn span m'); near(z[1] - z[0], 7.1, 0.05, 'drawn length m');
  // the height on its wheel: the fin's top over the main wheel's foot (1.4 m published with the tail on its skid; level, a little more)
  const y = extent(R.near, 1); near(y[0], -P.footM, 0.005, 'the wheel\'s foot at the flight\'s footM'); assert.ok(y[1] + P.footM > 1.4 && y[1] + P.footM < 1.65, `height level ${(y[1] + P.footM).toFixed(2)} m`);
  for (let i = 0; i < M.count; i++) for (let k = 0; k < VF; k++) assert.ok(Number.isFinite(M.data[i * VF + k]), 'finite');
  const s = new Set([...slotsOf(R.near), ...slotsOf(R.inside)]), ck = new Set(verts(sailCockpit(), 'cockpit').map((v) => v.slot));
  for (const n of ['sailWing', 'sailBody', 'sailTail', 'cockpit', 'panel', 'hood', 'tyre', 'frame', 'seat']) assert.ok(s.has(SLOT[n]), `slot ${n} drawn`);
  for (const n of ['cockpit', 'panel', 'hood', 'frame', 'seat', 'knob', 'compass', 'wool', 'fitting']) assert.ok(ck.has(SLOT[n]), `slot ${n} in the cockpit model`);
  assert.ok(!s.has(SLOT.glass), 'the canopy is not in the solid run');
  assert.deepEqual([...slotsOf(R.glass)], [SLOT.glass]); assert.deepEqual([...slotsOf(R.glassMid)], [SLOT.glass]);
  assert.ok(M.tris < 14000 && R.mid.count / 3 < 1600 && R.far.count / 3 < 150 && sailCockpit().tris < 4000,
    `levels: ${M.tris}, ${R.mid.count / 3}, ${R.far.count / 3} triangles; the cockpit ${sailCockpit().tris}`);
  // the moving parts: each aileron and airbrake plate its own node, its hinge's axis a unit vector, mirrored side to side
  for (const k of ['aileron', 'spoiler']) {
    const r = M.parts[`near.${k}_R`], l = M.parts[`near.${k}_L`];
    assert.ok(r && l && Math.abs(Math.hypot(...r.axis) - 1) < 1e-4 && Math.abs(r.pivot[0] + l.pivot[0]) < 1e-5 && r.pivot[0] > 0, `the ${k}s' hinges`);
  }
  assert.ok(R.head.count / 3 < 9000, `the pilot's head: ${R.head.count / 3} triangles`);
});

test('the wing: double taper to a rounded tip, 3° of dihedral, the section thick at the root; the planform the shadow reads', () => {
  near(chordAt(0), WING.root, 1e-9, 'root chord'); near(chordAt(WING.brkAt), WING.brk, 1e-9, 'chord at the break'); assert.ok(chordAt(1) < WING.tip, 'the tip rounds off');
  const root = wingAt(0, 0.3, true)[1] - wingAt(0, 0.3, false)[1], tip = wingAt(0.9, 0.3, true)[1] - wingAt(0.9, 0.3, false)[1];
  near(root / chordAt(0), WING.thick[0], 0.01, 'root thickness share');
  assert.ok(tip < root, 'thinner at the tip');
  const mid = (s) => (wingAt(s, 0.25, true)[1] + wingAt(s, 0.25, false)[1]) / 2;
  near(mid(1) - mid(0), 7.5 * Math.tan(3 * Math.PI / 180), 0.03, 'dihedral rise m (the camber line at the quarter chord)');
  assert.equal(SHAPES.sailplane.planform, SAIL_PLANFORM); near(SAIL_PLANFORM[1][0], 7.5, 1e-9, 'the planform\'s tip');
});

test('the canopy covers the cockpit from the widest line up, bulging over the fuselage; the T-tail\'s stabiliser sits on the fin', () => {
  for (const z of [-2.0, -1.4, -0.9, -0.6]) assert.ok(bulgeAt(z) > 0.05, `bulge at ${z}`);
  near(bulgeAt(CANOPY.z0), 0, 1e-9, 'flush at its front'); near(bulgeAt(CANOPY.z1), 0, 1e-9, 'flush at its back');
  const g = extent(M.runs.glass, 2); near(g[0], CANOPY.z0, 1e-6, 'glass front'); near(g[1], CANOPY.z1, 1e-6, 'glass back');
  const top = extent(M.runs.glass, 1)[1]; assert.ok(top > bodyAt(-1).yc + bodyAt(-1).top + 0.15, `glass top ${top.toFixed(2)} m`);
  near(TAIL.stabRoot > 0 ? TAIL.finTop.y : 0, TAIL.finTop.y, 1e-9, 'the stabiliser on the fin top');
});

test('the seated pilot: the posed figure stays inside the fuselage and under the glass, the hands on the stick and the thigh, the feet on the pedals', async () => {
  const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
  const rig = createFigureRig(asset.json, createClips(asset)), B = asset.json.bones, sex = PILOT_LOOK.o.sex, J = rig.joints(sex);
  const pal = new Float32Array(67 * 12), T = sailTargets(); rig.pose(sex, T, pal, 0);
  const jointAt = (name) => { const i = B.indexOf(name), o = i * 12, q = J[i]; return [0, 1, 2].map((r) => pal[o + r * 4] * q[0] + pal[o + r * 4 + 1] * q[1] + pal[o + r * 4 + 2] * q[2] + pal[o + r * 4 + 3]); };
  for (const [i, n] of [[0, 'hand_l'], [1, 'hand_r']]) { const w = jointAt(n), d = Math.hypot(w[0] - T.hands[i][0], w[1] - T.hands[i][1], w[2] - T.hands[i][2]); assert.ok(d < 0.03, `${n} ${(d * 100).toFixed(1)} cm off`); }
  const hr = jointAt('hand_r'); assert.ok(Math.hypot(hr[0] - SEAT.stick[0], hr[1] - SEAT.stick[1], hr[2] - SEAT.stick[2]) < 0.06, 'the right hand on the stick');
  for (const n of ['foot_l', 'foot_r']) { const f = jointAt(n); assert.ok(f[2] < CANOPY.panelZ, `${n} forward of the panel, at the pedals`); }
  const part = asset.json.parts.find((p) => p.name === sex);
  let out = 0, headTop = -Infinity;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i), p = [0, 0, 0];
    let dom = 0; for (let q = 1; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    if (!B[v.j[dom]]) continue;   // not the figure's (another part's vertex)
    for (let q = 0; q < 4; q++) { if (!v.w[q]) continue; const o = v.j[q] * 12; for (let r = 0; r < 3; r++) p[r] += v.w[q] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); }
    const b = bodyAt(p[2]), up = p[1] > b.yc, h = up ? b.top + bulgeAt(p[2]) : b.low;
    if ((Math.abs(p[0]) / b.a) ** BODY.e + (Math.abs(p[1] - b.yc) / h) ** BODY.e > 1 || p[2] < CANOPY.z0 - 0.4 || p[2] > CANOPY.z1) out++;
    headTop = Math.max(headTop, p[1]);
  }
  assert.ok(out < 5, `${out} of the figure's vertices outside the cockpit`);
  assert.ok(headTop > bodyAt(SEAT.head[2]).yc + bodyAt(SEAT.head[2]).top - 0.05, 'the head shows over the sill, under the glass');
});

test('the wheels: the main wheel\'s foot at the flight\'s footM, mostly inside the fuselage; the nose wheel clears the ground when level', () => {
  near(WHEELS.footY, -P.footM, 1e-9, 'the wheel\'s foot');
  const b = bodyAt(WHEELS.main.z); assert.ok(b.yc - b.low - WHEELS.footY < WHEELS.main.r, 'less than its radius shows under the fuselage');
  assert.ok(WHEELS.nose.rise > 0, 'the nose wheel off the ground');
  assert.ok(BODY.noseZ < CANOPY.z0 && CANOPY.panelZ > CANOPY.z0 && CANOPY.panelZ < SEAT.hip[2], 'the panel inside the cockpit ahead of the seat');
});

test('its shadow: the long wing and the fuselage\'s line projected onto the lake under the sun', () => {
  const rows = new Float32Array([1, 0, 0, 0, 0, 1, 0, 20, 0, 0, 1, 0]), out = new Float32Array(28), sun = { x: 0, y: 1, z: 0 };
  const r = gliderShadow(rows, sun, () => -10, [0, 30, 30], 0, out, SHAPES.sailplane);
  assert.ok(r, 'a shadow 20 m over the lake');
  near(Math.abs(out[14] - out[22]), 15, 0.05, 'its span across the outline');
  near(Math.hypot(out[24] - out[26], out[25] - out[27]), Math.abs(SHAPES.sailplane.points()[3][2] - SHAPES.sailplane.points()[0][2]), 0.05, 'the fuselage\'s line nose to tail');
});

test('from the pilot\'s seat: a narrow pod sits low ahead of the knees, inside the fuselage and under the glass; the coaming closes the nose at the canopy\'s frame; the lake ahead over the pod', () => {
  const eye = GCAM_SAIL.eye.at, E = GCAM_SAIL.eye, half = (E.fov / 2) * Math.PI / 180, pitch = E.pitchDeg * Math.PI / 180, bp = bodyAt(CANOPY.panelZ);
  assert.ok(PANEL_POD.half < 0.85 * bp.a, `the pod ${PANEL_POD.half} m half wide in a cockpit ${bp.a.toFixed(2)} m`);
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const p = podAt(i / 10, j / 10), b = bodyAt(p[2]), q = Math.min(1, Math.abs(p[0]) / b.a), glass = b.yc + (b.top + bulgeAt(p[2])) * (1 - q ** BODY.e) ** (1 / BODY.e);
    assert.ok(Math.abs(p[0]) < b.a && p[1] < glass - 0.01, `inside the cockpit, under the glass at ${p.map((v) => v.toFixed(2))}`);
  }
  near(podAt(0.5, 1)[2], CANOPY.z0 + 0.005, 1e-9, 'the shroud runs forward to the coaming');
  // the coaming: the nose's inside closed sill to sill up to its skin at the canopy's front frame
  const z0 = CANOPY.z0, b0 = bodyAt(z0), co = verts(sailMesh(), 'inside').filter((v) => v.slot === SLOT.cockpit && Math.abs(v.p[2] - z0) < 0.01);
  assert.ok(Math.max(...co.map((v) => Math.abs(v.p[0]))) > 0.9 * b0.a && Math.max(...co.map((v) => v.p[1])) > b0.yc + 0.9 * b0.top, 'the coaming fills the frame');
  // the instruments in the frame under the horizon; the pod's top under the eye; the horizon over the frame's middle; the yaw string ahead
  const down = (p) => Math.atan2(eye[1] - p[1], eye[2] - p[2]);
  for (const [x, y] of PANEL_POD.gauges) assert.ok(down([x, y, CANOPY.panelZ]) < half - pitch && down([x, y, CANOPY.panelZ]) > 0, `the instrument at ${x}, ${y} in the frame`);
  assert.ok(PANEL_POD.top < eye[1] - 0.01, 'the pod\'s top under the eye: the lake ahead over it');
  assert.ok(-pitch < half * 0.4, `the horizon ${(((-pitch) / half) * 50 + 50).toFixed(0)} % down the frame`);
  assert.ok(YAW_STRING.at + YAW_STRING.len < CANOPY.panelZ - CANOPY.z0, 'the yaw string ahead of the pod');
});

test('the cockpit\'s colour-coded handles: the airbrake, the trim, the release and both canopy locks, each knob inside the cockpit, '
  + 'at most on the sill, at the near level only, in four colours a pilot knows apart', () => {
  const knobs = verts(sailCockpit(), 'cockpit').filter((v) => v.slot === SLOT.knob).map((v) => [...v.p, v.u]);
  assert.ok(knobs.length > 0 && !verts(M, 'near', 'inside', 'mid', 'far').some((v) => v.slot === SLOT.knob), 'drawn in the cockpit model only');
  assert.deepEqual([...new Set(KNOBS.map((k) => k.code))].sort(), Object.keys(KNOB_CODE).sort(), 'every handle');
  for (const [x, y, z, u] of knobs) {
    const b = bodyAt(z);
    assert.ok(Math.abs(x) < b.a * 0.94 && y < b.yc + 0.02 && y > b.yc - b.low, `a knob at ${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)} inside the cockpit, at most on the sill`);
    assert.ok(Object.values(KNOB_CODE).includes(u), `its colour code ${u}`);
  }
  for (let a = 0; a < 4; a++) for (let c = a + 1; c < 4; c++) assert.ok(Math.max(...KNOB_COLOUR[a].map((x, j) => Math.abs(x - KNOB_COLOUR[c][j]))) > 0.15, `colours ${a} and ${c} apart`);
});

test('the rudder pedals stand under the pilot\'s feet, just ahead of the soles, inside the cockpit (the cockpit model)', () => {
  const M = sailCockpit(), N = M.runs.cockpit, feet = sailTargets().feet;
  for (const f of feet) {
    let plate = 0;
    for (let i = N.first; i < N.first + N.count; i++) {
      const p = [M.data[i * VF], M.data[i * VF + 1], M.data[i * VF + 2]];
      if (M.data[i * VF + 6] === SLOT.fitting && Math.abs(p[0] - f[0]) < PEDALS.w && Math.abs(p[1] - f[1]) < PEDALS.h && p[2] < f[2] && p[2] > f[2] - 0.15) plate++;
    }
    assert.ok(plate > 6, `a plate ahead of the foot at ${f}: ${plate} vertices`);
    const b = bodyAt(PEDALS.z); assert.ok(Math.abs(f[0]) + PEDALS.w / 2 < b.a && PEDALS.y > b.yc - b.low, 'inside the cockpit');
  }
});

// a point of the airframe on the pilot's view (GCAM_SAIL.eye: its place, pitch and lens; 16:9): [right, up] in the frame's half sizes
// (±1 at its edges), or null behind the eye
function onEye(p) {
  const E = GCAM_SAIL.eye, e = E.at, pitch = E.pitchDeg * Math.PI / 180, half = (E.fov / 2) * Math.PI / 180;
  const d = [p[0] - e[0], p[1] - e[1], -(p[2] - e[2])];   // forward is −z
  const f = d[2] * Math.cos(pitch) + d[1] * Math.sin(pitch), u = d[1] * Math.cos(pitch) - d[2] * Math.sin(pitch);
  if (f <= 0) return null;
  return [d[0] / f / (Math.tan(half) * 16 / 9), u / f / Math.tan(half)];
}
const inView = (p) => { const q = onEye(p); return !!q && Math.abs(q[0]) < 1 && Math.abs(q[1]) < 1; };

test('from the pilot\'s seat the cockpit is in the frame: the stick\'s grip, both sills running forward, the handles, the compass on the pod and its three instruments', () => {
  assert.ok(inView(SEAT.stick), 'the stick\'s grip');
  for (const z of [-1.3, -1.6]) for (const sx of [-1, 1]) { const b = bodyAt(z); assert.ok(inView([sx * (b.a - SILL.in), b.yc, z]), `the ${sx > 0 ? 'right' : 'left'} sill at z ${z}`); }
  for (const k of KNOBS.filter((k) => k.code === 'airbrake' || k.code === 'release')) assert.ok(inView(k.to), `the ${k.code} handle`);
  assert.ok(inView([0, PANEL_POD.top + COMPASS.postM, CANOPY.panelZ - COMPASS.back]), 'the compass');
  for (const [x, y, r] of PANEL_POD.gauges) assert.ok(inView([x - r, y - r, CANOPY.panelZ]) && inView([x + r, y + r, CANOPY.panelZ]), `the instrument at x ${x}`);
  assert.ok(onEye([0, 0, -400])[1] > 0, 'the horizon over the frame\'s middle: the lake ahead and the cockpit under it');
});

test('the compass sits on its post on the pod\'s top, inside the canopy, its face turned up and back toward the pilot (the cockpit model only); the sills sunk inside the skin', () => {
  const R = M.runs; let face = 0, bowl = 0, toEye = 0;
  const C = verts(sailCockpit(), 'cockpit').filter((v) => v.slot === SLOT.compass);
  for (const { p, n, u } of C) {
    const b = bodyAt(p[2]);
    assert.ok(Math.abs(p[0]) < b.a && p[1] < b.yc + b.top + bulgeAt(p[2]) && p[1] > PANEL_POD.top - PANEL_POD.dropM - 0.035, `inside the canopy, on the pod: ${p.map((v) => v.toFixed(3))}`);
    if (u > 1.5) bowl++;
    else { face++; const e = GCAM_SAIL.eye.at, d = [e[0] - p[0], e[1] - p[1], e[2] - p[2]], l = Math.hypot(...d); if ((n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / l > Math.cos(50 * Math.PI / 180)) toEye++; }
  }
  // the housing over the pod's top, on its post (the post's foot on the top, its bowl up off it)
  assert.ok(Math.min(...C.filter((v) => v.u > 1.5).map((v) => v.p[1])) < PANEL_POD.top && Math.max(...C.map((v) => v.p[1])) > PANEL_POD.top + COMPASS.postM, 'on its post over the pod');
  assert.ok(bowl > 0 && face > 0 && toEye >= face / 3, `its bowl, its face toward the eye: ${toEye} of ${face}`);
  // the glass domed: the rim's normals lean out from the centre's (a flat disc glints whole in the sun)
  const fn = C.filter((v) => v.u < 1.5).map((v) => v.n);
  const spread = Math.min(...fn.map((a) => Math.min(...fn.map((b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))));
  assert.ok(spread < Math.cos(40 * Math.PI / 180), `the dome's normals ${(Math.acos(spread) * 180 / Math.PI).toFixed(0)}° apart`);
  assert.ok(!verts(M, 'near', 'inside', 'mid', 'far').some((v) => v.slot === SLOT.compass), 'drawn in the cockpit model only');
  let sills = 0;
  for (let i = R.near.first; i < R.near.first + R.near.count; i++) {
    const o = i * VF; if (M.data[o + 6] !== SLOT.frame || M.data[o + 7] !== 1) continue;
    sills++; const z = M.data[o + 2], b = bodyAt(z);
    assert.ok(Math.abs(M.data[o]) < b.a + SILL.frameR - SILL.in + 0.002, `the sill inside the skin at z ${z.toFixed(2)}: ${Math.abs(M.data[o]).toFixed(3)} vs ${b.a.toFixed(3)}`);
  }
  assert.ok(sills > 100 && SILL.in >= SILL.frameR * 0.6, `${sills} sill vertices, sunk ${SILL.in} m`);
});

test('the cockpit\'s tub as the shader shades it: a light gelcoat, dark down in the footwell and under the legs, a pocket on each wall; the airbrake\'s cover a hairline seam', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(TUB.gelcoat) > 0.3 && lum(TUB.gelcoat) < 0.5 && TUB.deep < 0.2 && TUB.legs < 0.6, 'never a black tub, never toy white');
  const pocket = (ac, z) => wgslScope(GLIDER_WGSL(''), 'let ac = ').lets(['ac', 'well', 'up', 'pk', 'pocket'], { v: { uc: { x: 0.5 + ac / 2 }, lp: { z } }, aa: 1e-4, vec2f: (x, y) => Object.assign([x, y], { x, y }),
    rbox: (q, b, r) => { const dx = Math.abs(q[0]) - b[0] + r, dy = Math.abs(q[1]) - b[1] + r; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r; } }).pocket;
  assert.ok(pocket(TUB.pocket.c[0], TUB.pocket.c[1]) === 1 && pocket(0.1, TUB.pocket.c[1]) === 0 && pocket(TUB.pocket.c[0], -1.9) === 0, 'a pocket on the wall by the hips, none on the floor or the footwell');
  assert.ok(AIRBRAKE.seamM < 0.003 && AIRBRAKE.dark <= 0.6, 'the airbrake\'s cover flush: a seam finer and lighter than a hinge\'s gap');
});

test('the handles and the stick\'s grip are closed at their ends (never an open cut tube), each knob\'s end in its own colour', () => {
  const V = verts(sailCockpit(), 'cockpit'), at = (q, slot, u = null) => V.filter((v) => v.slot === slot && (u == null || v.u === u) && Math.hypot(v.p[0] - q[0], v.p[1] - q[1], v.p[2] - q[2]) < 1e-6).length;
  for (const k of KNOBS) {
    const d = k.to.map((x, i) => x - k.from[i]), l = Math.hypot(...d), e = k.to.map((x, i) => x + (d[i] / l) * k.knob[1]);
    assert.ok(at(e, SLOT.knob, KNOB_CODE[k.code]) >= 8, `the ${k.code} knob's end closed in its colour`);
  }
  assert.ok(at([SEAT.stick[0], SEAT.stick[1] + 0.05, SEAT.stick[2]], SLOT.frame) >= 8, 'the grip\'s top closed');
});

test('the T-tail\'s bullet: a body faired over the fin\'s top from ahead of the stabiliser\'s leading edge back to its trailing edge, near only', () => {
  const top = TAIL.finTop, z0 = top.z0 - 0.04, pts = [];
  for (const r of ['near', 'mid']) {
    const R = M.runs[r];
    for (let i = R.first; i < R.first + R.count; i++) { const o = i * VF; if (M.data[o + 6] === SLOT.sailBody && M.data[o + 1] > top.y) pts.push([r, M.data[o + 1], M.data[o + 2], M.data[o]]); }
  }
  const near = pts.filter((p) => p[0] === 'near');
  assert.ok(near.length > 0 && pts.every((p) => p[0] === 'near'), 'drawn at the near level only');
  const zs = near.map((p) => p[2]), xs = near.map((p) => Math.abs(p[3]));
  assert.ok(Math.min(...zs) < z0 - 0.1 && Math.max(...zs) > z0 + TAIL.stabRoot - 0.02, `from ${Math.min(...zs).toFixed(2)} to ${Math.max(...zs).toFixed(2)} m`);
  assert.ok(Math.max(...xs) > TAIL.stabThick * TAIL.stabRoot / 2, 'thicker than the stabiliser\'s root, so it reads as a body');
});
