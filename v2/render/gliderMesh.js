// The hang glider and its pilot's kit: the figures of a topless T2C-class wing (9.9 m span, 13.4 m², nose angle 127–132°, 92 % double
// surface, 60 mm front leading edges; Wills Wing's T2C page and the T2 manual: ATTRIBUTION.md "The hang glider (facts)"), and its mesh
// from the Blender model those figures drive (tools/gliders/build_free.py: v2/assets/gliders/hang.glb). Pure: plain arrays, no GPU
// (render/glider.js uploads them; v2/tests/glider-wing.test.mjs reads them).
// Frame: x starboard, y up, z aft (the nose at −z), metres, the origin at the flight model's centre of gravity: the keel runs 1.3 m
// over it (polars.js wingUpM), the pilot hangs prone under the hang point (x 0, z 0) with the chest just over the basetube.
// Not published, estimated here: the tip chord 0.75 m (so the root chord is 1.96 m from the area), the keel 2.45 m, the camber (7 %
// inboard, 4 % at the tip, at 35 % chord), 11° of washout, 1.5° of anhedral, the control frame (1.70 m downtubes, a 1.40 m
// basetube raked 12° forward), 13 top battens a side. The batten pockets are the model's; the seams and the scrim the shader's.
// A vertex: position (3), normal (3), material slot (1), span u (−1 left tip … 1 right tip; 0 off the sail), chord c (0 the leading
// edge … 1 the trailing edge; the flex reads both: the frame and the pilot have u = 0 and never move), ambient occlusion (1: open
// sky; less where the craft hides it: baked by Blender).
// Three levels in one buffer, picked by the wing's span on the screen (render/glider.js LOD_PX): near (the whole wing), mid (the
// silhouette: a coarse sail, four-sided tubes, the pod, the helmet and the pilot's limbs, under 1,000 triangles) and far (the
// planform, the frame and the pod, under 100). The wires are not triangles: render/glider.js draws them as ribbons facing the eye.
//   buildHangMesh(glb) → { data: Float32Array, count, tris, runs: { near, proxy, mid, far }: { first, count } (vertices; proxy: the
//   pilot's stand-in right after near, drawn only while the figure is not), wires: Float32Array (WIRE floats a wire: its two ends
//   in the wing frame, each with the span u its flex follows), planform: PLANFORM, hang: [0, 1.3, 0] }
import { DYE, throughTint } from './gliderLook.js';
import { readModel, packRuns } from './craftModels.js';
export const HANG = Object.freeze({
  spanM: 9.9, areaM2: 13.4, noseDeg: 130,
  tipChordM: 0.75, keelM: 2.45, keelY: 1.3, noseZ: -1.30,
  camber: Object.freeze({ root: 0.07, tip: 0.04, at: 0.35 }), washoutDeg: 11, anhedralDeg: 1.5,
  lower: Object.freeze({ spanShare: 0.92, closeAt: 0.65, depth: 0.055 }),
  leR: 0.032, battens: 13,
  frame: Object.freeze({ top: Object.freeze([0.05, 1.27, -0.05]), base: Object.freeze([0.70, -0.27, -0.38]), dt: Object.freeze([0.035, 0.013]), bt: Object.freeze([0.030, 0.012]) }),
  wireR: 0.0015,
});
export const SLOT = Object.freeze({ film: 0, dacronLE: 1, dacronTE: 2, under: 3, tube: 4, carbon: 5, fitting: 6, pod: 7, chute: 8, helmet: 9, sleeve: 10, glove: 11, strap: 12, trouser: 13, shoe: 14,
  visor: 15, carabiner: 16, cell: 17, cellUnder: 18, riser: 19,   // 17 to 19: the paraglider's (render/paraMesh.js)
  sailWing: 20, sailBody: 21, sailTail: 22, glass: 23, cockpit: 24, panel: 25, tyre: 26, frame: 27, hood: 28, wool: 29, knob: 30, compass: 31, seat: 32,
  face: 33, capCloth: 34, shades: 35 });   // 20 on: the sailplane's (render/sailplaneMesh.js); 33 to 35 its pilot's head (render/pilotHead.js)
