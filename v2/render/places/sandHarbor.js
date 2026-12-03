// Sand Harbor's boulders (the Sand Harbor birthplace's signature): rounded granite blocks piled at the water on Sand Point, standing
// in the clear shallows off it, down its north face into Divers Cove and on the boulder islet north of the boat ramp. Each is a
// once-subdivided icosahedron (80 triangles, smooth-shaded), its corners pushed in and out by a hash (the blocks' weathered lumps),
// squashed a little and flattened underneath, in the park's pale grey-buff granite (the photos: pale grey-white in the sun, warm
// buff to orange-tan where the water has stained it). The places come from tools/v2-sandharbor-boulders.mjs (sandHarborBoulders.js).
// Drawn by render/landmarks.js's own pipeline (kind 5: the stone, two tones mixed by its noise), no new pipeline. Its own chunk:
// main.js imports it only for a start on Sand Harbor's level (v2/terrain/region.js levelKeyOfBirth: 'sand-harbor').
// Pure: no DOM, no GPU, no Math.random.
//   SAND_HARBOR                 the level it belongs to, the shape's numbers
//   sandHarborFor(levelKey)     → SAND_HARBOR on its own level, else null
//   boulderMesh(b)              → { pos, nrm, idx } of one boulder ([x, y, z, r, yaw, tone, cluster])
//   sandHarborParts()           → { parts: [{ who, kind, a, b, rough, pos, nrm, idx }], stats: { boulders, triangles } }
import { BOULDERS } from './sandHarborBoulders.js';
import { cellHash } from '../../forest/scatter.js';

export const SAND_HARBOR = Object.freeze({
  level: 'sand-harbor',   // the region whose detail level carries them (the region table's sand-harbor row: terrain/sandharbor)
  squash: 0.78,           // their height to their width
  jitter: 0.16,           // each corner in or out by up to this share of the radius
  flat: 0.55,             // the underside cut at this share of the radius below the centre (they sit, not balance)
});
export const sandHarborFor = (levelKey, S = SAND_HARBOR) => (levelKey === S.level ? S : null);

// the palette (sRGB): the granite's two tones (pale grey-white, warm buff), and the water-stained one the low blocks wear
const PAL = Object.freeze({ pale: 0x8e877c, buff: 0x88796a, stained: 0x7a5d43, grain: 0x6a6157 });   // warm tan-grey granite, rust-stained low (a step under the sunlit read: lit from above at noon a paler stone read white, as foam)
const KIND_STONE = 5;   // render/landmarks.js: the tea house's stone kind

// the unit icosahedron, once subdivided (42 corners, 80 faces), counter-clockwise from outside
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => { const l = Math.hypot(...p); return p.map((c) => c / l); });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = new Map();
  const m = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (mid.has(k)) return mid.get(k); const p = v[a].map((c, i) => (c + v[b][i]) / 2), l = Math.hypot(...p); v.push(p.map((c) => c / l)); mid.set(k, v.length - 1); return v.length - 1; };
  for (let k = 0; k < 1; k++) f = f.flatMap(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  return Object.freeze({ v: Object.freeze(v.map(Object.freeze)), f: Object.freeze(f.map(Object.freeze)) });
})();

export function boulderMesh(b, S = SAND_HARBOR) {
  const [x, y, z, r, yaw, , cl] = b, seed = Math.round(x * 7 + z * 13);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  // the corners: pushed by a hash (one per corner and boulder), squashed, the underside flattened
  const P = ICO.v.map((p, i) => {
    const k = 1 + S.jitter * (2 * cellHash(seed, i, 71 + cl) - 1);
    let px = p[0] * k, py = p[1] * k * S.squash, pz = p[2] * k;
    py = Math.max(py, -S.flat);
    return [x + r * (px * cy - pz * sy), y + r * py, z + r * (px * sy + pz * cy)];
  });
  // smooth-shaded (each corner's normal the mean of its faces'): the blocks read rounded, weathered, not cut (flat faces read as dice)
  const NV = P.map(() => [0, 0, 0]);
  for (const [a, bb, c] of ICO.f) {
    const A = P[a], B = P[bb], C = P[c], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const q of [a, bb, c]) { NV[q][0] += n[0]; NV[q][1] += n[1]; NV[q][2] += n[2]; }
  }
  const pos = [], nrm = [], idx = [];
  for (let q = 0; q < P.length; q++) { const l = Math.hypot(...NV[q]) || 1; pos.push(+P[q][0].toFixed(3), +P[q][1].toFixed(3), +P[q][2].toFixed(3)); nrm.push(...NV[q].map((v) => +(v / l).toFixed(4))); }
  for (const f of ICO.f) idx.push(...f);
  return { pos, nrm, idx };
}

export function sandHarborParts({ boulders = BOULDERS } = {}) {
  // three parts by tone (one draw range each in the landmarks' pipeline): the pale, the buff and the water-stained low blocks
  const parts = [
    { who: 'sandHarbor', kind: KIND_STONE, a: PAL.pale, b: PAL.grain, rough: 0.9, pos: [], nrm: [], idx: [] },
    { who: 'sandHarbor', kind: KIND_STONE, a: PAL.buff, b: PAL.grain, rough: 0.9, pos: [], nrm: [], idx: [] },
    { who: 'sandHarbor', kind: KIND_STONE, a: PAL.stained, b: PAL.buff, rough: 0.85, pos: [], nrm: [], idx: [] },
  ];
  let tris = 0;
  for (const b of boulders) {
    const m = boulderMesh(b), wet = b[1] + b[3] * 0.4 < 0.3;   // a block whose shoulders sit at the water: the stain
    const p = parts[wet ? 2 : b[5] < 0.55 ? 0 : 1], base = p.pos.length / 3;
    p.pos.push(...m.pos); p.nrm.push(...m.nrm); for (const i of m.idx) p.idx.push(base + i);
    tris += m.idx.length / 3;
  }
  return { parts: parts.filter((p) => p.idx.length), stats: { boulders: boulders.length, triangles: tris } };
}
