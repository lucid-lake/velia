// The hang glider and its pilot, built by code from a topless T2C-class wing's published figures (9.9 m span, 13.4 m², nose angle
// 127–132°, 92 % double surface, 60 mm front leading edges; Wills Wing's T2C page and the T2 manual: ATTRIBUTION.md "The hang glider
// (facts)"). Pure: plain arrays, no GPU (render/glider.js uploads them; v2/tests/glider-mesh.test.mjs reads them).
// Frame: x starboard, y up, z aft (the nose at −z), metres, the origin at the flight model's centre of gravity: the keel runs 1.3 m
// over it (polars.js wingUpM), the pilot hangs prone under the hang point (x 0, z 0) with the chest just over the basetube.
// Not published, estimated here: the tip chord 0.75 m (so the root chord is 1.96 m from the area), the keel 2.45 m, the camber (7 %
// inboard, 4 % at the tip, at 35 % chord), 11° of washout, 1.5° of anhedral, the control frame (1.70 m downtubes, a 1.40 m
// basetube raked 12° forward), 13 top battens a side. Battens, seams and the scrim are the shader's, not geometry.
// A vertex: position (3), normal (3), material slot (1), span u (−1 left tip … 1 right tip; 0 off the sail), chord c (0 the leading
// edge … 1 the trailing edge; the flex reads both: the frame, the wires and the pilot have u = 0 and never move).
//   buildHangMesh() → { data: Float32Array, count, tris, planform: [[x, z], …], hang: [0, 1.3, 0] }
export const HANG = Object.freeze({
  spanM: 9.9, areaM2: 13.4, noseDeg: 130,
  tipChordM: 0.75, keelM: 2.45, keelY: 1.3, noseZ: -1.30,
  camber: Object.freeze({ root: 0.07, tip: 0.04, at: 0.35 }), washoutDeg: 11, anhedralDeg: 1.5,
  lower: Object.freeze({ spanShare: 0.92, closeAt: 0.65, depth: 0.055 }),
  leR: 0.032, battens: 13,
  frame: Object.freeze({ top: Object.freeze([0.05, 1.27, -0.05]), base: Object.freeze([0.70, -0.27, -0.38]), dt: Object.freeze([0.035, 0.013]), bt: Object.freeze([0.030, 0.012]) }),
  wireR: 0.0035,
});
export const SLOT = Object.freeze({ film: 0, dacronLE: 1, dacronTE: 2, under: 3, tube: 4, carbon: 5, wire: 6, fitting: 7, pod: 8, chute: 9, helmet: 10, visor: 11, sleeve: 12, glove: 13, strap: 14, trouser: 15, shoe: 16 });
// the pilot's hips (the pivot the body swings upright about for a landing) and the hands' and shoulders' places (the arms bend between)
export const PILOT = Object.freeze({ hips: Object.freeze([0, -0.12, 0.15]), shoulder: Object.freeze([0.19, -0.05, -0.40]), uprightDeg: 80, podFold: 0.72 });
export const VF = 9;
// the right hand's grip on its downtube, 35 % up from the basetube (the left mirrors it)
export const GRIP = Object.freeze(HANG.frame.base.map((b, i) => b + (HANG.frame.top[i] - b) * 0.35));
const DEG = Math.PI / 180;

export const chordAt = (u) => HANG.tipChordM * u + (2 * HANG.areaM2 / HANG.spanM - HANG.tipChordM) * (1 - u);   // u: 0 the root … 1 the tip
export const leZ = (u) => HANG.noseZ + u * (HANG.spanM / 2) * Math.tan((90 - HANG.noseDeg / 2) * DEG);
// the trailing edge's scallop between the batten tips (m of chord taken back)
const scallop = (u) => { const f = (u * HANG.battens) % 1; return 0.035 * Math.sin(Math.PI * f) ** 2 * (u < 0.98 ? 1 : 0); };

