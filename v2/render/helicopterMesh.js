// The sightseeing helicopter's meshes (v2/sim/helicopter.js), all by code: a generic Robinson R44 Raven II from its public figures
// (11.66 m long with the rotors, 10.06 m main rotor, 1.47 m tail rotor, 3.28 m tall, a 1.28 m cabin, 2.18 m over the skids). Pure:
// plain arrays, no GPU (the tests and render/helicopter.js build them once). Three LODs of the body in one vertex set, each one draw:
//   near  the cabin lofted through 15 stations (28 round), the bubble's glass and the doors cut by the shader, the mast fairing, the
//         engine bay and its cowl, the tail boom, the upper and lower fins, the stabiliser, the tail rotor's gearbox, the skids, their
//         arched cross tubes, the mast and the hub with the blades' roots
//   mid   the same massing coarser (12 round), the skids and the cross tubes as thin boxes
//   far   a few dozen triangles: the cabin, the boom, the fins
// and the rotors' discs (the main and the tail rotor, drawn blended: the blades are the shader's, turning by the sim's angle).
// No operator, no registration, no marks: white with a deep-red belly and cheat line (the shader's), dark glass.
// Frame: x starboard, y up from the skids' bottom, z aft (the nose at −z), the mast's axis at x = z = 0; metres.
// A vertex: position (3), normal (3), the material slot (1) (the glass boat's layout: render/tourBoatMesh.js VF).
import { builder, VF } from './tourBoatMesh.js';
import { R44 } from '../sim/helicopter.js';

export { VF };
export const SLOT = Object.freeze({ body: 0, dark: 1, metal: 2, red: 3, rotor: 10, tail: 11 });
export const LOD_M = Object.freeze({ near: 450, mid: 1600, hyst: 0.08 });   // m: the near LOD within near, mid within mid, far beyond
export const DRAW_M = Object.freeze({ full: 6000, lite: 4000 });           // m: drawn this far
export const HUB = Object.freeze({ y: 3.05, cone: 0.012 });                 // the main rotor's plane (m up) and its coning (m up per m out)
export const TAIL_HUB = Object.freeze([-0.2, 1.98, 5.895]);                  // the tail rotor's hub (left side of the fin)

// the cabin's stations: [z, half-width, bottom, top] (m; the bubble rounded at the nose, the roof highest over the seats)
export const STATIONS = Object.freeze([
  [-2.40, 0.06, 1.18, 1.26], [-2.32, 0.30, 0.95, 1.56], [-2.14, 0.45, 0.78, 1.86], [-1.84, 0.56, 0.66, 2.06], [-1.44, 0.62, 0.58, 2.20],
  [-0.94, 0.64, 0.55, 2.28], [-0.30, 0.64, 0.55, 2.31], [0.40, 0.63, 0.56, 2.29], [1.00, 0.60, 0.62, 2.21], [1.50, 0.52, 0.80, 2.12],
  [2.10, 0.44, 1.06, 2.02], [2.70, 0.31, 1.38, 1.96], [3.10, 0.20, 1.63, 1.93],
]);
const BOOM = Object.freeze({ z0: 3.0, z1: 6.08, y0: 1.8, y1: 1.97, r0: 0.13, r1: 0.065 });

// a superellipse ring across the body at station z (n points, exponent e: rounded-square)
const ring = (z, a, yb, yt, n, e = 2.5) => { const yc = (yb + yt) / 2, b = (yt - yb) / 2; return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** (2 / e), yc + b * Math.sign(s) * Math.abs(s) ** (2 / e), z]; }); };
// a flat fin (two faces, a thin edge): the outline [z, y] points in the x = x0 plane, half-thickness t
function fin(B, pts, x0, t, s) {
  const n = pts.length, L = pts.map(([z, y]) => [x0 - t, y, z]), R = pts.map(([z, y]) => [x0 + t, y, z]);
  for (let i = 1; i < n - 1; i++) { B.tri(L[0], L[i + 1], L[i], s); B.tri(R[0], R[i], R[i + 1], s); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(L[i], L[j], R[j], R[i], s); }
}

