// The forest's variety: what keeps a Sierra slope from reading as one cloned stand. Plain JS, no DOM: forest/scatter.js
// (the rules' trees, JS twin and WGSL), render/forest.js (the cards' and the near trees' draw), render/terrain.js (the far
// canopy) and the node tests share it.
//
// A real Tahoe slope (USFS Tahoe NF plant notes; NRCS ecological sites F022AE025CA; Taylor 2004, Lake Tahoe Basin forest
// change): Jeffrey pine with white fir low and on dry sandy ground, red fir higher, lodgepole dense on wet meadow edges and by
// the water, aspen in clonal groves along creeks, meadows and the wet shore (pale gold-green, white stems), granite breaking
// the canopy on the steeper faces, openings and meadows, a few snags, stands of different age. So:
//   the rules' trees (region only; the lidar's real crowns keep their own places):
//     gaps      openings (a 520 m and a 130 m noise): up to this share of the stand removed in the open patches
//     clump     the stand's grain at 45 m: up to this share removed between the clumps
//     rock      granite breaking the canopy: on slopes from rockSlope[0] to [1] (m / m), where an outcrop noise (90 m) says so,
//               up to this share removed
//     lodgeShore  the share of trees on the low wet shore (under shoreM above the lake, gentle) that are lodgepole
//     aspen     the share of trees in a wet spot (wetland or meadow cover, the low shore band, a gentle slope) that are aspen,
//               in clonal groves (a 70 m noise); 0 (the default) none: a region opts in
//     pine      the share of the firs and cedars the species bands picked that stand as Jeffrey pine instead (a dry, sandy
//               east-shore stand is nearly all pine: bare cinnamon trunks under high crowns); 0 (the default) none
//     snagExtra snags past the 3 % every stand has (a beetle-killed patch's share)
//     hStand    stand age: heights × 1 ± this by a 300 m noise (young stands and old ones)
//     clumpM    the grain's scale (m): 45 a coarse grain; 20-30 small clumps of three to seven trees with open ground between
//     jeffrey   the share of the stand's pines drawn as the Jeffrey pines (forest/trees.js jeffrey, -old, -young; by height: under
//               12 m young, past 34 m old, a hash spreading the edges), each crown × jeffreyR (young, mature, old): an open
//               east-shore stand of big old pines over young growth; 0 (the default) none
//     yardThin  with jeffrey: the share of the yard trees by the buildings (render/buildings.js yardTrees: every house's three to six
//               pines at 20-35 m) left out; the rest keep their places, their heights spread to 0.45-1.3 x and their pines drawn as
//               the Jeffrey pines by the same rule (yardVary), so a town under pines is old trees over young, not one cloned rank
//     under     the understory: the share of the slots the stand leaves empty (too sparse, an opening, the granite) that hold
//               a manzanita and greenleaf shrub instead (0.7-2.3 m), in patches (a 60 m noise), on ground gentler than 35 deg;
//               drawn as the shrubs are (to their own reach, none on a phone); 0 (the default) none
//     outcrop   [share, scale m, lowM, lo]: granite outcrops on the steep faces (a scale-m noise and its third past lo to lo + 0.08,
//               lo 0.66 by default; from OUTCROP_STEEP[0] to [1] m / m, none under lowM m above the lake): up to share of the stand
//               removed there, the terrain's granite in the same patches; null (the default) none. The land cover reads these
//               hills as forest, no bare rock, so the granite breaks through where the ground is too steep to hold soil, not on
//               the gentle hilltops (there it read from a wing as pale patches in a camouflage). The clearings are the land cover's
//               own: its shrub, grass and wetland cells thin the stand (forest/scatter.js), as they do in the aerial photo
//     hJit      each tree's height × 1 - hJit · u (its own hash: some trees shorter, none taller, so the cull's count holds): no
//               combed, even skyline of equal tips; 0 (the default) none
//     firPatch  stands of fir and stands of pine (a 250 m noise): in a fir stand this share of the pines stand as white firs, in a
//               pine stand this share of the white firs as pines, so a mixed slope reads in dark blue-green and olive patches; 0
//               (the default) none
//   every tree (lidar and rules, the cards and the near meshes):
//     lean      the most a stem leans (m across per m up), most trees far less
//     crownJit  crown width × 1 ± this per tree
//     crownVar  the crowns' colour per tree and by age (render/forest.js crownK): value × 1 ± this per tree, a hue toward olive or
//               blue-green, the old Jeffrey pines' sparse grey-olive, the young ones' deeper green, the white firs' dark blue-green,
//               and a 170 m patch of light and dark stands; 0 (the default) none
//     bark      × the bark's albedo (linear rgb) of the pines, firs and cedars (not the Jeffrey pines' own nor the aspens'): the
//               stand's stems a weathered grey red-brown in its shade, not orange; null (the default) none
//   shared with the terrain's far canopy (one look through the hand-off, so not per region):
//     TONE      the stand's colour: a 380 m and a 95 m noise move a patch toward an olive pine green or a blue fir green
//               (hue ± hue) and its value (± value): mixed stands read as patches, not one dark wall
// A region tunes its rules with REGIONS[key].variety (forest/lod.js), merged over these by varietyOf.
export const VARIETY = Object.freeze({
  gaps: 0.55, clump: 0.25, rock: 0.75, rockSlope: Object.freeze([0.42, 0.85]),
  lodgeShore: 0.35, shoreM: 25,
  aspen: 0, aspenM: 60, pine: 0,
  snagExtra: 0, hStand: 0.22, clumpM: 45, jeffrey: 0, jeffreyR: Object.freeze([1, 1, 1]), yardThin: 0, under: 0,
  outcrop: null, hJit: 0, firPatch: 0,
  lean: 0.05, crownJit: 0.14, crownVar: 0, bark: null,
});
export const TONE = Object.freeze({ value: 0.12, hue: 0.07, scale: 380 });
// a stand's own sunlit colour inside a box (world m, a soft edge of edge m): × k on the needles, exactly 1 outside it, in the
// same rule the cards, the near trees and the far canopy read. Zephyr Cove's open Jeffrey pine stand on pale decomposed granite
// reads a warm yellow-green in the public photos from its pier, against the west shore's dark blue-green firs. That is the stand's
// look from the water (0.5 km and more): a crown near the eye keeps the pine's own dark green (near: the warm tone none within
// near[0] m of the eye, whole past near[1]), or the trees a wing skims read lime.
export const WARM = Object.freeze({ x0: 12500, x1: 15400, z0: -7600, z1: -4500, edge: 500, k: Object.freeze([1.5, 1.36, 0.82]), near: Object.freeze([120, 500]) });
// the warm tone's share for a tree d m from the eye (0 near, 1 far)
export const warmNear = (d) => sstep(WARM.near[0], WARM.near[1], d);
export const warmAt = (x, z) => sstep(WARM.x0 - WARM.edge, WARM.x0, x) * (1 - sstep(WARM.x1, WARM.x1 + WARM.edge, x)) * sstep(WARM.z0 - WARM.edge, WARM.z0, z) * (1 - sstep(WARM.z1, WARM.z1 + WARM.edge, z));
// the aspen's data layer (forest/format.js keeps 0–6 for v1's species) and its atlas layer (render/forest.js SHAPES' last)
export const ASPEN_DATA = 7;
// the Jeffrey pines' data layers (forest/trees.js SPECIES: jeffrey, jeffrey-old, jeffrey-young) and the shrub's (forest/format.js)
export const JEFFREY_DATA = Object.freeze({ mature: 9, old: 10, young: 11 });
const SHRUB_DATA = 6;
// the URL's A/B (engine/flags.js treevariety): '0' every knob off (the stand tone too: TONE_OFF), 'aspen' aspens on the wet ground
export const VARIETY_OFF = Object.freeze({ gaps: 0, clump: 0, rock: 0, lodgeShore: 0, aspen: 0, pine: 0, snagExtra: 0, hStand: 0, lean: 0, crownJit: 0, tone: false });
export const withVarietyFlag = (R, flag) => (flag === '0' ? Object.freeze({ ...R, variety: VARIETY_OFF }) : flag === 'aspen' ? Object.freeze({ ...R, variety: { ...(R.variety ?? {}), aspen: 0.5 } }) : R);
export const varietyOf = (R) => (R?.variety ? Object.freeze({ ...VARIETY, ...R.variety }) : VARIETY);

