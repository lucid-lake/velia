// The rules' forest round the lidar box (M5b): where v1 has no crowns, trees stand where the ground cover says forest,
// as v1's rule scatter does (src/trees-scatter.js scatterTrees: one candidate per cell, jittered; kept by a grove field
// and the cover's forest share; none on cliffs (the terrain's granite past ≈ 40°), snow, beaches, water, or above a
// ragged treeline; the species by elevation). It runs on the GPU (render/forest.js, SCATTER_WGSL below, over the same
// cover grids and heights the terrain's bake reads, so a tree stands only where the terrain is drawn as forest or brush);
// scatterSlot() is its JS twin, line for line, for the node tests (no tree in the lake, none on snow or bare rock, the
// heights within the lidar's range). Deterministic: u32 hashes of the cell index, no Math.random().
import { RUNWAY } from '../sim/runway.js';
import { RUNWAY_U, RUNWAY_LEN } from '../sim/airfieldGround.js';
import { REGION, inBox } from './lod.js';
import { varietyOf, vary, underAt, varietyScatterWgsl } from './variety.js';   // the stand's variety: openings, granite, species by wet ground, stand age

export const RULES = Object.freeze({
  minH: 2.5,          // m above the lake: v1's TREE_RULES.minH (and the guard: never in the lake)
  treelineJitter: 60, thinM: 110, cliff: [0.85, 1.2], snowCut: 0.4,
  keep: [0.45, 0.55], shrubKeep: 0.12,
  stand: 1.2,         // a rule tree's crown × this: one candidate per 164 m² against the lidar's 305 trees a hectare
  h: [3.5, 34, 1.8],  // height = a + b · u^c (m): the lidar's own spread (median ≈ 13 m, few past 40 m)
});

// Air mode's fill: seen from above, the rules' one tree a cell leaves gaps a lidar stand does not have. In air mode a window of
// tiles × tiles of the region's tiles round the eye scatters again on a grid split × finer (its own cells, its own hashes), the same
// rules with young heights and keep × keep: more, smaller trees and the understory's shrubs between the stand's. A region whose cells
// are already fine (split under 2: Sand Harbor's 6.4 m) has none. The window moves when the eye leaves its middle tile by `move` m;
// its trees show only within `reach` of the eye (each axis, thinned by their own hash over its outer `fade` share), a square that
// stays inside the window wherever the eye is between moves, so a move never adds or drops a tree on the screen. From high up the cards
// end near the eye (forest/lod.js AIR_CARDS), so the window reaches just past them.
export const AIR_FILL = Object.freeze({ tiles: 4, slots: 3136, keep: 0.2, h: Object.freeze([5, 7, 1.6]), move: 64, fade: 0.4 });
// m round the eye (each axis) the fill shows: the window's half less the eye's farthest from its middle (move + half a tile)
export const airFillReach = (R) => AIR_FILL.tiles * 0.5 * R.tile - AIR_FILL.move - 0.5 * R.tile;
// the window (its first tile's i, j) the eye wants: `was` while the eye stays within move m (+ half a tile's rounding) of its middle
export function airFillWindow(eye, R, was = null) {
  const T = AIR_FILL.tiles, fx = (eye[0] - R.x0) / R.tile - T / 2, fz = (eye[2] - R.z0) / R.tile - T / 2;
  const near = (a, f) => Math.abs(f - a) <= AIR_FILL.move / R.tile + 0.5;
  if (was && near(was[0], fx) && near(was[1], fz)) return was;
  return [Math.min(R.tw - T, Math.max(0, Math.round(fx))), Math.min(R.th - T, Math.max(0, Math.round(fz)))];
}
export const airFillSplit = (R) => Math.floor(Math.sqrt(AIR_FILL.slots) / R.n);
// the fill's region: R's tiles on the finer grid (null when the region has no fill)
export function airFillRegion(R) {
  const k = airFillSplit(R);
  return k < 2 ? null : Object.freeze({ ...R, n: R.n * k, cell: R.cell / k, h: AIR_FILL.h, keepK: (R.keepK ?? 1) * AIR_FILL.keep });
}