export const WIRE = 8;   // floats a wire: (x, y, z, u) at each end
// the top surface's panels by chord c: the leading-edge Dacron to le0 at the root and le0 − leTip at the tip, the trailing-edge Dacron
// from te; the cloth's sag between the battens (m); the share of the sun through each cloth (under: the lower surface's Dacron), and
// the share the double surface (ahead of lower.closeAt) lets through of what the top did. The sail's colours (dye, gliderLook.js DYE):
// the top's leading-edge Dacron navy, the film laminate and the trailing-edge Dacron cream, a navy tip panel outboard of tipS of the
// half span over all three; under, cream with navy outer panels and a navy band behind the leading edge, the keel's pocket and the
// seams' piping navy; tint: each top panel's colour on the light through it
const HANG_DYE = Object.freeze({ le: DYE.navy, film: DYE.cream, te: DYE.cream, tip: DYE.navy, under: DYE.cream, outer: DYE.navy, band: DYE.navy, keel: DYE.navy, pipe: DYE.navy });
export const PANELS = Object.freeze({ le0: 0.45, leTip: 0.18, te: 0.74, tipS: 0.86, sagM: 0.06,
  transmit: Object.freeze({ film: 0.38, le: 0.20, te: 0.28, under: 0.30 }), ds: 0.30, dye: HANG_DYE,
  tint: Object.freeze({ le: throughTint(HANG_DYE.le), film: throughTint(HANG_DYE.film), te: throughTint(HANG_DYE.te), tip: throughTint(HANG_DYE.tip) }) });
// the pilot's hips (the pivot the body swings upright about for a landing) and the hands' and shoulders' places (the arms bend between)
// and the helmet, a full-face hang-gliding helmet's (the Charly Insider's and the Icaro Divo's published shapes: a close-fitting shell
// with no tail, its sides pulled down and in, a long chin guard tapering forward, a wide visor over the face opening), in the head's
// frame (m): the shell's centre and half sizes, the power that squares it off (under 1: a rounded box); the chin bar (fwd: its reach
// forward, drop: down, pinch: its taper across, each at its fullest, below and ahead of the visor; gap: how far under the visor's foot
// it starts, in the direction's height); the neck opening's polar angle (rad); the visor's port (its half sizes in the direction from
// the centre, across and up, its centre's height and the superellipse's exponent: a rounded rectangle) and the shell's taper toward the nape
export const PILOT = Object.freeze({ hips: Object.freeze([0, -0.12, 0.15]), shoulder: Object.freeze([0.21, 0.0, -0.33]), uprightDeg: 80, podFold: 0.72,
  helmet: Object.freeze({ c: Object.freeze([0, 0.09, 0.022]), r: Object.freeze([0.104, 0.128, 0.136]), box: 0.9,
    chin: Object.freeze({ fwd: 0.085, drop: 0.022, pinch: 0.34, gap: 0.06 }), openRad: 2.62,
    port: Object.freeze({ x: 0.78, y: 0.36, at: 0.11, e: 4 }), taper: 0.16 }) });