// --- the noise (u32 hashes, exact in JS and WGSL: scatter.js cellHash's lattice) ---
const hashU = (x) => { let h = x >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0; h ^= h >>> 16; return h >>> 0; };
const lat = (i, j, k) => (hashU((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0) >>> 8) / 16777216;
export function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), u = x - xi, v = z - zi, uu = u * u * (3 - 2 * u), vv = v * v * (3 - 2 * v);
  const a = lat(xi, zi, s), b = lat(xi + 1, zi, s), c = lat(xi, zi + 1, s), d = lat(xi + 1, zi + 1, s);
  return a + (b - a) * uu + (c - a) * vv + (a - b - c + d) * uu * vv;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sat = (x) => Math.min(1, Math.max(0, x));

// the share of the stand an opening or the grain removes at (x, z): 0..1
export const openAt = (x, z, V = VARIETY) => {
  const g = 0.62 * vnoise(x / 520, z / 520, 21) + 0.38 * vnoise(x / 130, z / 130, 22);
  return Math.max(V.gaps * sstep(0.56, 0.74, g), V.clump * sstep(0.45, 0.7, vnoise(x / V.clumpM, z / V.clumpM, 26)));
};
// a clearing's core at (x, z): 0..1 of the stand removed (the openings' own noise, past its 0.68-0.76 band)
// the fir stands' noise at (x, z): past 0.6 a fir stand, under 0.4 a pine stand
export const firStandAt = (x, z) => vnoise(x / 250, z / 250, 43);
// a granite outcrop at (x, z), y m above the lake, on a slope of steep (m / m): 0..1 of the stand removed; none on ground under
// OUTCROP_STEEP[0] (17 deg), all of its share past [1] (31 deg)
export const OUTCROP_STEEP = Object.freeze([0.3, 0.6]);
export const outcropAt = (x, z, y, steep, V = VARIETY) => {
  if (!V.outcrop) return 0;
  const [k, s, lowM, lo = 0.66] = V.outcrop;
  return k * sstep(lo, lo + 0.08, 0.62 * vnoise(x / s, z / s, 36) + 0.38 * vnoise(x / (s / 3), z / (s / 3), 37)) * sstep(lowM, lowM + 40, y) * sstep(OUTCROP_STEEP[0], OUTCROP_STEEP[1], steep);
};
// granite breaking the canopy at (x, z) on a slope of steep (m / m): 0..1 of the stand removed
export const rockAt = (x, z, steep, V = VARIETY) => V.rock * sstep(V.rockSlope[0], V.rockSlope[1], steep) * sstep(0.38, 0.62, vnoise(x / 90, z / 90, 23));
// how wet a spot is: wetland and meadow cover, the low shore band (y m above the lake), a gentle slope
export const wetAt = (c, y, steep, V = VARIETY) => sat(2 * c[8] + 0.9 * c[7] + 0.8 * c[1] + (1 - sstep(6, V.aspenM, y))) * (1 - sstep(0.2, 0.4, steep));
// the stand's age: the height's factor
export const standH = (x, z, V = VARIETY) => 1 + V.hStand * (2 * vnoise(x / 300, z / 300, 24) - 1);

