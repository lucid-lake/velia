// The hang glider's pilot (v2/render/gliderPilot.js): the kayakers' own figure posed in the wing frame, against the wing's mesh
// (v2/render/gliderMesh.js): the hands on the basetube prone and on the uprights standing, the prone body inside the harness's pod, the head inside the helmet, the
// feet on the ground when the pilot stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset, CLASSES } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { pilotTargets, headRows, PILOT_LOOK, HANDS, pilotSkinWgsl, underBalaclava, underGlove, hiddenInPod, eyeInHead, onSeatHarness, SEAT_HARNESS, COCKPIT_BOUNCE,
  SHIRT, shirtLine, inShirt, JEANS, inJeans, LOOK, pilotLook, underBoot, BOOT } from '../render/gliderPilot.js';
import { sailTargets } from '../render/sailplaneMesh.js';
import { GCAM_SAIL, createGliderCam } from '../sim/gliderCam.js';
import { poseRows } from '../sim/kayak-clip.js';
import { linear } from '../sim/kayaks.js';
import { POD, PILOT, HANG, HANG_PT, SLOT, VF, CURTAIN, curtainAt } from '../render/gliderMesh.js';
import { HARNESS, BUCKLE, ARMHOLE_M } from '../render/glider.js';
import { BODY } from '../render/pilotLight.js';
import { POLARS } from '../sim/glider/polars.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { hangMesh } from './helpers/crafts.mjs';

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

