// The sailplane pilot's head, sculpted by code in the head's own frame (x the head's left, y up, z the face; the origin the figure's
// head joint, metres): the kayakers' figure (render/gliderPilot.js) keeps the body, and above its neck this head takes the place of its
// low-poly face and moulded hat. A face with a real profile (brow, nose, lips, chin, the jaw's angle), ears, a six-panel cotton cap with
// a soft crown and a pre-curved brim standing off the head, and wrap sport sunglasses on the nose. Pure: plain arrays, no GPU
// (render/sailplaneMesh.js builds it into the sailplane's mesh; render/glider.js carries it by the figure's head rows).
//   headAt(i, j)        a point of the head's skin: i round it (0 and 1 the back, 0.5 the nose), j from the neck (0) to the crown (1)
//   capAt(i, j)         the cap's crown: i round it from the front, j from the button (0) down to its sweatband (1)
//   brimAt(i, j, up)    the brim: i across (0 its left end, 1 its right), j from the crown's band (0) out to its edge (1); up: its top face
//   lensAt(i, j)        the sunglasses' wrap lens: i across, j from its foot to its top
//   earAt(i, j, side)   an ear (side 1 the head's left, −1 its right): i round it, j from its middle out to its rim
//   buildPilotHead(M, slots)  pushes the head, the ears, the cap, the brim, the lens, its frame and its temples into a meshBuilder
//   NECK_CUT            the figure's own head is not drawn above this line (its bind frame: render/gliderPilot.js)

// the profile (m, the head's frame), each a key list [y, value] read by a Catmull-Rom spline: the face's front at the midline (FRONT,
// without the nose and the lips), the back of the head (BACK, negative z), the half width (WIDE); ef: how square the face's front
// is across (a superellipse's power: over 2 a flat face, under it a pointed chin); the nose (NOSE: how far it stands out of the face,
// NOSE_W: its half width), the lips (LIPS); an adult man's head (chin to crown 0.21 m, 0.155 m wide, 0.20 m deep), sized to the
// figure's own (its chin at the head joint's height, its nose 0.13 m ahead of it)
export const FRONT = Object.freeze([[-0.05, 0.040], [-0.028, 0.045], [-0.014, 0.058], [-0.005, 0.080], [0.004, 0.093], [0.016, 0.097], [0.03, 0.100],
  [0.05, 0.102], [0.07, 0.101], [0.088, 0.096], [0.103, 0.105], [0.125, 0.103], [0.15, 0.094], [0.175, 0.068], [0.196, 0.030], [0.208, 0.0]].map(Object.freeze));
export const BACK = Object.freeze([[-0.05, -0.090], [-0.028, -0.086], [0.0, -0.072], [0.03, -0.077], [0.06, -0.089], [0.09, -0.097], [0.12, -0.099],
  [0.15, -0.093], [0.175, -0.074], [0.196, -0.038], [0.208, 0.0]].map(Object.freeze));
export const WIDE = Object.freeze([[-0.05, 0.064], [-0.028, 0.062], [0.0, 0.06], [0.02, 0.063], [0.05, 0.068], [0.08, 0.073], [0.11, 0.077], [0.14, 0.077],
  [0.165, 0.068], [0.19, 0.045], [0.208, 0.0]].map(Object.freeze));
const EF = Object.freeze([[-0.05, 2.2], [0.0, 2.4], [0.03, 2.9], [0.08, 3.1], [0.14, 2.8], [0.208, 2.4]].map(Object.freeze));
export const NOSE = Object.freeze([[0.036, 0.0], [0.041, 0.010], [0.046, 0.019], [0.052, 0.022], [0.06, 0.019], [0.07, 0.014], [0.08, 0.010], [0.092, 0.004], [0.1, 0.0]].map(Object.freeze));
const NOSE_W = Object.freeze([[0.036, 0.019], [0.046, 0.017], [0.056, 0.011], [0.08, 0.008], [0.1, 0.009]].map(Object.freeze));
export const LIPS = Object.freeze({ y: Object.freeze([0.021, 0.037]), m: 0.0045, w: 0.024, mouth: 0.0312, mouthM: 0.0018, chin: Object.freeze([0.011, 0.004, 0.019]),
  eye: Object.freeze({ x: 0.033, y: 0.088, r: Object.freeze([0.013, 0.011]), m: 0.007 }), cheek: Object.freeze({ y: 0.074, a: 0.9, m: 0.004 }) });