// the understory at a slot the stand left empty: → null or { h, r, layer: the shrub's, shrub: true }. veg: the cover's forest + brush
export function underAt({ x, z, steep, u, veg = 1 }, V = VARIETY) {
  if (!(V.under > 0) || steep > 0.7 || veg < 0.1) return null;
  if (u(30) >= V.under * sstep(0.35, 0.65, vnoise(x / 60, z / 60, 34)) * (1 - sstep(0.45, 0.7, steep))) return null;
  const h = 0.7 + 1.6 * u(31);
  return { h, r: h * (0.9 + 0.5 * u(32)), layer: SHRUB_DATA, shrub: true };
}
// the Jeffrey pine of height H (m) for a slot's hashes u: its data layer and crown factor (the rule trees' and the yards')
const jeffreyOf = (H, u, V) => { const s = H + 8 * (u(29) - 0.5), k = s < 12 ? 0 : s > 34 ? 2 : 1; return { L: [JEFFREY_DATA.young, JEFFREY_DATA.mature, JEFFREY_DATA.old][k], rk: V.jeffreyR[k] }; };
// a yard tree (render/buildings.js yardTrees: { x, z, h, r, layer }) in a region with Jeffrey pines: → the tree, or null (left out);
// any other region, and a landmark's own tree (fixed: its photos' place, height and species), keeps it as it is
export function yardVary(t, V = VARIETY) {
  if (t.fixed || !(V.jeffrey > 0)) return t;
  const qx = Math.round(t.x * 4), qz = Math.round(t.z * 4), u = (k) => lat(qx, qz, 40 + k);
  if (u(0) < V.yardThin) return null;
  const h = t.h * (0.45 + 0.85 * u(1));
  if (t.layer !== 0 || u(28) >= V.jeffrey) return { ...t, h };
  const j = jeffreyOf(h, u, V);
  return { ...t, h, r: t.r * j.rk, layer: j.L };
}
// the variety step for one kept rule tree (scatter.js calls it after its own pick): → null (removed: why) or { h, r, layer }
//   u: the slot's own hashes (21..25 by cellHash), c: the cover's 11 weights, y: m above the lake, steep: m / m, p: the slot's
//   keep share before (openings and granite thin dense stands; a stand already sparse keeps its trees)
export function vary({ x, z, y, steep, c, h, r, layer, u, p = 1 }, V = VARIETY) {
  if (u(21) < openAt(x, z, V) * sstep(0.35, 0.75, p)) return underAt({ x, z, steep, u }, V) ?? { why: 'open' };   // (a stand already sparse keeps what it has)
  if (u(22) < rockAt(x, z, steep, V) * sstep(0.15, 0.55, p)) return underAt({ x, z, steep, u }, V) ?? { why: 'rock' };
  if (V.outcrop && u(33) < outcropAt(x, z, y, steep, V)) return { why: 'rock' };
  let L = layer, H = h * standH(x, z, V), R = r;
  if (V.hJit > 0) H *= 1 - V.hJit * u(35);
  if (L >= 2 && L <= 4 && u(27) < V.pine) L = 0;
  if (V.firPatch > 0 && (L === 0 || L === 2) && u(36) < V.firPatch) { const f = firStandAt(x, z); if (L === 0 && f > 0.6) L = 2; else if (L === 2 && f < 0.4) L = 0; }
  if (L !== 5) {
    const wet = wetAt(c, y, steep, V);
    if (V.aspen > 0 && u(23) < V.aspen * wet * sstep(0.42, 0.62, vnoise(x / 70, z / 70, 25))) { L = ASPEN_DATA; H = Math.min(H, 7 + 13 * u(25)); }
    else if (u(24) < V.lodgeShore * wet * (1 - sstep(V.shoreM * 0.5, V.shoreM, y))) L = 1;
    else if (u(25) < V.snagExtra) { L = 5; H *= 0.8; }
  }
  if (L === 0 && V.jeffrey > 0 && u(28) < V.jeffrey) { const j = jeffreyOf(H, u, V); L = j.L; R = r * j.rk; }
  return { h: Math.max(4, H), r: R, layer: L };
}

