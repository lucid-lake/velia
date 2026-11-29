// The middle sailboat (render/boat/midSloop.js; 2026-11-28): the near boat's silhouette at about 1,100 triangles. No browser: both
// boats are posed alike (the full one through render/boat.js's matrices, the middle one as render/raceProps.js's shader poses it) and
// rasterised at the switch's size; their outlines must agree within a bound that a mis-posed boat fails. Her sails are the near boat's
// surfaces at the same quantised trim, node for node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHull, buildRigParts, sailGrid, fillSail, mainPoint, jibPoint, SAIL_GRIDS } from '../render/boat/mesh.js';
import { buildMidSloop, midScratch, fillMidSails, sailDescInto, sailDescs, rivalSailKey, MID_NODE_N, MID_NODES, MID_GRID, MID_PART } from '../render/boat/midSloop.js';
import { buildPropMeshes } from '../render/raceProps.js';
import { multiply, mat4 } from '../engine/math.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import { LOD_PX, BOAT_H_M } from '../regatta/lod.js';
import { readFileSync } from 'node:fs';
import { parseGlb, sceneNodes, meshPrimitives } from '../engine/gltf.js';

const H = DEFAULT_DIMS.HULL;
// render/boat.js's own matrices (rotY, rotX, rotZ, translate as it defines them; column-major)
const ident = (m) => { m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; return m; };
const rotY = (m, a) => { ident(m); const c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
const rotX = (m, a) => { ident(m); const c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const rotZ = (m, a) => { ident(m); const c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const trans = (m, x, y, z) => { ident(m); m[12] = x; m[13] = y; m[14] = z; return m; };
const app = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
function nearMatrices(p) {   // render/boat.js updateRivals: Mroot, Mrig, Mboom
  const A = mat4(), B = mat4(), C = mat4(), D = mat4(), root = mat4(), rig = mat4(), boom = mat4(), rp = buildRigParts(DEFAULT_DIMS).rig.S;
  trans(A, 0, 0, 0); rotY(B, -p.heading); multiply(C, A, B); rotX(A, p.pitch); multiply(D, C, A); rotZ(B, -p.heel); multiply(root, D, B);
  trans(A, 0, H.mastStepY, H.mastStepZ); multiply(rig, root, A);
  trans(A, 0, rp.gooseneck, rp.goosenZ); multiply(C, rig, A); rotY(B, p.boomAngle); multiply(boom, C, B);
  return { root, rig, boom };
}
// render/raceProps.js's middle-boat pose (its WGSL hullPose, the boom about the gooseneck, a node from the block), in JS
function hullPose(p, P) {
  const ch = Math.cos(P.heel), sh = Math.sin(P.heel), cp = Math.cos(P.pitch), sp = Math.sin(P.pitch), cy = Math.cos(P.heading), sy = Math.sin(P.heading);
  const q = [p[0] * ch + p[1] * sh, -p[0] * sh + p[1] * ch, p[2]], r = [q[0], q[1] * cp - q[2] * sp, q[1] * sp + q[2] * cp];
  return [r[0] * cy - r[2] * sy, r[1], r[0] * sy + r[2] * cy];
}
const RIG = buildRigParts(DEFAULT_DIMS), HULLM = buildHull(DEFAULT_DIMS, { foils: false }), MID = buildMidSloop(DEFAULT_DIMS);
// the near boat's dodger (v1's cockpit model, in the HULL frame; its canvas and trim: the clear and smoked panels read as the scene behind): it stands over the deck, so it is part of her outline
const DODGER = (() => {
  const g = parseGlb(readFileSync(new URL('../../models/boat/cockpit.glb', import.meta.url)).buffer), pos = [], index = [];
  for (const n of sceneNodes(g)) {
    if (n.mesh == null || !/^dodger(_trim)?$/.test(n.name)) continue;
    for (const p of meshPrimitives(g, n.mesh)) {
      const P = p.attributes.POSITION.array ?? p.attributes.POSITION.data ?? p.attributes.POSITION, b = pos.length / 3, I = p.indices.array ?? p.indices.data ?? p.indices;
      for (let i = 0; i < P.length; i += 3) pos.push(...app(n.world, [P[i], P[i + 1], P[i + 2]]));
      for (let i = 0; i < I.length; i++) index.push(b + I[i]);
    }
  }
  return { position: pos, index };
})();
function fullTris(P) {
  const { root, rig, boom } = nearMatrices(P), T = [];
  const add = (m, M) => { for (let i = 0; i < m.index.length; i += 3) T.push([0, 1, 2].map((j) => { const k = m.index[i + j]; return app(M, [m.position[3 * k], m.position[3 * k + 1], m.position[3 * k + 2]]); })); };
  add(HULLM, root); add(DODGER, root); add(RIG.mast, rig); add(RIG.boom, boom);
  const d = sailDescs(); sailDescInto(P, d.main, d.jib);
  for (const [nm, fn, ds] of [['main', mainPoint, d.main], ['jib', jibPoint, d.jib]]) { const g = sailGrid(...SAIL_GRIDS[nm]); fillSail(g, fn, ds); add({ position: g.position, index: g.index }, rig); }
  return T;
}
function midTris(P, flipHeel = false) {
  const d = sailDescs(); sailDescInto(P, d.main, d.jib);
  const SN = new Float32Array(MID_NODE_N * 8); fillMidSails(SN, 0, d, midScratch());
  const V = MID.verts, PP = flipHeel ? { ...P, heel: -P.heel } : P, T = [];
  const at = (o) => {
    const part = V[o + 7]; let p = [V[o], V[o + 1], V[o + 2]];
    if (part === MID_PART.boom) { const c = Math.cos(P.boomAngle), s = Math.sin(P.boomAngle); p = [c * p[0] + s * p[2] + MID.pin[0] + MID.step[0], p[1] + MID.pin[1] + MID.step[1], -s * p[0] + c * p[2] + MID.pin[2] + MID.step[2]]; }
    else if (part === MID_PART.node) { const k = Math.round(p[0]) * 8; p = [SN[k] + MID.step[0], SN[k + 1] + MID.step[1], SN[k + 2] + MID.step[2]]; }
    return hullPose(p, PP);
  };
  for (let o = 0; o < V.length; o += 24) T.push([at(o), at(o + 8), at(o + 16)]);
  return T;
}
// an orthographic view along a horizontal direction, px for the boat's height, 4 × 4 samples a pixel (the screen's antialiasing: a
// spar under a pixel wide covers part of one); what is under the water (y < 0) is not drawn. → each pixel's coverage, 0-1
const SS = 4;
function raster(T, view, px, W0 = 180, H0 = 140) {
  const W = W0 * SS, Hh = H0 * SS, m = new Uint8Array(W * Hh), ax = Math.cos(view), az = Math.sin(view), k = px * SS / BOAT_H_M;
  const proj = (p) => [W / 2 + (-p[0] * az + p[2] * ax) * k, Hh - 8 - p[1] * k];
  const clip = (t) => { const out = []; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (a[1] >= 0) out.push(a); if ((a[1] >= 0) !== (b[1] >= 0)) { const f = a[1] / (a[1] - b[1]); out.push([a[0] + (b[0] - a[0]) * f, 0, a[2] + (b[2] - a[2]) * f]); } } return out; };
  const e = (P, Q, x, y) => (Q[0] - P[0]) * (y - P[1]) - (Q[1] - P[1]) * (x - P[0]);
  for (const t of T) {
    const poly = clip(t);
    for (let q = 1; q + 1 < poly.length; q++) {
      const A = proj(poly[0]), B = proj(poly[q]), C = proj(poly[q + 1]);
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(Hh - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const w0 = e(A, B, x + 0.5, y + 0.5), w1 = e(B, C, x + 0.5, y + 0.5), w2 = e(C, A, x + 0.5, y + 0.5); if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) m[y * W + x] = 1; }
    }
  }
  const c = new Float32Array(W0 * H0);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) c[((y / SS) | 0) * W0 + ((x / SS) | 0)] += 1 / (SS * SS);
  return c;
}
// the pixels the two differ by (Σ|a − b| of the coverage), as a share of the boat's own size on the screen (her largest outline's
// coverage: a bow-on view has a small outline, so a share of its own would weigh a few pixels of the dodger's frame as much as a sail)
const diffPx = (a, b) => { let x = 0; for (let i = 0; i < a.length; i++) x += Math.abs(a[i] - b[i]); return x; };
const areaPx = (a) => a.reduce((s, v) => s + v, 0);
const POSES = [
  { heading: 0.9, heel: 0.14, pitch: 0.02, boomAngle: 0.42, jibAngle: 0.3 },     // a reach on starboard, heeled
  { heading: -2.2, heel: -0.22, pitch: -0.03, boomAngle: -0.15, jibAngle: -0.12 },   // close-hauled on port, heeled hard
  { heading: 2.6, heel: 0.02, pitch: 0.0, boomAngle: 1.2, jibAngle: 0.9, jibBacked: 0 },   // running, the boom out
];
const BOUND = 0.04;   // the pixels the two may differ by at the switch's size, a share of the boat's broadside outline

