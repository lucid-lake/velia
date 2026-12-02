// The sightseeing helicopter's meshes (v2/sim/helicopter.js), all by code: a Robinson R44 Raven II from its published figures (type
// certificate data: 11.66 m long with the rotors, 1.28 m hull width, 3.28 m tall, a 10.06 m main and a 1.47 m tail rotor; the
// flight manual's 10 in blade chord), its side and plan profiles traced from the three-view. Pure: plain arrays, no GPU (the tests and
// render/helicopter.js build them once). Three LODs of the body in one vertex set, each one draw:
//   near  (within LOD_M.near) the teardrop cabin lofted through 31 stations, 36 round (the pointed, drooping nose, the bubble, the
//         flatter belly), the round tapering tail cone, the mast fairing, aerofoil fins and stabiliser, the tail rotor guard, the
//         rotor head (hub, blade grips, swashplate, pitch links: turned with the blades in the vertex shader), the tail rotor's hub,
//         the skids on arched cross tubes with toes, the step and the wear shoes, the tailpipe, the lamps
//   mid   the same massing coarser (the silhouette and the glass read at 150-1,600 m)
//   far   a few dozen triangles: the cabin, the boom, the fins
// and the rotors' discs (drawn blended: the blades are the shader's, turning by the sim's angle). The glass, the doors, the seams,
// the livery and the cabin behind the glass are the shader's (render/helicopter.js), from these local coordinates.
// No operator, no registration, no marks.
// Frame: x starboard, y up from the skids' bottom, z aft (the nose at −z), the mast's axis at x = z = 0; metres.
// A vertex: position (3), normal (3), the material slot (1) (the glass boat's layout: render/tourBoatMesh.js VF).
import { builder, VF } from './tourBoatMesh.js';
import { R44 } from '../sim/helicopter.js';

export { VF };
// body: the paint (and the glass, cut by the shader); dark: louvres, gearbox, tail rotor hub; metal: skids, tubes, tailpipe;
// red: the fins (the livery's colour); head: the rotor head (turns with the blades); lamp: the lenses; shoe: the skids' wear shoes
export const SLOT = Object.freeze({ body: 0, dark: 1, metal: 2, red: 3, head: 4, lamp: 5, shoe: 6, rotor: 10, tail: 11 });
export const LOD_M = Object.freeze({ near: 250, mid: 1600, hyst: 0.08 });   // m: the near LOD within near, mid within mid, far beyond
export const DRAW_M = Object.freeze({ full: 6000, lite: 4000 });           // m: drawn this far
export const HUB = Object.freeze({ y: 3.05, cone: 0.012 });                 // the main rotor's plane (m up) and its coning (m up per m out)
export const TAIL_HUB = Object.freeze([-0.2, 1.98, 5.895]);                  // the tail rotor's hub (left side of the tail)

// a monotone cubic through (xs, ys) (Fritsch-Carlson): smooth profiles with no overshoot
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

// the cabin and engine bay's profile, from the three-view: z, the top, the bottom, the half-width, the height of the widest line
// (the pointed nose low at 1.06 m, the windscreen's long arc up to the roof, the flat belly, the aft body narrowing up into the cone)
export const PROFILE = Object.freeze([
  [-2.43, 1.08, 1.04, 0.02, 1.06], [-2.38, 1.22, 0.95, 0.14, 1.06], [-2.28, 1.38, 0.86, 0.25, 1.07], [-2.10, 1.58, 0.76, 0.37, 1.09],
  [-1.85, 1.80, 0.66, 0.48, 1.12], [-1.55, 1.99, 0.59, 0.56, 1.16], [-1.20, 2.13, 0.54, 0.61, 1.20], [-0.80, 2.23, 0.52, 0.635, 1.23],
  [-0.30, 2.28, 0.52, 0.64, 1.25], [0.30, 2.285, 0.52, 0.64, 1.26], [0.70, 2.27, 0.53, 0.635, 1.27], [0.95, 2.25, 0.56, 0.62, 1.28],
  [1.25, 2.22, 0.66, 0.58, 1.34], [1.65, 2.17, 0.86, 0.50, 1.45], [2.10, 2.11, 1.12, 0.40, 1.58], [2.55, 2.06, 1.38, 0.30, 1.70],
  [2.95, 2.02, 1.60, 0.215, 1.80], [3.10, 2.01, 1.65, 0.19, 1.82],
]);
const col = (k) => pchip(PROFILE.map((r) => r[0]), PROFILE.map((r) => r[k]));
export const prof = Object.freeze({ top: col(1), bot: col(2), hw: col(3), sh: col(4) });
const BOOM = Object.freeze({ z0: 2.95, z1: 6.12, y0: 1.83, y1: 1.985, r0: 0.195, r1: 0.072 });