// the WGSL twins (prepend: cellHash and lnoise from scatter.js's WGSL)
export const varietyScatterWgsl = (V = VARIETY) => `
fn vOpen(x: f32, z: f32) -> f32 {
  let g = 0.62 * lnoise(x / 520.0, z / 520.0, 21) + 0.38 * lnoise(x / 130.0, z / 130.0, 22);
  return max(${V.gaps.toFixed(4)} * smoothstep(0.56, 0.74, g), ${V.clump.toFixed(4)} * smoothstep(0.45, 0.7, lnoise(x / ${V.clumpM.toFixed(1)}, z / ${V.clumpM.toFixed(1)}, 26)));
}
${V.outcrop ? outcropWgsl(V, 'lnoise') : ''}fn vRock(x: f32, z: f32, steep: f32) -> f32 { return ${V.rock.toFixed(4)} * smoothstep(${V.rockSlope[0].toFixed(4)}, ${V.rockSlope[1].toFixed(4)}, steep) * smoothstep(0.38, 0.62, lnoise(x / 90.0, z / 90.0, 23)); }
fn vWet(c: array<f32, 11>, y: f32, steep: f32) -> f32 { return saturate(2.0 * c[8] + 0.9 * c[7] + 0.8 * c[1] + (1.0 - smoothstep(6.0, ${V.aspenM.toFixed(1)}, y))) * (1.0 - smoothstep(0.2, 0.4, steep)); }
${V.under > 0 ? `// the understory (forest/variety.js underAt): a shrub's record, or none
fn vUnder(ci: i32, cj: i32, x: f32, z: f32, y: f32, steep: f32, veg: f32) -> vec4f {
  let none = vec4f(x, z, 0.0, 0.0);
  if (steep > 0.7 || veg < 0.1) { return none; }
  if (cellHash(ci, cj, 30) >= ${V.under.toFixed(4)} * smoothstep(0.35, 0.65, lnoise(x / 60.0, z / 60.0, 34)) * (1.0 - smoothstep(0.45, 0.7, steep))) { return none; }
  let h = 0.7 + 1.6 * cellHash(ci, cj, 31);
  return vec4f(x, z, y, bitcast<f32>(packTree(h, h * (0.9 + 0.5 * cellHash(ci, cj, 32)), ${SHRUB_DATA}u) | (1u << 22u)));
}
` : ''}// the variety step (forest/variety.js vary): rec.w 0 when removed; else the record repacked
fn vary(ci: i32, cj: i32, rec: vec4f, steep: f32, c: array<f32, 11>, pk: f32) -> vec4f {
  let x = rec.x; let z = rec.y; let y = rec.z;
  let p = bitcast<u32>(rec.w);
  let none = vec4f(x, z, 0.0, 0.0);
  if (cellHash(ci, cj, 21) < vOpen(x, z) * smoothstep(0.35, 0.75, pk)) { return ${V.under > 0 ? 'vUnder(ci, cj, x, z, y, steep, 1.0)' : 'none'}; }
  if (cellHash(ci, cj, 22) < vRock(x, z, steep) * smoothstep(0.15, 0.55, pk)) { return ${V.under > 0 ? 'vUnder(ci, cj, x, z, y, steep, 1.0)' : 'none'}; }${V.outcrop ? `
  if (cellHash(ci, cj, 33) < vOutcrop(x, z, y, steep)) { return none; }` : ''}
  var L = (p >> 18u) & 15u;
  var H = f32(p & 1023u) * 0.1 * (1.0 + ${V.hStand.toFixed(4)} * (2.0 * lnoise(x / 300.0, z / 300.0, 24) - 1.0));${V.hJit > 0 ? `
  H *= 1.0 - ${V.hJit.toFixed(4)} * cellHash(ci, cj, 35);` : ''}
  ${V.jeffrey > 0 ? 'var' : 'let'} r = f32((p >> 10u) & 255u) * 0.1;
  if (L >= 2u && L <= 4u && cellHash(ci, cj, 27) < ${V.pine.toFixed(4)}) { L = 0u; }${V.firPatch > 0 ? `
  if ((L == 0u || L == 2u) && cellHash(ci, cj, 36) < ${V.firPatch.toFixed(4)}) { let f = lnoise(x / 250.0, z / 250.0, 43); if (L == 0u && f > 0.6) { L = 2u; } else if (L == 2u && f < 0.4) { L = 0u; } }` : ''}
  if (L != 5u) {
    let wet = vWet(c, y, steep);
    if (${V.aspen.toFixed(4)} > 0.0 && cellHash(ci, cj, 23) < ${V.aspen.toFixed(4)} * wet * smoothstep(0.42, 0.62, lnoise(x / 70.0, z / 70.0, 25))) { L = ${ASPEN_DATA}u; H = min(H, 7.0 + 13.0 * cellHash(ci, cj, 25)); }
    else if (cellHash(ci, cj, 24) < ${V.lodgeShore.toFixed(4)} * wet * (1.0 - smoothstep(${(V.shoreM * 0.5).toFixed(2)}, ${V.shoreM.toFixed(2)}, y))) { L = 1u; }
    else if (cellHash(ci, cj, 25) < ${V.snagExtra.toFixed(4)}) { L = 5u; H *= 0.8; }
  }${V.jeffrey > 0 ? `
  if (L == 0u && cellHash(ci, cj, 28) < ${V.jeffrey.toFixed(4)}) {
    let s = H + 8.0 * (cellHash(ci, cj, 29) - 0.5);
    if (s < 12.0) { L = ${JEFFREY_DATA.young}u; r *= ${V.jeffreyR[0].toFixed(4)}; } else if (s > 34.0) { L = ${JEFFREY_DATA.old}u; r *= ${V.jeffreyR[2].toFixed(4)}; } else { L = ${JEFFREY_DATA.mature}u; r *= ${V.jeffreyR[1].toFixed(4)}; }
  }` : ''}
  return vec4f(x, z, y, bitcast<f32>(packTree(max(4.0, H), r, L)));
}`;

