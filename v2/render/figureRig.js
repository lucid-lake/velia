// A person on any craft, posed from a few target joints (the kayakers' own figure: the UBC paddler baked in render/kayak/asset.js, drawn on
// the kayaks' skin pipeline). The kayak strokes are baked clips; a paddleboarder standing, a runabout's skipper at the wheel or a jet
// ski's rider on the bars are not, so their bones are set here from the craft's own pose (v2/sim/supPose.js, render/runaboutMesh.js HELM, render/smallCraftMesh.js JET):
// the torso a rigid frame (the hips' place, the spine's up, the shoulders' across), each arm and leg a two-bone chain solved on the
// figure's own bone lengths toward the hand's and the ankle's targets (the elbow and the knee toward their poles), the feet flat on
// the deck, the head held nearer level than the spine, the fingers in the baked grip (each finger's turn about the hand from the
// clips' rest pose). Pure: no DOM, no GPU, no allocation per call after creation.
// Frames: the palette maps the figure's bind frame (a T-pose, toes to +z, its left at +x) into the craft frame (x starboard, y up,
// z aft: the figure faces -z by default); the craft's own rows take it to the world (the kayaks' writeInst).
//   const rig = createFigureRig(json, clips)       (json: the asset's json; clips: render/kayak's createClips, for the grip and scale)
//   rig.pose(sex, T, out, o)  → out[o …]: SLOTS × 12 floats (three rows a slot); T:
//     hip [x, y, z]       the pelvis joint's place           up [x, y, z], across [x, y, z]  the spine's way up, the shoulders' (to her right)
//     hands [[l], [r]]    each wrist's target                elbowPole [[l], [r]]  the way each elbow points (the craft's frame; a hint)
//     elbowLocal [[l], [r]]  the way each elbow points in the CHEST's frame [out of its own side, up, forward] (wins over elbowPole;
//                         default down, out and a little back); the arms then move as a human's (ARM: the shoulder's twist and reach
//                         clamped in a swing-twist split, the elbow's bend 8–145°, the hands and elbows out of the torso and the
//                         thighs, the clavicle reaching toward a far target)
//     elbowPrev [[l], [r]]  scratch the rig writes each elbow's chosen way into (zeros to start): read next frame, so of two ways out the
//                         elbow keeps its own
//     handScale           scale about each wrist (default 1)
//     gripAxis [l, r]     thumb direction along a rigid handle, paired with palm
//     openHands [l, r]    use the open bind fingers instead of the paddler grip for the indicated side
//     palm [[l], [r]]     the way each palm faces (a grip's surface); the turn about the forearm is split between the forearm bone and
//                         the wrist, within pronation's range; none: the palm faces the elbow's own bending plane
//     feet [[l], [r]]     each ankle's target                kneePole [[l], [r]]   the way each knee points
//     headLevel (0–1)     how far the head is held level (1: its up is the world's)      armReach (≥ 1) the arm bones' stretch along themselves
//                         (more, up to armMax, where a wrist's target is beyond it)
//     footTurn            each foot's turn out (rad, about the deck's up)    footFwds [[l], [r]]  each foot's own way (wins over footFwd)
//     headYaw, headPitch  the head's turn (rad; + to its right, + the chin up; both 0 by default)
//     pelvisUp            the pelvis's own up (the spine then bends over three segments: pelvis, spine_01 halfway, the chest on up)
//     pelvisAcross        the pelvis's own across (with pelvisUp; a hip turned against the shoulders; default: the chest's)
//     headUp              the up the head is drawn toward by headLevel (default the craft's +y)
//   rig.joints(sex) → the bind joints (the tests)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// an orthonormal frame [d, h, d × h] (columns) from a direction and a hint (h made perpendicular to d)
function frame(d, hint) {
  const x = unit(d); let h = sub(hint, scl(x, dot(hint, x)));
  if (len(h) < 1e-6) h = Math.abs(x[1]) < 0.9 ? crs(x, [0, 1, 0]) : crs(x, [1, 0, 0]);
  const y = unit(h); return [x, y, crs(x, y)];
}
// R = Fp · Fbᵀ (both frames as three column vectors): the turn taking Fb onto Fp, as a row-major 3 × 3
function turn(Fp, Fb) {
  const R = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[r * 3 + c] = Fp[0][r] * Fb[0][c] + Fp[1][r] * Fb[1][c] + Fp[2][r] * Fb[2][c];
  return R;
}
const mulM = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
// a slot's rows: p → s · R · K · (p − J) + P, with K a stretch along the bind direction d by k (k 1: none)
function put(out, o, R, s, J, P, d = null, k = 1) {
  let M = R;
  if (d && k !== 1) {   // R · (I + (k − 1) d dᵀ)
    M = new Array(9);
    for (let r = 0; r < 3; r++) { const rd = R[r * 3] * d[0] + R[r * 3 + 1] * d[1] + R[r * 3 + 2] * d[2]; for (let c = 0; c < 3; c++) M[r * 3 + c] = R[r * 3 + c] + (k - 1) * rd * d[c]; }
  }
  for (let r = 0; r < 3; r++) {
    const m0 = M[r * 3] * s, m1 = M[r * 3 + 1] * s, m2 = M[r * 3 + 2] * s;
    out[o + r * 4] = m0; out[o + r * 4 + 1] = m1; out[o + r * 4 + 2] = m2;
    out[o + r * 4 + 3] = P[r] - (m0 * J[0] + m1 * J[1] + m2 * J[2]);
  }
}
// the general inverse of a 3 × 4 affine (rows) and the product A · B, both rows
function inv34(A) {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = A;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), k = 1 / (det || 1e-12);
  const m = [(e * i - f * h) * k, (c * h - b * i) * k, (b * f - c * e) * k, (f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k, (d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k];
  return [m[0], m[1], m[2], -(m[0] * tx + m[1] * ty + m[2] * tz), m[3], m[4], m[5], -(m[3] * tx + m[4] * ty + m[5] * tz), m[6], m[7], m[8], -(m[6] * tx + m[7] * ty + m[8] * tz)];
}
function mul34(A, B, out, o) {
  for (let r = 0; r < 3; r++) {
    const a0 = A[r * 4], a1 = A[r * 4 + 1], a2 = A[r * 4 + 2], a3 = A[r * 4 + 3];
    out[o + r * 4] = a0 * B[0] + a1 * B[4] + a2 * B[8]; out[o + r * 4 + 1] = a0 * B[1] + a1 * B[5] + a2 * B[9];
    out[o + r * 4 + 2] = a0 * B[2] + a1 * B[6] + a2 * B[10]; out[o + r * 4 + 3] = a0 * B[3] + a1 * B[7] + a2 * B[11] + a3;
  }
}
// a rotation by angle a about the unit axis k, as a row-major 3 × 3 (Rodrigues), and the product of two
function axisAngle(k, a) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = k;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
const mulMM = (A, B) => { const R = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return R; };
// v turned by angle a about the unit axis k
const rotV = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a); return add(add(scl(v, c), scl(crs(k, v), s)), scl(k, dot(k, v) * (1 - c))); };
// the shortest turn taking unit a onto unit b, applied to v (the swing of a swing-twist split)
function swingTo(a, b, v) {
  const ax = crs(a, b), s = len(ax), c = dot(a, b);
  if (s < 1e-6) return c > 0 ? [v[0], v[1], v[2]] : scl(v, -1);
  return rotV(v, scl(ax, 1 / s), Math.atan2(s, c));
}
const signedAngle = (a, b, axis) => Math.atan2(dot(crs(a, b), axis), dot(a, b));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
// the distance from p to the segment a–b, and between the segments a–b and c–d
function segDist(p, a, b) {
  const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1e-9), 0, 1);
  return len(sub(p, add(a, scl(ab, t))));
}
// the nearest points of the segments p1–q1 (at s) and p2–q2 (at t), and their distance
function segSegPts(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-9, e = dot(d2, d2) || 1e-9, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return { s, t, d: len(sub(add(p1, scl(d1, s)), add(p2, scl(d2, t)))) };
}
function segSeg(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-9, e = dot(d2, d2) || 1e-9, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return len(sub(add(p1, scl(d1, s)), add(p2, scl(d2, t))));
}
// the way to push a point out of a capsule: out from its axis (o: the point's offset from the axis), leaning to a fixed way
// (way, ⟂ the axis) within about the capsule's radius of the axis, where a radial push would flip
function pushWay(o, way, ab, rad) {
  const w = sub(way, scl(ab, dot(way, ab))), d = add(o, scl(unit(w), 0.6 * rad));
  return len(d) > 1e-6 ? unit(d) : unit(w);
}