// a region's own stand (lod.js REGIONS[key].rules): keep, h, stand and dev (the urban and open-developed cover's forest weights,
// for a town under tall pines) over RULES; a region without rules is the bay's to the character (its WGSL unchanged)
// a region's open ground (rules.open: [[ax, az, bx, bz, halfW, keep]]: a band along a line, where the stand keeps only `keep`): a town's
// lots and parking among its pines (Tahoe City's strip along N Lake Blvd); 1 elsewhere. A band's seventh number (lowM) leaves the
// ground under that height over the lake its whole stand: the bank and the strand under the town keep their shore pines
export function openAt(R, x, z, y = Infinity) {
  let k = 1;
  for (const [ax, az, bx, bz, hw, keep, lowM = -Infinity] of R?.rules?.open ?? []) {
    if (y < lowM) continue;
    const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
    if (Math.hypot(x - ax - vx * t, z - az - vz * t) < hw) k *= keep;
  }
  return k;
}
export const rulesOf = (R) => (R?.rules ? { ...RULES, ...R.rules } : RULES);

// --- the hash (u32, exact in JS and WGSL) and a lattice value noise ---
export function hashU(x) {
  let h = x >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0; h ^= h >>> 16;
  return h >>> 0;
}
export const cellHash = (i, j, k) => (hashU((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0) >>> 8) / 16777216;
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), u = x - xi, v = z - zi, uu = u * u * (3 - 2 * u), vv = v * v * (3 - 2 * v);
  const a = cellHash(xi, zi, s), b = cellHash(xi + 1, zi, s), c = cellHash(xi, zi + 1, s), d = cellHash(xi + 1, zi + 1, s);
  return a + (b - a) * uu + (c - a) * vv + (a - b - c + d) * uu * vv;
}
import { smooth as smoothstep } from '../../src/sim/core/math.js';
const band = (e, lo, hi) => Math.min(1, Math.max(0, (e - (lo - 120)) / 120)) * Math.min(1, Math.max(0, (hi + 120 - e) / 120));
// the species' layer weights by height above the lake (v1's species bands, src/forest/species.js; hemlock drawn as red fir)
export function layerWeights(e) {
  return [1.0 * band(e, 0, 450) + 0.35 * band(e, 0, 420), 0.5 * band(e, 0, 900), 0.9 * band(e, 0, 500), 0.9 * band(e, 380, 1100) + 0.6 * band(e, 700, 1300), 0.45 * band(e, 0, 400)];
}