// the outcrops' WGSL (one rule for the scatter and the terrain); nz: the caller's lattice noise (x, z, seed)
export const outcropWgsl = (V, nz) => { const [k, s, lowM, lo = 0.66] = V.outcrop; return `fn vOutcrop(x: f32, z: f32, y: f32, steep: f32) -> f32 {
  return ${k.toFixed(4)} * smoothstep(${lo.toFixed(3)}, ${(lo + 0.08).toFixed(3)}, 0.62 * ${nz}(x / ${s.toFixed(1)}, z / ${s.toFixed(1)}, 36) + 0.38 * ${nz}(x / ${(s / 3).toFixed(3)}, z / ${(s / 3).toFixed(3)}, 37))
    * smoothstep(${lowM.toFixed(1)}, ${(lowM + 40).toFixed(1)}, y) * smoothstep(${OUTCROP_STEEP[0].toFixed(3)}, ${OUTCROP_STEEP[1].toFixed(3)}, steep);
}
`; };
// the stands' patch of light and dark (a 170 m and a 55 m noise) and, with firPatch, the fir stands' blue-green against the pine
// stands' olive: × the crowns (crownK) and the far canopy over the same ground (needs stNoise: STAND_TONE_WGSL)
export const crownPatchWgsl = (V) => `fn crownPatch(xz: vec2f) -> vec3f {
  let pt = stNoise(xz.x / 170.0, xz.y / 170.0, 38) * 0.65 + stNoise(xz.x / 55.0, xz.y / 55.0, 39) * 0.35;
  ${V.firPatch > 0 ? 'let hue = mix(vec3f(1.12, 1.08, 0.88), vec3f(0.8, 0.88, 1.02), smoothstep(0.4, 0.6, stNoise(xz.x / 250.0, xz.y / 250.0, 43)));' : 'let hue = vec3f(1.0);'}
  return hue * (1.0 + ${(V.crownVar * 1.5).toFixed(4)} * (2.0 * pt - 1.0));
}
`;
// the terrain's part of a start's ground (render/terrain.js): the outcrops the scatter leaves open, or null (every other start: the
// terrain's text unchanged)
export const startGroundOf = (R) => { const V = varietyOf(R); return V.outcrop ? Object.freeze({ outcrop: V.outcrop, crownVar: V.crownVar, firPatch: V.firPatch }) : null; };
export const startGroundWgsl = (G) => (G ? `${G.crownVar > 0 ? crownPatchWgsl(G) : ''}${outcropWgsl(G, 'stNoise')}` : '');