test('prone, the torso from the chest back and the legs are inside the harness\'s pod (the shoulders, the arms and the head come out)', () => {
  const { out } = posed(0);
  // the pod's ring at z: the stations' centre and half sizes interpolated (a superellipse of exponent e)
  const ring = (z) => { let k = 0; while (k < POD.length - 2 && POD[k + 1].z < z) k++; const a = POD[k], b = POD[k + 1], t = Math.max(0, Math.min(1, (z - a.z) / (b.z - a.z)));
    const m = (f) => a[f] + (b[f] - a[f]) * t; return { y: m('y'), a: m('a'), b: m('b'), e: m('e') }; };
  let worst = -Infinity, n = 0;
  for (const { p, slot } of out) {
    if (ARM_HEAD.has(slot) || p[2] < POD[2].z) continue;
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

// the pod's ring at z (the stations interpolated)
const podRing = (z) => { let k = 0; while (k < POD.length - 2 && POD[k + 1].z < z) k++; const a = POD[k], b = POD[k + 1], t = Math.max(0, Math.min(1, (z - a.z) / (b.z - a.z)));
  const m = (f) => a[f] + (b[f] - a[f]) * t; return { y: m('y'), a: m('a'), b: m('b'), e: m('e') }; };

test('the light\'s capsules stand on the posed figure: the shoulder, the elbow and the wrist within 3 cm of its joints', () => {
  const { pal } = posed(0);
  const [upper, fore] = [BODY[3], BODY[4]];
  for (const [p, name] of [[upper[0], 'upperarm_r'], [upper[1], 'lowerarm_r'], [fore[1], 'hand_r']]) {
    const j = jointAt(pal, name), d = Math.hypot(p[0] - j[0], p[1] - j[1], p[2] - j[2]);
    assert.ok(d < 0.03, `${name}: the capsule's end ${(d * 100).toFixed(1)} cm from the joint`);
  }
});

test('the harness: a pod shell narrow at the shoulders, fullest at the hips, tapering past the feet to a tail fairing; the carabiner over the back on its straps', () => {
  const { out } = posed(0);
  let feet = -Infinity; for (const { p } of out) feet = Math.max(feet, p[2]);
  const end = POD.at(-1).z, full = Math.max(...POD.map((r) => r.a));
  assert.ok(end - feet > 0.3 && end - feet < 0.5, `the tail's end ${(end - feet).toFixed(2)} m past the toes`);
  const r = podRing(end - 0.1), hips = podRing(0.2), shoulders = podRing(-0.45);
  assert.ok(r.a < 0.35 * full && r.b < 0.35 * Math.max(...POD.map((q) => q.b)), `a tenth of a metre from its end the fairing ${(r.a / full).toFixed(2)} of the fullest width: tapered, never a blunt bag`);
  assert.ok(shoulders.a < hips.a && hips.a >= 0.97 * full, `narrow over the shoulders (${shoulders.a.toFixed(3)}), fullest at the hips (${hips.a.toFixed(3)})`);
  const m = hangMesh(), K = HANG_PT.carabiner, ring = [];
  for (let i = 0; i < m.runs.near.count; i++) if (m.data[i * VF + 6] === SLOT.carabiner) ring.push([m.data[i * VF], m.data[i * VF + 1], m.data[i * VF + 2]]);
  assert.ok(ring.length > 50, `${ring.length} carabiner vertices`);
  const c = [0, 1, 2].map((r) => ring.reduce((s, p) => s + p[r], 0) / ring.length);
  assert.ok(Math.hypot(c[0] - K[0], c[1] - K[1], c[2] - K[2]) < 0.01, 'the carabiner where the straps meet');
  const top = podRing(K[2]); assert.ok(K[1] - (top.y + top.b) > 0.15, 'over the pilot\'s back, clear of it');
  // each suspension strap ends on the pod's skin (its section's superellipse within 15 %)
  for (const e of HANG_PT.suspension) { const r = podRing(e[2]), f = Math.abs(e[0] / r.a) ** r.e + Math.abs((e[1] - r.y) / r.b) ** r.e; assert.ok(Math.abs(f - 1) < 0.15, `a strap's end at ${e} on the pod (${f.toFixed(2)})`); }
});

// a full-face hang-gliding helmet's shape (the Charly Insider's, the Icaro Divo's): a close shell, a long chin bar tapering to a narrow
// prow ahead of the visor, a wide visor over the face, no tail behind
test('the full-face helmet is a hang-gliding one: 20 to 22 cm wide, 24 to 26.5 cm tall, 29 to 32 cm long; its chin bar tapers to a prow ahead of a wide visor', () => {
  const m = hangMesh(), at = (slot) => {   // a slot's vertices of the near level, the chin curtain (c = 1) left out
    const q = []; for (let i = 0; i < m.runs.near.count; i++) if (m.data[i * VF + 6] === slot && m.data[i * VF + 8] < 0.5) q.push([0, 1, 2].map((r) => m.data[i * VF + r]));
    return q;
  };
  const shell = at(SLOT.helmet), visor = at(SLOT.visor), span = (q, r) => Math.max(...q.map((p) => p[r])) - Math.min(...q.map((p) => p[r]));
  const [w, h, l] = [0, 1, 2].map((r) => span(shell, r));
  assert.ok(w > 0.20 && w < 0.22, `${(w * 100).toFixed(1)} cm wide`);
  assert.ok(h > 0.24 && h < 0.265, `${(h * 100).toFixed(1)} cm tall`);
  assert.ok(l > 0.29 && l < 0.32, `${(l * 100).toFixed(1)} cm long`);
  const front = Math.max(...shell.map((p) => p[2])), prow = shell.filter((p) => p[2] > front - 0.02);
  assert.ok(span(prow, 0) < 0.4 * w, `the prow ${(span(prow, 0) * 100).toFixed(1)} cm across (the shell ${(w * 100).toFixed(1)})`);
  assert.ok(Math.max(...prow.map((p) => p[1])) < Math.min(...visor.map((p) => p[1])), 'the prow below the visor');
  assert.ok(front - Math.max(...visor.map((p) => p[2])) > 0.025, `the chin bar ${((front - Math.max(...visor.map((p) => p[2]))) * 100).toFixed(1)} cm ahead of the visor`);
  // the visor seen from ahead: its triangles' area over the shell's front (width × height), a third of it or more
  let a = 0; for (let i = 0; i < visor.length; i += 3) { const [p, q, r] = visor.slice(i, i + 3); a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2; }
  assert.ok(a / (w * h) > 0.32, `the visor ${(a * 1e4).toFixed(0)} cm² from ahead, ${(100 * a / (w * h)).toFixed(0)} % of the shell's front`);
  assert.ok(PILOT.helmet.c[2] - Math.min(...shell.map((p) => p[2])) < PILOT.helmet.r[2] + 0.002, 'no tail behind the shell');
});

test('the figure\'s own skin pipeline builds: every line it swaps in the kayaks\' skin is there', () => {
  assert.doesNotThrow(() => pilotSkinWgsl('struct Frame { x: f32 }'));
});

test('the balaclava covers the neck and the head, never the shoulders past the neck or the arms (in the bind frame, where the shader paints it)', () => {
  const miss = { neck: 0, arm: 0 };
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    const n = B[v.j[dom]], on = underBalaclava(v.p);
    if (/^neck/.test(n) && !on) miss.neck++;
    if ((/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/.test(n) || (/clavicle/.test(n) && Math.abs(v.p[0]) > 0.11)) && on) miss.arm++;
  }
  assert.equal(miss.neck, 0, `${miss.neck} neck vertices bare under the helmet's opening`);
  assert.equal(miss.arm, 0, `${miss.arm} shoulder and arm vertices painted black`);
});

test('the sailplane\'s capped pilot: no balaclava (a bare face and neck under the cap), the white cockpit\'s warm bounce', () => {
  let n = 0;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) if (underBalaclava(asset.vertices.vertex(i).p, true)) n++;
  assert.equal(n, 0, `${n} vertices under a balaclava with the cap on`);
  assert.ok(COCKPIT_BOUNCE.warm[0] > COCKPIT_BOUNCE.warm[2] && COCKPIT_BOUNCE.k >= 0.2 && COCKPIT_BOUNCE.k <= 0.6, 'a warm bounce, a fair share of the sun');
});

test('the sailplane\'s four-point harness lies on the torso: its straps over the chest and the shoulders, its lap belt across the hips; never on the arms, the hands, the head or the legs', () => {
  const n = { web: 0, chest: 0, wrong: 0, buckle: 0, over: 0, neck: 0 };
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    const b = B[v.j[dom]], h = onSeatHarness(v.p);
    if (h.web) { n.web++; if (/spine|clavicle/.test(b)) n.chest++; if (/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|Head|calf|foot/.test(b)) n.wrong++;
      if (v.p[1] > 1.52 && /clavicle|spine_03/.test(b)) n.over++; if (/neck/.test(b)) n.neck++; }
    if (h.buckle) n.buckle++;
  }
  assert.ok(n.chest > 100 && n.buckle > 5, `${n.chest} strap vertices on the chest, ${n.buckle} on the buckle`);
  assert.equal(n.wrong, 0, `${n.wrong} strap vertices on the arms, the head or the legs`);
  // each strap runs on over the shoulder's top to the pack behind it, where a side camera sees it cross the shoulder, short of the neck
  assert.ok(n.over > 20, `${n.over} strap vertices over the shoulders' top`);
  assert.ok(n.neck < n.over / 4, `${n.neck} on the neck`);
  assert.ok(SEAT_HARNESS.webM >= 0.035, 'webbing a real harness\'s width');
});

