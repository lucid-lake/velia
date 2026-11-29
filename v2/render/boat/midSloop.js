// The middle sailboat (the level of detail's mid band, regatta/lod.js; 2026-11-28): the near boat's silhouette at about 1,100
// triangles. Pure: node tests build it and measure it against the full boat.
//   the hull and deck   the Blender build's own lines (hullShape.js: the sheer, the plan, the superellipse bilge, the raked transom,
//                       the cambered deck with its trunk and well) on 21 stations, 6 rows a side and 5 deck columns, smooth normals
//   the cockpit         what reads of v1's cockpit model at that size: the dodger's canvas roof, the well's teak and cushions in
//                       one tone (v1's cockpit.glb, its dodger's profile)
//   the spars           the mast (its section from v1's spars.js), the two spreaders, the masthead, and the boom with its lazy bag
//                       in its own frame (it swings about the gooseneck with the boat's boom angle, as render/boat.js Mboom)
//   the sails           rig.js mainPoint and jibPoint (the near boat's surfaces: the camber, the twist, the shrouds they bear on) on
//                       MID_GRID, filled on the CPU at the near boat's quantised trim (sailDescInto, the same rounding: the two models
//                       agree whenever she changes band); each boat's nodes live in a storage block (render/raceProps.js)
// Dropped against the near boat: the cloth's seams, tapes and flutter, the lines, wires and winches, the fittings, the cockpit's
// furniture, the keel and rudder (under the water: never drawn), the shadow.
// The vertex format is render/raceProps.js's (position, normal, slot, part); the parts here are the props' 5 (fixed, in the HULL
// frame: x starboard, y up from the waterline, z aft), 6 (the boom, in its frame from the gooseneck) and 7 (a sail node: position.x
// its index in the boat's block, y and z its u and v on the sail).
import { DEFAULT_DIMS } from '../../../src/sim/boat/dims.js';
import { solveRig, sparsFor } from '../../../src/boat/spars.js';
import { hullShape, toHull } from './hullShape.js';
import { sailGrid, fillSail, mainPoint, jibPoint } from './mesh.js';

export const MID_GRID = Object.freeze({ main: Object.freeze([6, 12]), jib: Object.freeze([5, 10]) });   // (chord, height) cells
export const MID_NODES = Object.freeze({ main: (MID_GRID.main[0] + 1) * (MID_GRID.main[1] + 1), jib: (MID_GRID.jib[0] + 1) * (MID_GRID.jib[1] + 1) });
export const MID_NODE_N = MID_NODES.main + MID_NODES.jib;   // a boat's nodes (two vec4 each: position + chord metres, normal + luff metres)
export const MID_PART = Object.freeze({ fixed: 5, boom: 6, node: 7 });
export const MID_SLOT = Object.freeze({ hull: 0, cloth: 1, spar: 2, deck: 4, canvas: 6, glass: 7, cockpit: 8 });
const VF = 8;

// the near boat's sail descriptors at her quantised trim (render/boat.js rivalSailKey's steps: boom and clew 0.02 rad, fill and draft
// 0.1): both models fill from these, so the middle boat's sails are the near boat's
export function sailDescInto(p, dm, dj) {
  dm.boomRad = Math.round((p.boomAngle ?? 0) / 0.02) * 0.02; dm.fill = Math.round((p.mainFill ?? 1) * 10) / 10; dm.draft = Math.round((p.mainDraft ?? 1) * 10) / 10;
  dj.sheetRad = Math.round((p.jibAngle ?? 0) / 0.02) * 0.02; dj.fill = Math.round((p.jibFill ?? 1) * 10) / 10; dj.draft = Math.round((p.jibDraft ?? 1) * 10) / 10; dj.backed = p.jibBacked ? 1 : 0;
  return dm;
}
// the quantised trim as one number (a frame's comparison allocates nothing): a sail refills only when it moves
export function rivalSailKey(p) {
  const q = (v, d, k) => Math.round((v ?? d) / k) + 512;
  return ((((((q(p.boomAngle, 0, 0.02) * 1024 + q(p.jibAngle, 0, 0.02)) * 32 + q(p.mainFill, 1, 0.1)) * 32 + q(p.jibFill, 1, 0.1)) * 32 + q(p.mainDraft, 1, 0.1)) * 32 + q(p.jibDraft, 1, 0.1)) * 2) + (p.jibBacked ? 1 : 0);
}
export const sailDescs = () => ({ main: { boomRad: 0, fill: 1, draft: 1, reef: 0 }, jib: { sheetRad: 0, fill: 1, draft: 1, furl: 0, backed: 0 } });