// the draw's per-tree variety (render/forest.js; needs hash01): the lean (m across per m up, world xz) and the crown's factor
export const varietyDrawWgsl = (V = VARIETY) => `
fn treeLean(seed: u32) -> vec2f {
  let a = hash01(seed ^ 0x3c6ef372u) * 6.2831853; let k = hash01(seed ^ 0xa54ff53au);
  return vec2f(cos(a), sin(a)) * ${V.lean.toFixed(4)} * k * k * k;   // most trees nearly straight, a few leaning
}
fn crownJit(seed: u32) -> f32 { return 1.0 + ${V.crownJit.toFixed(4)} * (2.0 * hash01(seed ^ 0x510e527fu) - 1.0); }${V.crownVar > 0 ? `
// a crown's own colour (crownVar): its value and hue by its own hash, its age (the data layer: the Jeffrey pines young, mature, old;
// the white fir), and the stand's patch of light and dark (a 170 m noise); × the tree's hue
fn crownK(seed: u32, dl: u32, xz: vec2f) -> vec3f {
  let v = 1.0 + ${V.crownVar.toFixed(4)} * (2.0 * hash01(seed ^ 0x2545f491u) - 1.0);
  let hk = 2.0 * hash01(seed ^ 0x9b05688cu) - 1.0;
  var k = (vec3f(1.0) + ${(V.crownVar * 0.45).toFixed(4)} * hk * vec3f(0.5, 0.1, -1.0)) * v;
  if (dl == ${JEFFREY_DATA.old}u) { k *= vec3f(1.05, 1.0, 0.86) * 0.97; }   // an old Jeffrey: a sparse, grey-olive crown
  else if (dl == ${JEFFREY_DATA.young}u) { k *= vec3f(0.92, 1.02, 0.96); }   // a young one: a deeper, denser green
  else if (dl == 2u) { k *= vec3f(0.8, 0.88, 1.06); }   // a white fir: a dark blue-green cone
  return k * crownPatch(xz);
}
${crownPatchWgsl(V)}` : ''}
fn standK(xz: vec2f, d: f32) -> vec3f { return ${V.tone === false ? 'vec3f(1.0)' : 'standToneAt(xz, d)'}; }   // (the A/B's flat stand: tone false)`;