test('every pilot wears gloves: each hand and finger is gloved (in the bind frame, where the shader paints it), '
  + 'the glove\'s gauntlet over the sleeve\'s cuff, never the upper arm, the body or the head', () => {
  const n = { hand: 0, bare: 0, wrong: 0 }, cuff = PILOT_LOOK.cut.cuff;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    const b = B[v.j[dom]], on = underGlove(v.p, cuff);
    if (/hand|thumb|index|middle|ring|pinky/.test(b)) { n.hand++; if (!on) n.bare++; }
    if (/upperarm|spine|pelvis|neck|Head|clavicle|thigh|calf|foot/.test(b) && on) n.wrong++;
  }
  assert.ok(n.hand > 50, `${n.hand} hand vertices`);
  assert.equal(n.bare, 0, `${n.bare} of ${n.hand} hand vertices bare`);
  assert.equal(n.wrong, 0, `${n.wrong} vertices off the hands and forearms gloved`);
});

test('prone in the pod the calves and the feet are not drawn (the pod hides them); standing, and seated under a paraglider, all of the legs are', () => {
  const legs = { prone: 0, standing: 0, para: 0, n: 0, thighs: 0 };
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    const n = B[v.j[dom]];
    if (/calf|foot|ball/.test(n)) { legs.n++; if (hiddenInPod(v.p, 0)) legs.prone++; if (hiddenInPod(v.p, 1)) legs.standing++; if (hiddenInPod(v.p, -0.6)) legs.para++; }
    if (/spine|pelvis|clavicle|upperarm|hand|Head/.test(n) && hiddenInPod(v.p, 0)) legs.thighs++;
  }
  assert.ok(legs.prone >= 0.97 * legs.n, `prone: ${legs.prone} of ${legs.n} calf and foot vertices hidden`);
  assert.equal(legs.standing + legs.para, 0, 'standing or seated, no leg hidden');
  assert.equal(legs.thighs, 0, 'the body above the hips always drawn');
});

test('the helmet\'s chin curtain closes its neck opening round the neck: the neck fills its ring, no jaw or neck below the cloth past it', () => {
  const { out, pal } = posed(0), hi = B.indexOf('Head'), H = headRows(pal, hi * 12, J[hi], rig.scale(sex), new Float32Array(12)), N = CURTAIN.neck;
  const S = []; for (let i = 0; i < 360; i++) for (let j = 0; j <= 40; j++) S.push(curtainAt(i / 360, j / 40));
  const at = []; let pokes = 0, worst = 0;
  for (const { p, slot } of out) {
    const d = [p[0] - H[3], p[1] - H[7], p[2] - H[11]], l = [0, 1, 2].map((c) => d[0] * H[c] + d[1] * H[4 + c] + d[2] * H[8 + c]);
    if (l[1] > N.y - 0.03 && l[1] < N.y + 0.06) at.push(l);   // the body from just under the ring to 6 cm over it (the neck, the throat, the jaw)
    if ((l[0] / N.rx) ** 2 + ((l[2] - N.z) / N.rz) ** 2 < 1 || !/^(neck|Head)/.test(B[slot])) continue;
    let best = Infinity, y = 0; for (const q of S) { const e = Math.hypot(q[0] - l[0], q[2] - l[2]); if (e < best) { best = e; y = q[1]; } }
    if (best < 0.006 && l[1] < y - 0.002) { pokes++; worst = Math.max(worst, y - l[1]); }
  }
  // looking up through the ring: every point of it within 1.5 cm of the body there (the neck and the jaw fill it; no void beside them)
  let gap = 0;
  for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) {
    const x = (i / 10) * N.rx, z = N.z + (k / 10) * N.rz; if ((i / 10) ** 2 + (k / 10) ** 2 >= 1) continue;
    let best = Infinity; for (const l of at) best = Math.min(best, Math.hypot(l[0] - x, l[2] - z)); gap = Math.max(gap, best);
  }
  assert.ok(gap < 0.015, `a void ${(gap * 100).toFixed(1)} cm across inside the ring`);
  assert.equal(pokes, 0, `${pokes} jaw or neck points under the cloth past the ring (by ${(worst * 1000).toFixed(1)} mm)`);
});