test('the middle boat\'s outline is the near boat\'s at the switch\'s size: every pose and view within 5 % (heel, pitch, heading, boom, jib)', () => {
  const worst = [];
  for (const P of POSES) {
    const full = fullTris(P), mid = midTris(P), views = [0, 0.8, 1.6, 2.6, 4.0], R = views.map((v) => [raster(full, v, LOD_PX.nearIn), raster(mid, v, LOD_PX.nearIn)]);
    const size = Math.max(...R.map(([a]) => areaPx(a)));   // her broadside outline (the largest of the views)
    for (const [a, b] of R) worst.push(diffPx(a, b) / size);
  }
  const w = Math.max(...worst);
  console.log(`outline differences, % of her size: ${worst.map((x) => (100 * x).toFixed(1)).join(" ")}`);
  assert.ok(w <= BOUND, `the worst outline difference ${(100 * w).toFixed(1)} % of her size (bound ${100 * BOUND} %; all: ${worst.map((x) => (100 * x).toFixed(1)).join(' ')})`);
  // the test can fail: the same boat heeled the wrong way is outside the bound
  const P = POSES[1], size = Math.max(...[0, 0.8, 1.6, 2.6, 4.0].map((v) => areaPx(raster(fullTris(P), v, LOD_PX.nearIn))));
  const bad = Math.max(...[0.8, 1.6].map((v) => diffPx(raster(fullTris(P), v, LOD_PX.nearIn), raster(midTris(P, true), v, LOD_PX.nearIn)) / size));
  console.log(`a wrong heel: ${(100 * bad).toFixed(1)} %`);
  assert.ok(bad > BOUND * 2, `a wrong heel shows (${(100 * bad).toFixed(1)} %)`);
});

