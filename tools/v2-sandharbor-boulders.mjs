// Sand Harbor's boulder piles (the east shore's signature: rounded granite blocks of 1-4 m piled at the water on Sand Point,
// standing in the clear shallows off it, down its north face into Divers Cove and on the boulder islet north of the boat ramp), placed
// on the shipped 4 m level (terrain/sandharbor) and written as a data module for render/places/sandHarbor.js. Where they stand:
// OpenStreetMap's bare rock and the point's knoll (© OpenStreetMap contributors, ODbL), the photos' piles (research: the park's
// public photos). Deterministic: u32 hashes, no Math.random.
//   node tools/v2-sandharbor-boulders.mjs [--check]
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { regionDepth } from './birthplace-check.mjs';
import { cellHash } from '../v2/forest/scatter.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'v2/render/places/sandHarborBoulders.js');
const R = await regionDepth({ id: 'sand-harbor', dir: 'sandharbor', full: 'sandharbor.json', phone: 'sandharbor-phone.json', photo: 'photo/manifest.json' });
const H = (x, z) => -R.depthAt(x, z);

// the clusters (world m): a centre, an ellipse's half axes and turn, the count, the radius range, the height band they keep
// (a boulder stands where the ground lies between lo and hi m over the lake: the waterline's rocks, the shallows' blocks)
const CLUSTERS = [
  // Sand Point's granite lake face, its whole length (the NAIP aerial, 2022, 0.6 m: a pale boulder edge from the north face to the tip
  // where the main beach starts), the pile at the water
  // (mound: the opening view's heap, the photos' pile stacked 3-5 m over the water: a block's seat lifted toward the heap's
  // middle, a bigger block under each lifted one, so the heap is solid granite, not a row on the sand)
  { id: 'point-west', at: [14365, -27075], ax: [22, 45], yaw: 0.33, n: 56, r: [2.0, 7.0], lo: -2.5, hi: 4.5, mound: { at: [14361, -27078], rad: 22, h: 4.6 } },
  { id: 'west-reef', at: [14336, -27072], ax: [16, 44], yaw: 0.3, n: 34, r: [1.0, 3.4], lo: -3.6, hi: -0.3 }, // the pile running on under the water, on the aerial's pale shelf
  { id: 'point-southwest', at: [14395, -26975], ax: [22, 60], yaw: 0.5, n: 36, r: [0.8, 4.0], lo: -2.5, hi: 4.0 },
  { id: 'point-tip', at: [14440, -26915], ax: [25, 18], yaw: 0.0, n: 18, r: [1.0, 4.5], lo: -2.5, hi: 3.0 },
  { id: 'point-north', at: [14460, -27145], ax: [70, 16], yaw: 0.0, n: 30, r: [1.2, 4.2], lo: -3.0, hi: 4.0 },      // its north face, down into Divers Cove
  { id: 'point-shallows', at: [14360, -27060], ax: [30, 90], yaw: 0.3, n: 14, r: [0.6, 2.4], lo: -3.2, hi: -0.6 }, // the blocks standing in the turquoise off it
  { id: 'islet', at: [14525, -27791], ax: [18, 42], yaw: 0.2, n: 18, r: [2.0, 5.0], lo: -10.0, hi: 8.0, floor: -0.8 },   // the boulder islet north of the ramp (OSM bare rock, "islet": above the water)
  // on the aerial the rocky finger between Divers Cove and the ramp's beach (OSM bare rock at its root) and the blocks scattered through
  // the north bay stand at the surface, where the level's filled bed lies 6-9 m down: they stand on a hidden pile (floor: the seat
  // never under it); the dark boulder shelf south-west of the point lies under the water
  // Sand Point's knoll (the aerial: a granite outcrop under its pines, the stage's open sand on its east side): big blocks sunk half
  // into its 3-14 m crown, kept 30 m off the stage's seating (OSM's theatre); the trees stand among them
  { id: 'knoll-outcrop', at: [14440, -27088], ax: [42, 48], yaw: 0.2, n: 46, r: [1.8, 5.5], lo: 3.0, hi: 14.5, sink: 0.5, avoid: [14467, -27063, 30] },
  { id: 'mid-headland', at: [14497, -27305], ax: [24, 75], yaw: 0.16, n: 44, r: [1.4, 5.0], lo: -9.0, hi: 4.0, floor: -1.6 },
  { id: 'north-bay', at: [14580, -27440], ax: [55, 30], yaw: 0.2, n: 10, r: [1.0, 2.6], lo: -10.0, hi: -1.0, floor: -1.2 },
  { id: 'sw-shelf', at: [14370, -26935], ax: [45, 30], yaw: -0.4, n: 16, r: [0.9, 2.4], lo: -7.5, hi: -1.5 },
];