// the cabin's section at z: n points round (from starboard, up over the roof), a rounder bubble above the widest line, a flatter
// belly below it; the nose rounder still
function section(z, n) {
  const top = prof.top(z), bot = prof.bot(z), hw = prof.hw(z), sh = prof.sh(z);
  const nk = Math.min(1, Math.max(0, (z + 2.43) / 0.9));   // 0 at the tip, 1 by the windscreen's foot
  const eT = 2.0 + 0.35 * nk, eB = 2.0 + 0.9 * nk;
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = s >= 0 ? eT : eB;
    const x = hw * Math.sign(c) * Math.abs(c) ** (2 / e);
    const y = s >= 0 ? sh + (top - sh) * Math.abs(s) ** (2 / e) : sh - (sh - bot) * Math.abs(s) ** (2 / e);
    return [x, y, z];
  });
}
// the cabin's skin x at (y, z) on the starboard side (the lamps and the step sit on it)
export function skinX(y, z) {
  const ring = section(z, 144); let best = 0, bd = Infinity;
  for (const p of ring) if (p[0] > 0 && Math.abs(p[1] - y) < bd) { bd = Math.abs(p[1] - y); best = p[0]; }
  return best;
}
// a round ring across an axis (along z), radius r at (cx, cy, z)
const roundRing = (cx, cy, z, r, n) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [cx + r * Math.cos(t), cy + r * Math.sin(t), z]; });
// an aerofoil surface between a leading edge and a trailing edge per span station (le, te: [x, y, z]), thick along axis k
// (0 x for the fins, 1 y for the stabiliser): a symmetric section (round nose, thin trailing edge), the tip capped
const AF = [[1, 0.01], [0.6, 0.35], [0.3, 0.5], [0.12, 0.44], [0.03, 0.26], [0, 0]];
function aerofoil(B, sta, k, s, rough = false) {
  const sec = rough ? [[1, 0.01], [0.3, 0.5], [0, 0]] : AF;
  const rings = sta.map(({ le, te, t }) => {
    const up = sec.map(([u, h]) => { const p = [le[0] + (te[0] - le[0]) * u, le[1] + (te[1] - le[1]) * u, le[2] + (te[2] - le[2]) * u]; p[k] += h * t; return p; });
    const dn = sec.slice(1, -1).reverse().map(([u, h]) => { const p = [le[0] + (te[0] - le[0]) * u, le[1] + (te[1] - le[1]) * u, le[2] + (te[2] - le[2]) * u]; p[k] -= h * t; return p; });
    return [...up, ...dn];
  });
  B.loft(rings, s);
  for (const L of [rings[0], rings[rings.length - 1]]) { const c = L.reduce((m, p) => [m[0] + p[0] / L.length, m[1] + p[1] / L.length, m[2] + p[2] / L.length], [0, 0, 0]); for (let j = 0; j < L.length; j++) B.tri(c, L[j], L[(j + 1) % L.length], s); }
}

// the cabin's stations (denser where the nose turns)
const Z_NEAR = [-2.43, -2.42, -2.40, -2.37, -2.33, -2.28, -2.21, -2.12, -2.0, -1.86, -1.7, -1.52, -1.32, -1.1, -0.85, -0.55, -0.25, 0.05, 0.35,
  0.65, 0.9, 1.1, 1.3, 1.55, 1.8, 2.05, 2.3, 2.55, 2.8, 3.0, 3.1];
const Z_MID = [-2.43, -2.40, -2.33, -2.2, -2.0, -1.7, -1.3, -0.7, 0.2, 0.95, 1.4, 1.9, 2.5, 3.1];
const Z_FAR = [-2.43, -2.3, -1.8, -0.6, 1.0, 2.2, 3.1];

