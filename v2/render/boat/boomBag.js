// The boom's hero detail (v2 only): the stack-pack lazy bag that holds the flaked main, and the boom's fine parts. With the sails
// down (the marina, motoring out) the boom and the bag fill much of the Boat view at 14–16 m, so they carry real canvas detail.
// Pure: node tests build and measure them. Frames: the boom's own (origin at the gooseneck pin, +Z aft, +Y up: spars.js buildSpars).
//
//   bagMesh(open, opts)        the bag as one vertex set whose topology never changes: positions and normals for an open amount
//                              (0 zipped shut over the flaked main, 1 unzipped with its sides held up by the lazy jacks) →
//                              { position, normal, color, mr, index, ranges: { outer, inner, detail } (index [first, count]) }
//   refillBag(mesh, open)      the same positions and normals rewritten in place for a new open amount (the hoist and the drop)
//   bagOpen(furl)              the open amount for the crew's furl (1 down … 0 set): the bag unzips over the first 12 % of the hoist
//   bagTop(zj, side, open)     a lazy jack's D-ring on the bag's top edge (boom frame), for the lines
//   boomDetail(md, rig)        the boom's fine parts (the detail LOD): reefing horns and pin heads at the gooseneck, the bag's
//                              bolt-rope slots, the line saddles, a second mainsheet block, the vang's fork, the end cap's sheaves
//
// What a real 30–40 ft cruiser's stowed main looks like (sources in the branch's report): a Sunbrella acrylic trough on the boom,
// zipped along its top centreline under a flap, two stiffening battens along the top edge, 3–4 webbing-reinforced D-rings a side
// where the lazy jacks hold it up (¼ in line on boats to about 35 ft), flat-felled double-stitched seams; the flaked cloth inside
// bulges the sides in soft lumps, with the sail's battens as straight ridges along the boom. The colour follows the boat's canvas
// (the dodger's: real boats match the two), the binding, the zip's flap and the patches in the canvas's navy trim.
import { MeshData, MAT as SPAR_MAT, box, member, sweepRings, circle } from '../../../src/boat/spars.js';
import { turned, disc, ring } from '../../../src/boat/spars-detail.js';
import { CANVAS_VARIANTS, canvasVariant } from '../../../src/sim/boat/canvasHex.js';
import { canvasColours } from './models.js';
import { hexLinear } from './colour.js';