const out = [];
for (const [ci, C] of CLUSTERS.entries()) {
  let made = 0;
  for (let k = 0; made < C.n && k < C.n * 40; k++) {
    const u = cellHash(ci, k, 61), v = cellHash(ci, k, 62), a = u * Math.PI * 2, rr = Math.sqrt(v);
    const lx = Math.cos(a) * rr * C.ax[0], lz = Math.sin(a) * rr * C.ax[1], cy = Math.cos(C.yaw), sy = Math.sin(C.yaw);
    const x = C.at[0] + lx * cy - lz * sy, z = C.at[1] + lx * sy + lz * cy;
    const g = H(x, z);
    if (!(g >= C.lo && g <= C.hi)) continue;
    if (C.avoid && Math.hypot(x - C.avoid[0], z - C.avoid[1]) < C.avoid[2]) continue;
    const t = cellHash(ci, k, 63), r = C.r[0] + (C.r[1] - C.r[0]) * t * t;
    // not inside one already placed (they may touch and stack: 0.7 of the sum)
    if (out.some((b) => Math.hypot(b[0] - x, b[2] - z) < 0.6 * (b[3] + r))) continue;
    const sink = C.sink ?? (g < 0 ? 0.25 : 0.35);   // in the water a block shows its shoulders; on the shore it sits in the sand
    const seat = C.floor != null ? Math.max(g, C.floor) : g;
    const md = C.mound ? Math.hypot(x - C.mound.at[0], z - C.mound.at[1]) / C.mound.rad : 1, lift = md < 1 ? C.mound.h * (1 - md * md) : 0;
    if (lift > 0.8) {   // the block under it: wider, seated on the ground, its top inside the lifted one
      const rb = Math.min(C.r[1], Math.max(r * 1.15, lift * 1.1));
      out.push([+x.toFixed(2), +(seat - 0.35 * rb).toFixed(2), +z.toFixed(2), +rb.toFixed(2), +(cellHash(ci, k, 71) * 6.2832).toFixed(3), +cellHash(ci, k, 72).toFixed(3), ci]);
    }
    out.push([+x.toFixed(2), +(seat + lift - sink * r).toFixed(2), +z.toFixed(2), +r.toFixed(2), +(cellHash(ci, k, 64) * 6.2832).toFixed(3), +cellHash(ci, k, 65).toFixed(3), ci]);
    made++;
  }
}
// the piles: on the point, the islet and the finger a big block (over 2.2 m) carries a second one on its shoulder, about half the time
const PILED = new Set(['west-reef', 'point-west', 'point-southwest', 'point-tip', 'point-north', 'knoll-outcrop', 'islet', 'mid-headland']);
const MOUNDS = new Set(['west-reef', 'point-west']);
for (const b of out.slice()) {
  const C = CLUSTERS[b[6]];
  const mound = MOUNDS.has(C.id);   // the west face (the opening view's pile): stacked mounds, nearly every block carrying one
  if (!PILED.has(C.id) || b[3] < (mound ? 1.6 : 2.2)) continue;
  const k = Math.round(b[0] * 3 + b[2] * 7);
  if (cellHash(k, 1, 66) >= (mound ? 0.9 : 0.65)) continue;
  // on its shoulder, near the middle (a rounded block's edge falls away: off-centre the upper one floated), sunk into it
  const a = cellHash(k, 2, 67) * Math.PI * 2, r = +(b[3] * (0.45 + 0.2 * cellHash(k, 3, 68))).toFixed(2), off = 0.22 * b[3];
  out.push([+(b[0] + Math.cos(a) * off).toFixed(2), +(b[1] + 0.42 * b[3] + 0.05 * r).toFixed(2), +(b[2] + Math.sin(a) * off).toFixed(2), r, +(cellHash(k, 4, 69) * 6.2832).toFixed(3), +cellHash(k, 5, 70).toFixed(3), b[6]]);
}
const text = `// Generated by tools/v2-sandharbor-boulders.mjs from terrain/sandharbor (do not edit by hand): Sand Harbor's boulders,
// [x, y (the centre, m over the lake), z, r, yaw, tone, cluster] (world m)
export const CLUSTER_IDS = Object.freeze(${JSON.stringify(CLUSTERS.map((c) => c.id))});
export const BOULDERS = Object.freeze(${JSON.stringify(out)}.map(Object.freeze));
`;
if (process.argv.includes('--check')) {
  const same = readFileSync(OUT, 'utf8') === text;
  console.log(same ? 'ok: the shipped boulders are a fresh placement' : 'STALE: run node tools/v2-sandharbor-boulders.mjs');
  process.exit(same ? 0 : 1);
}
writeFileSync(OUT, text);
console.log(`${out.length} boulders in ${CLUSTERS.length} clusters → ${OUT}`);
for (const [ci, C] of CLUSTERS.entries()) console.log(`  ${C.id}: ${out.filter((b) => b[6] === ci).length} of ${C.n}`);