test('the harness\'s shoulder straps run from the back over the shoulder to the chest strap clear of the armholes, the buckle between them on the chest', () => {
  const arm = BODY[3], seg = (q) => { const [a, b] = arm, ba = b.map((v, i) => v - a[i]), t = Math.max(0, Math.min(1, ba.reduce((s, v, i) => s + v * (q[i] - a[i]), 0) / ba.reduce((s, v) => s + v * v, 0))); return Math.hypot(...q.map((v, i) => v - (a[i] + ba[i] * t))); };
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const end = HANG_PT.suspension[0], half = HARNESS.webM / 2;
  let near = Infinity;
  for (let z = -0.43; z <= end[2]; z += 0.01) {   // along the back: the strap's edge toward the arm, on the pod's skin over the strap's line
    const x = HARNESS.chestX[0] + (end[0] - HARNESS.chestX[0]) * ss(-0.43, end[2], z) + half, r = podRing(z), y = r.y + r.b * (1 - Math.abs(x / r.a) ** r.e) ** (1 / r.e);
    near = Math.min(near, seg([x, y, z]));
  }
  for (let z = -0.43; z <= HARNESS.chestZ; z += 0.01) {   // under the chest
    const x = HARNESS.chestX[0] + (HARNESS.chestX[1] - HARNESS.chestX[0]) * ss(-0.43, HARNESS.chestZ, z) + half, r = podRing(z), y = r.y - r.b * (1 - Math.abs(x / r.a) ** r.e) ** (1 / r.e);
    near = Math.min(near, seg([x, y, z]));
  }
  assert.ok(near > ARMHOLE_M + 0.01, `a strap's edge ${(near * 100).toFixed(1)} cm from the arm (the armhole ${(ARMHOLE_M * 100).toFixed(1)} cm)`);
  const r = podRing(HARNESS.chestZ);
  assert.ok(BUCKLE.body[0] < HARNESS.chestX[1] - half && HARNESS.chestX[1] + half < r.a, 'the buckle between the straps, the straps on the chest');
  // the buckle's parts inside its body: the tongue, its bar slot in the tongue, the squeeze tabs beside the tongue; the body wider than the strap
  assert.ok(BUCKLE.tongue[0] < BUCKLE.body[0] && BUCKLE.tongue[1] < BUCKLE.body[1], 'the tongue inside the body');
  assert.ok(BUCKLE.slot[0] < BUCKLE.tongue[0] && BUCKLE.slot[2] + BUCKLE.slot[1] < BUCKLE.tongue[1], 'the bar slot inside the tongue');
  assert.ok(BUCKLE.tabs[0] > BUCKLE.tongue[0] && BUCKLE.tabs[0] + BUCKLE.tabs[1] < BUCKLE.body[0], 'the tabs between the tongue and the body\'s edge');
  assert.ok(BUCKLE.tabs[2] < BUCKLE.body[1] - BUCKLE.corner, 'the tabs inside the body\'s straight sides');
  assert.ok(BUCKLE.body[1] > HARNESS.chestWebM / 2, 'the body wider than the chest strap');
});

test('from the sailplane\'s seat the eye is in the pilot\'s own head (its head not drawn there); from the chase it is not', () => {
  const pal = new Float32Array(67 * 12); rig.pose(sex, sailTargets(), pal, 0);
  const hi = B.indexOf('Head'), H = headRows(pal, hi * 12, J[hi], rig.scale(sex), new Float32Array(12));
  // the airframe banked 30° and moved: the eye and the head carried by the same rows
  const a = 30 * Math.PI / 180, rows = new Float32Array([1, 0, 0, 500, 0, Math.cos(a), -Math.sin(a), 800, 0, Math.sin(a), Math.cos(a), -300]);
  const world = (p) => [0, 1, 2].map((r) => rows[r * 4] * p[0] + rows[r * 4 + 1] * p[1] + rows[r * 4 + 2] * p[2] + rows[r * 4 + 3]);
  assert.ok(eyeInHead(rows, H, world(GCAM_SAIL.eye.at)), 'the pilot\'s view');
  const C = GCAM_SAIL.chase;
  assert.ok(!eyeInHead(rows, H, world([0, C.up, C.back])), 'the chase');
  assert.ok(!eyeInHead(rows, H, world([0, 0.2, -2.0])), 'over the panel: not in the head');
});