// the harness's pod: rings along z (centre y, half width a, half height b, superellipse e) in the wing frame: one full bag of cloth
// over the prone figure from the chest to past the feet (about 4 cm clear of the torso and the legs, never stepping in at the waist
// or the knees), a modern pod's short leg bag closed in a blunt rounded end a hand's width past the toes, a cleft (g) under it between
// the legs (measured from the posed figure, render/gliderPilot.js; v2/tests/glider-pilot.test.mjs)
export const POD = Object.freeze([
  { z: -0.53, y: -0.03, a: 0.11, b: 0.075, e: 2.2 }, { z: -0.47, y: -0.04, a: 0.235, b: 0.165, e: 2.6 }, { z: -0.37, y: -0.05, a: 0.268, b: 0.205, e: 2.8 },
  { z: -0.23, y: -0.065, a: 0.262, b: 0.208, e: 2.8 }, { z: -0.09, y: -0.09, a: 0.248, b: 0.198, e: 2.7 }, { z: 0.08, y: -0.115, a: 0.238, b: 0.188, e: 2.7 },
  { z: 0.27, y: -0.135, a: 0.232, b: 0.172, e: 2.8 }, { z: 0.47, y: -0.145, a: 0.222, b: 0.158, e: 2.8, g: 0.012 }, { z: 0.67, y: -0.142, a: 0.212, b: 0.148, e: 2.8, g: 0.016 },
  { z: 0.87, y: -0.14, a: 0.198, b: 0.142, e: 2.7, g: 0.016 }, { z: 1.05, y: -0.14, a: 0.184, b: 0.134, e: 2.6, g: 0.012 }, { z: 1.2, y: -0.14, a: 0.166, b: 0.124, e: 2.5 },
  { z: 1.31, y: -0.136, a: 0.135, b: 0.104, e: 2.4 }, { z: 1.385, y: -0.132, a: 0.085, b: 0.068, e: 2.2 }, { z: 1.415, y: -0.13, a: 0.03, b: 0.025, e: 2 },
].map(Object.freeze));
// the pod's rows drawn per station gap at the near level (the folds its vertex shader puts in the cloth need rows a few cm apart; the
// model blends the stations along a smooth spline), and its faces round the body there (POD_ROUND: under it a close camera saw the
// flank's outline as a polygon)
export const POD_SUB = 3;
export const POD_ROUND = 36;
export const VF = 10;
// the nose cone: rings (z from the nose, y from the keel's line, half width, half height; m) from its rounded tip over the nose plate
// to where it meets the sail's leading edges; the keel pocket: rings (z, y from the keel's line, half width, half height) from the
// root's trailing edge to the keel's end, closed round the tube
export const NOSE = Object.freeze([[-0.07, 0.0, 0.022, 0.02], [-0.035, 0.002, 0.056, 0.045], [0.04, 0.004, 0.066, 0.05], [0.13, 0.006, 0.05, 0.04]].map(Object.freeze));
export const KEEL_POCKET = Object.freeze([[0.62, 0.004, 0.022, 0.045], [0.68, -0.006, 0.042, 0.05], [1.10, -0.016, 0.032, 0.038], [1.16, -0.02, 0.012, 0.016]].map(Object.freeze));
// the hang (wing frame, m): the carabiner over the pilot's back, and where the harness's suspension straps meet the pod (the shoulders
// and the hips, the right side's; the left mirrors them)
export const HANG_PT = Object.freeze({ carabiner: Object.freeze([0, 0.40, 0.03]), suspension: Object.freeze([Object.freeze([0.12, 0.14, -0.27]), Object.freeze([0.15, 0.03, 0.22])]) });
// the right wrist over the basetube, the hand closed over the bar a shoulder's width out (the left mirrors it): the prone pilot's hold
export const GRIP = Object.freeze([0.34, HANG.frame.base[1] + 0.05, HANG.frame.base[2] + 0.04]);
const DEG = Math.PI / 180;