// the sail's top surface at span u (0 root … 1 tip) and chord c (0 … 1), x ≥ 0
export function sailTop(u, c) {
  const H = HANG, half = H.spanM / 2, ch = chordAt(u) - scallop(u) * c * c, x = u * half, z = leZ(u) + c * ch;
  const cam = (H.camber.root + (H.camber.tip - H.camber.root) * u) * chordAt(u);
  const shape = c < H.camber.at ? 1 - ((H.camber.at - c) / H.camber.at) ** 2 : 1 - ((c - H.camber.at) / (1 - H.camber.at)) ** 2;
  const wash = Math.tan(H.washoutDeg * DEG * u ** 1.3) * c * chordAt(u);   // the tip's trailing edge up against its leading edge
  const tipCurl = u > 0.94 ? (u - 0.94) / 0.06 * 0.03 : 0;
  const y = H.keelY - x * Math.tan(H.anhedralDeg * DEG) + cam * shape + wash + tipCurl + H.leR;
  return [x, y, z];
}
// the lower surface: under the top from the leading edge's tube back to closeAt, out to spanShare of the half span
export function sailLower(u, c) {
  const H = HANG, top = sailTop(u, c * H.lower.closeAt), k = Math.min(1, (H.lower.spanShare - u) / 0.12);
  const d = H.lower.depth * chordAt(u) * Math.sin(Math.PI * Math.min(1, c)) ** 0.7 * Math.max(0, k);
  return [top[0], top[1] - d - 2 * H.leR * (1 - c) ** 3, top[2]];
}