// the twin: cell (ci, cj) of the region's global cell grid → { valid, x, z, y, h, r, layer, why }
//   field: { height(x, z) } (v2/terrain/sample.js), cover(x, z) → 11 class weights (v1's sampler cover()), S: the season
//   ({ snowLine, fullM, aspectM, maxSlope }), treeline (m ASL), y0 (the lake surface, m ASL)
export function scatterSlot(ci, cj, { field, cover, S, treeline, y0 }, R = REGION) {
  const C = R.cell, RR = rulesOf(R), dev = R.rules?.dev;
  const row = cj;
  cj += (R.seedRows ?? 0) * R.n;
  const x = R.x0 + (ci + 0.15 + 0.7 * cellHash(ci, cj, 1)) * C, z = R.z0 + (row + 0.15 + 0.7 * cellHash(ci, cj, 2)) * C;
  const no = (why) => ({ valid: false, x, z, why });
  if (inBox(x, z)) return no('box');
  const y = field.height(x, z);
  if (y < RULES.minH) return no('low');
  const gx = (field.height(x + 4, z) - field.height(x - 4, z)) / 8, gz = (field.height(x, z + 4) - field.height(x, z - 4)) / 8;
  const steep = Math.hypot(gx, gz), nl = Math.hypot(gx, 1, gz), nz = -gz / nl, nh = Math.hypot(gx, gz) / nl;
  const c = cover(x, z);
  let known = 0; for (let i = 0; i < 11; i++) known += c[i];
  let forest = dev ? c[5] + dev[0] * c[2] + dev[1] * c[3] : c[5] + 0.5 * (c[2] + 0.4 * c[3]) + 0.42 * c[3], shrub = c[6] + 0.5 * c[8];
  if (R.forestFloor != null) forest = Math.max(forest, R.forestFloor * (1 - c[1]));   // forestFloor: a region's pines where its 30 m cover reads park or water's edge (lod.js REGIONS)
  if (R.open) for (const [ox, oz, or, keep] of R.open) forest *= keep + (1 - keep) * smoothstep(0.6 * or, or, Math.hypot(x - ox, z - oz));   // open: a region's clearings (a sparse stand over a boulder pile)
  const elev = y + y0;
  if (known < 0.5) { const t = smoothstep(treeline - 250, treeline, elev); forest = 0.7 * (1 - t); shrub = 0.3 * (1 - t); }
  const cliff = smoothstep(RULES.cliff[0], RULES.cliff[1], steep);
  forest *= 1 - cliff; shrub *= 1 - cliff;
  if (R.slopeThin) forest *= 1 - R.slopeThin[2] * smoothstep(R.slopeThin[0], R.slopeThin[1], steep);   // slopeThin: a region's open stand on its granite slopes (lod.js REGIONS)
  const north = -nz / Math.max(nh, 1e-6), line = S.snowLine - S.aspectM * north * Math.min(1, steep * 3);
  const snow = smoothstep(line, line + S.fullM, elev) * (1 - smoothstep(S.maxSlope * 0.8, S.maxSlope * 1.2, steep));
  if (snow > RULES.snowCut) return no('snow');
  const tl = treeline + RULES.treelineJitter * (2 * vnoise(x / 300, z / 300, 13) - 1);
  if (elev > tl) return no('treeline');
  const thin = Math.min(1, Math.max(0, (tl - elev) / RULES.thinM));
  // The Upper Truckee meadow east of the runway breaks the forest into
  // stands. Blend into the normal land-cover rules outside the valley.
  let age = 1;
  if (R.valley && z < R.z0 + 480) {
    const edge = smoothstep(0, 480, z - R.z0);
    forest *= edge; shrub *= edge;
  }
  if (R.valley && z > 3700) {
    const dx = x - RUNWAY.a[0], dz = z - RUNWAY.a[1];
    const along = dx * RUNWAY_U[0] + dz * RUNWAY_U[1], across = dz * RUNWAY_U[0] - dx * RUNWAY_U[1];
    if (along > 698 && along < 1870 && across < 0 && across > -277) return no('apron');
    const east = across + 210 * smoothstep(820, 1580, along);
    const meadow = smoothstep(60, 132, across) * (1 - smoothstep(385, 512, east))
      * smoothstep(-40, 160, along) * (1 - smoothstep(RUNWAY_LEN - 20, RUNWAY_LEN + 190, along));
    const valley = smoothstep(3700, 5200, z) * (1 - smoothstep(1500, 2700, Math.abs(across)));
    const stand = 0.67 * vnoise(x / 117, z / 82, 27) + 0.33 * vnoise(x / 39, z / 41, 28);
    const edge = smoothstep(0, 680, R.z0 + R.th * R.tile - z);
    const amount = edge * (1 - meadow * 0.93) * (1 + valley * (1.12 * smoothstep(0.29, 0.69, stand) - 0.64));
    forest *= amount; shrub *= amount;
    age = (1 - meadow * 0.56) * (1 + valley * (0.55 * smoothstep(0.2, 0.76, stand) - 0.34));
  }
  const grove = 0.55 * vnoise(x / 420, z / 420, 11) + 0.30 * vnoise(x / 60, z / 60, 12) + 0.15 * vnoise(x / 18, z / 18, 14);
  const p = (forest * (RR.keep[0] + RR.keep[1] * smoothstep(0.25, 0.75, grove)) + shrub * RR.shrubKeep) * Math.min(1, thin * thin + 0.04) * openAt(R, x, z, y) * (R.keepK ?? 1);   // keepK: a region's own stand (lod.js REGIONS)
  if (cellHash(ci, cj, 3) >= p) {
    const us = underAt({ x, z, steep, u: (k) => cellHash(ci, cj, k), veg: forest + shrub }, varietyOf(R));   // the understory (a region's variety.under)
    if (us) return { valid: true, x, z, y, h: us.h, r: us.r, layer: us.layer, shrub: true, why: '' };
    return no(forest + shrub < 0.05 ? 'cover' : 'sparse');
  }
  const H = R.h ?? RR.h;   // a region's own height spread (lod.js REGIONS: Zephyr Cove's tall Jeffrey pines), else its rules' (the lidar's)
  let h = (H[0] + H[1] * cellHash(ci, cj, 5) ** H[2]) * (0.4 + 0.6 * Math.min(1, (tl - elev) / 275));
  h = Math.max(4, h * age);
  const r = (0.9 + 0.09 * h) * (0.8 + 0.4 * cellHash(ci, cj, 6)) * RR.stand;
  const w = layerWeights(y).map((v, k) => v * (R.species?.[k] ?? 1)); let tot = 0; for (const v of w) tot += v;   // species: a region's own mix (lod.js REGIONS)
  let layer = 0;
  if (tot > 0) { let pick = cellHash(ci, cj, 4) * tot; for (let k = 0; k < w.length; k++) { pick -= w[k]; if (pick <= 0) { layer = k; break; } layer = k; } }
  if (cellHash(ci, cj, 7) < 0.03) { layer = 5; h *= 0.8; }
  // the stand's variety (forest/variety.js; a region's own knobs: REGIONS[key].variety)
  const vv = vary({ x, z, y, steep, c, h, r, layer, p, u: (k) => cellHash(ci, cj, k) }, varietyOf(R));
  if (vv.why) return no(vv.why);
  return { valid: true, x, z, y, h: vv.h, r: vv.r, layer: vv.layer, ...(vv.shrub ? { shrub: true } : {}), why: '' };
}

