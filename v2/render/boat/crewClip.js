// The crew's authored clips (v2/assets/crew/*.json, baked from motion capture by tools/crew-clip-bake.py): a small skeletal player
// for the figure rig (render/figureRig.js). A clip holds, at its own rate (30 Hz), every clip bone's world turn from the bind (the
// HULL frame: x starboard, y up, z aft) as a quaternion and the pelvis joint's place; the player samples it at a time (slerp per
// bone), mirrors it for the other side (x → −x, left ↔ right), runs the bones out from the pelvis on the figure's own lengths
// (forward kinematics), and turns the pose into the rig's targets (the hips, the spine's ups and acrosses, the wrists, the elbows'
// ways, the palms, the ankles, the toes' ways, the knees' ways, the head's turn), so the rig solves the limbs as it does for the
// procedural poses: the arm limits and the body's capsules still clamp. Pure: no DOM, no GPU, no allocation per call after creation.
//   const clip = parseCrewClip(json)        → { name, start ('rail' | 'winch': where she gets up from), fps, frames, duration, from,
//                                              scale, bones, contact [l, r] (Uint8Array a frame), hold [l, r], grips, phases,
//                                              plants [l, r] ([t0, t1, x, z, yaw] each; a step-turn's plant adds
//                                              [yaw after, pivot t0, t1]: the planted foot turns on the deck) }
//   const P = createClipPlayer(clip, figureJson, sex, sc)
//   P.sample(t, mirror)  → the pose at t (s, clamped to the clip): { R: per-bone 3 × 3 (row-major, by name), J: joints (by name) }
//   P.targets(pose, T)   fills the rig's targets T from a sampled pose (T as render/boat/crew.js mkT makes them); a planted foot
//                        is pinned on its plant (the clip's own list: a slerped leg between two frames drifts a millimetre or two)
//   P.contact(t, mirror) → [l, r]: 1 where that foot is planted in the clip at t (mirrored: the feet swap)
const B64 = (s) => {
  if (typeof atob === 'function') { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  return new Uint8Array(Buffer.from(s, 'base64'));   // (Node without atob)
};
const KNEE = 0.04;   // m: the toes' lean on the knee's way (a bent knee's own offset, 0.1-0.3 m, wins)
const ELB = 0.7;   // the natural elbow's share in the clip's elbow hint (render/figureRig.js ARM: the shoulder's twist range)
const MIRROR = (n) => (n.endsWith('_l') ? `${n.slice(0, -2)}_r` : n.endsWith('_r') ? `${n.slice(0, -2)}_l` : n);

export function parseCrewClip(json) {
  if (!json || json.version !== 1 || !Array.isArray(json.bones)) throw new Error('not a crew clip');
  const nb = json.bones.length, n = json.frames;
  const qb = B64(json.q), hb = B64(json.hip);
  const q16 = new Int16Array(qb.buffer, qb.byteOffset, qb.byteLength / 2), h16 = new Int16Array(hb.buffer, hb.byteOffset, hb.byteLength / 2);
  if (q16.length !== n * nb * 4 || h16.length !== n * 3) throw new Error('crew clip: sizes');
  const q = new Float32Array(q16.length), hip = new Float32Array(h16.length);
  for (let i = 0; i < q16.length; i += 4) { const a = q16[i] / 32767, b = q16[i + 1] / 32767, c = q16[i + 2] / 32767, d = q16[i + 3] / 32767, l = Math.hypot(a, b, c, d) || 1; q[i] = a / l; q[i + 1] = b / l; q[i + 2] = c / l; q[i + 3] = d / l; }
  for (let i = 0; i < h16.length; i++) hip[i] = h16[i] / 1000;
  const bits = (s) => Uint8Array.from(s, (ch) => (ch === '1' ? 1 : 0));
  return { name: json.name, start: json.start ?? 'rail', fps: json.fps, frames: n, duration: json.duration, from: json.from ?? -1, scale: json.scale, sex: json.sex, bones: json.bones, q, hip,
    contact: json.contact.map(bits), hold: (json.hold ?? []).map(bits), grips: json.grips ?? [], phases: json.phases ?? {}, plants: json.plants ?? [[], []], holds: json.holds ?? [] };
}

// a plant's toes' way at t: its own, or pivoting on the deck to the next way (a step-turn: [.., yaw, yaw after, the pivot's start, end])
const plantYaw = (p, t) => { if (p.length < 8) return p[4]; const u = Math.min(1, Math.max(0, (t - p[6]) / (p[7] - p[6]))); return p[4] + Math.atan2(Math.sin(p[5] - p[4]), Math.cos(p[5] - p[4])) * u * u * (3 - 2 * u); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unitInto = (o, x, y, z) => { const l = Math.hypot(x, y, z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o; };
// a quaternion (w, x, y, z) as a row-major 3 × 3 into m
function qmat(w, x, y, z, m) {
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y);
  m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x);
  m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y);
  return m;
}
const col = (m, v, o) => { o[0] = m[0] * v[0] + m[1] * v[1] + m[2] * v[2]; o[1] = m[3] * v[0] + m[4] * v[1] + m[5] * v[2]; o[2] = m[6] * v[0] + m[7] * v[1] + m[8] * v[2]; return o; };