test('the sailplane\'s pilot\'s-eye camera sits at the reclined pilot\'s own eyes: their height (never over them, the old upright seat\'s), a hand ahead of them', () => {
  const pal = new Float32Array(67 * 12); rig.pose(sex, sailTargets(), pal, 0);
  const e = [0, 0, 0]; let n = 0;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); if (v.cls !== CLASSES.paddler_eyes) continue; n++;
    for (let q = 0; q < 4; q++) { if (!v.w[q]) continue; const o = v.j[q] * 12; for (let r = 0; r < 3; r++) e[r] += v.w[q] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); }
  }
  const eyes = e.map((x) => x / n), at = GCAM_SAIL.eye.at;
  assert.ok(n > 100 && Math.abs(at[0] - eyes[0]) < 0.01, `on the pilot's middle (${n} eye points)`);
  assert.ok(at[1] <= eyes[1] + 0.01 && at[1] >= eyes[1] - 0.03, `the eye's height ${at[1]} at the pilot's eyes' ${eyes[1].toFixed(3)}`);
  assert.ok(eyes[2] - at[2] > 0.05 && eyes[2] - at[2] < 0.15, `${((eyes[2] - at[2]) * 100).toFixed(1)} cm ahead of the eyes (out of the head, short of the panel)`);
});

test('the wave after a crash: the right hand rises over the head and swings side to side; the left stays; none at 0', async () => {
  const { waveTargets, WAVE } = await import('../render/gliderPilot.js');
  const { seatedTargets } = await import('../render/paraMesh.js');
  for (const make of [() => pilotTargets(1), () => seatedTargets(1, [0, 0]), () => sailTargets()]) {
    const rest = make(), still = waveTargets(make(), 0, 1);
    assert.deepEqual(still.hands, rest.hands, 'none at 0');
    const a = waveTargets(make(), 1, 0), b = waveTargets(make(), 1, 0.25 / WAVE.hz);
    const up = (h) => (h[0] - a.hip[0]) * a.up[0] + (h[1] - a.hip[1]) * a.up[1] + (h[2] - a.hip[2]) * a.up[2];
    const u2 = a.up[0] ** 2 + a.up[1] ** 2 + a.up[2] ** 2;
    assert.ok(up(a.hands[1]) > up(rest.hands[1]) + 0.3 && Math.abs(up(a.hands[1]) - WAVE.up * u2) < 1e-9, `raised over the head: ${up(a.hands[1])}`);
    assert.ok(Math.abs(b.hands[1][0] - a.hands[1][0]) > 0.1, 'it swings');
    assert.deepEqual(a.hands[0], rest.hands[0], 'the left hand stays');
    if (rest.gripAxis) assert.equal(a.gripAxis[1], null, 'the wrist releases the stick');
  }
});

test('every pilot wears boots: each foot in leather to the ankle, never the calf\'s top, the knee or anything above', () => {
  const n = { foot: 0, bare: 0, wrong: 0 };
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    const b = B[v.j[dom]], on = underBoot(v.p);
    if (/foot|ball|toe/i.test(b)) { n.foot++; if (!on) n.bare++; }
    if (/thigh|pelvis|spine|hand|Head/.test(b) && on) n.wrong++;
  }
  assert.ok(n.foot > 50, `${n.foot} foot vertices`);
  assert.equal(n.bare, 0, `${n.bare} of ${n.foot} foot vertices bare`);
  assert.equal(n.wrong, 0, `${n.wrong} vertices above the boot`);
});

test('the boots\' midsole is a soft line a shade over the rubber, never a pale ring round the foot', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const mid = (y) => wgslScope(pilotSkinWgsl(''), 'every pilot\'s boots').lets(['bw', 'sole', 'mid'], { v: { bp: { y } }, fwidth: () => 0, length: () => 0.0005 }).mid;
  const r = lum(BOOT.midsole) / Math.max(lum(BOOT.rubber), lum(BOOT.leather));
  assert.ok(r > 1.3 && r < 2.6, `the midsole lum ${lum(BOOT.midsole).toFixed(3)}, ${r.toFixed(2)}x the rubber's`);
  const s = BOOT.sole;
  const m2 = mid(s + 0.002);
  assert.ok(mid(s + 0.0005) > 0.9 && m2 > 0.2 && m2 < 0.9 && mid(s + 0.008) < 0.02, `its line full at the sole, fading over it (${m2.toFixed(2)} at 2 mm), gone by 8 mm`);
});