export const chordAt = (u) => HANG.tipChordM * u + (2 * HANG.areaM2 / HANG.spanM - HANG.tipChordM) * (1 - u);   // u: 0 the root … 1 the tip
export const leZ = (u) => HANG.noseZ + u * (HANG.spanM / 2) * Math.tan((90 - HANG.noseDeg / 2) * DEG);
// the planform's outline (x, z): the nose, the right tip's leading and trailing edges, the root's trailing edge, the left tip's
export const PLANFORM = Object.freeze([[0, HANG.noseZ], [HANG.spanM / 2, leZ(1)], [HANG.spanM / 2, leZ(1) + chordAt(1)], [0, leZ(0) + chordAt(0)], [-HANG.spanM / 2, leZ(1) + chordAt(1)], [-HANG.spanM / 2, leZ(1)]].map(Object.freeze));
// the trailing edge's scallop between the batten tips (m of chord taken back): a shallow arc in each bay, the cloth pulled to a soft
// point at each batten's tip (the model's top surface draws the arc in nine straight pieces a bay, a few degrees' turn at each), the
// arc easing out over the last bay into the tip's own straight edge
const SCALLOP_M = 0.03;
const scallop = (u) => { const f = (u * HANG.battens) % 1, t = Math.min(1, Math.max(0, (u - 0.86) / 0.13)); return SCALLOP_M * Math.sin(Math.PI * f) * (1 - t * t * (3 - 2 * t)); };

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

// the full-face helmet in the head's own frame (x the head's left, y up, z the face; the origin the head joint); the paraglider's pilot
// wears the same (render/paraMesh.js). The shell along the unit direction d from its centre: a rounded box drawn in toward the nape,
// no tail; the chin bar (chinShare: 0 above the visor's foot and behind the cheeks, 1 at its prow) reaches forward and down and tapers
// across to a narrow prow; helmetAt on a grid (i around, j from the crown to the neck opening); visorAt the port's patch of the shell,
// 5 mm proud of it (render/glider.js draws the port's rubber seal on the shell and paints the chin bar: helmetPort and chinK, the same rules)
const chinShare = (d) => {
  const P = PILOT.helmet.port, below = Math.max(0, (P.at - P.y - PILOT.helmet.chin.gap) - d[1]) / 0.6;
  return Math.min(1, Math.max(0, d[2]) ** 1.5 * Math.min(1, below * 2.2));
};
function shellAt(d) {
  const HC = PILOT.helmet, C = HC.chin;
  const e = (t) => Math.sign(t) * Math.abs(t) ** HC.box, back = Math.max(0, -d[2]), k = chinShare(d);
  return [HC.c[0] + HC.r[0] * e(d[0]) * (1 - HC.taper * back * back) * (1 - C.pinch * k), HC.c[1] + HC.r[1] * e(d[1]) - C.drop * k, HC.c[2] + HC.r[2] * e(d[2]) + C.fwd * k];
}
export function helmetAt(i, j) { const az = i * 2 * Math.PI, pol = j * PILOT.helmet.openRad; return shellAt([Math.sin(pol) * Math.cos(az), Math.cos(pol), Math.sin(pol) * Math.sin(az)]); }
// the chin curtain: padded fabric closing the shell's neck opening from its rim (helmetAt's last row) in to a ring round the neck,
// sagging a few mm, so the opening seen from below is cloth round the neck and not a void (the figure's neck and jaw stand inside
// CURTAIN.neck: v2/tests/glider-pilot.test.mjs)
export const CURTAIN = Object.freeze({ neck: Object.freeze({ z: 0.0, y: -0.058, rx: 0.058, rz: 0.07 }), sag: 0.004 });
export function curtainAt(i, j) {
  const rim = helmetAt(i, 1), N = CURTAIN.neck, az = i * 2 * Math.PI, w = Math.sin(Math.PI * j) * CURTAIN.sag;
  const inner = [N.rx * Math.cos(az), N.y, N.z + N.rz * Math.sin(az)];
  return [rim[0] + (inner[0] - rim[0]) * j, rim[1] + (inner[1] - rim[1]) * j - w, rim[2] + (inner[2] - rim[2]) * j];
}
export function visorAt(i, j) {
  const P = PILOT.helmet.port, HC = PILOT.helmet, t = i * 2 * Math.PI, r = 0.05 + j, c = Math.cos(t), sn = Math.sin(t);
  const d = [P.x * r * Math.sign(c) * Math.abs(c) ** (2 / P.e), P.at + P.y * r * Math.sign(sn) * Math.abs(sn) ** (2 / P.e), 0];
  d[2] = Math.sqrt(Math.max(0, 1 - d[0] * d[0] - d[1] * d[1]));
  const q = shellAt(d), o = [q[0] - HC.c[0], q[1] - HC.c[1], q[2] - HC.c[2]], l = Math.hypot(o[0], o[1], o[2]);
  return [q[0] + o[0] / l * 0.005, q[1] + o[1] / l * 0.005, q[2] + o[2] / l * 0.005];
}