// the stand's tone at (x, z) (world m): × the needles' albedo (the cards', the near trees' and the far canopy's: one rule); d: the
// tree's distance from the eye (m; the warm box's tone by it, warmNear), Infinity (the default) the far stand's.
// JS twin for the tests.
export function standTone(x, z, d = Infinity) {
  const s = TONE.scale, a = 0.65 * vnoise(x / s, z / s, 31) + 0.35 * vnoise(x / (s / 4), z / (s / 4), 32), b = vnoise(x / (s * 0.7), z / (s * 0.7), 33);
  const hk = 2 * a - 1, vk = 2 * b - 1;
  const v = 1 + TONE.value * vk;
  const m = warmAt(x, z) * warmNear(d), w = (i) => 1 + (WARM.k[i] - 1) * m;
  return [(1 + TONE.hue * hk * 0.6) * v * w(0), (1 + TONE.hue * hk * 0.15) * v * w(1), (1 - TONE.hue * hk) * v * w(2)];
}
// the WGSL (self-contained: its own hash, so the terrain can take it too)
export const STAND_TONE_WGSL = `
fn stHash(i: i32, j: i32, k: i32) -> f32 {
  var h = (bitcast<u32>(i) * 73856093u) ^ (bitcast<u32>(j) * 19349663u) ^ (bitcast<u32>(k) * 83492791u);
  h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u;
  return f32(h >> 8u) / 16777216.0;
}
fn stNoise(x: f32, z: f32, s: i32) -> f32 {
  let xi = floor(x); let zi = floor(z); let u = x - xi; let v = z - zi; let uu = u * u * (3.0 - 2.0 * u); let vv = v * v * (3.0 - 2.0 * v);
  let i = i32(xi); let j = i32(zi);
  let a = stHash(i, j, s); let b = stHash(i + 1, j, s); let c = stHash(i, j + 1, s); let d = stHash(i + 1, j + 1, s);
  return a + (b - a) * uu + (c - a) * vv + (a - b - c + d) * uu * vv;
}
fn standWarm(xz: vec2f) -> vec3f {
  let m = smoothstep(${(WARM.x0 - WARM.edge).toFixed(1)}, ${WARM.x0.toFixed(1)}, xz.x) * (1.0 - smoothstep(${WARM.x1.toFixed(1)}, ${(WARM.x1 + WARM.edge).toFixed(1)}, xz.x))
    * smoothstep(${(WARM.z0 - WARM.edge).toFixed(1)}, ${WARM.z0.toFixed(1)}, xz.y) * (1.0 - smoothstep(${WARM.z1.toFixed(1)}, ${(WARM.z1 + WARM.edge).toFixed(1)}, xz.y));
  return vec3f(1.0) + (vec3f(${WARM.k.map((q) => q.toFixed(3)).join(', ')}) - vec3f(1.0)) * m;
}
fn standBase(xz: vec2f) -> vec3f {
  let s = ${TONE.scale.toFixed(1)};
  let a = 0.65 * stNoise(xz.x / s, xz.y / s, 31) + 0.35 * stNoise(xz.x / (s * 0.25), xz.y / (s * 0.25), 32);
  let b = stNoise(xz.x / (s * 0.7), xz.y / (s * 0.7), 33);
  let hk = 2.0 * a - 1.0; let v = 1.0 + ${TONE.value.toFixed(4)} * (2.0 * b - 1.0);
  return vec3f(1.0 + ${TONE.hue.toFixed(4)} * hk * 0.6, 1.0 + ${TONE.hue.toFixed(4)} * hk * 0.15, 1.0 - ${TONE.hue.toFixed(4)} * hk) * v;
}
fn standTone(xz: vec2f) -> vec3f { return standBase(xz) * standWarm(xz); }
// a tree's, d m from the eye: the warm box's tone grows in with the distance (WARM.near)
fn standToneAt(xz: vec2f, d: f32) -> vec3f { return standBase(xz) * mix(vec3f(1.0), standWarm(xz), smoothstep(${WARM.near[0].toFixed(1)}, ${WARM.near[1].toFixed(1)}, d)); }
// the far canopy past the grid: granite breaking it on the steeper faces (the scatter's rock rule, its default knobs)
fn canopyRock(xz: vec2f, steep: f32) -> f32 { return ${VARIETY.rock.toFixed(4)} * smoothstep(${VARIETY.rockSlope[0].toFixed(4)}, ${VARIETY.rockSlope[1].toFixed(4)}, steep) * smoothstep(0.38, 0.62, stNoise(xz.x / 90.0, xz.y / 90.0, 23)); }`;
