// The hang glider's pilot (v2/render/gliderPilot.js): the kayakers' own figure posed in the wing frame, against the wing's mesh
// (v2/render/gliderMesh.js): the hands on the basetube prone and on the uprights standing, the prone body inside the harness's pod, the head inside the helmet, the
// feet on the ground when the pilot stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset, CLASSES } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { pilotTargets, headRows, PILOT_LOOK, HANDS } from '../render/gliderPilot.js';
import { POD, PILOT, HANG } from '../render/gliderMesh.js';
import { POLARS } from '../sim/glider/polars.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const rig = createFigureRig(asset.json, createClips(asset)), B = asset.json.bones, sex = PILOT_LOOK.o.sex;
const part = asset.json.parts.find((p) => p.name === sex), J = rig.joints(sex);
const ARM_HEAD = new Set(B.map((n, i) => (/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|neck|Head/i.test(n) ? i : -1)).filter((i) => i >= 0));
const HEAD = new Set(B.map((n, i) => (/^Head$/.test(n) ? i : -1)).filter((i) => i >= 0));
// the posed figure: each vertex's place in the wing frame and its dominant slot
function posed(k) {
  const pal = new Float32Array(67 * 12); rig.pose(sex, pilotTargets(k), pal, 0);
  const out = [];
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i), p = [0, 0, 0]; let dom = 0;
    for (let q = 0; q < 4; q++) { if (v.w[q] > v.w[dom]) dom = q; if (!v.w[q]) continue; const o = v.j[q] * 12; for (let r = 0; r < 3; r++) p[r] += v.w[q] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); }
    out.push({ p, slot: v.j[dom], cls: v.cls });
  }
  return { out, pal };
}
const jointAt = (pal, name) => { const i = B.indexOf(name), o = i * 12, q = J[i]; return [0, 1, 2].map((r) => pal[o + r * 4] * q[0] + pal[o + r * 4 + 1] * q[1] + pal[o + r * 4 + 2] * q[2] + pal[o + r * 4 + 3]); };

test('the wrists reach their grips through the whole upright turn', () => {
  for (const k of [0, 0.3, 0.5, 0.7, 1]) {
    const { pal } = posed(k), T = pilotTargets(k);
    for (const [i, name] of [[0, 'hand_l'], [1, 'hand_r']]) {
      const w = jointAt(pal, name), d = Math.hypot(w[0] - T.hands[i][0], w[1] - T.hands[i][1], w[2] - T.hands[i][2]);
      assert.ok(d < 0.02, `k ${k} ${name}: ${(d * 100).toFixed(1)} cm off its grip`);
    }
  }
});

test('prone, the torso and the legs are inside the harness\'s pod (only the arms and the head come out)', () => {
  const { out } = posed(0);
  // the pod's ring at z: the stations' centre and half sizes interpolated (a superellipse of exponent e)
  const ring = (z) => { let k = 0; while (k < POD.length - 2 && POD[k + 1].z < z) k++; const a = POD[k], b = POD[k + 1], t = Math.max(0, Math.min(1, (z - a.z) / (b.z - a.z)));
    const m = (f) => a[f] + (b[f] - a[f]) * t; return { y: m('y'), a: m('a'), b: m('b'), e: m('e') }; };
  let worst = -Infinity, n = 0;
  for (const { p, slot } of out) {
    if (ARM_HEAD.has(slot)) continue;
    n++;
    assert.ok(p[2] > POD[0].z && p[2] < POD.at(-1).z, `a body point at z ${p[2].toFixed(3)} past the pod's ends`);
    const r = ring(p[2]), f = Math.abs(p[0] / r.a) ** r.e + Math.abs((p[1] - r.y) / r.b) ** r.e;
    worst = Math.max(worst, f);
  }
  assert.ok(n > 1000, `${n} body points`);
  assert.ok(worst <= 1, `the body reaches ${worst.toFixed(3)} of the pod's section (1: its skin)`);
});

test('the head is inside the full-face helmet the head carries', () => {
  for (const k of [0, 1]) {
    const { out, pal } = posed(k), hi = B.indexOf('Head'), H = headRows(pal, hi * 12, J[hi], rig.scale(sex), new Float32Array(12)), C = PILOT.helmet;
    let worst = 0;
    for (const { p, slot, cls } of out) {
      if (!HEAD.has(slot) || cls === CLASSES.paddler_hat) continue;   // the cap is not drawn (render/gliderPilot.js)
      const d = [p[0] - H[3], p[1] - H[7], p[2] - H[11]], l = [0, 1, 2].map((c) => d[0] * H[c] + d[1] * H[4 + c] + d[2] * H[8 + c]);   // into the head's frame (the rows' transpose)
      if (l[1] < C.c[1] - C.r[1] * Math.cos(Math.PI - C.openRad)) continue;   // below the neck opening
      worst = Math.max(worst, ((l[0] - C.c[0]) / C.r[0]) ** 2 + ((l[1] - C.c[1]) / C.r[1]) ** 2 + ((l[2] - C.c[2]) / C.r[2]) ** 2);
    }
    assert.ok(worst > 0.2 && worst <= 1, `k ${k}: the head reaches ${worst.toFixed(3)} of the helmet (1: its shell)`);
  }
});

test('standing, the soles are on the ground under the wing (the flight model\'s feet, footM under the centre of gravity)', () => {
  const { out } = posed(1);
  let low = Infinity; for (const { p } of out) low = Math.min(low, p[1]);
  assert.ok(Math.abs(low + POLARS.hang.footM) < 0.06, `the lowest sole at ${low.toFixed(3)} m (the ground at ${-POLARS.hang.footM})`);
});

test('prone, both hands hold the basetube a shoulder\'s width apart; standing, both hold the uprights at shoulder height', () => {
  const F = HANG.frame, onBar = (w) => w[1] > F.base[1] && w[1] < F.base[1] + 0.09 && Math.abs(w[2] - F.base[2]) < 0.08 && Math.abs(w[0]) > 0.2 && Math.abs(w[0]) < F.base[0] - 0.1;
  const upAt = (w, side) => { const u = (w[1] - F.base[1]) / (F.top[1] - F.base[1]), x = side * (F.base[0] + (F.top[0] - F.base[0]) * u); return Math.abs(u - HANDS.upAt) < 0.03 && Math.abs(w[0] - x) < 0.06; };
  const { pal: p0 } = posed(0), { pal: p1 } = posed(1);
  for (const [name, side] of [['hand_l', -1], ['hand_r', 1]]) {
    const w0 = jointAt(p0, name), w1 = jointAt(p1, name);
    assert.ok(onBar(w0), `prone ${name} at ${w0.map((v) => v.toFixed(2))}`);
    assert.ok(Math.sign(w0[0]) === side, `${name} on its own side`);
    assert.ok(upAt(w1, side), `standing ${name} at ${w1.map((v) => v.toFixed(2))}`);
  }
});

test('for the landing the hands move one at a time: the left leaves the bar first, the right only once the left is on its upright', () => {
  const T = (k) => pilotTargets(k).hands, still = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9;
  const prone = T(0);
  const midLeft = (HANDS.left[0] + HANDS.left[1]) / 2;
  assert.ok(!still(T(midLeft)[0], prone[0]) && still(T(midLeft)[1], prone[1]), 'the left hand moves while the right holds the bar');
  assert.ok(HANDS.right[0] >= HANDS.left[1], 'the right waits for the left');
  const midRight = (HANDS.right[0] + HANDS.right[1]) / 2;
  assert.ok(still(T(midRight)[0], T(1)[0]) && !still(T(midRight)[1], T(1)[1]), 'the left is on its upright while the right moves');
});