// the figure's head and neck are not drawn above y (bind frame: just under its chin) within x0 of the spine, the line rising steeply
// past it to keep the shoulders; the head's own neck runs down over the figure's cut, its nape sloping back into the shoulders as the
// figure's does
export const NECK_CUT = Object.freeze({ y: 1.57, x0: 0.075, rise: 4.0 });
// the head joint in the figure's bind frame and the figure's scale (render/figureRig.js: the bake's): a bind point b sits at
// (b − JOINT) × SCALE in the head's frame
export const JOINT = Object.freeze([0, 1.5998, -0.0174]);
export const SCALE = 0.978;

// a Catmull-Rom spline through keys [x, y] (clamped at the ends)
export function spline(keys, x) {
  const n = keys.length;
  if (x <= keys[0][0]) return keys[0][1];
  if (x >= keys[n - 1][0]) return keys[n - 1][1];
  let k = 0; while (x > keys[k + 1][0]) k++;
  const p0 = keys[Math.max(0, k - 1)], p1 = keys[k], p2 = keys[k + 1], p3 = keys[Math.min(n - 1, k + 2)];
  const t = (x - p1[0]) / (p2[0] - p1[0]), t2 = t * t, t3 = t2 * t;
  // the tangents scaled to the knots' spacing (keys need not be even)
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]), m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
}
const g2 = (d, r) => Math.exp(-((d / r) ** 2));
const pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const Y0 = FRONT[0][0], Y1 = FRONT[FRONT.length - 1][0];
// the angle round the head for i (0 and 1 the back, 0.5 the face): denser over the face, where the nose and the lips need it
const roundA = (i) => { const u = 2 * i - 1; return Math.PI * (0.35 * u + 0.65 * u * Math.abs(u)); };
export function headAt(i, j) {
  const y = Y0 + (Y1 - Y0) * j, t = roundA(i), c = Math.cos(t), s = Math.sin(t);
  const W = spline(WIDE, y), F = spline(FRONT, y), B = spline(BACK, y), e = spline(EF, y);
  let x = W * pw(s, 2 / (c > 0 ? e : 2.2)), z = c > 0 ? F * pw(c, 2 / e) : B * -pw(c, 2 / 2.2);
  if (c > 0) {
    const L = LIPS, ax = Math.abs(x);
    // the nose, the lips with the mouth's line between them, the chin's point; the eyes' sockets under the brow
    z += spline(NOSE, y) * g2(x, spline(NOSE_W, y));
    z += L.m * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - L.y[0]) / (L.y[1] - L.y[0])))) * g2(x, L.w) - L.mouthM * g2(y - L.mouth, 0.0016) * g2(x, L.w * 1.05);
    z += L.chin[1] * g2(y - L.chin[0], 0.009) * g2(x, L.chin[2]);
    z -= L.eye.m * g2(ax - L.eye.x, L.eye.r[0]) * g2(y - L.eye.y, L.eye.r[1]);
    // the cheekbones a little proud under the eyes, toward the sides
    const k = L.cheek.m * g2(y - L.cheek.y, 0.014) * g2(Math.atan2(ax, z) - L.cheek.a, 0.35);
    x += Math.sign(x) * k; z += k * 0.5;
  }
  return [x, y, z];
}

// the cap: its crown a dome over the skull (CAP_FORM: its centre, half sizes across, up, ahead and behind), its sweatband on a plane
// tilted down toward the back (band: its height at the front, at the back), six gores puffed a few millimetres between their seams
// (puff), the crown a little flattened under the button (flat), the cloth's soft dents (dent: their height), the front panels folded in
// (crease, fold: the soft cotton of an unstructured cap, never a moulded shell); the brim pre-curved:
// its reach ahead at the middle, its ends' angle round the band, how far it droops at its sides and tilts down ahead, its thickness
export const CAP_FORM = Object.freeze({ c: Object.freeze([0, 0.104, -0.004]), r: Object.freeze([0.088, 0.114, 0.114, 0.106]), e: 2.6, band: Object.freeze([0.126, 0.074]),
  gores: 6, puff: 0.0045, flat: 0.08, dent: 0.005, crease: 0.008, fold: 0.45, slouch: 0.012, brim: Object.freeze({ reach: 0.074, end: 1.2, droop: 0.026, tilt: 0.2, thick: 0.004 }) });
