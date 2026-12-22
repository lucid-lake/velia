// The forest (M5b): Tahoe's conifers as instanced impostor cards, baked at load on the GPU, culled on the GPU, drawn
// with one indirect draw.
//   Trees: v1's real lidar crowns round Emerald Bay (99,818 trees, 581,292 shrubs: v2/forest/format.js, packed by
//   tools/v2-forest-pack.mjs from v1's own placement) and, round the box out to v1's rule region, the rules' trees on
//   the GPU from the same cover grids and heights the terrain draws (v2/forest/scatter.js). Past the cards' range the
//   terrain's canopy colour carries the forest (render/terrain.js forestNear: the floor under drawn trees, the canopy
//   as they thin).
//   The cards (T5): 7 trees (Jeffrey pine, lodgepole, white fir, red fir, incense cedar, a snag, a manzanita) built as
//   meshes on the CPU (v2/forest/trees.js: Cold Smoke's boughs, sprays and curtains, MIT), plus (T1) a young
//   and an old tree for the pine and the two firs, picked per tree in the draw (13 layers), drawn once into an atlas:
//   12 azimuths × 3 elevations (0°, 30°, 60°) a tree and its top view (air mode: ABOVE), the needles cut per pixel; the atlas keeps the true normal + alpha,
//   and the depth, ao, tone and bark, no colour (TREE_BAKE_WGSL → CARD_DOWN → CARD_DILATE; a layer a frame on a live
//   page, then the mips). A card faces the camera in the tree's own unit frame; its pixels mix the frames round the
//   view (2 azimuths × 2 elevations; their alphas mixed, then cut), then the species' colour lit here by the M1 sun and
//   sky (Cold Smoke's needle light and own shade), then the aerial perspective. Alpha to coverage under MSAA 4.
//   Per frame: the CPU picks the tiles in range and in the frustum (v2/forest/lod.js); the 'forest' compute pass resets
//   the indirect arguments and culls every instance of those tiles (distance thinning with widening, a pixel floor, the
//   frustum, the lake guard), appending the survivors; the scene pass draws them after the terrain.
//   Stream events (never a frame's own work): a file landed (its slices uploaded ≤ 1 MB a frame), a height or cover grid
//   swapped (the place pass sets every lidar crown's ground and drops any in the lake; the scatter re-runs).
// Nothing is created in a frame: every buffer, texture and bind group is made here; pipelines are built at load.
import { dayFrame, daySource } from './daylight.js';
import { UNDER_STATE } from './underState.js';
import { wgslStruct } from '../engine/uniforms.js';
import { ATMO_WGSL, SKY_READ, AP_READ, LAND_SKY, LAND_LOOK } from './sky.js';
import { TERRAIN_BIND, TERRAIN_HEIGHT, COVER_BIND, GROUND_WGSL } from './terrain.js';
import { frustumPlanes, boxInFrustum, TREE } from '../terrain/quadtree.js';
import { FOREST, REGION, regionSlots, MAX_TILES, createTilePicker, AIR_THIN, SOURCE, airReach, AIR_CARDS, AIR_VIEW, AIR_FADE } from '../forest/lod.js';
import { scatterWgsl, AIR_FILL, airFillRegion, airFillReach, airFillWindow } from '../forest/scatter.js';
import { N_LAYERS, packBits } from '../forest/format.js';
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';   // M5c: the terrain's shadow on the cards
import { ASPEN_DATA } from '../forest/variety.js';
import { buildAll, SPECIES, SPECIES_LAYER, VARIANTS, VARIANT_SPREAD, VARIANT_SALT, FL, DATA_EXTRA, PLACE_ASPEN_BOXES, ANCHOR, txsOf } from '../forest/trees.js';   // T5: the trees as meshes, photographed into the atlas
import { TOWNS_BIND, TOWNS_READ } from '../towns/wgsl.js';   // 10a: no tree on a ski run, Hwy 89 or its cut (v1's keepOut)
import { SWAY, SWAY_WGSL } from '../forest/sway.js';   // the trees sway in the one wind (v1's main bending)
import { WIND_READ_WGSL } from './windWater.js';   // the local wind (sim/windTex.js), the water's own texture
import { WIND_TEX } from '../sim/windTex.js';
import { createCanopy } from './canopy.js';
import { createCanopyMap } from './canopyMap.js';   // air mode: the trees' shade and shadows on the ground round the eye
import { AIR_STEPS } from '../engine/quality.js';   // air mode's steps the ladder may give up: the canopy map's texel, the density
// the near trees (LOD0): the real meshes for the trees big on the screen
import { NEAR, NEAR_CAP_MAX, NEAR_FADE_S, NEAR_PART, SLOT_BITS, LAYER_SHIFT, DIST_Q, NEAR_SHARE_WGSL, mergeMeshes } from '../forest/near.js';   // T3: the far forest's canopy grid, splatted from these same records
import { NIGHT } from '../sim/night.js';
import { VARIETY, varietyOf, varietyDrawWgsl, STAND_TONE_WGSL, yardVary } from '../forest/variety.js';   // per tree: lean, crown width; per stand: tone   // feat/v2-night-clouds: the tree line's night light (NIGHT.treeNight)