// a mesh builder for the shapes still built by code (render/paraMesh.js: the paraglider; render/sailplaneMesh.js: the sailplane pilot's
// stand-in; render/pilotHead.js: the sculpted head): plain vertex records of VF floats, each three pushes a triangle
//   const M = meshBuilder();   M.push(p, n, slot, u, c), M.grid(f, nu, nv, slotOf, { flip, both, uv }), M.tube(a, b, ra, rb, seg, slot, long, uc),
//   M.loft(stations, slot, n), M.run(from) → { first, count }, M.norm(v), M.v (the floats)
export function meshBuilder() {
  const v = [], tri = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // every three pushes are a triangle, wound counter-clockwise about its vertices' normals (the shader's front face is the normal's
  // side: render/glider.js flips the normal on a back face)
  const push = (p, n, s, u = 0, c = 0) => {
    tri.push([p, n, s, u, c]);
    if (tri.length < 3) return;
    const [A, B, C] = tri, g = cross(sub(B[0], A[0]), sub(C[0], A[0])), m = [A[1][0] + B[1][0] + C[1][0], A[1][1] + B[1][1] + C[1][1], A[1][2] + B[1][2] + C[1][2]];
    for (const [q, nq, sq, uq, cq] of g[0] * m[0] + g[1] * m[1] + g[2] * m[2] < 0 ? [A, C, B] : [A, B, C]) v.push(q[0], q[1], q[2], nq[0], nq[1], nq[2], sq, uq, cq, 1);
    tri.length = 0;
  };
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mir = (p) => [-p[0], p[1], p[2]];
  // a smooth surface patch f(i/nu, j/nv) on a grid, its normal from the grid (flip: the other side's); mirrored for both wings
  function grid(f, nu, nv, slotOf, { flip = false, both = true, uv = null } = {}) {
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
    const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    const nrm = (i, j) => { const du = sub(at(i + 1, j), at(i - 1, j)), dv = sub(at(i, j + 1), at(i, j - 1)); const n = norm(cross(dv, du)); return flip ? [-n[0], -n[1], -n[2]] : n; };
    for (const side of both ? [1, -1] : [1]) {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const [a, b] = q[k], p = at(a, b), n = nrm(a, b), s = slotOf(a / nu, b / nv), w = uv ? uv(a / nu, b / nv) : [0, 0];
          push(side > 0 ? p : mir(p), side > 0 ? n : [-n[0], n[1], n[2]], s, w[0] * side, w[1]);
        }
      }
    }
  }
  // a tube from a to b, radius r (an ellipse ra × rb, the long axis along `long` when given), seg sides; uc its vertices' u
  function tube(a, b, ra, rb, seg, s, long = null, uc = 0) {
    const ax = norm(sub(b, a));
    let u = long ? norm(sub(long, ax.map((x) => x * (long[0] * ax[0] + long[1] * ax[1] + long[2] * ax[2])))) : norm(cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const w = cross(ax, u);
    const ring = (o, t) => { const c = Math.cos(t), sn = Math.sin(t); return [o[0] + (u[0] * c * ra + w[0] * sn * rb), o[1] + (u[1] * c * ra + w[1] * sn * rb), o[2] + (u[2] * c * ra + w[2] * sn * rb)]; };
    const nAt = (t) => norm([u[0] * Math.cos(t) * rb + w[0] * Math.sin(t) * ra, u[1] * Math.cos(t) * rb + w[1] * Math.sin(t) * ra, u[2] * Math.cos(t) * rb + w[2] * Math.sin(t) * ra]);
    for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * 2 * Math.PI, t1 = ((i + 1) / seg) * 2 * Math.PI;
      const p00 = ring(a, t0), p01 = ring(a, t1), p10 = ring(b, t0), p11 = ring(b, t1), n0 = nAt(t0), n1 = nAt(t1);
      push(p00, n0, s, uc); push(p10, n0, s, uc); push(p11, n1, s, uc); push(p00, n0, s, uc); push(p11, n1, s, uc); push(p01, n1, s, uc);
    }
  }
  // a lofted body along z: rings of (centre y, half width, half height, superellipse e) at stations; closed at both ends
  function loft(stations, s, n = 18) {
    const ring = (st) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI, c = Math.cos(t), sn = Math.sin(t), e = st.e ?? 2.5;
      return [st.a * Math.sign(c) * Math.abs(c) ** (2 / e), st.y + st.b * Math.sign(sn) * Math.abs(sn) ** (2 / e), st.z]; });
    const R = stations.map((st) => ring(st));
    const nAt = (k, i) => { const a = R[k][(i + 1) % n], b = R[k][(i + n - 1) % n], f = R[Math.min(R.length - 1, k + 1)][i], g = R[Math.max(0, k - 1)][i]; return norm(cross(sub(a, b), sub(f, g))); };
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      push(R[k][i], nAt(k, i), s); push(R[k + 1][i], nAt(k + 1, i), s); push(R[k + 1][j], nAt(k + 1, j), s);
      push(R[k][i], nAt(k, i), s); push(R[k + 1][j], nAt(k + 1, j), s); push(R[k][j], nAt(k, j), s);
    }
    for (const [k, dir] of [[0, -1], [R.length - 1, 1]]) {
      const c = R[k].reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n, m[2] + p[2] / n], [0, 0, 0]), nn = [0, 0, dir];
      for (let i = 0; i < n; i++) { push(c, nn, s); push(R[k][i], nn, s); push(R[k][(i + 1) % n], nn, s); }
    }
  }
  const run = (from) => ({ first: from, count: v.length / VF - from });
  return { v, push, grid, tube, loft, run, norm };
}