const bandY = (a) => { const B = CAP_FORM.band; return (B[0] + B[1]) / 2 + (B[0] - B[1]) / 2 * Math.cos(a); };
// a point of the crown at angle a round it (0 ahead, + toward the head's left) and polar share j (0 the button, 1 the band)
function crownPt(a, j, puffK = 1) {
  const C = CAP_FORM, [rx, ry, rf, rb] = C.r, c = Math.cos(a), s = Math.sin(a);
  const cb = Math.max(-1, Math.min(1, (bandY(a) - C.c[1]) / ry)), phi = Math.acos(cb) * j;
  const seamK = Math.abs(Math.sin(a * C.gores / 2));   // 0 on a seam, 1 at a gore's middle
  // an unstructured cap's front panels folded in across the crown (crease: its depth, at the share fold down from the button)
  const fold = C.crease * g2(j - C.fold, 0.12) * Math.max(0, c) ** 2;
  // the worn cotton's slouch: the crown's cloth hung off the skull more on one side and toward the back, a broken dome, never a
  // turned one (outward only: the skull never through it)
  const slouch = C.slouch * (0.5 + 0.5 * Math.sin(a * 2 + 0.7)) * Math.sin(Math.PI * j) * (0.6 + 0.4 * Math.sin(a * 3 + 2.1));
  const r = 1 + puffK * (C.puff * seamK * seamK * Math.sin(Math.PI * Math.min(1, j * 1.15)) + C.dent * Math.sin(a * 5 + 1.3) * Math.sin(j * 7.0) - fold + slouch) / 0.1;
  const y = C.c[1] + ry * Math.cos(phi) * (1 - C.flat * (1 - j) * (1 - j));
  // the crown's plan a rounded square (C.e), as the gores' panels sit square over the brow and the temples
  return [rx * Math.sin(phi) * pw(s, 2 / C.e) * r, y, (c > 0 ? rf : rb) * Math.sin(phi) * pw(c, 2 / C.e) * r + C.c[2]];
}
export function capAt(i, j) { return crownPt((i - 0.5) * 2 * Math.PI, j); }
// the brim: from the band's front arc (a from −end to +end) out to a rounded edge, drooping at its sides, its top face thick over the foot
export function brimAt(i, j, up) {
  const B = CAP_FORM.brim, a = (i - 0.5) * 2 * B.end, root = crownPt(a, 1, 0), u = a / B.end;
  const reach = B.reach * Math.sqrt(Math.max(0, 1 - u * u)) * (0.92 + 0.08 * Math.cos(u * 1.5));
  const out = [Math.sin(a), 0, Math.cos(a)], d = reach * j;
  const droop = B.droop * u * u * Math.min(1, j * 1.6) + B.tilt * d;
  return [root[0] + out[0] * d, root[1] - droop + (up ? B.thick * (1 - 0.5 * j) : 0) - 0.002, root[2] + out[2] * d];
}

// the sunglasses: a wrap sport shield round the face in front of the eyes (SHADES: its centre's height, its radii across and ahead,
// its ends' angle, its half height at the eyes and at the ends, the bridge's notch over the nose: how high, how wide; its base curve
// up and down), a thin top frame along it and the temples back to over the ears
export const SHADES = Object.freeze({ y: 0.089, rx: 0.092, rz: 0.125, end: 1.25, h: 0.019, hEnd: 0.009, notch: Object.freeze([0.62, 0.2]), curve: 0.007,
  temple: Object.freeze({ to: Object.freeze([0.078, 0.093, -0.035]), r: 0.0022 }), rim: 0.0016 });
export function lensAt(i, j) {
  const S = SHADES, a = (i - 0.5) * 2 * S.end, u = Math.abs(a) / S.end;
  const h = S.h + (S.hEnd - S.h) * u * u, foot = -h + 2 * h * S.notch[0] * g2(a, S.notch[1]), top = h * (1 - 0.15 * u);
  const yy = foot + (top - foot) * j, k = yy / S.h;
  return [S.rx * Math.sin(a), S.y + yy, S.rz * Math.cos(a) - S.curve * k * k];
}
// an ear: a flattened lump on the head's side, tilted back at its top and flared out behind; its bowl (the concha) dished in, the
// helix a rolled rim round its top and back (helix: its height, its place out toward the edge, its width), the lobe narrower than the
// top (lobe: the share of the depth it keeps at its foot), so it reads as an ear, never a round tab (EAR)
export const EAR = Object.freeze({ c: Object.freeze([0.073, 0.064, -0.012]), r: Object.freeze([0.006, 0.025, 0.015]), tilt: 0.25, flare: 0.3, bowl: 0.005,
  helix: Object.freeze([0.005, 0.85, 0.15]), lobe: 0.7 });