// Human arm limits (the figure's own: render/figureRig.js arms). Angles in degrees; direction limits are components of the upper
// arm's direction in the chest's frame (out of the body's side, up, forward), so 1 is straight along that way.
//   elbowMin/Max: the elbow's bend (0 straight): never dead straight (a reach keeps 8°), never past 145°, no hyperextension
//   twist: the upper arm's turn about itself from its neutral (the T-pose's hinge carried by the shortest swing), ± (internal
//          and external rotation of the shoulder)
//   backDown/Level/Up: how far behind the frontal plane the upper arm may point (extension) with the arm down, level, raised
//   inLow/inFwd: how far across the body (adduction) with the arm hanging low, and raised or reaching forward (to the other shoulder)
//   pron: the hand's turn about the forearm from the elbow's own plane (pronation + supination), ±; pronForearm the share of
//         that turn the forearm bone carries (the rest is at the wrist), so no one joint candy-wraps
//   wrist: the wrist's bend (flexion or extension) toward a palm's grip, at most
//   torsoR/thighR: the body's capsules (m at the figure's scale) the hands and elbows stay out of
//   clavicle: the shoulder's reach toward a far target (m): the clavicle swings, as a shoulder rolls forward or shrugs up
export const ARM = Object.freeze({ elbowMin: 8, elbowMax: 145, twist: 95, backDown: 0.75, backLevel: 0.45, backUp: 0.1, inLow: 0.75, inFwd: 0.97, pron: 110, pronForearm: 0.4, wrist: 70, torsoR: 0.11, thighR: 0.075, clavicle: 0.05 });
const DEG = Math.PI / 180;