// the WGSL (render/forest.js prepends the terrain's heights, cover reader and noise): scatter(ci, cj) → the GPU record;
// R: the rules' region (lod.js REGION, or the start level's: forestRegion)
export const scatterWgsl = (R = REGION, RR = rulesOf(R), dev = R.rules?.dev) => `
const RX0 = ${R.x0.toFixed(1)}; const RZ0 = ${R.z0.toFixed(1)}; const RC = ${R.cell};
fn hashU(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn cellHash(i: i32, j: i32, k: i32) -> f32 { return f32(hashU((bitcast<u32>(i) * 73856093u) ^ (bitcast<u32>(j) * 19349663u) ^ (bitcast<u32>(k) * 83492791u)) >> 8u) / 16777216.0; }
fn lnoise(x: f32, z: f32, s: i32) -> f32 {
  let xi = floor(x); let zi = floor(z); let u = x - xi; let v = z - zi; let uu = u * u * (3.0 - 2.0 * u); let vv = v * v * (3.0 - 2.0 * v);
  let i = i32(xi); let j = i32(zi);
  let a = cellHash(i, j, s); let b = cellHash(i + 1, j, s); let c = cellHash(i, j + 1, s); let d = cellHash(i + 1, j + 1, s);
  return a + (b - a) * uu + (c - a) * vv + (a - b - c + d) * uu * vv;
}
fn bandW(e: f32, lo: f32, hi: f32) -> f32 { return clamp((e - (lo - 120.0)) / 120.0, 0.0, 1.0) * clamp((hi + 120.0 - e) / 120.0, 0.0, 1.0); }
fn inBox(x: f32, z: f32) -> bool { return x >= -2304.0 && x < 3328.0 && z >= -1792.0 && z < 1792.0; }
fn packTree(h: f32, r: f32, layer: u32) -> u32 { return min(1023u, u32(round(h * 10.0))) | (min(255u, u32(round(r * 10.0))) << 10u) | (layer << 18u) | (1u << 23u); }
fn scatter(ci: i32, row: i32) -> vec4f {
  let cj = row + ${(R.seedRows ?? 0) * R.n};
  let x = RX0 + (f32(ci) + 0.15 + 0.7 * cellHash(ci, cj, 1)) * RC; let z = RZ0 + (f32(row) + 0.15 + 0.7 * cellHash(ci, cj, 2)) * RC;
  let none = vec4f(x, z, 0.0, 0.0);
  if (inBox(x, z)) { return none; }
  let y = terrainHeight(x, z);
  if (y < ${RULES.minH.toFixed(2)}) { return none; }
  let gx = (terrainHeight(x + 4.0, z) - terrainHeight(x - 4.0, z)) / 8.0; let gz = (terrainHeight(x, z + 4.0) - terrainHeight(x, z - 4.0)) / 8.0;
  let steep = length(vec2f(gx, gz)); let nl = length(vec3f(gx, 1.0, gz)); let nz = -gz / nl; let nh = steep / nl;
  let c = coverAt(x, z);
  var known = 0.0; for (var i = 0u; i < 11u; i++) { known += c[i]; }
  var forest = ${dev ? `c[5] + ${dev[0].toFixed(3)} * c[2] + ${dev[1].toFixed(3)} * c[3]` : 'c[5] + 0.5 * (c[2] + 0.4 * c[3]) + 0.42 * c[3]'}; var shrub = c[6] + 0.5 * c[8];${R.forestFloor != null ? `
  forest = max(forest, ${R.forestFloor.toFixed(3)} * (1.0 - c[1]));` : ''}${(R.open ?? []).map(([ox, oz, or, keep]) => `
  forest *= ${keep.toFixed(3)} + ${(1 - keep).toFixed(3)} * smoothstep(${(0.6 * or).toFixed(1)}, ${or.toFixed(1)}, length(vec2f(x - ${ox.toFixed(1)}, z - ${oz.toFixed(1)})));`).join('')}
  let elev = y + TU.season2.w; let treeline = TU.season2.z;
  if (known < 0.5) { let t = smoothstep(treeline - 250.0, treeline, elev); forest = 0.7 * (1.0 - t); shrub = 0.3 * (1.0 - t); }
  let cliff = smoothstep(${RULES.cliff[0]}, ${RULES.cliff[1]}, steep);
  forest *= 1.0 - cliff; shrub *= 1.0 - cliff;${R.slopeThin ? `
  forest *= 1.0 - ${R.slopeThin[2].toFixed(3)} * smoothstep(${R.slopeThin[0].toFixed(3)}, ${R.slopeThin[1].toFixed(3)}, steep);` : ''}
  let north = -nz / max(nh, 1e-6); let line = TU.season.x - TU.season.z * north * min(1.0, steep * 3.0);
  let snow = smoothstep(line, line + TU.season.y, elev) * (1.0 - smoothstep(TU.season.w * 0.8, TU.season.w * 1.2, steep));
  if (snow > ${RULES.snowCut}) { return none; }
  let tl = treeline + ${RULES.treelineJitter.toFixed(1)} * (2.0 * lnoise(x / 300.0, z / 300.0, 13) - 1.0);
  if (elev > tl) { return none; }
  let thin = clamp((tl - elev) / ${RULES.thinM.toFixed(1)}, 0.0, 1.0);
  ${R.valley ? `var age = 1.0;
  if (z < RZ0 + 480.) {
    let edge = smoothstep(0., 480., z - RZ0);
    forest *= edge; shrub *= edge;
  }
  if (z > 3700.0) {
    let offset = vec2f(x, z) - vec2f(${RUNWAY.a[0]}., ${RUNWAY.a[1]}.);
    let axis = vec2f(${RUNWAY_U[0]}, ${RUNWAY_U[1]});
    let along = dot(offset, axis);
    let across = dot(offset, vec2f(-axis.y, axis.x));
    if (along > 698. && along < 1870. && across < 0. && across > -277.) { return none; }
    let east = across + 210. * smoothstep(820., 1580., along);
    let meadow = smoothstep(60., 132., across) * (1. - smoothstep(385., 512., east))
      * smoothstep(-40., 160., along) * (1. - smoothstep(${RUNWAY_LEN - 20}, ${RUNWAY_LEN + 190}, along));
    let valley = smoothstep(3700., 5200., z) * (1. - smoothstep(1500., 2700., abs(across)));
    let stand = 0.67 * lnoise(x / 117., z / 82., 27) + 0.33 * lnoise(x / 39., z / 41., 28);
    let edge = smoothstep(0., 680., ${(R.z0 + R.th * R.tile).toFixed(1)} - z);
    let amount = edge * (1. - meadow * 0.93) * (1. + valley * (1.12 * smoothstep(0.29, 0.69, stand) - 0.64));
    forest *= amount; shrub *= amount;
    age = (1. - meadow * 0.56) * (1. + valley * (0.55 * smoothstep(0.2, 0.76, stand) - 0.34));
  }` : ''}
  let grove = 0.55 * lnoise(x / 420.0, z / 420.0, 11) + 0.30 * lnoise(x / 60.0, z / 60.0, 12) + 0.15 * lnoise(x / 18.0, z / 18.0, 14);
  ${R.rules?.open?.length ? 'var' : 'let'} p = (forest * (${RR.keep[0]} + ${RR.keep[1]} * smoothstep(0.25, 0.75, grove)) + shrub * ${RR.shrubKeep}) * min(1.0, thin * thin + 0.04)${R.keepK != null ? ` * ${R.keepK.toFixed(3)}` : ''};
${(R.rules?.open ?? []).map(([ax, az, bx, bz, hw, keep, lowM]) => `  { let va = vec2f(${(bx - ax).toFixed(1)}, ${(bz - az).toFixed(1)}); let pa = vec2f(x - (${ax.toFixed(1)}), z - (${az.toFixed(1)})); let tt = clamp(dot(pa, va) / dot(va, va), 0.0, 1.0); if (length(pa - va * tt) < ${hw.toFixed(1)}${lowM == null ? '' : ` && y >= ${lowM.toFixed(1)}`}) { p = p * ${keep.toFixed(3)}; } }`).join('\n')}
  if (cellHash(ci, cj, 3) >= p) { return ${varietyOf(R).under > 0 ? 'vUnder(ci, cj, x, z, y, steep, forest + shrub)' : 'none'}; }
  var h = (${(R.h ?? RR.h)[0]} + ${(R.h ?? RR.h)[1].toFixed(1)} * pow(cellHash(ci, cj, 5), ${(R.h ?? RR.h)[2]})) * (0.4 + 0.6 * min(1.0, (tl - elev) / 275.0));
  h = max(4.0, h${R.valley ? ' * age' : ''});
  let r = (0.9 + 0.09 * h) * (0.8 + 0.4 * cellHash(ci, cj, 6)) * ${RR.stand};
  ${R.species ? 'var' : 'let'} w = array<f32, 5>(1.0 * bandW(y, 0.0, 450.0) + 0.35 * bandW(y, 0.0, 420.0), 0.5 * bandW(y, 0.0, 900.0), 0.9 * bandW(y, 0.0, 500.0), 0.9 * bandW(y, 380.0, 1100.0) + 0.6 * bandW(y, 700.0, 1300.0), 0.45 * bandW(y, 0.0, 400.0));${R.species ? `
  let sk = array<f32, 5>(${R.species.map((v) => v.toFixed(3)).join(', ')}); for (var k = 0u; k < 5u; k++) { w[k] *= sk[k]; }` : ''}
  var tot = 0.0; for (var k = 0u; k < 5u; k++) { tot += w[k]; }
  var layer = 0u;
  if (tot > 0.0) { var pick = cellHash(ci, cj, 4) * tot; for (var k = 0u; k < 5u; k++) { pick -= w[k]; layer = k; if (pick <= 0.0) { break; } } }
  if (cellHash(ci, cj, 7) < 0.03) { layer = 5u; h *= 0.8; }
  return vary(ci, cj, vec4f(x, z, y, bitcast<f32>(packTree(h, r, layer))), steep, c, p);
}
${varietyScatterWgsl(varietyOf(R))}`;
export const SCATTER_WGSL = scatterWgsl(REGION);