export function createClipPlayer(clip, figureJson, sex, sc) {
  const fig = figureJson.figures[sex] ?? figureJson.figures[figureJson.sexes[0]], names = figureJson.bones, J = fig.joints, P = fig.parents;
  const idx = (n) => names.indexOf(n);
  const nb = clip.bones.length, slot = new Map(clip.bones.map((b, i) => [b, i]));
  // the forward kinematics' order: a clip bone after its parent (the pelvis first, at the clip's hips)
  const order = [], seen = new Set();
  const put = (b) => { if (seen.has(b)) return; const p = names[P[idx(b)]]; if (slot.has(p)) put(p); seen.add(b); order.push(b); };
  for (const b of clip.bones) put(b);
  const off = new Map(order.map((b) => { const i = idx(b), p = P[i]; return [b, sub(J[i], J[p]).map((v) => v * sc)]; }));
  const parentOf = new Map(order.map((b) => [b, names[P[idx(b)]]]));
  const pose = { t: 0, mirror: false, R: Object.fromEntries(clip.bones.map((b) => [b, new Float64Array(9)])), J: Object.fromEntries(clip.bones.map((b) => [b, [0, 0, 0]])) };
  const qa = new Float64Array(4), tmp = [0, 0, 0];
  function slerpInto(i0, i1, a, k, mirror, out) {
    let w0 = clip.q[i0 + k], x0 = clip.q[i0 + k + 1], y0 = clip.q[i0 + k + 2], z0 = clip.q[i0 + k + 3];
    let w1 = clip.q[i1 + k], x1 = clip.q[i1 + k + 1], y1 = clip.q[i1 + k + 2], z1 = clip.q[i1 + k + 3];
    let d = w0 * w1 + x0 * x1 + y0 * y1 + z0 * z1;
    if (d < 0) { w1 = -w1; x1 = -x1; y1 = -y1; z1 = -z1; d = -d; }
    let s0 = 1 - a, s1 = a;
    if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); s0 = Math.sin((1 - a) * th) / sn; s1 = Math.sin(a * th) / sn; }
    let w = s0 * w0 + s1 * w1, x = s0 * x0 + s1 * x1, y = s0 * y0 + s1 * y1, z = s0 * z0 + s1 * z1;
    const l = Math.hypot(w, x, y, z) || 1; w /= l; x /= l; y /= l; z /= l;
    if (mirror) { y = -y; z = -z; }   // the reflection x → −x conjugating a turn: (w, x, −y, −z)
    out[0] = w; out[1] = x; out[2] = y; out[3] = z;
  }
  function sample(t, mirror = false) {
    pose.t = t; pose.mirror = mirror;
    const f = Math.min(Math.max(t * clip.fps, 0), clip.frames - 1), i = Math.min(Math.floor(f), clip.frames - 2), a = Math.min(1, f - i);
    for (const b of clip.bones) {
      const src = slot.get(mirror ? MIRROR(b) : b);
      slerpInto(i * nb * 4, (i + 1) * nb * 4, a, src * 4, mirror, qa);
      qmat(qa[0], qa[1], qa[2], qa[3], pose.R[b]);
    }
    const h0 = i * 3, h1 = (i + 1) * 3, pj = pose.J.pelvis;
    for (let c = 0; c < 3; c++) pj[c] = clip.hip[h0 + c] + (clip.hip[h1 + c] - clip.hip[h0 + c]) * a;
    if (mirror) pj[0] = -pj[0];
    for (const b of order) {
      if (b === 'pelvis') continue;
      const p = parentOf.get(b), o = col(pose.R[p], off.get(b), tmp), pp = pose.J[p], q = pose.J[b];
      q[0] = pp[0] + o[0]; q[1] = pp[1] + o[1]; q[2] = pp[2] + o[2];
    }
    return pose;
  }
  const NX = [-1, 0, 0], Y = [0, 1, 0], NY = [0, -1, 0], Z = [0, 0, 1];
  const right = [0, 0, 0], up = [0, 1, 0], fwd = [0, 0, 0], v = [0, 0, 0], hf = [0, 0, 0];
  function targets(ps, T) {
    const R = ps.R, Jp = ps.J;
    for (let c = 0; c < 3; c++) T.hip[c] = Jp.pelvis[c];
    col(R.pelvis, Y, T.pelvisUp); col(R.spine_03, Y, T.up);
    col(R.spine_03, NX, T.across);
    T.pelvisAcross ??= [0, 0, 0]; col(R.pelvis, NX, T.pelvisAcross);
    col(R.spine_03, NX, right); col(R.spine_03, Y, up);
    fwd[0] = up[1] * right[2] - up[2] * right[1]; fwd[1] = up[2] * right[0] - up[0] * right[2]; fwd[2] = up[0] * right[1] - up[1] * right[0];
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 'l' : 'r', side = i === 0 ? 1 : -1;
      const sh = Jp[`upperarm_${s}`], el = Jp[`lowerarm_${s}`], wr = Jp[`hand_${s}`];
      for (let c = 0; c < 3; c++) T.hands[i][c] = wr[c];
      // the elbow's way off the shoulder–wrist line, in the chest's frame [out of its own side, up, forward]
      for (let c = 0; c < 3; c++) v[c] = el[c] - 0.5 * (sh[c] + wr[c]);
      // leaned toward the natural way (down, out of its own side, a little back) as the rig's own hint is: a nearly straight arm's
      // elbow is barely off that line, and an elbow the take carried forward fights the shoulder's twist (the rig would flip it)
      unitInto(v, -side * dot(v, right), dot(v, up), dot(v, fwd));
      unitInto(T.elbowLocal[i], v[0] + ELB * 0.55, v[1] - ELB * 0.8, v[2] - ELB * 0.25);
      col(R[`hand_${s}`], NY, T.palm[i]);
      const hj = Jp[`thigh_${s}`], kn = Jp[`calf_${s}`], an = Jp[`foot_${s}`];
      for (let c = 0; c < 3; c++) T.feet[i][c] = an[c];
      col(R[`foot_${s}`], Z, v); unitInto(T.footFwds[i], v[0], 0, v[2]);
      // (the knee's way off the hip–ankle line, with a small lean toward the toes: a walking leg is nearly straight, its knee barely
      // off that line, and the bare offset swings round it from frame to frame; the knee then stays over the toes)
      unitInto(T.kneePole[i], kn[0] - 0.5 * (hj[0] + an[0]) + KNEE * T.footFwds[i][0], kn[1] - 0.5 * (hj[1] + an[1]), kn[2] - 0.5 * (hj[2] + an[2]) + KNEE * T.footFwds[i][2]);
    }
    // the head's turn against the chest (the rig's headYaw: + to her right; headPitch: + the chin up), its level from the chest
    col(R.Head, Z, hf);
    T.headYaw = Math.atan2(dot(hf, right), dot(hf, fwd)); T.headPitch = Math.asin(Math.max(-1, Math.min(1, dot(hf, up))));
    T.headLevel = 0;
    // the plants (mirrored: the feet swap, x → −x)
    for (let i = 0; i < 2; i++) {
      for (const p of clip.plants[ps.mirror ? 1 - i : i]) {
        if (ps.t >= p[0] && ps.t <= p[1]) { T.feet[i][0] = ps.mirror ? -p[2] : p[2]; T.feet[i][2] = p[3]; const y0 = plantYaw(p, ps.t), yw = ps.mirror ? Math.PI - y0 : y0; T.footFwds[i][0] = Math.cos(yw); T.footFwds[i][1] = 0; T.footFwds[i][2] = Math.sin(yw); break; }
      }
    }
    return T;
  }
  function contact(t, mirror = false) {
    const f = Math.min(Math.max(Math.round(t * clip.fps), 0), clip.frames - 1), c = clip.contact;
    return mirror ? [c[1][f], c[0][f]] : [c[0][f], c[1][f]];
  }
  return { sample, targets, contact, clip };
}