// the geometry: { verts (Float32Array, VF floats a vertex), triangles, parts: { hull, deck, spars, boom, sails }, pin, step }
export function buildMidSloop(dims = DEFAULT_DIMS) {
  const S = hullShape(dims), P = S.P, { HULL } = dims;
  const v = [], parts = {};
  let tris = 0;
  const push = (p, n, slot, part) => { v.push(p[0], p[1], p[2], n[0], n[1], n[2], slot, part); };
  const tri = (a, b, c, slot, part, na = null, nb = null, nc = null) => {
    let fn = null;
    if (!na) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...fn) || 1; fn = fn.map((x) => x / l); }
    push(a, na ?? fn, slot, part); push(b, nb ?? fn, slot, part); push(c, nc ?? fn, slot, part); tris++;
  };
  // a grid of points (rows × columns, HULL frame) as smooth-shaded quads; mirror: the port twin (x negated)
  const grid = (G, slot, part, mirror = true, slotAt = null) => {
    const R = G.length, C = G[0].length, N = G.map((row) => row.map(() => [0, 0, 0]));
    for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) {
      const a = G[i][j], b = G[i][j + 1], c = G[i + 1][j + 1], d = G[i + 1][j];
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const [ii, jj] of [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]) { N[ii][jj][0] += n[0]; N[ii][jj][1] += n[1]; N[ii][jj][2] += n[2]; }
    }
    for (const row of N) for (const n of row) { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
    for (const s of mirror ? [1, -1] : [1]) {
      const X = (p) => [s * p[0], p[1], p[2]];
      for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) {
        const a = X(G[i][j]), b = X(G[i][j + 1]), c = X(G[i + 1][j + 1]), d = X(G[i + 1][j]);
        const na = X(N[i][j]), nb = X(N[i][j + 1]), nc = X(N[i + 1][j + 1]), nd = X(N[i + 1][j]);
        const sl = slotAt ? slotAt(i, j) : slot;
        tri(a, b, c, sl, part, na, nb, nc); tri(a, c, d, sl, part, na, nc, nd);
      }
    }
  };
  // --- the hull: the script's stations thinned (cosine-spaced, plus the trunk's and the well's ends), its own section maths on 7 rows
  const ys = new Set([P.yTransom, P.yStem, P.cockpit[0], P.cockpit[1], P.cockpit[1] + P.aftFaceRun, P.trunkFront, P.trunk[1]]);
  for (let i = 0; i < 14; i++) { const t = i / 13; ys.add(P.yTransom + (P.yStem - P.yTransom) * (0.5 - 0.5 * Math.cos(Math.PI * t))); }
  const st = [...ys].sort((a, b) => a - b).filter((y, i, a) => i === 0 || y - a[i - 1] > 0.05);
  const UP = [0.12, 0.45, 0.8, 1.0];   // fractions of the sheer height over the waterline (the flare's rows)
  const section = (y) => {
    const zb = S.keel(y), zs = S.sheer(y), bs = S.halfBeamSheer(y), bw = S.halfBeamWl(y), sn = P.bilgeN;
    if (zb < 0 && bw > 0.01) {
      const pts = [0, 0.55, 1].map((f) => { const th = f * Math.PI / 2; return [bw * Math.sin(th) ** (2 / sn), zb * Math.cos(th) ** (2 / sn)]; });
      for (const f of UP) { const z = f * zs; pts.push([bw + (bs - bw) * (Math.max(z, 0) / zs) ** 0.7, z]); }
      return pts;
    }
    return [0, 0.08, 0.2, 0.4, 0.62, 0.84, 1].map((t) => { const z = zb + (zs - zb) * t, c = (1 - t) ** (sn / 2), th = Math.acos(Math.min(1, c)); return [bs * Math.sin(th) ** (2 / sn), z]; });
  };
  const hullG = st.map((y) => section(y).map(([x, z]) => toHull([x, S.raked(y, z), z])));
  const t0 = tris; grid(hullG, MID_SLOT.hull, MID_PART.fixed); parts.hull = tris - t0;
  // the deck: the same stations, 6 columns across the half-beam (the trunk's sides, the well's wall, the sheer)
  const COLS = [0, 0.2, 0.42, 0.57, 0.8, 1.0];
  const deckG = st.map((y) => COLS.map((s) => toHull([s * S.halfBeamSheer(y), S.raked(y, S.deck(y, s)), S.deck(y, s)])));
  // the well (its sole and seats, the teak and the cushions) in one tone: the deck's quads aft of the trunk inside the well's walls
  const inWell = (i, j) => { const y = 0.5 * (st[i] + st[i + 1]), sc = 0.5 * (COLS[j] + COLS[j + 1]); return y < P.cockpit[1] && sc < (y < P.cockpitT ? P.wellAft : P.wellFwd) + P.wellWall; };
  const t1 = tris; grid(deckG, MID_SLOT.deck, MID_PART.fixed, true, (i, j) => (inWell(i, j) ? MID_SLOT.cockpit : MID_SLOT.deck));
  // the transom: its loop (the hull up the side, the deck across, down the other side) fanned from the centre
  {
    const h = hullG[0], d = deckG[0], loop = [...h, ...d.slice(0, -1).reverse(), ...d.slice(1).map((p) => [-p[0], p[1], p[2]]), ...h.slice(1).reverse().map((p) => [-p[0], p[1], p[2]])];
    const c = loop.reduce((a, p) => [a[0] + p[0] / loop.length, a[1] + p[1] / loop.length, a[2] + p[2] / loop.length], [0, 0, 0]);
    for (let k = 0; k < loop.length; k++) tri(c, loop[(k + 1) % loop.length], loop[k], MID_SLOT.hull, MID_PART.fixed);
  }
  parts.deck = tris - t1;
  // the cockpit (v1's cockpit.glb, HULL frame): the dodger over the companionway, its canvas roof (the model's profile: x ±0.87 at
  // 2.2 m, its top 2.29-2.31 m, z 0.63-1.38); its clear and smoked panels read as the scene behind them at this size, so none
  const t5 = tris;
  {
    const prof = [[0.63, 2.2], [0.82, 2.26], [1.0, 2.29], [1.38, 2.31]];   // (z aft, the top's height)
    const G = prof.map(([z, y]) => [[-0.95, 2.12, z], [-0.5, y - 0.02, z], [0, y, z], [0.5, y - 0.02, z], [0.95, 2.12, z]]);
    grid(G, MID_SLOT.canvas, MID_PART.fixed, false);
  }
  parts.cockpit = tris - t5;
  // --- the spars (the RIG frame: the mast step, HULL mastStepY / mastStepZ, is its origin)
  const rig = solveRig(sparsFor(dims)), R = rig.S;
  const step = [0, HULL.mastStepY, HULL.mastStepZ];
  const t2 = tris;
  const prism = (y0, y1, hx, hz, k, at = step) => {   // an elliptical prism of k sides about the y axis
    const ring = (y) => Array.from({ length: k }, (_, i) => { const a = (i / k) * 2 * Math.PI; return [at[0] + Math.cos(a) * hx, at[1] + y, at[2] + Math.sin(a) * hz]; });
    const A = ring(y0), B = ring(y1);
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k, a = (i / k) * 2 * Math.PI, b = (j / k) * 2 * Math.PI, na = [Math.cos(a), 0, Math.sin(a)], nb = [Math.cos(b), 0, Math.sin(b)];
      tri(A[i], A[j], B[j], MID_SLOT.spar, MID_PART.fixed, na, nb, nb); tri(A[i], B[j], B[i], MID_SLOT.spar, MID_PART.fixed, na, nb, na);
    }
    const top = [at[0], at[1] + y1, at[2]]; for (let i = 0; i < k; i++) tri(top, B[i], B[(i + 1) % k], MID_SLOT.spar, MID_PART.fixed);
  };
  const box = (c, s, slot, part) => {
    const [x0, x1, y0, y1, z0, z1] = [c[0] - s[0] / 2, c[0] + s[0] / 2, c[1] - s[1] / 2, c[1] + s[1] / 2, c[2] - s[2] / 2, c[2] + s[2] / 2];
    const q = (a, b, cc, d) => { tri(a, b, cc, slot, part); tri(a, cc, d, slot, part); };
    q([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    q([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
  };
  prism(0, R.mastTop, 0.08, 0.05, 6);
  box([step[0], step[1] + R.mastTop + 0.2, step[2]], [0.06, 0.4, 0.06], MID_SLOT.spar, MID_PART.fixed);   // the masthead's fittings and vane post
  for (const sp of R.spreaders) box([step[0], step[1] + sp.y, step[2]], [2 * sp.len, 0.035, 0.05], MID_SLOT.spar, MID_PART.fixed);
  parts.spars = tris - t2;
  // the boom, in its own frame (the gooseneck pin at its origin, along +z aft; render/boat.js Mboom = Mrig · T(pin) · Ry(boom))
  const t3 = tris;
  box([0, 0, R.boom.length / 2 - 0.02], [R.boom.width, R.boom.depth, R.boom.length + 0.04], MID_SLOT.spar, MID_PART.boom);
  // the lazy bag (src/boat/spars-detail.js BAG: from 0.18 m to 0.25 m short of the end, up to 0.30 m over the boom and 0.19 m a side)
  { const z0 = 0.18, z1 = R.boom.length - 0.25, zm = 0.35; for (const [za, zb, h] of [[z0, z0 + zm, 0.12], [z0 + zm, z1 - zm, 0.2], [z1 - zm, z1, 0.12]]) box([0, R.boom.depth / 2 + h / 2, (za + zb) / 2], [0.24, h, zb - za], MID_SLOT.canvas, MID_PART.boom); }
  parts.boom = tris - t3;
  // --- the sails' template: two grids of node indices (the boat's own positions come from her block)
  const t4 = tris;
  let base = 0;
  for (const [nu, nv] of [MID_GRID.main, MID_GRID.jib]) {
    const node = (i, j) => [base + j * (nu + 1) + i, i / nu, j / nv];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1);
      for (const p of [a, b, d, a, d, c]) push(p, [0, 0, 0], MID_SLOT.cloth, MID_PART.node);
      tris += 2;
    }
    base += (nu + 1) * (nv + 1);
  }
  parts.sails = tris - t4;
  return { verts: new Float32Array(v), triangles: tris, parts, pin: [0, R.gooseneck, R.goosenZ], step };
}

// a boat's sail nodes into out (MID_NODE_N × 8 floats from o: position, chord metres; normal, luff metres), at the descriptors'
// trim; scratch: the two grids (midScratch), reused
export const midScratch = () => ({ main: sailGrid(...MID_GRID.main), jib: sailGrid(...MID_GRID.jib), desc: sailDescs() });
export function fillMidSails(out, o, desc, scratch) {
  let k = o;
  for (const [g, fn, d] of [[scratch.main, mainPoint, desc.main], [scratch.jib, jibPoint, desc.jib]]) {
    fillSail(g, fn, d);
    for (let i = 0; i < g.n; i++) {
      out[k] = g.position[3 * i]; out[k + 1] = g.position[3 * i + 1]; out[k + 2] = g.position[3 * i + 2]; out[k + 3] = g.metric[2 * i];
      out[k + 4] = g.normal[3 * i]; out[k + 5] = g.normal[3 * i + 1]; out[k + 6] = g.normal[3 * i + 2]; out[k + 7] = g.metric[2 * i + 1];
      k += 8;
    }
  }
  return k;
}
export { VF as MID_VF };
