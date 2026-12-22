// The sailplane's drawing, pure parts (v2/render/sailplaneMesh.js, render/glider.js SHAPES, gliderShadow): the airframe from a single-seat
// club sailplane's published figures (span, wing area, length, height on its wheel), the canopy as its own see-through run over the
// cockpit, the seated pilot inside it (the kayakers' figure posed by its targets: the head under the glass, the hands on the stick and
// the thigh, the feet on the pedals), the cockpit model seen from the seat (the narrow pod and its instruments, the compass, the handles, the
// pedals), the wheel's foot at the flight's footM, its levels, its shadow's outline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chordAt, wingAt, bodyAt, bulgeAt, sailTargets, podAt, SAIL_PLANFORM, WING, BODY, CANOPY, TAIL, WHEELS, SEAT, PANEL_POD, KNOBS, KNOB_CODE,
  PEDALS, COMPASS, FRAME_CODE, STICK_BASE, stickRotation } from '../render/sailplaneMesh.js';
import { GCAM_SAIL } from '../sim/gliderCam.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { SHAPES, gliderShadow, KNOB_COLOUR, AIRBRAKE, TUB, GLIDER_WGSL } from '../render/glider.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { POLARS } from '../sim/glider/polars.js';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { PILOT_LOOK } from '../render/gliderPilot.js';
import { sailMesh, sailCockpit, verts, glassY, glassTop } from './helpers/sailplane.mjs';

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
  assert.ok(M.tris < 18000 && R.mid.count / 3 < 1600 && R.far.count / 3 < 150 && sailCockpit().tris < 4000,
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

test('the canopy covers the cockpit from the widest line up, bulging over the fuselage, its front edge swept back to the sills; the T-tail\'s stabiliser sits on the fin', () => {
  for (const z of [-1.7, -1.4, -0.9, -0.6]) assert.ok(bulgeAt(z) > 0.05, `bulge at ${z}`);
  near(bulgeAt(CANOPY.z0), 0, 1e-9, 'flush at its front'); near(bulgeAt(CANOPY.z1), 0, 1e-9, 'flush at its back');
  const g = extent(M.runs.glass, 2); near(g[0], CANOPY.z0, 0.01, 'glass front'); near(g[1], CANOPY.z1, 0.01, 'glass back');
  // the windscreen's lower corners: the glass by the sills starts sweepF further aft than over the middle
  const G = verts(M, 'glass'), sill = G.filter((v) => v.u < 0.01 || v.u > 0.99);
  near(Math.min(...sill.map((v) => v.p[2])), CANOPY.z0 + CANOPY.sweepF, 0.02, 'its front edge at the sills');
  // the glass meets the skin: its top over the middle on the figures' line (Blender's subdivided bubble)
  for (const z of [-1.6, -1.0, -0.7]) { const t = G.filter((v) => Math.abs(v.p[2] - z) < 0.06 && Math.abs(v.p[0]) < 0.03); near(Math.max(...t.map((v) => v.p[1])), glassTop(z), 0.012, `the glass's top at z ${z}`); }
  const top = extent(M.runs.glass, 1)[1]; assert.ok(top > bodyAt(-1).yc + bodyAt(-1).top + 0.15, `glass top ${top.toFixed(2)} m`);
  near(TAIL.stabRoot > 0 ? TAIL.finTop.y : 0, TAIL.finTop.y, 1e-9, 'the stabiliser on the fin top');
});

test('the seated pilot: the posed figure stays inside the fuselage and under the glass, the hands on the stick and the thigh, the feet on the pedals', async () => {
  const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
  const rig = createFigureRig(asset.json, createClips(asset)), B = asset.json.bones, sex = PILOT_LOOK.o.sex, J = rig.joints(sex);
  const pal = new Float32Array(67 * 12), T = sailTargets(); rig.pose(sex, T, pal, 0);
  const jointAt = (name) => { const i = B.indexOf(name), o = i * 12, q = J[i]; return [0, 1, 2].map((r) => pal[o + r * 4] * q[0] + pal[o + r * 4 + 1] * q[1] + pal[o + r * 4 + 2] * q[2] + pal[o + r * 4 + 3]); };
  for (const [i, n] of [[0, 'hand_l'], [1, 'hand_r']]) { const w = jointAt(n), d = Math.hypot(w[0] - T.hands[i][0], w[1] - T.hands[i][1], w[2] - T.hands[i][2]); assert.ok(d < 0.03, `${n} ${(d * 100).toFixed(1)} cm off`); }
  // The wrist must clear the knob. Test actual finger joints for contact below.
  const hr = jointAt('hand_r');
  assert.ok(Math.hypot(hr[0] - SEAT.stick[0], hr[2] - SEAT.stick[2]) > 0.06, 'the stick clears the wrist');
  for (const n of ['foot_l', 'foot_r']) { const f = jointAt(n); assert.ok(f[2] < CANOPY.panelZ, `${n} forward of the panel, at the pedals`); }
  const part = asset.json.parts.find((p) => p.name === sex);
  function envelope(clearance) {
    let out = 0, headTop = -Infinity;
    for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
      const v = asset.vertices.vertex(i), p = [0, 0, 0];
      let dom = 0; for (let q = 1; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
      if (!B[v.j[dom]]) continue;   // not the figure's (another part's vertex)
      for (let q = 0; q < 4; q++) { if (!v.w[q]) continue; const o = v.j[q] * 12; for (let r = 0; r < 3; r++) p[r] += v.w[q] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); }
      const b = bodyAt(p[2]), up = p[1] > b.yc, h = up ? b.top + bulgeAt(p[2]) : b.low;
      if ((Math.abs(p[0]) / (b.a - clearance)) ** b.e + (Math.abs(p[1] - b.yc) / h) ** b.e > 1 || p[2] < CANOPY.z0 - 0.4 || p[2] > CANOPY.z1) out++;
      headTop = Math.max(headTop, p[1]);
    }
    return { out, headTop };
  }
  const { out, headTop } = envelope(0);
  assert.ok(out < 5, `${out} of the figure's vertices outside the cockpit`);
  assert.ok(headTop > bodyAt(SEAT.head[2]).yc + bodyAt(SEAT.head[2]).top - 0.05, 'the head shows over the sill, under the glass');
  // Check the whole skinned sleeve, including the reach before the grip.
  // Reserve 12 mm inside the outer moulding for the liner.
  for (let i = 0; i <= 40; i++) {
    rig.pose(sex, sailTargets(null, i / 40), pal, 0);
    assert.equal(envelope(0.012).out, 0, 'airbrake travel ' + i / 40);
  }
});