export function earAt(i, j, side) {
  const E = EAR, t = i * 2 * Math.PI, ph = j * Math.PI;   // ph: 0 the outer face's middle … π the inner's
  const out = Math.cos(ph) > 0 ? 1 : 0, low = Math.max(0, -Math.sin(t));   // low: toward the lobe
  const ly = E.r[1] * Math.sin(ph) * Math.sin(t), lz = E.r[2] * Math.sin(ph) * Math.cos(t) * (1 - (1 - E.lobe) * low);
  // the helix rolls round the top and the back (not the front, where the ear meets the cheek), none down the lobe
  const rimK = (1 - low) * Math.min(1, Math.max(0, 0.5 - 0.5 * Math.cos(t)) * 1.6);
  let lx = E.r[0] * Math.cos(ph) - E.bowl * g2(Math.sin(ph), 0.6) * out + E.helix[0] * g2(Math.sin(ph) - E.helix[1], E.helix[2]) * out * rimK;
  // flared out behind: the back of the ear stands off the head
  lx += Math.max(0, -lz) * E.flare;
  const ct = Math.cos(E.tilt), st = Math.sin(E.tilt);
  return [side * (E.c[0] + lx), E.c[1] + ly * ct - lz * st, E.c[2] + ly * st + lz * ct];
}

// a grid of points to triangles in the builder M (its own normals from the grid, as meshBuilder's grid), u, c per vertex
function patch(M, f, nu, nv, slot, uc, { flipN = false } = {}) {
  const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nrm = (i, j) => {
    const du = sub(at(i + 1, j), at(i - 1, j)), dv = sub(at(i, j + 1), at(i, j - 1));
    const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]], l = Math.hypot(...n) || 1;
    return n.map((x) => (flipN ? -x : x) / l);
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) {
    const w = uc(a / nu, b / nv); M.push(at(a, b), nrm(a, b), slot, w[0], w[1]);
  }
}
// the head into the builder: slots { skin, cap, shades } (render/gliderMesh.js SLOT); u, c: the head's skin (0, j up it), the ears
// (1, j), the crown (0, j), the brim (1 top, 2 under, j out), the sweatband's button (3); the lens (0, j), the frame and temples (1)
export function buildPilotHead(M, slots, { round = 56, rows = 48 } = {}) {
  patch(M, headAt, round, rows, slots.skin, (i, j) => [0, j], { flipN: true });
  for (const side of [1, -1]) patch(M, (i, j) => earAt(i, j, side), 14, 8, slots.skin, (i, j) => [1, j], { flipN: side < 0 });
  patch(M, capAt, round, 14, slots.cap, (i, j) => [0, j]);
  patch(M, (i, j) => brimAt(i, j, true), 24, 6, slots.cap, (i, j) => [1, j], { flipN: true });
  patch(M, (i, j) => brimAt(i, j, false), 24, 6, slots.cap, (i, j) => [2, j]);
  patch(M, (i, k) => { const t = brimAt(i, 1, true), b = brimAt(i, 1, false); return t.map((x, q) => x + (b[q] - x) * k); }, 24, 1, slots.cap, () => [2, 1]);
  // the button on the crown: a small cloth-covered dome
  patch(M, (i, j) => { const t = i * 2 * Math.PI, r = 0.0075 * Math.sin(j * Math.PI / 2), top = crownPt(0, 0, 0); return [r * Math.sin(t), top[1] + 0.003 * Math.cos(j * Math.PI / 2), top[2] + r * Math.cos(t)]; }, 10, 3, slots.cap, () => [3, 0], { flipN: true });
  patch(M, lensAt, 32, 6, slots.shades, (i, j) => [0, j], { flipN: true });
  // the frame: a thin bar along the lens's top, the temples back to over the ears
  const S = SHADES, bar = (i) => { const p = lensAt(i, 1); return [p[0], p[1] + S.rim * 0.5, p[2]]; };
  patch(M, (i, j) => { const p = bar(i), a = j * 2 * Math.PI, n = [Math.sin((i - 0.5) * 2 * S.end), 0, Math.cos((i - 0.5) * 2 * S.end)];
    return [p[0] + n[0] * S.rim * Math.cos(a), p[1] + S.rim * Math.sin(a), p[2] + n[2] * S.rim * Math.cos(a)]; }, 24, 5, slots.shades, () => [1, 0]);
  for (const side of [1, -1]) {
    const from = lensAt(side > 0 ? 1 : 0, 0.75), to = [side * S.temple.to[0], S.temple.to[1], S.temple.to[2]];
    patch(M, (i, j) => { const p = from.map((x, q) => x + (to[q] - x) * i), a = j * 2 * Math.PI; return [p[0] + side * S.temple.r * Math.cos(a) * 0.6, p[1] + S.temple.r * Math.sin(a) * 1.6, p[2]]; },
      8, 5, slots.shades, () => [1, 0], { flipN: side < 0 });
  }
}