// the instance's records as the shader reads them: the sleeves' cuff (INS[6].w)
const SLEEVE_INS = Array.from({ length: 13 }, (_, k) => ({ w: k === 6 ? PILOT_LOOK.cut.cuff : 0 }));
test('the sailplane pilot wears a collared shirt: the chest, the back and the shoulders covered to the neck\'s base, the line standing up the nape; the face and the throat\'s front bare', () => {
  const n = { torso: 0, bare: 0, head: 0 };
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); if (v.cls !== CLASSES.paddler_body) continue; let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    const b = B[v.j[dom]];
    if (/spine_03|clavicle/.test(b)) { n.torso++; if (!inShirt(v.p)) n.bare++; }
    if (/^Head$/.test(b) && inShirt(v.p) && v.p[2] > -0.014) n.head++;   // the collar may stand over the nape behind the ears
  }
  assert.ok(n.torso > 300 && n.bare === 0, `${n.bare} of ${n.torso} chest, back and shoulder points bare`);
  assert.equal(n.head, 0, 'the face and the jaw never in the shirt');
  // the reclined pilot's neck faces a side camera: its sides and its nape in the collar, only the throat's front bare
  let neck = 0, bareNeck = 0;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); if (v.cls !== CLASSES.paddler_body) continue; let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    if (B[v.j[dom]] !== 'neck_01' || (Math.abs(v.p[0]) < 0.04 && v.p[2] > -0.02)) continue;
    neck++; if (!inShirt(v.p)) bareNeck++;
  }
  assert.ok(neck > 30 && bareNeck <= neck * 0.05, `${bareNeck} of ${neck} points of the neck's sides and nape bare`);
  assert.ok(shirtLine([0, 0, -0.1]) - shirtLine([0, 0, 0.05]) >= 0.04, 'the collar higher at the nape than at the throat');
  // all of the cloth under the line, the kit's own blended neckline too (its skin share part way: a stair of pink over the collar)
  const sh = wgslScope(pilotSkinWgsl(''), 'let line = ').lets(['line', 'hemK', 'sleeveEnd', 'shirt'], { ax: 0.05, hw: 1e-4, INS: SLEEVE_INS, I: 0, skinK: 0.4, v: { bp: { x: 0.05, y: 1.55, z: 0 } } });
  assert.equal(sh.shirt, 1, `the shirt over a half-skin neckline: ${sh.shirt}`);
  // the shader's line is the same rule
  for (const p of [[0, 0, 0.05], [0.12, 0, -0.1], [0.03, 0, -0.04]]) {
    const L = wgslScope(pilotSkinWgsl(''), 'let line = ').lets(['line'], { ax: Math.abs(p[0]), v: { bp: { x: p[0], y: p[1], z: p[2] } } }).line;
    assert.ok(Math.abs(L - shirtLine(p)) < 1e-4, `the shader's line at ${p}: ${L} vs ${shirtLine(p)}`);
  }
});

test('the shader\'s cuts are their JS twins: the balaclava\'s line (the head not drawn from inside it, the black hood below), the pod\'s legs', () => {
  const ins = (w3, w11, w12) => Array.from({ length: 16 }, (_, k) => ({ w: k === 3 ? w3 : k === 11 ? w11 : k === 12 ? w12 : 0 }));
  const pts = [[0, 1.4, 0], [0, 1.7, 0], [0.12, 1.62, 0], [-0.2, 1.6, 0.02], [0.05, 1.5, -0.1], [0.3, 1.66, 0], [0, 0.2, 0], [0.1, 0.6, 0]];
  for (const p of pts) {
    const v = { bp: { x: p[0], y: p[1], z: p[2] } }, S = pilotSkinWgsl('');
    assert.equal(wgslScope(S, '').cond('INS[I + 3u].w > 0.5', { INS: ins(1, 0, -1), I: 0, v }), underBalaclava(p), `the head cut at ${p}`);
    assert.equal(wgslScope(S, '').cond('INS[I + 11u].w < 0.5 && v.bp', { INS: ins(0, 0, -1), I: 0, v }), underBalaclava(p), `the hood at ${p}`);
    assert.equal(wgslScope(S, '').cond('INS[I + 11u].w < 0.5 && v.bp', { INS: ins(0, 1, -1), I: 0, v }), underBalaclava(p, true), `no hood under a cap at ${p}`);
    for (const w of [-1, 0, 0.01, 0.2]) assert.equal(wgslScope(S, '').cond('INS[I + 12u].w >= 0.0', { INS: ins(0, 0, w), I: 0, v }), hiddenInPod(p, w), `the pod's cut at ${p}, ${w}`);
  }
});