function body(lod) {
  const B = builder(), S = SLOT, near = lod === 'near', far = lod === 'far';
  const N = near ? 36 : far ? 6 : 16;
  // the cabin and the engine bay in one loft, the nose's tip capped
  const rings = (near ? Z_NEAR : far ? Z_FAR : Z_MID).map((z) => section(z, N));
  B.loft(rings, S.body);
  const tip = rings[0], c0 = tip.reduce((m, p) => [m[0] + p[0] / N, m[1] + p[1] / N, m[2] + p[2] / N], [0, 0, 0]);
  for (let j = 0; j < N; j++) B.tri([c0[0], c0[1] - 0.004, c0[2] - 0.012], tip[(j + 1) % N], tip[j], S.body);
  // the tail cone: round, tapering, rising a little toward the tail; its end closed by the tail rotor's gearbox
  const bn = near ? 20 : far ? 5 : 10, bz = near ? 9 : far ? 2 : 4;
  const boom = Array.from({ length: bz + 1 }, (_, i) => { const u = i / bz, z = BOOM.z0 + (BOOM.z1 - BOOM.z0) * u; return roundRing(0, BOOM.y0 + (BOOM.y1 - BOOM.y0) * u, z, BOOM.r0 + (BOOM.r1 - BOOM.r0) * u, bn); });
  B.loft(boom, S.body, { capEnd: true });
  // the fins: the upper (swept back), the lower (with the tail rotor guard under it); the horizontal stabiliser across the cone
  const rough = !near;
  if (far) {
    B.quad([0, 1.95, 5.5], [0, 2.72, 6.05], [0, 2.72, 6.35], [0, 1.95, 6.15], S.red); B.quad([0, 1.95, 6.15], [0, 2.72, 6.35], [0, 2.72, 6.05], [0, 1.95, 5.5], S.red);
  } else {
    aerofoil(B, [{ le: [0, 1.96, 5.42], te: [0, 1.98, 6.16], t: 0.075 }, { le: [0, 2.36, 5.74], te: [0, 2.36, 6.27], t: 0.06 }, { le: [0, 2.74, 6.04], te: [0, 2.74, 6.38], t: 0.045 }], 0, S.red, rough);
    aerofoil(B, [{ le: [0, 1.93, 5.62], te: [0, 1.93, 6.14], t: 0.06 }, { le: [0, 1.20, 5.95], te: [0, 1.20, 6.18], t: 0.04 }], 0, S.red, rough);
    aerofoil(B, [{ le: [-0.62, 1.965, 5.36], te: [-0.62, 1.965, 5.70], t: 0.035 }, { le: [0, 1.965, 5.30], te: [0, 1.965, 5.76], t: 0.05 }, { le: [0.62, 1.965, 5.36], te: [0.62, 1.965, 5.70], t: 0.035 }], 1, S.body, rough);
    // the tail rotor guard: a bent tube from the lower fin's foot aft under the disc and up behind it
    B.tube([[0, 1.22, 6.02], [0, 1.13, 6.22], [0, 1.15, 6.42], [0, 1.27, 6.56]], near ? 0.017 : 0.025, near ? 6 : 4, S.metal);
    // the tail rotor's gearbox (on the cone's end) and its hub on the left side
    B.cyl([0.02, TAIL_HUB[1], TAIL_HUB[2]], [-0.14, TAIL_HUB[1], TAIL_HUB[2]], 0.062, near ? 12 : 6, S.dark, { cap: true });
    B.cyl([-0.14, TAIL_HUB[1], TAIL_HUB[2]], [-0.23, TAIL_HUB[1], TAIL_HUB[2]], 0.035, near ? 8 : 5, S.dark, { cap: true });
    if (near) { B.box(-0.235, TAIL_HUB[1] - 0.12, TAIL_HUB[2] - 0.022, -0.205, TAIL_HUB[1] + 0.12, TAIL_HUB[2] + 0.022, S.dark); }
    // the mast fairing: the streamlined cowl over the main gearbox, from the roof back down into the cone's top
    const FN = near ? 22 : 10;
    const fair = [[-0.78, 0.16, 2.29], [-0.5, 0.27, 2.44], [-0.15, 0.335, 2.59], [0.3, 0.355, 2.655], [0.85, 0.33, 2.58], [1.45, 0.27, 2.42], [2.05, 0.19, 2.24], [2.65, 0.11, 2.085], [2.98, 0.06, 2.035]];
    const fr = (near ? fair : fair.filter((_, i) => i % 2 === 0)).map(([z, hw, top]) => {
      const base = prof.top(z) - 0.16, sh = base + 0.16;
      return Array.from({ length: FN }, (_, i) => { const t = (i / FN) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2.6; return [hw * Math.sign(c) * Math.abs(c) ** (2 / e), s >= 0 ? sh + (top - sh) * Math.abs(s) ** (2 / e) : sh - 0.16 * Math.abs(s), z]; });
    });
    B.loft(fr, S.body, { capEnd: true });
    // the mast, the swashplate (the fixed ring and the turning ring over it), the hub, the blade grips and the pitch links
    B.cyl([0, 2.6, 0], [0, HUB.y + 0.02, 0], 0.056, near ? 12 : 6, S.dark);
    if (near) {
      B.cyl([0, 2.70, 0], [0, 2.745, 0], 0.15, 16, S.dark, { cap: true });
      B.cyl([0, 2.75, 0], [0, 2.79, 0], 0.17, 16, S.head, { cap: true });
      for (const sg of [-1, 1]) {
        B.tube([[0.0, 2.79, sg * 0.15], [0.02, HUB.y - 0.03, sg * 0.2]], 0.011, 5, S.head);   // the pitch link up to the horn
        B.box(-0.055, HUB.y - 0.04, sg > 0 ? 0.08 : -0.66, 0.055, HUB.y + 0.035, sg > 0 ? 0.66 : -0.08, S.head);   // the blade grip
        B.box(-0.03, HUB.y - 0.045, sg > 0 ? 0.16 : -0.24, 0.05, HUB.y - 0.025, sg > 0 ? 0.24 : -0.16, S.head);   // the pitch horn
      }
      B.box(-0.13, HUB.y - 0.06, -0.09, 0.13, HUB.y + 0.07, 0.09, S.head);   // the teetering hub
      B.cyl([0, HUB.y + 0.07, 0], [0, R44.height, 0], 0.045, 10, S.head, { cap: true });   // the hub's cap
    } else {
      B.box(-0.14, HUB.y - 0.05, -0.12, 0.14, HUB.y + 0.08, 0.12, S.head);
      B.box(-0.05, HUB.y - 0.03, -0.62, 0.05, HUB.y + 0.03, 0.62, S.head);
      B.cyl([0, HUB.y + 0.08, 0], [0, R44.height, 0], 0.05, 5, S.head, { cap: true });
    }
    if (near) {
      // the tailpipe (right side, down and aft from the engine bay)
      B.tube([[0.30, 1.32, 1.95], [0.36, 1.18, 2.25], [0.36, 1.05, 2.45]], 0.042, 10, S.metal);
      // the lamps: the beacon on the cone, the position lights low on the cabin's sides, the tail light, the nose's landing light
      B.ball([0, 2.04, 3.6], 0.04, S.lamp, 6);
      for (const sx of [-1, 1]) B.ball([sx * (skinX(0.62, 0.2) + 0.005), 0.62, 0.2], 0.03, S.lamp, 6);
      B.ball([0, 1.97, 6.17], 0.025, S.lamp, 6);
      B.ball([0, 0.88, -2.37], 0.032, S.lamp, 6);
      // a VHF blade antenna under the cone
      B.quad([0, 1.66, 3.55], [0, 1.44, 3.75], [0, 1.44, 3.83], [0, 1.65, 3.72], S.dark); B.quad([0, 1.65, 3.72], [0, 1.44, 3.83], [0, 1.44, 3.75], [0, 1.66, 3.55], S.dark);
    }
  }
  // the skids: tubes with curled toes, on two arched cross tubes across the belly; the step, the wear shoes
  if (!far) {
    const sk = R44.skidW / 2, r = near ? 0.038 : 0.05, seg = near ? 10 : 5;
    for (const sx of [-1, 1]) {
      const x = sx * sk;
      const toe = near ? [[x, 0.34, -2.02], [x, 0.26, -1.98], [x, 0.16, -1.9], [x, 0.08, -1.78], [x, 0.045, -1.62], [x, 0.038, -1.4], [x, 0.038, 1.45], [x, 0.05, 1.6], [x, 0.08, 1.68]]
        : [[x, 0.3, -2.0], [x, 0.1, -1.8], [x, 0.04, -1.5], [x, 0.04, 1.5], [x, 0.08, 1.66]];
      B.tube(toe, r, seg, S.metal);
      if (near) {
        for (const [z0, z1] of [[-1.25, -0.95], [-0.15, 0.15], [1.05, 1.35]]) B.box(x - 0.022, -0.002, z0, x + 0.022, 0.012, z1, S.shoe);
        B.box(sx * 0.98 - 0.11, 0.33, -0.86, sx * 0.98 + 0.11, 0.35, -0.64, S.metal);   // the boarding step on the front cross tube
        for (const z of [-0.75, 0.95]) B.cyl([x, 0.0, z], [x, 0.09, z], 0.05, 8, S.metal, { cap: true });   // the cross tubes' saddles
      }
    }
    // the cross tubes: one arch skid to skid, under the belly (the rear one a little higher)
    for (const z of [-0.75, 0.95]) {
      const yb = prof.bot(z) - 0.005, pts = [];
      const K = near ? 14 : 6;
      for (let i = 0; i <= K; i++) {
        const u = -1 + (2 * i) / K, a = Math.abs(u);
        const x = u * sk, y = 0.06 + (yb - 0.06) * (1 - Math.pow(Math.max(0, (a - 0.3) / 0.7), 1.25));
        pts.push([x, y, z]);
      }
      B.tube(pts, near ? 0.04 : 0.05, seg, S.metal);
    }
  }
  return B.v;
}

// the rotors' discs: the main rotor a shallow cone (its blades cone up ≈ 0.7°) from the hub to the tips, the tail rotor a flat
// disc in the x plane at its hub; the shader cuts them into blades and their blur
function discs(lod) {
  const B = builder(), n = lod === 'near' ? 72 : lod === 'mid' ? 32 : 16, R = R44.rotorD / 2, r0 = 0.2, rings = lod === 'far' ? [r0, R] : lod === 'mid' ? [r0, R * 0.45, R] : [r0, R * 0.3, R * 0.6, R * 0.9, R];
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