// two bones from root toward target (lengths l1, l2), the middle joint toward the pole: { mid, end, n, p } (n root → target, p the pole ⟂ n);
// the reach held within [dmin, dmax] (the middle joint's bend limits)
function chain(root, target, l1, l2, pole, dmin = Math.abs(l1 - l2) + 1e-3, dmax = l1 + l2 - 1e-4) {
  const t = sub(target, root), D = len(t) || 1e-6, n = scl(t, 1 / D);
  const d = Math.min(Math.max(D, dmin), dmax);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let p = sub(pole, scl(n, dot(pole, n))); if (len(p) < 1e-6) p = Math.abs(n[1]) < 0.9 ? crs(n, [0, 1, 0]) : crs(n, [1, 0, 0]);
  p = unit(p);
  return { mid: add(root, add(scl(n, a), scl(p, h))), end: add(root, scl(n, d)), n, p };
}

export function createFigureRig(json, clips = null) {
  const B = json.bones, bi = (n) => B.indexOf(n), SL = json.slots, PAD = json.paddleSlot;
  const kidsOf = (parents, root) => { const out = []; const walk = (b) => { out.push(b); parents.forEach((p, i) => { if (p === b) walk(i); }); }; walk(root); return out; };
  const figs = {};
  for (const sex of json.sexes) {
    const f = json.figures[sex], J = f.joints, P = f.parents;
    // the grip: each finger's rows about its hand in the clips' rest pose (none without the clips: the bind's open hand)
    const rest = clips ? new Float32Array(SL * 12) : null;
    if (clips) clips.pose(sex, { rest: 1 }, 0, rest);
    const sc = rest ? Math.hypot(rest[bi('pelvis') * 12], rest[bi('pelvis') * 12 + 4], rest[bi('pelvis') * 12 + 8]) : 1;   // the bake's figure scale
    const hand = (s) => {
      const h = bi(`hand_${s}`), fingers = kidsOf(P, h).filter((b) => b !== h);
      const rel = rest ? fingers.map((b) => { const r = new Array(12); const Hi = inv34(Array.from(rest.subarray(h * 12, h * 12 + 12))); mul34(Hi, Array.from(rest.subarray(b * 12, b * 12 + 12)), r, 0); return r; }) : null;
      // On a vertical grip, bring the thumb up and round the outside of
      // the index finger. Keep the paddle pose for other grips.
      let vertical = null;
      if (rel) {
        const pivot = J[bi(`thumb_01_${s}`)], sign = s === 'r' ? 1 : -1;
        const thumb = new Array(12);
        put(thumb, 0, axisAngle(unit([0, sign, sign]), 20 * DEG), 1, pivot, pivot);
        vertical = rel.map((m, n) => {
          if (!B[fingers[n]].startsWith('thumb_')) return m;
          const r = new Array(12);
          mul34(thumb, m, r, 0);
          return r;
        });
      }
      return { h, fingers, rel, vertical };
    };
    const limb = (a, b, c) => ({ a: bi(a), b: bi(b), c: bi(c) });
    figs[sex] = {
      J, sc,
      torso: ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'].map(bi),
      neck: bi('neck_01'), head: bi('Head'), pelvis: bi('pelvis'), spine1: bi('spine_01'), spine2: bi('spine_02'),
      pelvisLevel: new Set(['root', 'pelvis', 'thigh_l', 'thigh_r'].map(bi)),
      arms: [{ ...limb('upperarm_l', 'lowerarm_l', 'hand_l'), ...hand('l'), cl: bi('clavicle_l'), side: 1 }, { ...limb('upperarm_r', 'lowerarm_r', 'hand_r'), ...hand('r'), cl: bi('clavicle_r'), side: -1 }],
      legs: [{ ...limb('thigh_l', 'calf_l', 'foot_l'), toes: [bi('ball_l'), bi('ball_leaf_l')] }, { ...limb('thigh_r', 'calf_r', 'foot_r'), toes: [bi('ball_r'), bi('ball_leaf_r')] }],
    };
  }
  // the bind's own frames: its right is −x, up +y, forward +z
  const BIND = [[-1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const HAND = new Array(12);

  function pose(sex, T, out, o = 0) {
    const f = figs[sex] ?? figs[json.sexes[0]], J = f.J, s = f.sc;
    // the torso's frame (its right, up, forward = up × right) and its turn from the bind
    const up = unit(T.up ?? [0, 1, 0]); const right = unit(sub(T.across ?? [1, 0, 0], scl(up, dot(T.across ?? [1, 0, 0], up)))); const fwd = crs(up, right);
    const Rt = turn([right, up, fwd], BIND);
    const hip = T.hip, Jp = J[f.pelvis];
    // the spine in three segments (T.pelvisUp: the pelvis's own up; the chest takes T.up, spine_01 halfway): a back that bends.
    // Without pelvisUp the torso is one rigid frame, as before
    // (T.pelvisAcross: the pelvis's own across, a hip turned against the shoulders as a walker's is; spine_01 halfway between)
    const frameOf = (u, ac = T.across ?? [1, 0, 0]) => { const uu = unit(u), rr = unit(sub(ac, scl(uu, dot(ac, uu)))); return turn([rr, uu, crs(uu, rr)], BIND); };
    const pa = T.pelvisUp && T.pelvisAcross ? T.pelvisAcross : null;
    const Rp = T.pelvisUp ? frameOf(T.pelvisUp, pa ?? undefined) : Rt, Rm = T.pelvisUp ? frameOf(add(unit(T.pelvisUp), up), pa ? add(unit(pa), unit(T.across ?? [1, 0, 0])) : undefined) : Rt;
    const S1 = f.spine1, S2 = f.spine2;
    const P1 = add(hip, scl(mulM(Rp, sub(J[S1], Jp)), s)), P2 = add(P1, scl(mulM(Rm, sub(J[S2], J[S1])), s));
    const lvl = (j) => (f.pelvisLevel.has(j) ? 0 : j === S1 ? 1 : 2);
    const torsoAt = (j) => { const L = lvl(j); return L === 0 ? add(hip, scl(mulM(Rp, sub(J[j], Jp)), s)) : L === 1 ? add(P1, scl(mulM(Rm, sub(J[j], J[S1])), s)) : add(P2, scl(mulM(Rt, sub(J[j], J[S2])), s)); };
    for (const b of [...f.torso, f.neck]) {
      const L = lvl(b);
      if (L === 0) put(out, o + b * 12, Rp, s, Jp, hip); else if (L === 1) put(out, o + b * 12, Rm, s, J[S1], P1); else put(out, o + b * 12, Rt, s, J[S2], P2);
    }
    // the head: its up drawn toward the world's (a paddler looks at the horizon, not along the spine's lean); T.headUp: the world's up in
    // the craft's frame when the craft heels (a sailor's head holds the horizon), else the craft's own up
    const hl = T.headLevel ?? 0.6; let hu = unit(add(scl(up, 1 - hl), scl(T.headUp ? unit(T.headUp) : [0, 1, 0], hl))), hr = unit(sub(right, scl(hu, dot(right, hu))));
    // a turn of the head (headYaw: + to its right, about its up; headPitch: + the chin up, about its right): a helmsman's glance at the sails
    if (T.headYaw) { const c = Math.cos(T.headYaw), sn = Math.sin(T.headYaw); hr = unit(sub(scl(hr, c), scl(crs(hu, hr), sn))); }
    if (T.headPitch) { const c = Math.cos(T.headPitch), sn = Math.sin(T.headPitch); hu = unit(add(scl(hu, c), scl(crs(hr, hu), sn))); }
    put(out, o + f.head * 12, turn([hr, hu, crs(hu, hr)], BIND), s, J[f.head], torsoAt(f.head));
    // the legs first (the arms keep out of the thighs): hip joint → knee → ankle, the feet flat on the deck pointing forward (turned
    // out by footTurn)
    const thighs = [];
    for (let i = 0; i < 2; i++) {
      const L = f.legs[i], hj = torsoAt(L.a), l1 = len(sub(J[L.b], J[L.a])) * s, l2 = len(sub(J[L.c], J[L.b])) * s;
      const target = T.feet?.[i] ?? add(hj, [0, -(l1 + l2) * 0.98, 0]), pole = T.kneePole?.[i] ?? fwd;
      const c = chain(hj, target, l1, l2, pole), hinge = crs(c.n, c.p);
      thighs.push([add(hj, scl(sub(c.mid, hj), 0.25)), c.mid]);   // the capsule the arms keep out of: the thigh from a quarter down (a hand beside the hip is outside the leg)
      const db1 = unit(sub(J[L.b], J[L.a])), db2 = unit(sub(J[L.c], J[L.b])), hb = crs([0, -1, 0], [0, 0, 1]);
      put(out, o + L.a * 12, turn(frame(sub(c.mid, hj), hinge), frame(db1, hb)), s, J[L.a], hj);
      put(out, o + L.b * 12, turn(frame(sub(c.end, c.mid), hinge), frame(db2, hb)), s, J[L.b], c.mid);
      const ft = (T.footTurn ?? 0.12) * (i === 0 ? -1 : 1), cf = Math.cos(ft), sf = Math.sin(ft);
      const ff = T.footFwds?.[i] ? unit(T.footFwds[i]) : T.footFwd ? unit(T.footFwd) : [fwd[0], 0, fwd[2]], fl = len(ff) > 1e-6 ? unit(ff) : [0, 0, -1];
      const fr = [-fl[2], 0, fl[0]];   // the deck's right of the toes' way (y up)
      const toe = unit(add(scl(fl, cf), scl(fr, sf))), toeR = [-toe[2], 0, toe[0]];
      const Rf = turn([toeR, [0, 1, 0], toe], BIND);
      for (const b of [L.c, ...L.toes]) put(out, o + b * 12, Rf, s, J[L.c], c.end);
    }
    // the arms: shoulder → elbow → wrist on the figure's own lengths, as a human arm moves (ARM): the wrist's target kept out of the
    // torso and the thighs; the shoulder reaching (the clavicle swings toward a far target); a two-bone chain with the elbow toward
    // its pole, the pole in the CHEST's frame (T.elbowLocal [out, up, fwd]; T.elbowPole in the craft's frame is kept as a hint; by
    // default down, out and a little back); the upper arm's twist about itself clamped in a swing-twist split (the elbow turned
    // round the shoulder–wrist line until it is in range), the elbow turned on round that line until it is clear of the body; the
    // upper arm's direction clamped to the shoulder's reach (behind the back, across the body); the elbow's bend held in
    // [elbowMin, elbowMax] (never straight, never hyperextended); the hand's palm turned toward T.palm (a grip) with the turn split
    // between the forearm and the wrist
    const neckPt = torsoAt(f.neck), rT = ARM.torsoR * s, rTh = ARM.thighR * s, lim = ARM.twist * DEG;
    const loc = (v) => [-dot(v, right), dot(v, up), dot(v, fwd)];   // the chest's frame in the bind's coordinates (x the figure's left)
    const clearOf = (p, pad) => segDist(p, hip, neckPt) >= rT + pad && thighs.every(([a, b]) => segDist(p, a, b) >= rTh + pad);
    const axisGap = (p) => Math.min(segDist(p, hip, neckPt) - rT, ...thighs.map(([a, b]) => segDist(p, a, b) - rTh));
    for (let i = 0; i < 2; i++) {
      const A = f.arms[i], side = A.side, sh0 = torsoAt(A.a), clav = torsoAt(A.cl), outw = scl(right, -side);
      const L1 = len(sub(J[A.b], J[A.a])) * s, L2 = len(sub(J[A.c], J[A.b])) * s;
      // the wrist's target: a believable rest when none (the hand hanging a little forward of the thigh), then out of the body
      let target = T.hands?.[i] ?? add(add(sh0, scl(up, -0.5)), add(scl(fwd, 0.12), scl(outw, 0.06)));
      for (let round = 0; round < 2; round++) {
      // ... and the arm's line from the shoulder to it clear too: a hand asked for across the body goes round the front of it (a
      // target behind a thigh goes over it), by a fixed way for each, so the hand swings round the same side as the target moves
      // (the chord may pass nearer than the body's radius: a bent arm's own segments hang clear of it, and those are checked below).
      // The push is the chord's exact nearest point's deficit, so it grows from nothing as the chord nears: no jump at the edge
      // (a straight arm IS its chord: the clearance grows to the body's radius as the reach nears the arm's length)
      const chordK = lerp(0.6, 1.0, smooth(0.75, 0.95, len(sub(target, sh0)) / (L1 + L2)));
      for (let r = 0; r < 2; r++) for (const [a, b, rad, way] of [[hip, neckPt, chordK * rT, add(scl(fwd, 0.8), scl(outw, 0.6))], ...thighs.map(([a, b]) => [a, b, chordK * rTh, add(scl(up, 0.8), scl(outw, 0.6))])]) {
        const q = segSegPts(sh0, target, a, b);
        if (q.d >= rad) continue;
        // the chord's nearest point (at s along it) moves s times what the target moves: the target goes exactly as far as clears
        const ab = unit(sub(b, a)), sq = Math.max(0.5, q.s);
        const cpt = add(sh0, scl(sub(target, sh0), q.s)), pa = sub(cpt, a), o = sub(pa, scl(ab, dot(pa, ab)));
        const dir = pushWay(o, way, ab, rad), od = dot(o, dir);
        target = add(target, scl(dir, (-od + Math.sqrt(Math.max(0, od * od - dot(o, o) + rad * rad))) / sq));
      }
      // (pushed straight out of it, leaning to a fixed way near its axis, round the front of the torso, over a thigh: a plain radial
      // push would flip as a target crossed the axis; exactly as far as clears it)
      for (const [a, b, rad, way] of [[hip, neckPt, rT + 0.015, add(scl(fwd, 0.8), scl(outw, 0.6))], ...thighs.map(([a, b]) => [a, b, rTh + 0.015, add(scl(up, 0.8), scl(outw, 0.6))])]) {
        if (segDist(target, a, b) >= rad) continue;
        const ab = unit(sub(b, a)), pa = sub(target, a), o = sub(pa, scl(ab, dot(pa, ab))), dir = pushWay(o, way, ab, rad), od = dot(o, dir);
        target = add(target, scl(dir, -od + Math.sqrt(Math.max(0, od * od - dot(o, o) + rad * rad))));
      }
      }
      // ... and within the shoulder's reach: a target behind the back or across the body past what a shoulder allows is drawn
      // toward the arm's rest way (down and out) at the same distance until it is in reach, by bisection: a smooth clamp as the
      // target moves (the hand falls short of a reach no human makes)
      {
        const rv = sub(target, sh0), r = len(rv) || 1e-6, d = scl(rv, 1 / r), restWay = unit(add(scl(outw, 0.4), scl(up, -0.9)));
        const inReach = (v) => { const ou = dot(v, outw), u = dot(v, up), bk = -dot(v, fwd); const bm = 0.9 * (u < 0 ? lerp(ARM.backLevel, ARM.backDown, -u) : lerp(ARM.backLevel, ARM.backUp, u)), im = 0.95 * lerp(ARM.inLow, ARM.inFwd, Math.max(smooth(0, 0.35, -bk), smooth(-0.5, 0.1, u))); return bk <= bm && -ou <= im; };
        if (!inReach(d)) {
          let lo = 0, hi = 1;
          for (let it = 0; it < 8; it++) { const m = (lo + hi) / 2; if (inReach(unit(add(scl(d, 1 - m), scl(restWay, m))))) hi = m; else lo = m; }
          target = add(sh0, scl(unit(add(scl(d, 1 - hi), scl(restWay, hi))), r));
        }
      }
      // the shoulder reaches: past 80 % of the arm's length the clavicle swings its end toward the target (up to ARM.clavicle)
      const reach = len(sub(target, sh0)) / (L1 + L2), pro = smooth(0.8, 1.05, reach) * ARM.clavicle * s;
      const sh = pro > 0 ? add(sh0, scl(unit(sub(target, sh0)), pro)) : sh0;
      if (pro > 0) {
        const a0 = unit(sub(sh0, clav)), a1 = unit(sub(sh, clav)), ax = crs(a0, a1), sn = len(ax);
        if (sn > 1e-6) put(out, o + A.cl * 12, mulMM(axisAngle(scl(ax, 1 / sn), Math.atan2(sn, dot(a0, a1))), Rt), s, J[A.cl], clav);
      }
      // the stretch: armReach, more when the target is out of reach (up to armMax: a long reach for a short-armed figure), smooth in the reach
      const k = Math.min(T.armMax ?? 1.3, Math.max(T.armReach ?? 1, len(sub(target, sh)) / (0.985 * (L1 + L2)))), l1 = L1 * k, l2 = L2 * k;
      const dmin = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos((180 - ARM.elbowMax) * DEG)), dmax = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos((180 - ARM.elbowMin) * DEG));
      const q = T.elbowLocal?.[i];
      const natural = add(add(scl(outw, 0.55), scl(up, -0.8)), scl(fwd, -0.25));
      const hint = q ? add(add(scl(outw, q[0]), scl(up, q[1])), scl(fwd, q[2])) : T.elbowPole?.[i];
      const prev = T.elbowPrev?.[i], warm = prev && len(prev) > 0.5;   // last frame's elbow: of two ways out, the nearer to it (no flip)
      const pole = hint ? add(unit(hint), scl(unit(natural), 0.35)) : natural;   // a hint leans toward the natural elbow: never along the arm
      const c0 = chain(sh, target, l1, l2, pole, dmin, dmax);
      let mid = c0.mid, end = c0.end, n = c0.n, rel = sub(mid, sh), pl = c0.p;
      // the elbow's place on its circle round the shoulder–wrist line (the bones keep their lengths, the wrist its place), and what
      // is wrong with it there: the upper arm's twist past its range (the hinge against the T-pose's carried to the arm's direction
      // by the shortest swing), the upper arm behind the back or across the body past the shoulder's reach, the elbow in the body
      const elbowAt = (p) => add(sh, add(scl(n, dot(rel, n)), scl(p, Math.sqrt(Math.max(0, dot(rel, rel) - dot(rel, n) ** 2)))));
      const coneOf = (d1) => {
        const ou = dot(d1, outw), u = dot(d1, up), bk = -dot(d1, fwd);
        const bm = u < 0 ? lerp(ARM.backLevel, ARM.backDown, -u) : lerp(ARM.backLevel, ARM.backUp, u), im = lerp(ARM.inLow, ARM.inFwd, Math.max(smooth(0, 0.35, -bk), smooth(-0.5, 0.1, u)));
        return { ou, u, bk, bm, im, excess: Math.max(0, bk - bm) + Math.max(0, -ou - im) };
      };
      // neutral: the arm hanging, the elbow back (the hinge then points to the figure's left for either arm: n × p with the same n and
      // p); the T-pose, a forward reach with the elbow down and a hanging arm all read 0 from it, an elbow pointing forward 180
      const twistOf = (p, d1) => { const d1l = loc(d1), hl = loc(crs(n, p)); return signedAngle(swingTo([0, -1, 0], d1l, [1, 0, 0]), hl, d1l); };
      const faults = (p) => {
        const E = elbowAt(p), d1 = unit(sub(E, sh)), tw = twistOf(p, d1), cone = coneOf(d1).excess;
        const gap = Math.min(axisGap(E) - 0.02, segSeg(E, end, hip, neckPt) - rT, ...thighs.map(([a, b]) => segSeg(E, end, a, b) - rTh));
        return { tw: Math.max(0, Math.abs(tw) - lim), cone, hit: Math.max(0, -gap) };
      };
      // the elbow's place on the circle is the least-wrong one: the faults weighed with how far it is from the hinted way (the
      // choreography's intent) and, a little, from last frame's (no flip between two near-equal ways): sampled every 45°, then
      // refined between the neighbours (a smooth choice as the targets move); the hinted way itself costs nothing when it is right
      const pp = warm ? sub(prev, scl(n, dot(prev, n))) : null, pw = pp && len(pp) > 1e-3 ? unit(pp) : null;
      const cost = (a) => {
        const p = rotV(pl, n, a), f = faults(p);
        return 2 * f.tw + 2.5 * f.cone + 30 * f.hit + 0.5 * Math.abs(a) + (pw ? 0.15 * Math.abs(signedAngle(pw, p, n)) : 0);
      };
      {
        let bestA = 0, best = cost(0);
        if (best > 0.02) {   // (a hint nearly right is kept: no search for the last degree)
          for (let m = 1; m < 8; m++) { const a = m * 45 * DEG, c = cost(a); if (c < best) { best = c; bestA = a; } }
          let lo = bestA - 45 * DEG, hi = bestA + 45 * DEG;
          for (let r = 0; r < 7; r++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (cost(m1) < cost(m2)) hi = m2; else lo = m1; }
          const a = (lo + hi) / 2; if (cost(a) < best) bestA = a;
          pl = rotV(pl, n, bestA);
        }
      }
      mid = elbowAt(pl);
      if (prev) { prev[0] = pl[0]; prev[1] = pl[1]; prev[2] = pl[2]; }
      const hinge = crs(n, pl);
      // the bind's hinge: the arm along ±x, the elbow pointing back (−z)
      const db1 = unit(sub(J[A.b], J[A.a])), db2 = unit(sub(J[A.c], J[A.b])), hb = crs([side, 0, 0], [0, 0, -1]);
      const d2 = unit(sub(end, mid));
      const R1 = turn(frame(sub(mid, sh), hinge), frame(db1, hb));
      let R2 = turn(frame(d2, hinge), frame(db2, hb)), Rh = R2;
      // the palm toward its grip: the turn about the forearm (pronation) split between the forearm bone and the wrist, within range;
      // then the wrist bends (flexion or extension, about the hand's own lateral axis, within ARM.wrist) so the palm lies on the grip:
      // a hand flat on a winch top. A grip facing along the forearm asks no turn (ill-defined); the turn fades out toward it
      const pm = T.palm?.[i];
      if (pm && len(pm) > 1e-3) {
        const pu = unit(pm), along = Math.abs(dot(pu, d2)), des = sub(pu, scl(d2, dot(pu, d2)));
        if (len(des) > 1e-3 && along < 0.95) {
          const now = unit(mulM(R2, [0, -1, 0]));
          const rho = clamp(signedAngle(now, unit(des), d2), -ARM.pron * DEG, ARM.pron * DEG) * (1 - smooth(0.75, 0.95, along));
          R2 = mulMM(axisAngle(d2, rho * ARM.pronForearm), R2); Rh = mulMM(axisAngle(d2, rho), Rh);
        }
        const lat = unit(mulM(Rh, [0, 0, 1])), now2 = unit(mulM(Rh, [0, -1, 0])), pp = sub(pu, scl(lat, dot(pu, lat)));
        if (len(pp) > 1e-3) { const beta = clamp(signedAngle(now2, unit(pp), lat), -ARM.wrist * DEG, ARM.wrist * DEG); Rh = mulMM(axisAngle(lat, beta), Rh); }
      }
      put(out, o + A.a * 12, R1, s, J[A.a], sh, db1, k);
      put(out, o + A.b * 12, R2, s, J[A.b], mid, db2, k);
      // A cylindrical handle also fixes the hand's angle along its length.
      // Bind palm faces -Y and the thumb is on the +Z side of either hand.
      const axis = T.gripAxis?.[i];
      if (axis && pm) Rh = turn(frame(axis, pm), frame([0, 0, 1], [0, -1, 0]));
      put(HAND, 0, Rh, s * (T.handScale ?? 1), J[A.c], end);
      for (let q = 0; q < 12; q++) out[o + A.h * 12 + q] = HAND[q];
      const curl = axis ? A.vertical : A.rel;
      if (curl && !T.openHands?.[i]) A.fingers.forEach((b, n) => mul34(HAND, curl[n], out, o + b * 12));
      else for (const b of A.fingers) for (let q = 0; q < 12; q++) out[o + b * 12 + q] = HAND[q];
    }
    // the kayak's paddle (its own slot) folded away: this craft draws its own
    for (let q = 0; q < 12; q++) out[o + PAD * 12 + q] = 0;
    if (SL > PAD + 1) { const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; for (let q = 0; q < 12; q++) out[o + (PAD + 1) * 12 + q] = id[q]; }
    return out;
  }
  return { pose, joints: (sex) => figs[sex]?.J ?? null, scale: (sex) => figs[sex]?.sc ?? 1 };
}