test('a pilot\'s head is alive: it holds the horizon as the craft banks, looks into the turn and glances about, never past LOOK.max', () => {
  const rowsAt = (bank) => { const c = Math.cos(bank), sn = Math.sin(bank); return new Float32Array([c, sn, 0, 0, -sn, c, 0, 0, 0, 0, 1, 0]); };   // a roll about z: right wing down for bank > 0
  const right = pilotLook({ headUp: [0, 1, 0] }, rowsAt(0.5), 0), left = pilotLook({ headUp: [0, 1, 0] }, rowsAt(-0.5), 0), level = pilotLook({ headUp: [0, 1, 0] }, rowsAt(0), 0);
  // the right wing down: the world's up leans to the craft's left (−x); the head turns to its right (+ yaw)
  assert.ok(right.headUp[0] < -0.4 && left.headUp[0] > 0.4, `the head's up the world's: ${right.headUp[0].toFixed(2)}`);
  assert.ok(right.headYaw > 0.3 && left.headYaw < -0.3, `into the turn: ${right.headYaw.toFixed(2)}, ${left.headYaw.toFixed(2)}`);
  let lo = Infinity, hi = -Infinity; for (let t = 0; t < 60; t += 0.5) { const y = pilotLook({}, rowsAt(0), t).headYaw; lo = Math.min(lo, y); hi = Math.max(hi, y); }
  assert.ok(hi - lo > 0.2 && Math.abs(level.headYaw) < 0.1, `a slow glance about in level flight: ${lo.toFixed(2)} … ${hi.toFixed(2)}`);
  assert.ok(Math.abs(pilotLook({}, rowsAt(1.2), 3).headYaw) <= LOOK.max + LOOK.glance[0] + LOOK.glance[1] + 1e-9, 'never past its limit');
});

test('from the sailplane\'s seat the pilot\'s own body near the eye (within 0.35 m: the chest, the shoulders) covers under 5 % of the frame, in sink, in a thermal, nose up or down and banked', () => {
  const pal = new Float32Array(67 * 12); rig.pose(sex, sailTargets(), pal, 0);
  const P = [], cut = [];
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i), p = [0, 0, 0];
    for (let q = 0; q < 4; q++) { if (!v.w[q]) continue; const o = v.j[q] * 12; for (let r = 0; r < 3; r++) p[r] += v.w[q] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); }
    P.push(p); cut.push(underBalaclava(v.p));   // the head and the neck are not drawn from inside the head
  }
  const GX = 96, GY = 54, V = 22;
  let worst = 0, at = '';
  for (const vy of [-4, -1, 0, 3]) for (const attDeg of [-12, -2.4, 8, 14]) for (const bankDeg of [0, 35]) {
    const att = attDeg * Math.PI / 180, bank = bankDeg * Math.PI / 180;
    const pose = { x: 100, y: 300, z: -50, vx: 0, vy, vz: -V, heading: 0, turn: 0, bank, gamma: Math.asin(vy / Math.hypot(V, vy)), pitch: att, airspeed: V, vTrim: V };
    const cam = createGliderCam(GCAM_SAIL); cam.view('eye'); let o;
    for (let i = 0; i < 240; i++) { pose.y += vy / 60; pose.z -= V / 60; o = cam.step(1 / 60, pose, null, { aspect: 16 / 9 }); }
    // the airframe's rows as the drawing makes them; the camera back into its frame
    const R = poseRows({ x: pose.x, y: pose.y + vy / 60, z: pose.z - V / 60, yaw: -pose.heading, pitch: att, roll: -bank });
    const inv = (w, pt) => { const d = [w[0] - (pt ? R[3] : 0), w[1] - (pt ? R[7] : 0), w[2] - (pt ? R[11] : 0)]; return [0, 1, 2].map((c) => R[c] * d[0] + R[4 + c] * d[1] + R[8 + c] * d[2]); };
    const e = inv(o.pos, true), tg = inv(o.target, true), f0 = tg.map((x, i) => x - e[i]), fl = Math.hypot(...f0), f = f0.map((x) => x / fl), u0 = inv(o.up, false);
    const r0 = [f[1] * u0[2] - f[2] * u0[1], f[2] * u0[0] - f[0] * u0[2], f[0] * u0[1] - f[1] * u0[0]], rl = Math.hypot(...r0), rt = r0.map((x) => x / rl);
    const up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]], t = Math.tan(o.fov * Math.PI / 360);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const proj = (p) => { const d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], z = dot(d, f); return z < o.near ? null : [dot(d, rt) / z / t / (16 / 9), dot(d, up) / z / t]; };
    const hit = new Uint8Array(GX * GY);
    for (let k = part.firstIndex; k < part.firstIndex + part.indexCount; k += 3) {
      const ix = [asset.indices[k], asset.indices[k + 1], asset.indices[k + 2]];
      if (ix.some((i) => cut[i]) || ix.some((i) => Math.hypot(P[i][0] - e[0], P[i][1] - e[1], P[i][2] - e[2]) > 0.35)) continue;
      const [a, b, c] = ix.map((i) => proj(P[i])); if (!a || !b || !c) continue;
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
        const px = (x + 0.5) / GX * 2 - 1, py = (y + 0.5) / GY * 2 - 1;
        const s1 = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]), s2 = (c[0] - b[0]) * (py - b[1]) - (c[1] - b[1]) * (px - b[0]), s3 = (a[0] - c[0]) * (py - c[1]) - (a[1] - c[1]) * (px - c[0]);
        if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) hit[y * GX + x] = 1;
      }
    }
    const cover = hit.reduce((n, h) => n + h, 0) / (GX * GY);
    if (cover > worst) { worst = cover; at = `${vy} m/s, ${attDeg}° nose, ${bankDeg}° bank`; }
  }
  assert.ok(worst < 0.05, `the pilot's own body near the eye covers ${(worst * 100).toFixed(1)} % of the frame at ${at}`);
});