export function buildHangMesh() {
  const v = [];
  const push = (p, n, s, u = 0, c = 0) => v.push(p[0], p[1], p[2], n[0], n[1], n[2], s, u, c);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mir = (p) => [-p[0], p[1], p[2]];
  // a smooth surface patch f(i/nu, j/nv) on a grid, its normal from the grid (flip: wound the other way); mirrored for both wings
  function grid(f, nu, nv, slotOf, { flip = false, both = true, uv = null } = {}) {
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
    const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    const nrm = (i, j) => { const du = sub(at(i + 1, j), at(i - 1, j)), dv = sub(at(i, j + 1), at(i, j - 1)); const n = norm(cross(dv, du)); return flip ? [-n[0], -n[1], -n[2]] : n; };
    for (const side of both ? [1, -1] : [1]) {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        const order = (flip ? side > 0 : side < 0) ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
        for (const k of order) {
          const [a, b] = q[k], p = at(a, b), n = nrm(a, b), s = slotOf(a / nu, b / nv), w = uv ? uv(a / nu, b / nv) : [0, 0];
          push(side > 0 ? p : mir(p), side > 0 ? n : [-n[0], n[1], n[2]], s, w[0] * side, w[1]);
        }
      }
    }
  }
  // a tube from a to b, radius r (an ellipse ra × rb, the long axis along `long` when given), seg sides
  function tube(a, b, ra, rb, seg, s, long = null) {
    const ax = norm(sub(b, a));
    let u = long ? norm(sub(long, ax.map((x) => x * (long[0] * ax[0] + long[1] * ax[1] + long[2] * ax[2])))) : norm(cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const w = cross(ax, u);
    const ring = (o, t) => { const c = Math.cos(t), sn = Math.sin(t); return [o[0] + (u[0] * c * ra + w[0] * sn * rb), o[1] + (u[1] * c * ra + w[1] * sn * rb), o[2] + (u[2] * c * ra + w[2] * sn * rb)]; };
    const nAt = (t) => norm([u[0] * Math.cos(t) * rb + w[0] * Math.sin(t) * ra, u[1] * Math.cos(t) * rb + w[1] * Math.sin(t) * ra, u[2] * Math.cos(t) * rb + w[2] * Math.sin(t) * ra]);
    for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * 2 * Math.PI, t1 = ((i + 1) / seg) * 2 * Math.PI;
      const p00 = ring(a, t0), p01 = ring(a, t1), p10 = ring(b, t0), p11 = ring(b, t1), n0 = nAt(t0), n1 = nAt(t1);
      push(p00, n0, s); push(p10, n0, s); push(p11, n1, s); push(p00, n0, s); push(p11, n1, s); push(p01, n1, s);
    }
  }
  // a lofted body along z: rings of (centre y, half width, half height, superellipse e) at stations; closed at both ends
  function loft(stations, s, n = 18, slotAt = null) {
    const ring = (st) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI, c = Math.cos(t), sn = Math.sin(t), e = st.e ?? 2.5;
      return [(st.x ?? 0) + st.a * Math.sign(c) * Math.abs(c) ** (2 / e), st.y + st.b * Math.sign(sn) * Math.abs(sn) ** (2 / e), st.z]; });
    const R = stations.map((st) => ring(st));
    const nAt = (k, i) => { const a = R[k][(i + 1) % n], b = R[k][(i + n - 1) % n], f = R[Math.min(R.length - 1, k + 1)][i], g = R[Math.max(0, k - 1)][i]; return norm(cross(sub(a, b), sub(f, g))); };
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, sl = slotAt ? slotAt(k, i) : s;
      push(R[k][i], nAt(k, i), sl); push(R[k + 1][i], nAt(k + 1, i), sl); push(R[k + 1][j], nAt(k + 1, j), sl);
      push(R[k][i], nAt(k, i), sl); push(R[k + 1][j], nAt(k + 1, j), sl); push(R[k][j], nAt(k, j), sl);
    }
    for (const [k, dir] of [[0, -1], [R.length - 1, 1]]) {
      const c = R[k].reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n, m[2] + p[2] / n], [0, 0, 0]), nn = [0, 0, dir];
      for (let i = 0; i < n; i++) { const a = R[k][i], b = R[k][(i + 1) % n]; if (dir > 0) { push(c, nn, s); push(a, nn, s); push(b, nn, s); } else { push(c, nn, s); push(b, nn, s); push(a, nn, s); } }
    }
  }

  const H = HANG, half = H.spanM / 2;
  // the sail: the top surface (the leading-edge panel, the film, the trailing-edge panel by chord), the lower surface, the pocket round the tube
  const topSlot = (u, c) => (c < 0.13 ? SLOT.dacronLE : c > 0.86 ? SLOT.dacronTE : SLOT.film);
  grid((i, j) => sailTop(i, j), 48, 18, (i, j) => topSlot(i, j), { uv: (i, j) => [i, j] });
  grid((i, j) => sailLower(i * H.lower.spanShare, j), 40, 10, () => SLOT.under, { flip: true, uv: (i, j) => [i * H.lower.spanShare, j * H.lower.closeAt] });
  // the leading-edge pocket: the sail wrapped round the tube, from the top surface's front over the nose and under to the lower surface
  grid((i, j) => { const p = sailTop(i, 0), a = Math.PI / 2 + j * Math.PI * 1.15, r = H.leR * (1 - 0.18 * i);
    return [p[0], p[1] - H.leR + Math.sin(a) * r, p[2] + Math.cos(a) * r - 0.004]; }, 48, 6, () => SLOT.dacronLE, { flip: true, uv: (i) => [i, 0] });
  // the tip: a closure from the top to the lower surface along the last station
  grid((i, j) => { const t = sailTop(1, j), b = sailTop(1, j); b[1] -= 0.04 * Math.sin(Math.PI * j) * (1 - i); return [t[0] + 0.002, t[1] - (t[1] - b[1]) * i - 0.004 * i, t[2]]; }, 2, 10, () => SLOT.dacronTE);
  // the keel (aft of the sail's root a short pocket) and the nose plate
  tube([0, H.keelY - 0.02, H.noseZ + 0.02], [0, H.keelY - 0.02, H.noseZ + H.keelM], 0.026, 0.026, 8, SLOT.tube);
  tube([0, H.keelY - 0.03, H.noseZ - 0.02], [0, H.keelY - 0.03, H.noseZ + 0.12], 0.04, 0.012, 6, SLOT.fitting, [0, 1, 0]);
  // the control frame: two streamlined downtubes and the carbon basetube (their long section along the flight), the apex bracket
  const F = H.frame, top = (s) => [s * F.top[0], F.top[1], F.top[2]], base = (s) => [s * F.base[0], F.base[1], F.base[2]];
  for (const s of [1, -1]) tube(top(s), base(s), F.dt[0], F.dt[1], 10, SLOT.tube, [0, 0, -1]);
  tube(base(-1), base(1), F.bt[0], F.bt[1], 10, SLOT.carbon, [0, 0, -1]);
  for (const s of [1, -1]) tube([s * (F.base[0] - 0.03), F.base[1] + 0.01, F.base[2]], [s * (F.base[0] + 0.03), F.base[1] - 0.01, F.base[2]], 0.04, 0.03, 8, SLOT.fitting);
  tube([0, H.keelY - 0.05, -0.12], [0, H.keelY - 0.05, 0.08], 0.045, 0.035, 8, SLOT.fitting);
  // the wires (3.5 mm): nose wires and rear wires from the basetube's corners, side wires to the leading edges at the crossbar
  const le = (u) => { const p = sailTop(u, 0); return [p[0], p[1] - H.leR, p[2] + H.leR]; };
  const nose = [0, H.keelY - 0.03, H.noseZ + 0.03], tail = [0, H.keelY - 0.03, H.noseZ + H.keelM - 0.02];
  for (const s of [1, -1]) {
    const b = base(s), l = le(0.56);
    tube(b, nose, H.wireR, H.wireR, 4, SLOT.wire); tube(b, tail, H.wireR, H.wireR, 4, SLOT.wire);
    tube(b, [s * l[0], l[1], l[2]], H.wireR, H.wireR, 4, SLOT.wire); tube([s * F.base[0] * 0.97, F.base[1] + 0.02, F.base[2] + 0.02], [s * l[0], l[1], l[2] + 0.04], H.wireR, H.wireR, 4, SLOT.wire);
  }
  // the pilot: prone in a pod harness (charcoal nylon, the reserve's container on the chest), a full-face helmet, arms in sleeves to
  // the downtubes at 35 % up from the basetube (palms in), gloved hands; the hang strap from the hang loop to the harness's back
  const pod = [
    { z: -0.50, y: -0.06, a: 0.10, b: 0.10, e: 2.4 }, { z: -0.44, y: -0.08, a: 0.20, b: 0.15, e: 2.6 }, { z: -0.30, y: -0.10, a: 0.23, b: 0.17, e: 2.8 },
    { z: -0.05, y: -0.11, a: 0.22, b: 0.16, e: 2.8 }, { z: 0.25, y: -0.11, a: 0.21, b: 0.15, e: 2.7 }, { z: 0.60, y: -0.10, a: 0.19, b: 0.13, e: 2.6 },
    { z: 0.95, y: -0.08, a: 0.15, b: 0.11, e: 2.4 }, { z: 1.20, y: -0.04, a: 0.10, b: 0.08, e: 2.2 }, { z: 1.32, y: -0.01, a: 0.03, b: 0.03, e: 2 },
  ];
  loft(pod, SLOT.pod, 20, (k, i) => (k >= 1 && k <= 2 && i >= 13 && i <= 17 ? SLOT.chute : SLOT.pod));
  loft([{ z: -0.80, y: 0.00, a: 0.02, b: 0.02 }, { z: -0.77, y: 0.0, a: 0.10, b: 0.11, e: 2.1 }, { z: -0.68, y: 0.01, a: 0.135, b: 0.14, e: 2.1 },
    { z: -0.56, y: 0.01, a: 0.13, b: 0.135, e: 2.1 }, { z: -0.48, y: -0.01, a: 0.09, b: 0.10, e: 2.1 }, { z: -0.45, y: -0.02, a: 0.02, b: 0.02 }], SLOT.helmet, 20,
  (k, i) => (k <= 1 && (i <= 4 || i >= 15) ? SLOT.visor : SLOT.helmet));
  for (const s of [1, -1]) {
    const sh = [s * PILOT.shoulder[0], PILOT.shoulder[1], PILOT.shoulder[2]], hand = [s * GRIP[0], GRIP[1], GRIP[2]], el = [s * 0.36, -0.14, -0.38];
    const inA = (p, d) => [p[0] - s * d, p[1], p[2]];
    tube(sh, el, 0.055, 0.05, 10, SLOT.sleeve); tube(el, inA(hand, 0.04), 0.045, 0.04, 10, SLOT.sleeve);
    tube(inA(hand, 0.055), inA(hand, -0.015), 0.042, 0.036, 10, SLOT.glove, [0, 1, 0]);
  }
  tube([0, H.keelY - 0.08, 0.0], [0, 0.07, 0.02], 0.012, 0.004, 6, SLOT.strap, [1, 0, 0]);
  // the legs inside the pod (charcoal trousers, dark approach shoes): seen when the pod folds up behind for a landing
  const hp = PILOT.hips;
  for (const s of [1, -1]) {
    const hip = [s * 0.09, hp[1], hp[2]], knee = [s * 0.095, hp[1] - 0.01, hp[2] + 0.46], ankle = [s * 0.09, hp[1] - 0.01, hp[2] + 0.86];
    tube(hip, knee, 0.07, 0.065, 10, SLOT.trouser); tube(knee, ankle, 0.055, 0.05, 10, SLOT.trouser);
    tube([ankle[0], ankle[1] - 0.02, ankle[2] - 0.02], [ankle[0], ankle[1] + 0.06, ankle[2] + 0.06], 0.05, 0.045, 8, SLOT.shoe);
  }
  const data = new Float32Array(v);
  const count = data.length / VF;
  const planform = [[0, H.noseZ], [half, leZ(1)], [half, leZ(1) + chordAt(1)], [0, leZ(0) + chordAt(0)], [-half, leZ(1) + chordAt(1)], [-half, leZ(1)]];
  return { data, count, tris: count / 3, planform, hang: [0, H.keelY, 0] };
}