function body(lod) {
  const B = builder(), S = SLOT, near = lod === 'near', far = lod === 'far';
  const N = near ? 28 : far ? 6 : 12;
  const st = far ? STATIONS.filter((_, i) => i % 3 === 0 || i === STATIONS.length - 1) : STATIONS;
  // the cabin and the engine bay in one loft, the nose capped
  const rings = st.map(([z, a, yb, yt]) => ring(z, a, yb, yt, N));
  B.loft(rings, S.body);
  const nose = rings[0], c0 = nose.reduce((m, p) => [m[0] + p[0] / N, m[1] + p[1] / N, m[2] + p[2] / N], [0, 0, 0]);
  for (let j = 0; j < N; j++) B.tri([c0[0], c0[1], c0[2] - 0.02], nose[(j + 1) % N], nose[j], S.body);
  // the tail boom: a tapered tube, a little up toward the tail
  const bs = far ? 4 : near ? 12 : 8;
  B.cyl([0, BOOM.y0, BOOM.z0], [0, BOOM.y1, BOOM.z1], BOOM.r0, bs, S.body, { r1: BOOM.r1, cap: true });
  // the fins: the upper (swept), the lower with its skid, the stabiliser
  fin(B, [[5.55, 1.95], [6.2, 2.78], [6.5, 2.78], [6.16, 1.95]], 0, 0.035, S.red);
  fin(B, [[5.62, 1.95], [5.98, 1.36], [6.2, 1.36], [6.1, 1.95]], 0, 0.03, S.red);
  if (!far) {
    // the horizontal stabiliser (a slab across the boom)
    B.box(-0.55, 1.93, 5.5, 0.55, 1.97, 5.82, S.body);
    // the tail rotor's gearbox and its shaft stub
    B.cyl([0, 1.98, TAIL_HUB[2]], [-0.16, 1.98, TAIL_HUB[2]], 0.07, 8, S.dark, { cap: true });
    // the mast fairing over the roof, the mast, the hub and the blades' roots (static: the blur is the disc's)
    B.loft([ring(-0.55, 0.30, 2.18, 2.34, N), ring(-0.2, 0.33, 2.18, 2.62, N), ring(0.35, 0.32, 2.18, 2.66, N), ring(0.9, 0.26, 2.1, 2.5, N), ring(1.35, 0.14, 2.0, 2.3, N)], S.body, { capEnd: true });
    B.cyl([0, 2.6, 0], [0, HUB.y + 0.02, 0], 0.065, near ? 10 : 6, S.dark);
    B.box(-0.16, HUB.y - 0.05, -0.16, 0.16, HUB.y + 0.12, 0.16, S.dark);
    B.cyl([0, HUB.y + 0.12, 0], [0, R44.height, 0], 0.05, 6, S.dark, { cap: true });
    if (near) for (const sg of [-1, 1]) B.box(-0.09, HUB.y - 0.02, sg > 0 ? 0.14 : -0.62, 0.09, HUB.y + 0.04, sg > 0 ? 0.62 : -0.14, S.dark);
    // the engine bay's dark louvres (behind the cabin, both sides) and the exhaust
    for (const sx of [-1, 1]) B.quad([sx * 0.50, 1.22, 2.05], [sx * 0.56, 1.10, 1.55], [sx * 0.585, 1.55, 1.55], [sx * 0.505, 1.6, 2.05], S.dark);
    if (near) B.cyl([0.18, 1.2, 2.5], [0.2, 1.1, 2.95], 0.05, 8, S.metal);
  }
  // the skids: two tubes with turned-up toes, two arched cross tubes up into the belly
  const sk = R44.skidW / 2;
  for (const sx of [-1, 1]) {
    const x = sx * sk;
    if (far) continue;
    if (near) {
      const toe = [[x, 0.32, -2.05], [x, 0.17, -1.9], [x, 0.07, -1.68], [x, 0.04, -1.4], [x, 0.04, 1.55], [x, 0.07, 1.7]];
      B.tube(toe, 0.042, 8, S.metal);
      B.box(x - 0.05, 0.0, 1.2, x + 0.05, 0.035, 1.55, S.dark);   // the skid's wear shoe aft
      B.box(x * 0.92 - 0.12, 0.3, -0.35, x * 0.92 + 0.12, 0.33, 0.05, S.metal);   // the boarding step on the front cross tube's side
      for (const z of [-0.85, 1.05]) B.tube([[x, 0.04, z], [x * 0.93, 0.36, z], [x * 0.72, 0.6, z], [x * 0.42, z > 0 ? 0.72 : 0.62, z]], 0.045, 8, S.metal);
    } else {
      B.box(x - 0.04, 0.0, -1.85, x + 0.04, 0.08, 1.6, S.metal);
      for (const z of [-0.85, 1.05]) B.quad([x, 0.04, z], [x, 0.04, z + 0.08], [x * 0.42, 0.66, z + 0.08], [x * 0.42, 0.66, z], S.metal);
    }
  }
  return B.v;
}