test('the jeans: the knees\' fronts faded, their backs and the thighs\' backs dark indigo; the seams on the leg\'s middle plane, their ridge rubbed paler, the gold topstitch beside it, gone once a pixel is wider than the thread', () => {
  const ins = Array.from({ length: 13 }, (_, k) => ({ w: k === 6 ? PILOT_LOOK.cut.cuff : k === 8 ? PILOT_LOOK.cut.knee : 0 }));
  const at = (x, y, dz, hw = 1e-4) => wgslScope(pilotSkinWgsl(''), 'let lz = ').lets(['lz', 'front', 'worn', 'sd', 'fine', 'ridge', 'stitch'],
    { hw, INS: ins, I: 0, vnoise3: () => 0.5, v: { bp: { x, y, z: JEANS.seam.z0 + JEANS.seam.zk * y + dz } } });
  const k = PILOT_LOOK.cut.knee, front = at(0.11, k, 0.06), back = at(0.11, k, -0.06), thigh = at(0.11, 0.85, -0.06);
  assert.ok(front.worn > 0.9 && back.worn < 0.35 && thigh.worn < 0.05, `the wear: the knee's front ${front.worn.toFixed(2)}, its back ${back.worn.toFixed(2)}, the thigh's back ${thigh.worn.toFixed(2)}`);
  const seam = at(0.19, 0.4, 0), off = at(0.19, 0.4, 0.03), st = at(0.19, 0.4, JEANS.seam.stitch), far = at(0.19, 0.4, JEANS.seam.stitch, 0.004);
  assert.ok(seam.ridge > 0.95 && off.ridge === 0 && st.stitch > 0.95 && seam.stitch === 0 && far.stitch === 0, `the seam ${seam.ridge}, beside it ${off.ridge}; the stitch ${st.stitch}, far off ${far.stitch}`);
  assert.ok(Math.max(...JEANS.dye) < 0.07 && JEANS.dye[2] > 2 * JEANS.dye[0] && JEANS.seam.thread[0] > JEANS.seam.thread[2] * 3, 'a dark indigo dye, a gold thread');
});

test('the sailplane pilot wears jeans under the shirt\'s hem: the thighs and the knees a faded indigo denim, never the shirt\'s colour', () => {
  let legs = 0, wrong = 0;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); if (v.cls !== CLASSES.paddler_body) continue; let dom = 0;
    for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    if (!/thigh|calf/.test(B[v.j[dom]]) || v.p[1] < BOOT.top) continue;
    legs++; if (!inJeans(v.p) || inShirt(v.p)) wrong++;
  }
  assert.ok(legs > 200 && wrong === 0, `${wrong} of ${legs} thigh and calf points not in the jeans`);
  // the shader at a knee: all jeans, no shirt; at the chest: the shirt, no jeans
  const at = (y) => wgslScope(pilotSkinWgsl(''), 'let line = ').lets(['line', 'hemK', 'sleeveEnd', 'shirt', 'jeans'],
    { ax: 0.08, hw: 1e-4, INS: SLEEVE_INS, I: 0, v: { bp: { x: 0.08, y, z: 0.05 } } });
  const knee = at(0.5), chest = at(1.3);
  for (const ax of [PILOT_LOOK.cut.cuff - 0.06, PILOT_LOOK.cut.cuff + 0.05]) {
    const bp = [ax, 1.45, 0];
    const hand = wgslScope(pilotSkinWgsl(''), 'let line = ').lets(['line', 'hemK', 'sleeveEnd', 'shirt'], { ax, hw: 1e-4, INS: SLEEVE_INS, I: 0, v: { bp: { x: ax, y: bp[1], z: 0 } } });
    assert.ok(underGlove(bp, PILOT_LOOK.cut.cuff) && hand.shirt === 0 && !inShirt(bp), 'the shirt leaves the glove and strap visible');
  }
  assert.ok(knee.jeans === 1 && knee.shirt === 0 && chest.jeans === 0 && chest.shirt === 1, `knee ${JSON.stringify(knee)}, chest ${JSON.stringify(chest)}`);
  // denim: a blue (more blue than red), darker than its worn fade, a colour apart from the shirt's
  const top = linear(PILOT_LOOK.kit.top);
  assert.ok(JEANS.dye[2] > 2 * JEANS.dye[0] && JEANS.fade[2] > JEANS.dye[2] && Math.hypot(...JEANS.dye.map((c, k) => c - top[k])) > 0.05, `the dye ${JEANS.dye}, the shirt ${top.map((c) => c.toFixed(3))}`);
});