// the bag's numbers (m, boom frame). z0/z1: its ends (from the gooseneck pin; z1 short of the boom's end); jacks: where the lazy
// jacks hold its top edge (spars-detail.js BAG.jacks, kept); h: the stack's height over the boom's top by the fraction along
// [t, h] (tallest a third aft, where the luff's slides and the head stack); w: the closed bag's half width; open: the sides' top
// edge flared out to ow and up to oh (the old open bag's numbers); sag: the top edge's dip between the jacks, closed and open
export const BAG2 = Object.freeze({
  z0: 0.18, z1: -0.25, jacks: Object.freeze([0.95, 1.95, 2.80]),
  h: Object.freeze([[0, 0.17], [0.12, 0.29], [0.33, 0.34], [0.62, 0.30], [0.88, 0.21], [1, 0.11]]),
  w: Object.freeze([[0, 0.10], [0.12, 0.155], [0.4, 0.172], [0.75, 0.160], [1, 0.105]]),
  ow: 0.19, oh: 0.30, sag: 0.014, osag: 0.036, end: 0.11,
  seams: Object.freeze([1.05, 2.05]),   // vertical seams (m from the gooseneck pin): panels about a metre wide
  patch: 0.075,                         // a D-ring's reinforcing patch: half its length along the bag
  nS: 10,                               // rows round each side, foot to top edge
});
const BOOM_TOP = 0.07;   // spars.js boom depth 0.14 / 2
const FOOT = [0.0475, 0.028];   // the bag's foot: its bolt rope in the slot high on the boom's side

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const table = (T, t) => { for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const [a, va] = T[i - 1], [b, vb] = T[i], k = smooth(0, 1, (t - a) / (b - a)); return va + (vb - va) * k; } return T[T.length - 1][1]; };
const hash = (n) => { let x = Math.imul(n | 0, 0x9E3779B1) ^ 0x85EBCA6B; x = Math.imul(x ^ (x >>> 15), 0x2C1B3C6D); x ^= x >>> 12; return (x >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;

// the open amount for the crew's furl: zipped shut at 1 (down), open by 0.88 (the crew unzips before the hoist's first metre)
export const BAG_OPEN = Object.freeze({ shut: 0.995, open: 0.88, mainHidden: 0.975 });   // mainHidden: the flaked main is inside the shut bag (not drawn) above this furl
export const bagOpen = (furl = 0) => 1 - smooth(BAG_OPEN.open, BAG_OPEN.shut, furl);

// the folds of the flaked main pushing the cloth: soft lumps along the boom (two periods, hashed phases), creases where the cloth
// over-packs, and the sail's battens as straight ridges along the boom. → displacement (m) out of the cloth, + a bulge, − a valley
const CREASES = (() => { const out = []; let z = 0.42; for (let k = 0; z < 3.2; k++) { out.push([z, 0.22 + 0.5 * hash(k + 11)]); z += 0.36 + 0.34 * hash(k + 3); } return out; })();
const BATTENS = Object.freeze([[0.50, 0.35, 1.65], [0.66, 0.70, 2.15], [0.80, 1.05, 2.55]]);   // [s, z from, z to]
function fold(z, s, side, closed) {
  const band = Math.sin(Math.PI * clamp((s - 0.06) / 0.86, 0, 1)) ** 0.8;   // nothing at the foot's bolt rope or the zip's binding
  const ph = side > 0 ? 0 : 1.7;
  let d = 0.018 * Math.sin(z * 2 * Math.PI / 0.47 + ph + 0.9 * Math.sin(z * 1.3)) + 0.010 * Math.sin(z * 2 * Math.PI / 0.81 + 2 * ph + s * 2.2);
  for (const [zc, a] of CREASES) { const u = (z - zc) / 0.035; if (Math.abs(u) < 3) d -= 0.018 * a * Math.exp(-u * u) * (1 - Math.abs(s - 0.5)); }
  // the D-rings hold the top edge up: tension creases fan down and away from each (three a side of a ring, fading with the drop)
  for (const zj of BAG2.jacks) for (const [k, sl] of [[-1, 0.42], [-1, 0.95], [1, 0.42], [1, 0.95], [0, 0]]) {
    if (s > 0.9 || s < 0.3) continue;
    const zl = zj + k * sl * (0.9 - s), u = (z - zl) / 0.022;
    if (Math.abs(u) < 3) d -= 0.0055 * Math.exp(-u * u) * smooth(0.3, 0.55, s) * (1 - smooth(0.78, 0.9, s) * 0.5) * (k === 0 ? 0.6 : 1);
  }
  for (const zs of BAG2.seams) { const u = (z - zs) / 0.006; if (Math.abs(u) < 3) d -= 0.003 * Math.exp(-u * u) / Math.max(band, 0.05); }   // the seam's felled ridge sunk a little: a groove the light finds
  d += 0.0022 * Math.sin(z * 2 * Math.PI / 0.13 + 3.1 * hash(Math.floor(z / 0.13) + (side > 0 ? 0 : 50))) * Math.sin(Math.PI * s);   // the canvas's small wrinkles
  for (const [sb, za, zb] of BATTENS) { const e = smooth(za, za + 0.08, z) * (1 - smooth(zb - 0.08, zb, z)); d += 0.008 * e * Math.exp(-(((s - sb) / 0.035) ** 2)); }
  d += 0.004 * Math.exp(-(((s - 0.86) / 0.03) ** 2)) / Math.max(band, 0.05);   // the bag's own stiffening batten in a sleeve under the top edge: a straight bead
  return d * band * (0.35 + 0.65 * closed);   // the open bag's cloth hangs freer of the stack
}

// the sides' cross-section at a station: [x, y] for s in 0..1 (the foot to the top edge), one side (x ≥ 0 before the mirror). A cubic
// through the foot and the top edge; shut, the cloth bellies out round the stack and its top edges meet under the zip; open, the side
// flares out and up to the jacks' height, a little belly in it (the old open bag's shape)
function section(t, open, sag, out) {
  const H = BOOM_TOP + table(BAG2.h, t), W = table(BAG2.w, t);
  const e = smooth(0, BAG2.end / 3, t) * smooth(0, BAG2.end / 3, 1 - t);   // the ends: the cloth gathers to the boom
  const he = lerp(FOOT[1] + 0.02, H, 0.15 + 0.85 * e) - sag, we = lerp(0.055, W, 0.25 + 0.75 * e);
  // shut: P0 foot, P1 out and a touch down, P2 out high, P3 the top edge beside the zip
  const c = [[FOOT[0], FOOT[1]], [we * 1.42, FOOT[1] - 0.01], [we * 1.06, he * 0.74], [0.011, he]];   // the stack's weight low in the bag, the cloth drawn in to the zip
  const oe = smooth(0, 0.14, t) * smooth(0, 0.08, 1 - t);   // open: the sides stand full height between the ends, gathered at both
  const tw = lerp(0.06, BAG2.ow, oe), th = BOOM_TOP + lerp(0.09, BAG2.oh * (0.62 + 0.38 * table(BAG2.h, t) / 0.34), oe) - sag;
  const o = [[FOOT[0], FOOT[1]], [FOOT[0] + (tw - FOOT[0]) * 0.25 + 0.03, FOOT[1] + (th - FOOT[1]) * 0.33], [FOOT[0] + (tw - FOOT[0]) * 0.70 + 0.02, FOOT[1] + (th - FOOT[1]) * 0.70], [tw, th]];
  const P = c.map((p, i) => [lerp(p[0], o[i][0], open), lerp(p[1], o[i][1], open)]);
  for (let k = 0; k <= BAG2.nS; k++) {
    const s = k / BAG2.nS, a = 1 - s;
    out[k][0] = a * a * a * P[0][0] + 3 * a * a * s * P[1][0] + 3 * a * s * s * P[2][0] + s * s * s * P[3][0];
    out[k][1] = a * a * a * P[0][1] + 3 * a * a * s * P[1][1] + 3 * a * s * s * P[2][1] + s * s * s * P[3][1];
  }
  return out;
}

// the stations along the bag: an even run plus rows either side of every seam and patch edge (crisp colour lines)
function stations(L) {
  const z0 = BAG2.z0, z1 = L + BAG2.z1, set = new Set();
  const n = 90;
  for (let j = 0; j <= n; j++) set.add(+(z0 + (z1 - z0) * j / n).toFixed(4));
  for (const zs of BAG2.seams) for (const d of [-0.016, -0.006, 0.006, 0.016]) set.add(+(zs + d).toFixed(4));
  for (const zj of BAG2.jacks) for (const d of [-BAG2.patch - 0.006, -BAG2.patch, BAG2.patch, BAG2.patch + 0.006]) set.add(+(zj + d).toFixed(4));
  return [...set].filter((z) => z >= z0 && z <= z1).sort((a, b) => a - b);
}
const sagAt = (z, amt) => { const dj = Math.min(...BAG2.jacks.map((zj) => Math.abs(z - zj))); return amt * Math.min(1, dj / 0.45) ** 1.5; };

const colours = (opts = {}) => {
  const v = CANVAS_VARIANTS.variants[opts.canvas ?? canvasVariant()] ?? CANVAS_VARIANTS.variants[CANVAS_VARIANTS.default];
  if (opts.colour === 'navy') return BAG_NAVY;   // a navy stack pack (the hull's navy, sun-faded as the canvas is), a charcoal binding
  const cc = canvasColours(v);
  return { canvas: cc.canvas, trim: cc.trim };
};
const INNER_K0 = 4;
const BAG_NAVY = Object.freeze({ canvas: hexLinear('#1F2A48').map((c) => c + (0.6 - c) * 0.04), trim: hexLinear('#0E1015') });   // navy acrylic, barely sun-faded (a navy holds its colour), a near-black binding
export const BAG_COLOURS = Object.freeze(['canvas', 'navy']), BAG_DEFAULT = 'canvas';   // ?bag= picks (engine/flags.js)
const MR_CANVAS = [0.0, 0.98], MR_TRIM = [0.0, 0.97], MR_ZIP = [0.0, 0.45];   // roughness 0.97+: the solid shader's fabric (render/boat.js solidCol: no sky mirror)

// --- the bag -------------------------------------------------------------------------------------------------------------------
export function bagMesh(open = 0, opts = {}) {
  const L = opts.length ?? 3.43, Z = stations(L), nS = BAG2.nS, z0 = BAG2.z0, z1 = L + BAG2.z1;
  const { canvas, trim } = colours(opts);
  const md = new MeshData();
  const nZ = Z.length;
  // colour per (station, row, side): the binding at the foot and along the top edge in the trim, the patches at the jacks, the seams
  // a shade darker, grime toward the foot and the ends, the top sun-faded paler; set once (positions move, colours do not)
  const tone = (z, s, side) => {
    const t = (z - z0) / (z1 - z0);
    const patch = BAG2.jacks.some((zj) => Math.abs(z - zj) <= BAG2.patch + 1e-4) && s >= 0.68;
    if (s >= 0.97 || s <= 0.05 || patch) return [trim, MR_TRIM];
    const seam = BAG2.seams.some((zs) => Math.abs(z - zs) < 0.0065) ? 0.42 : 1;
    const grime = (0.80 + 0.20 * smooth(0.05, 0.45, s)) * (0.88 + 0.12 * smooth(0, 0.1, t) * smooth(0, 0.1, 1 - t));
    const fade = 0.075 * smooth(0.45, 0.9, s), hv = 0.97 + 0.06 * hash(Math.round(z * 37) + (side > 0 ? 0 : 999));   // the panels a touch apart in their weathering
    const ao = clamp(1 + 15 * fold(z, s, side, 1), 0.66, 1.12);   // the folds' own shade: a valley darker, a lump's crown a touch lighter
    return [canvas.map((c) => (c + (0.62 - c) * fade) * seam * grime * hv * ao), MR_CANVAS];
  };
  const base = { outer: [], inner: [] };
  for (const face of ['outer', 'inner']) {
    for (const side of [1, -1]) {
      const b0 = md.vertexCount;
      for (let j = 0; j < nZ; j++) for (let k = 0; k <= nS; k++) {
        const [col, mr] = face === 'outer' ? tone(Z[j], k / nS, side) : [canvas.map((c) => c * 0.42), MR_CANVAS];
        md.vert([0, 0, 0], [0, 1, 0], col, mr);
      }
      base[face].push(b0);
    }
  }
  const W = nS + 1, quads = (b, flip, k0 = 0) => {
    for (let j = 0; j + 1 < nZ; j++) for (let k = k0; k < nS; k++) {
      const a = b + j * W + k, bb = a + 1, c = a + W + 1, d = a + W;
      if (flip) { md.tri(a, c, bb); md.tri(a, d, c); } else { md.tri(a, bb, c); md.tri(a, c, d); }
    }
  };
  // winding: the starboard outer face's outward side; the port side mirrored (flipped), the inner faces the other way
  quads(base.outer[0], false); quads(base.outer[1], true);
  const outerN = md.i.length;
  quads(base.inner[0], true, INNER_K0); quads(base.inner[1], false, INNER_K0);   // the inner face only over the upper rows: lower down the stack's cloth and the shade hide it
  const innerN = md.i.length - outerN;
  // the zip's flap: a strip along the port side's top edge, two-faced (lying over the zip shut; hanging outward open)
  const flap = md.vertexCount;
  const flapC = canvas.map((c) => c + (0.62 - c) * 0.09);   // the flap in the bag's own canvas, the sun-faded top's shade; its underside darker
  for (let j = 0; j < nZ; j++) for (let k = 0; k < 4; k++) md.vert([0, 0, 0], [0, 1, 0], k === 0 ? flapC : k === 1 ? trim : canvas.map((c) => c * 0.5), MR_CANVAS);   // its free edge's binding in the trim
  for (let j = 0; j + 1 < nZ; j++) {
    const a = flap + j * 4, d = a + 4;
    md.tri(a, d, d + 1); md.tri(a, d + 1, a + 1);            // the top face
    md.tri(a + 2, a + 3, d + 3); md.tri(a + 2, d + 3, d + 2);   // the underside
  }
  // the zip itself: a dark ribbon of teeth on the starboard top edge (seen when the flap lifts, and as a dark line beside it)
  const zip = md.vertexCount;
  for (let j = 0; j < nZ; j++) for (let k = 0; k < 2; k++) md.vert([0, 0, 0], [0, 1, 0], [0.010, 0.011, 0.013], MR_ZIP);
  for (let j = 0; j + 1 < nZ; j++) { const a = zip + j * 2, d = a + 2; md.tri(a, d, d + 1); md.tri(a, d + 1, a + 1); }
  const coreN = md.i.length;
  // detail: the D-rings at the jacks (stainless, both sides) and their webbing tabs
  const det = [];
  const ringV = md.vertexCount;
  for (const zj of BAG2.jacks) for (const side of [1, -1]) {
    const v0 = md.vertexCount;
    ring(md, [0, 0, 0], [1, 0, 0], 0.016, 0.0028, SPAR_MAT.steel.c, SPAR_MAT.steel.mr, 10, 4);
    box(md, [0, -0.03, 0], [0, 0.0, 0], 0.003, 0.032, trim, MR_TRIM, [0, 0, 1]);
    det.push({ zj, side, v0, v1: md.vertexCount, local: null });
  }
  const mesh = { ...md.arrays(), Z, L, ringV, det, flap, zip, base, nS, triangles: md.triangleCount,
    ranges: { outer: [0, outerN], inner: [outerN, innerN], core: [0, coreN], detail: [coreN, md.i.length - coreN] } };
  // the rings' and the tabs' rest shape (filled once; refill places them)
  for (const d of det) d.local = { p: mesh.position.slice(d.v0 * 3, d.v1 * 3), n: mesh.normal.slice(d.v0 * 3, d.v1 * 3) };
  refillBag(mesh, open);
  return mesh;
}

// rewrite the positions and normals for an open amount (topology, colours and indices unchanged)
const SEC = Array.from({ length: 64 }, () => [0, 0]);
export function refillBag(m, open) {
  const { Z, nS, position: P, normal: N } = m, nZ = Z.length, W = nS + 1, z0 = BAG2.z0, z1 = m.L + BAG2.z1;
  const closed = 1 - open, sagAmt = lerp(BAG2.sag, BAG2.osag, open);
  const put = (v, p, n) => { P[3 * v] = p[0]; P[3 * v + 1] = p[1]; P[3 * v + 2] = p[2]; N[3 * v] = n[0]; N[3 * v + 1] = n[1]; N[3 * v + 2] = n[2]; };
  const tops = [[], []];
  for (let si = 0; si < 2; si++) {
    const side = si === 0 ? 1 : -1;
    // the side's surface: the section at each station, then the folds out along the cloth's normal
    const S = [];
    for (let j = 0; j < nZ; j++) {
      const t = (Z[j] - z0) / (z1 - z0);
      section(t, open, sagAt(Z[j], sagAmt), SEC);
      S.push(SEC.slice(0, W).map((q) => [q[0], q[1]]));
    }
    // 2-D normals of the section (outward), then the displaced points
    const pts = [];
    for (let j = 0; j < nZ; j++) {
      const row = [];
      for (let k = 0; k <= nS; k++) {
        const a = S[j][Math.max(0, k - 1)], b = S[j][Math.min(nS, k + 1)];
        let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const d = fold(Z[j], k / nS, side, closed);
        row.push([side * (S[j][k][0] + nx * d), S[j][k][1] + ny * d, Z[j]]);
      }
      pts.push(row);
    }
    // normals by central differences on the displaced grid, turned outward (+x on the starboard side)
    for (let j = 0; j < nZ; j++) for (let k = 0; k <= nS; k++) {
      const pu = pts[Math.min(nZ - 1, j + 1)][k], pd = pts[Math.max(0, j - 1)][k], pr = pts[j][Math.min(nS, k + 1)], pl = pts[j][Math.max(0, k - 1)];
      const ux = pu[0] - pd[0], uy = pu[1] - pd[1], uz = pu[2] - pd[2], vx = pr[0] - pl[0], vy = pr[1] - pl[1], vz = pr[2] - pl[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = -side * (Math.hypot(nx, ny, nz) || 1); nx /= l; ny /= l; nz /= l;   // along × up the cloth points in: outward is −side × it
      const p = pts[j][k];
      put(m.base.outer[si] + j * W + k, p, [nx, ny, nz]);
      put(m.base.inner[si] + j * W + k, [p[0] - nx * 0.003, p[1] - ny * 0.003, p[2] - nz * 0.003], [-nx, -ny, -nz]);
    }
    for (let j = 0; j < nZ; j++) tops[si].push(pts[j][nS]);
  }
  // the zip's flap off the port top edge: shut, across the zip onto the starboard edge; open, hanging outward and down from the port edge
  for (let j = 0; j < nZ; j++) {
    const pt = tops[1][j], st = tops[0][j];
    const a = [pt[0] - 0.004, pt[1] + 0.004, Z[j]];
    const shutB = [st[0] - 0.003, st[1] + 0.004, Z[j]], openB = [pt[0] - 0.012, pt[1] - 0.034, Z[j]];
    const b = [lerp(shutB[0], openB[0], open), lerp(shutB[1], openB[1], open), Z[j]];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (ny < 0) { nx = -nx; ny = -ny; }
    const v = m.flap + j * 4;
    put(v, a, [nx, ny, 0]); put(v + 1, b, [nx, ny, 0]);
    put(v + 2, [a[0] - nx * 0.002, a[1] - ny * 0.002, Z[j]], [-nx, -ny, 0]); put(v + 3, [b[0] - nx * 0.002, b[1] - ny * 0.002, Z[j]], [-nx, -ny, 0]);
    // the teeth on the starboard top edge, facing up and a little inboard
    const zv = m.zip + j * 2;
    put(zv, [st[0] - 0.014, st[1] + 0.006, Z[j]], [0.1, 0.99, 0]); put(zv + 1, [st[0] + 0.016, st[1] + 0.003, Z[j]], [0.3, 0.95, 0]);   // the teeth left bare beside the flap's edge: the zip's dark line along the top
  }
  // the D-rings: on each top edge at the jacks, standing up off the edge (the ring's plane across the boom), the tab under them
  for (const d of m.det) {
    const si = d.side > 0 ? 0 : 1, j = nearest(Z, d.zj), top = tops[si][j];
    const o = [top[0] + d.side * 0.004, top[1] + 0.014, d.zj];
    for (let v = d.v0, k = 0; v < d.v1; v++, k++) {
      const lp = d.local.p, ln = d.local.n;
      put(v, [o[0] + lp[3 * k], o[1] + lp[3 * k + 1], o[2] + lp[3 * k + 2]], [ln[3 * k], ln[3 * k + 1], ln[3 * k + 2]]);
    }
  }
  m.open = open;
  return m;
}
const nearest = (Z, z) => { let b = 0; for (let j = 1; j < Z.length; j++) if (Math.abs(Z[j] - z) < Math.abs(Z[b] - z)) b = j; return b; };

// a lazy jack's D-ring on the bag's top edge (boom frame): the same section the mesh uses, without the folds
export function bagTop(zj, side, open = 1, L = 3.43) {
  const z0 = BAG2.z0, z1 = L + BAG2.z1, t = clamp((zj - z0) / (z1 - z0), 0, 1);
  section(t, open, sagAt(zj, lerp(BAG2.sag, BAG2.osag, open)), SEC);
  const q = SEC[BAG2.nS];
  return [side * (q[0] + 0.004), q[1] + 0.014, zj];
}

// --- the boom's fine parts (the detail LOD: drawn inside the detail distance) ------------------------------------------------
const CAST = { c: [0.40, 0.41, 0.43], mr: [1.0, 0.48] };
const DARK = SPAR_MAT.dark, ST = SPAR_MAT.steel;
export function boomDetail(md, rig, opts = {}) {
  const B = rig.S.boom, hw = B.width / 2, hd = B.depth / 2, L = B.length;
  const sheetAt = rig.points.bails.mainsheet, vangAt = rig.points.bails.vang;
  // the gooseneck: the reefing horns either side (stainless hooks the reef's tack cringle drops over), the hinge pins' heads and
  // split rings, the mast's bracket screws
  for (const sx of [1, -1]) {
    member(md, [sx * (hw + 0.004), 0.01, 0.05], [sx * (hw + 0.030), 0.045, 0.05], 0.0045, 0.0045, ST.c, ST.mr, 8);
    member(md, [sx * (hw + 0.030), 0.045, 0.05], [sx * (hw + 0.030), 0.075, 0.035], 0.0042, 0.0042, ST.c, ST.mr, 8);
    turned(md, [sx * (hw + 0.030), 0.075, 0.035], [sx * (hw + 0.026), 0.085, 0.022], [[0, 0.0042], [1, 0.0025]], ST.c, ST.mr, 8);
    disc(md, [sx * 0.026, 0.0, -0.085], [1, 0, 0], 0.0075, 0.004, ST.c, ST.mr, 10);   // the hinge pin's head
  }
  disc(md, [0, 0.064, -0.085], [0, 1, 0], 0.012, 0.006, ST.c, ST.mr, 12);   // the vertical pin's head and washer
  ring(md, [0, -0.066, -0.085], [1, 0, 0], 0.007, 0.0015, ST.c, ST.mr, 10, 4);   // its split ring
  // the bag's bolt-rope slots: a dark lip along each side, high on the extrusion, from the bag's front to its end
  for (const sx of [1, -1]) box(md, [sx * (hw + 0.0012), FOOT[1] - 0.004, BAG2.z0 - 0.02], [sx * (hw + 0.0012), FOOT[1] - 0.004, L + BAG2.z1 + 0.02], 0.003, 0.007, DARK.c, DARK.mr, [1, 0, 0]);
  // the line exits under the gooseneck end: three cheek plates round the sheave slots (the outhaul and the two reefs leave here)
  for (const x of [-0.021, 0, 0.021]) box(md, [x, -hd - 0.003, 0.07], [x, -hd - 0.003, 0.13], 0.004, 0.012, CAST.c, CAST.mr, [1, 0, 0]);
  // the line saddles along the underside (where the reefing lines would run on a boom without internal leads): small eyes
  for (const z of [0.55, 2.3, 2.95]) { box(md, [0, -hd - 0.002, z - 0.025], [0, -hd - 0.002, z + 0.025], 0.03, 0.004, ST.c, ST.mr, [0, 1, 0]); ring(md, [0, -hd - 0.009, z], [1, 0, 0], 0.007, 0.0018, ST.c, ST.mr, 10, 4); }
  // the mainsheet: a second double block on a bail 0.32 m aft (mid-boom sheeting on a 30–40 ft boat: two blocks spread the load), its becket
  const s2 = sheetAt + 0.32;
  member(md, [0, -hd - 0.006, s2 - 0.04], [0, -hd - 0.006, s2 + 0.04], 0.020, 0.010, ST.c, ST.mr, 8);
  member(md, [0, -hd - 0.012, s2], [0, -hd - 0.042, s2], 0.007, 0.007, ST.c, ST.mr, 8);
  for (const sx of [-1, 0, 1]) box(md, [sx * 0.019, -hd - 0.11, s2], [sx * 0.019, -hd - 0.05, s2], 0.004, 0.068, DARK.c, DARK.mr, [0, 0, 1]);
  for (const sx of [-0.5, 0.5]) disc(md, [sx * 0.019, -hd - 0.08, s2], [1, 0, 0], 0.028, 0.012, [0.55, 0.56, 0.58], [1.0, 0.35], 16);
  disc(md, [0, -hd - 0.08, s2], [1, 0, 0], 0.006, 0.05, ST.c, ST.mr, 8);
  ring(md, [0, -hd - 0.122, s2], [1, 0, 0], 0.010, 0.003, ST.c, ST.mr, 10, 4);   // the becket
  // the first block's sheaves picked out (the shared block's cheeks are steel plates): an axle with nuts
  disc(md, [0, -hd - 0.09, sheetAt], [1, 0, 0], 0.006, 0.05, ST.c, ST.mr, 8);
  // the vang's fork at the boom: two cheeks and a clevis pin with its head
  for (const sx of [1, -1]) box(md, [sx * 0.016, -hd - 0.005, vangAt - 0.03], [sx * 0.016, -hd - 0.045, vangAt + 0.005], 0.004, 0.05, CAST.c, CAST.mr, [1, 0, 0]);
  disc(md, [0.03, -hd - 0.03, vangAt - 0.012], [1, 0, 0], 0.008, 0.005, ST.c, ST.mr, 10);
  // the end cap: the sheaves' edges seen in their slots, the topping lift's shackle, the preventer's bail underneath
  for (const [z, y] of [[L - 0.115, 0.028], [L - 0.07, -0.002], [L - 0.115, -0.032]]) for (const sx of [1, -1]) disc(md, [sx * (hw + 0.0015), y, z], [1, 0, 0], 0.019, 0.003, [0.12, 0.12, 0.13], [0.0, 0.5], 14);
  ring(md, [0, hd + 0.05, L - 0.03], [0, 0, 1], 0.012, 0.0028, ST.c, ST.mr, 10, 4);
  member(md, [0, -hd - 0.004, L - 0.10], [0, -hd - 0.004, L - 0.04], 0.012, 0.007, ST.c, ST.mr, 8);
  ring(md, [0, -hd - 0.018, L - 0.07], [1, 0, 0], 0.010, 0.0025, ST.c, ST.mr, 10, 4);
  return md;
}