export const ATLAS = Object.freeze({ az: 12, el: [0, 30, 60] });
// the view from above (air mode only: U.air.x): each tree's crown photographed straight down into a tile of its own (the top
// texture: one frame a tree, as every azimuth sees the same crown from above), past the 60° row; the card lies flat on the crown
// from flat[0]° to flat[1]° of the view's elevation, and the frames are picked by the card's own elevation (60° to 90° blends the
// 60° row into the top), so a tree seen from above shows its round crown, never its 60° picture laid on the ground as a lean.
// The top tile is read bias mips coarser (its whorls' points round off and its edge's normals soften: a crown from above is an
// uneven disc, not a star with a dark rim), and each tree's crown from above takes its own value (± tone).
// Looking steeply down (the camera's pitch past look[0]° to look[1]°: U.air.z), the cards lie flat from down[0]° to down[1]° already,
// so the tall trees at the frame's edges show their crowns, not their sides stretched outward like fallen trees. From above a conifer
// stand reads dark olive (the sky's blue on the needles' tops made the crowns teal): each crown's value × value, its cast at least
// oliveMin of the way to olive; from the side in air mode the same grade at the share `side`, so cards and near meshes agree;
// a conifer's crown from above (TOP_CROWN_WGSL, baked into the top tile) is a cone off its leader, as a real stand's from a drone, never
// round clumps (from the air those read as broccoli): its slope out from the leader (cone), its bough tiers as spokes round it (spokes:
// how many, spokeDark the light left between them, spokeRag how far their tips reach past the outline, spokeTone their tone), the
// outline lopsided (lop) and soft with needles (fringe: the needles' reach over the crown's radius); on its face the needles' grain
// (tuft: how many across the crown's radius, each a bump: needle its slope, tuftDark the light left between them);
// lit: the crown's value on the sun's far side and on its sun side (a gradient across the cone);
// lift: under a low sun the needles' sky light × (1 + sky) and their sun × (1 + sun) (the stand's own shade takes a grazing sun; the
// sun's share small, so a lit side stays a warm olive, never a lime fan; the stems and snags keep their own light);
// spread: a crown's width once its card lies flat, over its own (under 1: from high up the cards are crowns among the canopy surface's,
// not wide balls over it); nearUp: the near meshes' band's growth on the screen looking straight down
export const ABOVE = Object.freeze({
  flat: [65, 75], down: [30, 50], look: [60, 80], lit: Object.freeze([0.45, 1.35]), side: 0.65, lift: Object.freeze({ sky: 2.0, sun: 0.8 }), liftSun: Object.freeze([0.1, 0.35]),
  spread: 0.8, nearUp: 6, bias: 0.0,
  lop: 0.5, fringe: 0.3, cone: 1.1, needle: 1.2, tuft: 16, tuftDark: 0.2, spokes: 11, spokeDark: 0.15, spokeRag: 0.35, spokeTone: 0.2,
  tone: 0.15, value: 1.3, oliveMin: 0.6, olive: Object.freeze([1.0, 1.0, 0.8]),
});
// the view's weight for ABOVE.down from the sine of its pitch below the horizon: 0 under look[0]°, 1 past look[1]°
export function lookDown(sinDown) {
  const a = Math.sin(ABOVE.look[0] * Math.PI / 180), b = Math.sin(ABOVE.look[1] * Math.PI / 180), t = Math.min(1, Math.max(0, (sinDown - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
// the trees' shapes in their unit frame (height 1): crown base cb, the crown's widest radius rho, the frame's half
// width R (≥ rho), the kind (0 pine clumps, 1 fir whorls, 2 cedar, 3 snag, 4 shrub dome), tiers, droop, trunk radius;
// the needle and bark albedos (linear: v1's species colours, src/forest/species.js). (the near cards
// read as game assets, a lime-green fir): every needle darker and greyer (Jeffrey pine a dark grey-green, the firs a dark
// blue-green, the cedar no longer yellow-green), the pine's bark the Jeffrey's cinnamon plates, the red fir's redder
// T1: a frame wide enough for the whole crown (R = the mesh's reach + about 0.01: the bake clips no bough;
// v2/tests/forest-trees.test.mjs), rho the crown's widest radius as built (so a lidar crown maps onto the tree's own
// width); quieter bark (the pine's and the cedar's toward grey-brown, the red fir's less red) and a weathered grey-brown snag (never
// a pale pole among the dark crowns from the air); then the six variants (layers 7–12: forest/trees.js SPECIES), each with its species' colours
const BASE_SHAPES = [
  { id: 'pine', cb: 0.40, rho: 0.19, R: 0.22, kind: 0, tiers: 10, droop: 0.12, trunk: 0.018, needle: [0.030, 0.043, 0.036], bark: [0.20, 0.125, 0.085] },
  { id: 'lodgepole', cb: 0.45, rho: 0.11, R: 0.15, kind: 0, tiers: 12, droop: 0.05, trunk: 0.017, needle: [0.032, 0.047, 0.034], bark: [0.22, 0.18, 0.14] },
  { id: 'whitefir', cb: 0.05, rho: 0.215, R: 0.268, kind: 1, tiers: 16, droop: 0.22, trunk: 0.020, needle: [0.024, 0.038, 0.027], bark: [0.24, 0.23, 0.21] },
  { id: 'redfir', cb: 0.07, rho: 0.195, R: 0.246, kind: 1, tiers: 18, droop: 0.18, trunk: 0.020, needle: [0.021, 0.034, 0.026], bark: [0.19, 0.12, 0.09] },
  { id: 'cedar', cb: 0.04, rho: 0.215, R: 0.27, kind: 2, tiers: 14, droop: 0.0, trunk: 0.026, needle: [0.033, 0.047, 0.030], bark: [0.22, 0.12, 0.08] },
  { id: 'snag', cb: 0.55, rho: 0.09, R: 0.12, kind: 3, tiers: 7, droop: 0.1, trunk: 0.024, needle: [0.16, 0.13, 0.105], bark: [0.16, 0.13, 0.105] },
  { id: 'shrub', cb: 0.0, rho: 1.0, R: 1.12, kind: 4, tiers: 4, droop: 0.0, trunk: 0.06, needle: [0.027, 0.036, 0.017], bark: [0.17, 0.12, 0.09] },   // manzanita and huckleberry oak in the stand's half-light: v1's leaf hue (species.js 0.105, 0.138, 0.066), darker than the pines' lit needles so the brush never reads lime on bare ground
];
const variant = (id, of, o) => ({ ...BASE_SHAPES.find((s) => s.id === of), id, ...o });
export const SHAPES = Object.freeze([...BASE_SHAPES,
  variant('pine-young', 'pine', { cb: 0.24, rho: 0.17, R: 0.205 }),
  variant('pine-old', 'pine', { cb: 0.45, rho: 0.21, R: 0.245, trunk: 0.016 }),
  variant('whitefir-young', 'whitefir', { cb: 0.03, rho: 0.18, R: 0.222 }),
  variant('whitefir-old', 'whitefir', { cb: 0.08, rho: 0.225, R: 0.28 }),
  variant('redfir-young', 'redfir', { cb: 0.04, rho: 0.165, R: 0.202 }),
  variant('redfir-old', 'redfir', { cb: 0.10, rho: 0.22, R: 0.3 }),
  // the aspen (forest/trees.js buildAspen): pale gold-green leaves (summer aspen, about 2.2 × the pine's needles, less yellow than a lawn), a white stem
  { id: 'aspen', cb: 0.36, rho: 0.21, R: 0.2, kind: 5, tiers: 11, droop: 0.0, trunk: 0.02, needle: [0.068, 0.096, 0.042], bark: [0.50, 0.50, 0.45] },
  // the aspens inside the two places' boxes: grey-green leaves (a summer aspen at midday, about 0.95 x the pine's needles: a greyer crown among the
  // pines, never a lime ball), a white stem; forest/trees.js's lobed crown
  { id: 'aspen-place', cb: 0.36, rho: 0.21, R: 0.2, kind: 5, tiers: 11, droop: 0.0, trunk: 0.02, needle: [0.029, 0.039, 0.027], bark: [0.42, 0.42, 0.38] },
  // the Jeffrey pines (forest/trees.js): the pine's needles, a thicker stem (an old Jeffrey's trunk is 1 m and more), its bark a
  // weathered grey red-brown (the plates' deep fissures and their grey bloom: the bare stems read dark red-brown in the stand's
  // shade, never orange poles). open: the old tree's open crown, a few heavy limbs far apart, lets that share of the sun through
  // to the clumps on its far side (a card's own shade otherwise reads them black against the sky)
  { id: 'jeffrey', cb: 0.39, rho: 0.22, R: 0.28, kind: 0, tiers: 11, droop: 0.12, trunk: 0.024, needle: [0.030, 0.043, 0.036], bark: [0.098, 0.079, 0.07] },
  { id: 'jeffrey-old', cb: 0.49, rho: 0.25, R: 0.32, kind: 0, tiers: 9, droop: 0.12, trunk: 0.026, open: 0.35, needle: [0.030, 0.043, 0.036], bark: [0.098, 0.079, 0.07] },
  { id: 'jeffrey-young', cb: 0.05, rho: 0.2, R: 0.25, kind: 0, tiers: 13, droop: 0.12, trunk: 0.02, needle: [0.030, 0.043, 0.036], bark: [0.098, 0.079, 0.07] },
].map(Object.freeze));
if (SHAPES.length !== SPECIES.length || SHAPES.some((s, l) => s.id !== SPECIES[l].id) || SPECIES_LAYER.some((d, l) => (d >= N_LAYERS && !DATA_EXTRA.some((e) => e.layer === l && e.data === d)) || (l < N_LAYERS && d !== l))) throw new Error('forest: a shape per tree');
// the atlas's layers: a tree each (the data's N_LAYERS species, then the variants)
export const ATLAS_LAYERS = SHAPES.length;
export const ASPEN_LAYER = SHAPES.findIndex((s) => s.id === 'aspen');
export const ASPEN_PLACE_LAYER = SHAPES.findIndex((s) => s.id === 'aspen-place');   // the aspen's lobed crown inside PLACE_ASPEN_BOXES (treeOf)
// the instance buffer: the lidar's trees, its shrubs, then the region's slots (fixed offsets: the tile picker's)
export const CAP = Object.freeze({ trees: 131072, shrubs: 655360, yard: 32768 });   // yard: the trees beside the buildings (setYard)
export const LIDAR_MIN_Y = 1.0;   // v1's LIDAR_LAND.minY: a crown under this (m above the lake) is no tree
const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));
// the lidar's crown radius (a local-maximum segmentation) runs small against the canopy-height model's cover (71 % of the
// box's 1 m cells ≥ 2 m high, terrain/forest/chm.json): a card is drawn this much wider
export const CROWN_K = 1.35;
// T1: the widest a card is drawn, over its height (the lidar crown r × CROWN_K / rho, clamped): was 1.6
export const SXZ_MAX = 2.2;
const v3 = (a) => `vec3f(${a.map(f).join(', ')})`;
// T5: the card's alpha cut (the frames' falling alphas mixed: inside the outline 0.5 + 0.5 × the share filled) and the
// needle light's colour through the needles (× the albedo: Cold Smoke's (0.045, 0.060, 0.016) over its needle albedo, a
// warm green). fix(v2) terrain shadow: the ground's bounce (0.1 of the level ground's sun + sky) left: the sky's harmonics
// (render/sky.js skyIrrN) carry the light from under the horizon now, as v1's environment does
export const CARD_CUT = 0.6;
// T1: sunSide (the sun on the lit side, × 1.3), tips (the outer sprays' extra sun), skyFloor (the sky the crown's deepest sees)
// 2026-12-02: the light through the needles less yellow, the lit side and tips quieter, the crown's inside darker (its own shade)
// farNight: the far crowns' night lift (render/sky.js farTreeNight, NIGHT.farTree) × this on the needles: the darker needles
// (about two thirds of the earlier green) need it to keep the far tree line at 21:36 off black; it puts the
// needles' night light where NIGHT.farTree aims (a very dark green against the water and the sky: 2,13,19 on terrainShadow's
// night box, still a silhouette at 0.53 of the sky's luma); stems and snags keep a quarter; dusk and day unchanged (× the night squared)
// redLo, redHi: the sun's red-to-green ratio over which the needles' red reflectance falls by redCut (the bark by half of it);
// spacing: a closed stand's gap between crowns (m), the grazing sun's shadow line; standK: its share of the crowns' sun at the most;
// stemSun: the sun's sines over which that shadow line leaves a bare stem (the needles' from 0.1 to 0.2)
export const TREE_LIGHT = Object.freeze({ trans: [1.15, 1.3, 0.62], sunSide: 1.15, tips: 0.18, skyFloor: 0.16, farNight: 1.8, redLo: 1.25, redHi: 2.4, redCut: 0.6, spacing: 12, standK: 0.6, stemSun: Object.freeze([0.3, 0.6]) });

const SHAPES_WGSL = `
struct Shape { cb: f32, rho: f32, R: f32, kind: f32, tiers: f32, droop: f32, trunk: f32, pad: f32 }
const SH: array<Shape, ${ATLAS_LAYERS}> = array<Shape, ${ATLAS_LAYERS}>(${SHAPES.map((s) => `Shape(${f(s.cb)}, ${f(s.rho)}, ${f(s.R)}, ${f(s.kind)}, ${f(s.tiers)}, ${f(s.droop)}, ${f(s.trunk)}, 0.0)`).join(', ')});
const NA = ${ATLAS.az}u; const NE = ${ATLAS.el.length}u; const AZS = ${(2 * Math.PI / ATLAS.az).toFixed(7)}; const ELS = ${(ATLAS.el[1] * Math.PI / 180).toFixed(7)};
const EMAX = ${(ATLAS.el[ATLAS.el.length - 1] * Math.PI / 180).toFixed(7)}; const ETOP = ${(Math.PI / 2).toFixed(7)};
// the frame's window in the tree's unit frame for view elevation e: u ∈ [−R, R], v ∈ [−R|sin e|, cos e + R|sin e|]
fn vWin(e: f32, R: f32) -> vec2f { let s = abs(sin(e)); return vec2f(-R * s, cos(e) + R * s); }
fn viewBasis(d: vec3f, right: ptr<function, vec3f>, up: ptr<function, vec3f>) {
  let h = length(d.xz);
  *right = select(vec3f(1.0, 0.0, 0.0), vec3f(d.z, 0.0, -d.x) / max(h, 1e-6), h > 1e-4);
  *up = cross(d, *right);
}
// frame (fa, fe)'s view direction (from the tree toward the camera)
fn frameDir(fa: u32, fe: u32) -> vec3f { let a = f32(fa) * AZS; let e = f32(fe) * ELS; return vec3f(cos(e) * sin(a), sin(e), cos(e) * cos(a)); }`;

const HASH_WGSL = `
fn hashU(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn hash01(x: u32) -> f32 { return f32(hashU(x) >> 8u) / 16777216.0; }
// a tree's own seed from its position (the quarter-metre lattice of the data, world-anchored)
fn treeSeed(x: f32, z: f32) -> u32 { return hashU((bitcast<u32>(i32(round(x * 4.0))) * 73856093u) ^ (bitcast<u32>(i32(round(z * 4.0))) * 19349663u)); }`;

// --- the bake (T5): each tree's mesh (forest/trees.js) drawn into its layer, a row of 12 frames a pass, at 2 × the atlas
// size; then each texel the share of its 2 × 2 the tree fills (CARD_DOWN_WGSL), the outline grown out as a falling alpha
// (CARD_DILATE_WGSL), the mips (CARD_MIP_WGSL). The atlas keeps what the tree IS at each texel, not how it was lit:
//   A: the true normal (the tree's unit frame; a sheet's normal turned to the viewer, plus the needles' facets) +
//      the alpha (0.5 + 0.5 × the share filled inside the outline; outside it falls 0.07 a texel, "like a distance", so
//      between two frames the outline moves over instead of doubling);
//   B: the depth toward the viewer from the card's plane (± R + 0.5 of the unit frame), the light the crown keeps from its own boughs (ao × open sky:
//      the sky's share only; the sun's shade is worked out at draw time), the needles' tone, bark (1) or foliage (0).
// The needle cut and the facets are ported from Cold Smoke (src/14_trees.js treeCut, treeSurface's needle normal; MIT,
// Copyright (c) 2026 Huisky: the notice in forest/trees.js); the tufts and the leaves are ours.
const BAKE_COMMON = `
const DRZ = 1.5;   // the bake's depth range (unit frame): the widest frame (the shrub's 1.12) fits
struct BK { layer: u32, fe: u32, H: f32, R: f32 }
@group(0) @binding(0) var<uniform> P: BK;`;
// a pine's needle cluster (tuftCut): how many shoots lie on a sheet, how far from its middle their points stand (over the cluster's
// radius), a shoot's length and half-width (over the radius, lo to hi), the needles' pitch along it (m) and the light the cluster's
// middle keeps (core)
export const TUFT = Object.freeze({ shoots: 6, spread: 0.5, len: Object.freeze([0.5, 0.8]), wid: Object.freeze([0.2, 0.3]), needle: 0.014, core: 0.45 });
export const TREE_CUT_WGSL = `
fn hash11(x: f32) -> f32 { var p = fract(x * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn hash21(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// where along a spray a point lies, counted in its branchlets (Cold Smoke's sprayAt)
fn sprayAt(tx: vec4f, sd: f32) -> f32 {
  return (tx.x + 0.030 * sin(tx.y * 21.0 + sd * 5.0) + 0.018 * sin(tx.x * 33.0 + sd * 3.0) - abs(tx.y) * 0.9) / 0.115 + sd * 0.37;
}
// how much of a pixel a sheet of twigs fills (Cold Smoke's treeCut, the snow's line taken out); fw: a pixel's width on
// the sheet (m)
fn sprayCut(tx: vec4f, sd: f32, fw: f32) -> f32 {
  let ap = fw / 0.115;
  if (ap > 1.2) { return step(tx.z, 0.80); }
  let s = sprayAt(tx, sd); let k = floor(s); let f = abs(s - k - 0.5);
  let h = hash11(k + sd * 17.0);
  let e = tx.z / (0.78 + 0.22 * h);
  let comb = abs(fract(abs(tx.y) * 62.0 + h * 7.0) - 0.5) * 2.0;
  let wid = mix(0.60, 0.13, smoothstep(0.30, 1.0, e)) * (0.75 + 0.5 * fract(h * 7.3)) * mix(0.70 + 0.60 * comb, 1.0, saturate(fw * 60.0));
  var fine = saturate((wid - f) / max(ap, 0.001) + 0.5) * step(e, 1.0);
  let s2 = (tx.x - abs(tx.y) * 0.5 + 0.022 * sin(tx.y * 27.0 + sd * 9.0)) / 0.083 + sd * 0.71; let k2 = floor(s2); let f2 = abs(s2 - k2 - 0.5);
  let e2 = tx.z / (0.50 + 0.38 * hash11(k2 + sd * 23.0));
  fine = max(fine, saturate((mix(0.52, 0.10, smoothstep(0.25, 1.0, e2)) - f2) / max(fw / 0.083, 0.001) + 0.5) * step(e2, 1.0));
  return mix(fine, step(tx.z, 0.80), smoothstep(0.45, 1.2, ap));
}
// a curtain: strands a hand apart, of different lengths, thinning toward their ends (Cold Smoke's)
fn curtainCut(tx: vec4f, sd: f32, fw: f32) -> f32 {
  let ap3 = fw / 0.06;
  if (ap3 > 1.2) { return step(tx.z, 0.62); }
  let c3 = (tx.x + 0.012 * sin(tx.y * 19.0 + sd * 7.0)) / 0.06 + sd * 0.61; let k3 = floor(c3); let f3 = abs(c3 - k3 - 0.5);
  let e3 = tx.z / (0.35 + 0.65 * hash11(k3 + sd * 13.0));
  var fine3 = saturate((0.46 * (1.0 - 0.6 * e3) - f3) / max(ap3, 0.001) + 0.5) * step(e3, 1.0);
  let c4 = (tx.x - 0.010 * sin(tx.y * 23.0 + sd * 4.0)) / 0.043 + sd * 0.29; let k4 = floor(c4); let f4 = abs(c4 - k4 - 0.5);
  let e4 = tx.z / (0.20 + 0.50 * hash11(k4 + sd * 31.0));
  fine3 = max(fine3, saturate((0.42 * (1.0 - 0.6 * e4) - f4) / max(fw / 0.043, 0.001) + 0.5) * step(e4, 1.0));
  return mix(fine3, step(tx.z, 0.62), smoothstep(0.45, 1.2, ap3));
}
// a pine's needle cluster: a twig's end shoots, each a brush of needles slanting forward along it, lying every way across the
// sheet from their own points (never one star of needles from the middle), dense at each shoot's axis and ragged at its sides
// (tx.xy metres from the sheet's middle, tx.z the cluster's radius)
fn tuftCut(tx: vec4f, sd: f32, fw: f32) -> f32 {
  let q = tx.xy / tx.z;
  if (dot(q, q) > 1.0) { return 0.0; }
  let ap = fw / ${TUFT.needle};
  var c = 0.0;
  for (var i = 0; i < ${TUFT.shoots}; i++) {
    let h1 = hash11(sd * 3.1 + f32(i) * 7.13); let h2 = hash11(sd * 5.7 + f32(i) * 3.31); let h3 = hash11(sd * 1.3 + f32(i) * 11.7);
    let ba = h1 * 6.2831853; let da = h3 * 6.2831853;
    let d = vec2f(cos(da), sin(da)); let len = ${TUFT.len[0]} + ${TUFT.len[1] - TUFT.len[0]} * h2;
    let p = q - vec2f(cos(ba), sin(ba)) * ${TUFT.spread} * sqrt(h2) + d * len * 0.5;
    let t = dot(p, d) / len; let w = abs(dot(p, vec2f(d.y, -d.x)));
    let hw = (${TUFT.wid[0]} + ${TUFT.wid[1] - TUFT.wid[0]} * h1) * smoothstep(-0.12, 0.2, t) * (1.0 - smoothstep(0.7, 1.05, t));
    if (hw <= 0.0 || w > hw) { continue; }
    // the needles: lines slanting forward from the shoot's axis, each its own length, thinner toward its tip
    let sN = (t * len - w * 0.8) * tx.z / ${TUFT.needle} + h3 * 9.0; let k = floor(sN); let f = abs(sN - k - 0.5);
    let e = w / (hw * (0.6 + 0.4 * hash11(k + sd * 17.0 + f32(i) * 31.0)));
    let fine = saturate((mix(0.42, 0.06, pow(saturate(e), 0.7)) - f) / max(ap, 1e-3) + 0.5) * step(e, 1.0);
    c = max(c, mix(fine, step(e, 0.42), smoothstep(0.45, 1.2, ap)));
  }
  return c;
}
// a needle cluster's own shade: its middle, where the shoots cross, keeps TUFT.core of the sky and the sun its rim takes
fn tuftCore(kind: f32, tx: vec4f) -> f32 {
  if (kind < 3.5 || kind > 4.5) { return 1.0; }
  return mix(${TUFT.core}, 1.0, smoothstep(0.15, 0.85, length(tx.xy) / max(tx.z, 1e-4)));
}
// the manzanita's leaves: small ovals, two offset grids of them, each turned its own way; ragged at the sheet's rim
fn leafCut(tx: vec4f, sd: f32, fw: f32) -> f32 {
  let sp = 0.05;
  if (fw > sp * 1.2) { return step(tx.z, 0.72); }
  var c = 0.0;
  for (var s = 0; s < 2; s++) {
    let g = tx.xy / sp + vec2f(sd * 0.37, sd * 0.61) + select(vec2f(0.0), vec2f(0.5), s == 1);
    let ci = floor(g); let h = hash21(ci + vec2f(sd * 7.0, f32(s) * 13.0)); let h2 = hash21(ci + vec2f(3.7, sd));
    let ang = h * 6.2831853; let cs = cos(ang); let sn = sin(ang);
    let f = fract(g) - 0.5 + (vec2f(h2, h) - 0.5) * 0.3;
    let q = vec2f(f.x * cs + f.y * sn, -f.x * sn + f.y * cs) / vec2f(0.40, 0.24) / (0.8 + 0.35 * h2);
    let l = length(q);
    c = max(c, saturate((1.0 - l) * sp * 0.27 / max(fw, 1e-4) + 0.5) * step(tx.z / (0.70 + 0.30 * h), 1.0));
  }
  return c;
}`;
// the noise the bake and the near trees share (a 3D value noise on the integer lattice)
const TREE_NOISE_WGSL = `
fn h3(p: vec3i) -> f32 { return f32(hashU((bitcast<u32>(p.x) * 73856093u) ^ (bitcast<u32>(p.y) * 19349663u) ^ (bitcast<u32>(p.z) * 83492791u)) >> 8u) / 16777216.0; }
fn vn3(x: vec3f) -> f32 {
  let i = vec3i(floor(x)); let t = fract(x); let u = t * t * (3.0 - 2.0 * t);
  let a = mix(mix(h3(i), h3(i + vec3i(1, 0, 0)), u.x), mix(h3(i + vec3i(0, 1, 0)), h3(i + vec3i(1, 1, 0)), u.x), u.y);
  let b = mix(mix(h3(i + vec3i(0, 0, 1)), h3(i + vec3i(1, 0, 1)), u.x), mix(h3(i + vec3i(0, 1, 1)), h3(i + vec3i(1, 1, 1)), u.x), u.y);
  return mix(a, b, u.z);
}`;
// what a tree IS at a point of its mesh (the bake's and the near trees' one rule): the needles' cut, the true normal, the
// tone, bark. bp: the point in the unit frame; n0: the vertex's normal; Ng: the face's normal turned to the viewer; mat,
// tx: the vertex's (forest/trees.js); layer, H: the tree's layer and model height; fwp: a pixel's width on the pattern (m)
const TREE_SURF_WGSL = `${TREE_NOISE_WGSL}
struct TreeSurf { cut: f32, fc: f32, N: vec3f, tone: f32, bark: f32 }
fn treeSurf(bp: vec3f, n0: vec3f, Ng: vec3f, mat: vec4f, tx: vec4f, layer: u32, H: f32, fwp: f32) -> TreeSurf {
  let k = mat.x; let sd = mat.w;
  let bark = k > 2.5 && k < 3.5;
  let N0 = normalize(n0);
  let fc = dot(N0, Ng);
  let txp = vec4f(tx.xy * tx.w, tx.z, 0.0);
  var cut = 1.0;
  if (k < 1.5) { cut = sprayCut(txp, sd, fwp); }
  else if (k < 2.5) { cut = curtainCut(txp, sd, fwp); }
  else if (k > 3.5 && k < 4.5) { cut = tuftCut(tx, sd, fwp); }
  else if (k > 4.5) { cut = leafCut(tx, sd, fwp); }
  // the true normal: a sheet's own, turned to face the viewer through its face only (its lean is kept), then the
  // needles' thousand small facets (Cold Smoke's N + (detail − 0.5)·1.1; 1.9 a metre)
  var N = N0;
  if (!bark) { N = N0 - 2.0 * min(fc, 0.0) * Ng; }
  let pm = bp * H;   // model metres
  let q = pm * select(1.9, 9.0, layer == 6u);   // (the shrub's leaves cluster finer)
  let fac = vec3f(vn3(q), vn3(q + vec3f(17.3, 5.1, 2.9)), vn3(q + vec3f(3.7, 41.7, 11.3))) - 0.5;
  N = normalize(N + fac * select(select(1.1, 0.8, k > 4.5), 0.3, bark));
  // the needles' tone: a broad patchiness, the bough's own, more open boughs a little fresher; bark its plates
  var tone = saturate(0.55 * vn3(pm * 0.23 + vec3f(3.1, 0.0, 7.7)) + 0.30 * hash11(sd * 1.37 + f32(layer)) + 0.20 * mat.z);
  if (bark) {
    // plated bark: irregular plates a hand to a forearm long, up the stem, split by dark fissures; each plate its own shade
    let pq = pm * vec3f(3.2, 0.85, 3.2) + vec3f(f32(layer) * 7.0);
    let pl = vn3(pq); let fis = smoothstep(0.08, 0.2, abs(pl - 0.5) * (1.0 + vn3(pq * 2.3)));
    tone = saturate((0.25 + 0.75 * fis) * (0.65 + 0.45 * vn3(pq * 0.5 + vec3f(5.0))) * (0.85 + 0.3 * vn3(pm * 14.0)));
    if (sd < -1.5) { tone = 0.08 + 0.12 * vn3(pm * 6.0); }   // a dead bough: weathered dark wood, no live bark's colour
    if (layer == ${ASPEN_LAYER}u || layer == ${ASPEN_PLACE_LAYER}u) { tone = (0.78 + 0.22 * vn3(pm * vec3f(2.0, 0.6, 2.0))) * (1.0 - 0.8 * smoothstep(0.74, 0.84, vn3(pm * vec3f(7.0, 2.2, 7.0) + vec3f(9.0)))); }   // the aspen: smooth white bark, dark eyes and scars
  }
  return TreeSurf(cut, fc, N, tone, select(0.0, 1.0, bark));
}`;
export const TREE_BAKE_WGSL = `${HASH_WGSL}
${SHAPES_WGSL}
${BAKE_COMMON}
${TREE_CUT_WGSL}
${TREE_SURF_WGSL}
struct VI { @location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) mat: vec4f, @location(3) tx: vec4f }
struct VO {
  @builtin(position) clip: vec4f,
  @location(0) n: vec3f, @location(1) bp: vec3f, @location(2) mat: vec4f, @location(3) tx: vec4f,
  @location(4) ud: vec2f,                          // the frame's u (the tile's own cut) and the depth toward the viewer
  @location(5) @interpolate(flat) fdir: vec3f,     // the frame's view direction (toward the viewer)
}
// one instance a frame of the row: an orthographic view of the unit frame into its tile
@vertex fn vs(a: VI, @builtin(instance_index) fa: u32) -> VO {
  let dir = frameDir(fa, P.fe); var right: vec3f; var up: vec3f; viewBasis(dir, &right, &up);
  let w = vWin(f32(P.fe) * ELS, P.R);
  let u = dot(a.pos, right); let v = dot(a.pos, up); let d = dot(a.pos - vec3f(0.0, 0.5, 0.0), dir);   // the depth from the card's plane (through the crown's middle, as the draw stands it)
  var o: VO;
  o.clip = vec4f((f32(fa) + (u + P.R) / (2.0 * P.R)) / f32(NA) * 2.0 - 1.0, 1.0 - (w.y - v) / (w.y - w.x) * 2.0, 0.5 - d / (2.0 * DRZ), 1.0);
  o.n = a.nrm; o.bp = a.pos; o.mat = a.mat; o.tx = a.tx; o.ud = vec2f(u, d); o.fdir = dir;
  return o;
}
struct FO { @location(0) a: vec4f, @location(1) b: vec4f }
@fragment fn fs(v: VO) -> FO {
  if (abs(v.ud.x) > P.R) { discard; }   // the next frame's tile
  var Ng = normalize(cross(dpdx(v.bp), dpdy(v.bp))); if (dot(Ng, v.fdir) < 0.0) { Ng = -Ng; }
  // the pattern's coordinates (m, × the species' scale) and a pixel's width on them
  let txp = v.tx.xy * v.tx.w;
  let d1 = dpdx(txp); let d2 = dpdy(txp); let fwp = sqrt(0.5 * (dot(d1, d1) + dot(d2, d2)));
  let t = treeSurf(v.bp, v.n, Ng, v.mat, v.tx, P.layer, P.H, fwp);
  if (t.cut < 0.5 || (t.bark > 0.5 && t.fc < -0.2)) { discard; }   // (the stem's inner faces are never seen)
  var o: FO;
  o.a = vec4f(t.N * 0.5 + 0.5, 1.0);
  o.b = vec4f(saturate(0.5 + v.ud.y / (2.0 * (P.R + 0.5))), saturate(v.mat.y * (0.3 + 0.7 * v.mat.z)) * tuftCore(v.mat.x, v.tx), t.tone, t.bark);
  return o;
}`;

// each texel of a row: the share of its 2 × 2 the tree fills; the channels averaged over what was hit
export const CARD_DOWN_WGSL = (fw, fh) => `
const NA = ${ATLAS.az}u; const FW = ${fw}u; const FH = ${fh}u;
struct DP { layer: u32, fe: u32, p2: u32, p3: u32 }   // the bake's own record (layer 0, row fe)
@group(0) @binding(0) var hA: texture_2d<f32>;
@group(0) @binding(1) var hB: texture_2d<f32>;
@group(0) @binding(2) var sA: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var sB: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(4) var<uniform> D: DP;
@compute @workgroup_size(8, 8) fn down(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= NA * FW || g.y >= FH) { return; }
  var a = vec3f(0.0); var b = vec4f(0.0); var n = 0.0;
  for (var k = 0u; k < 4u; k++) {
    let p = vec2i(g.xy * 2u + vec2u(k & 1u, k >> 1u));
    let A = textureLoad(hA, p, 0);
    if (A.a > 0.5) { a += A.rgb * 2.0 - 1.0; b += textureLoad(hB, p, 0); n += 1.0; }
  }
  var oa = vec4f(0.0); var ob = vec4f(0.0);
  if (n > 0.0) { oa = vec4f(normalize(a + vec3f(0.0, 1e-5, 0.0)) * 0.5 + 0.5, 0.5 + 0.5 * n / 4.0); ob = b / n; }
  let q = vec2i(i32(g.x), i32(D.fe * FH + g.y));
  textureStore(sA, q, oa); textureStore(sB, q, ob);
}`;

// the outline grown out: an empty texel takes the mean of the nearest ring (Chebyshev, ≤ 6 texels, inside its own
// tile) that holds the tree, and an alpha of 0.5 − 0.07 × that ring (Cold Smoke's 6 dilation passes in one)
export const CARD_DILATE_WGSL = (fw, fh) => `
const FW = ${fw}; const FH = ${fh};
struct LP { layer: u32, p1: u32, p2: u32, p3: u32 }
@group(0) @binding(0) var sA: texture_2d<f32>;
@group(0) @binding(1) var sB: texture_2d<f32>;
@group(0) @binding(2) var dA: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(3) var dB: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(4) var<uniform> D: LP;
// (D.p1: the scratch row the destination starts at: 0 for the atlas, the top row for the top texture)
@compute @workgroup_size(8, 8) fn dilate(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(dA);
  if (g.x >= dim.x || g.y >= dim.y) { return; }
  let p = vec2i(g.xy) + vec2i(0, i32(D.p1) * FH); let o = vec2i(g.xy);
  var A = textureLoad(sA, p, 0); var B = textureLoad(sB, p, 0);
  if (A.a <= 0.0) {
    let t0 = (p / vec2i(FW, FH)) * vec2i(FW, FH); let t1 = t0 + vec2i(FW - 1, FH - 1);
    var sa = vec3f(0.0); var sb = vec4f(0.0); var n = 0.0; var ring = 0;
    for (var r = 1; r <= 6; r++) {
      for (var j = -r; j <= r; j++) {
        for (var i = -r; i <= r; i++) {
          if (max(abs(i), abs(j)) != r) { continue; }
          let q = p + vec2i(i, j);
          if (any(q < t0) || any(q > t1)) { continue; }
          let a = textureLoad(sA, q, 0);
          if (a.a > 0.0) { sa += a.rgb; sb += textureLoad(sB, q, 0); n += 1.0; }
        }
      }
      if (n > 0.0) { ring = r; break; }
    }
    if (n > 0.0) { A = vec4f(sa / n, 0.5 - 0.07 * f32(ring)); B = sb / n; }
    else { A = vec4f(0.5, 1.0, 0.5, 0.0); B = vec4f(0.5, 0.5, 0.5, 0.0); }
  }
  textureStore(dA, o, i32(D.layer), A); textureStore(dB, o, i32(D.layer), B);
}`;

// a conifer's crown from straight above (ABOVE), written over its top tile once the bake is in (the mesh's own top view read as a
// star of thin boughs): a cone off the leader, lit on the sun's side and in shade on the far side, its bough tiers as spokes out from
// the leader with deep shade between them, the outline lopsided and ragged where the spokes' tips reach past it, the needles' fine
// grain on its face (never round clumps: from the air those read as broccoli). Texel (x, y) is the unit frame's (x, z) = q × rho (the
// top view's right is +x, its rows run to +z). The alpha keeps the bake's outline: CARD_CUT on the edge, rising inside and falling
// outside 0.25 a texel, so the mips hold it. Snags, shrubs and broadleaves keep the mesh's (kind past 2.5)
export const TOP_CROWN_WGSL = (fw, fh) => `${HASH_WGSL}
${SHAPES_WGSL}
const FW = ${fw}u; const FH = ${fh}u;
@group(0) @binding(0) var dA: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(1) var dB: texture_storage_2d_array<rgba8unorm, write>;
fn tcHash(i: vec2i, sd: u32) -> f32 { return hash01(sd ^ hashU((bitcast<u32>(i.x) * 73856093u) ^ (bitcast<u32>(i.y) * 19349663u))); }
fn tcCell(p: vec2f, sd: u32) -> f32 {
  let i = vec2i(floor(p)); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tcHash(i, sd), tcHash(i + vec2i(1, 0), sd), u.x), mix(tcHash(i + vec2i(0, 1), sd), tcHash(i + vec2i(1, 1), sd), u.x), u.y);
}
// a value noise read on two lattices turned 37° apart (one lattice's square cells read as blocks on a magnified crown)
fn tcNoise(p: vec2f, sd: u32) -> f32 {
  let r = mat2x2f(0.7986, 0.6018, -0.6018, 0.7986);
  return 0.5 * (tcCell(p, sd) + tcCell(r * p * 1.13 + 17.3, sd ^ 0x2du));
}
@compute @workgroup_size(8, 8) fn topCrown(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= FW || g.y >= FH) { return; }
  let S = SH[g.z];
  if (S.kind > 2.5) { return; }
  let k = 2.0 * S.R / S.rho;   // the tile's width over the crown's radius
  // (the spokes' tips reach about 1.15 of the radius: a tile narrower than that holds a crown drawn smaller, never one cut at its side)
  let kq = k / min(1.0, 0.95 * 0.5 * k / 1.15);
  let q = ((vec2f(g.xy) + 0.5) / vec2f(f32(FW), f32(FH)) - 0.5) * kq; let tx = kq / f32(FW);
  let sd = hashU(g.z * 0x9e3779b9u + 0x51u);
  let ph = vec3f(hash01(sd ^ 0x71u), hash01(sd ^ 0x72u), hash01(sd ^ 0x73u)) * 6.2831853;
  let r = length(q); let dir = q / max(r, 1e-5);
  // the bough tiers: a noise read round the leader (spokes cells round the circle), a finer one for the twigs between
  let spoke = smoothstep(0.3, 0.7, tcNoise(dir * ${f(ABOVE.spokes / 6.2831853)} + ph.xy, sd ^ 0x21u));
  let twig = tcNoise(dir * ${f(2.3 * ABOVE.spokes / 6.2831853)} + ph.yz, sd ^ 0x22u);
  // the outline: lopsided toward one side, out at a spoke and in between, ragged with needles
  let fr = ((tcNoise(q * ${f(ABOVE.tuft)} + ph.xy, sd) - 0.5) + 0.5 * (tcNoise(q * ${f(ABOVE.tuft * 2.7)} + ph.yz, sd ^ 0x5u) - 0.5)) * ${f(ABOVE.fringe)};
  let rim = 0.8 * (1.0 + 0.5 * ${f(ABOVE.lop)} * dot(dir, vec2f(cos(ph.z), sin(ph.z)))) * (1.0 + ${f(ABOVE.spokeRag)} * (spoke + 0.4 * twig - 0.7));
  let al = clamp(${f(CARD_CUT)} + 0.25 * (rim - r + fr) / tx, 0.0, 1.0);
  // the needles' fine grain: the noise's bumps tilt the normal a little and leave a little dark between them
  let tq = q * ${f(ABOVE.tuft)} + vec2f(3.1, 7.7); let te = 0.25;
  let tu = tcNoise(tq, sd ^ 0x9u);
  let gx = tcNoise(tq + vec2f(te, 0.0), sd ^ 0x9u) - tcNoise(tq - vec2f(te, 0.0), sd ^ 0x9u);
  let gy = tcNoise(tq + vec2f(0.0, te), sd ^ 0x9u) - tcNoise(tq - vec2f(0.0, te), sd ^ 0x9u);
  // the cone's slope out from the leader (one side to the sun, the other away), each spoke's own droop round it
  let sl = ${f(ABOVE.cone)} * q * (0.8 + 0.4 * spoke) + vec2f(gx, gy) * ${f(ABOVE.needle)};
  let N = normalize(vec3f(sl.x, 1.0, sl.y));
  // the depth toward the eye (the leader at the unit frame's top, the crown's widest at cb), the sky the needles keep (the leader's
  // open, less toward the rim, deep shade between the spokes), the spoke's tone, no bark
  let rr = min(r, 1.0);
  let depth = 0.5 - (1.0 - S.cb) * rr;
  let tuft = mix(${f(ABOVE.tuftDark)}, 1.1, smoothstep(0.25, 0.75, tu));
  let sky = 0.8 * mix(1.0, 0.75, rr) * tuft * mix(1.0, mix(${f(ABOVE.spokeDark)}, 1.0, spoke), smoothstep(0.1, 0.5, rr));
  let tone = 0.5 + ${f(ABOVE.spokeTone)} * (spoke - 0.5);
  textureStore(dA, vec2i(g.xy), i32(g.z), vec4f(N * 0.5 + 0.5, al));
  textureStore(dB, vec2i(g.xy), i32(g.z), vec4f(saturate(0.5 + depth / (2.0 * (S.R + 0.5))), saturate(sky), tone, 0.0));
}`;

// the atlas's mips: the alpha a plain mean; the channels weighted by it (a texel far outside the outline adds nothing)
export const CARD_MIP_WGSL = `
@group(0) @binding(0) var sA: texture_2d_array<f32>;
@group(0) @binding(1) var sN: texture_2d_array<f32>;
@group(0) @binding(2) var dA: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(3) var dN: texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(dA);
  if (g.x >= dim.x || g.y >= dim.y) { return; }
  var a = vec3f(0.0); var b = vec4f(0.0); var c = 0.0;
  for (var k = 0u; k < 4u; k++) {
    let p = vec2i(g.xy * 2u + vec2u(k & 1u, k >> 1u));
    let A = textureLoad(sA, p, i32(g.z), 0); let B = textureLoad(sN, p, i32(g.z), 0);
    a += A.rgb * A.a; b += B * A.a; c += A.a;
  }
  var oa = vec4f(0.5, 1.0, 0.5, 0.0); var ob = vec4f(0.5, 0.5, 0.5, 0.0);
  if (c > 1e-4) { oa = vec4f(a / c, c * 0.25); ob = b / c; }
  textureStore(dA, vec2i(g.xy), i32(g.z), oa);
  textureStore(dN, vec2i(g.xy), i32(g.z), ob);
}`;

// the place pass: a lidar crown's ground from the drawn heights; one in the lake (under LIDAR_MIN_Y) is dropped
export const PLACE_WGSL = `${TERRAIN_BIND(0)}
${TERRAIN_HEIGHT}
struct PP { first: u32, count: u32, p2: u32, p3: u32 }
@group(1) @binding(0) var<uniform> PL: PP;
@group(1) @binding(1) var<storage, read_write> inst: array<vec4f>;
${TOWNS_BIND(1, 2)}
${TOWNS_READ}
@compute @workgroup_size(64) fn place(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x + g.y * 65535u * 64u;
  if (i >= PL.count) { return; }
  let r = inst[PL.first + i];
  let y = terrainHeight(r.x, r.y);
  var p = bitcast<u32>(r.w);
  p = select(p | (1u << 23u), p & ~(1u << 23u), y < ${LIDAR_MIN_Y.toFixed(2)} || alpineWaterDelta(r.xy,y) < 0.3 || twKeepOutR(r.x, r.y, f32((p >> 10u) & 255u) * 0.1));   // 10a: v1's keepOut (the lidar branch of scatterTrees)
  inst[PL.first + i] = vec4f(r.x, r.y, y, bitcast<f32>(p));
}`;

// the rules' scatter: one thread a slot of the region (v2/forest/scatter.js), a fixed slot a cell. fill (air mode's fill, AIR_FILL):
// a window of fill × fill of the region's tiles from tile (SC.p1, SC.p2), R its finer grid (airFillRegion)
export const scatterPassWgsl = (R = REGION, fill = 0) => `${TERRAIN_BIND(0)}
${TERRAIN_HEIGHT}
${COVER_BIND(1)}
${GROUND_WGSL}
${scatterWgsl(R)}
struct SP { base: u32, p1: u32, p2: u32, p3: u32 }
@group(2) @binding(0) var<uniform> SC: SP;
@group(2) @binding(1) var<storage, read_write> inst: array<vec4f>;
${TOWNS_BIND(2, 2)}
${TOWNS_READ}
const PER = ${R.n * R.n}u; const TWR = ${R.tw}u; const NR = ${R.n}u;
@compute @workgroup_size(64) fn scatterMain(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x;
  if (i >= ${fill ? fill * fill * R.n * R.n : regionSlots(R)}u) { return; }
  let t = i / PER; let c = i % PER;
  ${fill ? `let ti = SC.p1 + t % ${fill}u; let tj = SC.p2 + t / ${fill}u;` : 'let ti = t % TWR; let tj = t / TWR;'}
  let ci = i32(ti * NR + c % NR); let cj = i32(tj * NR + c / NR);
  var rec = scatter(ci, cj);
  // 10a: v1's keepOut and the runs' thinning (scatterTrees: towns.keepOut, towns.treeDensity)
  if (rec.w != 0.0 && (alpineWaterDelta(rec.xy,rec.z) < 0.3 || twKeepOutR(rec.x, rec.y, f32((bitcast<u32>(rec.w) >> 10u) & 255u) * 0.1) || cellHash(ci, cj, 9) >= twSkiKeep(rec.x, rec.y))) { rec = vec4f(rec.x, rec.y, 0.0, 0.0); }
  inst[SC.base + i] = rec;
}`;

// which of its species' trees a tree is (the card's draw, the near trees and the cull's near list: one rule)
const TREE_OF_WGSL = `const CROWN = ${CROWN_K};
// T1: which of its species' trees a tree is (forest/trees.js pickVariant, the same rule): the lidar's crown width over its
// height q between the species' q0 and q1, spread by the tree's own hash u, in thirds (young, the species', old)
fn treeOf(l: u32, q: f32, u: f32, x: f32, z: f32) -> u32 {
  if (l == ${ASPEN_DATA}u && (${PLACE_ASPEN_BOXES.map((b) => `(x > ${f(b[0])} && x < ${f(b[2])} && z > ${f(b[1])} && z < ${f(b[3])})`).join(' || ')})) { return ${ASPEN_PLACE_LAYER}u; }   // the aspens at the two places: their own crown
  var t = vec3u(l); var qr = vec2f(0.0, 1.0);
  ${VARIANTS.map((v, k) => `${k ? 'else ' : ''}if (l == ${v.layer}u) { t = vec3u(${v.trees.map((x) => `${x}u`).join(', ')}); qr = vec2f(${f(v.q0)}, ${f(v.q1)}); }`).join('\n  ')}
  ${DATA_EXTRA.map((e) => `else if (l == ${e.data}u) { return ${e.layer}u; }`).join('\n  ')}
  else { return l; }
  let s = saturate((q - qr.x) / (qr.y - qr.x)) + (u - 0.5) * ${f(VARIANT_SPREAD)};
  return select(select(t.z, t.y, s < ${(2 / 3).toFixed(7)}), t.x, s < ${(1 / 3).toFixed(7)});
}
`;

// the per-frame cull, in a fixed order (the image must not depend on which workgroup ran first: the goldens' --twice):
// count (a workgroup a picked tile: its survivors) → scan (one workgroup: each tile's first slot, the total, the clamp)
// → write (a workgroup a tile again: the same rule, each survivor at its tile's first slot + its rank in the tile)
// sway: the trees' sway gain (0: still; the level's knob), the near band, near on; fade: the hand-over's step this frame (the
// frame's dt over NEAR_FADE_S), 1 to snap (a capture, or no time passed), the frame's number (mod 2^24: exact in an f32)
// hit: a crown struck (the glider's crash in the trees: strike): its place x, z, its reach (m) and the shake's amplitude now (m, 0: none)
// air: air mode (x: 1 flying, 0 on the boat; the view from above, ABOVE), y: AIR_THIN's px, z: the view looking down (ABOVE.look), w: unused
// bent: the struck crown's bent boughs (BOUGH_BENT): the hit's x, y, z and how far they are bent now (0 none … 1)
const FU_STRUCT = `struct FU { planes: array<vec4f, 5>, lod: vec4f, lod2: vec4f, eye: vec4f, sway: vec4f, fade: vec4f, hit: vec4f, air: vec4f, bent: vec4f }`;
// the struck crown's shake: the trees within r m of the hit sway away from it and back at hz, bent from the foot as the wind's sway
// (the most at the top, scaled by the tree's height to 30 m), the amplitude amp m at the hit falling off with the distance and dying
// away over tau s (hitAmp)
export const CROWN_HIT = Object.freeze({ r: 9, amp: 1.4, tau: 0.7, hz: 2.2, offAt: 0.01 });
export const hitAmp = (age) => { const a = CROWN_HIT.amp * Math.exp(-age / CROWN_HIT.tau); return a < CROWN_HIT.offAt ? 0 : a; };
export const BOUGH_BENT = Object.freeze({ treeR: 4, band: 3, share: 0.3, deg: 28, inS: 0.4 });
export const bentAmt = (age) => { const u = Math.min(1, Math.max(0, age / BOUGH_BENT.inS)); return u * u * (3 - 2 * u); };
const CROWN_HIT_WGSL = `
fn crownHit(xz: vec2f, h01: f32, height: f32) -> vec2f {
  if (U.hit.w <= 0.0) { return vec2f(0.0); }
  let d = xz - U.hit.xy; let r = length(d);
  if (r >= U.hit.z) { return vec2f(0.0); }
  let dir = select(vec2f(1.0, 0.0), d / max(r, 1e-3), r > 1e-3);
  let k = U.hit.w * (1.0 - r / U.hit.z) * h01 * h01 * min(height, 30.0) / 30.0;
  return dir * k * sin(F.cam.w * ${(2 * Math.PI * CROWN_HIT.hz).toFixed(5)});
}
// the struck crown's bent boughs: on the near trees whose stems stand within treeR m of the hit, the boughs within band m of its height
// that the tree's own hash picks (share of them: two or three on a crown) are bent down from the stem, deg at their tips, and stay so
// (forest.strike: they come down over inS s with the hit and stay until the next strike)
fn boughBent(xz: vec2f, wy: f32, bough: f32, rr: f32, seed: u32) -> f32 {
  let struck = select(0.0, 1.0, bough >= 0.0 && length(xz - U.bent.xz) < ${f(BOUGH_BENT.treeR)} && abs(wy - U.bent.y) < ${f(BOUGH_BENT.band)});
  let picked = select(0.0, 1.0, fract(sin(bough * 78.233 + f32(seed & 4095u) * 12.9898) * 43758.5453) < ${f(BOUGH_BENT.share)});
  return struck * picked * U.bent.w * rr * ${f(Math.tan(BOUGH_BENT.deg * Math.PI / 180))};
}`;
// the card: a strip of SWAY.rows rows (2: the quad; the sway moves its top, the foot stays: forest/sway.js)
export const CARD_VERTS = 2 * SWAY.rows;
// the near list (forest/near.js): sway.y, sway.z the band (px of a tree's height), sway.w on (1) or off (0). A tree over the
// band's foot has a hand-over state of its own (hand, by its instance): its mesh's weight, moved at fade.x a frame toward
// its side (forest/near.js nearHand: the mesh over the band's top, the card under its middle, between them the side it
// was on), so a still camera always settles on one of the two and a moving one sees a short dissolve; a tree new to the
// band (or a capture) takes its side at once, by the band's middle. A tree with any mesh weight is appended (its key: its
// layer, its distance, then its slot in the visible list) and its card told: bit 23 of its visible record cleared, the
// weight in bits 24-31 (a near tree is never widened: it stands within the forest's thin range)
export const CULL_WGSL = `${HASH_WGSL}
${FU_STRUCT}
${TREE_OF_WGSL}
struct Near { n: atomic<u32>, p1: u32, p2: u32, p3: u32, keys: array<u32, ${NEAR_CAP_MAX}> }
@group(0) @binding(6) var<storage, read_write> near: Near;
@group(0) @binding(7) var<storage, read_write> hand: array<vec4u>;   // per instance: its tree's seed, the frame last seen, the weight (× 65535), the side (0, 1)
struct Tile { first: u32, count: u32, src: u32, pad: u32 }
struct Args { vc: u32, ic: u32, fv: u32, fi: u32, guard: atomic<u32>, total: u32, p6: u32, p7: u32 }
@group(0) @binding(0) var<uniform> U: FU;
@group(0) @binding(1) var<storage, read> inst: array<vec4f>;
@group(0) @binding(2) var<storage, read> tiles: array<Tile>;
@group(0) @binding(3) var<storage, read_write> vis: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> args: Args;
@group(0) @binding(5) var<storage, read_write> tcount: array<u32>;   // per picked tile: its survivors, then its first slot
var<workgroup> wn: u32;
var<workgroup> flags: array<u32, 64>;
var<workgroup> part: array<u32, 256>;
@compute @workgroup_size(1) fn reset() {
  args.vc = ${CARD_VERTS}u; args.ic = 0u; args.fv = 0u; args.fi = 0u; atomicStore(&args.guard, 0u); args.total = 0u;
  atomicStore(&near.n, 0u);
}
// a kept tree big enough on the screen steps its hand-over and, with any mesh weight, joins the near list (the slot is its
// card's, so the key orders the list the same every run); its card's record loses bit 23 (meshed) and carries the weight
fn nearJoin(rec: vec4f, slot: u32, idx: u32) -> vec4f {
  if (U.sway.w <= 0.0) { return rec; }
  let p = bitcast<u32>(rec.w);
  if (U.air.x > 0.0 && (p >> 29u) < 7u) { return rec; }   // a tree fading in or out (air mode) stays a card
  let h = f32(p & 1023u) * 0.1; let r = f32((p >> 10u) & 255u) * 0.1;
  let d = distance(U.eye.xyz, vec3f(rec.x, rec.z + 0.5 * h, rec.y));
  // looking steeply down in the air the band is ABOVE.nearUp × bigger on the screen: a mesh's crown from above is its boughs' star,
  // the card's the rounded crown (TOP_CROWN_WGSL), so the cards hold the view down to a few tens of metres
  let px = h * U.lod2.y / max(d, 1e-3) / (1.0 + ${f(ABOVE.nearUp)} * U.air.x * U.air.z);
  if (px <= U.sway.y) { return rec; }
  let seed = treeSeed(rec.x, rec.y); let frame = u32(U.fade.z); let was = hand[idx];
  let mid = 0.5 * (U.sway.y + U.sway.z);
  var side = select(0u, 1u, px > mid); var w = f32(side);
  if (U.fade.y < 0.5 && was.x == seed && (was.y + 1u) % ${1 << 24}u == frame) {
    side = select(select(was.w, 0u, px < mid), 1u, px > U.sway.z);
    let w0 = f32(was.z) / 65535.0; w = clamp(w0 + clamp(f32(side) - w0, -U.fade.x, U.fade.x), 0.0, 1.0);
  }
  hand[idx] = vec4u(seed, frame, u32(round(w * 65535.0)), side);
  if (w <= 0.0) { return rec; }
  let k = atomicAdd(&near.n, 1u);
  if (k >= ${NEAR_CAP_MAX}u) { return rec; }
  let layer = treeOf((p >> 18u) & 15u, CROWN * r / max(h, 0.1), hash01(treeSeed(rec.x, rec.y) ^ ${VARIANT_SALT}u), rec.x, rec.y);
  near.keys[k] = (layer << ${LAYER_SHIFT}u) | (min(u32(log2(max(d, 1.0)) * ${DIST_Q}.0), ${(1 << (LAYER_SHIFT - SLOT_BITS)) - 1}u) << ${SLOT_BITS}u) | slot;   // nearest first within a layer: the depth test turns the trees behind away before their cut
  return vec4f(rec.xyz, bitcast<f32>((p & 0x007fffffu) | (u32(round(w * 255.0)) << 24u)));
}
// the rule for one instance: keep or not, and its record for the draw (the widening in bits 24–31)
// fill: a record of air mode's fill (forest/scatter.js AIR_FILL): shown within its reach of the eye, thinned by its own hash over the
// reach's outer share (fillE: the distance, each axis, over the reach), so neither the eye's move nor the window's adds a row at once
// yard: a yard tree's (forest/lod.js SOURCE.yard): it fades over the ground's reach (U.fade.w, U.air.w), the cards' own from the air
fn airViewK(dy: f32, d: f32, h: f32) -> f32 {
  let sn = dy / max(d, 1.0); let side = h * sqrt(max(0.0, 1.0 - min(1.0, sn * sn))) / max(d, 1.0);
  return smoothstep(${f(AIR_VIEW.sin[0])}, ${f(AIR_VIEW.sin[1])}, sn) * (1.0 - smoothstep(${f(AIR_VIEW.side[0])}, ${f(AIR_VIEW.side[1])}, side) * (1.0 - smoothstep(${f(AIR_VIEW.top[0])}, ${f(AIR_VIEW.top[1])}, sn)));
}
fn decide(rec0: vec4f, idx: u32, guard: bool, fill: bool, yard: bool, out: ptr<function, vec4f>) -> bool {
  var rec = rec0;
  var p = bitcast<u32>(rec.w);
  if (((p >> 23u) & 1u) == 0u) { return false; }
  let h = f32(p & 1023u) * 0.1; let r = f32((p >> 10u) & 255u) * 0.1; let shrub = ((p >> 22u) & 1u) == 1u;
  let c = vec3f(rec.x, rec.z + 0.5 * h, rec.y);
  let d = distance(U.eye.xyz, c);
  // the reach: the ground's (a yard tree's own, U.fade.w, U.air.w); in air mode a tree's falls by the view's angle to its foot (ka:
  // forest/lod.js airViewK, airReach; the terrain's airAt the same) to the air's near the eye
  let ka = select(0.0, airViewK(U.eye.y - rec.z, distance(U.eye.xyz, rec.xzy), f32(p & 1023u) * 0.1), U.air.x > 0.0 && !yard);
  let fade0 = select(U.lod.y, U.fade.w, yard); let far0 = select(U.lod.z, U.air.w, yard);
  let fade = fade0 * pow(${f(AIR_CARDS.fade)} / fade0, ka); let far = far0 * pow(${f(AIR_CARDS.far)} / far0, ka);
  let thin = min(U.lod.x * pow(${f(AIR_CARDS.fade)} / U.lod.x, ka), fade); let wmax = U.lod.w;
  let u = hash01(treeSeed(rec.x, rec.y) ^ 0x5bd1e995u);
  // kk: the share of trees kept here (a tree is kept when its hash u is under it); hard: the rules a tree's hash does not decide
  var widen = 1.0; var kk = 0.0;
  if (shrub) {
    kk = select(0.0, (U.lod2.x - d) / (0.3 * U.lod2.x), d < U.lod2.x);
  } else if (d < far) {
    var k = select(1.0, (thin / d) * (thin / d), d > thin);
    // air mode: by the crown's footprint on the screen too (forest/lod.js AIR_THIN): a crown U.air.y px across or more is never thinned
    let kAir = min(1.0, (2.0 * CROWN * r * U.lod2.y / max(d, 1.0) / U.air.y) * (2.0 * CROWN * r * U.lod2.y / max(d, 1.0) / U.air.y));
    k = select(k, max(k, kAir), U.air.x > 0.0);
    widen = min(wmax, 1.0 / sqrt(k));
    if (d > fade) { k *= 1.0 - (d - fade) / (far - fade); }
    kk = k;
  }
  var hard = h * U.lod2.y > 0.8 * d;   // a card under 0.8 px tall is dropped
  let fillE = max(abs(rec.x - U.eye.x), abs(rec.y - U.eye.z)) / ${f(airFillReach(REGION))};
  if (fill) { hard = hard && hash01(treeSeed(rec.x, rec.y) ^ 0x2c1b3c6du) < 1.0 - smoothstep(${f(1 - AIR_FILL.fade)}, 1.0, fillE); }
  var keep = hard && u < kk;
  // air mode: each tree fades in and out over time (forest/lod.js AIR_FADE, airFadeStep), never at once: its target is the rule's
  // with a margin either side of its hash (inside it the target stays where it was: no flicker at an edge the eye's move keeps
  // crossing), its share moved toward it by a frame's step; the count pass steps it, the write pass reads the count's. A tree new to
  // the cull (its tile just picked, or a capture) takes its target at once
  var share = select(0.0, 1.0, keep);
  if (FADE_ON == 1u && U.air.x > 0.0) {
    let at = FADE_AT + idx; let was = hand[at]; let seed = treeSeed(rec.x, rec.y) ^ 0x7f4a7c15u; let frame = u32(U.fade.z);
    let known = was.x == seed && U.fade.y < 0.5;
    if (known && was.y == frame) { share = f32(was.z) / 65535.0; }
    else {
      var tgt = select(0u, 1u, hard && u < kk - ${f(AIR_FADE.margin)});
      // seen within the last AIR_FADE.stale frames (a tile out of the pick for a moment keeps its trees' states); a tree new to the
      // cull (its tile just come into the view at its edge, a capture) takes its target at once
      let fresh = known && (frame + ${1 << 24}u - was.y) % ${1 << 24}u <= ${AIR_FADE.stale}u;
      if (fresh && hard && abs(u - kk) <= ${f(AIR_FADE.margin)}) { tgt = was.w; }
      share = f32(tgt);
      if (fresh) { let s0 = f32(was.z) / 65535.0; let st = U.fade.x * ${f(NEAR_FADE_S / AIR_FADE.s)}; share = clamp(s0 + clamp(f32(tgt) - s0, -st, st), 0.0, 1.0); }
      if (guard) { hand[at] = vec4u(seed, frame, u32(round(share * 65535.0)), tgt); }
    }
    keep = share > 0.0;
  }
  let rad = max(0.6 * h, 1.7 * r * widen);   // the frustum: a sphere round the crown
  for (var q = 0u; q < 5u; q++) { keep = keep && dot(U.planes[q].xyz, c) + U.planes[q].w > -rad; }
  // the guard: never a tree in the lake (the place pass drops those; this counts any that slipped through)
  if (keep && rec.z < ${LIDAR_MIN_Y.toFixed(2)}) { if (guard) { atomicAdd(&args.guard, 1u); } return false; }
  // bits 24-31: the widening (in air mode its 5 low bits, and the tree's share in sevenths in the top 3: the card's dissolve)
  let wq = select(u32(round(clamp(widen - 1.0, 0.0, 1.0) * 255.0)), u32(round(clamp(widen - 1.0, 0.0, 1.0) * 31.0)) | (max(1u, u32(round(share * 7.0))) << 5u), U.air.x > 0.0);
  if (keep) { p = (p & 0x00ffffffu) | (wq << 24u); rec.w = bitcast<f32>(p); *out = rec; }
  return keep;
}
@compute @workgroup_size(64) fn countTiles(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { wn = tiles[wg.x].count; }
  let cnt = workgroupUniformLoad(&wn);
  let T = tiles[wg.x];
  var mine = 0u; var rec: vec4f;
  for (var i = li; i < cnt; i += 64u) { if (decide(inst[T.first + i], T.first + i, true, T.src == ${SOURCE.fill}u, T.src == ${SOURCE.yard}u, &rec)) { mine++; } }
  part[li] = mine;
  workgroupBarrier();
  if (li == 0u) { var t = 0u; for (var k = 0u; k < 64u; k++) { t += part[k]; } tcount[wg.x] = t; }
}
// one workgroup: the exclusive prefix of the tiles' counts (256 threads, a chunk each), the total and the drawn count
@compute @workgroup_size(256) fn scanTiles(@builtin(local_invocation_index) li: u32) {
  let n = u32(U.eye.w);
  let per = (n + 255u) / 256u; let a = li * per; let b = min(a + per, n);
  var s = 0u; for (var k = a; k < b; k++) { s += tcount[k]; }
  part[li] = s;
  workgroupBarrier();
  var base = 0u; for (var k = 0u; k < li; k++) { base += part[k]; }
  for (var k = a; k < b; k++) { let c = tcount[k]; tcount[k] = base; base += c; }
  if (li == 255u) { args.total = base; args.ic = min(base, u32(U.lod2.z)); }
}
@compute @workgroup_size(64) fn writeTiles(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { wn = tiles[wg.x].count; }
  let cnt = workgroupUniformLoad(&wn);
  let T = tiles[wg.x]; let first = tcount[wg.x]; let cap = u32(U.lod2.z);
  var at = first;
  for (var b = 0u; b < cnt; b += 64u) {
    let i = b + li;
    var rec: vec4f; var keep = false;
    if (i < cnt) { keep = decide(inst[T.first + i], T.first + i, false, T.src == ${SOURCE.fill}u, T.src == ${SOURCE.yard}u, &rec); }
    flags[li] = select(0u, 1u, keep);
    workgroupBarrier();
    var rank = 0u; for (var k = 0u; k < li; k++) { rank += flags[k]; }
    var all = rank; for (var k = li; k < 64u; k++) { all += flags[k]; }
    if (keep && at + rank < cap) { vis[at + rank] = nearJoin(rec, at + rank, T.first + i); }
    at += all;
    workgroupBarrier();
  }
}`;

// the draw: a card facing the camera in the tree's unit frame, the 4 baked frames round the view blended (their alphas
// mixed, then cut: the outline moves from one frame to the next), lit here by the M1 sun and sky with Cold Smoke's
// needle light (src/14_trees.js treeLight and TREE_CARD_FS's own shade; MIT, Copyright (c) 2026 Huisky: the notice in
// forest/trees.js): the sun on the side that faces it, the far side of the crown in its own shade, the sky by the
// crown's own ao, a rim and the light through the needles against a low sun, the terrain's shadow where the pixel
// really stands (the depth puts it back on the tree).
// the tree draws' shared head (the cards' and the near trees'): the frame, the sky, the forest's uniform, the visible list
// (binding 0), the terrain's shadow, the wind; own: the draw's own bindings (1–3); then the variant pick, the light
const DRAW_HEAD = (frameStruct, own, V = VARIETY) => `diagnostic(off, derivative_uniformity);
${frameStruct}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
${HASH_WGSL}
${SHAPES_WGSL}
${FU_STRUCT}
const NEEDLE: array<vec3f, ${ATLAS_LAYERS}> = array<vec3f, ${ATLAS_LAYERS}>(${SHAPES.map((s) => v3(s.needle)).join(', ')});
const BARK: array<vec3f, ${ATLAS_LAYERS}> = array<vec3f, ${ATLAS_LAYERS}>(${SHAPES.map((s) => v3(s.bark)).join(', ')});
const OPEN: array<f32, ${ATLAS_LAYERS}> = array<f32, ${ATLAS_LAYERS}>(${SHAPES.map((s) => f(s.open ?? 0)).join(', ')});
@group(2) @binding(0) var<storage, read> vis: array<vec4f>;
${own}
@group(2) @binding(4) var<uniform> U: FU;
@group(2) @binding(5) var tFShadow: texture_depth_2d;
@group(2) @binding(6) var sFShadow: sampler_comparison;
${SHADOW_STRUCT}
@group(2) @binding(7) var<uniform> TSH: Shadow;
${SHADOW_READ('tFShadow', 'sFShadow', 'TSH')}
${WIND_READ_WGSL(8)}
${SWAY_WGSL}
${CROWN_HIT_WGSL}
${TREE_OF_WGSL}
${NEAR_SHARE_WGSL}
${varietyDrawWgsl(V)}
${STAND_TONE_WGSL}${V.bark ? `
// a region's bark (forest/variety.js bark): × the pines', firs' and cedars' bark; the Jeffrey pines keep their own, the aspens theirs
fn barkK(layer: u32) -> vec3f {
  if (${SHAPES.map((s, l) => (s.id.startsWith('jeffrey') || s.id.startsWith('aspen') ? `layer == ${l}u` : null)).filter(Boolean).join(' || ')}) { return vec3f(1.0); }
  return vec3f(${V.bark.map((x) => x.toFixed(3)).join(', ')});
}` : ''}
// a crown seen from above: its own value (± tone) and its cast toward olive (the one grade of the cards' top view and the near trees)
fn topTone(seed: u32) -> vec3f {
  return ${f(ABOVE.value)} * (1.0 + ${f(ABOVE.tone)} * (2.0 * hash01(seed ^ 0x3c6ef372u) - 1.0))
    * mix(vec3f(1.0), vec3f(${ABOVE.olive.map(f).join(', ')}), mix(${f(ABOVE.oliveMin)}, 1.0, hash01(seed ^ 0xa54ff53au)));
}
// air mode under a low sun: the stand's own shading takes most of a grazing sun from the crowns, so seen from above at golden hour
// the needles would sit near black; their sky light and their sun are lifted by ABOVE.lift as the sun falls (its sine, ABOVE.liftSun):
// 0 on the boat and under a high sun, to 1 (the needles only: the stems and snags keep their own light, never pale poles)
fn airLow(air: f32, sunY: f32) -> f32 { return air * (1.0 - smoothstep(${f(ABOVE.liftSun[0])}, ${f(ABOVE.liftSun[1])}, sunY)); }
fn rotY(v: vec3f, c: f32, s: f32) -> vec3f { return vec3f(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
fn sunAt(h: f32, s: vec3f) -> vec3f {
  let r = Rg + F.sky.z + h * 0.001 - F.cam.y * 0.001;
  return F.sky.x * transAt(r, s.y) * step(0.0, raySphere(vec3f(0.0, r, 0.0), s, Rg) * -1.0) * F.storm.y;   // × the storm cell's shade (1 fair): the land under the deck, as the water and the boat (v1's sunShade)
}
// a tree's pixel lit (the card's and the near tree's one light): n0 the needles' normal (world), B (unused, ao × open sky,
// tone, bark), rel the point from the stem's foot (world m), wt the point, world the drawn point, V toward the eye, h the
// tree's height, crownR its crown's radius, hh0 its crown's half-height (m), hue and tint its own, selfS the crown's shade
// from the sun when the caller knows it (0..1), else < 0 (worked out here)
fn treeColor(n0: vec3f, B: vec4f, rel: vec3f, wt: vec3f, world: vec3f, V: vec3f, h: f32, crownR: f32, hh0: f32, hue: vec3f, tint: f32, layer: u32, selfS: f32, barkK: vec3f) -> vec3f {
  let s = normalize(F.sun.xyz);
  let hq = clamp(rel.y / h, 0.0, 1.0);
  // T1: the needles' normal blended 30 % toward the crown's own ellipsoid (its radius across, its half-height up, centred
  // on the crown): the crown shades round, a sun side and a shade side, while each spray keeps its own facets
  let hh = max(hh0, 0.1); let ec = vec3f(rel.x / crownR, (rel.y - (h - hh)) / hh, rel.z / crownR);
  let nE = normalize(vec3f(ec.x / crownR, ec.y / hh, ec.z / crownR) + vec3f(0.0, 1e-5, 0.0));
  let n = normalize(mix(n0, nE, select(0.3, 0.0, layer == 6u) * (1.0 - B.w)));
  // the crown's own shade from the sun, worked out (Cold Smoke's ownS): the far side of the crown lies in shade, less so
  // toward its thin top; the tops of the boughs catch a high sun between the tiers; deep in the crown little of either
  let sh2 = normalize(s.xz + vec2f(1e-5, 0.0));
  let rs = dot(rel.xz, sh2);
  var ownS = smoothstep(mix(-0.45, -0.8, hq * hq), 0.25, rs / (crownR * (1.0 - 0.8 * hq) + 0.3));
  ownS = max(ownS, smoothstep(0.55, 0.95, n.y) * (0.25 + 0.45 * hq) * saturate(s.y * 4.0 + 0.1));
  ownS = mix(ownS, 1.0, OPEN[layer]);   // an open crown's gaps (SHAPES open)
  ownS *= mix(1.0, smoothstep(0.12, 0.55, B.y), 0.78);   // (2026-12-02: deep in the crown little sun: the clumps shade each other)
  if (layer == 6u) { ownS = mix(1.0, ownS, 0.5); }
  if (selfS >= 0.0) { ownS = selfS; }   // the near tree's own: its crown marched toward the sun   // a shrub is a mound, not a crown on a stem: its far side half
  // M5c: the terrain's shadow where the pixel stands (near cards 4 taps, far cards one)
  let distC = distance(world, F.cam.xyz);
  var tsh = 1.0; if (distC < 800.0 && selfS < 0.0) { tsh = shadowAt(wt, 0.7); } else { tsh = shadowAt1(wt); }   // (a near mesh: one tap, its own crown carries the fine shade)
  let shT = tsh * ownS;
  // the albedo, chosen here: the species' needles by the tone (a tree its own tint), or its bark
  var alb = NEEDLE[layer] * (0.72 + 0.56 * B.z) * tint * hue;   // T1: × the tree's hue
  if (layer == 6u) { alb = NEEDLE[layer] * (0.45 + 0.60 * B.z); }   // M5d: v1's manzanita leaf value 0.55–1.3 (lower: the sun now reaches its whole lit side)
  alb = mix(alb, BARK[layer] * barkK * (0.4 + 0.75 * B.z) * select(0.75, 1.0, layer == 5u), B.w);   // (2026-12-02: the bark's plates and fissures at full contrast, B.z the bake's plates)   // (a live stem in its crown's half-light reads darker than its albedo; the snag bleached)
  let thin = 1.0 - B.w;
  let ndl = dot(n, s);
  let back = saturate(dot(-V, s)); let rim = pow(1.0 - saturate(dot(n, V)), 2.5);
  // a low sun's light on the needles and the bark: conifer needles reflect red at about half their green (the RGB albedo is a
  // daylight compromise), so their red is taken down as the sun goes red (the low sun's light and its sky; no change under a white
  // noon sun); and in a closed stand the neighbours' crowns block a grazing sun below the line h - spacing·tan(elevation), so under
  // about 11 degrees the sun reaches less and less of the crowns but their tops (a warm rim on a dark green forest, never a red one)
  let crestSun = crestLit(wt, s);
  let SUN = lowSunLand(sunAt(wt.y, s), s) * crestSun * cloudLandLight(wt, s);   // (the alpenglow and the west crest's shadow at sunset: sim/crestShade.js)
  let redK = saturate((SUN.r / max(SUN.g, 1e-4) - ${f(TREE_LIGHT.redLo)}) / ${f(TREE_LIGHT.redHi - TREE_LIGHT.redLo)});
  alb *= vec3f(1.0 - redK * mix(${f(TREE_LIGHT.redCut)}, ${f(TREE_LIGHT.redCut * 0.5)}, B.w), 1.0 - redK * ${f(TREE_LIGHT.redCut * 0.2)}, 1.0);
  let gap = ${f(TREE_LIGHT.spacing)} * (0.6 + 0.8 * fract(tint * 97.31 + hh0 * 3.7));   // this tree's gap to the next crown sunward (m)
  let litH = h - gap * s.y / max(sqrt(1.0 - s.y * s.y), 1e-3);   // the stand's shadow line over the stem's foot (m)
  // (a stem stands under its neighbours' crowns: their shade takes its sun from a higher sun on, so a stand's bare stems never read as pale poles)
  let standSun = mix(1.0 - smoothstep(0.1, 0.2, s.y), 1.0 - smoothstep(${f(TREE_LIGHT.stemSun[0])}, ${f(TREE_LIGHT.stemSun[1])}, s.y), B.w);
  let stand = mix(1.0, smoothstep(litH - 1.5, litH + 1.0, rel.y), ${f(TREE_LIGHT.standK)} * standSun * select(1.0, 0.0, layer == 6u));   // (standK < 1: the stand's gaps and its edges, the lake front among them, keep some sun)
  // Cold Smoke's needle light in M1's units (col = albedo × irradiance / π): the sun wrapped (needles take it at a
  // glance), the sky by the crown's own ao (never on the sun), the rim of a low sun behind. fix(v2) terrain shadow: the sky
  // as v1's (render/sky.js landSky: its whole dome by the normal, the level sky by the tilt, LAND_SKY), so a crown in a
  // ridge's shadow or turned from the sun reads a dark green, not black
  // T1: the needles' sun side × 1.3 (the shade side keeps the sky: sh is 0 there; bark is not lifted), and the lit tips: the outer sprays (the bake's
  // open sky × ao high) catch the sun a little more; the crown's deep inside sees less sky (0.28, was 0.35)
  let tip = smoothstep(0.45, 0.85, B.y) * thin * select(1.0, 0.0, layer == 6u);
  let sh = shT * stand;
  let low = airLow(U.air.x * thin, s.y);
  // Diffuse light through the sides of the crown. The baked sky openness
  // mostly sees overhead, which leaves low branches black in a ridge's lee.
  let sideSky = leeFill(s.y, tsh * crestSun);
  let skyFloor = mix(${f(TREE_LIGHT.skyFloor)}, 0.36, sideSky * thin);
  // Low sun through open crowns. Keep the variation fixed to the stand,
  // and taper it to zero both in daylight and after twilight.
  let dusk = smoothstep(-.18,-.04,s.y) * (1.-smoothstep(.015,.18,s.y));
  var valley = vec3f(0.);
  if (dusk > 0.) {
    let wide = sin(dot(wt.xz,vec2f(.012,.019))+.98*sin(.024*wt.z));
    let patch = sin(dot(wt.xz,vec2f(-.026,.019))+1.18*sin(.037*wt.x));
    let openStand = smoothstep(-1.45,1.76,wide+.71*patch+.35*n.y);
    let warmth = max(0.,dot(n,normalize(vec3f(s.x,.45,s.z))));
    let litNeedle = thin * B.y * (.4+.6*B.y);
    valley = (vec3f(.0035,.0032,.0033)+warmth*vec3f(.009,.0051,.0027))*openStand*litNeedle*dusk;
  }
  let E = valley + SUN * (mix(1.0, ${f(TREE_LIGHT.sunSide)}, thin) * saturate((ndl + 0.45) / 1.45) * sh + back * back * rim * 2.5 * sh * thin + ${f(TREE_LIGHT.tips)} * tip * sh * saturate(ndl + 0.2)) * (1.0 + ${f(ABOVE.lift.sun)} * low)
        + landSky(n, ${LAND_SKY.forest.toFixed(3)}, ${LAND_SKY.desat.toFixed(3)}) * mix(skyFloor, 1.0, B.y) * (1.0 + ${f(ABOVE.lift.sky)} * low)   // (the old bake's floor: the crown's deepest still sees a share of the sky)
        + groundReturn(sideSky) * (0.45 + 0.55 * B.y)
        + (nightLand() + farTreeNight(wt) * mix(0.25, ${f(TREE_LIGHT.farNight)}, thin)) * (0.37 + 0.18 * n.y);   // fix/night-trees: the far crowns' night lift, the needles' (bare stems and snags a quarter: no pale streaks); M5e: v1's night lift, half the ground's (the tree line stays a silhouette)
  // the light through the needles: seen against the sun, a spray's fringe is a warm green
  let trans = alb * ${v3(TREE_LIGHT.trans)} * SUN * (thin * sh * saturate(-ndl) * (0.35 + 0.65 * back));
  // fix(v2) mountains: v1's trees step back with the ground (src/trees.js depthTint(lit, root, uFar)): richer and darker
  // within 0.6–2.2 km, toward the far slate × the day's light past 2.5–14 km; then the land's air (v1's far look). T3: the
  // forest's own haze (sky.js depthTintTree, the terrain's canopy the same), so the last cards and the canopy match
  // feat/v2-night-clouds: by night the crowns take NIGHT.treeNight of their light (the tree line a dark silhouette against the
  // night sky; the ground and the shore line keep theirs)
  return depthTintTree((alb * E * mix(1.0, ${NIGHT.treeNight.toFixed(2)}, clamp(F.night.x, 0.0, 1.0)) + trans) / PI, wt);
}
// the crossfade's dither (interleaved gradient noise on the pixel): the part coming in or going out shows on a share of the
// pixels, the other part whole (forest/near.js nearShares), so no pixel of the tree is left to the sky
fn nearDither(p: vec2f) -> f32 { let q = floor(p); return fract(52.9829189 * fract(0.06711056 * q.x + 0.00583715 * q.y)); }
// under MSAA 4 the part's share is of each pixel's samples instead: round(share × 4) of them, the run turned per pixel; the
// resolve then mixes it over the whole part (five steps a pixel, no stipple left in a still frame)
fn nearMask(p: vec2f, share: f32) -> u32 {
  let n = u32(round(saturate(share) * 4.0)); let r = u32(nearDither(p) * 4.0) & 3u;
  return ((((1u << n) - 1u) << r) | (((1u << n) - 1u) >> (4u - r))) & 15u;
}
// alpha to coverage done here (a pipeline that writes the sample mask cannot also turn it on): round(a × 4) samples, the run
// turned per pixel by another hash than the crossfade's
fn covMask(p: vec2f, a: f32) -> u32 {
  let n = u32(round(saturate(a) * 4.0)); let r = u32(nearDither(p.yx + vec2f(17.0, 5.0)) * 4.0) & 3u;
  return ((((1u << n) - 1u) << r) | (((1u << n) - 1u) >> (4u - r))) & 15u;
}
`;

export const CARD_DRAW_WGSL = (frameStruct, msaa, fw, fh, V = VARIETY) => `${DRAW_HEAD(frameStruct, `@group(2) @binding(1) var tA: texture_2d_array<f32>;
@group(2) @binding(2) var tN: texture_2d_array<f32>;
@group(2) @binding(3) var sA: sampler;
@group(2) @binding(9) var tTA: texture_2d_array<f32>;   // the top view (ABOVE): a tile a tree, normal + alpha
@group(2) @binding(10) var tTN: texture_2d_array<f32>;  // and its depth, ao, tone, bark`, V)}
struct CV {
  @builtin(position) pos: vec4f,
  @location(0) world: vec3f,
  @location(1) uv01: vec4f,       // frames 0 and 1 (az0 el0, az1 el0): the frame-local uv
  @location(2) uv23: vec4f,       // frames 2 and 3 (az0 el1, az1 el1)
  @location(3) w: vec4f,          // their weights
  @location(4) @interpolate(flat) fr: vec4u,   // az0, az1, el0 (el0 + 1 past the atlas's rows: the top texture), layer
  @location(5) @interpolate(flat) rot: vec4f,  // the tree's yaw (cos, sin), its height over its crown's scale, its tint
  @location(6) ofs: vec4f,        // the card's point from the stem's foot (world m), the tree's height
  @location(7) @interpolate(flat) dW: vec4f,   // a unit of the frame's depth toward the viewer (world m), the crown's radius (m)
  @location(8) @interpolate(flat) hue: vec4f,  // T1: the tree's hue (× the needles: toward yellow-green or blue-green), its crown's half-height (m)
  @location(9) @interpolate(flat) nf: f32,     // the card's share (1: whole; less as its near mesh takes over: the crossfade)
}
fn frameUV(q: vec3f, fa: u32, fe: u32, R: f32) -> vec2f {
  let d = frameDir(fa, fe); var right: vec3f; var up: vec3f; viewBasis(d, &right, &up);
  let w = vWin(f32(fe) * ELS, R);
  return vec2f((dot(q, right) + R) / (2.0 * R), (w.y - dot(q, up)) / (w.y - w.x));
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> CV {
  let rec = vis[ii]; let p = bitcast<u32>(rec.w);
  let h = f32(p & 1023u) * 0.1; let r = f32((p >> 10u) & 255u) * 0.1; let dl = (p >> 18u) & 15u;
  let meshed = ((p >> 23u) & 1u) == 0u && U.sway.w > 0.0;   // on the near list: bits 24-31 its mesh's weight, not a widening
  let airQ = U.air.x > 0.0;   // air mode: bits 24-28 the widening, 29-31 the tree's share (decide)
  let widen = select(select(1.0 + f32(p >> 24u) / 255.0, 1.0 + f32((p >> 24u) & 31u) / 31.0, airQ), 1.0, meshed);
  let seed = treeSeed(rec.x, rec.y);
  let layer = treeOf(dl, CROWN * r / max(h, 0.1), hash01(seed ^ ${VARIANT_SALT}u), rec.x, rec.y);   // T1: the atlas layer (a variant of the species)
  let S = SH[layer];
  let yaw = hash01(seed) * 6.2831853; let cy = cos(yaw); let sy = sin(yaw);
  // the lidar crown's radius (a shrub: as wide as tall). T1: up to 2.2 × the height (was 1.6: the clamp held most crowns,
  // so every tree of a species had one width); the snag and the shrub keep 1.6 (a stem is not widened)
  let sxz = clamp(CROWN * r / S.rho, 0.45 * h, select(${f(SXZ_MAX)}, 1.6, dl == 5u || dl == 6u) * h) * widen * crownJit(seed);   // (a crown ± its own width: forest/variety.js)
  // sunk 0.25 m + 1.5 % so a trunk's foot never floats on a slope; a shrub (layer 6) only 0.08 m: its skirt lies on the ground
  let sink = select(0.25 + 0.015 * h, 0.08, layer == 6u);
  let base = vec3f(rec.x, rec.z - sink, rec.y);
  // the camera in the tree's unit frame (height 1, the crown's radius rho), and the view direction from the crown's centre
  let cw = rotY(F.cam.xyz - base, cy, -sy);
  let ql = vec3f(cw.x / sxz, cw.y / h, cw.z / sxz);
  let d = normalize(ql - vec3f(0.0, 0.5, 0.0));
  // in the air (ABOVE) the card turns from facing the view to lying flat on the crown, and its elevation e picks the frames
  let e0 = asin(clamp(d.y, -1.0, 1.0));
  let flUp = smoothstep(${f(ABOVE.flat[0] * Math.PI / 180)}, ${f(ABOVE.flat[1] * Math.PI / 180)}, e0);
  let fl = U.air.x * max(flUp, U.air.z * smoothstep(${f(ABOVE.down[0] * Math.PI / 180)}, ${f(ABOVE.down[1] * Math.PI / 180)}, e0));
  let e = mix(e0, ETOP, fl);
  let hx = max(length(d.xz), 1e-6);
  let nd = select(d, vec3f(d.x / hx * cos(e), sin(e), d.z / hx * cos(e)), fl > 0.0);
  var right: vec3f; var up: vec3f; viewBasis(nd, &right, &up);
  let win = vWin(e, S.R);
  // the strip's rows, foot to top (the uvs stay affine in q: the rows change no pixel of a still card)
  let cu = select(-S.R, S.R, (vi & 1u) == 1u); let cv = mix(win.x, win.y, f32(vi >> 1u) / ${f(SWAY.rows - 1)});
  let q = vec3f(0.0, 0.5, 0.0) + right * cu + up * (cv - 0.5 * cos(e));
  let spr = sxz * mix(1.0, ${f(ABOVE.spread)}, fl);
  let ofs = rotY(vec3f(q.x * spr, q.y * h, q.z * spr), cy, sy);
  // the sway (forest/sway.js): the local wind at the root, the tree's own phase, bent from the foot (q.y: the height's share)
  var sw = vec2f(0.0);
  if (U.sway.x > 0.0) { sw = treeSway(windLocal(rec.xy).xy, F.cam.w, hash01(seed ^ SWAY_SALT) * 6.2831853, q.y, h, U.sway.x); }
  let ln = treeLean(seed) * q.y * h;   // the stem's own lean (forest/variety.js), bent from the foot as the sway
  let shake = crownHit(rec.xy, q.y, h);   // a struck crown's shake
  let world = base + ofs + vec3f(sw.x + ln.x + shake.x, 0.0, sw.y + ln.y + shake.y);
  // the 4 frames round the view: 2 azimuths × 2 elevations (from below: the 0° row)
  let a = atan2(d.x, d.z); let af = (a + select(0.0, 6.2831853, a < 0.0)) / AZS;
  let fa0 = u32(floor(af)) % NA; let fa1 = (fa0 + 1u) % NA; let wa = fract(af);
  let emax = select(EMAX, ETOP, U.air.x > 0.0);
  let ef = clamp(e, 0.0, emax) / ELS;
  let fe0 = min(u32(floor(ef)), select(NE - 2u, NE - 1u, U.air.x > 0.0));
  let we = clamp(ef - f32(fe0), 0.0, 1.0);
  var o: CV;
  o.pos = F.viewProj * vec4f(world, 1.0); o.world = world;
  o.uv01 = vec4f(frameUV(q, fa0, fe0, S.R), frameUV(q, fa1, fe0, S.R));
  o.uv23 = vec4f(frameUV(q, fa0, fe0 + 1u, S.R), frameUV(q, fa1, fe0 + 1u, S.R));
  o.w = vec4f((1.0 - wa) * (1.0 - we), wa * (1.0 - we), (1.0 - wa) * we, wa * we);
  o.fr = vec4u(fa0, fa1, fe0, layer);
  o.rot = vec4f(cy, sy, h / sxz, 0.9 + 0.2 * hash01(seed ^ 0x9e3779b9u));
  o.ofs = vec4f(ofs, h);
  o.dW = vec4f(rotY(vec3f(nd.x * sxz, nd.y * h, nd.z * sxz), cy, sy), S.rho * sxz);
  // T1: a hue per tree, ± 4 % toward olive or blue-green (a red fir leans blue; 2026-12-02: never toward a yellow-green), its value ± 12 %
  let hk = clamp((hash01(seed ^ 0x68e31da4u) - 0.5) * 2.0 - select(0.25, 0.6, dl == 3u), -1.0, 1.0);
  // from above (the top tile's weight): the crown's own value and cast (ABOVE.tone, olive)
  let topW = U.air.x * max(select(0.0, we, fe0 + 1u >= NE), ${f(ABOVE.side)});
  let topK = topTone(seed);
  o.hue = vec4f((vec3f(1.0) + 0.04 * hk * vec3f(0.6, 0.15, -1.0)) * (0.88 + 0.24 * hash01(seed ^ 0x51ed27u)) * mix(vec3f(1.0), topK, topW) * standK(rec.xy, distance(F.cam.xyz, vec3f(rec.x, rec.z, rec.y)))${V.crownVar > 0 ? ' * crownK(seed, dl, rec.xy)' : ''}, 0.5 * h * (1.0 - S.cb));   // × the stand's tone (forest/variety.js: the far canopy's too), a region's crown colour
  // the near trees: a tree on the near list hands over to its mesh by the cull's weight; wholly the mesh: the card is not
  // drawn at all (its vertices off the screen)
  o.nf = select(select(1.0, f32(p >> 29u) / 7.0, airQ), cardShare(f32(p >> 24u) / 255.0), meshed);
  if (o.nf <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); }
  return o;
}
fn atlasUV(uv: vec2f, fa: u32, fe: u32) -> vec2f {
  let m = vec2f(${(0.5 / fw).toFixed(6)}, ${(0.5 / fh).toFixed(6)});   // half a texel: never the next frame's
  return vec2f((f32(fa) + clamp(uv.x, m.x, 1.0 - m.x)) / f32(NA), (f32(fe) + clamp(uv.y, m.y, 1.0 - m.y)) / f32(NE));
}
fn topUV(uv: vec2f) -> vec2f { let m = vec2f(${(0.5 / fw).toFixed(6)}, ${(0.5 / fh).toFixed(6)}); return clamp(uv, m, 1.0 - m); }
struct CO { @location(0) c: vec4f${msaa > 1 ? ', @builtin(sample_mask) m: u32' : ''} }
@fragment fn fs(v: CV) -> CO {
  // the card going (the crossfade): its share of the samples under MSAA, else of the pixels
  ${msaa > 1 ? 'var smask = 15u; if (v.nf < 1.0) { smask = nearMask(v.pos.xy, v.nf); if (smask == 0u) { discard; } }' : 'if (nearDither(v.pos.xy) >= v.nf) { discard; }'}
  let L = i32(v.fr.w); let layer = v.fr.w;
  let u0 = atlasUV(v.uv01.xy, v.fr.x, v.fr.z); let u1 = atlasUV(v.uv01.zw, v.fr.y, v.fr.z);
  let u2 = atlasUV(v.uv23.xy, v.fr.x, v.fr.z + 1u); let u3 = atlasUV(v.uv23.zw, v.fr.y, v.fr.z + 1u);
  // the raised row only when the view is raised (every boat view: none; its weight is the instance's, so the branch is
  // coherent): 4 reads, not 8
  let raised = v.w.z + v.w.w > 0.0;
  // the raised row is the top view (air mode, past 60°): one tile, the same crown for both azimuths
  let top = v.fr.z + 1u >= NE;
  let ut = topUV(v.uv23.xy);
  let a0 = textureSample(tA, sA, u0, L); let a1 = textureSample(tA, sA, u1, L);
  var a2 = vec4f(0.0); var a3 = vec4f(0.0);
  // a conifer's top tile is its crown from above (TOP_CROWN_WGSL)
  let tpk = select(0.0, 1.0, top && SH[layer].kind < 2.5);
  if (raised) {
    if (top) { a2 = textureSampleBias(tTA, sA, ut, L, ${f(ABOVE.bias)}); a3 = a2; }
    else { a2 = textureSample(tA, sA, u2, L); a3 = textureSample(tA, sA, u3, L); }
  }
  // the outline: the frames' falling alphas mixed, then cut (a frame's edge moves toward the next, never doubles)
  let al = dot(v.w, vec4f(a0.a, a1.a, a2.a, a3.a));
  let thr = ${CARD_CUT.toFixed(2)};
  ${msaa > 1 ? 'let aa = clamp((al - thr) / max(fwidth(al), 1e-4) + 0.5, 0.0, 1.0);\n  if (aa <= 0.0) { discard; }' : 'if (al < thr) { discard; }\n  let aa = 1.0;'}
  let b0 = textureSample(tN, sA, u0, L); let b1 = textureSample(tN, sA, u1, L);
  var b2 = vec4f(0.0); var b3 = vec4f(0.0);
  if (raised) {
    if (top) { b2 = textureSampleBias(tTN, sA, ut, L, ${f(ABOVE.bias)}); b3 = b2; }
    else { b2 = textureSample(tN, sA, u2, L); b3 = textureSample(tN, sA, u3, L); }
  }
  // All atlas gradients are available. Reject empty coverage before lighting.
  ${msaa > 1 ? 'smask = smask & covMask(v.pos.xy, aa); if (smask == 0u) { discard; }' : ''}
  // the channels: each frame by its weight and its own alpha (a frame whose texel lies outside its outline says little)
  let wc = v.w * vec4f(a0.a, a1.a, a2.a, a3.a); let ws = max(wc.x + wc.y + wc.z + wc.w, 1e-4);
  let nl0 = (wc.x * a0.xyz + wc.y * a1.xyz + wc.z * a2.xyz + wc.w * a3.xyz) / ws * 2.0 - 1.0;
  let B = (wc.x * b0 + wc.y * b1 + wc.z * b2 + wc.w * b3) / ws;
  // the unit frame's normal into the world (its x and z scaled by the crown, y by the height), turned with the tree
  let n0 = normalize(rotY(vec3f(nl0.x * v.rot.z, nl0.y, nl0.z * v.rot.z), v.rot.x, v.rot.y));
  let s = normalize(F.sun.xyz);
  let V = normalize(F.cam.xyz - v.world);
  // the pixel back where it stood on the tree: the depth along the view (± the frame's half-width)
  let S = SH[layer];
  let dz = (B.x - 0.5) * 2.0 * (S.R + 0.5);   // (the bake's range: the frame's half-width + half the height, for the raised rows)
  let rel = v.ofs.xyz + v.dW.xyz * dz;   // from the stem's foot (world m)
  let wt = v.world + v.dW.xyz * dz;
  var col = treeColor(n0, B, rel, wt, v.world, V, v.ofs.w, v.dW.w, v.hue.w, v.hue.xyz, v.rot.w, layer, -1.0, ${V.bark ? 'barkK(layer)' : 'vec3f(1.0)'});
  // from above the crown's domes are lit on the sun's side and shaded on the far side (ABOVE.lit): a gradient with their slope
  col *= mix(1.0, mix(${f(ABOVE.lit[0])}, ${f(ABOVE.lit[1])}, smoothstep(-0.5, 0.5, dot(n0.xz, normalize(s.xz + vec2f(1e-5, 0.0))))), tpk * (v.w.z + v.w.w));
  var out = aerialLand(col, v.pos.xy, v.world);
  // M5a's clouds: a cloud nearer than this tree along the view ray lies over it (the terrain's rule)
  let toP = v.world - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }
  return CO(vec4f(out, aa)${msaa > 1 ? ', smask' : ''});
}`;

// --- the near trees (LOD0, forest/near.js): the trees big on the screen drawn as their real meshes ---
// the sort: one workgroup puts the frame's near keys in order (a bitonic sort of NEAR_CAP_MAX keys: the layer, then the
// card's slot), copies each tree's record into the near list and writes each layer's drawIndexedIndirect (its index range,
// its count; firstInstance 0: the vertex stage finds its layer's first record in starts[])
export const NEAR_SORT_WGSL = (ranges) => `
const CAPN = ${NEAR_CAP_MAX}u; const NL = ${ranges.length}u; const SB = ${SLOT_BITS}u; const LS = ${LAYER_SHIFT}u;
struct Near { n: u32, p1: u32, p2: u32, p3: u32, keys: array<u32, CAPN> }
@group(0) @binding(0) var<storage, read> near: Near;
@group(0) @binding(1) var<storage, read> vis: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> list: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> dargs: array<u32>;
@group(0) @binding(4) var<storage, read_write> starts: array<u32>;
var<workgroup> K: array<u32, CAPN>;
const IR: array<vec2u, NL> = array<vec2u, NL>(${ranges.map((r) => `vec2u(${r.i0}u, ${r.ni}u)`).join(', ')});
fn lowerBound(x: u32, n: u32) -> u32 { var lo = 0u; var hi = n; while (lo < hi) { let m = (lo + hi) >> 1u; if (K[m] < x) { lo = m + 1u; } else { hi = m; } } return lo; }
@compute @workgroup_size(256) fn nearSort(@builtin(local_invocation_index) li: u32) {
  let n = min(near.n, CAPN);
  for (var i = li; i < CAPN; i += 256u) { K[i] = select(0xffffffffu, near.keys[i], i < n); }
  workgroupBarrier();
  for (var k = 2u; k <= CAPN; k <<= 1u) {
    for (var j = k >> 1u; j > 0u; j >>= 1u) {
      for (var q = li; q < CAPN / 2u; q += 256u) {
        let i = 2u * j * (q / j) + (q % j); let l = i + j;
        let a = K[i]; let b = K[l];
        if ((a > b) == ((i & k) == 0u)) { K[i] = b; K[l] = a; }
      }
      workgroupBarrier();
    }
  }
  for (var i = li; i < n; i += 256u) { list[i] = vis[K[i] & ((1u << SB) - 1u)]; }
  if (li < NL) {
    let lo = lowerBound(li << LS, n); let hi = select(lowerBound((li + 1u) << LS, n), n, li + 1u >= (1u << (32u - LS)));
    dargs[li * 5u] = IR[li].y; dargs[li * 5u + 1u] = hi - lo; dargs[li * 5u + 2u] = IR[li].x; dargs[li * 5u + 3u] = 0u; dargs[li * 5u + 4u] = 0u;
    starts[li] = lo;
  }
}`;
// the near trees' tuft masks: the tuft's needles (tuftCut, the bake's own rule) photographed once into a 512² texture, four
// tufts in its four channels, each mip level cut at its own pixel width (so the far tuft keeps its own solid core, as the
// rule does, and never thins away); the depth pass reads one texel where it ran the rule per pixel (the pines' many sheets)
export const TUFT_TEX = Object.freeze({ size: 512, R: 0.5, seeds: [0.37, 1.91, 3.3, 5.7] });
export const TUFT_BAKE_WGSL = `
${TREE_CUT_WGSL}
struct TB { size: u32, p1: u32, p2: u32, p3: u32 }
@group(0) @binding(0) var dst: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(1) var<uniform> T: TB;
@compute @workgroup_size(8, 8) fn tuftBake(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= T.size || g.y >= T.size) { return; }
  let R = ${f(TUFT_TEX.R)}; let S = f32(T.size);
  let p = (vec2f(g.xy) + 0.5) / S * 2.0 - 1.0;
  let tx = vec4f(p * R, R, 1.0); let fw = 2.0 * R / S;
  var c = vec4f(0.0);
  ${TUFT_TEX.seeds.map((sd, i) => `c[${i}] = tuftCut(tx, ${f(sd)}, fw);`).join('\n  ')}
  textureStore(dst, vec2i(g.xy), c);
}`;
// the near firs' and cedars' branchlet sprays (forest/trees.js lod0, KIND.branchlet): the bake's spray rule (sprayCut) over
// one branchlet of BRANCHLET_TEX.len m in its own frame (along 0..1, across −1..1; its half-width as the mesh builds it),
// four branchlets in the four channels, each mip cut at its own pixel width
export const BRANCHLET_TEX = Object.freeze({ w: 256, h: 512, len: 0.6, wid: 0.22, seeds: [0.41, 2.13, 3.77, 5.29] });
export const BRANCHLET_BAKE_WGSL = `
${TREE_CUT_WGSL}
struct TB { w: u32, h: u32, p2: u32, p3: u32 }
@group(0) @binding(0) var dst: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(1) var<uniform> T: TB;
fn env(t: f32) -> f32 { return sqrt(max(0.0, 5.07 * t * (1.0 - t) * (1.0 - 0.45 * t))); }
@compute @workgroup_size(8, 8) fn branchletBake(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= T.w || g.y >= T.h) { return; }
  let v = (f32(g.x) + 0.5) / f32(T.w) * 2.0 - 1.0; let u = (f32(g.y) + 0.5) / f32(T.h);
  let L = ${f(BRANCHLET_TEX.len)}; let w = ${f(BRANCHLET_TEX.wid)} * env(min(0.15 + 0.85 * u, 1.0)) + 0.03;
  let tx = vec4f(u * L, v * w, abs(v), 0.0);
  let fw = max(L / f32(T.h), 2.0 * w / f32(T.w));
  var c = vec4f(0.0);
  ${BRANCHLET_TEX.seeds.map((sd, i) => `c[${i}] = sprayCut(tx, ${f(sd)}, fw);`).join('\n  ')}
  textureStore(dst, vec2i(g.xy), c);
}`;
// the near tree's crown toward the sun: how much of the crown's foliage lies between a point and the sun, marched through
// the species' own envelope (forest/trees.js: R0 × (1 − y)^pw + 0.014 of the height, foliage from y0), as light through a
// cloud of needles (Beer–Lambert); a pine's open crown lets more through
export const NEAR_LIGHT = Object.freeze({ steps: 8, step: 0.035, k: 7.0, floor: 0.08, aoMix: 0.7, twig: 0.55, grain: 0.25, bough: [0.62, 0.62, 0.7], dead: [0.75, 0.85, 1.05], dens: { pine: 0.55, brush: 0.7, fir: 1.0, cedar: 1.0, snag: 0.1, shrub: 0.6, aspen: 0.5 } });
// the near tree's wind (forest/sway.js's trunk bend, the card's, so mesh and card lean as one; then each bough's own bob,
// out along it, and the tufts' shiver): m per (m/s × m out from the stem)
export const NEAR_WIND = Object.freeze({ bough: 0.0035, boughW: 2.1, lagSPerM: 0.11, tuft: 0.0012, tuftW: 5.3 });
export const NEAR_DRAW_WGSL = (frameStruct, msaa, ranges, V = VARIETY) => `${DRAW_HEAD(frameStruct, '@group(2) @binding(1) var<storage, read> nstart: array<u32>;\n@group(2) @binding(2) var tTuft: texture_2d<f32>;\n@group(2) @binding(3) var sTuft: sampler;\n@group(2) @binding(9) var tBranch: texture_2d<f32>;', V)}
${TREE_CUT_WGSL}
${TREE_SURF_WGSL}
const NLY = ${ranges.length}u;
const VR: array<u32, NLY> = array<u32, NLY>(${ranges.map((r) => `${r.v0}u`).join(', ')});
const MODEL_H: array<f32, NLY> = array<f32, NLY>(${SPECIES.map((s) => f(s.H)).join(', ')});
const TXS: array<f32, NLY> = array<f32, NLY>(${SPECIES.map((s, l) => f(txsOf(l))).join(', ')});
const ENV: array<vec4f, NLY> = array<vec4f, NLY>(${SPECIES.map((s) => `vec4f(${f(s.R0 ?? 1)}, ${f(s.pw ?? 1)}, ${f(s.y0 ?? 0)}, ${f(NEAR_LIGHT.dens[s.foliage] ?? 1)})`).join(', ')});
struct VI { @location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) mat: vec4f, @location(3) tx: vec4f }
struct NV {
  @builtin(position) @invariant pos: vec4f,   // (the depth pass and the shading pass meet at the same depth: equal)
  @location(0) world: vec3f,                       // the drawn point (swayed)
  @location(1) bp: vec3f,                          // the point in the tree's unit frame
  @location(2) n: vec3f,                           // its normal there
  @location(3) mat: vec4f, @location(4) tx: vec4f,
  @location(5) rel: vec3f,                         // from the stem's foot (world m, still)
  @location(6) @interpolate(flat) tr: vec4f,       // the yaw (cos, sin), the part's level scale (the crown's; an anchored part's own), the height
  @location(7) @interpolate(flat) hue: vec4f,      // the tree's hue, its crown's half-height (m)
  @location(8) @interpolate(flat) misc: vec4f,     // its tint, the mesh's share, its crown's radius (m), the layer
  @location(9) @interpolate(flat) cam: vec3f,      // the eye in the part's unit frame
  @location(10) fac: vec4f,                        // the needles' facets (the bake's 1.9 a metre, at the vertex) and their tone
  @location(11) sunK: f32,                         // the crown's light toward the sun at the vertex (crownToSun)
}
@vertex fn vs(a: VI, @builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> NV {
  var layer = 0u; for (var l = 1u; l < NLY; l++) { if (vi >= VR[l]) { layer = l; } }
  let rec = vis[nstart[layer] + ii]; let p = bitcast<u32>(rec.w);
  let h = f32(p & 1023u) * 0.1; let r = f32((p >> 10u) & 255u) * 0.1; let dl = (p >> 18u) & 15u;
  let seed = treeSeed(rec.x, rec.y);
  let S = SH[layer];
  let yaw = hash01(seed) * 6.2831853; let cy = cos(yaw); let sy = sin(yaw);
  let sxz = clamp(CROWN * r / S.rho, 0.45 * h, select(${f(SXZ_MAX)}, 1.6, dl == 5u || dl == 6u) * h) * crownJit(seed);   // (never widened: bits 24-31 its weight)
  let sink = select(0.25 + 0.015 * h, 0.08, layer == 6u);
  let base = vec3f(rec.x, rec.z - sink, rec.y);
  // an anchored part (forest/trees.js ANCHOR: a tuft, a limb's ring, the lodgepole's sheet) stands where the crown's width puts its
  // anchor and keeps its own proportions round it (forest/near.js NEAR_PART, partAt): never a sheet of needles stretched into a fan
  let anchored = a.tx.w > 1.5 && a.mat.x < 4.5 && (a.mat.x < 1.5 || a.mat.x > 2.5);
  let aw = a.tx.w - 2.0; let aqz = floor(aw / ${f(ANCHOR.q)});
  let anc = select(vec2f(0.0), vec2f(aw - ${f(ANCHOR.q)} * aqz, aqz) / ${f(ANCHOR.half)} - 1.0, anchored);
  let pxz = select(sxz, min(sxz, ${f(NEAR_PART.widen)} * h), anchored);
  let ofs = rotY(vec3f(anc.x * sxz + (a.pos.x - anc.x) * pxz, a.pos.y * h, anc.y * sxz + (a.pos.z - anc.y) * pxz), cy, sy);
  let nearWeight = f32(p >> 24u) / 255.0;
  // the wind: the trunk's bend (the card's), then the boughs' bob and the tufts' shiver
  var sw = vec3f(0.0);
  if (U.sway.x > 0.0) {
    let wv = windLocal(rec.xy).xy; let spd = length(wv); let ph = hash01(seed ^ SWAY_SALT) * 6.2831853;
    let tb = treeSway(wv, F.cam.w, ph, a.pos.y, h, U.sway.x); sw = vec3f(tb.x, 0.0, tb.y);
    if (a.mat.w >= 0.0 && spd > 1e-3) {
      // A wave travels out from the stem. Use the actual widths of the anchored limbs.
      // Fade the detail into the common trunk bend at the card handover.
      let rr = length(ofs.xz);
      let motion = min(spd, 16.0) * U.sway.x * smoothstep(0.0, 1.0, nearWeight);
      let localT = F.cam.w - min(rr, 6.0) * ${f(NEAR_WIND.lagSPerM)};
      let bp0 = hash11(a.mat.w * 0.731 + ph) * 6.2831853;
      let bob = sin(localT * (${f(NEAR_WIND.boughW)} + 0.8 * hash11(a.mat.w + 3.1)) + bp0) * motion * ${f(NEAR_WIND.bough)} * rr;
      let shv = select(0.0, sin(localT * ${f(NEAR_WIND.tuftW)} + bp0) * motion * ${f(NEAR_WIND.tuft)} * min(rr, 1.0), a.mat.x > 3.5 && a.mat.x < 4.5);
      sw += vec3f(wv.x / spd * (0.4 * bob + shv), bob + shv, wv.y / spd * (0.4 * bob + shv));
    }
  }
  let ln = treeLean(seed) * a.pos.y * h;   // the card's lean (forest/variety.js)
  let shake = crownHit(rec.xy, a.pos.y, h);   // a struck crown's shake
  var world = base + ofs + sw + vec3f(ln.x + shake.x, 0.0, ln.y + shake.y);
  world.y -= boughBent(rec.xy, world.y, a.mat.w, length(a.pos.xz) * sxz, seed);   // its bent boughs
  let cw = rotY(F.cam.xyz - base, cy, -sy);
  var o: NV;
  o.pos = F.viewProj * vec4f(world, 1.0); o.world = world;
  o.bp = a.pos; o.n = a.nrm; o.mat = a.mat; o.tx = a.tx; o.rel = ofs;
  o.tr = vec4f(cy, sy, pxz, h);
  let hk = clamp((hash01(seed ^ 0x68e31da4u) - 0.5) * 2.0 - select(0.25, 0.6, dl == 3u), -1.0, 1.0);
  let grade = U.air.x * max(U.air.z, ${f(ABOVE.side)});   // (the cards' grade from above, their own olive: one tone with the card)
  o.hue = vec4f((vec3f(1.0) + 0.04 * hk * vec3f(0.6, 0.15, -1.0)) * (0.88 + 0.24 * hash01(seed ^ 0x51ed27u)) * mix(vec3f(1.0), topTone(seed), grade) * standK(rec.xy, distance(F.cam.xyz, vec3f(rec.x, rec.z, rec.y)))${V.crownVar > 0 ? ' * crownK(seed, dl, rec.xy)' : ''}, 0.5 * h * (1.0 - S.cb));   // × the view from above's grade (the cards'), the stand's tone (forest/variety.js: the far canopy's too), a region's crown colour
  o.misc = vec4f(0.9 + 0.2 * hash01(seed ^ 0x9e3779b9u), meshShare(nearWeight), S.rho * sxz, f32(layer));
  o.cam = vec3f(anc.x + (cw.x - anc.x * sxz) / pxz, cw.y / h, anc.y + (cw.z - anc.y * sxz) / pxz);   // (the eye in the part's own unit frame)
  // per vertex (smooth over a tree's sheets): the needles' facets and tone (the bake's rule) and the crown toward the sun
  let pm = a.pos * MODEL_H[layer]; let qf = pm * select(1.9, 9.0, layer == 6u);
  o.fac = vec4f(vec3f(vn3(qf), vn3(qf + vec3f(17.3, 5.1, 2.9)), vn3(qf + vec3f(3.7, 41.7, 11.3))) - 0.5,
    saturate(0.55 * vn3(pm * 0.23 + vec3f(3.1, 0.0, 7.7)) + 0.30 * hash11(a.mat.w * 1.37 + f32(layer)) + 0.20 * a.mat.z));
  let sr = rotY(normalize(F.sun.xyz), cy, -sy);
  o.sunK = max(crownToSun(a.pos, normalize(vec3f(sr.x / sxz, sr.y / h, sr.z / sxz)), layer), ${f(NEAR_LIGHT.floor)});
  return o;
}
// the crown's foliage between a point (unit frame) and the sun (su: the sun's direction in the unit frame, normalised)
fn crownToSun(bp: vec3f, su: vec3f, layer: u32) -> f32 {
  let E = ENV[layer]; var od = 0.0;
  for (var i = 1; i <= ${NEAR_LIGHT.steps}; i++) {
    let q = bp + su * (f32(i) * ${f(NEAR_LIGHT.step)});
    let cr = E.x * pow(max(0.02, 1.0 - q.y / 1.015), E.y) + 0.014;
    od += (1.0 - smoothstep(0.75, 1.15, length(q.xz) / cr)) * step(E.z - 0.03, q.y) * step(q.y, 1.0);
  }
  return exp(-od * ${f(NEAR_LIGHT.step)} * ${f(NEAR_LIGHT.k)} * E.w);
}
// the depth pass: the crossfade's dither and the needles' cut (alpha to coverage), depth only; the shading pass then lights
// only what the depth kept (equal: each pixel once, however many sheets lie behind it)
struct DO { @location(0) c: vec4f${msaa > 1 ? ', @builtin(sample_mask) m: u32' : ''} }
@fragment fn fsDepth(v: NV) -> DO {
  // the mesh coming in (the crossfade): its share of the samples under MSAA, else of the pixels
  ${msaa > 1 ? 'let smask = nearMask(v.pos.xy, v.misc.y); if (smask == 0u) { discard; }' : 'if (nearDither(v.pos.xy) >= v.misc.y) { discard; }'}
  let layer = u32(v.misc.w + 0.5);
  // the needles' cut first (most of a sheet's pixels go here), then the rest; the pattern's scale is the species' (a sheet's fourth
  // coordinate may be its anchor)
  let txp = v.tx.xy * TXS[layer];
  let d1 = dpdx(txp); let d2 = dpdy(txp); let fwp = sqrt(0.5 * (dot(d1, d1) + dot(d2, d2)));
  let k = v.mat.x; let sd = v.mat.w; let bark = k > 2.5 && k < 3.5;
  var cut = 1.0;
  if (k > 5.5) {
    // a branchlet spray (BRANCHLET_TEX): one of four by the bough's seed
    let m = textureSample(tBranch, sTuft, vec2f(v.tx.y * 0.5 + 0.5, v.tx.x));
    let ch = u32(hash11(sd * 5.1 + v.tx.w * 7.0) * 16.0) & 3u;
    cut = select(select(select(m.x, m.y, ch == 1u), m.z, ch == 2u), m.w, ch == 3u);
  }
  else if (k < 1.5) { cut = sprayCut(vec4f(txp, v.tx.z, 0.0), sd, fwp); }
  else if (k < 2.5) { cut = curtainCut(vec4f(txp, v.tx.z, 0.0), sd, fwp); }
  else if (k > 3.5 && k < 4.5) {
    // the tuft's mask (TUFT_TEX): one of four, turned by the tuft's own seed
    let hs = hash11(sd * 3.7 + 1.3); let an = hs * 6.2831853; let cs = cos(an); let sn = sin(an);
    let q = v.tx.xy / max(v.tx.z, 1e-4); let qr = vec2f(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
    let m = textureSample(tTuft, sTuft, qr * 0.5 + 0.5);
    let ch = u32(hs * 16.0) & 3u;
    cut = select(select(select(m.x, m.y, ch == 1u), m.z, ch == 2u), m.w, ch == 3u) * step(length(q), 1.0);
  }
  else if (k > 4.5) { cut = leafCut(v.tx, sd, fwp); }
  ${msaa > 1 ? 'let aa = saturate((cut - 0.5) / max(fwidth(cut), 0.02) + 0.5);   // (the mask sharpened to the pixel: crisp needles, coverage for the edge)\n  if (aa <= 0.02) { discard; }' : 'if (cut < 0.5) { discard; }\n  let aa = 1.0;'}
  ${msaa > 1 ? 'let cm = smask & covMask(v.pos.xy, aa); if (cm == 0u) { discard; }' : ''}
  return DO(vec4f(0.0, 0.0, 0.0, aa)${msaa > 1 ? ', cm' : ''});
}
@fragment fn fs(v: NV) -> @location(0) vec4f {
  let layer = u32(v.misc.w + 0.5);
  let k = v.mat.x; let sd = v.mat.w; let bark = k > 2.5 && k < 3.5;
  let fdir = normalize(v.cam - v.bp);
  var Ng = normalize(cross(dpdx(v.bp), dpdy(v.bp))); if (dot(Ng, fdir) < 0.0) { Ng = -Ng; }
  let N0 = normalize(v.n); let fc = dot(N0, Ng);
  // the true normal (the bake's rule: a sheet turned to the viewer through its face, then the needles' facets: here the
  // vertex's, interpolated)
  var N = N0; if (!bark) { N = N0 - 2.0 * min(fc, 0.0) * Ng; }
  N = normalize(N + v.fac.xyz * select(select(1.1, 0.8, k > 4.5 && k < 5.5), 0.3, bark));
  var tone = v.fac.w; var ao = saturate(v.mat.y * (0.3 + 0.7 * v.mat.z)) * tuftCore(k, v.tx);
  // a spray's own shade: dark along its twig, lit toward the needles' tips, and uneven from sheet to sheet by the needles' facets
  // (the vertex's: no noise read a pixel), never one smooth plate
  if (k > 5.5) { ao *= mix(${f(NEAR_LIGHT.twig)}, 1.0, smoothstep(0.05, 0.7, abs(v.tx.y))); }
  if (!bark) { ao *= 1.0 + ${f(2 * NEAR_LIGHT.grain)} * v.fac.x; }
  if (bark) {
    // the bark's plates per pixel (the bake's rule); the stem seen close: its plates stand proud of deep fissures (the plates'
    // own noise as relief, the fissures dark and shut off from the sky)
    let pm = v.bp * MODEL_H[layer];
    // The baked bark is broad enough to survive on a card. On a resolved
    // conifer stem split it into long, narrow plates along the grain.
    let stem = sd < -0.5 && sd > -1.5 && layer != ${ASPEN_LAYER}u && layer != ${ASPEN_PLACE_LAYER}u;
    let footprint = max(length(dpdx(pm)), length(dpdy(pm)));
    let relief = select(0.0, 1.0 - smoothstep(0.006, 0.032, footprint), stem);
    let pq = pm * vec3f(3.2, 0.85, 3.2) + vec3f(f32(layer) * 7.0);
    let plates = pm * vec3f(27.0, 4.0, 27.0) + vec3f(f32(layer) * 7.0);
    let wide = vn3(pq);
    let split = abs(wide - 0.5) * (1.0 + vn3(pq * 2.3));
    let fis0 = smoothstep(0.08, 0.2, split);
    let coarseTone = 0.65 + 0.45 * vn3(pq * 0.5 + vec3f(5.0));
    let grain = vn3(pm * 14.0);
    tone = saturate((0.25 + 0.75 * fis0) * coarseTone * (0.85 + 0.3 * grain));
    if (sd < -1.5) { tone = 0.08 + 0.12 * vn3(pm * 6.0); }
    if (layer == ${ASPEN_LAYER}u || layer == ${ASPEN_PLACE_LAYER}u) { tone = (0.78 + 0.22 * vn3(pm * vec3f(2.0, 0.6, 2.0))) * (1.0 - 0.8 * smoothstep(0.74, 0.84, vn3(pm * vec3f(7.0, 2.2, 7.0) + vec3f(9.0)))); }   // the aspen's smooth white bark (treeSurf's rule)
    else if (stem) {
      // Surface gradient from neighbouring pixels, with no extra noise reads.
      let p0 = vn3(plates + vec3f(0.65 * grain));
      let dx = dpdx(pm); let dy = dpdy(pm);
      let ax = cross(dy, N); let ay = cross(N, dx);
      let det = dot(dx, ax);
      let grad = (ax * dpdx(p0) + ay * dpdy(p0)) * sign(det) / max(abs(det), 1e-7);
      let cut = 1.0 - smoothstep(0.14, 0.49, p0);
      N = normalize(N - clamp(grad * 0.014, vec3f(-0.26), vec3f(0.26)) * relief);
      let fissure = smoothstep(0.07, 0.3, split);
      let plateTone = coarseTone * (0.44 + 0.5 * p0 + 0.24 * (grain - 0.5)) * (1.0 - 0.45 * cut);
      tone = mix(tone * (0.35 + 0.65 * fissure), plateTone, relief);
      ao *= mix(0.45 + 0.55 * fissure, 0.91 - 0.36 * cut, relief) * mix(0.68, 1.0, smoothstep(0.0, 0.85, pm.y));
    }
  }
  let sxz = v.tr.z; let h = v.tr.w;
  let n0 = normalize(rotY(vec3f(N.x / sxz, N.y / h, N.z / sxz), v.tr.x, v.tr.y));
  let B = vec4f(0.5, ao, tone, select(0.0, 1.0, bark));
  let selfS = v.sunK * mix(1.0, smoothstep(0.12, 0.55, B.y), ${f(NEAR_LIGHT.aoMix)});
  let V = normalize(F.cam.xyz - v.world);
  var col = treeColor(n0, B, v.rel, v.world, v.world, V, h, v.misc.z, v.hue.w, v.hue.xyz, v.misc.x, layer, selfS, select(select(vec3f(1.0), vec3f(${NEAR_LIGHT.dead.join(', ')}), sd < -1.5), vec3f(${NEAR_LIGHT.bough.join(', ')}), sd >= 0.0)${V.bark ? ' * barkK(layer)' : ''});
  var out = aerialLand(col, v.pos.xy, v.world);
  let toP = v.world - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let kc = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * kc.a + kc.rgb; }
  return vec4f(out, 1.0);
}`;

// wind: the water's wind texture (render/water.js windTexture: sim/windTex.js's fills), the one wind the trees sway in
export function createForest({ device, reg, graph, frameBGL, U, frameStruct = wgslStruct(), sky, terrain, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', variant = 'full', errors = [], reach = null, wind = null, region = REGION, near = null, canopyMapTier = 'off' }) {   // near: the near trees' config (forest/near.js NEAR.desktop; null: cards only, src/core/features.js nearTrees); region: the rules' box (forest/lod.js forestRegion: the start level's)
  const REGION_SLOTS = regionSlots(region);
  // the phone pass: a mutable copy, so a quality level's reach (engine/quality.js forestAt: thin, fade, far, shrubFar) can
  // change live through setReach (the picker and the cull read it each frame; the terrain's floor ↔ canopy blend is told too)
  const L = { ...(variant === 'phone' ? FOREST.phone : FOREST.desktop), ...(reach ?? {}) };
  const [fw, fh] = L.frame, AW = ATLAS.az * fw, AH = ATLAS.el.length * fh;
  const mips = Math.log2(Math.min(fw, fh)) - 1;   // down to 4 × 8 a frame
  const C = GPUShaderStage.COMPUTE, VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const shrubCap = L.shrubs ? CAP.shrubs : 0;
  const OFF = { trees: 0, shrubs: CAP.trees, region: CAP.trees + shrubCap, yard: CAP.trees + shrubCap + REGION_SLOTS };
  // air mode's fill (forest/scatter.js AIR_FILL): its window's slots after the yard's, only where air mode can run
  const fillR = canopyMapTier === 'off' ? null : airFillRegion(region), FILL_SLOTS = fillR ? AIR_FILL.tiles * AIR_FILL.tiles * fillR.n * fillR.n : 0;
  OFF.fill = OFF.yard + CAP.yard;
  const nInst = OFF.fill + FILL_SLOTS;

  // --- buffers and textures (all made now) ---
  const inst = device.createBuffer({ label: 'forest-instances', size: nInst * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });   // COPY_SRC: readInst (10a's page test)
  const vis = device.createBuffer({ label: 'forest-visible', size: L.cap * 16, usage: GPUBufferUsage.STORAGE });
  const args = device.createBuffer({ label: 'forest-args', size: 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_SRC });
  // T3: the canopy grid (render/canopy.js) from the lidar's trees and the region's slots, re-made with every place and scatter
  const canopy = createCanopy({ device, reg, inst, variant, region, ranges: [{ first: OFF.trees, count: 0 }, { first: OFF.region, count: REGION_SLOTS }] });
  // air mode: the canopy map round the eye (render/canopyMap.js; features.js canopyMap: none on a phone)
  const canopyMap = canopyMapTier === 'off' ? null : createCanopyMap({ device, reg, inst, tier: canopyMapTier });
  let treesVersion = 0;   // counts every place and scatter (the trees moved: the canopy map is re-made)
  // the ladder's air steps (engine/quality.js): the canopy map's coarse texels; the density under the eye (the fill, the footprint)
  let densityOff = false;
  // the measurement switch's air parts (main.js ?layers=: canopymap, airfloor, airdensity; tools/air-budget.mjs --off): all on in play
  const parts = { map: true, density: true };
  if (canopyMap) {
    AIR_STEPS.register({ id: 'canopyMap', on: () => airK > 0, give: () => canopyMap.coarse(true), take: () => canopyMap.coarse(false) });
    AIR_STEPS.register({ id: 'treeDensity', on: () => airK > 0, give: () => { densityOff = true; }, take: () => { densityOff = false; } });
  }
  const tilesBuf = device.createBuffer({ label: 'forest-tiles', size: MAX_TILES * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const fuData = new Float32Array(52);
  let hit = null, bent = null;   // the struck crown: { x, z, age }; its bent boughs: { x, y, z, age }
  let airK = 0;     // air mode (update's air): the view from above
  const sunA = [0, 1, 0];   // update's sun as the canopy map reads it
  fuData[32] = 1;   // the sway's gain (setSway)
  if (near) { fuData[33] = near.px0; fuData[34] = near.px1; }   // the near trees' band (on: fuData[35], each update)
  const fu = device.createBuffer({ label: 'forest-uniform', size: 208, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  // T5: atlas A the true normal + the alpha, atlas B (tN) the depth, ao, tone and bark (no colour: the draw lights it)
  const atlas = (what) => device.createTexture({ label: `forest-atlas-${what}`, size: [AW, AH, ATLAS_LAYERS], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
  const tA = atlas('normal'), tN = atlas('depth-ao-tone');
  // the top view (ABOVE): a tile a tree (fw × fh, the frame's own size), its two channels as the atlas's
  const topTex = (what) => device.createTexture({ label: `forest-top-${what}`, size: [fw, fh, ATLAS_LAYERS], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
  const tTA = topTex('normal'), tTN = topTex('depth-ao-tone');
  const view = (t, base, count = 1) => t.createView({ dimension: '2d-array', baseMipLevel: base, mipLevelCount: count });
  const sAtlas = device.createSampler({ label: 'forest-atlas', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge', maxAnisotropy: 1 });

  // --- T5: the trees' meshes (CPU, once) and the bake's own resources, made now and destroyed once the atlas is done:
  // the meshes' buffers, a row of frames at 2 × (two colour targets + depth), the layer's scratch before the dilation ---
  const tMesh = performance.now();
  const meshes = buildAll(SHAPES);
  const meshMs = performance.now() - tMesh;
  // the near trees (LOD0): the 13 meshes kept as one vertex and one index buffer (forest/near.js mergeMeshes), the near
  // keys (the cull appends; always made: the cull's layout binds it), the sorted list, each layer's indirect draw
  const tNear = performance.now();
  const merged = near ? mergeMeshes(buildAll(SHAPES, true), FL) : null;   // (lod0: the boughs built finer, forest/trees.js)
  const nearMeshMs = performance.now() - tNear;
  const nearV = merged && device.createBuffer({ label: 'forest-near-v', size: merged.V.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const nearI = merged && device.createBuffer({ label: 'forest-near-i', size: merged.I.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  if (merged) { device.queue.writeBuffer(nearV, 0, merged.V); device.queue.writeBuffer(nearI, 0, merged.I); }
  const nearBuf = device.createBuffer({ label: 'forest-near-keys', size: 16 + NEAR_CAP_MAX * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  // the near trees' hand-over, a state per instance (the cull's nearJoin; one unused record when there are no near trees)
  // and air mode's fades (decide: a state per instance after the near ones), where air mode can run
  const FADE_AT = merged ? nInst : 1, fadeOn = canopyMapTier !== 'off';
  const handBuf = device.createBuffer({ label: 'forest-near-hand', size: (FADE_AT + (fadeOn ? nInst : 0)) * 16, usage: GPUBufferUsage.STORAGE });
  let frameNo = 0, airFrames = 0;   // (airFrames: since air mode began, AIR_FADE.settle)
  const nearList = merged && device.createBuffer({ label: 'forest-near-list', size: NEAR_CAP_MAX * 16, usage: GPUBufferUsage.STORAGE });
  const nearArgs = merged && device.createBuffer({ label: 'forest-near-args', size: ATLAS_LAYERS * 20, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_SRC });
  const nearStart = merged && device.createBuffer({ label: 'forest-near-starts', size: 64, usage: GPUBufferUsage.STORAGE });
  let nearOn = !!merged, nearLevelOff = false;
  const bakeRes = [];
  const mk = (r) => { bakeRes.push(r); return r; };
  const vbs = meshes.map((m, l) => { const b = mk(device.createBuffer({ label: `forest-tree-${l}-v`, size: m.V.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })); device.queue.writeBuffer(b, 0, m.V); return b; });
  const ibs = meshes.map((m, l) => { const b = mk(device.createBuffer({ label: `forest-tree-${l}-i`, size: m.I.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST })); device.queue.writeBuffer(b, 0, m.I); return b; });
  const RW = AW * 2, RH = fh * 2;
  const hiA = mk(device.createTexture({ label: 'forest-bake-hi-a', size: [RW, RH], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }));
  const hiB = mk(device.createTexture({ label: 'forest-bake-hi-b', size: [RW, RH], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }));
  const hiD = mk(device.createTexture({ label: 'forest-bake-hi-depth', size: [RW, RH], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT }));
  const scA = mk(device.createTexture({ label: 'forest-bake-scratch-a', size: [AW, AH + fh], format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }));
  const scB = mk(device.createTexture({ label: 'forest-bake-scratch-b', size: [AW, AH + fh], format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }));
  const hiViews = { a: hiA.createView(), b: hiB.createView(), d: hiD.createView() };
  // the rows a tree's bake writes: the atlas's elevations, then the top view (row NE_, at 90°: frameDir's next step of ELS)
  const NE_ = ATLAS.el.length, NR = NE_ + 1;
  const bakeParams = mk(device.createBuffer({ label: 'forest-bake-params', size: 256 * ATLAS_LAYERS * NR, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
  for (let l = 0; l < ATLAS_LAYERS; l++) for (let e = 0; e < NR; e++) {
    const d = new ArrayBuffer(16); new Uint32Array(d, 0, 2).set([l, e]); new Float32Array(d, 8, 2).set([SPECIES[l].H, SHAPES[l].R]);
    device.queue.writeBuffer(bakeParams, 256 * (l * NR + e), d);
  }
  const bakeBGL = device.createBindGroupLayout({ label: 'forest-bake', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'uniform' } }] });
  const bakeBGs = Array.from({ length: ATLAS_LAYERS * NR }, (_, k) => device.createBindGroup({ layout: bakeBGL, entries: [{ binding: 0, resource: { buffer: bakeParams, offset: 256 * k, size: 16 } }] }));
  const tex2 = (b) => ({ binding: b, visibility: C, texture: { sampleType: 'unfilterable-float' } });
  const st2 = (b) => ({ binding: b, visibility: C, storageTexture: { access: 'write-only', format: 'rgba8unorm', viewDimension: '2d' } });
  const downBGL = device.createBindGroupLayout({ label: 'forest-down', entries: [tex2(0), tex2(1), st2(2), st2(3), { binding: 4, visibility: C, buffer: { type: 'uniform' } }] });
  const downBGs = Array.from({ length: NR }, (_, e) => device.createBindGroup({ layout: downBGL, entries: [{ binding: 0, resource: hiViews.a }, { binding: 1, resource: hiViews.b }, { binding: 2, resource: scA.createView() }, { binding: 3, resource: scB.createView() }, { binding: 4, resource: { buffer: bakeParams, offset: 256 * e, size: 16 } }] }));
  const st = (b, fmt) => ({ binding: b, visibility: C, storageTexture: { access: 'write-only', format: fmt, viewDimension: '2d-array' } });
  const dilBGL = device.createBindGroupLayout({ label: 'forest-dilate', entries: [tex2(0), tex2(1), st(2, 'rgba8unorm'), st(3, 'rgba8unorm'), { binding: 4, visibility: C, buffer: { type: 'uniform' } }] });
  const dilBGs = Array.from({ length: ATLAS_LAYERS }, (_, l) => device.createBindGroup({ layout: dilBGL, entries: [{ binding: 0, resource: scA.createView() }, { binding: 1, resource: scB.createView() }, { binding: 2, resource: view(tA, 0) }, { binding: 3, resource: view(tN, 0) }, { binding: 4, resource: { buffer: bakeParams, offset: 256 * (l * NR), size: 16 } }] }));
  // the top view's tile: the scratch's top row (its record's p1: NE_) dilated into the top texture
  const dilTopBGs = Array.from({ length: ATLAS_LAYERS }, (_, l) => device.createBindGroup({ layout: dilBGL, entries: [{ binding: 0, resource: scA.createView() }, { binding: 1, resource: scB.createView() }, { binding: 2, resource: view(tTA, 0) }, { binding: 3, resource: view(tTN, 0) }, { binding: 4, resource: { buffer: bakeParams, offset: 256 * (l * NR + NE_), size: 16 } }] }));

  // --- layouts, bind groups, pipelines ---
  const mipBGL = device.createBindGroupLayout({ label: 'forest-mip', entries: [{ binding: 0, visibility: C, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array' } }, { binding: 1, visibility: C, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array' } }, st(2, 'rgba8unorm'), st(3, 'rgba8unorm')] });
  const mipBGs = Array.from({ length: mips - 1 }, (_, k) => device.createBindGroup({ layout: mipBGL, entries: [{ binding: 0, resource: view(tA, k) }, { binding: 1, resource: view(tN, k) }, { binding: 2, resource: view(tA, k + 1) }, { binding: 3, resource: view(tN, k + 1) }] }));
  const topBGL = device.createBindGroupLayout({ label: 'forest-topCrown', entries: [st(0, 'rgba8unorm'), st(1, 'rgba8unorm')] });
  const topBG = device.createBindGroup({ layout: topBGL, entries: [{ binding: 0, resource: view(tTA, 0) }, { binding: 1, resource: view(tTN, 0) }] });
  const mipTopBGs = Array.from({ length: mips - 1 }, (_, k) => device.createBindGroup({ layout: mipBGL, entries: [{ binding: 0, resource: view(tTA, k) }, { binding: 1, resource: view(tTN, k) }, { binding: 2, resource: view(tTA, k + 1) }, { binding: 3, resource: view(tTN, k + 1) }] }));
  const ub = (b, vis_ = C) => ({ binding: b, visibility: vis_, buffer: { type: 'uniform' } });
  const sb = (b, type, vis_ = C) => ({ binding: b, visibility: vis_, buffer: { type } });
  const placeBGL = device.createBindGroupLayout({ label: 'forest-place', entries: [ub(0), sb(1, 'storage'), sb(2, 'read-only-storage')] });
  let townsBuf = device.createBuffer({ label: 'forest-towns-none', size: 16, usage: GPUBufferUsage.STORAGE });   // 10a: the towns' mask (render/towns.js) when it lands
  const placeParams = device.createBuffer({ label: 'forest-place-params', size: 768, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const placeBGOf = () => [0, 1, 2].map((k) => device.createBindGroup({ layout: placeBGL, entries: [{ binding: 0, resource: { buffer: placeParams, offset: 256 * k, size: 16 } }, { binding: 1, resource: { buffer: inst } }, { binding: 2, resource: { buffer: townsBuf } }] }));
  let placeBGs = placeBGOf();
  const scatterBGL = device.createBindGroupLayout({ label: 'forest-scatter', entries: [ub(0), sb(1, 'storage'), sb(2, 'read-only-storage')] });
  const scatterParams = device.createBuffer({ label: 'forest-scatter-params', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(scatterParams, 0, new Uint32Array([OFF.region, 0, 0, 0]));
  const scatterBGOf = () => device.createBindGroup({ layout: scatterBGL, entries: [{ binding: 0, resource: { buffer: scatterParams } }, { binding: 1, resource: { buffer: inst } }, { binding: 2, resource: { buffer: townsBuf } }] });
  let scatterBG = scatterBGOf();
  const tcountBuf = device.createBuffer({ label: 'forest-tile-counts', size: MAX_TILES * 4, usage: GPUBufferUsage.STORAGE });
  const cullBGL = device.createBindGroupLayout({ label: 'forest-cull',
    entries: [ub(0), sb(1, 'read-only-storage'), sb(2, 'read-only-storage'), sb(3, 'storage'), sb(4, 'storage'), sb(5, 'storage'), sb(6, 'storage'), sb(7, 'storage')] });
  const cullBG = device.createBindGroup({ layout: cullBGL,
    entries: [fu, inst, tilesBuf, vis, args, tcountBuf, nearBuf, handBuf].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  // M5c: the terrain's shadow map, its comparison sampler and its record (render/shadow.js) at bindings 5–7
  const drawBGL = device.createBindGroupLayout({ label: 'forest-draw', entries: [sb(0, 'read-only-storage', VX), { binding: 1, visibility: FR, texture: { viewDimension: '2d-array' } }, { binding: 2, visibility: FR, texture: { viewDimension: '2d-array' } }, { binding: 3, visibility: FR, sampler: {} }, ub(4, VX | FR),
    { binding: 5, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 6, visibility: FR, sampler: { type: 'comparison' } }, ub(7, FR), sb(8, 'read-only-storage', VX),
    { binding: 9, visibility: FR, texture: { viewDimension: '2d-array' } }, { binding: 10, visibility: FR, texture: { viewDimension: '2d-array' } }] });
  // the sway's wind: the water's texture (no wind texture given: a still one, the frame's mean wind read)
  const windBuf = wind ?? device.createBuffer({ label: 'forest-wind-none', size: WIND_TEX * WIND_TEX * 8, usage: GPUBufferUsage.STORAGE });
  const drawBG = device.createBindGroup({ layout: drawBGL, entries: [{ binding: 0, resource: { buffer: vis } }, { binding: 1, resource: view(tA, 0, mips) }, { binding: 2, resource: view(tN, 0, mips) }, { binding: 3, resource: sAtlas }, { binding: 4, resource: { buffer: fu } },
    { binding: 5, resource: shadow.view }, { binding: 6, resource: shadow.sampler }, { binding: 7, resource: { buffer: shadow.buffer } }, { binding: 8, resource: { buffer: windBuf } },
    { binding: 9, resource: view(tTA, 0, mips) }, { binding: 10, resource: view(tTN, 0, mips) }] });

  const pl = (...g) => device.createPipelineLayout({ bindGroupLayouts: g });
  // T5: the bake draws a tree's mesh into a row of frames (two colour targets: A and B), then the down and dilate passes
  const mBake = reg.shader('forest-bake', TREE_BAKE_WGSL);
  const vAttr = [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }, { shaderLocation: 3, offset: 40, format: 'float32x4' }];
  reg.add('forest-bake', { layout: pl(bakeBGL), vertex: { module: mBake, entryPoint: 'vs', buffers: [{ arrayStride: FL * 4, attributes: vAttr }] },
    fragment: { module: mBake, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } });
  const mDown = reg.shader('forest-down', CARD_DOWN_WGSL(fw, fh));
  reg.add('forest-down', { layout: pl(downBGL), compute: { module: mDown, entryPoint: 'down' } });
  const mDil = reg.shader('forest-dilate', CARD_DILATE_WGSL(fw, fh));
  reg.add('forest-dilate', { layout: pl(dilBGL), compute: { module: mDil, entryPoint: 'dilate' } });
  const mTop = reg.shader('forest-topCrown', TOP_CROWN_WGSL(fw, fh));
  reg.add('forest-topCrown', { layout: pl(topBGL), compute: { module: mTop, entryPoint: 'topCrown' } });
  const mMip = reg.shader('forest-mip', CARD_MIP_WGSL);
  reg.add('forest-mip', { layout: pl(mipBGL), compute: { module: mMip, entryPoint: 'mip' } });
  const mPlace = reg.shader('forest-place', PLACE_WGSL);
  reg.add('forest-place', { layout: pl(terrain.hbgl, placeBGL), compute: { module: mPlace, entryPoint: 'place' } });
  const mScatter = reg.shader('forest-scatter', scatterPassWgsl(region));
  reg.add('forest-scatter', { layout: pl(terrain.hbgl, terrain.coverBGL, scatterBGL), compute: { module: mScatter, entryPoint: 'scatterMain' } });
  const fillParams = fillR && device.createBuffer({ label: 'forest-fill-params', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const fillBGOf = () => fillR && device.createBindGroup({ layout: scatterBGL, entries: [{ binding: 0, resource: { buffer: fillParams } }, { binding: 1, resource: { buffer: inst } }, { binding: 2, resource: { buffer: townsBuf } }] });
  let fillBG = fillBGOf();
  if (fillR) reg.add('forest-fill', { layout: pl(terrain.hbgl, terrain.coverBGL, scatterBGL), compute: { module: reg.shader('forest-fill', scatterPassWgsl(fillR, AIR_FILL.tiles)), entryPoint: 'scatterMain' } });
  const mCull = reg.shader('forest-cull', `const FADE_AT = ${FADE_AT}u; const FADE_ON = ${fadeOn ? 1 : 0}u;\n${CULL_WGSL}`);
  for (const e of ['reset', 'countTiles', 'scanTiles', 'writeTiles']) reg.add(`forest-${e}`, { layout: pl(cullBGL), compute: { module: mCull, entryPoint: e } });
  // #31 (MSAA live): the cut changes with the sample count (alpha to coverage under MSAA, a plain cut without), so the draw is
  // declared as a function of the count: the registry makes each count's module at load and builds each count's pipeline
  const drawLayout = pl(frameBGL, sky.skyBGL, drawBGL);
  const cards = (name, transform) => reg.add(name, (n) => {
    const mDraw = reg.shader(n === msaa ? name : `${name}@${n}x`, transform(CARD_DRAW_WGSL(frameStruct, n, fw, fh, varietyOf(region))));
    return { layout: drawLayout, vertex: { module: mDraw, entryPoint: 'vs' }, fragment: { module: mDraw, entryPoint: 'fs', targets: [hdrTarget] },
      primitive: { topology: 'triangle-strip', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: n } }; });   // (coverage: the shader's sample mask, covMask and nearMask)

  cards('forest-draw', code => code);
  const previous = reg.group('water-alt');
  cards('forest-day', daySource);
  reg.group(previous);

  // the near trees: the sort (one workgroup) and the meshes' draw (a pipeline per sample count, as the cards')
  let nearSortBG = null, nearDrawBG = null, tuftTex = null, tuftBGs = [], branchTex = null, branchBGs = [], tuftsBaked = false;
  function bakeTufts(enc) {
    if (!merged || tuftsBaked) return;
    const cp = enc.beginComputePass({ label: 'forest-tuft-bake' });
    cp.setPipeline(reg.get('forest-tuftBake'));
    tuftBGs.forEach((bg, k) => { cp.setBindGroup(0, bg); const n = TUFT_TEX.size >> k; cp.dispatchWorkgroups(Math.ceil(n / 8), Math.ceil(n / 8)); });
    cp.setPipeline(reg.get('forest-branchletBake'));
    branchBGs.forEach((bg, k) => { cp.setBindGroup(0, bg); cp.dispatchWorkgroups(Math.ceil((BRANCHLET_TEX.w >> k) / 8), Math.ceil((BRANCHLET_TEX.h >> k) / 8)); });
    cp.end(); tuftsBaked = true;
  }
  if (merged) {
    const nsBGL = device.createBindGroupLayout({ label: 'forest-near-sort', entries: [sb(0, 'read-only-storage'), sb(1, 'read-only-storage'), sb(2, 'storage'), sb(3, 'storage'), sb(4, 'storage')] });
    nearSortBG = device.createBindGroup({ layout: nsBGL, entries: [nearBuf, vis, nearList, nearArgs, nearStart].map((b, k) => ({ binding: k, resource: { buffer: b } })) });
    const mNS = reg.shader('forest-near-sort', NEAR_SORT_WGSL(merged.ranges));
    reg.add('forest-nearSort', { layout: pl(nsBGL), compute: { module: mNS, entryPoint: 'nearSort' } });
    const ndBGL = device.createBindGroupLayout({ label: 'forest-near-draw', entries: [sb(0, 'read-only-storage', VX), sb(1, 'read-only-storage', VX), { binding: 2, visibility: FR, texture: {} }, { binding: 3, visibility: FR, sampler: {} }, { binding: 9, visibility: FR, texture: {} }, ub(4, VX | FR),
      { binding: 5, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 6, visibility: FR, sampler: { type: 'comparison' } }, ub(7, FR), sb(8, 'read-only-storage', VX)] });
    // the tuft masks (TUFT_TEX): a level a dispatch, each cut at its own pixel width, once (bakeTufts)
    const TS = TUFT_TEX.size, tMips = Math.log2(TS) - 1;
    tuftTex = device.createTexture({ label: 'forest-near-tufts', size: [TS, TS], format: 'rgba8unorm', mipLevelCount: tMips, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    const tbBGL = device.createBindGroupLayout({ label: 'forest-tuft-bake', entries: [{ binding: 0, visibility: C, storageTexture: { access: 'write-only', format: 'rgba8unorm', viewDimension: '2d' } }, ub(1)] });
    const tbParams = device.createBuffer({ label: 'forest-tuft-bake-params', size: 256 * tMips, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    tuftBGs = Array.from({ length: tMips }, (_, k) => { device.queue.writeBuffer(tbParams, 256 * k, new Uint32Array([TS >> k, 0, 0, 0])); return device.createBindGroup({ layout: tbBGL, entries: [{ binding: 0, resource: tuftTex.createView({ baseMipLevel: k, mipLevelCount: 1 }) }, { binding: 1, resource: { buffer: tbParams, offset: 256 * k, size: 16 } }] }); });
    const mTB = reg.shader('forest-tuft-bake', TUFT_BAKE_WGSL);
    reg.add('forest-tuftBake', { layout: pl(tbBGL), compute: { module: mTB, entryPoint: 'tuftBake' } });
    const BW = BRANCHLET_TEX.w, BH = BRANCHLET_TEX.h, bMips = Math.log2(BW) - 1;
    branchTex = device.createTexture({ label: 'forest-near-branchlets', size: [BW, BH], format: 'rgba8unorm', mipLevelCount: bMips, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    const bbParams = device.createBuffer({ label: 'forest-branchlet-bake-params', size: 256 * bMips, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    branchBGs = Array.from({ length: bMips }, (_, k) => { device.queue.writeBuffer(bbParams, 256 * k, new Uint32Array([BW >> k, BH >> k, 0, 0])); return device.createBindGroup({ layout: tbBGL, entries: [{ binding: 0, resource: branchTex.createView({ baseMipLevel: k, mipLevelCount: 1 }) }, { binding: 1, resource: { buffer: bbParams, offset: 256 * k, size: 16 } }] }); });
    const mBB = reg.shader('forest-branchlet-bake', BRANCHLET_BAKE_WGSL);
    reg.add('forest-branchletBake', { layout: pl(tbBGL), compute: { module: mBB, entryPoint: 'branchletBake' } });
    const sTuft = device.createSampler({ label: 'forest-near-tufts', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge', maxAnisotropy: 8 });   // (a sheet seen edge-on keeps its fine mip: no halo)
    nearDrawBG = device.createBindGroup({ layout: ndBGL, entries: [{ binding: 0, resource: { buffer: nearList } }, { binding: 1, resource: { buffer: nearStart } }, { binding: 2, resource: tuftTex.createView() }, { binding: 3, resource: sTuft }, { binding: 9, resource: branchTex.createView() }, { binding: 4, resource: { buffer: fu } },
      { binding: 5, resource: shadow.view }, { binding: 6, resource: shadow.sampler }, { binding: 7, resource: { buffer: shadow.buffer } }, { binding: 8, resource: { buffer: windBuf } }] });
    const ndLayout = pl(frameBGL, sky.skyBGL, ndBGL);
    const nearMods = new Map();
    const nearMod = (n) => { if (!nearMods.has(n)) nearMods.set(n, reg.shader(n === msaa ? 'forest-near' : `forest-near@${n}x`, NEAR_DRAW_WGSL(frameStruct, n, merged.ranges, varietyOf(region)))); return nearMods.get(n); };
    const nearVert = (m) => ({ module: m, entryPoint: 'vs', buffers: [{ arrayStride: FL * 4, attributes: vAttr }] });
    // two passes over the same vertices: the depth (the cut, alpha to coverage, no colour) and the shading (depth equal)
    reg.add('forest-near-depth', (n) => { const m = nearMod(n);
      return { layout: ndLayout, vertex: nearVert(m), fragment: { module: m, entryPoint: 'fsDepth', targets: [{ ...hdrTarget, writeMask: 0 }] },
        primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: n } }; });   // (coverage: the shader's sample mask, covMask and nearMask)
    reg.add('forest-near', (n) => { const m = nearMod(n);
      return { layout: ndLayout, vertex: nearVert(m), fragment: { module: m, entryPoint: 'fs', targets: [hdrTarget] },
        primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'equal' }, multisample: { count: n } }; });
  }

  // --- the per-frame tile pick (CPU) ---
  const cellsB = terrain.bounds.pyramid[0], NB = TREE.cells, CB = TREE.cell, OB = TREE.origin;
  function ground(x0, z0, x1, z1, out) {   // the terrain's height bounds over a box (the 256 m cells of the quadtree's grid)
    let lo = Infinity, hi = -Infinity;
    const i0 = Math.floor((x0 - OB) / CB), i1 = Math.floor((x1 - 1e-3 - OB) / CB), j0 = Math.floor((z0 - OB) / CB), j1 = Math.floor((z1 - 1e-3 - OB) / CB);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (i < 0 || j < 0 || i >= NB || j >= NB) continue; const k = 2 * (j * NB + i); if (cellsB[k] < lo) lo = cellsB[k]; if (cellsB[k + 1] > hi) hi = cellsB[k + 1]; }
    out[0] = lo; out[1] = hi; return out;
  }
  // the reach drawn this frame (forest/lod.js airReach): the ground's (L) on the boat and in a low glide; from higher in the air the
  // cards end near the eye and the terrain's canopy surface is the forest past them. The picker, the cull and the terrain read it
  const Lv = airReach(L, 0);
  const picker = createTilePicker({ L: Lv, yardL: L, ground, boxInFrustum, offsets: OFF, region });
  const planes = new Float64Array(20);

  // --- the data stream: a worker decodes; the frame uploads ≤ 1 MB slices ---
  const stats = { region: [region.x0, region.z0, region.tw * region.tile, region.th * region.tile], bytes: 0, files: 0, decodeMs: 0, trees: 0, shrubs: 0, regionRuns: 0, fills: 0, places: 0, baked: 0, mipsDone: false, ready: false, uploads: 0, tiles: 0, tested: 0, visible: 0, total: 0, guard: 0, overflow: 0, log: [] };
  const queue = [];   // { data: Uint32Array, dst (byte offset), off (bytes done) }
  let worker = null, nextId = 1;
  const pending = new Map();
  const fetched = new Map();   // id → [bytes arrived, the file's bytes or null] (the loading caption's count: progress())
  const ensureWorker = () => {
    if (worker) return worker;
    worker = new Worker(new URL('../forest/worker.js', import.meta.url), { type: 'module', name: 'velia-forest' });
    worker.onmessage = (e) => { if ('got' in e.data) { fetched.set(e.data.id, [e.data.got, e.data.total]); return; } const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data); };
    worker.onerror = (e) => { errors.push(`forest worker: ${e.message}`); };
    return worker;
  };
  const fetchFile = (url) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ensureWorker().postMessage({ id, url }); });
  const URLS = { trees: new URL('../forest/data/trees.vft', import.meta.url).href, shrubs: new URL('../forest/data/shrubs.vft', import.meta.url).href };
  let uploadsLeft = 0, placeDirty = false, scatterDirty = false, lastSwaps = -1, bakeNext = 0;
  function land(kind, msg) {
    const fdec = msg.file, cap = kind === 'trees' ? CAP.trees : shrubCap;
    if (fdec.n > cap) throw new Error(`forest: ${fdec.n} ${kind} over the buffer's ${cap}`);
    stats.bytes += msg.bytes; stats.files++; stats.decodeMs += msg.ms; stats[kind] = fdec.n;
    stats.log.push(`${kind} ${(msg.bytes / 1024).toFixed(0)} KB ${msg.ms.toFixed(0)} ms`);
    queue.push({ kind, data: fdec.inst, dst: OFF[kind] * 16, off: 0, file: fdec });
    uploadsLeft++;
  }
  function pump(budget = 1 << 20) {
    let done = 0;
    while (queue.length && done < budget) {
      const j = queue[0], n = Math.min(j.data.byteLength - j.off, budget - done);
      device.queue.writeBuffer(inst, j.dst + j.off, j.data.buffer, j.data.byteOffset + j.off, n);
      j.off += n; done += n; stats.uploads++;
      if (j.off >= j.data.byteLength) { queue.shift(); picker.src[j.kind] = j.file; uploadsLeft--; placeDirty = true; }
    }
    return done;
  }
  async function load({ shrubs = L.shrubs } = {}) {
    const kinds = shrubs ? ['trees', 'shrubs'] : ['trees'];
    await Promise.all(kinds.map(async (k) => land(k, await fetchFile(URLS[k]))));
  }

  // --- the one-offs (stream events) and the frame's pass ---
  // T5: one tree's layer on an encoder: each row of 12 frames drawn at 2 ×, brought down into the scratch; then the
  // layer dilated into the atlas's mip 0
  function encodeBake(enc, l) {
    const m = meshes[l];
    for (let e = 0; e < NR; e++) {
      const rp = enc.beginRenderPass({ label: `forest-bake-${l}-${e}`, colorAttachments: [{ view: hiViews.a, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }, { view: hiViews.b, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        depthStencilAttachment: { view: hiViews.d, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
      rp.setPipeline(reg.get('forest-bake')); rp.setBindGroup(0, bakeBGs[l * NR + e]);
      rp.setVertexBuffer(0, vbs[l]); rp.setIndexBuffer(ibs[l], 'uint32'); rp.drawIndexed(m.ni, e < NE_ ? ATLAS.az : 1);   // the top view: one frame
      rp.end();
      const cp = enc.beginComputePass({ label: `forest-down-${l}-${e}` });
      cp.setPipeline(reg.get('forest-down')); cp.setBindGroup(0, downBGs[e]); cp.dispatchWorkgroups(Math.ceil((e < NE_ ? AW : fw) / 8), Math.ceil(fh / 8));
      cp.end();
    }
    const cp = enc.beginComputePass({ label: `forest-dilate-${l}` });
    cp.setPipeline(reg.get('forest-dilate')); cp.setBindGroup(0, dilBGs[l]); cp.dispatchWorkgroups(Math.ceil(AW / 8), Math.ceil(AH / 8));
    cp.setBindGroup(0, dilTopBGs[l]); cp.dispatchWorkgroups(Math.ceil(fw / 8), Math.ceil(fh / 8));
    cp.end();
    stats.baked++;
  }
  function encodeMips(enc) {
    const pass = enc.beginComputePass({ label: 'forest-mips' });
    // the conifers' crowns from above over their top tiles, then the mips
    pass.setPipeline(reg.get('forest-topCrown')); pass.setBindGroup(0, topBG); pass.dispatchWorkgroups(Math.ceil(fw / 8), Math.ceil(fh / 8), ATLAS_LAYERS);
    pass.setPipeline(reg.get('forest-mip'));
    for (let k = 0; k < mips - 1; k++) { pass.setBindGroup(0, mipBGs[k]); pass.dispatchWorkgroups(Math.ceil((AW >> (k + 1)) / 8), Math.ceil((AH >> (k + 1)) / 8), ATLAS_LAYERS); }
    for (let k = 0; k < mips - 1; k++) { pass.setBindGroup(0, mipTopBGs[k]); pass.dispatchWorkgroups(Math.ceil((fw >> (k + 1)) / 8), Math.ceil((fh >> (k + 1)) / 8), ATLAS_LAYERS); }
    pass.end();
    stats.mipsDone = true;
  }
  // the bake's due work on an encoder: a layer a frame on a live page (all at once when primed), then the mips; its own
  // buffers and textures are destroyed after the submit that carries the mips (the queue finishes the work first)
  let bakeFreed = false;
  function bakeStep(enc, all) {
    while (bakeNext < ATLAS_LAYERS) { encodeBake(enc, bakeNext++); if (!all) return; }
    if (!stats.mipsDone) encodeMips(enc);
  }
  function freeBake() { if (bakeFreed || !stats.mipsDone) return; bakeFreed = true; for (const r of bakeRes) r.destroy(); }
  // perf(v2) iOS pipelines: the bake waits for the forest's group (main.js builds it after the first frame on a live page)
  const pipesIn = () => (reg.groupOf ? reg.ready(reg.groupOf('forest-bake')) : true);
  graph.onBeforeSubmit((enc) => { if (!stats.mipsDone && pipesIn()) bakeStep(enc, false); else if (stats.mipsDone && !tuftsBaked && merged && pipesIn()) bakeTufts(enc); });
  // the canopy map's records: the rows of tiles (the lidar's trees, the region's slots) that touch the box, the yard's all
  function rangesIn(x0, z0, x1, z1) {
    const out = [];
    const rows = (g, base) => {
      if (!g) return;
      const i0 = Math.max(0, Math.floor((x0 - g.x0) / g.tile)), i1 = Math.min(g.tw - 1, Math.floor((x1 - g.x0) / g.tile));
      const j0 = Math.max(0, Math.floor((z0 - g.z0) / g.tile)), j1 = Math.min(g.th - 1, Math.floor((z1 - g.z0) / g.tile));
      for (let j = j0; j <= j1 && i0 <= i1; j++) { const a = g.start[j * g.tw + i0], b = g.start[j * g.tw + i1 + 1]; if (b > a) out.push([base + a, b - a]); }
    };
    rows(picker.src.trees, OFF.trees);
    if (picker.src.region) {
      const per = region.n * region.n;
      const i0 = Math.max(0, Math.floor((x0 - region.x0) / region.tile)), i1 = Math.min(region.tw - 1, Math.floor((x1 - region.x0) / region.tile));
      const j0 = Math.max(0, Math.floor((z0 - region.z0) / region.tile)), j1 = Math.min(region.th - 1, Math.floor((z1 - region.z0) / region.tile));
      for (let j = j0; j <= j1 && i0 <= i1; j++) out.push([OFF.region + (j * region.tw + i0) * per, (i1 - i0 + 1) * per]);
    }
    if (yardN) out.push([OFF.yard, yardN]);
    if (picker.src.fill) out.push([OFF.fill, FILL_SLOTS]);
    return out;
  }
  // the canopy map's rebuild: a graph pass of its own (timed with the frame's passes), work only on the frames a rebuild runs
  if (canopyMap) graph.addPass({ name: 'canopy-map', kind: 'custom', encode: (enc, ctx, c, ts) => airK > 0 && parts.map && canopyMap.encode(enc, ts) });
  graph.onAfterSubmit(freeBake);
  function dispatchPlace(pass) {
    const parts = [[OFF.trees, picker.src.trees?.n ?? 0], [OFF.shrubs, picker.src.shrubs?.n ?? 0], [OFF.yard, yardN]];
    pass.setPipeline(reg.get('forest-place')); pass.setBindGroup(0, terrain.heightsBindGroup);
    parts.forEach(([first, n], k) => { if (!n) return; pass.setBindGroup(1, placeBGs[k]); pass.dispatchWorkgroups(Math.ceil(n / 64)); });
    stats.places++;
  }
  for (let k = 0; k < 2; k++) device.queue.writeBuffer(placeParams, 256 * k, new Uint32Array([k ? OFF.shrubs : OFF.trees, 0, 0, 0]));
  device.queue.writeBuffer(placeParams, 512, new Uint32Array([OFF.yard, 0, 0, 0]));
  let yardN = 0, yardDirty = false;   // the yard trees (setYard): their count; a place due on them
  // air mode's fill: its window's origin tile (null: none scattered), the window the eye wants
  let fillAt = null, fillWant = null;
  function dispatchFill(pass) {
    const [ti, tj] = fillWant, T = AIR_FILL.tiles, per = fillR.n * fillR.n;
    device.queue.writeBuffer(fillParams, 0, new Uint32Array([OFF.fill, ti, tj, 0]));
    pass.setPipeline(reg.get('forest-fill')); pass.setBindGroup(0, terrain.heightsBindGroup); pass.setBindGroup(1, terrain.coverBindGroup); pass.setBindGroup(2, fillBG);
    pass.dispatchWorkgroups(Math.ceil(FILL_SLOTS / 64));
    picker.src.fill = Array.from({ length: T * T }, (_, t) => {
      const x0 = region.x0 + (ti + t % T) * region.tile, z0 = region.z0 + (tj + Math.floor(t / T)) * region.tile;
      return { x0, z0, x1: x0 + region.tile, z1: z0 + region.tile, first: OFF.fill + t * per, count: per, fill: true };
    });
    fillAt = fillWant; stats.fills++;
  }
  function dispatchScatter(pass) {
    pass.setPipeline(reg.get('forest-scatter')); pass.setBindGroup(0, terrain.heightsBindGroup); pass.setBindGroup(1, terrain.coverBindGroup); pass.setBindGroup(2, scatterBG);
    pass.dispatchWorkgroups(Math.ceil(REGION_SLOTS / 64)); stats.regionRuns++; picker.src.region = true;
  }
  // the one-offs due now: the atlas (a layer a frame live, all at once when primed), the place and the scatter after a
  // grid swapped (every swap: the heights or the cover moved under the trees)
  function oneOffs(pass, all) {
    if (!stats.mipsDone && !all) return;   // the bake first (bakeStep, on the frame's encoder after its passes)
    let moved = false;
    if ((placeDirty && picker.src.trees) || yardDirty) {
      for (let k = 0; k < 2; k++) device.queue.writeBuffer(placeParams, 256 * k + 4, new Uint32Array([k ? picker.src.shrubs?.n ?? 0 : picker.src.trees?.n ?? 0]));
      device.queue.writeBuffer(placeParams, 512 + 4, new Uint32Array([yardN]));
      dispatchPlace(pass); placeDirty = false; yardDirty = false; moved = true;
    }
    if (scatterDirty) { dispatchScatter(pass); scatterDirty = false; moved = true; fillAt = null; }
    if (fillR && airK > 0 && picker.src.region && fillWant && (!fillAt || fillAt[0] !== fillWant[0] || fillAt[1] !== fillWant[1])) { dispatchFill(pass); treesVersion++; }   // (the far canopy grid never holds the fill)
    if (moved) { canopy.setCount(0, picker.src.trees?.n ?? 0); canopy.run(pass); treesVersion++; }   // T3: the canopy follows the trees
    stats.ready = stats.mipsDone && !!picker.src.trees && picker.src.region && !queue.length;
  }

  // the visible count, read back a few frames late (a ring of 3 mappable copies; nothing made per frame)
  const ring = Array.from({ length: 3 }, (_, i) => ({ buf: device.createBuffer({ label: `forest-args-read-${i}`, size: 32 + 16 + ATLAS_LAYERS * 20, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), busy: false }));
  let slot = 0, copied = false;
  graph.onBeforeSubmit((enc) => { const r = ring[slot]; if (r.busy || !active) { copied = false; return; } enc.copyBufferToBuffer(args, 0, r.buf, 0, 32); enc.copyBufferToBuffer(nearBuf, 0, r.buf, 32, 16); if (nearArgs) enc.copyBufferToBuffer(nearArgs, 0, r.buf, 48, ATLAS_LAYERS * 20); copied = true; });
  graph.onAfterSubmit(() => {
    if (!copied) return;
    const r = ring[slot]; r.busy = true;
    r.buf.mapAsync(GPUMapMode.READ).then(() => { const a = new Uint32Array(r.buf.getMappedRange()); stats.visible = a[1]; stats.guard = a[4]; stats.total = a[5]; stats.overflow = Math.max(0, a[5] - L.cap);
      if (merged) { let n = 0, tris = 0; for (let l = 0; l < ATLAS_LAYERS; l++) { const c = fuData[35] > 0 ? a[12 + l * 5 + 1] : 0; n += c; tris += c * merged.ranges[l].ni / 3; } stats.near = { trees: n, wanted: fuData[35] > 0 ? a[8] : 0, tris }; }
      r.buf.unmap(); r.busy = false; }, () => { r.busy = false; });
    slot = (slot + 1) % ring.length;
  });

  let active = false, tileCount = 0;
  return {
    canopy,   // T3: the terrain binds its packed grid (main.js: terrain.attach({ canopy }))
    canopyMap,   // air mode: the terrain binds its packed map (main.js: terrain.attach({ canopyMap }))
    // Read-only in the shore mirror. The place pass owns validity and elevation.
    mirrorTrees: { buffer: inst, get source() { return picker.src.trees; } },
    L, stats, picker, OFF, atlas: { width: AW, height: AH, mips, frame: [fw, fh] },
    base: variant === 'phone' ? FOREST.phone : FOREST.desktop,
    // the sway's gain (1: v1's; 0: the trees stand still), the level's knob; read by the next update
    setSway(g = 1) { fuData[32] = Math.max(0, +g || 0); },
    strike(x, y, z) { hit = { x, z, age: 0 }; bent = { x, y, z, age: 0 }; },   // a crown struck there at y: it shakes (CROWN_HIT) and its boughs bend (BOUGH_BENT), from the next update
    // the near trees (LOD0) on or off in place (the A/B; off: every tree a card, as before); read by the next update
    setNear(on = true) { nearOn = !!on && !!merged; },
    // the quality level's band (forest/near.js nearAt): null turns the meshes off until a level brings them back
    setNearBand(b) { if (!merged) return; nearLevelOff = !b; if (b) { fuData[33] = b.px0; fuData[34] = b.px1; } },
    get nearOn() { return nearOn && !nearLevelOff; }, near: merged ? { ...near, bytes: merged.V.byteLength + merged.I.byteLength, tris: merged.ranges.map((r) => r.ni / 3), ms: nearMeshMs } : null,
    get sway() { return fuData[32]; },
    get air() { return airK; },
    // measurement only (main.js ?layers=, has(name): the layer kept): the canopy map (its rebuilds and the terrain's read), the air
    // floor, the density under the eye
    setAirParts(has) { parts.map = has('canopymap'); parts.density = has('airdensity'); terrain?.setAirFloor?.(has('airfloor')); },
    setReach(o = {}) { for (const k of ['thin', 'fade', 'far', 'shrubFar']) if (Number.isFinite(o[k])) L[k] = o[k]; terrain?.setForest?.(airReach(L, 0, Lv, airK > 0), true); },
    get queued() { return queue.length; },
    load, pump,
    // the data's download so far, for the loading caption: { done, total } bytes over the files whose size is known (null before
    // any is, or when the host re-encodes them)
    progress() {
      let done = 0, total = 0;
      for (const [got, all] of fetched.values()) { if (!(all > 0)) return null; done += got; total += all; }
      return total > 0 ? { done, total, unit: 'bytes' } : null;
    },
    // test only (v2/tests/pages/towns.page.mjs): records [first, first + count) of the instance buffer, read back (makes a buffer)
    regionSlots: REGION_SLOTS, region: [region.x0, region.z0, region.tw * region.tile, region.th * region.tile],   // the rules' box (the start level's)
    // the trees as drawn (the lidar's, the rules', the yards'; GPU records: x, z, the ground y, the packed bits), read back for the
    // glider's crowns (sim/glider/canopyTop.js); treesVersion counts the places and scatters that move them (read again on a change)
    get treesVersion() { return stats.places + stats.regionRuns; },
    async readTrees() {
      const parts = [[OFF.trees, picker.src.trees?.n ?? 0], [OFF.region, picker.src.region ? REGION_SLOTS : 0], [OFF.yard, yardN]].filter((p) => p[1] > 0);
      const n = parts.reduce((s, p) => s + p[1], 0);
      if (!n) return null;
      const buf = device.createBuffer({ label: 'forest-trees-read', size: n * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const enc = device.createCommandEncoder();
      let o = 0;
      for (const [first, count] of parts) { enc.copyBufferToBuffer(inst, first * 16, buf, o * 16, count * 16); o += count; }
      device.queue.submit([enc.finish()]);
      try { await buf.mapAsync(GPUMapMode.READ); return new Uint32Array(buf.getMappedRange().slice(0)); } finally { if (buf.mapState === 'mapped') buf.unmap(); buf.destroy(); }
    },
    async readInst(first, count) {
      const buf = device.createBuffer({ size: count * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const enc = device.createCommandEncoder(); enc.copyBufferToBuffer(inst, first * 16, buf, 0, count * 16); device.queue.submit([enc.finish()]);
      await buf.mapAsync(GPUMapMode.READ); const out = Array.from(new Float32Array(buf.getMappedRange().slice(0))); buf.unmap(); buf.destroy(); return out;
    },
    // 10a: the towns' mask (render/towns.js): the place and the scatter re-run with v1's keep-out
    setTowns(buf) { townsBuf = buf; placeBGs = placeBGOf(); scatterBG = scatterBGOf(); fillBG = fillBGOf(); fillAt = null; placeDirty = !!picker.src.trees; scatterDirty = true; yardDirty = yardN > 0; },
    // the yard trees (render/buildings.js yardTrees): records { x, z, h, r, layer } in cells ([{ x0, z0, x1, z1, recs }]), drawn as the
    // forest's own trees (the same cards, species, cull, thinning, cap and tier); the place pass grounds them (none in the lake)
    setYard(cells) {
      const out = new Float32Array(CAP.yard * 4), u = new Uint32Array(out.buffer), list = [], YV = varietyOf(region);   // (a region's yard rule: forest/variety.js yardVary)
      let n = 0;
      for (const c of cells) {
        const first = n;
        for (const r0 of c.recs) { if (n >= CAP.yard) break; const r = yardVary(r0, YV); if (!r) continue; out[4 * n] = r.x; out[4 * n + 1] = r.z; out[4 * n + 2] = 0; u[4 * n + 3] = packBits(r.h, r.r, r.layer, false); n++; }
        if (n > first) list.push({ x0: c.x0, z0: c.z0, x1: c.x1, z1: c.z1, first: OFF.yard + first, count: n - first });
      }
      if (n) device.queue.writeBuffer(inst, OFF.yard * 16, out, 0, n * 4);
      yardN = n; picker.src.yard = list; yardDirty = n > 0; stats.yard = n;
    },
    // headless: the files, the atlas, the place and the scatter, all before the first frame (one submit)
    async prime() {
      await load();
      while (queue.length) pump(Infinity);
      lastSwaps = terrain.stats.swaps; scatterDirty = true;
      const enc = device.createCommandEncoder({ label: 'forest-prime' });
      bakeStep(enc, true); bakeTufts(enc);
      const pass = enc.beginComputePass({ label: 'forest-prime' });
      oneOffs(pass, true);
      pass.end(); device.queue.submit([enc.finish()]);
      freeBake();
      await device.queue.onSubmittedWorkDone();
    },
    // the meshes' size and build time (the numbers in v2/notes/terrain.md; the tests read the meshes themselves)
    meshStats: { ms: meshMs, tris: meshes.map((m) => m.ni / 3), verts: meshes.map((m) => m.nv), boughs: meshes.map((m) => m.boughs), bytes: meshes.reduce((s, m) => s + m.V.byteLength + m.I.byteLength, 0) },
    // test only (tests/pages/forestBake.page.mjs): one layer's mip 0 of both atlases, read back (makes a buffer)
    async readLayer(layer) {
      const read = async (t, w, h) => {
        const bpr = Math.ceil(w * 4 / 256) * 256;
        const buf = device.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const enc = device.createCommandEncoder();
        enc.copyTextureToBuffer({ texture: t, mipLevel: 0, origin: [0, 0, layer] }, { buffer: buf, bytesPerRow: bpr }, [w, h, 1]);
        device.queue.submit([enc.finish()]);
        await buf.mapAsync(GPUMapMode.READ);
        const src = new Uint8Array(buf.getMappedRange()), px = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) px.set(src.subarray(y * bpr, y * bpr + w * 4), y * w * 4);
        buf.unmap(); buf.destroy(); return Array.from(px);
      };
      // both atlases, then the top view's tile (ABOVE), its two channels
      const out = { a: await read(tA, AW, AH), b: await read(tN, AW, AH), ta: await read(tTA, fw, fh), tb: await read(tTN, fw, fh) };
      return { width: AW, height: AH, frame: [fw, fh], az: ATLAS.az, el: ATLAS.el, R: SHAPES[layer].R, ...out };
    },
    // per frame, before the graph runs: the swaps since the last frame, the tiles in range and view, the uniform; dt the
    // frame's (s), snap: the near trees take their side at once (a capture: each still the same however it was reached)
    // air: air mode (the glider flying: the top view and the flat card, ABOVE); sun ({ x, y, z } toward the sun) and fwd (the view's direction)
    // steer its canopy map
    update(eye, viewProj, focalPx, { dt = 0, snap = false, sun = null, fwd = null, air = false } = {}) {
      airK = air ? 1 : 0;
      // air mode's fill: the window of tiles centred on the eye's, moved once the eye is AIR_FILL.move m past its middle
      const dOff = densityOff || !parts.density;
      if (fillR && airK > 0 && !dOff) fillWant = airFillWindow(eye, region, fillWant); else if (picker.src.fill) { picker.src.fill = null; fillAt = null; }
      if (terrain.stats.swaps !== lastSwaps) { lastSwaps = terrain.stats.swaps; placeDirty = !!picker.src.trees; scatterDirty = true; yardDirty = yardN > 0; }
      // from the air each tree's reach falls by the view's angle to it (forest/lod.js airViewK, in the cull and the terrain alike): the
      // uniform holds the ground's reach and whether the glider flies; the terrain is told when that changes
      const gH = terrain.field?.height(eye[0], eye[2]) ?? 0, agl = eye[1] - gH;
      if ((airK > 0) !== Lv.flying) terrain?.setForest?.(airReach(L, 0, Lv, airK > 0), true);
      frustumPlanes(viewProj, planes);
      tileCount = stats.mipsDone ? picker.pick(eye, planes, terrain.boundsVersion) : 0;
      if (tileCount) device.queue.writeBuffer(tilesBuf, 0, picker.out.buffer, 0, tileCount * 16);
      stats.tiles = tileCount; stats.tested = picker.tested;
      for (let i = 0; i < 20; i++) fuData[i] = planes[i];
      fuData[20] = Lv.thin; fuData[21] = Lv.fade; fuData[22] = Lv.far; fuData[23] = Lv.wmax;
      fuData[24] = Lv.shrubFar; fuData[25] = focalPx; fuData[26] = L.cap; fuData[27] = stats.mipsDone ? 1 : 0;
      fuData[39] = L.fade; fuData[47] = L.far;   // the yard trees' reach: the ground's (decide's yard)
      fuData[28] = eye[0]; fuData[29] = eye[1]; fuData[30] = eye[2]; fuData[31] = tileCount;
      fuData[35] = nearOn && !nearLevelOff && tuftsBaked ? 1 : 0;   // the near trees: only once their tuft masks are in (the cards hold till then)
      airFrames = airK > 0 ? airFrames + 1 : 0;
      fuData[36] = dt / NEAR_FADE_S; fuData[37] = snap || !(dt > 0) || (airK > 0 && airFrames <= AIR_FADE.settle) ? 1 : 0; fuData[38] = frameNo = (frameNo + 1) % (1 << 24);
      fuData[44] = airK; fuData[45] = dOff ? 1e6 : AIR_THIN.px;   // air mode (ABOVE), its thinning by the footprint (forest/lod.js AIR_THIN)
      fuData[46] = fwd ? lookDown(-fwd[1] / Math.hypot(fwd[0], fwd[1], fwd[2])) : 0;   // how steeply the view looks down (ABOVE.look)
      if (canopyMap) {
        const on = airK > 0 && parts.map;
        if (sun) { sunA[0] = sun.x; sunA[1] = sun.y; sunA[2] = sun.z; }
        const changed = on && sun && fwd && stats.mipsDone ? canopyMap.update({ eye, fwd, sun: sunA, agl, ranges: rangesIn, version: treesVersion, all: snap })
          : on ? false : canopyMap.off();
        if (changed) terrain?.setCanopyMap?.(canopyMap.U);
      }
      if (hit) { hit.age += dt; const a = hitAmp(hit.age); fuData[40] = hit.x; fuData[41] = hit.z; fuData[42] = CROWN_HIT.r; fuData[43] = a; if (!a) hit = null; } else fuData[43] = 0;
      if (bent) { bent.age += dt; fuData[48] = bent.x; fuData[49] = bent.y; fuData[50] = bent.z; fuData[51] = bentAmt(bent.age); }
      device.queue.writeBuffer(fu, 0, fuData);
      active = stats.mipsDone && tileCount > 0;
    },
    // the 'forest' compute pass: the one-offs due, then reset → cull → clamp
    run(pass, c) {
      oneOffs(pass, false);
      pass.setBindGroup(0, cullBG);
      pass.setPipeline(reg.get('forest-reset')); pass.dispatchWorkgroups(1); c.dispatches++;
      if (!active) return;
      pass.setPipeline(reg.get('forest-countTiles')); pass.dispatchWorkgroups(tileCount);
      pass.setPipeline(reg.get('forest-scanTiles')); pass.dispatchWorkgroups(1);
      pass.setPipeline(reg.get('forest-writeTiles')); pass.dispatchWorkgroups(tileCount); c.dispatches += 3;
      if (merged && fuData[35] > 0) { pass.setBindGroup(0, nearSortBG); pass.setPipeline(reg.get('forest-nearSort')); pass.dispatchWorkgroups(1); c.dispatches++; }
    },
    // in the scene pass after the terrain: every survivor, one indirect draw (the count stays on the GPU)
    draw(pass, c) {
      if (!active) return;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, drawBG);
      pass.setPipeline(reg.get(!UNDER_STATE.split && dayFrame(U) && reg.has?.('forest-day') ? 'forest-day' : 'forest-draw')); pass.drawIndirect(args, 0); c.calls++; c.triangles += (CARD_VERTS - 2) * stats.visible;
      // the near trees' meshes: a drawIndexedIndirect a layer (the shrub too), the counts never leave the GPU
      if (merged && fuData[35] > 0) {
        pass.setBindGroup(2, nearDrawBG); pass.setVertexBuffer(0, nearV); pass.setIndexBuffer(nearI, 'uint32');
        for (const pipe of ['forest-near-depth', 'forest-near']) { pass.setPipeline(reg.get(pipe)); for (let l = 0; l < ATLAS_LAYERS; l++) { pass.drawIndexedIndirect(nearArgs, l * 20); c.calls++; } }
        c.triangles += stats.near?.tris ?? 0;
      }
    },
    stop() { worker?.terminate(); worker = null; },
  };
}