// the rotors' discs: the main rotor a shallow cone (its blades cone up ≈ 0.7°) from the hub to the tips, the tail rotor a flat
// disc in the x plane at its hub; the shader cuts them into blades and their blur
function discs(lod) {
  const B = builder(), n = lod === 'near' ? 64 : lod === 'mid' ? 32 : 16, R = R44.rotorD / 2, r0 = 0.2, rings = lod === 'far' ? [r0, R] : [r0, R * 0.45, R];
  const at = (r, a) => [r * Math.sin(a), HUB.y + HUB.cone * r, -r * Math.cos(a)];
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a0 = (j / n) * 2 * Math.PI, a1 = ((j + 1) / n) * 2 * Math.PI;
    B.squad(at(rings[i], a0), at(rings[i], a1), at(rings[i + 1], a1), at(rings[i + 1], a0), [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], SLOT.rotor);
  }
  if (lod !== 'far') {
    const tr = R44.tailRotorD / 2, m = lod === 'near' ? 24 : 12, [hx, hy, hz] = TAIL_HUB;
    for (let j = 0; j < m; j++) {
      const a0 = (j / m) * 2 * Math.PI, a1 = ((j + 1) / m) * 2 * Math.PI;
      B.tri([hx, hy, hz], [hx, hy + tr * Math.cos(a0), hz + tr * Math.sin(a0)], [hx, hy + tr * Math.cos(a1), hz + tr * Math.sin(a1)], SLOT.tail);
    }
  }
  return B.v;
}

// every LOD's body and discs in one vertex set: runs[lod] = { first, count } and discRuns[lod]
export function buildHeliMeshes() {
  const parts = [], runs = {}, discRuns = {};
  let at = 0;
  for (const lod of ['near', 'mid', 'far']) { const v = body(lod); parts.push(v); runs[lod] = { first: at, count: v.length / VF }; at += v.length / VF; }
  for (const lod of ['near', 'mid', 'far']) { const v = discs(lod); parts.push(v); discRuns[lod] = { first: at, count: v.length / VF }; at += v.length / VF; }
  const data = new Float32Array(at * VF);
  let o = 0; for (const v of parts) { data.set(v, o); o += v.length; }
  return { data, runs, discRuns, vertices: at, triangles: Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, r.count / 3])) };
}

// the LOD for a distance (m) with a little hysteresis on the way back (prev: the last LOD); lite never takes near
export function lodFor(d, prev = null, { lite = false } = {}) {
  const h = LOD_M.hyst, nearM = prev === 'near' ? LOD_M.near * (1 + h) : LOD_M.near * (1 - h), midM = prev === 'far' ? LOD_M.mid * (1 - h) : LOD_M.mid * (1 + h);
  if (!lite && d < nearM) return 'near';
  return d < midM ? 'mid' : 'far';
}