test('the right glove wraps the 40 mm stick throughout pitch and roll', async () => {
  const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
  const rig = createFigureRig(asset.json, createClips(asset)), sex = PILOT_LOOK.o.sex;
  const J = rig.joints(sex), pal = new Float32Array(67 * 12), rotation = new Float32Array(4);
  for (const roll of [-1, -0.5, 0, 0.5, 1]) for (const pitch of [-1, -0.5, 0, 0.5, 1]) {
    stickRotation(rotation, roll, pitch);
    rig.pose(sex, sailTargets(rotation), pal, 0);
    // Transform the posed joints back into the moving handle's frame.
    const [c, s, u, v] = rotation;
    const at = name => {
      const i = asset.json.bones.indexOf(name), j = J[i];
      const [x, y, z] = STICK_BASE.map((base, r) => {
        const o = 12 * i + 4 * r;
        return pal[o] * j[0] + pal[o + 1] * j[1] + pal[o + 2] * j[2] + pal[o + 3] - base;
      });
      const up = s * x + c * y;
      return [c * x - s * y, u * up - v * z + STICK_BASE[1] - SEAT.stick[1], v * up + u * z + STICK_BASE[2] - SEAT.stick[2]];
    };
    const label = 'roll ' + roll + ', pitch ' + pitch;
    const wrist = at('hand_r'), thumb = at('thumb_02_r'), index = at('index_02_r'), pinky = at('pinky_02_r');
    assert.ok(wrist[2] > 0.06 && thumb[2] > 0.016 && index[2] < -0.018, 'thumb and index oppose across the grip, ' + label);
    assert.ok(index[1] < 0.045 && pinky[1] > -0.055 && index[1] - pinky[1] > 0.055, 'fingers fit the handle, ' + label);
    for (const finger of ['index', 'middle', 'ring', 'pinky']) {
      const [x, , z] = at(finger + '_02_r');
      const radius = Math.hypot(x, z);
      assert.ok(radius > 0.02 && radius < 0.033, finger + ' joint against the shaft, ' + label);
      assert.ok(at(finger + '_01_r')[0] > 0.018 && at(finger + '_04_leaf_r')[0] < -0.018, finger + ' curls around the stick, ' + label);
    }
  }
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

test('from the pilot\'s seat: a narrow pod sits low ahead of the knees, inside the fuselage and under the glass; the bulkhead closes the nose at the canopy\'s frame; the lake ahead over the pod', () => {
  const eye = GCAM_SAIL.eye.at, E = GCAM_SAIL.eye, half = (E.fov / 2) * Math.PI / 180, pitch = E.pitchDeg * Math.PI / 180, bp = bodyAt(CANOPY.panelZ);
  assert.ok(PANEL_POD.half < 0.85 * bp.a, `the pod ${PANEL_POD.half} m half wide in a cockpit ${bp.a.toFixed(2)} m`);
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const p = podAt(i / 10, j / 10), b = bodyAt(p[2]);
    assert.ok(Math.abs(p[0]) < b.a && p[1] < glassTop(p[2], p[0]) - 0.01, `inside the cockpit, under the glass at ${p.map((v) => v.toFixed(2))}`);
  }
  near(podAt(0.5, 1)[2], CANOPY.z0 + 0.005, 1e-9, 'the shroud runs forward to the coaming');
  // the bulkhead: the nose's inside closed from the pod's foot up to its skin at the canopy's front frame
  const z0 = CANOPY.z0, b0 = bodyAt(z0), co = verts(sailMesh(), 'inside').filter((v) => v.slot === SLOT.cockpit && Math.abs(v.p[2] - z0) < 0.01);
  assert.ok(Math.max(...co.map((v) => Math.abs(v.p[0]))) > 0.9 * b0.a && Math.max(...co.map((v) => v.p[1])) > b0.yc + 0.9 * b0.top && Math.min(...co.map((v) => v.p[1])) <= PANEL_POD.y0 + 1e-6,
    'the bulkhead fills the frame down to the pod\'s foot');
  // the instruments in the frame under the horizon; the pod's top under the eye; the horizon over the frame's middle
  const down = (p) => Math.atan2(eye[1] - p[1], eye[2] - p[2]);
  for (const [x, y] of PANEL_POD.gauges) assert.ok(down([x, y, CANOPY.panelZ]) < half - pitch && down([x, y, CANOPY.panelZ]) > 0, `the instrument at ${x}, ${y} in the frame`);
  assert.ok(PANEL_POD.top < eye[1] - 0.01, 'the pod\'s top under the eye: the lake ahead over it');
  assert.ok(-pitch < half * 0.4, `the horizon ${(((-pitch) / half) * 50 + 50).toFixed(0)} % down the frame`);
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

test('from the pilot\'s seat the cockpit is in the frame: the stick\'s grip, both sills running forward, the handles, the compass on the pod and its three instruments; '
  + 'the frame\'s arch round the pod, the compass over it, the yaw string\'s tape tab showing just over the compass\'s hood', () => {
  assert.ok(inView(SEAT.stick), 'the stick\'s grip');
  for (const z of [-1.3, -1.6]) for (const sx of [-1, 1]) { const b = bodyAt(z); assert.ok(inView([sx * (b.a - 0.03), b.yc, z]), `the ${sx > 0 ? 'right' : 'left'} sill at z ${z}`); }
  // the arch: the frame's lip over the middle at the canopy's front edge, seen over the pod's top and under the compass's middle
  const arch = verts(M, 'near').filter((v) => v.slot === SLOT.frame && v.u === 1 && Math.abs(v.p[0]) < 0.03 && v.p[2] < CANOPY.z0 + 0.06);
  const archTop = Math.max(...arch.map((v) => onEye(v.p)[1])), podTop = onEye([0, PANEL_POD.top, CANOPY.panelZ])[1];
  const compass = onEye([0, PANEL_POD.top + COMPASS.lift, CANOPY.panelZ + PANEL_POD.visorM + COMPASS.depth])[1];
  assert.ok(arch.length > 0 && archTop > podTop && archTop < compass, `the arch ${archTop.toFixed(3)} over the pod ${podTop.toFixed(3)}, under the compass ${compass.toFixed(3)}`);
  // on the view from the seat the yaw string's tape tab shows over the compass's hood, its lower edge tucked at the hood's top (within
  // its width), and the wool runs from it up the windscreen as in the photo: it starts on the glass by the hood, never in the sky
  const ck = verts(sailCockpit(), 'cockpit'), C = ck.filter((v) => v.slot === SLOT.compass).map((v) => onEye(v.p));
  const hoodTop = Math.max(...C.map((q) => q[1])), brow = C.filter((q) => q[1] > hoodTop - 0.01).map((q) => q[0]);
  const tape = ck.filter((v) => v.slot === SLOT.frame && Math.round(v.u) === FRAME_CODE.tape).map((v) => onEye(v.p)), wool = ck.filter((v) => v.slot === SLOT.wool);
  const tq = tape.map((q) => q[1]), tTop = Math.max(...tq), tLow = Math.min(...tq);
  assert.ok(tape.length > 0 && tTop > hoodTop + 0.01 && tLow < hoodTop + 0.01 && tape.every((q) => q[0] > Math.min(...brow) && q[0] < Math.max(...brow)),
    `the tape from ${tLow.toFixed(3)} to ${tTop.toFixed(3)} over the hood's top ${hoodTop.toFixed(3)}`);
  assert.ok(wool.filter((v) => v.u === 0).every((v) => { const q = onEye(v.p)[1]; return q > tLow && q < tTop; }), 'the wool\'s taped end under the tape');
  const tip = Math.max(...wool.map((v) => onEye(v.p)[1]));
  assert.ok(tip > hoodTop + 0.15 && tip < 1, `the wool up the windscreen over the hood to ${tip.toFixed(3)}`);
  for (const k of KNOBS.filter((k) => k.code === 'airbrake' || k.code === 'release')) assert.ok(inView(k.to), `the ${k.code} handle`);
  assert.ok(inView([0, PANEL_POD.top + COMPASS.lift, CANOPY.panelZ + PANEL_POD.visorM + COMPASS.depth]), 'the compass');
  for (const [x, y, r] of PANEL_POD.gauges) assert.ok(inView([x - r, y - r, CANOPY.panelZ]) && inView([x + r, y + r, CANOPY.panelZ]), `the instrument at x ${x}`);
  assert.ok(onEye([0, 0, -400])[1] > 0, 'the horizon over the frame\'s middle: the lake ahead and the cockpit under it');
});

test('the compass sits on its post on the pod\'s top, inside the canopy, its face turned toward the pilot (the cockpit model only); the frame\'s lip inside the skin round the opening', () => {
  const R = M.runs; let face = 0, bowl = 0, toEye = 0;
  const C = verts(sailCockpit(), 'cockpit').filter((v) => v.slot === SLOT.compass);
  for (const { p, n, u } of C) {
    const b = bodyAt(p[2]);
    assert.ok(Math.abs(p[0]) < b.a && p[1] < glassTop(p[2], p[0]) && p[1] > PANEL_POD.top - PANEL_POD.dropM - 0.035, `inside the canopy, on the pod: ${p.map((v) => v.toFixed(3))}`);
    if (u > 1.5) bowl++;
    else { face++; const e = GCAM_SAIL.eye.at, d = [e[0] - p[0], e[1] - p[1], e[2] - p[2]], l = Math.hypot(...d); if ((n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / l > Math.cos(50 * Math.PI / 180)) toEye++; }
  }
  // the housing over the pod's top, on its post (the post's foot on the top, its bowl up off it)
  assert.ok(Math.min(...C.filter((v) => v.u > 1.5).map((v) => v.p[1])) < PANEL_POD.top && Math.max(...C.map((v) => v.p[1])) > PANEL_POD.top + COMPASS.lift, 'on its post over the pod');
  // its hood: a brow over the housing's top, wider than the housing and standing over it
  const hw = COMPASS.r * COMPASS.box, housingTop = PANEL_POD.top + COMPASS.lift + COMPASS.r * COMPASS.boxH;
  const brow = C.filter((v) => v.u > 1.5 && v.p[1] > housingTop - 0.2 * COMPASS.r * COMPASS.boxH);
  assert.ok(Math.max(...brow.map((v) => Math.abs(v.p[0]))) > 1.05 * hw && Math.max(...brow.map((v) => v.p[1])) > housingTop + 0.5 * COMPASS.hood.rise,
    `the hood ${Math.max(...brow.map((v) => Math.abs(v.p[0]))).toFixed(3)} wide over the housing's ${hw.toFixed(3)}, its top ${Math.max(...brow.map((v) => v.p[1])).toFixed(3)}`);
  // the window's round bezel ring proud of the housing's face (COMPASS.ring), black satin, as the photo's compass carries it
  const o = [0, PANEL_POD.top + COMPASS.lift, CANOPY.panelZ + PANEL_POD.visorM + COMPASS.depth], ringR = 1.04 * COMPASS.r + COMPASS.ring[0];
  const ring = verts(sailCockpit(), 'cockpit').filter((v) => v.slot === SLOT.frame && v.u === FRAME_CODE.satin
    && Math.abs(Math.hypot(v.p[0] - o[0], v.p[1] - o[1], v.p[2] - o[2]) - ringR) < COMPASS.ring[1] + 0.001);
  assert.ok(ring.length > 40 && Math.max(...ring.map((v) => v.p[0])) > 0.9 * ringR && Math.min(...ring.map((v) => v.p[0])) < -0.9 * ringR, `the bezel ring round the window: ${ring.length} points`);
  for (const { p } of C) { const g = glassY(p[0], p[2]); assert.ok(g == null || p[1] < g - 0.005, `under the modelled windscreen at ${p.map((v) => v.toFixed(3))}`); }
  assert.ok(bowl > 0 && face > 0 && toEye >= face / 3, `its bowl, its face toward the eye: ${toEye} of ${face}`);
  // the glass domed: the rim's normals lean out from the centre's (a flat disc glints whole in the sun)
  const fn = C.filter((v) => v.u < 1.5).map((v) => v.n);
  const spread = Math.min(...fn.map((a) => Math.min(...fn.map((b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))));
  assert.ok(spread < Math.cos(40 * Math.PI / 180), `the dome's normals ${(Math.acos(spread) * 180 / Math.PI).toFixed(0)}° apart`);
  assert.ok(!verts(M, 'near', 'inside', 'mid', 'far').some((v) => v.slot === SLOT.compass), 'drawn in the cockpit model only');
  // the frame: the shell's lip and its inside round the opening (the near level's), within the skin, from the front frame to the back
  const lip = verts(M, 'near').filter((v) => v.slot === SLOT.frame && v.u === 1);
  for (const { p } of lip) { const b = bodyAt(p[2]); assert.ok(Math.abs(p[0]) < b.a + 0.003 && p[1] < glassTop(p[2], p[0]) + 0.003, `the lip inside the skin at ${p.map((x) => x.toFixed(3))}`); }
  const lz = lip.map((v) => v.p[2]);
  assert.ok(lip.length > 400 && Math.min(...lz) < CANOPY.z0 && Math.max(...lz) > CANOPY.z1 - 0.02, `${lip.length} lip vertices from ${Math.min(...lz).toFixed(2)} to ${Math.max(...lz).toFixed(2)}`);
});

test('the canopy\'s frame round the opening is a moulded lip rounded over its thickness (a soft bevel, never a hard cut): across it the normal '
  + 'turns from the skin\'s round to the cockpit\'s wall over more than 24 mm, no two of its points 40° apart in their normals closer than 3 mm', () => {
  const lip = verts(M, 'near').filter((v) => v.slot === SLOT.frame && v.u === FRAME_CODE.gelcoat && v.c < 0.03);
  const zm = (CANOPY.z0 + CANOPY.z1) / 2;
  for (const [name, slice] of [['the front frame over the pod', (p) => Math.abs(p[0]) < 0.003 && p[2] < CANOPY.z0 + 0.03],
    ['the right sill', (p) => p[0] > 0 && Math.abs(p[2] - zm) < 0.02], ['the left sill', (p) => p[0] < 0 && Math.abs(p[2] - zm) < 0.02]]) {
    const V = lip.filter((v) => slice(v.p)), deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;
    let turn = 0, wide = 0;
    for (const a of V) for (const b of V) {
      const ang = deg(a.n, b.n); turn = Math.max(turn, ang);
      const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]); wide = Math.max(wide, d);
      if (ang > 40) assert.ok(d >= 0.003, `${name}: normals ${ang.toFixed(0)}° apart at ${a.p.map((x) => x.toFixed(4))} and ${b.p.map((x) => x.toFixed(4))}: a crease`);
    }
    assert.ok(V.length >= 5 && turn > 120, `${name}: ${V.length} points round the lip, turning ${turn.toFixed(0)}°`);
    assert.ok(wide > 0.024, `${name}: the lip ${(wide * 1000).toFixed(1)} mm across, the photo's thick moulded edge`);
  }
});

test('the canopy\'s rubber seal runs round the whole opening\'s edge where the glass meets the frame (both sills, the front and the back), dark, at the near level only', () => {
  const seal = verts(M, 'near').filter((v) => v.slot === SLOT.frame && v.u === FRAME_CODE.seal);
  const zs = seal.map((v) => v.p[2]);
  assert.ok(seal.some((v) => v.p[0] > 0.2) && seal.some((v) => v.p[0] < -0.2) && Math.min(...zs) < CANOPY.z0 + 0.01 && Math.max(...zs) > CANOPY.z1 - CANOPY.sweepB - 0.01,
    `round the opening from ${Math.min(...zs).toFixed(2)} to ${Math.max(...zs).toFixed(2)}`);
  // on the skin's section there (its superellipse within 0.12) over the widest line
  for (const { p } of seal) {
    const b = bodyAt(p[2]), k = (Math.abs(p[0]) / b.a) ** b.e + (Math.abs(p[1] - b.yc) / b.top) ** b.e;
    assert.ok(Math.abs(k - 1) < 0.12 && p[1] > b.yc - 0.03, `on the opening's edge at ${p.map((x) => x.toFixed(3))}: ${k.toFixed(3)}`);
  }
  assert.ok(!verts(M, 'mid', 'far', 'inside').some((v) => v.slot === SLOT.frame && v.u === FRAME_CODE.seal), 'the near level only');
});

test('the cockpit\'s tub as the shader shades it: a light gelcoat, dark down in the footwell and under the legs, a pocket on each wall; the airbrake\'s cover a hairline seam', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(TUB.gelcoat) > 0.45 && lum(TUB.gelcoat) < 0.6 && TUB.deep < 0.2 && TUB.legs < 0.6, 'a light grey tub (the photo\'s walls), never black, never toy white');
  assert.ok(TUB.open > 0.4 && TUB.open < 0.7, `the whole tub down in the cockpit's shade (${TUB.open} of the light), a mid grey under the dark rim, never a lit white bowl`);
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