// the head's look (linear; render/glider.js shades it): the skin an outdoor tan, a quiet one (a saturated tan read as an orange mannequin); the hair a dark brown under the cap, from the nape (hair[0]: its line's height
// behind) up to the temples (hair[1]: in front, by z hairZ); the stubble over the jaw and the upper lip (its rows, its shade); the
// sun's flush on the nose, the cheeks and the ears (centres, radius, the ears' share, tint); the throat in the jaw's shade (its darkness); the shirt's
// collar round the neck (its line's height ahead and behind, its band's depth); the cap's six gores (seams, top stitching, the
// sweatband's stitch over the band, the brim's rows of stitching across its reach, the sweat's darkening near the band, the crown's sun
// fade); crumple: the worn cloth's creases (their height, m; their frequency round the crown and up it), the seams' pucker (m), the
// sun-faded blotches' share; the lens: a smoked shield under a bronze mirror coat (its reflectance head on, its tint: a pale blue mirror read as a toy's), the frame matte black
export const HEAD_LOOK = Object.freeze({ skin: Object.freeze([0.24, 0.185, 0.155]), hair: Object.freeze([0.025, 0.095]), hairZ: Object.freeze([-0.06, 0.045]), hairCol: Object.freeze([0.030, 0.021, 0.015]),
  stubble: Object.freeze({ y: Object.freeze([-0.008, 0.046]), z: 0.04, shade: Object.freeze([0.80, 0.79, 0.82]) }),
  flush: Object.freeze({ nose: Object.freeze([0, 0.052, 0.125]), cheek: Object.freeze([0.05, 0.068, 0.085]), r: 0.028, ear: 0.4, warm: Object.freeze([1.08, 0.95, 0.92]) }),
  crumple: Object.freeze({ m: 0.0016, across: 5.0, along: 70.0, pucker: 0.0006, blotch: 0.14 }),
  jaw: 0.35, collar: Object.freeze({ y: Object.freeze([-0.034, 0.022]), m: 0.022 }), seam: 0.0018, stitch: 0.0007, brimRows: 6, sweat: 0.15, fade: 0.2,
  lens: Object.freeze({ f0: 0.3, tint: Object.freeze([0.46, 0.43, 0.38]), smoke: Object.freeze([0.006, 0.006, 0.006]) }), frame: Object.freeze([0.016, 0.016, 0.017]) });
// the face's hollows in the head's frame, each a soft blob of occlusion on the sky's light (and a share k of the sun's, the skin's
// darker there): the eye sockets under the glasses' lens, under the nose, the folds from the nose's wings to the mouth's corners, under
// the lower lip; [centre x (mirrored), y, z], its radius, its depth; ear: the ear's bowl's depth
export const FACE_AO = Object.freeze({ k: 0.35, ear: 0.45, blobs: Object.freeze([
  Object.freeze({ c: Object.freeze([0.034, 0.086, 0.086]), r: 0.017, d: 0.6 }), Object.freeze({ c: Object.freeze([0, 0.038, 0.112]), r: 0.011, d: 0.45 }),
  Object.freeze({ c: Object.freeze([0.024, 0.040, 0.098]), r: 0.010, d: 0.3 }), Object.freeze({ c: Object.freeze([0, 0.016, 0.104]), r: 0.008, d: 0.3 })]) });
// the brim's shade on the face and the glasses (head frame): its plane's height, where it leaves the crown ahead, its reach and half width
export const BRIM_SHADE = Object.freeze({ y: 0.115, z0: 0.1, reach: CAP_FORM.brim.reach, half: 0.09, sky: 0.5 });
// the shader's rule (render/gliderPilot.js): true where the figure's own head is not drawn, at a bind-frame point
export const aboveNeckCut = (bp) => bp[1] > NECK_CUT.y + NECK_CUT.rise * Math.max(Math.abs(bp[0]) - NECK_CUT.x0, 0);