test('her sails are the near boat\'s surfaces at the same quantised trim, node for node; a trim under the step refills nothing', () => {
  const P = { boomAngle: 0.413, jibAngle: 0.297, mainFill: 0.96, jibFill: 1, mainDraft: 1.04, jibDraft: 0.98 };
  const d = sailDescs(); sailDescInto(P, d.main, d.jib);
  const SN = new Float32Array(MID_NODE_N * 8); fillMidSails(SN, 0, d, midScratch());
  let worst = 0, k = 0;
  for (const [[nu, nv], fn, ds] of [[MID_GRID.main, mainPoint, d.main], [MID_GRID.jib, jibPoint, d.jib]]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    const q = fn(i / nu, j / nv, ds, null, [0, 0, 0]);
    worst = Math.max(worst, Math.hypot(SN[8 * k] - q[0], SN[8 * k + 1] - q[1], SN[8 * k + 2] - q[2]));
  }
  assert.equal(k, MID_NODES.main + MID_NODES.jib);
  assert.ok(worst < 1e-5, `each node on the near boat's surface (${worst.toExponential(1)} m)`);
  assert.equal(rivalSailKey(P), rivalSailKey({ ...P, boomAngle: 0.415 }), 'the same step: the same key (no refill)');
  assert.notEqual(rivalSailKey(P), rivalSailKey({ ...P, boomAngle: 0.45 }));
});

test('the budget: 1,000-2,000 triangles, a fraction of the near boat\'s; the far silhouette stays the cheapest', () => {
  assert.ok(MID.triangles >= 1000 && MID.triangles <= 2000, `${MID.triangles} triangles`);
  assert.ok(MID.verts.every(Number.isFinite));
  const M = buildPropMeshes();
  assert.equal(M.sloop.length / 8 / 3, MID.triangles, 'the props\' mid run is the middle boat');
  assert.ok(M.far.length / 8 / 3 <= 16);
  const near = HULLM.triangles + RIG.mast.triangles + RIG.boom.triangles + SAIL_GRIDS.main[0] * SAIL_GRIDS.main[1] * 2 + SAIL_GRIDS.jib[0] * SAIL_GRIDS.jib[1] * 2;
  assert.ok(MID.triangles * 10 < near, `under a tenth of the near boat's procedural parts alone (${near}; her v1 models add 30 k more)`);
});