// the hang glider from its Blender model (glb: v2/assets/gliders/hang.glb's bytes), and its wires
export function buildHangMesh(glb) {
  const H = HANG, F = H.frame;
  const { groups } = readModel(glb, 'hang', SLOT), { data, runs } = packRuns(groups, ['near', 'proxy', 'mid', 'far'], 'hang', VF);
  const base = (s) => [s * F.base[0], F.base[1], F.base[2]];
  // the wires (3 mm, black coated): from each basetube corner a nose wire, a rear wire to the keel's end and two side wires up to the
  // leading edge at the crossbar's junction; the leading-edge ends follow the wing's flex at their span
  const le = (u) => { const p = sailTop(u, 0); return [p[0], p[1] - H.leR, p[2] + H.leR]; };
  const nose = [0, H.keelY - 0.03, H.noseZ + 0.03], tail = [0, H.keelY - 0.03, H.noseZ + H.keelM - 0.02], uLE = 0.56;
  const W = [];
  for (const s of [1, -1]) {
    const b = base(s), l = le(uLE), side = [s * l[0], l[1], l[2]];
    W.push([b, 0, nose, 0], [b, 0, tail, 0], [b, 0, side, s * uLE], [[s * F.base[0] * 0.97, F.base[1] + 0.02, F.base[2] + 0.02], 0, [side[0], side[1], side[2] + 0.04], s * uLE]);
  }
  const wires = new Float32Array(W.flatMap(([a, ua, b, ub]) => [...a, ua, ...b, ub]));
  return { data, count: data.length / VF, tris: (runs.near.count + runs.proxy.count) / 3, runs, wires, planform: PLANFORM, hang: [0, H.keelY, 0] };
}
