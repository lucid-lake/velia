// The terrain (M2): Tahoe's real elevation grids on the GPU, streamed, with the lake bed seen through the water.
//   Data: v1's five nested grids (v2/terrain/levels.js), each a "slot" texture (r16uint codes, the GPU reads them with
//   textureLoad: the same codes, the same clamped bilinear and the same level blend as v1's sampler, so the drawn ground
//   is v1's heightAt to the f32 rounding; the probe below proves it in the browser). Three NLCD cover grids (r8uint).
//   A worker fetches and decodes (v2/terrain/worker.js); the page uploads a slice a frame (≤ UPLOAD_BYTES) into a new
//   texture and swaps it in when whole, so a frame never waits on a 10 MB upload; the slot's bind group and its level
//   record (a small uniform buffer written only at a swap) change at that moment, never in between.
//   Mesh: CDLOD (v2/terrain/quadtree.js): the CPU picks node quadrants a frame and writes their (x0, z0, level, cell)
//   records; the vertex shader builds each vertex from its instance and the grids, morphing the far 30 % of a level onto
//   the next level's grid. One 33 × 33 patch, one instanced draw.
//   Shading: the normal from the height function at the pixel's footprint (finite differences: no normal map, no
//   aliasing far off); cover classes, slope (granite past ≈ 40°), the season's snow (the map's day: early July, the line
//   at 3,000 m, north faces 300 m lower) and beaches (low, gentle ground at the water) give the albedo (v1's coverAt
//   rules, src/sim/terrain.js); the M1 sun through the transmittance LUT at the point's altitude plus the sky's
//   hemispheric light; the aerial perspective's froxels (render/sky.js) on top. Below the lake surface the same pass
//   draws the bed as seen through the water column: Tahoe's per-channel attenuation and backscatter (src/sim/
//   water-spectrum.js WATER_K, WATER_B; v1's clarity-optics bodyRadiance) along the refracted view and the refracted
//   sun, so the water surface (render/water.js) only adds its Fresnel reflection, glint and foam over it.
import { dayFrame, addDaylight } from './daylight.js';
import { wgslStruct } from '../engine/uniforms.js';
import { ATMO_WGSL, SKY_READ, AP_READ, TRANS_READ, NIGHT_SKY_WGSL, STORM_FOG_WGSL, LAND_SKY, LAND_LOOK } from './sky.js';
import { NIGHT } from '../sim/night.js';   // look/v2-night-look: the mirrored land's share of the airglow
import { SLOTS, COVER_SLOTS, BLEND } from '../terrain/levels.js';
const BED_SLOT = SLOTS.indexOf('bay');   // the height slot the bed's fragment reads (bedHeightAt)
import { TREE, PATCH, createBounds, createSelector, frustumPlanes } from '../terrain/quadtree.js';
import { createHeightField } from '../terrain/sample.js';
import { WATER_K, WATER_B } from '../../src/sim/water-spectrum.js';
import { bedWgsl } from './bed.js';
import { UNDER_WGSL } from './underMedium.js';   // play as Tessie, phase 2a: the bed from under the water
import { underPipe, UNDER_STATE } from './underState.js';
import { SETS } from '../towns/buildings.js';   // the south box: where the low shore's canopy reads as the town's pines
import { ROCK_BOXES } from '../terrain/rocks-rules.js';   // Sand Harbor's level box
const SOUTH_BOX = SETS.south.box;
// Sand Harbor's ground grade: its level's box (terrain/sandharbor) and the ridge east of it up to its forest box's edge (v2/forest/lod.js)
const SH_BOX = Object.freeze({ ...ROCK_BOXES['sand-harbor'], x1: 18432, z0: -28800 });
// Zephyr Cove's beach (its sand under the resort, the aerial's 30-110 m of open tan sand): a box round the cove's shore
const ZC_BEACH = Object.freeze({ x0: 12900, x1: 13400, z0: -6450, z1: -5500 });
// Tahoe City's town under its pines (x0, x1, z0, z1): the same reading of the photo's dark green on the low shore as the south's
const TC_TOWN = Object.freeze([-4300, -1900, -25600, -22000]);
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';
import { MIRROR_HAZE_M } from './water-aa.js';   // M5d: v1's mirror haze on the reflected land
import { TOWNS_BIND, TOWNS_READ, TOWNS_PAINT_WGSL, startStandWgsl } from '../towns/wgsl.js';
import { SKI_FOREST } from '../towns/format.js';
import { lmPoint } from '../engine/loadMarks.js';   // the load report: the terrain worker made, its first reply   // 10a: the ski runs and the Hwy 89 cut (render/towns.js)
import { CANOPY_READ } from './canopy.js';   // T3: the far forest's canopy grid (render/canopy.js, forest/canopy.js)
import { CANOPY_MAP_READ, CANOPY_MAP_LOOK } from './canopyMap.js';   // air mode: the trees' shade and shadows round the eye
import { AIR_FLOOR_WGSL, AIR_FLOOR } from './airFloor.js';   // air mode's forest floor
import { CANOPY } from '../forest/canopy.js';
import { STAND_TONE_WGSL, startGroundWgsl } from '../forest/variety.js';   // the stand's tone (the cards' own) and granite breaking the far canopy
import { AIR_CARDS, AIR_VIEW } from '../forest/lod.js';   // air mode: the cards' reach by the view's angle (the cull's own)
import { SNOW_WGSL } from '../terrain/snow.js';   // the ground's summer snow: one rule for the bake and the draw
import { ROCK_DETAIL_WGSL } from './rockDetail.js';
import { DRAPE_FINE, DRAPE_FINE_WGSL } from './drapeFine.js';   // the air drape near the eye: the photo's own fine structure
import { MEADOW_WGSL } from './meadow.js';   // the meadows' ground layer (kinds, gaps, sheen, the gusts' waves)   // feat/v2-look-ponlai: the close rock (hex-tiled CC0 rock inside 40 m)
import { GUST_DRAW_WGSL, createGustDraw } from './gustDraw.js';
import { fieldClearings } from '../sim/airfieldGround.js';   // Lake Tahoe Airport's field and its club's yard: mown grass to the trees   // the glider's gusts on the meadows (zero while nothing flies)
import { DRAPE } from '../terrain/photo.js';   // the air drape's tier records (render/ground.js loadDrape)

// M5d (2026-11-13): v1's granite relief (src/terrain-mesh.js normalNode: a 3-D noise's gradient bends the rock's normal
// within 500 m, gain 0.32) and the rock's look under v2's light: a local material match, as the sail's CLOTH_AMB. v1's
// AgX shows the island's photo texels as a pale, cool lichen grey; v2's ACES fit left the same texels darker, redder and
// more saturated (cam I's rock pixels, linear mean, v1 / v2: 0.127,0.131,0.099 / 0.098,0.089,0.058). ROCK_LOOK is that
// ratio on the photo's bare rock (cliffs and the bare class), nothing else: not the forest floor, the beaches or the snow.
export const RELIEF = Object.freeze({ k: 0.2, nearM: 150, farM: 500 });   // v1's 0.32 on a Perlin gradient; the value noise's gradient runs steeper, 0.2 reads the same depth of joint
export const ROCK_LOOK = Object.freeze([1.35, 1.56, 1.76]);   // the first fit (1.30, 1.47, 1.72) re-measured once with the relief in: cam I's rock mean then 98,98,88 against v1's 100,101,89, a touch redder and bluer than v1's green-grey
// the slope (m / m) from [0] to [1] over which the photo's rock takes ROCK_LOOK's lift: a granite face (31 to 42 deg)
const ROCK_LIFT_FACE = Object.freeze([0.6, 0.9]);
// high up (m over the lake, from h[0] to h[1]: about 2,200 to 2,400 m) the lift reaches gentler faces (slope 14 to 27 deg): the bare
// slabs and domes of the west shore's peaks lie at those slopes, while the soil that read as old snow lies lower and gentler
const ROCK_LIFT_HIGH = Object.freeze({ slope: Object.freeze([0.25, 0.5]), h: Object.freeze([300, 500]) });

// Lake Tahoe Airport's cleared ground (sim/airfieldGround.js fieldClearings: the field threshold to threshold and the club's yard):
// the trees stand only past its edge, so all of it inside is the field's mown grass, never the forest floor or the pines' duff the
// cover and the photo would give it, and its banks up to the stand too (the open embankment past the taxiway read as a grey strip of
// floor); edge: the grass fades into the ground beyond from edge[0] m inside the clearing's edge to edge[1] m past it, under the
// first trees
const AIRFIELD_GRASS = Object.freeze({ edge: Object.freeze([2, 40]) });
const AIRFIELD_GRASS_WGSL = `
fn agSeg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let d = b - a; let q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
fn airfieldGrass(p: vec2f) -> f32 {
  var k = 0.0;
${fieldClearings().map(({ a, b, r }) => `  k = max(k, 1.0 - smoothstep(${(r - AIRFIELD_GRASS.edge[0]).toFixed(2)}, ${(r + AIRFIELD_GRASS.edge[1]).toFixed(2)}, agSeg(p, vec2f(${a[0].toFixed(2)}, ${a[1].toFixed(2)}), vec2f(${b[0].toFixed(2)}, ${b[1].toFixed(2)}))));`).join('\n')}
  return k;
}`;

export const UPLOAD_BYTES = 1 << 20;   // per frame: one slice of a landed grid (1 MB: ≈ 0.2 ms of queue copy on the Mac)
export const N_WATER = 1.333;
// the ground's albedos (linear): v1's material families without its photo (granite, conifer canopy as seen from afar
// until M5's trees, manzanita, meadow fresh → straw by the season, decomposed-granite sand, the lake bed's sand and silt)
export const ALBEDO = Object.freeze({
  urban: [0.13, 0.12, 0.105], open: [0.14, 0.13, 0.10], rock: [0.20, 0.19, 0.165], forest: [0.022, 0.036, 0.021], shrub: [0.040, 0.047, 0.027],
  grassFresh: [0.055, 0.085, 0.030], grassDry: [0.13, 0.115, 0.07], snow: [0.80, 0.83, 0.88], sand: [0.40, 0.37, 0.30], wet: [0.20, 0.18, 0.145],
  bed: [0.46, 0.43, 0.36], silt: [0.20, 0.19, 0.16], pond: [0.02, 0.035, 0.06],
  floor: [0.10, 0.08, 0.052],   // M5b: the forest floor between the drawn trees (needle duff on decomposed-granite sand, sunlit)
  understory: [0.060, 0.066, 0.034],   // and the shrubs on it (greenleaf manzanita, huckleberry oak: the open stands' ground cover)
});
const FLOOR_OPEN = 0.85;
const MEADOW_RUN = 0.8;   // the meadow layer's weight on a ski run (render/meadow.js)   // the share of the understory on the open ground between the stands
// the far canopy's share kept over a start's outcrops: near, then far past the eye's distance (m) from a to b (a hill 1 to 4 km off
// sees an outcrop's scattered trees and brush as a thinner stand, not a pale hole)
const OUTCROP_FAR_KEEP = Object.freeze({ near: 0.55, far: 0.88, a: 1200, b: 4000 });
// a start's outcrops far off (the eye's distance from a to b, m): the share of each a noise breaks away, the rock's value (lichen, its
// boulders' shade) and the brush's share in its cracks
const GROUND_FAR = Object.freeze({ a: 900, b: 3000, breakup: 0.55, rock: 0.6, brush: 0.6 });
// the forest floor seen from far enough that a pixel spans several crowns and the gaps between (its footprint, m, from a to b): the
// aerial photo's own colour there (the stand's crowns, its shade and the ground between, as the camera saw them), not the sunlit duff
// between the drawn trees, which read from a wing as a pale grey floor under a sparse stand
const FLOOR_PHOTO = Object.freeze({ a: 1.5, b: 6 });
// the air drape's light (render/ground.js loadDrape: the real aerial photo from the air): the photo holds its crowns' own shade, so the
// stand's shade (the canopy grid's and the canopy map's) keeps shade[0] of its darkening under a high sun and shade[1] under a low one
// (sun's sine 0.6 → 0.2: the noon photo's short shadows grow long), and the sky is not dimmed under the crowns
export const DRAPE_LOOK = Object.freeze({ shade: Object.freeze([0.15, 0.8]) });
// the water's optics: diffuse attenuation K and backscatter b per channel (1/m), so the deep colour is b / 2K; the
// radiance crossing the surface up into the air keeps t / n² ≈ 0.54 of itself
export const WATER = Object.freeze({ K: WATER_K, Rinf: WATER_K.map((k, c) => WATER_B[c] / (2 * k)), up: 0.54 });
// the air drape lit again. slope: the build took this share of the slope's shading at the photo's sun out of the tiles (the manifest's
// strength: a stand on a slope turned from the sun is far less dark than a bare plane there, its upright crowns still catch the light),
// so a draped face turned from the sun takes the sun's cosine at that power of its ratio to the level ground's, and under the photo's
// own sun the ground is as bright as it was flown; a face turned to the sun keeps its whole cosine. weave: on a steep face the detail's
// side projections repeat tile after tile (render/terrain.js detailAt: no anti-tiling there); from above, as a pixel grows from
// weave[0] to weave[1] m, that grain leaves the drape (it read as a woven cloth over the photo)
export const DRAPE_RELIGHT = Object.freeze({ slope: 0.6, weave: Object.freeze([0.2, 0.35]) });

const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`;
// the water column's constants for any shader (the bed here, the deep body in render/water.js: the same numbers, so the
// bed at depth and the water's own opaque body meet without a seam)
export const WATER_WGSL = `const WK = ${v3(WATER.K)}; const RINF = ${v3(WATER.Rinf)}; const WUP = ${WATER.up}; const NW = ${N_WATER};`;

// --- the WGSL pieces (the water shares the bindings and the height function at its own group) ---
export const TERRAIN_STRUCT = `
struct Level { a: vec4f, b: vec4f }   // a: x0, z0, 1/step, held (0 | 1); b: w, h, step, 0
struct TerrainU { lv: array<Level, ${SLOTS.length}>, cv: array<Level, ${COVER_SLOTS.length}>, hs: vec4f, season: vec4f, season2: vec4f, forest: vec4f, canopy: vec4f, canopy2: vec4f, cmap: vec4f, cmap2: vec4f, cmap3: vec4f }`;   // forest: M5b's card range (thin, fade, far, on); T3's canopy grid: x0, z0, 1 / texel, nx | nz, on, the cards' wmax, texel; air mode's canopy map (render/canopyMap.js U): x0, z0, texel, n | on, the old map's weight, the shown half | the old map's x0, z0, texel, the air floor on
// the heights group (the water's group 3, the probe's group 0; the first six bindings of the terrain's own group 2)
export const TERRAIN_BIND = (g) => `${TERRAIN_STRUCT}
@group(${g}) @binding(0) var<uniform> TU: TerrainU;
${SLOTS.map((s, k) => `@group(${g}) @binding(${1 + k}) var tH${k}: texture_2d<u32>;`).join('\n')}`;
// Water already uses 16 sampled textures in the fragment stage. Read one
// filtered depth comparison per displaced vertex. Fade out at the moving
// light box boundary so the shadow map's edge cannot draw a line on the lake.
const WB = 1 + SLOTS.length;
export const WATER_TERRAIN_BIND = (g) => `${TERRAIN_BIND(g)}
${SHADOW_STRUCT}
@group(${g}) @binding(${WB}) var tRidge: texture_depth_2d;
@group(${g}) @binding(${WB + 1}) var sRidge: sampler_comparison;
@group(${g}) @binding(${WB + 2}) var<uniform> ridge: Shadow;
fn waterSunVisibility(p: vec3f) -> f32 {
  if (ridge.p.x < 0.5) { return 1.0; }
  let lp = ridge.vp * vec4f(p, 1.0);
  let edge = max(max(abs(lp.x), abs(lp.y)), abs(2.0 * lp.z - 1.0));
  if (edge >= 1.0) { return 1.0; }
  let uv = lp.xy * vec2f(0.5, -0.5) + 0.5;
  let visible = textureSampleCompareLevel(tRidge, sRidge, uv, lp.z - 2.0 * ridge.p.y);
  return mix(visible, 1.0, smoothstep(0.90, 1.0, edge));
}`;
// the terrain's own group 2 beyond the heights: the baked maps (M5c: one texture a slot, the normal + cavity in its
// left half and the albedo + forest share in its right half, so the five slots take 5 of the stage's 16 sampled
// textures, not 10), their sampler, the instances; then M5c's bindings: the ground photo's tiles (one array texture,
// the bay level and the region level as its layers), the detail set (v1's six CC0 layers: albedo 0–5, normal + height
// 6–11), the water's slope cascades (the bed's refraction wobble and the caustics' blur), the terrain shadow map and
// its comparison sampler, the M5c uniform (the photo's records, the shadow's matrix, the bed's look)
const B = { maps: 1 + SLOTS.length };
B.sampler = B.maps + SLOTS.length; B.inst = B.sampler + 1;
B.photo = B.inst + 1; B.detail = B.photo + 1; B.slope = B.detail + 1; B.shadow = B.slope + 1;
B.sPhoto = B.shadow + 1; B.sDetail = B.sPhoto + 1; B.sSlope = B.sDetail + 1; B.sShadow = B.sSlope + 1; B.m5c = B.sShadow + 1; B.shadowU = B.m5c + 1;
B.towns = B.shadowU + 1;   // 10a: the towns' mask (a storage buffer: no sampled texture, the stage's 16 stay as they were)
// ultra M2 (texture room): the bay's height codes for the fragment stage (bedHeightAt) as a storage buffer, a GPU copy of
// the bay slot's texture (copyTextureToBuffer at its swap: the same codes, two to a u32, rows padded to 256 bytes); the
// bay's texture now reaches the vertex stage only, so the fragment stage samples 15 textures, and the caustics (render/
// caustics.js: one rgba16float array, two cascades' layers, the three depth slices in each layer's channels) take the 16th
B.bedH = B.towns + 1; B.caustic = B.bedH + 1;
B.canopy = B.caustic + 1;   // T3: the canopy grid's packed words (render/canopy.js: a storage buffer, the vertex's lift and the fragment's layer)
B.gust = B.canopy + 1;   // the glider's drawn gusts (render/gustDraw.js: a uniform, zero while nothing flies)
B.cmap = B.gust + 1;   // air mode's canopy map (render/canopyMap.js: a storage buffer, the fragment's shade and shadows)
export const M5C_STRUCT = `
struct PhotoL { a: vec4f, b: vec4f }   // a: x0, z0, 1/texel, on;  b: w (px), h (px), tile (px), layer
struct DrapeL { a: vec4f, b: vec4f }   // a: the layer's texel origin x, z, 1/texel, layer;  b: the window's world box x0, z0, x1, z1 (empty: off)
struct M5cU { photo: array<PhotoL, 2>, bed: vec4f, bed2: vec4f, detail: vec4f, grid: vec4f, drape: array<DrapeL, ${DRAPE.tiers}> }`;
// bed: big boulders on, well centre xz, bed detail on;  bed2: fine (the phone pass: 1 full, 0 v1's phone path), well axis xz, caustics on
// detail: detail on, photo on, time, tiles across (bay);  grid: tiles across (region), the air drape on, well half extents
// drape: the air drape's tier records (air mode only: render/ground.js loadDrape; terrain/photo.js drapeRecord), finest first
const DRAW_BIND = (g) => `${M5C_STRUCT}
${SLOTS.map((s, k) => `@group(${g}) @binding(${B.maps + k}) var tM${k}: texture_2d<f32>;`).join('\n')}
@group(${g}) @binding(${B.sampler}) var sN: sampler;
@group(${g}) @binding(${B.inst}) var<storage, read> inst: array<vec4f>;
@group(${g}) @binding(${B.photo}) var tPhoto: texture_2d_array<f32>;
@group(${g}) @binding(${B.detail}) var tDetail: texture_2d_array<f32>;
@group(${g}) @binding(${B.slope}) var tWSlope: texture_2d_array<f32>;
@group(${g}) @binding(${B.shadow}) var tTShadow: texture_depth_2d;
@group(${g}) @binding(${B.sPhoto}) var sPhoto: sampler;
@group(${g}) @binding(${B.sDetail}) var sDetail: sampler;
@group(${g}) @binding(${B.sSlope}) var sSlope: sampler;
@group(${g}) @binding(${B.sShadow}) var sTShadow: sampler_comparison;
@group(${g}) @binding(${B.m5c}) var<uniform> M: M5cU;
@group(${g}) @binding(${B.bedH}) var<storage, read> bedH: array<u32>;
@group(${g}) @binding(${B.caustic}) var tCaustic: texture_2d_array<f32>;
@group(${g}) @binding(${B.canopy}) var<storage, read> canopyB: array<u32>;
@group(${g}) @binding(${B.cmap}) var<storage, read> cmapB: array<u32>;
${GUST_DRAW_WGSL(g, B.gust)}`;
// the bake's group 1: the level records (binding 0) and the three cover grids
export const COVER_BIND = (g) => `
${COVER_SLOTS.map((s, k) => `@group(${g}) @binding(${1 + k}) var tC${k}: texture_2d<u32>;`).join('\n')}`;
export const TERRAIN_HEIGHT = `
const BLEND = ${BLEND.toFixed(1)};
// v1's clamped bilinear (src/sim/terrain-data.js bil) on slot k's codes at fractional texel (fx, fz); one function a slot
// (the speed pass: a slot picked by a switch inside the level loop cost the water's pixels every slot's loads)
${SLOTS.map((s, k) => `fn hBil${k}(fx0: f32, fz0: f32, w: f32, h: f32) -> f32 {
  let fx = clamp(fx0, 0.0, w - 1.0); let fz = clamp(fz0, 0.0, h - 1.0);
  let i = min(floor(fx), w - 2.0); let j = min(floor(fz), h - 2.0);
  let u = fx - i; let v = fz - j; let p = vec2i(i32(i), i32(j));
  let a = f32(textureLoad(tH${k}, p, 0).r); let b = f32(textureLoad(tH${k}, p + vec2i(1, 0), 0).r); let c = f32(textureLoad(tH${k}, p + vec2i(0, 1), 0).r); let d = f32(textureLoad(tH${k}, p + vec2i(1, 1), 0).r);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}`).join('\n')}
// metres above the lake surface (negative: the lake bed); the finest held level, blended into the next over BLEND texels.
// The level loop unrolled (each level's own texture, no switch): the same arithmetic in the same order as the loop
// Surveyed flat lake levels in metres above Tahoe. The footprint bounds exclude other flats.
fn alpineWaterDelta(p: vec2f, y: f32) -> f32 {
  if (all(abs(p-vec2f(740.,1550.)) < vec2f(930.,960.))) { return abs(y-73.34); }
  if (all(abs(p-vec2f(3400.,5200.)) < vec2f(1500.,2300.))) { return abs(y-46.70); }
  return 1.;
}
fn terrainHeight(x: f32, z: f32) -> f32 {
  var acc = 0.0; var left = 1.0; let last = u32(TU.hs.z);
${SLOTS.map((s, k) => `  if (${k}u <= last) {
    let L = TU.lv[${k}];
    if (L.a.w >= 0.5) {
      let fx = (x - L.a.x) * L.a.z; let fz = (z - L.a.y) * L.a.z; let w = L.b.x; let h = L.b.y;
      let m = min(min(fx, fz), min(w - 1.0 - fx, h - 1.0 - fz));
      if (!(m <= 0.0 && ${k}u < last)) {
        let v = TU.hs.x + TU.hs.y * hBil${k}(fx, fz, w, h);
        if (m >= BLEND || ${k}u == last) { return acc + left * v; }
        let t = m / BLEND; let s = t * t * (3.0 - 2.0 * t);
        acc += left * s * v; left *= 1.0 - s;
      }
    }
  }`).join('\n')}
  return acc;
}
// 1 inside the coarsest held grid (the ground ends at its edge: past it the quadtree draws no node), else 0
fn terrainHeld(x: f32, z: f32) -> f32 {
  let L = TU.lv[u32(TU.hs.z)];
  let fx = (x - L.a.x) * L.a.z; let fz = (z - L.a.y) * L.a.z;
  return select(0.0, 1.0, min(min(fx, fz), min(L.b.x - 1.0 - fx, L.b.y - 1.0 - fz)) >= 0.0);
}
// the finest held grid's spacing at (x, z)
fn terrainSpacing(x: f32, z: f32) -> f32 {
  let last = u32(TU.hs.z);
  for (var k = 0u; k <= last; k++) {
    let L = TU.lv[k];
    if (L.a.w < 0.5) { continue; }
    let fx = (x - L.a.x) * L.a.z; let fz = (z - L.a.y) * L.a.z;
    if (min(min(fx, fz), min(L.b.x - 1.0 - fx, L.b.y - 1.0 - fz)) > 1.0) { return L.b.z; }
  }
  return TU.lv[last].b.z;
}`;

export const NOISE_WGSL = `
fn hash(p: vec2f) -> f32 {   // Hoskins' hash12 (no sin: cheaper, and stable in f32 far from the origin)
  var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z);
}
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x), mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn hash3(p: vec3f) -> f32 {   // Hoskins' hash13
  var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z);
}
// a 3-D value noise, −1..1 (M5d: v1's granite relief, terrain-mesh.js normalNode, used mx_noise_float in −1..1)
fn vnoise3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(hash3(i), hash3(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash3(i + vec3f(0.0, 1.0, 0.0)), hash3(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y);
  let b = mix(mix(hash3(i + vec3f(0.0, 0.0, 1.0)), hash3(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash3(i + vec3f(0.0, 1.0, 1.0)), hash3(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y);
  return mix(a, b, u.z) * 2.0 - 1.0;
}
fn reliefF(q: vec3f) -> f32 { return vnoise3(q) + 0.4 * vnoise3(q * 3.3); }`;

// the draw's material read: each held level's baked maps (normal + cavity, albedo), walked and blended as the height;
// minStep skips levels finer than a third of the pixel's footprint (the five levels are the maps' mip chain: far ground
// lights its mean slope and colour and never sparkles)
const MATERIAL_READ = `
struct Mat { n: vec4f, a: vec4f, g: f32 }
// M5c: one map a slot, the normal's x and z, the meadow's share (in the normal's y: a ground normal points up, so y is sqrt(1 − x² − z²))
// and the cavity (as 0..1) in its left half, the albedo + forest share in its right; the bilinear never crosses the middle (a sample
// sits between the first and the last texel centre of its half)
fn mSample(k: u32, uv: vec2f) -> Mat {
  var m: Mat;
  let uL = vec2f(uv.x * 0.5, uv.y); let uR = vec2f(uv.x * 0.5 + 0.5, uv.y);
  switch k {
${SLOTS.map((s, k) => `    case ${k}u: { m.n = textureSampleLevel(tM${k}, sN, uL, 0.0) * 2.0 - 1.0; m.a = textureSampleLevel(tM${k}, sN, uR, 0.0); }`).join('\n')}
    default: { m.n = vec4f(0.0, -1.0, 0.0, 0.0); m.a = vec4f(0.4, 0.4, 0.4, 0.5); }
  }
  m.g = m.n.y * 0.5 + 0.5; m.n.y = sqrt(max(1.0 - m.n.x * m.n.x - m.n.z * m.n.z, 0.0));
  return m;
}
fn terrainMaterial(x: f32, z: f32, minStep: f32) -> Mat {
  var acc: Mat; acc.n = vec4f(0.0); acc.a = vec4f(0.0); acc.g = 0.0; var left = 1.0; let last = u32(TU.hs.z);
  for (var k = 0u; k <= last; k++) {
    let L = TU.lv[k];
    if (L.a.w < 0.5 || (L.b.z < minStep && k < last)) { continue; }
    let fx = (x - L.a.x) * L.a.z; let fz = (z - L.a.y) * L.a.z; let w = L.b.x; let h = L.b.y;
    let m = min(min(fx, fz), min(w - 1.0 - fx, h - 1.0 - fz));
    if (m <= 0.0 && k < last) { continue; }
    let v = mSample(k, (vec2f(fx, fz) + 0.5) / vec2f(w, h));
    if (m >= BLEND || k == last) { acc.n += left * v.n; acc.a += left * v.a; acc.g += left * v.g; return acc; }
    let t = m / BLEND; let s = t * t * (3.0 - 2.0 * t);
    acc.n += left * s * v.n; acc.a += left * s * v.a; acc.g += left * s * v.g; left *= 1.0 - s;
  }
  return acc;
}`;

// the bake's ground: v1's coverAt rules (src/sim/terrain.js) at a world point of height h with normal n → linear albedo
export const GROUND_WGSL = `
${NOISE_WGSL}
${SNOW_WGSL}
// the finest cover grid's spacing at (x, z) (32 m past every cover grid)
fn terrainCoverStep(x: f32, z: f32) -> f32 {
  for (var k = 0u; k < ${COVER_SLOTS.length}u; k++) {
    let L = TU.cv[k];
    if (L.a.w < 0.5) { continue; }
    let fx = (x - L.a.x) * L.a.z; let fz = (z - L.a.y) * L.a.z;
    if (fx >= 0.0 && fz >= 0.0 && fx <= L.b.x - 1.0 && fz <= L.b.y - 1.0) { return L.b.z; }
  }
  return 32.0;
}
fn cTexel(k: u32, p: vec2i) -> u32 {
  switch k {
${COVER_SLOTS.map((s, k) => `    case ${k}u: { return textureLoad(tC${k}, p, 0).r; }`).join('\n')}
    default: { return 0u; }
  }
}
// the class weights of the four nearest texels of the finest cover grid that holds (x, z) (v1's sampler cover())
fn coverAt(x: f32, z: f32) -> array<f32, 11> {
  var out = array<f32, 11>(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  for (var k = 0u; k < ${COVER_SLOTS.length}u; k++) {
    let L = TU.cv[k];
    if (L.a.w < 0.5) { continue; }
    let fx = (x - L.a.x) * L.a.z; let fz = (z - L.a.y) * L.a.z;
    if (fx < 0.0 || fz < 0.0 || fx > L.b.x - 1.0 || fz > L.b.y - 1.0) { continue; }
    let i = min(floor(fx), L.b.x - 2.0); let j = min(floor(fz), L.b.y - 2.0); let u = fx - i; let v = fz - j;
    let p = vec2i(i32(i), i32(j));
    out[min(cTexel(k, p), 10u)] += (1.0 - u) * (1.0 - v);
    out[min(cTexel(k, p + vec2i(1, 0)), 10u)] += u * (1.0 - v);
    out[min(cTexel(k, p + vec2i(0, 1)), 10u)] += (1.0 - u) * v;
    out[min(cTexel(k, p + vec2i(1, 1)), 10u)] += u * v;
    return out;
  }
  return out;
}
// the meadow's share of the last groundAlbedo's ground (NLCD's grass and herbaceous wetland, off the cliffs, the snow and the beach)
var<private> gMeadow: f32;
fn groundAlbedo(p: vec2f, h: f32, n: vec3f, fp: f32) -> vec4f {
  gMeadow = 0.0;
  if (h < 0.0) {   // the lake bed: decomposed-granite sand, silt below 25 m
    return vec4f(mix(${v3(ALBEDO.bed)}, ${v3(ALBEDO.silt)}, smoothstep(4.0, 25.0, -h)) * (0.85 + 0.3 * vnoise(p * 0.15)), 0.0);
  }
  let steep = length(n.xz) / max(n.y, 1e-4);
  let elev = h + TU.season2.w;
  // the NLCD grids are 4–32 m squares: their edges are warped by a few texels of value noise, so a class boundary reads
  // as a stand's edge, not a staircase
  let cw = 1.6 * terrainCoverStep(p.x, p.y);
  let wq = vec2f(vnoise(p / (2.5 * cw)), vnoise(p / (2.5 * cw) + vec2f(17.3, 5.1))) - 0.5;
  let c = coverAt(p.x + wq.x * 2.0 * cw, p.y + wq.y * 2.0 * cw);
  var water = c[1]; var forest = c[5]; var rock = c[4]; var shrub = c[6] + c[8] * 0.5; var grass = c[7] + c[8] * 0.5;
  // NLCD's developed classes are 30 m cells: a 10 m road through the pines reads 30–60 m wide, so half of "urban" and
  // most of "open developed" stay canopy (towns keep their grey; the Hwy 89 cut stays a thin line, not a band)
  var urban = (c[2] + c[3] * 0.4) * 0.5; var open = c[3] * 0.6 * 0.3; let pond = c[10];
  forest += (c[2] + c[3] * 0.4) * 0.5 + c[3] * 0.6 * 0.7;
  var known = 0.0; for (var i = 0u; i < 11u; i++) { known += c[i]; }
  let treeline = TU.season2.z;
  if (known < 0.5) {   // past the cover grids (the far ring): forest below the treeline, rock above
    let t = smoothstep(treeline - 250.0, treeline, elev);
    forest = 0.7 * (1.0 - t); shrub = 0.3 * (1.0 - t); rock = t; grass = 0.0; urban = 0.0; open = 0.0; water = 0.0;
  }
  let cliff = smoothstep(0.85, 1.2, steep);
  forest *= 1.0 - cliff; shrub *= 1.0 - cliff; grass *= 1.0 - cliff; rock = min(1.0, rock + cliff * (1.0 - rock));
  // the season's snow (v2/terrain/snow.js: the day's line, north faces and gullies lower, patchy, none on cliffs)
  let snow = snowCover(elev, n, 0.0, p, TU.season.x, fp);   // fp: the bake's texel (m)
  // beaches: low, gentle ground at the water (v1's rule without the shore-distance grid)
  let beach = (1.0 - smoothstep(0.06, 0.16, steep)) * (1.0 - smoothstep(0.8, 1.8, h)) * (1.0 - min(urban, 1.0));
  let keep = 1.0 - max(snow, beach);
  let grassC = mix(${v3(ALBEDO.grassFresh)}, ${v3(ALBEDO.grassDry)}, TU.season2.x);
  let wsum = forest + rock + shrub + grass + urban + open + pond + water;
  var base = (forest * ${v3(ALBEDO.forest)} + rock * ${v3(ALBEDO.rock)} + shrub * ${v3(ALBEDO.shrub)} + grass * grassC
    + urban * ${v3(ALBEDO.urban)} + open * ${v3(ALBEDO.open)} + (pond + water) * ${v3(ALBEDO.pond)}) / max(wsum, 1e-3);
  if (wsum < 1e-3) { base = ${v3(ALBEDO.rock)}; }
  // a little large-scale variety (the photo's job later): ±15 % over 40 m and 320 m
  base *= 0.85 + 0.2 * vnoise(p / 40.0) + 0.1 * vnoise(p / 320.0);
  let sandC = mix(${v3(ALBEDO.wet)}, ${v3(ALBEDO.sand)}, smoothstep(0.15, 0.7, h));
  // the forest's share of this albedo (M5b, the alpha of the albedo map): where the trees are drawn as cards the
  // terrain shows the forest floor under them instead of the canopy's far colour (forestNear in the draw)
  let fshare = select(forest / max(wsum, 1e-3), 0.0, wsum < 1e-3) * keep;
  gMeadow = select((c[7] + c[8]) * (1.0 - cliff) / max(wsum, 1e-3), 0.0, wsum < 1e-3 || known < 0.5) * keep;
  return vec4f(base * keep + ${v3(ALBEDO.snow)} * snow + sandC * beach * (1.0 - snow), fshare);
}`;

// M5c: the ground photo (v1's NAIP, de-lit and graded: src/naip.js) as streamed tiles in one array texture (a layer a
// level: the bay, the region; v2/terrain/photo.js), read at the pixel's footprint's mip; its alpha is v1's class index
// (forest, brush, bare) on the bay level and the landed flag on both (an unlanded tile reads 0)
const PHOTO_READ = `
fn srgbToLin(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }   // the cubic fit of the sRGB curve (≤ 0.3 % off; three pows a pixel were 0.1 ms at 2560 × 1600)
struct Photo { rgb: vec3f, w: f32, forest: f32, bare: f32 }
fn photoLevel(L: PhotoL, xz: vec2f, fp: f32) -> Photo {
  var o: Photo; o.rgb = vec3f(0.0); o.w = 0.0; o.forest = 0.0; o.bare = 1.0;
  if (L.a.w < 0.5) { return o; }
  let px = (xz - L.a.xy) * L.a.z;
  if (px.x < 0.0 || px.y < 0.0 || px.x > L.b.x || px.y > L.b.y) { return o; }
  let sz = vec2f(textureDimensions(tPhoto));
  let lod = max(log2(max(fp * L.a.z, 1.0)), 0.0);
  let t = textureSampleLevel(tPhoto, sPhoto, px / sz, i32(L.b.w), lod);
  o.rgb = srgbToLin(t.rgb);
  o.w = smoothstep(0.08, 0.2, t.a);   // landed (the bay's class alpha ≥ 64 / 255)
  // the bay's class index (src/naip-layout.js naipClass): 64 + 191 · (forest + brush / 2)
  let s = clamp((t.a * 255.0 - 64.0) / 191.0, 0.0, 1.0);
  o.forest = smoothstep(0.62, 0.88, s); o.bare = 1.0 - smoothstep(0.12, 0.38, s);
  // the level's soft edge (200 m), so the finer level fades into the coarser
  let e = min(min(px.x, px.y), min(L.b.x - px.x, L.b.y - px.y)) / L.a.z;
  o.w *= smoothstep(0.0, 200.0, e);
  return o;
}
fn photoAt(xz: vec2f, fp: f32) -> Photo {
  let b = photoLevel(M.photo[0], xz, fp);
  if (b.w >= 0.999) { return b; }   // the bay's level alone where it is whole (one sample a pixel over the bay)
  let r = photoLevel(M.photo[1], xz, fp);
  var o: Photo;
  o.w = max(b.w, r.w);
  let kb = select(0.0, b.w / max(o.w, 1e-4), o.w > 0.0);
  o.rgb = mix(r.rgb, b.rgb, kb); o.forest = mix(r.forest, b.forest, kb); o.bare = mix(r.bare, b.bare, kb);
  return o;
}
${DRAPE_FINE_WGSL}
// the air drape (air mode: the real aerial photo, graded, its own crowns and shade): a tier's layer is a window of tiles round the
// eye, a tile's place its index modulo the window (terrain/photo.js DRAPE), so the read wraps (the gradients are the pixel's own, never
// the wrap's); a texel holds its colour premultiplied by its alpha (the tiles hold it straight and the page premultiplies as it
// decodes: terrain/premultiply.js; the alpha is the tier's own soft edge, 0 where no tile has landed), and the window's weight falls to nothing
// over DRAPE.fade texels at its edge. dx, dz: the pixel's steps over the ground (m), so the read is anisotropic: a pixel that spans
// 0.3 m across the view and 2 m along it (a wing's low, flat look at the ground) keeps the photo's sharpness across it, where one mip
// for the longer span blurred both. stretch: the texels a steep face is read across (drapeSteep: its drawn-out texels read as their
// mean, at one mip). Under one of the photo's own texels across the pixel, its fine structure (render/drapeFine.js), its octaves by
// the pixel's mean span in those texels → the premultiplied rgb (linear), the weight
fn drapeTier(L: DrapeL, p: vec3f, dx: vec2f, dz: vec2f, stretch: f32) -> vec4f {
  let e = min(min(p.x - L.b.x, p.z - L.b.y), min(L.b.z - p.x, L.b.w - p.z));
  if (e <= 0.0) { return vec4f(0.0); }
  let sz = vec2f(textureDimensions(tPhoto)); let uv = fract((p.xz - L.a.xy) * L.a.z / sz); let layer = i32(L.a.w);
  let major = max(length(dx), length(dz)) * L.a.z; let minor = abs(dx.x * dz.y - dx.y * dz.x) * L.a.z * L.a.z / max(major, 1e-6);   // the pixel's long and short spans (texels)
  var t: vec4f; var lod = log2(max(minor, 1.0));
  if (stretch > 1.0) { lod = log2(max(major, stretch)); t = textureSampleLevel(tPhoto, sPhoto, uv, layer, lod); }
  else { t = textureSampleGrad(tPhoto, sPhoto, uv, layer, dx * L.a.z / sz, dz * L.a.z / sz); }
  if (t.a < 0.004) { return vec4f(0.0); }
  let w = t.a * smoothstep(0.0, ${DRAPE.fade.toFixed(1)} / L.a.z, e);
  var rgb = srgbToLin(saturate(t.rgb / t.a));
  let mag = drapeMag(minor);
  if (mag > 0.0) {
    let tm = textureSampleLevel(tPhoto, sPhoto, uv, layer, lod + ${DRAPE_FINE.blur.toFixed(1)});
    rgb = drapeFine(rgb, srgbToLin(saturate(tm.rgb / max(tm.a, 0.004))), p, sqrt(minor * major), 1.0 / L.a.z, mag);
  }
  return vec4f(rgb * w, w);
}
// the tiers finest first, each over the coarser where it has landed; ny: the ground's normal's y; → rgb (linear), the weight
fn drapeAt(p: vec3f, dx: vec2f, dz: vec2f, ny: f32) -> vec4f {
  var o = vec4f(0.0);
  let stretch = drapeSteep(1.0 / max(ny, 0.08));
  for (var l = 0u; l < ${DRAPE.tiers}u; l++) {
    o += drapeTier(M.drape[l], p, dx, dz, stretch) * (1.0 - o.w);
    if (o.w > 0.999) { break; }
  }
  return vec4f(o.rgb / max(o.w, 1e-4), o.w);
}`;
// M5c: v1's detail set close up (src/ground.js: six CC0 ambientCG layers, albedo 0–5 and the normal + height pack
// 6–11 of one array texture; the layer rules of v1's terrain-mesh.js terrainMaterial, cut down to what the pixel knows
// here: the slope, the height, the photo's class, the forest share, the season's snow), two layers a pixel blended by
// height (Mishkinis), each anti-tiled with two taps (Quilez); the texture's grain rides on the photo's colour as a ratio to
// the layer's mean (its last mip), so the photo keeps its tone and the ground gains its grit within 350–700 m
const DETAIL_READ = `
// Granite and snow repeat at 4 m, sand at 2.5 m, talus, duff and grass at 3 m.
fn detailTile(i: i32) -> f32 { return select(select(3.0, 2.5, i == 3), 4.0, i == 0 || i == 5); }
fn antiTile(uv: vec2f, layer: i32, k: f32, lod: f32) -> vec4f {
  let l = k * 8.0; let ia = floor(l); let f = fract(l);
  let offa = sin(vec2f(3.0, 7.0) * ia); let offb = sin(vec2f(3.0, 7.0) * (ia + 1.0));
  let ca = textureSampleLevel(tDetail, sDetail, uv + offa, layer, lod); let cb = textureSampleLevel(tDetail, sDetail, uv + offb, layer, lod);
  let d = ca - cb; let s = d.x + d.y + d.z;
  return mix(ca, cb, smoothstep(0.2, 0.8, f - s * 0.1));
}
struct Detail { grain: vec3f, n: vec2f, w: f32 }
// weights → the two heaviest layers, blended by height; grain = the albedo over the layer's mean (linear), n the pack's
// tangent normal xy, w how much detail the pixel takes (0 past 700 m)
fn detailAt(p: vec3f, n: vec3f, fp: f32, dist: f32, wts: array<f32, 6>) -> Detail {
  var o: Detail;
  let xz = p.xz; let x_ = p.x; let y_ = p.y; let z_ = p.z;
  let steep = length(n.xz) / max(n.y, 1e-4);
  // Stable top two in one pass. Constant indices keep the weights in registers.
  var i0 = 0; var w0 = wts[0]; var i1 = 1; var w1 = -1.0;
${[1, 2, 3, 4, 5].map(k => `  if (wts[${k}] > w0) { w1 = w0; i1 = i0; w0 = wts[${k}]; i0 = ${k}; }
  else if (wts[${k}] > w1) { w1 = wts[${k}]; i1 = ${k}; }`).join('\n')}
  let tile0 = detailTile(i0); let tile1 = detailTile(i1);
  let b = w1 / max(w0 + w1, 1e-4);
  let kcell = vnoise(xz * 0.31 / 3.0 + vec2f(11.3, 5.7));
  let uv0 = xz / tile0; let uv1 = xz / tile1;
  let lod0 = max(log2(max(fp / tile0 * 512.0, 1.0)), 0.0); let lod1 = max(log2(max(fp / tile1 * 512.0, 1.0)), 0.0);
  var a0 = antiTile(uv0, i0, kcell, lod0); var a1 = antiTile(uv1, i1, kcell, lod1);
  var p0 = antiTile(uv0, i0 + 6, kcell, lod0); var p1 = antiTile(uv1, i1 + 6, kcell, lod1);
  // cliffs: the side projections (v1's triplanar, GPU Gems 3 ch. 1 § 1.5) weighted by the normal's x and z over the
  // top-down tap, so a steep face shows granite grain at its own scale, not the stretched top-down texels
  let tri = smoothstep(0.42, 0.62, steep);
  if (tri > 0.01) {
    let ax = abs(n.x); let az = abs(n.z); let sx = ax / max(ax + az, 1e-3);
    let uvX0 = vec2f(z_, y_) / tile0; let uvZ0 = vec2f(x_, y_) / tile0; let uvX1 = vec2f(z_, y_) / tile1; let uvZ1 = vec2f(x_, y_) / tile1;
    let s0 = mix(textureSampleLevel(tDetail, sDetail, uvZ0, i0, lod0), textureSampleLevel(tDetail, sDetail, uvX0, i0, lod0), sx);
    let s1 = mix(textureSampleLevel(tDetail, sDetail, uvZ1, i1, lod1), textureSampleLevel(tDetail, sDetail, uvX1, i1, lod1), sx);
    a0 = mix(a0, s0, tri); a1 = mix(a1, s1, tri);
    let q0 = mix(textureSampleLevel(tDetail, sDetail, uvZ0, i0 + 6, lod0), textureSampleLevel(tDetail, sDetail, uvX0, i0 + 6, lod0), sx);
    let q1 = mix(textureSampleLevel(tDetail, sDetail, uvZ1, i1 + 6, lod1), textureSampleLevel(tDetail, sDetail, uvX1, i1 + 6, lod1), sx);
    p0 = mix(p0, q0, tri); p1 = mix(p1, q1, tri);
  }
  // height blend: the higher of the two layers' heights wins at the seam
  let h0 = p0.b; let h1 = p1.b;
  let A0 = h0 + (1.0 - b); let A1 = h1 + b; let ma = max(A0, A1) - 0.25;
  let b0 = max(A0 - ma, 0.0); let b1 = max(A1 - ma, 0.0); let bb = b1 / max(b0 + b1, 1e-4);
  // v1's rule: the layers' grain rides on the photo as a LUMINANCE ratio (terrain-mesh.js detail: nearC's luma over
  // the mean's, clamped 0.4–1.8), never per channel (a per-channel ratio tinted the island mauve with the granite's veins)
  let m0 = textureSampleLevel(tDetail, sDetail, vec2f(0.5), i0, 9.0).rgb; let m1 = textureSampleLevel(tDetail, sDetail, vec2f(0.5), i1, 9.0).rgb;
  let LW = vec3f(0.3, 0.55, 0.15);
  let near = mix(srgbToLin(a0.rgb), srgbToLin(a1.rgb), bb); let mean = mix(srgbToLin(m0), srgbToLin(m1), bb);
  o.grain = vec3f(clamp(dot(near, LW) / max(dot(mean, LW), 0.02), 0.4, 1.8));
  o.n = (mix(p0.rg, p1.rg, bb) * 2.0 - 1.0) * (1.0 - tri);
  o.w = 1.0 - smoothstep(350.0, 700.0, dist);
  return o;
}`;

// ultra M2: the bay slot's codes as copyTextureToBuffer lays them out (bedPackLayout): row j starts at j × the row's words
// (its bytes padded to 256), texel i is the low (i even) or high (i odd) half of word i / 2. bedHeightAt is the old
// texture read's arithmetic, term for term (hBil's clamps, its bilinear, the level's scale and offset), on these codes
export const BED_HEIGHT_WGSL = `
fn bedCode(i: u32, j: u32, w: u32) -> u32 {
  let row = (w * 2u + 255u) / 256u * 64u;
  return (bedH[j * row + (i >> 1u)] >> ((i & 1u) * 16u)) & 0xffffu;
}
fn hBilBed(fx0: f32, fz0: f32, w: f32, h: f32) -> f32 {
  let fx = clamp(fx0, 0.0, w - 1.0); let fz = clamp(fz0, 0.0, h - 1.0);
  let i = min(floor(fx), w - 2.0); let j = min(floor(fz), h - 2.0);
  let u = fx - i; let v = fz - j; let p = vec2u(u32(i), u32(j)); let wi = u32(w);
  let a = f32(bedCode(p.x, p.y, wi)); let b = f32(bedCode(p.x + 1u, p.y, wi)); let c = f32(bedCode(p.x, p.y + 1u, wi)); let d = f32(bedCode(p.x + 1u, p.y + 1u, wi));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// the bed's height for the column's optics (render/bed.js): the bay level only (2 m, or the phone set's 4 m; it holds every
// shore a player sees the bed at), the fallback (the drawn bed point's own height) outside it or before it lands
fn bedHeightAt(xz: vec2f, fallback: f32) -> f32 {
  let L = TU.lv[${BED_SLOT}u];
  if (L.a.w < 0.5) { return fallback; }
  let fx = (xz.x - L.a.x) * L.a.z; let fz = (xz.y - L.a.y) * L.a.z;
  if (min(min(fx, fz), min(L.b.x - 1.0 - fx, L.b.y - 1.0 - fz)) <= 1.0) { return fallback; }
  return TU.hs.x + TU.hs.y * hBilBed(fx, fz, L.b.x, L.b.y);
}`;
// the buffer's layout for a w × h grid of 16-bit codes (bytesPerRow padded to WebGPU's 256): the JS twin of bedCode
export function bedPackLayout(w, h) {
  const bytesPerRow = Math.ceil((w * 2) / 256) * 256;
  return { bytesPerRow, rowWords: bytesPerRow / 4, bytes: bytesPerRow * h };
}
export function bedCodeAt(words, i, j, w) {
  const { rowWords } = bedPackLayout(w, 1);
  return (words[j * rowWords + (i >>> 1)] >>> ((i & 1) * 16)) & 0xffff;
}

// Fannette Island's granite (owner, 2026-11-18: "use this chance to fix the terrain, the granite texture: our island is not close
// to the photo";'s look). The photo (NAIP, 2 m) shows the island as a green-grey smear and the detail
// layers as generic rock; the real island is pale, warm-grey granite in big rounded boulders and sheets, split by dark cracks,
// patched with darker lichen and streaked down its faces, with green shrubs and pines between the rocks. Inside the island's
// disc (ISLE: centre, the full radius, the edge; the bay's shores are 300 m off): the photo's green stays (the shrubs, and noise
// patches of brush on the gentler rock), the rest becomes the granite. 'full' (a desktop): the boulders (a jittered cell grid at
// 2.6 m, sheared with height so the faces break too, and joints at 0.9 m), their cracks and edges, the lichen, the streaks, each
// boulder's dome in the normal; 'lite' (a phone, a tablet): the granite's colours alone, on the photo's own light and dark
// (no cell grid, no normal). The same pipeline either way. An ascending smoothstep everywhere (Safari).
export const ISLE = Object.freeze({ x: -20, z: 24, r0: 100, r1: 125 });
export const GRANITE = Object.freeze({ rock: [0.31, 0.293, 0.262], lichen: [0.095, 0.098, 0.085], shrub: [0.045, 0.07, 0.028] });
const ISLE_GRANITE_WGSL = (tier) => {
  const v = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`;
  const head = `const ISLE = vec4f(${ISLE.x.toFixed(1)}, ${ISLE.z.toFixed(1)}, ${ISLE.r0.toFixed(1)}, ${ISLE.r1.toFixed(1)});
const G_ROCK = ${v(GRANITE.rock)}; const G_LICHEN = ${v(GRANITE.lichen)}; const G_SHRUB = ${v(GRANITE.shrub)};`;
  if (tier === 'off') return `fn isleGranite(p: vec3f, steep: f32, dist: f32, fp: f32, snow: f32, A: ptr<function, vec3f>, n: ptr<function, vec3f>) {}`;
  const shared = `${head}
// the share of the island here (its disc, above the waterline, no snow) and the photo's green (a shrub, a pine's floor)
fn isleShare(p: vec3f, snow: f32) -> f32 { return (1.0 - smoothstep(ISLE.z, ISLE.w, distance(p.xz, ISLE.xy))) * smoothstep(0.15, 1.1, p.y) * (1.0 - snow); }
fn isleGreen(a: vec3f) -> f32 { return smoothstep(1.06, 1.3, a.g / max(0.5 * (a.r + a.b), 1e-4)); }`;
  if (tier === 'lite') return `${shared}
fn isleGranite(p: vec3f, steep: f32, dist: f32, fp: f32, snow: f32, A: ptr<function, vec3f>, n: ptr<function, vec3f>) {
  let k = isleShare(p, snow);
  if (k < 0.001) { return; }
  let a = *A; let lum = dot(a, vec3f(0.3, 0.55, 0.15));
  let rock = G_ROCK * clamp(lum / 0.16, 0.55, 1.25);   // the photo's own light and dark, in the granite's colour
  let g = isleGreen(a);
  *A = mix(a, mix(rock, G_SHRUB * clamp(lum / 0.12, 0.6, 1.4), g), k);
}`;
  return `${shared}
// a jittered cell grid (Hoskins' hash): F1, the gap to the second nearest (F2 − F1: the crack), the cell's tone and the offset to
// its centre (the dome's slope)
struct IsleCell { f1: f32, gap: f32, id: f32, toC: vec2f }
fn isleCell(q: vec2f) -> IsleCell {
  let i = floor(q); let f = q - i;
  var d1 = 9.0; var d2 = 9.0; var id = 0.0; var toC = vec2f(0.0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let g = vec2f(f32(x), f32(y)); let c = i + g;
      let o = vec2f(hash(c), hash(c + vec2f(17.3, 9.1)));
      let r = g + 0.12 + 0.76 * o - f; let d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = o.x; toC = r; } else if (d < d2) { d2 = d; }
    }
  }
  var out: IsleCell; out.f1 = sqrt(d1); out.gap = sqrt(d2) - sqrt(d1); out.id = id; out.toC = toC; return out;
}
// The satellite green includes canopies hanging over bare rock. Keep their
// colour in the distance. Up close, soil can collect on ledges above the wash.
fn isleCover(photo: f32, steep: f32, height: f32, detail: f32, breakup: f32) -> f32 {
  let ledge = (1.0 - smoothstep(0.32, 1.25, steep)) * smoothstep(0.65, 2.3, height);
  let foliage = smoothstep(0.22, 0.76, photo + (breakup - 0.5) * 0.95);
  return mix(photo, foliage * ledge, detail);
}
fn isleGranite(p: vec3f, steep: f32, dist: f32, fp: f32, snow: f32, A: ptr<function, vec3f>, n: ptr<function, vec3f>) {
  let k = isleShare(p, snow);
  if (k < 0.001) { return; }
  let a = *A;
  // the boulders and sheets (2.6 m, sheared up the faces) and their joints (0.9 m); fade to the mean tone once a cell is under a few pixels
  // the cells' lines warped (granite cracks wander; a straight-edged cell grid reads as crazy paving)
  let q0 = p.xz / 2.6 + vec2f(p.y * 0.38, -p.y * 0.21);
  let q = q0 + (vec2f(vnoise(q0 * 0.7), vnoise(q0 * 0.7 + vec2f(7.3, 2.1))) - 0.5) * 0.9;
  let c = isleCell(q);
  let fine = 1.0 - smoothstep(0.06, 0.3, fp);          // the joints while a pixel is under 0.3 m
  let near = 1.0 - smoothstep(0.25, 1.1, fp);          // the boulders while a pixel is under 1.1 m
  let gentle = 1.0 - smoothstep(0.12, 0.5, steep);   // the flat slabs and terraces: fewer, fainter joints
  // only some of the cells' edges open as cracks (a noise along them): sheets and slabs, not a closed web
  let opn = smoothstep(0.42, 0.62, vnoise(q * 0.55 + vec2f(11.0, 4.0)));
  var crack = (1.0 - smoothstep(0.015, 0.075, c.gap)) * near * mix(1.0, 0.45, gentle) * opn;
  if (fine > 0.0) { let j = isleCell(p.xz / 0.9 + vec2f(p.y * 0.5 + 13.1, 7.7)); crack = max(crack, (1.0 - smoothstep(0.01, 0.05, j.gap)) * 0.3 * fine * smoothstep(0.5, 0.7, vnoise(p.xz / 1.7 + vec2f(2.0, 9.0)))); }
  let edge = mix(1.0, 0.88 + 0.12 * smoothstep(0.0, 0.3, c.gap), near * mix(0.4, 1.0, opn));   // a boulder's rim turned from the sky, where it is split
  // feat/v2-look-ponlai: every per-cell value eases to the mean over the cell's last 0.12 of its gap (cells' edges): a cell's own tone,
  // lean and green switched at its straight Voronoi edge, and on a steep face (the cells sheared up it) the island read as pale and
  // green triangles from the water; the lichen and the green clumps are continuous noise now
  let cE = smoothstep(0.0, 0.12, c.gap);
  var G = G_ROCK * mix(1.0, 0.93 + 0.14 * c.id, near * cE);
  let lich = smoothstep(0.5, 0.8, vnoise(p.xz / 1.9 + vec2f(5.3, p.y * 0.3)));
  G = mix(G, G_LICHEN, lich * 0.55);
  // the weathering's broad patches (6 m and 22 m: the faces' grey bands, darker where water runs), so the far rock is not flat
  G = G * (0.72 + 0.4 * vnoise(p.xz / 6.0 + vec2f(p.y * 0.15, 4.1))) * (0.8 + 0.3 * vnoise(p.xz / 22.0 + vec2f(9.3, p.y * 0.05)));
  let streak = smoothstep(0.35, 1.2, steep) * smoothstep(0.55, 0.9, vnoise(vec2f((p.x + p.z) * 0.8, p.y * 0.09)));
  // the big blocks (7 m: the photos' faces from the water), each its own facet and tone, split by wide dark joints seen from 300 m
  let bq0 = p.xz / 7.0 + vec2f(p.y * 0.15 + 31.0, -p.y * 0.12);
  let bq = bq0 + (vec2f(vnoise(bq0 * 0.8 + vec2f(3.1, 0.0)), vnoise(bq0 * 0.8 + vec2f(0.0, 5.7))) - 0.5) * 0.8;
  let bc = isleCell(bq);
  let bigCrack = (1.0 - smoothstep(0.03, 0.13, bc.gap)) * mix(1.0, 0.25, gentle) * smoothstep(0.3, 0.55, vnoise(bq * 0.6 + vec2f(1.0, 13.0)));
  let bE = smoothstep(0.0, 0.12, bc.gap);   // the block's own tone and lean ease to the mean at its edge (above)
  G = G * mix(1.0, 0.8 + 0.3 * bc.id, (1.0 - 0.6 * gentle) * bE) * (1.0 - 0.37 * bigCrack);
  G = G * (1.0 - 0.32 * streak) * edge * (1.0 - 0.6 * crack * (1.0 - 0.65 * near));
  G = G * clamp(0.75 + 0.5 * dot(a, vec3f(0.3, 0.55, 0.15)) / 0.16, 0.7, 1.2);   // a little of the photo's light and dark (shade of the crowns)
  // the shoreline's boulders, bleached by the lake's rise and fall: a pale band in the first 2 m over the water
  G = mix(G, G_ROCK * (1.12 + 0.2 * c.id) * (1.0 - 0.4 * crack), 1.0 - smoothstep(1.0, 2.4, p.y));
  // the green: the photo's own, plus brush in the gentler rock's hollows (patches 6–8 m, never on a cliff)
  let brush = smoothstep(0.5, 0.7, vnoise(p.xz / 6.0 + vec2f(3.7, 1.9))) * (1.0 - smoothstep(0.45, 1.1, steep)) * smoothstep(0.2, 0.6, c.gap + 0.3);
  // the photo's green as clumps (its 2 m pixels smear the shrubs into lawns): granite between them, as the island from above
  let clump = smoothstep(0.38, 0.62, vnoise(p.xz / 3.2 + vec2f(1.7, 0.0)) * 0.7 + vnoise(p.xz / 9.0 + vec2f(5.5, 2.2)) * 0.45);
  let photoCover = max(isleGreen(a) * clump, brush * 0.85);
  // Different projections keep the grain from stretching up a vertical face.
  // Both scales fade to their mean as the pixel footprint overtakes them.
  var grit = 0.5;
  var flake = 0.5;
  if (fine > 0.0) {
    grit += (vnoise(p.xz * 3.7 + vec2f(p.y * 2.5, p.y * -1.9)) - 0.5) * fine;
    let resolve = 1.0 - smoothstep(0.014, 0.085, fp);
    flake += (vnoise(p.zx * 13.0 + vec2f(p.y * 8.1, p.y * 6.7)) - 0.5) * resolve;
  }
  let g = isleCover(photoCover, steep, p.y, near, grit * 0.7 + flake * 0.3);
  G *= 1.0 + 0.43 * (grit - 0.5) + 0.62 * (flake - 0.5);
  // Contact under the summit masonry, feathering from the footprint over the granite.
  let edgeM = max(abs(p.x - 2.0), abs(p.z)) - 2.44;
  G *= 0.60 + 0.40 * smoothstep(0.0, 0.6, edgeM);
  let shrubC = G_SHRUB * (0.55 + 0.8 * vnoise(p.xz / 1.3)) * (0.8 + 0.4 * vnoise(p.xz / 4.0 + vec2f(1.3, 8.2)));   // clumps, darker hearts
  *A = mix(a, mix(G, shrubC, g), k);
  // each boulder's dome: the face tilts out from its centre (the gap's slope), strongest near, none on the green
  let tilt = -normalize(vec2f(c.toC.x + 1e-5, c.toC.y)) * (0.25 * opn * smoothstep(0.1, 0.6, c.f1)) * near * k * (1.0 - g) * (1.0 - smoothstep(60.0, 260.0, dist));
  // each big block a facet (its own lean, from its cell), out to 700 m: the faces catch the sun and the shade unevenly
  let fa = bc.id * 18.85;   // the block's own hash: one lean per block
  let facet = vec2f(cos(fa), sin(fa)) * mix(0.42, 0.15, gentle) * bE * k * (1.0 - g) * (1.0 - smoothstep(300.0, 700.0, dist));
  *n = normalize(*n + vec3f(tilt.x + facet.x, 0.0, tilt.y + facet.y));
}`;
};
export const TERRAIN_DRAW_WGSL = (fs, { granite = 'full', bedBoulders = 'full', rock = 'off', meadow = 'off', stand = [], ground = null } = {}) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
${TERRAIN_BIND(2)}
${DRAW_BIND(2)}
${SHADOW_STRUCT}
@group(2) @binding(${B.shadowU}) var<uniform> SH: Shadow;
${TOWNS_BIND(2, B.towns)}
${TERRAIN_HEIGHT}
${MATERIAL_READ}
${NOISE_WGSL}
${SNOW_WGSL}
${TOWNS_READ}
${TOWNS_PAINT_WGSL}${startStandWgsl(stand)}
${PHOTO_READ}
${DETAIL_READ}
${CANOPY_READ}
${CANOPY_MAP_READ}
${AIR_FLOOR_WGSL}
${STAND_TONE_WGSL}
${startGroundWgsl(ground)}const ROOT = ${TREE.origin.toFixed(1)}; const M1 = ${PATCH + 1}u; const RANGE0 = ${TREE.range0.toFixed(1)}; const MORPH = ${TREE.morph};
${WATER_WGSL}
${BED_HEIGHT_WGSL}
${bedWgsl({ big: bedBoulders === 'full' })}
${SHADOW_READ('tTShadow', 'sTShadow')}
${ISLE_GRANITE_WGSL(granite)}
${ROCK_DETAIL_WGSL(rock)}
${MEADOW_WGSL(meadow)}
${AIRFIELD_GRASS_WGSL}
struct TV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) gu: f32 }   // gu: the glider's drawn gust there (render/gustDraw.js gdVertex)
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> TV {
  let I = inst[ii];
  let g = vec2f(f32(vi % M1), f32(vi / M1));
  let cell = I.w;
  var xz = I.xy + g * cell;
  // CDLOD morph: past MORPH of this level's range the odd vertices slide onto the even ones (the next level's grid);
  // the distance is horizontal, as the selection's (quadtree.js: the seam invariant)
  let d = distance(F.cam.xz, xz);
  let range = RANGE0 * exp2(I.z);
  let k = clamp((d - MORPH * range) / ((1.0 - MORPH) * range), 0.0, 1.0);
  let gi = g + (I.xy - vec2f(ROOT)) / cell;   // the vertex's index on the level's world grid (exact integers)
  xz -= fract(gi * 0.5) * 2.0 * cell * k;
  var p = vec3f(xz.x, terrainHeight(xz.x, xz.y), xz.y);
  // T3: past the cards the ground rises by the canopy (its top × its cover, the cards' fading share): a far skyline keeps
  // its forest's height, and the last cards sink into the blanket as it rises (not at the water: it grows in over the first 2–30 m above the lake, so a shore never stands as a wall); the
  // cover as a skyline's slant sees it (the from-above share c as 1 − (1 − c)^4)
  if (TU.canopy2.y > 0.5 && p.y > 0.0) {
    let dv = distance(F.cam.xyz, p);
    if (dv > TU.forest.x) {
      let c = canopyAt(p.xz);
      // (none from high in the air, the air canopy's weight: seen from above the rise is only bumps and walls of the 8 m grid under
      // the canopy's calm tone, and no skyline needs it)
      p.y += c.y * (1.0 - pow(1.0 - c.x, 4.0)) * canopyIn(p.xz) * (1.0 - forestNear(dv, airAt(p))) * ${CANOPY.lift.toFixed(3)} * smoothstep(2.0, 30.0, p.y) * (1.0 - airAt(p));
    }
  }
  var o: TV; o.pos = F.viewProj * vec4f(p, 1.0); o.world = p; o.gu = gdVertex(p); return o;
}
// M5b: the share of the ground the forest's cards still cover at distance d (v2/forest/lod.js coverNear)
const FLOOR = ${v3(ALBEDO.floor)}; const FLOOR_SHRUB = ${v3(ALBEDO.understory)};
const LAND_SKY = vec3f(${LAND_SKY.terrain.toFixed(3)}, ${LAND_SKY.forest.toFixed(3)}, ${LAND_SKY.desat.toFixed(3)});   // fix(v2) terrain shadow: the sky's share (render/sky.js)
const RELIEF_K = ${RELIEF.k}; const ROCK_LOOK = ${v3(ROCK_LOOK)};   // M5d: v1's granite relief gain; the rock's local look match
// aw: the air weight of the point (airAt): the reach falls from the ground's to the air's by it, the cull's own (forest/lod.js airReach)
fn forestNear(d: f32, aw: f32) -> f32 {
  let fade = TU.forest.y * pow(${AIR_CARDS.fade.toFixed(1)} / TU.forest.y, aw); let far = TU.forest.z * pow(${AIR_CARDS.far.toFixed(1)} / TU.forest.z, aw);
  let thin = min(TU.forest.x * pow(${AIR_CARDS.fade.toFixed(1)} / TU.forest.x, aw), fade);
  if (d >= far) { return 0.0; }
  let k = select(1.0, (thin / d) * (thin / d), d > thin);
  let c = min(1.0, k * min(TU.canopy2.z, 1.0 / sqrt(k)));   // T3: the cards' own wmax (was 2 fixed)
  return select(c, c * (1.0 - (d - fade) / (far - fade)), d > fade);
}
// air mode (TU.forest.w 2: the glider flies): the share of the view from above at a ground point, the cull's weight for a tree standing
// there (forest/lod.js airViewK: the sine of the angle under the eye, less where a typical tree's side stands tall); 0 on the boat
fn airAt(p: vec3f) -> f32 {
  if (TU.forest.w < 1.5) { return 0.0; }
  let d = max(distance(F.cam.xyz, p), 1.0); let sn = (F.cam.y - p.y) / d; let side = ${AIR_VIEW.hRef.toFixed(1)} * sqrt(max(0.0, 1.0 - min(1.0, sn * sn))) / d;
  return smoothstep(${AIR_VIEW.sin[0].toFixed(3)}, ${AIR_VIEW.sin[1].toFixed(3)}, sn) * (1.0 - smoothstep(${AIR_VIEW.side[0].toFixed(3)}, ${AIR_VIEW.side[1].toFixed(3)}, side) * (1.0 - smoothstep(${AIR_VIEW.top[0].toFixed(3)}, ${AIR_VIEW.top[1].toFixed(3)}, sn)));
}
// the sun's irradiance on a surface square to it at altitude (m above the lake) h, HDR scale; zero below the horizon
fn sunAt(h: f32, s: vec3f) -> vec3f {
  let r = Rg + F.sky.z + h * 0.001 - F.cam.y * 0.001;
  return lowSunLand(F.sky.x * transAt(r, s.y) * step(0.0, raySphere(vec3f(0.0, r, 0.0), s, Rg) * -1.0) * F.storm.y, s);   // × the storm cell's shade (1 fair): the land under the deck, as the water and the boat (v1's sunShade); the alpenglow at a low sun
}
@fragment fn fs(v: TV) -> @location(0) vec4f {
  let p = v.world; let h = p.y;
  let airW = airAt(p);   // air mode: the view from above here (the cull's weight for the trees here)
  // the ground's baked normal (the granite's lidar detail near), cavity and albedo (cover, slope, snow, beach, the bed:
  // BAKE_WGSL), from the finest level whose texel is at least a third of the pixel's footprint
  // the pixel's footprint (m). feat/v2-look-ponlai: near the eye it is taken across the view ray (dpdx's share square to the ray:
  // the same on every triangle) and stretched by the smooth baked normal's tilt, not by each triangle's own plane: a steep shore's
  // triangles each read their own footprint, and every threshold on it (the granite's joints and boulders, the photo's and the
  // detail's mips) switched per triangle, so a close face showed pale and dark triangles. Past 150–400 m the old footprint (no seam
  // reads there: the thresholds sit near)
  let dist = distance(p, F.cam.xyz);
  let Vf = (F.cam.xyz - p) / max(dist, 1e-3);
  let px = dpdx(p); let py = dpdy(p);
  let fpTri = max(length(px), length(py));
  let fpIso = max(length(px - Vf * dot(px, Vf)), length(py - Vf * dot(py, Vf)));
  let farFp = smoothstep(150.0, 400.0, dist);
  let m = terrainMaterial(p.x, p.z, mix(fpIso, fpTri, farFp) / 3.0);
  var n = normalize(m.n.xyz);
  var A = m.a.rgb * m.a.rgb;   // stored as its square root (rgba8: the dark canopy keeps fine steps)
  let fp = mix(fpIso / max(abs(dot(n, Vf)), 0.3), fpTri, farFp);
  let s = normalize(F.sun.xyz);
  let eSky = LIGHT.sky.rgb + nightLand();   // M5e: v1's night lift on the land
  // M5c: the terrain's sun shadow (render/shadow.js): the north walls and the island's lee at a low sun
  let nl = max(dot(n, s), 0.0);
  var col: vec3f;
  var farRock = 0.0;
  if (h < 0.0) {
    // the bed through the water column (render/bed.js): v1's clarity bed, its caustics, the refraction wobble and the
    // shelf's look; the sun's share takes the terrain's shadow (the island's lee on the shelf; one tap: the water blurs it)
    let V = normalize(F.cam.xyz - p);
    let transmission = 0.98 * mix(1.0, ${NIGHT.bedLight.toFixed(2)}, min(F.night.x, 1.0));   // Apply the night lift once, before splitting sky and direct light.
    col = bedRadiance(p, A, n, LIGHT.sun.rgb * transmission, eSky * transmission, s, V, fp, F.cam.w);
    // The last few centimetres of water reveal the same saturated sand
    // as the dry-side swash. Avoid a full shelf tint at zero path length.
    if (h > -1.2 && p.x > ${SH_BOX.x0.toFixed(1)} && p.x < ${SH_BOX.x1.toFixed(1)} &&
        p.z > ${SH_BOX.z0.toFixed(1)} && p.z < ${SH_BOX.z1.toFixed(1)}) {
      let ripple = vnoise(p.xz * 1.6);
      let grain = (vnoise(p.xz*8.3)-0.5) * (1.0-smoothstep(30.0,95.0,dist));
      let beach = vec3f(1.28,1.06,0.72) * 0.235 * (0.70 + grain*0.29);
      let incoming = sunLand(p,s) * nl * shadowAt(p,nl) + landSky(n, ${LAND_SKY.terrain.toFixed(3)}, ${LAND_SKY.desat.toFixed(3)});
      col = mix(beach * incoming / PI, col, smoothstep(0.0,0.69+0.42*ripple,-h));
    }
  } else {
    // M5c: the photo above the water's edge (its colour; the class steers the detail), then the detail's grain and normal
    var ph = photoAt(p.xz, fp);
    let steep = length(n.xz) / max(n.y, 1e-4);
    // Tahoe City's bank: the 2022 photo was flown at a low lake, and its bared lake bed (a pale olive-tan flat) lies on the game's dry
    // shore, where it read as a smeared pale lawn down to the water. The real bank: a strand of sand and cobble at the lake's edge,
    // dry earth and needles up to the town; a true lawn (the photo's strong green) stays
    { let inTc = step(${TC_TOWN[0].toFixed(1)}, p.x) * step(p.x, ${TC_TOWN[1].toFixed(1)}) * step(${TC_TOWN[2].toFixed(1)}, p.z) * step(p.z, ${TC_TOWN[3].toFixed(1)});
      if (inTc > 0.5 && h < 10.0) {
        let lawn = smoothstep(1.2, 1.4, ph.rgb.g / max(0.5 * (ph.rgb.r + ph.rgb.b), 1e-4)) * smoothstep(1.2, 2.2, h);
        let cob = 0.72 + 0.3 * vnoise(p.xz / 0.7) + 0.22 * vnoise(p.xz / 3.5);
        let strand = vec3f(0.30, 0.255, 0.19) * cob;
        let earth = vec3f(0.125, 0.098, 0.064) * (0.8 + 0.4 * vnoise(p.xz / 4.0));
        ph.rgb = mix(ph.rgb, mix(strand, earth, smoothstep(0.7, 1.9, h)), (1.0 - smoothstep(6.0, 10.0, h)) * (1.0 - lawn));
      } }
    let elev = h + TU.season2.w;
    // the summer snow (v2/terrain/snow.js): the day's line (TU.season.x: 3,000 m in July), north faces and the bake's
    // gullies lower (never under the line − 250 m), patchy, none past 1 − n.y ≈ 0.32–0.5 (the cliffs stay granite)
    var snow = snowCover(elev, n, m.n.w, p.xz, TU.season.x, fp);   // fp: the pixel's footprint: far, the snow's share of it
    // the air drape (air mode: render/ground.js loadDrape): where it has landed it carries the ground's colour, its crowns and their gaps
    // as flown; the air floor and the canopy's crowns stay off it (below), the detail's grain rides on it near the eye
    var dr = vec4f(0.0);
    if (M.grid.y > 0.5) { dr = drapeAt(p, px.xz, py.xz, n.y); }
    // From above the cirques the smooth elevation grid can bury whole
    // outcrops. Recover exposed rock from the surveyed air photo at the
    // melting edge. Keep complete cover in the bowls and the distant bake.
    let firn = dr.w * smoothstep(0.0,0.28,snow) * (1.0-smoothstep(3.5,11.0,fp));
    if (firn > 0.0) {
      let joint = vnoise3(p/vec3f(25.0,11.0,22.0));
      let talus = vnoise3(p/vec3f(6.0,3.6,5.0)) * (1.0-smoothstep(0.85,3.2,fp));
      let windward = smoothstep(0.14,0.7,steep) * (0.87 + 0.24*n.z);
      let rock = 1.0-smoothstep(0.025,0.275,dot(dr.rgb,vec3f(0.21,0.72,0.07)));
      let retreat = smoothstep(0.03,0.64,0.48*joint+0.26*talus+0.35*rock+0.39*windward-0.245*snow);
      snow *= 1.0-firn*retreat*(0.69+0.22*windward);
      n = normalize(n+firn*snow*vec3f(0.113*talus,0.033*joint,0.103*joint));
    }
    let dw = dr.w * smoothstep(-0.5, 0.15, h) * (1.0 - snow);
    let top = ph.w * smoothstep(-0.5, 0.15, h) * (1.0 - snow) * M.detail.y;
    // the forest share here: the bake's (the cover) or the photo's class where it has landed
    // the airfield's cleared ground: no forest share (its floor, its duff), the field's lawn below
    let fieldK = airfieldGrass(p.xz);
    var fshare = mix(m.a.a, ph.forest, top) * (1.0 - snow) * (1.0 - fieldK);
    // Homewood's and Diamond Peak's slopes (towns/format.js SKI_FOREST): a dense stand under the runs' cut (the paint below takes it
    // back on the runs); no cards stand there, so the canopy keeps the ground the cards' distance curve would hand them. skiF.x the
    // stand (the runs, the cards), skiF.y its tone and share (softer at a box among pale hills)
    ${stand.length ? `// the start's own far stand (towns/format.js START_STAND): the ski areas' tone, share, floor and granite, never their cards' cut
    let stW = startStand(p.xz, h);
    let skiF = vec2f(skiForest(p.xz).x, max(skiForest(p.xz).y, stW));` : 'let skiF = skiForest(p.xz);'}
    let fBase = fshare;
    let fBoost = max(fshare, ${SKI_FOREST.share.toFixed(2)} * (1.0 - snow));
    fshare = mix(fshare, fBoost, skiF.y);
    let fPre = fshare;
    // where the cards stand: none past the canopy grid's box once it is attached (the rules' region is the only place they scatter; a
    // far ridge past it showed the floor under trees that were never drawn, a bare grey slope with the clearings pale on it)
    let cIn = canopyIn(p.xz);
    let cardsHere = (1.0 - skiF.x * (1.0 - cIn)) * mix(1.0, cIn, TU.canopy2.y);
    A = mix(A, ph.rgb, top);
    A = mix(A, ${v3(ALBEDO.snow)}, snow);
    townsPaint(p, n, fp, min(length(px), length(py)), skiF.y, &A, &fshare);   // 10a: v1's ski runs and Hwy 89's asphalt and cut over the photo (render/towns.js)
    // the stand's granite: outcrops on the ridges (the bake's cavity toward +1), in patches, off the runs; the canopy below
    // leaves them open
    var skiRock = 0.0;
    if (skiF.y > 0.0) {
      // the ground between the crowns: needle duff and the understory in the stand's shade, not the photo's sunlit brush
      A = mix(A, ${v3(SKI_FOREST.floor)} * (0.8 + 0.4 * vnoise(p.xz / 17.0)), skiF.y * (1.0 - twRun) * (1.0 - snow));
      skiRock = skiF.y * (1.0 - twRun) * smoothstep(${SKI_FOREST.rock.ridge.toFixed(2)}, ${(SKI_FOREST.rock.ridge + 0.35).toFixed(2)}, m.n.w + 0.4 * (vnoise(p.xz / 110.0) - 0.5))
        * smoothstep(${(1 - SKI_FOREST.rock.share).toFixed(2)}, ${(1.2 - SKI_FOREST.rock.share).toFixed(2)}, vnoise(p.xz / 240.0 + vec2f(3.7, 8.1)));
      A = mix(A, ${v3(ALBEDO.rock)} * (0.75 + 0.45 * vnoise(p.xz / 31.0)), skiRock);
      fshare *= 1.0 - skiRock;
    }
${ground ? `    // the start's own ground (forest/variety.js outcrop): the outcrops granite, the same patches the scatter leaves without trees; off
    // the runs, the snow and the low shore; gCut takes the far canopy off them
    var gCut = 1.0;
    var fPreG = fshare;   // the share before the outcrops' cut (the far canopy keeps some of it over them)
    {
      let gOff = (1.0 - twRun) * (1.0 - twPaved) * (1.0 - snow) * smoothstep(12.0, 30.0, h);
      if (gOff > 0.0) {
        // the forest's share from the cover, as the scatter places its trees (the photo reads these slopes' canopy as pale open
        // ground, so the hills showed cards on a pale floor): the floor between the crowns needle duff in their shade
        let fC = max(fshare, m.a.a * gOff);
        if (fC > fshare) { A = mix(A, ${v3(SKI_FOREST.floor)} * (0.8 + 0.4 * vnoise(p.xz / 17.0)), fC - fshare); fshare = fC; }
        fPreG = fshare;
        // past a kilometre (where the cards' trees have thinned to specks) an outcrop breaks up: brush, boulders and the odd tree
        // through it (a 30 m noise takes up to half of it), its rock greyer and in its own shade, more brush in its cracks, so a far
        // face shows broken rock, not a solid pale shape with hard edges (a camouflage from a wing)
        let gFar = smoothstep(${GROUND_FAR.a.toFixed(1)}, ${GROUND_FAR.b.toFixed(1)}, dist);
        let gBreak = mix(1.0, ${(1 - GROUND_FAR.breakup).toFixed(2)} + ${GROUND_FAR.breakup.toFixed(2)} * smoothstep(0.3, 0.7, vnoise(p.xz / 30.0 + vec2f(6.1, 3.9)) * 0.7 + vnoise(p.xz / 9.0 + vec2f(1.3, 8.7)) * 0.3), gFar);
        let gO = vOutcrop(p.x, p.z, h, steep) * gOff * gBreak;
        if (gO > 0.0) {
          // the granite in slabs and boulders, weathered buff-grey, with straw grass and manzanita in its cracks (a finer noise breaks
          // the patch; far, more of the shrub)
          let mead = mix(mix(vec3f(0.12, 0.108, 0.068), vec3f(0.062, 0.076, 0.036), smoothstep(0.25, 0.6, vnoise(p.xz / 41.0))), vec3f(0.062, 0.076, 0.036), ${GROUND_FAR.brush.toFixed(2)} * gFar) * (0.8 + 0.4 * vnoise(p.xz / 9.0 + vec2f(3.3, 7.1)));
          let gR = 0.3 + 0.7 * smoothstep(0.35, 0.65, vnoise(p.xz / 13.0 + vec2f(8.1, 2.7)) * 0.7 + vnoise(p.xz / 4.0) * 0.3);
          // (lichen and desert varnish grey it, the boulders' own shade darkens its mean once a pixel spans them)
          A = mix(A, mix(mead, ${v3(ALBEDO.rock)} * vec3f(0.66, 0.65, 0.62) * (0.6 + 0.5 * vnoise(p.xz / 23.0)) * mix(1.0, 0.8, smoothstep(1.0, 4.0, fp)) * mix(1.0, ${GROUND_FAR.rock.toFixed(2)}, gFar), gR), gO); fshare *= 1.0 - gO;
          gCut = 1.0 - gO;
        }
      }
    }
` : ''}    // the share without the stand and with all of it (the runs' and the rocks' cuts kept), for the canopy's blend below
    fshare *= 1.0 - fieldK;
    let fCut = fshare / max(fPre, 1e-4);
    // M5b: where the forest's cards stand (render/forest.js), the ground between them is the forest floor; the canopy's
    // far colour returns as the cards thin with distance (v2/forest/lod.js coverNear: the same curve). The floor replaces the
    // photo's colour there (an offset onto the photo's dark crowns left a grey-green slate); the crowns' shade is the light's
    // (floorSh below)
    // the floor: duff and decomposed granite with shrub clumps a few metres across, thicker and thinner over about 30 m; once a
    // pixel spans a clump, their mean (no shimmer, and no soft blobs tens of metres across: a camouflage from the air)
    let shrubN = vnoise(p.xz / 2.5 + vec2f(4.3, 1.7)) * 0.65 + vnoise(p.xz / 31.0 + vec2f(9.1, 5.3)) * 0.35;
    let shrubK = mix(0.5, smoothstep(0.42, 0.58, shrubN), 1.0 - smoothstep(0.8, 2.5, fp));
    let fl = mix(FLOOR, FLOOR_SHRUB, shrubK) * (0.9 + 0.2 * vnoise(p.xz / 1.3));
    // under the cards, once a pixel spans several crowns and their gaps (FLOOR_PHOTO), the aerial photo's colour where it has landed:
    // the closed stand the camera saw, its shade and the ground between, so a wooded ridge seen from a wing reads as forest, not as
    // specks on a grey floor (the open ground below keeps the understory)
    let flCards = mix(fl, ph.rgb, top * smoothstep(${FLOOR_PHOTO.a.toFixed(1)}, ${FLOOR_PHOTO.b.toFixed(1)}, fp));
    // (from high in the air the canopy surface stands for the forest past the cards, forest/lod.js airReach: the floor there is its own)
    if (TU.forest.w > 0.5) { A = mix(A, flCards, fshare * max(forestNear(dist, airW), airW) * cardsHere); }
    // the open ground between the stands (the photo's bare and brush classes on a slope the cover calls wooded: decomposed-granite
    // sand under manzanita and huckleberry oak) takes the same understory, a share of the photo's own light and dark kept: de-lit from
    // above at noon it read as pale blotches tens of metres across seen from a wing, a camouflage like old snow, not a hillside. The
    // cliffs and the granite the cover calls rock keep the photo
    var openW = 0.0;
    {
      openW = (1.0 - fshare) * ${FLOOR_OPEN.toFixed(2)} * smoothstep(0.2, 0.5, m.a.a) * (1.0 - smoothstep(0.45, 0.8, steep)) * (1.0 - snow) * smoothstep(12.0, 30.0, h);
      A = mix(A, fl * mix(vec3f(1.0), clamp(A / max(fl, vec3f(1e-4)), vec3f(0.7), vec3f(1.6)), 0.35), openW);
    }
    // air mode's canopy map here (render/canopyMap.js): its weight and its shade and shadow, read once for the floor and its light
    var cmW = 0.0; var cm = vec2f(0.0);
    if (TU.cmap2.x > 0.5) { cmW = cmapIn(p.xz); if (cmW > 0.0) { cm = cmapAt(p.xz, fp, s.xz); } }
    // air mode's floor (render/airFloor.js), inside the canopy map's window: under the stand the duff, the manzanita, the boulders and
    // the fallen logs; in the clearings the dry meadow with its bare patches and a path
    if (cmW > 0.0 && TU.cmap3.w > 0.5 && dw < 0.999) {
      let aw = cmW * (1.0 - snow) * (1.0 - twPaved) * smoothstep(12.0, 30.0, h);
      if (aw > 0.0) {
        // under the stand where the trees really stand (the canopy grid's cover of the drawn trees) or the cover calls it forest (no
        // photo's crown colour left on the floor between the cards), a meadow in its gaps where the ground is open (the open ground's
        // understory weight); once a pixel spans several crowns (FLOOR_PHOTO), the photo's closed stand again, as off the map
        // the crowns' share of the ground round here (the canopy grid's cover of the drawn trees, read once for this and the stand's
        // floor below): the ground between them lies in the stand's shade, never a pale tan floor
        let cg = canopyAt(p.xz).x * canopyIn(p.xz);
        let scStand = smoothstep(${AIR_FLOOR.stand[0].toFixed(2)}, ${AIR_FLOOR.stand[1].toFixed(2)}, cg);
        // and the pool under a single tree in the open: the map's own shade at the pixel, so a lone crown's ground is duff too
        let sc = max(scStand, ${AIR_FLOOR.pool.toFixed(2)} * smoothstep(${AIR_FLOOR.poolAt[0].toFixed(2)}, ${AIR_FLOOR.poolAt[1].toFixed(2)}, cm.x));
        let under = max(max(smoothstep(0.05, 0.3, cg), smoothstep(0.3, 0.8, fshare)), sc);
        let wD = under * aw * (1.0 - top * smoothstep(${FLOOR_PHOTO.a.toFixed(1)}, ${FLOOR_PHOTO.b.toFixed(1)}, fp));
        let wM = saturate(openW / ${FLOOR_OPEN.toFixed(2)}) * (1.0 - under) * aw;
        // in the stand the gaps between the crowns hold the understory and the lower crowns, canopy green, more of it as a pixel
        // spans more of the stand (AIR_FLOOR.under): no pale speckle between the cards from high up, and no duff worked out there
        let uw = sc * aw * mix(${AIR_FLOOR.under.w[0].toFixed(2)}, ${AIR_FLOOR.under.w[1].toFixed(2)}, smoothstep(${AIR_FLOOR.under.fp[0].toFixed(2)}, ${AIR_FLOOR.under.fp[1].toFixed(2)}, fp));
        if (wD * (1.0 - uw) > 0.02) { A = mix(A, airDuff(p.xz, fp, cm.x, s.xz), wD); }
        A *= 1.0 - ${(1 - AIR_FLOOR.standDark).toFixed(2)} * sc * aw;
        A = mix(A, ${v3(AIR_FLOOR.under.c)} * (0.8 + 0.4 * vnoise(p.xz / 9.0)), uw);
        if (wM > 0.01) { A = mix(A, airMeadow(p.xz, fp), wM); }
      }
    }
    // the detail layers' weights (v1's rules, from what the pixel knows): cliffs and the photo's bare rock → granite;
    // gentle bare ground → decomposed granite; the forest's floor → duff; low gentle ground at the water → sand; brush
    // on gentle ground → grass; the season's snow
    let cliff = smoothstep(0.2, 0.36, steep);
    // Commons Beach, Tahoe City (OSM's beach polygon's box, the sand up to about 3 m over the lake: 20-35 m of it in the 2022 aerial;
    // the lidar's gentle rise there would leave only the 1.8 m band)
    let commons = step(-3590.0, p.x) * step(p.x, -3385.0) * step(-24100.0, p.z) * step(p.z, -23860.0) * (1.0 - smoothstep(2.6, 3.6, h)) * (1.0 - smoothstep(0.10, 0.2, steep));
    let beach = max((1.0 - smoothstep(0.06, 0.16, steep)) * (1.0 - smoothstep(0.8, 1.8, h)), commons);
    let bare = mix(1.0 - fshare, ph.bare, top) * (1.0 - twRun);   // a ski run (towns/wgsl.js) is meadow, not bare rock
    // the low flat shore (a beach, a lawn, a lot within ~12 m of the lake and under ~7°): the photo's "bare" there is decomposed-
    // granite sand, dirt or gravel, not rock: no granite slabs, relief or the rock's pale lichen lift (it read as frost on the shore)
    // and the beach's bank at the water's edge (under ~3 m, short of a true cliff: the lidar makes a 1 m sand step steep), where
    // the photo is light (a granite boulder at the water reads darker and keeps its look)
    let phL = dot(ph.rgb, vec3f(0.2126, 0.7152, 0.0722));
    let bank = (1.0 - smoothstep(2.0, 4.0, h)) * (1.0 - smoothstep(0.9, 1.4, steep)) * smoothstep(0.16, 0.26, phL) * top;
    let lowFlat = max((1.0 - smoothstep(0.12, 0.3, steep)) * (1.0 - smoothstep(12.0, 30.0, h)) * (1.0 - cliff), bank);
    let cliffS = cliff * (1.0 - lowFlat);
    let tcTown = step(${TC_TOWN[0].toFixed(1)}, p.x) * step(p.x, ${TC_TOWN[1].toFixed(1)}) * step(${TC_TOWN[2].toFixed(1)}, p.z) * step(p.z, ${TC_TOWN[3].toFixed(1)});
    var det = Detail(vec3f(1.0), vec2f(0.0), 0.0);
    if (M.detail.x >= 0.5 && dist <= 700.0) {
      let slabs = smoothstep(-0.1, 0.6, vnoise(p.xz / 90.0) * 2.0 - 1.0 + (vnoise(p.xz / 4.0) * 2.0 - 1.0) * 0.35);
      let brush = max(1.0 - fshare - bare, 0.0);
      let openFlat = (1.0 - smoothstep(0.05, 0.16, steep));
      // the town's ground under the pines (render/buildings.js yards, the canopy rule below): the forest floor's own detail, needles and
      // cones and grit, not a flat brown (the photo's dark green on the south shore's low ground)
      let ph0 = ph.rgb; let phGr = smoothstep(1.1, 1.18, ph0.g / max(0.5 * (ph0.r + ph0.b), 1e-4)); let phG = phGr * (1.0 - smoothstep(0.06, 0.12, phL));
      let canopy0 = phG * lowFlat * max(step(${SOUTH_BOX[0].toFixed(1)}, p.x) * step(p.x, ${SOUTH_BOX[1].toFixed(1)}) * step(${SOUTH_BOX[2].toFixed(1)}, p.z) * step(p.z, ${SOUTH_BOX[3].toFixed(1)}), tcTown) * top;
      var wts = array<f32, 6>(max(cliffS, bare * slabs * 0.9 * (1.0 - lowFlat)), (bare * (1.0 - slabs * (1.0 - lowFlat)) + brush * 0.6 + 0.05) * (1.0 - canopy0), max(fshare * (1.0 - cliff), canopy0 * 1.2), max(beach, bank * (1.0 - phGr)), brush * openFlat * 0.8 * (1.0 - canopy0) * (1.0 - 0.7 * phGr * lowFlat), snow * 2.0);
      det = detailAt(p, n, fp, dist, wts);
    }
    let grainK = pow(det.grain, vec3f(det.w * (1.0 - 0.7 * twPaved)));
    A *= grainK;   // (the ground's grain faint on paving)
    n = normalize(n + vec3f(det.n.x, 0.0, -det.n.y) * (0.9 * det.w * (1.0 - smoothstep(150.0, 350.0, dist)) * (1.0 - 0.75 * lowFlat)));   // sand and lawn: soft, no grazing glint
    // M5d: v1's granite relief (terrain-mesh.js normalNode): within 500 m a 3-D noise's gradient bends the normal on
    // rock (flatter along y: the joints of sheeted granite), so the island's knob and the walls read as broken, jointed
    // stone, not a smooth skin (the 1 m lidar holds the shape, not the ledges); a branch: forest and far ground skip it
    let rockW = max(cliffS, bare * (1.0 - lowFlat));
    // air mode: the open ground between the stands is a forest floor, never a pale even tan: duff darker than the photo's sand, in patches
    // of 3 to 12 m (dark duff and manzanita against paler gravel), their grain at 1 m; the mean holds as a pixel spans them
    if (cmW > 0.0 && TU.cmap3.w > 0.5 && dw < 0.999) {
      let og = cmW * (1.0 - snow) * smoothstep(12.0, 30.0, h) * (1.0 - smoothstep(0.6, 1.0, steep)) * (1.0 - beach) * (1.0 - lowFlat) * ${AIR_FLOOR.open.dark.toFixed(2)};
      if (og > 0.0) {
        let mot = vnoise(p.xz / 11.0 + vec2f(3.3, 8.1)) * 0.5 + vnoise(p.xz / 3.4 + vec2f(5.7, 1.9)) * 0.35 + vnoise(p.xz / 1.1 + vec2f(2.2, 6.4)) * 0.15;
        let pt = mix(smoothstep(${AIR_FLOOR.open.patch[0].toFixed(2)}, ${AIR_FLOOR.open.patch[1].toFixed(2)}, mot), 0.5, smoothstep(6.0, 16.0, fp));
        A = mix(A, A * ${v3(AIR_FLOOR.open.tint)} * mix(${AIR_FLOOR.open.low.toFixed(2)}, ${AIR_FLOOR.open.high.toFixed(2)}, pt), og);
      }
    }
    // the low flat shore's grade (the photo is shot from above at noon, its sand and lawns pale): warm, darker decomposed-granite
    // sand (tan to beige), richer lawn green, the same on every shore of the lake (checked against the bay's NAIP: beach 178,167,141)
    let lum = dot(A, vec3f(0.2126, 0.7152, 0.0722));
    let green = smoothstep(1.1, 1.18, A.g / max(0.5 * (A.r + A.b), 1e-4));
    // sand: the photo's hue dropped (it carries the shade's green-grey) for a decomposed-granite tan; lawn: its own green, richer
    var shoreA = mix(vec3f(lum) * vec3f(1.12, 1.0, 0.8) * 0.82, mix(vec3f(lum) * vec3f(0.62, 0.92, 0.45), A, 0.35), green);   // lawn: a summer green from the photo's brightness, a little of its own hue
    // a dark green in the photo on the low shore is the pines' canopy seen from above (Lakeside Park's cabins stand under Jeffrey
    // pines: NAIP 2022 shows lawns only as bright, smooth patches), not a lawn: the ground under it is needle duff, sand and grit
    // (the south shore's built ground only, the buildings' south box: elsewhere the low shore keeps its approved look)
    let southBox = max(step(${SOUTH_BOX[0].toFixed(1)}, p.x) * step(p.x, ${SOUTH_BOX[1].toFixed(1)}) * step(${SOUTH_BOX[2].toFixed(1)}, p.z) * step(p.z, ${SOUTH_BOX[3].toFixed(1)}), tcTown);   // (and Tahoe City's)
    let canopy = green * (1.0 - smoothstep(0.06, 0.12, lum)) * southBox * (1.0 - fieldK);
    shoreA = mix(shoreA, vec3f(0.112, 0.090, 0.064) * (0.8 + 0.5 * vnoise(p.xz / 7.0)) * mix(0.85, 1.1, smoothstep(0.02, 0.08, lum)), canopy);
    // the lawns (the lawn by the basin read streaky, a game's): a mown green of its own, not the photo's
    // grain (the detail layer's streaks and the photo's smear rode in on lum), uneven at 1 to 5 m, dry straw patches at about
    // 10 m, worn ground in spots, needle litter where the trees stand; a little of the photo's own light and dark kept (paths,
    // shade); the sand's soft edge is lowFlat's blend
    // the lawn east of Lakeside Marina's basin (its plan's east wall to the office: tools/v2-harbour-bake.mjs LAKESIDE): the photo
    // there carries the real basin's white boats and its concrete, smeared up the game's bank; it is the lawn NAIP shows
    let marinaLawn = step(12893.0, p.x) * step(p.x, 12937.0) * step(-541.0, p.z) * step(p.z, -478.0) * (1.0 - smoothstep(3.5, 5.0, h));
    let lawnW = max(max(green * (1.0 - canopy) * (1.0 - beach), marinaLawn), fieldK * (1.0 - beach));   // (the lawn's bank at the basin's wall is lawn too, not the beach's bank)
    if (lawnW > 0.01) {
      let m1 = vnoise(p.xz / 4.5); let m2 = vnoise(p.xz / 1.6 + vec2f(13.0, 7.0)); let m3 = vnoise(p.xz / 11.0 + vec2f(3.0, 21.0));
      var lc = vec3f(0.084, 0.122, 0.048) * (0.72 + 0.4 * m1 + 0.16 * m2);   // (a late-summer mown green, never a lime)
      // the sprinklers' zones (20-40 m: a heads' throw greener, its rim and the lawn's corners drier and yellower) and the mower's
      // passes (1 m stripes, light and dark as the blades lie toward or away from the eye; faded once a pixel spans a pass)
      let zone = vnoise(p.xz / 27.0 + vec2f(9.0, 31.0));
      lc = mix(lc * vec3f(1.08, 0.94, 0.8), lc * vec3f(0.92, 1.06, 0.95), smoothstep(0.3, 0.75, zone));
      let mow = dot(p.xz, vec2f(0.8, 0.6)); let mowK = 1.0 - smoothstep(0.4, 1.2, fwidth(mow));
      lc *= 1.0 + 0.07 * mowK * sign(sin(mow * 3.1416)) * smoothstep(0.0, 0.3, abs(sin(mow * 3.1416)));
      lc = mix(lc, vec3f(0.165, 0.145, 0.078), smoothstep(0.6, 0.85, m3) * 0.7);
      lc = mix(lc, vec3f(0.145, 0.125, 0.095), smoothstep(0.72, 0.92, vnoise(p.xz / 3.0 + vec2f(41.0, 2.0))) * 0.5);
      lc = mix(lc, vec3f(0.105, 0.082, 0.058), saturate(fshare * 1.2) * 0.85);
      lc *= mix(1.0, clamp(phL / 0.16, 0.75, 1.25), 0.3);
      shoreA = mix(shoreA, lc, lawnW);
    }
    let shoreCap = min(1.0, pow(0.26 / max(lum, 1e-4), 0.75));   // the photo's blown-out sand and concrete at the edge brought down to a sunlit sand's
    A = mix(A, shoreA * shoreCap, max(max(lowFlat * top, marinaLawn), fieldK) * (1.0 - snow) * (1.0 - twPaved));   // (a town's paving keeps its own paint)
    A *= mix(vec3f(1.0), vec3f(0.92, 0.88, 0.82), max(beach, bank) * (1.0 - snow) * (1.0 - lawnW) * (1.0 - twPaved));   // the sand at the water's edge: the photo's palest band, warmed and darkened
    // the beach up close (within 250 m): wind ripples in the sand (a warped field, filtered to nothing as they shrink), trampled and
    // damp patches, pebbles; at every distance the band the lake's lap keeps wet (to about 0.3 m over the water, its top ragged)
    // darker and glossy (to about 0.4 to 0.6 m: the swash), a thin line of drift along its top
    let sandAll = max(beach, bank) * (1.0 - snow) * top * (1.0 - lawnW);   // (no ripples or swash on a lawn: they read as streaks)
    var wetK = 0.0;
    if (sandAll > 0.01) {
      let sandW = sandAll * (1.0 - smoothstep(150.0, 250.0, dist));
      if (sandW > 0.01) {
        // the crests run roughly parallel and wander: the warp's slope stays well under 1 and the phase noise under the crests' own
        // rate, so no crest closes on itself (a warp of 9 m over 7 m and a noise of 2 cycles a metre drew rings like a contour map)
        let wq = p.xz + vec2f(vnoise(p.xz * 0.05), vnoise(p.xz * 0.05 + vec2f(7.0, 3.0))) * 6.0 + vec2f(vnoise(p.xz * 0.9), vnoise(p.xz * 0.9 + vec2f(2.0, 9.0))) * 0.15;
        let rd = vec2f(0.8, 0.6);
        let ph2 = dot(wq, rd) / 0.32 + vnoise(p.xz * 0.35) * 0.5;
        let rk = 1.0 - smoothstep(0.3, 0.8, fwidth(ph2));
        let amp = rk * sandW * smoothstep(0.35, 0.75, vnoise(p.xz * 0.12 + vec2f(11.0, 5.0)));   // in patches, the trampled ground between them smooth
        n = normalize(n + vec3f(rd.x, 0.0, rd.y) * cos(ph2 * 6.2832) * 0.08 * amp);
        A *= 1.0 + 0.06 * sin(ph2 * 6.2832) * amp;
        let patchy = vnoise(p.xz * 0.35) * 0.6 + vnoise(p.xz * 1.7) * 0.4;
        A *= mix(1.0, 0.8 + 0.32 * patchy, sandW);
        A *= 1.0 - 0.25 * smoothstep(0.82, 0.92, vnoise(p.xz * 9.0)) * sandW * (1.0 - smoothstep(25.0, 60.0, dist));   // pebbles and cones, near only (they alias to speckle further)
      }
      let wetTop = 0.4 + 0.2 * vnoise(p.xz * 0.45);
      wetK = (1.0 - smoothstep(wetTop - 0.1, wetTop, h)) * sandAll;
      A *= mix(1.0, 0.56, wetK);
      A *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.035, abs(h - wetTop - 0.02))) * sandAll * (1.0 - smoothstep(80.0, 200.0, dist));
    }
    // the objects bar: the relief's metre lumps on gentle ground, and on ground the forest covers, read under a low raking sun as a hard
    // camouflage dapple (Fannette's wooded top, the slopes near the eye); the jointed relief stays on the faces (steep), at an eighth on
    // gentle bare rock, and fades out under the trees (the floor there is needles over the stone)
    let relief = rockW * (1.0 - smoothstep(150.0, 500.0, dist)) * mix(0.12, 0.45, smoothstep(0.45, 0.9, steep)) * (1.0 - 0.85 * smoothstep(0.3, 0.7, fshare));   // (0.45 on a face: at the full gain the lumps' terminator read as dapple there too)
    if (relief > 0.02) {
      let q = p * vec3f(0.55, 0.9, 0.55); let e = 0.06; let f0 = reliefF(q);
      let g = vec3f(reliefF(q + vec3f(e, 0.0, 0.0)) - f0, reliefF(q + vec3f(0.0, e, 0.0)) - f0, reliefF(q + vec3f(0.0, 0.0, e)) - f0) / e;
      n = normalize(n - (g - n * dot(g, n)) * (relief * RELIEF_K));
    }
    // M5d: the rock's look under v2's light (a local material match, as the sail cloth's CLOTH_AMB): v1's AgX tone map
    // shows the island's granite as a pale, cool lichen grey where v2's ACES fit left the same photo texels darker,
    // redder and more saturated; the photo's bare rock is lifted toward v1's samples (ROCK_LOOK), nothing else: not the open ground
    // the understory took (openW), nor a start's outcrops (gCut: their own granite), and only on a granite face (ROCK_LIFT_FACE) or a
    // gentler one high on the peaks (ROCK_LIFT_HIGH): the photo's bare texels on gentler, lower ground are decomposed-granite soil, dry
    // brush and talus, and lifted they read from a wing as blue-white patches of old snow on every slope (Heavenly's, the Carson Range's)
    let rockFace = max(smoothstep(${ROCK_LIFT_FACE[0].toFixed(2)}, ${ROCK_LIFT_FACE[1].toFixed(2)}, steep),
      smoothstep(${ROCK_LIFT_HIGH.slope[0].toFixed(2)}, ${ROCK_LIFT_HIGH.slope[1].toFixed(2)}, steep) * smoothstep(${ROCK_LIFT_HIGH.h[0].toFixed(1)}, ${ROCK_LIFT_HIGH.h[1].toFixed(1)}, h));
    let rockLift = rockW * rockFace;
    // Once individual slabs fall below a pixel, retain the diffuse value
    // of distant granite without restoring grazing-angle specular spikes.
    let stone = ROCK_LOOK * mix(vec3f(1.0), vec3f(1.14, 1.08, 1.07), smoothstep(500.0, 1800.0, dist));
    A *= mix(vec3f(1.0), stone, rockLift * top * (1.0 - openW)${ground ? ' * gCut' : ''});
    // Sand Harbor's ground (its level's box only): decomposed granite between the Jeffrey pines, a warm tan-grey under the photo's
    // light and dark, never the cool lichen lift above (on its open slopes, read 200 m to 2 km off, that lift read as snow)
    let shBox = step(${SH_BOX.x0.toFixed(1)}, p.x) * step(p.x, ${SH_BOX.x1.toFixed(1)}) * step(${SH_BOX.z0.toFixed(1)}, p.z) * step(p.z, ${SH_BOX.z1.toFixed(1)});
    if (shBox > 0.5) {
      let lumG = dot(A, vec3f(0.2126, 0.7152, 0.0722));
      let duff = vec3f(lumG) * vec3f(1.16, 0.98, 0.74) * 0.62;   // needle duff under the pines, a darker warm brown
      A = mix(A, mix(vec3f(lumG) * vec3f(1.14, 1.0, 0.78) * 0.72, duff, smoothstep(0.3, 0.7, fshare) * 0.75), (1.0 - lowFlat) * (1.0 - snow) * top * 0.9);
      // its beaches: coarse pale-gold granite sand (the park's photos), not the shore's grey-tan; under the pines the duff
      let sandGold = max(vec3f(lumG), vec3f(0.2)) * vec3f(1.52, 1.38, 1.08);   // (near white in the sun: a floor under the photo's tree shade)
      A = mix(A, mix(sandGold, duff, smoothstep(0.45, 0.85, fshare) * 0.6), lowFlat * (1.0 - snow) * top * 0.85);
    }
    // Zephyr Cove's beach (ZC_BEACH): the photo's bright flat ground under 7 m over the lake is the cove's coarse warm-tan granite sand
    // (the public photos from the pier), not the grey the de-lit photo leaves; the photo's own light and dark kept
    if (p.x > ${ZC_BEACH.x0.toFixed(1)} && p.x < ${ZC_BEACH.x1.toFixed(1)} && p.z > ${ZC_BEACH.z0.toFixed(1)} && p.z < ${ZC_BEACH.z1.toFixed(1)}) {
      let lumZ = dot(A, vec3f(0.2126, 0.7152, 0.0722));
      // the beach face itself (under 5 m over the lake) is open sand: the photo's tree shadows baked there (grey smears from the water)
      // and its washed-out patches are held to the sand's own value; the game's trees throw their own
      let face = 1.0 - smoothstep(4.6, 6.2, h);
      let lumS = mix(lumZ, clamp(lumZ, 0.2, 0.29), face);
      let sandW = max(smoothstep(0.06, 0.14, lumZ), face) * (1.0 - smoothstep(5.5, 7.5, h)) * (1.0 - smoothstep(mix(0.12, 0.3, face), mix(0.25, 0.5, face), steep)) * (1.0 - snow) * top;
      // Damp beach fringe with a broken line of mineral grains.
      let fleck = vnoise(p.xz * 8.3);
      let swash = 1.0 - smoothstep(0.16,0.56,h + (vnoise(p.xz * 1.6)-0.5)*0.3);
      let grains = (fleck - 0.5) * (1.0 - smoothstep(30.0,95.0,distance(p,F.cam.xyz)));
      let sandTint = vec3f(1.28,1.06,0.72) * (1.12 + grains*0.29 - 0.42*swash);
      A = mix(A, vec3f(lumS) * sandTint, sandW * 0.9);
    }
    // the meadows (render/meadow.js): the cover's grass and herbaceous wetland (the bake's share) and the ski runs (a summer meadow);
    // never the forest's floor, the cliffs, the snow, the sand, a lawn the cover does not call grass or a grey ground (rock, a road: the colour's warmth against its
    // blue gates it). (The photo's open ground between the pines is duff and sand, not grass: it stays out)
    {
      let lumM = dot(A, vec3f(0.2126, 0.7152, 0.0722));
      let warm = smoothstep(0.2, 0.32, (0.5 * (A.r + A.g) - A.b) / max(lumM, 1e-4));
      let mdw = max(m.g, twRun * ${MEADOW_RUN.toFixed(2)}) * warm * saturate(1.0 - 1.5 * fshare) * (1.0 - cliff) * (1.0 - snow)
        * (1.0 - max(beach, bank)) * (1.0 - lawnW * (1.0 - m.g)) * smoothstep(0.3, 1.0, h);   // (a marsh a metre over the lake is the
      // cover's meadow, not a lawn: the low shore's lawn rule took its green)
      meadowGround(p, Vf, fp, dist, mdw, m.n.w, TU.season2.x, s, &A);
    }
    // Fannette Island's granite (ISLE_GRANITE_WGSL: the boulders, cracks, lichen and shrubs; the colours alone on a phone)
    // Cooler snow on sheltered northern faces. Fade the grain before the distant bake.
    if (snow > 0.01 && fp < 30.) {
      let frost = .78 + .20 * vnoise(p.xz*.039) + .07 * vnoise(p.xz*.131);
      let lee = smoothstep(-.03,.23, -n.z + .18*m.n.w);
      A *= mix(vec3f(1.), frost * mix(vec3f(.99,1.,1.),vec3f(.78,.88,1.02),lee), snow*(1.-smoothstep(4.,30.,fp)));
    }
    isleGranite(p, steep, dist, fp, snow, &A, &n);
    // feat/v2-look-ponlai: the close rock (render/rockDetail.js): steep faces and bare rock inside 40 m, half on the green (the brush
    // on a face is rooted in the rock), none on the beach or the snow; an empty function where rockDetail is off
    let rockK = max(smoothstep(0.45, 0.9, steep), rockW) * (1.0 - max(beach, lowFlat)) * (1.0 - snow) * mix(1.0, 0.5, smoothstep(1.06, 1.3, A.g / max(0.5 * (A.r + A.b), 1e-4)));
    rockDetail(p, dist, fp, rockK, &A, &n);
    { // the glider's gusts pressing the grass (render/gustDraw.js): the meadows, the lawns and the open grassy ground, by the colour's green (as
      // FableFlight's farm rule reads its crops), off the forest, the cliffs and the snow
      let gsum = A.r + A.g + A.b + 0.02;
      A *= gdGround(p, v.gu, smoothstep(0.03, 0.1, (2.0 * A.g - A.r - A.b) / gsum) * (1.0 - fshare) * (1.0 - cliff) * (1.0 - snow)); }
    // the air drape over all of the above: the photo's colour (its crowns, the gaps between, the roads and roofs as flown), the detail's grain near the eye
    let grainD = mix(grainK, vec3f(1.0), smoothstep(0.42, 0.62, steep) * smoothstep(${DRAPE_RELIGHT.weave[0].toFixed(2)}, ${DRAPE_RELIGHT.weave[1].toFixed(2)}, fp));   // (no weave on a steep face: DRAPE_RELIGHT)
    A = mix(A, dr.rgb * ${DRAPE.albedo.toFixed(3)} * grainD, dw);
    // The airborne survey predates the club. Keep its pavement visible across drape tiers.
    if (fieldK > 0.0 && snow < 0.5) {
      // Dry patches between pavement and meadow, beneath the runway markings.
      let dry = .68*vnoise(p.xz/120.) + .32*vnoise(p.xz/39.);
      A *= mix(vec3f(1.), mix(vec3f(.81,.91,.86),vec3f(1.17,1.05,.94),dry), fieldK);
      let fieldFootprint = min(length(px), length(py));
      fieldRunway(p.xz, fieldFootprint, &A);
      clubPaving(p.xz, fieldFootprint, &A);
    }
    // From altitude the drape can hide all slope detail. Preserve the
    // surveyed albedo and use two world scales for jointed granite. Work
    // in 3D so the strata continue around steep faces. Fade before aliasing.
    if (F.skyNoon.y > 0.5 && dw > 0.0) {
      // Steep wooded slopes can have very little procedural tree cover.
      // Keep rock normals off the dark crowns already present in the drape.
      let exposed = smoothstep(0.035, 0.11, dot(A, vec3f(0.2126, 0.7152, 0.0722)));
      // Overlap the close rock fade. The air photo otherwise flattens
      // the face between the last detailed stones and distant strata.
      let ridge = smoothstep(26.0, 88.0, dist);
      let substrate = dw * exposed * max(rockFace * rockW, smoothstep(0.32, 0.68, steep) * smoothstep(375.0, 700.0, h)) * (1.0 - fshare) * ridge;
      if (substrate > 0.0 && fp < 20.0) {
        let slab = vec3f(p.x + p.z * 0.32, p.y - p.x * 0.17, p.z - p.x * 0.32);
        // vnoise3 is signed. Keep both shoulders of a fracture balanced.
        let joint = vnoise3(slab / vec3f(61.0, 21.0, 58.0)) * 0.5 + 0.5;
        let fissure = 1.0 - smoothstep(0.0, 0.1, abs(joint - 0.47));
        var chip = 0.0;
        if (fp < 5.5) {
          chip = vnoise3(slab / vec3f(14.0, 7.0, 16.0)) * 0.5;
        }
        let k = substrate * (1.0 - smoothstep(4.0, 20.0, fp));
        let band = chip * (1.0 - smoothstep(1.2, 5.5, fp));
        // Inclined fracture lips give sun and shaded faces different relief.
        let seam = (joint - 0.47) * fissure * 24.0 * (1.0 - smoothstep(0.45, 2.3, fp));
        let lip = seam * vec3f(-0.09, 0.29, 0.07);
        A *= 1.0 + k * (0.074 - 0.44 * fissure + 0.46 * band);
        n = normalize(n + k * (lip + vec3f(0.31 * band, 0.0, 0.35 * (joint - 0.5))));
      }
      // Break up uniform tree stands at the scale of groups of crowns.
      // Leave the gaps, snow, clearings and buildings carried by the photo.
      let trees = dw * fshare * smoothstep(0.0, 0.16, (2.0 * A.g - A.r - A.b) / max(0.02, A.r + A.g + A.b));
      let grove = vnoise(p.xz / 54.0) - 0.5;
      A *= mix(vec3f(1.0), vec3f(0.83, 0.93, 1.03) * (1.0 + grove * 0.32), trees);
      // The steep-photo filter removes elongated treetop shadows. Recover
      // short-scale variation on unpaved slopes in metres along the face.
      let slopeCover = dw * smoothstep(0.38, 0.75, steep) * (1.0 - twPaved)
                     * (1.0 - twRun) * smoothstep(12.0, 35.0, h) * (1.0 - smoothstep(1.1, 3.8, fp));
      if (slopeCover > 0.0) {
        let scree = vnoise3(p / vec3f(6.5, 4.0, 6.5));
        let fleck = smoothstep(-0.34, 0.42, scree) - 0.5;
        A *= 1.0 + slopeCover * fleck * 0.38;
        n = normalize(n + slopeCover * fleck * vec3f(0.12, 0.21, -0.13));
      }
      // Wet sand beside the water, then a narrow exposed mineral strand.
      // Broad sloping rock and forest retain the aerial photograph.
      let strand = dw * (1.0 - smoothstep(0.14, 0.55, steep)) * (1.0 - fshare) * (1.0 - smoothstep(0.4, 2.6, h));
      A *= mix(vec3f(1.0), mix(vec3f(0.65, 0.68, 0.71), vec3f(1.15, 1.10, 1.01), smoothstep(0.0, 0.9, h)), strand);
    }
    // Above the forest the aerial colour loses relief at lake distances.
    // Large, oblique fracture planes and narrower erosion gullies share
    // world coordinates across grid levels. Suppress detail on snow and
    // fade each scale before the camera can undersample it.
    let alpine = smoothstep(2200.0, 2560.0, elev) * (1.0 - snow) * (1.0 - fshare)
      * smoothstep(0.17, 0.54, steep) * (1.0 - smoothstep(22.0, 58.0, fp));
    if (alpine > 0.0) {
      let q = vec2f(p.x + p.z * 0.43, p.z - p.x * 0.43);
      let block = vnoise((q + p.y * vec2f(0.42, -1.27)) / 178.0) - 0.5;
      let split = vnoise((q + vec2f(31.0 * block, p.y * 0.23)) / 46.0) - 0.5;
      let cut = (0.5 - smoothstep(-0.27, 0.21, split)) * (1.0 - smoothstep(5.0, 19.0, fp));
      A *= 1.0 + alpine * (0.48 * block - 0.26 * cut);
      n = normalize(n + alpine * vec3f(0.42 * block, 0.0, 0.22 * cut));
    }
    // Pine duff and dappled light on the sloping lawn in front of Vikingsholm.
    let grove = (1.0 - smoothstep(32.,60.,distance(p.xz,vec2f(-528.,208.)))) * smoothstep(.55,1.95,p.y) * (1.-snow);
    if (grove > 0.) {
      let duff = vnoise(p.xz * .28) + .38 * vnoise(p.xz * 1.46);
      A = mix(A, vec3f(.145,.091,.054), .52 * grove * smoothstep(.63,1.09,duff));
      A *= 1. - grove * (.12 + .52 * smoothstep(.32,.86,duff));
    }
    // fix(v2) mountains: v1's far ground (src/core/farLook.js albedoK, src/terrain-mesh.js depthTint): darker past 6–18 km
    // (never the snow), a little richer and darker within 0.6–2.2 km, toward the deep slate past 2.5–14 km
    A *= mix(1.0, ${LAND_LOOK.albedoK.toFixed(3)}, smoothstep(${LAND_LOOK.albedoNear.toFixed(1)}, ${LAND_LOOK.albedoFar.toFixed(1)}, dist) * (1.0 - snow));
    A = depthTint(A, p, ${v3(LAND_LOOK.slate)});
    farRock = smoothstep(${LAND_LOOK.farRock.far[0].toFixed(1)}, ${LAND_LOOK.farRock.far[1].toFixed(1)}, dist) * (1.0 - snow);   // the far crest's rock (its filter after the air)
    let nl2 = max(dot(n, s), 0.0);
    let shoreSpecK = mix(1.0 - 0.7 * lowFlat, 1.4, wetK);   // dry sand and lawn hold no sheen; the wet band does
    var shadow = 0.0;
    // the objects bar: the read lifted off the ground along its smooth normal by 1.5 of the map's texels (a normal-offset read): at a
    // low sun the lidar's metre bumps self-shadowed in the 2.4 m map and the ground near the eye (Fannette, every wooded slope)
    // showed a hard camouflage dapple of acne; a real ridge or a wall still shadows (its occluder is tens of metres off)
    let pS = p + normalize(m.n.xyz) * (SH.p.w * 1.5);
    if (nl2 > 0.001) { if (dist < 1500.0) { shadow = shadowAt(pS, nl); } else { shadow = shadowAt1(pS); } shadow *= crestLit(p, s) * cloudLandLight(p, s); }   // a face turned from the sun needs no read; far ground one tap (2.4 m texels are under a pixel there)
    // fix(v2) terrain shadow: the sky's light as v1's (the atmosphere light's sky irradiance by the face's tilt plus the
    // sky's environment diffuse, render/sky.js skyIrrN), so a face in shadow or turned from the sun keeps the sky
    // fix(v2) mountains: the sky's share by the ground's open sky (v1's skyline visibility, src/horizon-fine.js sky()^3, as
    // its ambient occlusion): here the bake's cavity, a gully darker and a ridge lighter, so a face out of the sun keeps
    // its relief
    let skyAO = clamp(1.0 + ${LAND_LOOK.cavitySky.toFixed(2)} * m.n.w, 0.35, 1.5);
    // the crowns' shade on the ground (the shadow map holds the terrain, the boulders and the towns' boxes, never a tree): the
    // canopy grid's cover (render/canopy.js: the trees the cards and the near meshes draw) under the crowns and along the sun's line
    // out to a crown's full height over the sun's tangent, where a pine's shadow falls (long at a low sun, at its foot at noon);
    // past the grid the cover's forest share. A closed stand shows no sunlit floor; an open beach is shaded only round the trees
    // that stand on it, not where the photo's own trees stood. The shade is the shaded share itself: the share sharpened (a
    // smoothstep on the 8 m grid) cut the floor into soft sunlit blobs tens of metres across, a camouflage read from the air
    let cgS = canopyAt(p.xz); let sunL = s.xz / max(s.y, 0.2) * cgS.y;
    let cvS = 1.0 - (1.0 - cgS.x) * (1.0 - canopyAt(p.xz + sunL * 0.5).x) * (1.0 - canopyAt(p.xz + sunL).x);
    var floorSh = 1.0 - 0.8 * mix(smoothstep(0.3, 0.8, fshare) * forestNear(dist, airW), cvS, canopyIn(p.xz));
    var skyK = skyAO;
    // air mode's canopy map (render/canopyMap.js): round the eye each tree's own shadow along the sun and its crown's shade under it
    // (the sky's light too) take the place of the stand's mean shade, so the floor between the crowns is lit and each tree stands on
    // the ground by its shadow; under a low sun, or past the map's texel, the stand's own mean where it is darker (cmapShadow)
    // (from high in the air, past the cards, the canopy surface's calm tone takes the cards' place: forest/lod.js airReach, the blanket below)
    let cmS = cmW * mix(1.0, forestNear(dist, airW) * cardsHere, airW);
    if (cmW > 0.0) { floorSh = mix(floorSh, 1.0 - cmapShadow(cm, p.xz, fp, s), cmS); skyK = skyAO * (1.0 - ${CANOPY_MAP_LOOK.skyUnder.toFixed(2)} * cm.x * cmW); }
    // under the air drape the photo's crowns hold their own shade (DRAPE_LOOK)
    if (dw > 0.0) {
      let keep = mix(${DRAPE_LOOK.shade[0].toFixed(2)}, ${DRAPE_LOOK.shade[1].toFixed(2)}, 1.0 - smoothstep(0.2, 0.6, s.y));
      // The orthophoto already includes overhead shade. At grazing views
      // restore contact with the visible stems, using the resident crown
      // grid and fade of the individual trees. No new texture reads.
      let underTrees = cmS * smoothstep(0.08, 0.55, fshare) * (1.0 - airW);
      let liveShade = mix(keep, max(keep, 0.57), underTrees);
      floorSh = mix(floorSh, 1.0 - liveShade * (1.0 - floorSh), dw);
      skyK = mix(skyK, skyAO, dw * (1.0 - 0.46 * underTrees));
    }
    // A stand filters skylight as well as direct sunlight. The crown
    // map already resolves the near field. Use its coarse cover only
    // where individual shadows fade out. Leave bare granite and snow
    // open, and ease out before the far canopy replaces the ground.
    let needles = (1.0 - cmS) * canopyIn(p.xz) * cgS.x * (1.0 - snow)
      * (1.0 - smoothstep(520.0, 1850.0, dist)) * smoothstep(0.0, 0.26, s.y);
    skyK *= 1.0 - 0.36 * needles;
    floorSh *= 1.0 - 0.22 * needles;
    // a draped face turned from the sun takes back only the share of the slope's shading that the build took out (DRAPE_RELIGHT)
    // The Tea House footing blocks ambient light even beyond the near shadow cascade.
    let baseDelta = abs(p.xz - vec2f(2.,0.));
    let baseD = max(baseDelta.x,baseDelta.y);
    if (baseD < 5.) {
      let openSky = smoothstep(2.45,4.7,baseD+.24*vnoise(p.xz*2.3));
      skyK *= .45+.55*openSky;
      floorSh *= .26+.74*openSky;
    }
    let nlD = mix(nl2, max(nl2, s.y * pow(nl2 / max(s.y, 1e-3), ${DRAPE_RELIGHT.slope.toFixed(2)})), dw);
    let bounce = groundReturn(leeFill(s.y, shadow));
    let E = sunAt(h, s) * nlD * shadow * floorSh + (landSky(n, LAND_SKY.x, LAND_SKY.z) + bounce * 0.5) * skyK + nightLand() * (0.5 + 0.5 * n.y);
    // v1's ground specular, its sun lobe under the cover's masking (sky.js coverMask: no hairline glints on ridgelets near edge-on)
    let Vg = normalize(F.cam.xyz - p);
    col = A * (1.0 + 0.18 * m.n.w) * E / PI + landSpec(n, Vg, s, sunAt(h, s) * nl2 * shadow * floorSh * coverMask(dot(n, Vg), nl2), ${LAND_LOOK.rough.toFixed(2)}) * shoreSpecK;
    // T3: the far forest's canopy (render/canopy.js: every tree the cards draw, splatted into a grid) takes
    // the ground the cards leave as they thin (1 − coverNear: the cards' own curve, so the forest's cover holds through the
    // hand-off): the needles' colour on the canopy's own normal (the ground's slope plus the crowns' surface: the sun rakes
    // the clumps), the trees' far tint (sky.js depthTintTree, as the cards'), the air on top. Past the grid (the rules'
    // region, 5–6 km out) a blanket from the cover's forest share; none on the painted snow
    if (TU.canopy2.y > 0.5) {
      let fN = select(0.0, forestNear(dist, airW) * cardsHere, TU.forest.w > 0.5);
      // looked down on from the air (8° to 25° under the eye), the cards show the crowns' sides, never their tops: the near ground
      // under the crowns takes the canopy too, at the crowns' own cover from above (no slant), so a stand seen from a wing is its
      // crowns, not a floor between dots. It fades in as the grid's 8 m texel shrinks under a few pixels (nearer, its soft squares
      // read as a camouflage); from a boat the eye is level with or under the ground it sees and nothing changes
      // Seen from above in the air (airW: airAt, by the view's angle) the canopy surface is the forest under the cards too: they sit in
      // it, and past them it is the forest alone
      // air mode: from a wing the stand with no photo over it (past the drape, or before its tiles land) is a calm tone: the terrain's
      // own slope under the sun, the forest's dark olive on it, varied at a stand's scale only (its 230 m tone, the stands' own);
      // nothing at a crown's scale is drawn at any height (airK: the terms below that are a crown's or a clump's, off)
      let airK = select(0.0, 1.0, (TU.cmap2.x > 0.5 || airW > 0.0) && TU.cmap3.w > 0.5);
      let above = max(smoothstep(0.14, 0.42, (F.cam.y - p.y) / max(dist, 1.0)) * smoothstep(2.0, 5.0, fp), airW) * fN;
      // The final canopy weight includes (1 - dw). A fully opaque
      // aerial tile makes the entire distant-stand evaluation redundant.
      if (dw < 1.0 && (fN < 0.999 || above > 0.001)) {
        let cg = cgS; let inG = canopyIn(p.xz);
        // the cover seen from here: a slant view shows the crowns' sides, so a far slope reads denser than from above
        let sinA = max(abs(dot(normalize(F.cam.xyz - p), normalize(m.n.xyz))), 0.05);
        let slant = min(${CANOPY.look.view.k.toFixed(3)} * (1.0 + ${CANOPY.look.view.side.toFixed(3)} * sqrt(max(1.0 - sinA * sinA, 0.0)) / sinA), ${CANOPY.look.view.max.toFixed(3)});
        let nG = normalize(m.n.xyz); let steepG = length(nG.xz) / max(nG.y, 0.05);
        let rockG = 1.0 - canopyRock(p.xz, steepG);
        // (the start's outcrops: the far canopy over them keeps a share of the stand they cut, OUTCROP_FAR_KEEP: a stand thins
        // into an outcrop through scattered trees; cut whole, they read from a wing as pale patches with hard edges, a camouflage like old
        // snow on the far slopes)
        let gKeep = mix(${OUTCROP_FAR_KEEP.near.toFixed(2)}, ${OUTCROP_FAR_KEEP.far.toFixed(2)}, smoothstep(${OUTCROP_FAR_KEEP.a.toFixed(1)}, ${OUTCROP_FAR_KEEP.b.toFixed(1)}, dist));
        let fC = ${ground ? `mix(fshare, fPreG, gKeep * (1.0 - fN))` : 'fshare'};
        var cov = 1.0 - pow(max(1.0 - mix(fC * ${CANOPY.fallback} * rockG, cg.x, inG), 1e-4), slant);   // (past the grid: the scatter's granite breaks, forest/variety.js)
        // the ski areas' stand fades in by its tone weight on the cover itself, not on the share (a slant view saturates the cover
        // from a modest share, so a share blend would leave the box's dark shape at any weight)
        if (skiF.y > 0.0 && skiF.y < 0.999) {
          let c0 = 1.0 - pow(max(1.0 - mix(fBase * fCut * ${CANOPY.fallback} * rockG, cg.x, inG), 1e-4), slant);
          let c1 = 1.0 - pow(max(1.0 - mix(fBoost * fCut * ${CANOPY.fallback} * rockG, cg.x, inG), 1e-4), slant);
          cov = mix(c0, c1, skiF.y);
        }
        // the ski areas' stand past the grid: a closed fir and pine canopy, broken as a real one is: crowns (9 m), clumps (38 m)
        // and stands with glades (150 m), each faded to its mean once the pixel's footprint nears its size (no shimmer as the
        // view turns); thinner on steep faces and the ridges, closed and darker in the gullies, open over the ridges' granite
        let skiS = ${stand.length ? 'max(skiF.y * (1.0 - inG), 0.8 * stW)' : 'skiF.y * (1.0 - inG)'};   // (a start's own stand breaks the grid's canopy too: crowns, clumps, glades)
        var skiCov = 1.0; var skiTone = 1.0;
        if (skiS > 0.0) {
          let aC = (1.0 - smoothstep(${SKI_FOREST.fade.crown[0].toFixed(1)}, ${SKI_FOREST.fade.crown[1].toFixed(1)}, fp)) * (1.0 - airK);
          let aM = 1.0 - smoothstep(${SKI_FOREST.fade.clump[0].toFixed(1)}, ${SKI_FOREST.fade.clump[1].toFixed(1)}, fp);
          let aL = 1.0 - smoothstep(${SKI_FOREST.fade.stand[0].toFixed(1)}, ${SKI_FOREST.fade.stand[1].toFixed(1)}, fp);
          // crowns: dark discs on the lighter gaps between them (a sharpened noise), clumps and glades: soft
          var nC = 0.0; if (aC > 0.0) { nC = (smoothstep(0.25, 0.75, vnoise(p.xz / 8.0)) - 0.5) * aC; }
          var nM = 0.0; if (aM > 0.0) { nM = (smoothstep(0.15, 0.85, vnoise(p.xz / 30.0 + vec2f(5.3, 1.9))) - 0.5) * aM; }
          let nL = (vnoise(p.xz / 130.0 + vec2f(2.1, 7.7)) - 0.5) * aL;
          let cav = m.n.w;
          let dens = ${SKI_FOREST.clump.base.toFixed(2)} + ${SKI_FOREST.clump.crown.toFixed(2)} * nC + ${SKI_FOREST.clump.clump.toFixed(2)} * nM + ${SKI_FOREST.clump.stand.toFixed(2)} * nL
            - ${SKI_FOREST.clump.gully.toFixed(2)} * cav - ${SKI_FOREST.clump.steep.toFixed(2)} * smoothstep(0.5, 1.1, steepG);
          skiCov = mix(1.0, saturate(dens) * (1.0 - skiRock), skiS);
          // the crowns' shade (a crown darker than the gap beside it), the gullies' (a gully's stand in its own shade, a ridge's
          // crowns lit)
          skiTone = (1.0 - 0.5 * nC - 0.3 * nM) * (1.0 + 0.2 * clamp(cav, -1.0, 1.0));
        }
        let covTop = mix(fshare * ${CANOPY.fallback} * rockG, cg.x, inG);
        var wc = (cov * (1.0 - fN)${ground ? ' * mix(gCut, 1.0, gKeep)' : ''} + covTop * above${ground ? ' * gCut' : ''}) * skiCov * (1.0 - snow) * (1.0 - twPaved) * (1.0 - dw);   // (gCut, the same share kept far; none on a town's streets, lots and roofs: the crowns stand off them)
        if (wc > 0.002) {
          let n0 = normalize(m.n.xyz);
          let gG = -n0.xz / max(n0.y, 0.05);   // the ground's slope (east, south; m / m)
          let cgK = inG * (1.0 - airK);   // (the canopy grid's own slopes: its 8 m clumps)
          let nc = normalize(vec3f(-(gG.x + cg.z * cgK), 1.0, -(gG.y + cg.w * cgK)));
          let top = mix(${CANOPY.fallbackTop.toFixed(1)}, cg.y, inG);
          // the crowns' grain while a pixel is under a texel or two (clumps at 14 m and 45 m; gone past it: no shimmer), the
          // stand's tone over 230 m, the gaps between crowns in their shade (thin cover darker)
          let gw = (1.0 - smoothstep(6.0, 20.0, fp)) * (1.0 - airK);
          var grain = 0.0; if (gw > 0.0) { grain = (vnoise(p.xz / 14.0) - 0.5) * 0.5 + (vnoise(p.xz / 45.0 + vec2f(7.1, 3.3)) - 0.5) * 0.4; }
          var Ac = ${v3(CANOPY.look.albedo)} * (0.82 + 0.36 * vnoise(p.xz / 230.0)) * (1.0 + grain * gw) * mix(mix(0.7, 1.0, sqrt(saturate(cg.x * 3.0))), 1.0, airK);
          Ac = mix(Ac, Ac * vec3f(0.86, 0.96, 1.12), smoothstep(14.0, 32.0, top) * (1.0 - step(0.5, TU.cmap2.x)));   // tall stands (the firs) a bluer green (never from the air: the crowns there are olive, as the cards')
          Ac *= standTone(p.xz);   // the stand's own tone, the cards' (forest/variety.js): mixed stands read as patches${ground?.crownVar > 0 ? '\n          Ac *= crownPatch(p.xz);   // a start\'s own stands of light and dark, of fir and pine (the cards\' crownK)' : ''}
          // the ski areas' stand: a closed canopy, darker than the open blanket, in its crowns' and gullies' shade (above)
          if (skiS > 0.0) { Ac *= mix(1.0, ${SKI_FOREST.tone.toFixed(2)} * skiTone, skiS); }
          // air mode: under the cards (from high up) the surface is the stand's lower crowns in their shade, a dark plain bed (the
          // cards are the crowns there), and the floor where the stand is open
          if (airK > 0.5) {
            let bedK = fN * airW;
            // (the stand's cover straight down: the crowns' own share from above, the same from any view)
            let covDown = 1.0 - pow(max(1.0 - covTop, 1e-4), ${CANOPY.look.view.k.toFixed(3)});
            let sparse = 1.0 - smoothstep(${AIR_FLOOR.sparse[0].toFixed(2)}, ${AIR_FLOOR.sparse[1].toFixed(2)}, covDown);
            Ac *= mix(1.0, ${AIR_FLOOR.bed.toFixed(2)}, bedK);
            wc *= 1.0 - max(sparse, ${AIR_FLOOR.bedFloor.toFixed(2)}) * bedK;   // (and some of the cards' duff between, as in a closed stand's gaps)
            // from high up the canopy's own value near the eye, not a far slope's (the air's haze lifts that one: none of it past gainAt
            // m), and its olive, the cards' (none past oliveAt m: the far hills keep their look)
            let gainK = airW * (1.0 - smoothstep(${AIR_FLOOR.gainAt[0].toFixed(1)}, ${AIR_FLOOR.gainAt[1].toFixed(1)}, dist));
            Ac *= mix(1.0, ${AIR_FLOOR.gain.toFixed(2)} * (1.0 + ${AIR_FLOOR.lowSun.toFixed(2)} * (1.0 - smoothstep(0.1, 0.35, s.y))), gainK);
            Ac *= mix(vec3f(1.0), ${v3(AIR_FLOOR.olive)}, airW * (1.0 - smoothstep(${AIR_FLOOR.oliveAt[0].toFixed(1)}, ${AIR_FLOOR.oliveAt[1].toFixed(1)}, dist)));
          }
          let sC = sunAt(h, s) * saturate((dot(nc, s) + ${CANOPY.look.wrap.toFixed(3)}) / ${(1 + CANOPY.look.wrap).toFixed(2)}) * shadow * ${CANOPY.look.sunK.toFixed(3)};${ground ? `
          // a start's own ground: looking toward the sun the eye sees the crowns' shaded sides, not their lit tops (the far canopy is a
          // surface lit as one; the cards' trees are dark against a low sun), so the sun's share falls as the view turns to it
          let sC2 = sC * (1.0 - 0.7 * smoothstep(-0.1, 0.8, dot(normalize(p - F.cam.xyz), s)));` : ''}   // (the ground's own shadow read: a face turned from the sun keeps the sky only)
          let Ec = ${ground ? 'sC2' : 'sC'} + bounce * 0.65 + landSky(nc, LAND_SKY.y, LAND_SKY.z) * ${CANOPY.look.skyK.toFixed(3)} + (nightLand() + farTreeNight(p)) * (0.37 + 0.18 * nc.y);
          col = mix(col, depthTintTree(Ac * Ec * mix(1.0, ${NIGHT.treeNight.toFixed(2)}, clamp(F.night.x, 0.0, 1.0)) / PI, p), wc);   // feat/v2-night-clouds: the far canopy as the crowns (NIGHT.treeNight)
        }
      }
    }
    // Cascade and Fallen Leaf are level patches in the elevation survey, above Tahoe's
    // wave mesh. Sample a soft sky reflection instead of relighting the aerial tile seams.
    let levelDelta = alpineWaterDelta(p.xz,h);
    if (levelDelta < .48 && snow < 0.5) {
      let mask = (1.0-smoothstep(.14,.48,levelDelta)) * smoothstep(.981,.999,m.n.y);
      let q = p.xz+vec2f(1.8,-.62)*F.cam.w;
      let ripple = (vnoise(q*vec2f(.073,.32))-.5)*(1.0-smoothstep(1.,6.,fp));
      let streak = vnoise(q*vec2f(.009,.038))-.5;
      let gust = vnoise(q*.006)-.5;
      let viewDir = normalize(F.cam.xyz-p);
      let waveNormal = normalize(vec3f(.041*streak+.04*ripple,1.,.014*gust+.062*ripple));
      let reflected = reflect(-viewDir,waveNormal);
      let sk = landSky(vec3f(0.,1.,0.),LAND_SKY.x,LAND_SKY.z)/PI;
      let key = stormKeyOver(cloudAt(reflected),reflected);
      // Compress the reflected cloud contrast over wind-roughened water.
      let skyBase = sk * vec3f(.72,.91,1.2);
      let surface = mix(skyBase,skyBase*key.a+key.rgb,.22);
      let fresnel = .052+.32*pow(1.-clamp(dot(waveNormal,viewDir),0.,1.),4.0);
      let light = sunAt(h,s) * cloudLandLight(p,s);
      let deep = vec3f(.009,.039,.069) * (sk + light * max(s.y,0.) / PI);
      let shine = pow(max(0.,dot(reflected,s)),440.) * (.085+.15*ripple);
      col = mix(col,(deep+surface*fresnel+shine*light) * (1.+.22*ripple+.14*streak+.1*gust), mask);
    }
  }
  var out = select(aerialLand(col, v.pos.xy, p), aerial(col, v.pos.xy, p), h < 0.0);   // fix(v2) mountains: the land's air as v1's (the bed under the water keeps the full air)
  out *= mix(vec3f(1.0), ${v3(LAND_LOOK.farRock.tint)}, farRock * smoothstep(${Math.sin(LAND_LOOK.farRock.dayDeg[0] * Math.PI / 180).toFixed(4)}, ${Math.sin(LAND_LOOK.farRock.dayDeg[1] * Math.PI / 180).toFixed(4)}, s.y));   // the far crest's rock filter
  // M5a: a cloud nearer than this ground along the view ray lies over it (the key's mean distance; one fetch each)
  let toP = p - F.cam.xyz;
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }   // under a storm the deck's grey (sky.js stormKeyOver)
  return vec4f(out, 1.0);
}`;

// Play as Tessie, phase 2a (§ 3.12): the bed seen from under the water (fsUnder), appended to the terrain's own text in a
// module of its own (the terrain's module stays byte for byte). The bed's own detail as from above (bed.js: the sand and its ripples, the
// four packed boulder layers, the cobbles, the caustics), read at the point itself (no refraction: the eye is in the water), lit by the
// light left at its depth (K down the refracted sun and the sky's light), with no column tint and no crossing; then the straight path to
// the eye (umFog: T(t) into the water's own light). Over the water the land is behind the surface (its window shows the sky and the ridge).
export const TERRAIN_UNDER_WGSL = () => `
${UNDER_WGSL}
fn bedUnder(p: vec3f, A0: vec3f, nBed: vec3f, s: vec3f, fp: f32) -> vec3f {
  let dep = max(-p.y, 0.05);
  let pd = p.xz;
  let sunU = umSunU(); let sunDownY = umSunDY();
  let blur = fp;
  let grad = -nBed.xz / max(nBed.y, 0.2);
  let rocky = max(mix(BG_FLATS, 1.0, smoothstep(BG_ROCKY0, BG_ROCKY1, length(grad))), bedMoraine(pd) * ${0.75.toFixed(2)});
  let aMean = bedMeanAlbedo(dep, rocky);
  let shade = clamp(A0 / mix(${v3([0.46, 0.43, 0.36])}, ${v3([0.20, 0.19, 0.16])}, smoothstep(4.0, 25.0, dep)), vec3f(0.7), vec3f(1.3));
  let wNear = (1.0 - smoothstep(NEAR_BLUR * 0.3, NEAR_BLUR, blur)) * M.bed.w;
  var wDet = wNear;
  if (BED_BIG && M.bed.x > 0.5) { wDet = max(wNear, (1.0 - smoothstep(BG_BLUR * 0.35, BG_BLUR, blur)) * (1.0 - smoothstep(BG_D1 - 1.0, BG_D1 + 2.0, dep)) * M.bed.w); }
  var albedo = aMean * shade; var dirF = max(dot(nBed, sunU), 0.0) / sunDownY; var amb = 1.0;
  if (wDet > 0.0) {
    let patchy = smoothstep(0.25, 0.75, (sin(pd.x * 0.021 + 1.3) * sin(pd.y * 0.017 - 0.4) + sin((pd.x + pd.y) * 0.013 + 2.1)) * 0.25 + 0.5);
    var bo: BL;
    if (BED_BIG && M.bed.x > 0.5) {
      let dk = rocky * (patchy * BG_PATCHY + 1.0 - BG_PATCHY) * bigDepthK(dep);
      let b1 = bigLayer(pd, BG_CELL1, BG_R01, BG_R11, BG_FLAT1, BG_SALT1, BG_DENS1 * dk, sunU, blur, dep);
      var b2 = BL(0.0, 0.0, vec3f(0.0, 1.0, 0.0), 0.0, 0.0, 0.0, 1.0);
      if (blur < BG_BLUR2) { b2 = bigLayer(pd, BG_CELL2, BG_R02, BG_R12, BG_FLAT2, BG_SALT2, BG_DENS2 * dk * (1.0 - smoothstep(BG_BLUR2 * 0.6, BG_BLUR2, blur)), sunU, blur, dep); }
      var b3 = BL(0.0, 0.0, vec3f(0.0, 1.0, 0.0), 0.0, 0.0, 0.0, 1.0);
      if (blur < BG_BLUR3) {
        let f3 = BG_DENS3 * dk * (1.0 - smoothstep(BG_BLUR3 * 0.6, BG_BLUR3, blur));
        b3 = bigLayer(pd, BG_CELL3, BG_R03, BG_R13, BG_FLAT3, BG_SALT3, f3, sunU, blur, dep);
        let b4 = bigLayer(pd, BG_CELL4, BG_R04, BG_R14, BG_FLAT4, BG_SALT4, f3 * BG_DENS4, sunU, blur, dep);
        let m3 = max(b3.m, b4.m); let s3 = max(b3.shadeC * (1.0 - b4.m), b4.shadeC * (1.0 - b3.m)); let c3 = max(b3.contact * (1.0 - b4.m), b4.contact * (1.0 - b3.m));
        if (b4.h > b3.h) { b3 = b4; }
        b3.m = m3; b3.shadeC = s3; b3.contact = c3;
      }
      if (b1.h >= b2.h) { bo = b1; } else { bo = b2; }
      let m12 = max(b1.m, b2.m);
      let sh12 = max(b1.shadeC * (1.0 - b2.m), b2.shadeC * (1.0 - b1.m)); let ct12 = max(b1.contact * (1.0 - b2.m), b2.contact * (1.0 - b1.m));
      if (b3.h > bo.h) { bo = b3; }
      bo.m = max(m12, b3.m);
      bo.shadeC = max(sh12 * (1.0 - b3.m), b3.shadeC * (1.0 - m12));
      bo.contact = max(ct12 * (1.0 - b3.m), b3.contact * (1.0 - m12));
    } else {
      let dB = BO_DENS * (patchy * 0.5 + 0.5) * (1.0 - smoothstep(BO_D0, BO_D1, dep));
      bo = bedLayer(pd, BO_CELL, BO_R0, BO_R1, BO_FLAT, true, 3.7, dB, sunU, 0.0, 1.0);
    }
    var sandA = BSAND; var nSand = nBed;
    var co = BL(0.0, 0.0, vec3f(0.0, 1.0, 0.0), 0.0, 0.0, 0.0, 1.0);
    if (wNear > 0.0) {
      let dC = 0.5 * (patchy * 0.6 + 0.4) * (1.0 - smoothstep(CO_D0, CO_D1, dep)) * (1.0 - bo.m) * (1.0 - smoothstep(0.04, 0.12, blur));
      if (blur < 0.12 && M.bed2.x > 0.5) { co = bedLayer(pd, CO_CELL, CO_R0, CO_R1, CO_FLAT, false, 11.9, dC, sunU, 0.0, 1.0); }
      let dn = vnoise(pd * 0.3 + vec2f(7.7, 3.1)) * 2.0 - 1.0;
      let drift = dn * 0.12 + 1.0;
      let wq = pd * RP_WS;
      let warp = vec2f(vnoise(wq + vec2f(1.7, 9.2)), vnoise(wq + vec2f(5.3, 2.8))) * 2.0 - 1.0;
      let lead = smoothstep(-0.25, 0.25, vnoise(wq * 0.5 + vec2f(3.3, 7.1)) * 2.0 - 1.0);
      let pw = pd + warp * RP_WARP;
      let d1 = vec2f(0.8, 0.6); let d2 = vec2f(0.8 * cos(RP_TURN) - 0.6 * sin(RP_TURN), 0.8 * sin(RP_TURN) + 0.6 * cos(RP_TURN));
      let ph1 = dot(pw, d1) * (2.0 * PI / RP_L0); let ph2 = dot(pw, d2) * (2.0 * PI / RP_L1) + warp.y * 2.5;
      let aa1 = 1.0 - smoothstep(0.2 * RP_L0, 0.45 * RP_L0, blur); let aa2 = 1.0 - smoothstep(0.2 * RP_L1, 0.45 * RP_L1, blur);
      let ampR = smoothstep(-0.05, 0.3, dn) * (1.0 - smoothstep(RP_D0, RP_D1, dep));
      let hR = mix(sin(ph1) * aa1, sin(ph2) * aa2, lead) * ampR;
      let gR = mix(d1 * (cos(ph1) * aa1), d2 * (cos(ph2) * aa2), lead) * (ampR * RP_TILT);
      nSand = normalize(nBed + vec3f(gR.x * wNear, 0.0, gR.y * wNear));
      sandA = BSAND * mix(1.0, drift * (hR * RP_ALB + 1.0), wNear);
    }
    var a = sandA; if (bo.m > 0.0) { a = mix(sandA, rockAlbedo(pd, bo, blur, dep), bo.m); }
    var nB = mix(nSand, bo.n, bo.m);
    var shadeC = bo.shadeC; var contact = bo.contact; var rm = bo.m;
    if (co.m > 0.0) { a = mix(a, rockAlbedo(pd, co, blur, dep), co.m); } nB = mix(nB, co.n, co.m);
    shadeC = max(shadeC, co.shadeC); contact = max(contact, co.contact); rm = max(rm, co.m);
    albedo = mix(aMean * shade, a * shade, wDet);
    let nn = normalize(nB);
    dirF = mix(dirF, max(dot(nn, sunU), 0.0) / sunDownY * (1.0 - shadeC * 0.85), wDet);
    amb = mix(1.0, (1.0 - contact * 0.45) * mix(1.0, nn.y * 0.65 + 0.35, rm), wDet);
  }
  // the caustics (render/caustics.js: the waves' own focus), at the point's depth
  var caust = 1.0;
  let ck = causticStrength(dep, s.y) * M.bed2.w;
  let entry = solarEntry(pd, dep, sunU);
  if (ck > 0.0) { caust = mix(1.0, waveCaustic(entry, dep, blur), ck); }
  // Coarse drift deposits, scattered dark grit and quartz. Filter out crystals smaller than a pixel.
  let nearBed = 1.0 - smoothstep(0.019, 0.058, fp);
  if (nearBed > 0.0) {
    let q = pd + vec2f(0.28, -0.31) * p.y;
    let drift = vnoise(q * 1.7) * 0.6 + vnoise(q * 5.2) * 0.4;
    let chips = vnoise(q * 19.0 + vec2f(5.3, 0.3));
    let grit = vnoise(q * 78.0);
    let fines = 1.0 - smoothstep(0.004, 0.018, fp);
    let gravel = mix(0.35, 1.0, smoothstep(0.27, 0.73, drift));
    let flecks = (grit - 0.5) * 0.75 * fines - smoothstep(0.57, 0.82, chips) * 0.54;
    albedo *= 1.0 + nearBed * ((drift - 0.5) * 0.48 + gravel * flecks);
    // Dark gravel and organic fines collect in pockets on the Fannette shelf.
    if (abs(p.x-58.0)<7.0 && abs(p.z)<17.0) {
      let shelfUV = p.xz + (drift-.5)*.63;
      let toe = min(distance(shelfUV,vec2f(56.88,-2.88)),distance(shelfUV,vec2f(59.42,-2.42)));
      let bed = min(distance(shelfUV,vec2f(58.,1.8)),distance(shelfUV,vec2f(58.7,5.1)));
      let shade = 1.-smoothstep(.38,1.82,min(toe,bed));
      albedo *= 1.0 - nearBed * (shade*.56 + smoothstep(.53,.79,chips)*.19*shade);
    }
  }
  let eSun = 0.98 * LIGHT.sun.rgb * shadowAt1(mix(p, entry, wDet)) * exp(-WK * dep / sunDownY);
  let eSky = 0.98 * umSkyE() * exp(-WK * dep * 1.2);
  return albedo / PI * (eSky * amb + eSun * dirF * caust) * umKeep();
}
@fragment fn fsUnder(v: TV) -> @location(0) vec4f {
  let p = v.world;
  if (p.y >= 0.0) { return vec4f(umBack(normalize(p - F.cam.xyz)), 1.0); }   // over the water: behind the surface (its window shows what is there); 2c: the water's own light, never a black seam on the horizon (no discard: the early depth test kept)
  let dist = distance(p, F.cam.xyz);
  let Vf = (F.cam.xyz - p) / max(dist, 1e-3);
  let px = dpdx(p); let py = dpdy(p);
  let fpIso = max(length(px - Vf * dot(px, Vf)), length(py - Vf * dot(py, Vf)));
  let m = terrainMaterial(p.x, p.z, fpIso / 3.0);
  let n = normalize(m.n.xyz);
  var A = m.a.rgb * m.a.rgb;
  // Soft contact of the partly silted-in barge with the sloping lake floor.
  let rel = p.xz - vec2f(859.4,86.6);
  if (dot(rel,rel)<380.) {
    let along = dot(rel,vec2f(.56,-.82849));
    let across = dot(rel,vec2f(.82849,.56));
    let edge = max(abs(along)-15.8,abs(across+.45)-4.45);
    A *= mix(.21,1.,smoothstep(-.45,.67,edge));
  }
  let fp = fpIso / max(abs(dot(n, Vf)), 0.3);
  return vec4f(umFog(bedUnder(p, A, n, normalize(F.sun.xyz), fp), p), 1.0);
}`;

// the probe: heights at fixed points, on the GPU, into a buffer read once (the browser's proof that the WGSL is v1's sampler)
export const TERRAIN_PROBE_WGSL = `${TERRAIN_BIND(0)}
${TERRAIN_HEIGHT}
@group(1) @binding(0) var<storage, read> pts: array<vec2f>;
@group(1) @binding(1) var<storage, read_write> outH: array<f32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= arrayLength(&pts)) { return; }
  outH[g.x] = terrainHeight(pts[g.x].x, pts[g.x].y);
}`;
// ultra M2: the bay's codes in the storage buffer, read as the bed's fragment reads them (bedCode), against the slot's
// texture (textureLoad), at every texel of a strided grid and at the probe points' bilinear heights: the page test wants 0
export const BED_PACK_PROBE_WGSL = `${TERRAIN_BIND(0)}
${TERRAIN_HEIGHT}
@group(1) @binding(0) var<storage, read> pts: array<vec2f>;
@group(1) @binding(1) var<storage, read_write> outC: array<atomic<u32>, 4>;   // texels differing, texels read, heights differing, heights read
@group(1) @binding(2) var<storage, read> bedH: array<u32>;
${BED_HEIGHT_WGSL}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let L = TU.lv[${BED_SLOT}u];
  if (L.a.w < 0.5) { return; }
  let w = u32(L.b.x); let h = u32(L.b.y);
  // every texel: invocation g.x reads rows g.x, g.x + n, … (each row whole)
  let n = 64u * 64u;
  if (g.x < n) {
    var bad = 0u; var seen = 0u;
    for (var j = g.x; j < h; j += n) { for (var i = 0u; i < w; i++) {
      let a = textureLoad(tH${BED_SLOT}, vec2i(i32(i), i32(j)), 0).r; let b = bedCode(i, j, w);
      seen++; if (a != b) { bad++; }
    } }
    atomicAdd(&outC[0], bad); atomicAdd(&outC[1], seen);
  }
  if (g.x < arrayLength(&pts)) {
    let p = pts[g.x];
    let fx = (p.x - L.a.x) * L.a.z; let fz = (p.y - L.a.y) * L.a.z;
    if (min(min(fx, fz), min(L.b.x - 1.0 - fx, L.b.y - 1.0 - fz)) > 1.0) {
      let a = TU.hs.x + TU.hs.y * hBil${BED_SLOT}(fx, fz, L.b.x, L.b.y);
      let b = bedHeightAt(p, -999.0);
      atomicAdd(&outC[3], 1u); if (bitcast<u32>(a) != bitcast<u32>(b)) { atomicAdd(&outC[2], 1u); }
    }
  }
}`;

// the bake: one dispatch per landed grid (at its swap, never a frame) and again for every held grid when a cover grid
// lands: from the grid's own codes, the central-difference normal (xyz) and a cavity term (w: the 4 neighbours' mean
// over the texel, ± one step of rise → −1..1: gullies darker, ridges lighter) into rgba8snorm; the ground's albedo at the
// texel (GROUND_WGSL: cover, slope, snow, beach, the bed) as its square root into rgba8unorm. Both filtered when read.
export const BAKE_WGSL = `${TERRAIN_STRUCT}
@group(1) @binding(0) var<uniform> TU: TerrainU;
${COVER_BIND(1)}
${GROUND_WGSL}
struct NP { step: f32, hstep: f32, w: f32, h: f32, x0: f32, z0: f32, hoff: f32, pad: f32 }
@group(0) @binding(0) var<uniform> P: NP;
@group(0) @binding(1) var src: texture_2d<u32>;
@group(0) @binding(2) var dstM: texture_storage_2d<rgba8unorm, write>;   // M5c: [2w × h]: the normal + cavity left, the albedo right
fn at(i: i32, j: i32) -> f32 { return f32(textureLoad(src, vec2i(clamp(i, 0, i32(P.w) - 1), clamp(j, 0, i32(P.h) - 1)), 0).r) * P.hstep; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (f32(g.x) >= P.w || f32(g.y) >= P.h) { return; }
  let i = i32(g.x); let j = i32(g.y);
  let l = at(i - 1, j); let r = at(i + 1, j); let u = at(i, j - 1); let d = at(i, j + 1); let c = at(i, j);
  let n = normalize(vec3f(-(r - l) / (2.0 * P.step), 1.0, -(d - u) / (2.0 * P.step)));
  let cav = clamp(((l + r + u + d) * 0.25 - c) / max(P.step, 1.0) * 1.5, -1.0, 1.0);
  let A = groundAlbedo(vec2f(P.x0 + f32(i) * P.step, P.z0 + f32(j) * P.step), c + P.hoff, n, P.step);
  textureStore(dstM, vec2i(i, j), vec4f(n.x * 0.5 + 0.5, clamp(gMeadow, 0.0, 1.0), n.z * 0.5 + 0.5, -cav * 0.5 + 0.5));   // (the normal's y: the meadow's share)
  textureStore(dstM, vec2i(i + i32(P.w), j), vec4f(sqrt(clamp(A.rgb, vec3f(0.0), vec3f(1.0))), clamp(A.a, 0.0, 1.0)));
}`;


// The water's mirror of the land (M2): a flat mirror shows the scene as seen from the camera's mirror point under the
// surface (x, −eye, z), so for every azimuth one march out from that point gives, for each elevation, the first ground a
// reflected ray meets: exact for the skyline at any distance (the waves only blur it, through the lifted ray). 256
// azimuths × 16 elevation bins (0–35°, packed toward the horizon), rgb the ground's light there (its elevation's albedo:
// forest under the treeline, granite above and on cliffs, the season's snow; the sun and the sky; a haze toward the
// horizon's sky), a its cover (0: sky). Re-made every frame in the aerial pass (≈ 0.03 ms); the water reads it at its
// reflected ray and mixes it over the sky.
// crown: the upright crowns' sun gain at a low sun (forest only; lowDeg: the sun's heights over which it fades out)
export const REFLECT = Object.freeze({ az: 256, bins: 16, maxDeg: 35, steps: 192, t0: 12, grow: 1.047, crown: 4.0, lowDeg: Object.freeze([6, 22]) });
export const REFLECT_READ = `
fn reflectedLand(R: vec3f) -> vec4f {
  let e = asin(clamp(R.y, 0.0, 1.0));
  let b = sqrt(e / ${(REFLECT.maxDeg * Math.PI / 180).toFixed(6)}) * ${REFLECT.bins - 1}.0;
  let v = clamp((b + 0.5) / ${REFLECT.bins}.0, ${(0.5 / REFLECT.bins).toFixed(6)}, ${(1 - 0.5 / REFLECT.bins).toFixed(6)});
  return textureSampleLevel(tRefl, sRep, vec2f(atan2(R.z, R.x) / (2.0 * PI) + 0.5, v), 0.0);
}`;
export const REFLECT_WGSL = (fs) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${TERRAIN_BIND(1)}
${TERRAIN_HEIGHT}
@group(2) @binding(0) var tT: texture_2d<f32>;
@group(2) @binding(1) var tV: texture_2d<f32>;
@group(2) @binding(2) var sLin: sampler;
@group(2) @binding(3) var sView: sampler;
@group(2) @binding(4) var outR: texture_storage_2d<rgba16float, write>;
${TRANS_READ}
${NIGHT_SKY_WGSL}
${STORM_FOG_WGSL}
${NOISE_WGSL}
${SNOW_WGSL}
// the mirrored land takes the world's night sky light, which is the sky as drawn (nightSkyShown, fix/snowline: one source
// for the sky draw and every ambient), and fades into it
fn skyRadiance(d: vec3f) -> vec3f {
  let eh = horizonElev(Rg + F.sky.z);
  return twilightSky(d, textureSampleLevel(tV, sView, skyViewUV(d, eh), 0.0).rgb * F.sky.x) + nightSkyShown(d);
}
fn skyRadianceShown(d: vec3f) -> vec3f {
  let eh = horizonElev(Rg + F.sky.z);
  return twilightSky(d, textureSampleLevel(tV, sView, skyViewUV(d, eh), 0.0).rgb * F.sky.x) + nightSkyShown(d);
}
const NB = ${REFLECT.bins}u; const EMAX = ${(REFLECT.maxDeg * Math.PI / 180).toFixed(6)}; const NS = ${REFLECT.steps}u;
var<workgroup> first: array<atomic<u32>, ${REFLECT.bins}>;
// one workgroup an azimuth, one thread a step out (latency, not arithmetic, bounds a serial march: 0.5 ms → 0.03 ms).
// A ray at elevation e from the mirror point runs under the water until it crosses the surface at t = eye / tan e; the
// first step past that whose ground stands above the ray is its hit (an atomicMin per bin)
@compute @workgroup_size(${REFLECT.steps}) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) i: u32) {
  if (i < NB) { atomicStore(&first[i], 0xffffu); }
  workgroupBarrier();
  let az = (f32(wg.x) + 0.5) / ${REFLECT.az}.0 * 2.0 * PI - PI;
  let dir = vec2f(cos(az), sin(az));
  let eye = max(F.cam.y, 0.5);   // the mirror point stands eye metres under the surface
  let t = ${REFLECT.t0.toFixed(1)} * pow(${REFLECT.grow}, f32(i));
  let xz = F.cam.xz + dir * t;
  let h = terrainHeight(xz.x, xz.y);
  let a = atan2(h + eye, t);
  for (var b = 1u; b < NB; b++) {
    let eb = EMAX * pow(f32(b) / f32(NB - 1u), 2.0);
    if (a >= eb && t * tan(eb) >= eye) { atomicMin(&first[b], i); }
  }
  workgroupBarrier();
  let s = normalize(F.sun.xyz);
  for (var b = 0u; b < NB; b++) {
    let f = atomicLoad(&first[b]);
    if (f == 0xffffu && i == 0u) { textureStore(outR, vec2i(i32(wg.x), i32(b)), vec4f(0.0)); }
    if (f != i) { continue; }
    // the ground here: its slope at a spacing that grows with the distance, its albedo by elevation and slope
    let rS = Rg + F.sky.z - F.cam.y * 0.001;
    let sunE = F.sky.x * transAt(rS, s.y) * step(0.0, raySphere(vec3f(0.0, rS, 0.0), s, Rg) * -1.0);
    let eSky = PI * 0.25 * (skyRadiance(vec3f(0.7071, 0.7071, 0.0)) + skyRadiance(vec3f(-0.7071, 0.7071, 0.0)) + skyRadiance(vec3f(0.0, 0.7071, 0.7071)) + skyRadiance(vec3f(0.0, 0.7071, -0.7071)));
    let haze = skyRadianceShown(normalize(vec3f(dir.x, 0.02, dir.y)));
    let e = max(t * 0.01, 8.0);
    let dx = (terrainHeight(xz.x + e, xz.y) - terrainHeight(xz.x - e, xz.y)) / (2.0 * e);
    let dz = (terrainHeight(xz.x, xz.y + e) - terrainHeight(xz.x, xz.y - e)) / (2.0 * e);
    let n = normalize(vec3f(-dx, 1.0, -dz));
    let steep = length(n.xz) / max(n.y, 1e-4);
    let elev = h + TU.season2.w;
    let rockW = max(smoothstep(TU.season2.z - 250.0, TU.season2.z, elev), smoothstep(0.85, 1.2, steep));
    let snow = snowCover(elev, n, 0.0, xz, TU.season.x, e);   // the summer snow (v2/terrain/snow.js), as the land's, at the sample's spacing
    var A = mix(${v3(ALBEDO.forest)} * 1.3, ${v3(ALBEDO.rock)}, rockW);
    A = mix(A, ${v3(ALBEDO.snow)}, snow);
    // the forest's crowns stand upright: at a low sun behind the eye they catch it face-on whatever the slope under them, and the
    // drawn crowns (render/forest.js: the needles' wrapped sun, their sunlit side lifted) read several times the canopy's flat
    // albedo then. The slope's cosine alone left a sunlit ridge black in the water at golden hour (the drawn ridge gold above
    // it). The lit share of a crown seen from the mirror point is (1 + cos phase) / 2, × REFLECT.crown by the low sun
    // (lowDeg); never below the slope's own term, so a high sun and a backlit ridge mirror as before
    let lowS = 1.0 - smoothstep(${Math.sin(REFLECT.lowDeg[0] * Math.PI / 180).toFixed(5)}, ${Math.sin(REFLECT.lowDeg[1] * Math.PI / 180).toFixed(5)}, s.y);
    let sH = normalize(vec2f(s.x, s.z) + vec2f(1e-5, 0.0));
    let crown = sqrt(max(1.0 - s.y * s.y, 0.0)) * (0.5 - 0.5 * dot(dir, sH)) * ${REFLECT.crown.toFixed(2)} * lowS * step(0.0, s.y);
    let sunK = mix(max(dot(n, s), 0.0), max(max(dot(n, s), 0.0), crown), (1.0 - rockW) * (1.0 - snow));
    var col = A * (sunE * sunK + eSky * (0.5 + 0.5 * n.y)) / PI;
    // the air over the mirrored path: the same medium as the terrain's aerial perspective (v2's extinction at the
    // lake's altitude, the horizon sky in that azimuth as the in-scattered light), then v1's mirror haze (src/water-
    // reflect.js hazeM 9 km): the reflected land fades toward the sky it stands under, so a far shore mirrors soft and
    // pale and the ridge line in the water is never darker than the land above it reads
    let Tair = exp(-medium(rS).ext * t * 0.001);
    col = mix(col * Tair + haze * (1.0 - Tair), haze, 1.0 - exp(-t / ${MIRROR_HAZE_M.toFixed(1)}));
    // fix(v2) frame look: the storm's mist on the mirrored land as on the land itself (the hit seen from the camera: sky.js
    // stormFog). Without it the fogged-out far ridges stood in the water as a black band across the bay's mouth
    col = mix(col, stormFogColour(), stormFog(vec3f(xz.x, h, xz.y)));
    textureStore(outR, vec2i(i32(wg.x), i32(b)), vec4f(col, 1.0));
  }
}`;

// the probe's points: the island, the bay (the head, the mouth, the walls), the basin (Tallac), the lake, the ring, and
// points inside each level's blend band (seeded, fixed)
export function probePoints(n = 256) {
  const pts = new Float32Array(n * 2);
  const fixed = [[0, 0], [-100, 40], [800, -560], [1050, -820], [-600, 250], [1690, -1270], [-1800, -900], [2500, 4200], [4200, -5200], [6000, -30000], [-30000, 5000], [40000, -40000], [-190, 0], [-2290, 0], [3300, 0], [0, 1780], [-10220, 0], [10200, 0]];
  let k = 0;
  for (const [x, z] of fixed) { pts[k++] = x; pts[k++] = z; }
  let s = 0x9e3779b9;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  while (k < n * 2) { const r = 40 * Math.exp(rnd() * Math.log(45000 / 40)), a = rnd() * 2 * Math.PI; pts[k++] = Math.round(r * Math.cos(a) * 8) / 8; pts[k++] = Math.round(r * Math.sin(a) * 8) / 8; }
  return pts;
}

// --- the GPU side ---
export function createTerrain({ device, reg, frameBGL, frameBG, U, frameStruct = wgslStruct(), sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', H, season, treeline, surfaceY0, errors = [], granite = 'full', bedBoulders = 'full', rock = 'off', meadow = 'off', under = false, stand = [], ground = null }) {   // stand: the start's own far stand (towns/format.js startStandOf)
  const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, ALL = VF | GPUShaderStage.COMPUTE;
  const nS = SLOTS.length, nC = COVER_SLOTS.length;
  const FR = GPUShaderStage.FRAGMENT, VX = GPUShaderStage.VERTEX;
  // the heights group (the water's group 3 and the probe's group 0): the level records and five height slots
  const hEntries = [{ binding: 0, visibility: ALL, buffer: { type: 'uniform' } }];
  for (let k = 0; k < nS; k++) hEntries.push({ binding: 1 + k, visibility: ALL, texture: { sampleType: 'uint' } });
  const hbgl = device.createBindGroupLayout({ label: 'terrain-heights', entries: hEntries });
  // Keep the shadow writer's heights group free of its own render target.
  const waterBGL = device.createBindGroupLayout({ label: 'water-terrain', entries: [
    ...hEntries,
    { binding: WB, visibility: VX, texture: { sampleType: 'depth' } },
    { binding: WB + 1, visibility: VX, sampler: { type: 'comparison' } },
    { binding: WB + 2, visibility: VX, buffer: { type: 'uniform' } },
  ] });
  // the terrain's own group 2: the records, the heights (vertex), the baked normal and albedo maps (fragment), the
  // instances. Per stage the sampled textures stay under WebGPU's 16 (fragment: 4 sky + 5 normal + 5 albedo; vertex:
  // 4 sky + 5 heights)
  const entries = [{ binding: 0, visibility: VF, buffer: { type: 'uniform' } }];
  // the bay's heights (slot BED_SLOT) also reach the fragment stage: the bed's refracted depth (bed.js bedHeightAt); one
  // more sampled texture there (the other four slots would pass WebGPU's 16 a stage)
  // ultra M2: the bay's heights reach the fragment stage as a storage buffer (B.bedH), not this texture: vertex only
  for (let k = 0; k < nS; k++) entries.push({ binding: 1 + k, visibility: VX, texture: { sampleType: 'uint' } });
  for (let k = 0; k < nS; k++) entries.push({ binding: B.maps + k, visibility: FR, texture: { sampleType: 'float' } });
  entries.push({ binding: B.sampler, visibility: FR, sampler: {} });
  entries.push({ binding: B.inst, visibility: VX, buffer: { type: 'read-only-storage' } });
  // M5c: the photo tiles, the detail set, the water's slopes, the shadow map, their samplers, the M5c and Shadow records
  // (fragment: 6 sky + 5 maps + 4 = 15 sampled textures of the stage's 16)
  entries.push({ binding: B.photo, visibility: FR, texture: { sampleType: 'float', viewDimension: '2d-array' } });
  entries.push({ binding: B.detail, visibility: FR, texture: { sampleType: 'float', viewDimension: '2d-array' } });
  entries.push({ binding: B.slope, visibility: FR, texture: { sampleType: 'float', viewDimension: '2d-array' } });
  entries.push({ binding: B.shadow, visibility: FR, texture: { sampleType: 'depth' } });
  entries.push({ binding: B.sPhoto, visibility: FR, sampler: {} });
  entries.push({ binding: B.sDetail, visibility: FR, sampler: {} });
  entries.push({ binding: B.sSlope, visibility: FR, sampler: {} });
  entries.push({ binding: B.sShadow, visibility: FR, sampler: { type: 'comparison' } });
  entries.push({ binding: B.m5c, visibility: FR, buffer: { type: 'uniform' } });
  entries.push({ binding: B.shadowU, visibility: FR, buffer: { type: 'uniform' } });
  entries.push({ binding: B.towns, visibility: FR, buffer: { type: 'read-only-storage' } });   // 10a
  entries.push({ binding: B.bedH, visibility: FR, buffer: { type: 'read-only-storage' } });   // ultra M2: the bay's codes (bedHeightAt)
  entries.push({ binding: B.caustic, visibility: FR, texture: { sampleType: 'float', viewDimension: '2d-array' } });   // ultra M2: the splatted caustics (render/caustics.js: the 12 m and 2.1 m cascades' layers; read with sSlope)
  entries.push({ binding: B.gust, visibility: VF, buffer: { type: 'uniform' } });   // the glider's drawn gusts (the vertex's band, the fragment's shade)
  entries.push({ binding: B.canopy, visibility: VF, buffer: { type: 'read-only-storage' } });   // T3: the canopy grid (render/canopy.js; a storage buffer: the fragment's 16 sampled textures are taken)
  entries.push({ binding: B.cmap, visibility: FR, buffer: { type: 'read-only-storage' } });   // air mode's canopy map
  const bgl = device.createBindGroupLayout({ label: 'terrain', entries });
  const sN = device.createSampler({ label: 'terrain-maps', magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const sPhoto = device.createSampler({ label: 'terrain-photo', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge', maxAnisotropy: 16 });   // (the air drape's read is anisotropic: drapeTier)
  const sDetail = device.createSampler({ label: 'terrain-detail', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 4 });
  const sSlope = device.createSampler({ label: 'terrain-slope', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
  const sShadowDflt = device.createSampler({ label: 'terrain-shadow-none', compare: 'less' });
  // M5c: the externals until attach(): 1 × 1 stand-ins (the photo and the detail off, the shadow off, flat water)
  const dummyArr = (label) => device.createTexture({ label, size: [1, 1, 2], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }).createView({ dimension: '2d-array' });
  const dummyDepth = device.createTexture({ label: 'terrain-shadow-none', size: [1, 1], format: 'depth32float', usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  const slopeNone = device.createTexture({ label: 'terrain-slope-none', size: [1, 1, 4], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING }).createView({ dimension: '2d-array' });
  const townsNone = device.createBuffer({ label: 'terrain-towns-none', size: 16, usage: GPUBufferUsage.STORAGE });   // 10a: no rasters until the towns' mask lands
  // ultra M2: the bay's codes for the fragment (a GPU copy of the slot's texture at its swap) and the caustics' stand-in
  // (1 × 1, every slice 1: flat water's light) until render/caustics.js attaches its texture
  const bedNone = device.createBuffer({ label: 'terrain-bed-heights-none', size: 16, usage: GPUBufferUsage.STORAGE });
  let bedBuf = null;
  const causticNone = device.createTexture({ label: 'terrain-caustic-none', size: [1, 1, 2], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: causticNone }, new Uint16Array(8).fill(0x3c00), { bytesPerRow: 8, rowsPerImage: 1 }, [1, 1, 2]);
  // the glider's drawn gusts (render/gustDraw.js): made here, read by the meadows and by the water (main.js hands it on: terrain.gust)
  const gust = createGustDraw(device), gustBuf = gust.buffer;
  const canopyNone = device.createBuffer({ label: 'terrain-canopy-none', size: 16, usage: GPUBufferUsage.STORAGE });   // T3: until the forest attaches its grid
  const ext = { canopy: null, photo: dummyArr('terrain-photo-none'), detail: dummyArr('terrain-detail-none'), slope: slopeNone, shadow: dummyDepth, sShadow: sShadowDflt, shadowU: null, towns: null, caustic: causticNone.createView({ dimension: '2d-array' }) };
  // the M5c record: the photo's two level records, the bed's look, the detail and photo switches (M5C_STRUCT)
  const m5cData = new Float32Array(32 + 8 * DRAPE.tiers);   // (the air drape's records after the bed's look)
  const m5cBuf = device.createBuffer({ label: 'terrain-m5c', size: m5cData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shadowNone = device.createBuffer({ label: 'terrain-shadow-none-u', size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const look = { bed: 1, caustics: 1, detail: 0, photo: 0, fine: 1, big: 1, drape: 0 };   // big: the big-boulder bed where it is compiled in (0 the lite layer, the in-page A/B)   // the bed's tint is v1's WATER_LOOK, fixed in render/bed.js (no knob); fine: the phone pass's shallows detail (1 the cobbles and the second caustic net, 0 v1's phone path)
  function writeM5c() {
    m5cData[16] = look.big; m5cData[19] = look.bed; m5cData[23] = look.caustics; m5cData[20] = look.fine;
    m5cData[24] = look.detail; m5cData[25] = look.photo; m5cData[29] = look.drape;
    device.queue.writeBuffer(m5cBuf, 0, m5cData);
  }
  // the bake: group 0 the grid (its record, its codes, the map it writes), group 1 the level records + the covers
  const C = GPUShaderStage.COMPUTE;
  const kbgl0 = device.createBindGroupLayout({ label: 'terrain-bake', entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform' } }, { binding: 1, visibility: C, texture: { sampleType: 'uint' } },
    { binding: 2, visibility: C, storageTexture: { access: 'write-only', format: 'rgba8unorm' } }] });
  const kbgl1 = device.createBindGroupLayout({ label: 'terrain-bake-cover', entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform' } }, ...COVER_SLOTS.map((s, k) => ({ binding: 1 + k, visibility: C, texture: { sampleType: 'uint' } }))] });

  const UFLOATS = (nS + nC) * 8 + 36;
  const forestU = [2500, 6000, 8000, 0];   // M5b: the cards' range (setForest): thin, fade, far, on (0 off, 1 on the boat, 2 in the air: each point's weight is then its own, airAt)
  const canopyU = [0, 0, 1, 1, 1, 0, 2, 1];   // T3: the canopy grid (x0, z0, 1 / texel, nx | nz, on, the cards' wmax, texel)
  const cmapU = [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1];   // air mode's canopy map (render/canopyMap.js U): off until its first map; [11] the air floor on
  const uData = new Float32Array(UFLOATS);
  const ubuf = device.createBuffer({ label: 'terrain-levels', size: UFLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const instBuf = device.createBuffer({ label: 'terrain-instances', size: TREE.maxInstances * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const dummy = (format) => device.createTexture({ label: `terrain-empty-${format}`, size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING });
  const emptyH = dummy('r16uint'), emptyC = dummy('r8uint'), emptyM = dummy('rgba8unorm');
  const tex = new Array(nS).fill(null), ctex = new Array(nC).fill(null), mtex = new Array(nS).fill(null);
  const grids = new Array(nS).fill(null), cgrids = new Array(nC).fill(null);

  const field = createHeightField(H);
  // audit W1: the height grids as they land, for a worker's own copy of the field (sim/windTex.js: the wind texture's terrain)
  const slotData = new Array(nS).fill(null), slotFns = [];
  const bounds = createBounds();
  let boundsVersion = 0;
  const selector = createSelector(bounds);
  const planes = new Float64Array(20);

  function writeLevels() {
    uData.fill(0);
    const put = (base, g) => { if (!g) return; uData[base] = g.x0; uData[base + 1] = g.z0; uData[base + 2] = 1 / g.step; uData[base + 3] = 1; uData[base + 4] = g.w; uData[base + 5] = g.h; uData[base + 6] = g.step; };
    for (let k = 0; k < nS; k++) put(k * 8, grids[k]);
    for (let k = 0; k < nC; k++) put((nS + k) * 8, cgrids[k]);
    let last = 0; for (let k = 0; k < nS; k++) if (grids[k]) last = k;
    const o = (nS + nC) * 8;
    uData[o] = H.offset; uData[o + 1] = H.step; uData[o + 2] = last;
    uData[o + 4] = season.snowLine; uData[o + 5] = season.fullM; uData[o + 6] = season.aspectM; uData[o + 7] = season.maxSlope;
    uData[o + 8] = season.grassDry; uData[o + 9] = season.bloom; uData[o + 10] = treeline; uData[o + 11] = surfaceY0;
    for (let i = 0; i < 4; i++) uData[o + 12 + i] = forestU[i];
    for (let i = 0; i < 8; i++) uData[o + 16 + i] = canopyU[i];
    for (let i = 0; i < 12; i++) uData[o + 24 + i] = cmapU[i];
    device.queue.writeBuffer(ubuf, 0, uData);
  }
  let bg = null, hbg = null, waterBG = null, cbg = null;
  function rebind() {
    const h = [{ binding: 0, resource: { buffer: ubuf } }];
    for (let k = 0; k < nS; k++) h.push({ binding: 1 + k, resource: (tex[k] ?? emptyH).createView() });
    hbg = device.createBindGroup({ label: 'terrain-heights', layout: hbgl, entries: h });
    waterBG = device.createBindGroup({ label: 'water-terrain', layout: waterBGL, entries: [
      ...h,
      { binding: WB, resource: ext.shadow },
      { binding: WB + 1, resource: ext.sShadow },
      { binding: WB + 2, resource: { buffer: ext.shadowU ?? shadowNone } },
    ] });
    const e = h.slice();
    for (let k = 0; k < nS; k++) e.push({ binding: B.maps + k, resource: (mtex[k] ?? emptyM).createView() });
    e.push({ binding: B.sampler, resource: sN });
    e.push({ binding: B.inst, resource: { buffer: instBuf } });
    e.push({ binding: B.photo, resource: ext.photo }); e.push({ binding: B.detail, resource: ext.detail }); e.push({ binding: B.slope, resource: ext.slope }); e.push({ binding: B.shadow, resource: ext.shadow });
    e.push({ binding: B.sPhoto, resource: sPhoto }); e.push({ binding: B.sDetail, resource: sDetail }); e.push({ binding: B.sSlope, resource: sSlope }); e.push({ binding: B.sShadow, resource: ext.sShadow });
    e.push({ binding: B.m5c, resource: { buffer: m5cBuf } }); e.push({ binding: B.shadowU, resource: { buffer: ext.shadowU ?? shadowNone } });
    e.push({ binding: B.towns, resource: { buffer: ext.towns ?? townsNone } });   // 10a
    e.push({ binding: B.bedH, resource: { buffer: bedBuf ?? bedNone } }); e.push({ binding: B.caustic, resource: ext.caustic });   // ultra M2
    e.push({ binding: B.canopy, resource: { buffer: ext.canopy?.buffer ?? canopyNone } });   // T3
    e.push({ binding: B.gust, resource: { buffer: gustBuf } });
    e.push({ binding: B.cmap, resource: { buffer: ext.canopyMap?.buffer ?? canopyNone } });
    bg = device.createBindGroup({ label: 'terrain', layout: bgl, entries: e });
    const c = [{ binding: 0, resource: { buffer: ubuf } }];
    for (let k = 0; k < nC; k++) c.push({ binding: 1 + k, resource: (ctex[k] ?? emptyC).createView() });
    cbg = device.createBindGroup({ label: 'terrain-bake-cover', layout: kbgl1, entries: c });
  }
  // a height grid's map (normal + cavity | albedo + forest share, side by side), baked when it swaps in and again when a
  // cover grid lands (their own encoder and submit: a stream event, not a frame). Returns the map texture.
  const kpBuf = device.createBuffer({ label: 'terrain-bake-params', size: 256 * nS, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let bakes = 0;
  function bake(k, g, src) {
    const tm = device.createTexture({ label: `terrain-maps-${g.slot}-${g.variant}`, size: [2 * g.w, g.h], format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    device.queue.writeBuffer(kpBuf, 256 * k, new Float32Array([g.step, H.step, g.w, g.h, g.x0, g.z0, H.offset, 0]));
    const b0 = device.createBindGroup({ layout: kbgl0, entries: [{ binding: 0, resource: { buffer: kpBuf, offset: 256 * k, size: 32 } }, { binding: 1, resource: src.createView() }, { binding: 2, resource: tm.createView() }] });
    const enc = device.createCommandEncoder({ label: 'terrain-bake' });
    const pass = enc.beginComputePass({ label: 'terrain-bake' });
    pass.setPipeline(reg.get('terrain-bake')); pass.setBindGroup(0, b0); pass.setBindGroup(1, cbg); pass.dispatchWorkgroups(Math.ceil(g.w / 8), Math.ceil(g.h / 8)); pass.end();
    device.queue.submit([enc.finish()]);
    bakes++;
    return tm;
  }
  // ultra M2: the bay slot's codes into a storage buffer for the fragment stage (one GPU copy at the swap, its own submit:
  // a stream event, never a frame); the old buffer goes once the new one is bound
  function copyBed(g) {
    const lay = bedPackLayout(g.w, g.h);
    const nb = device.createBuffer({ label: `terrain-bed-heights-${g.variant}`, size: lay.bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const enc = device.createCommandEncoder({ label: 'terrain-bed-heights' });
    enc.copyTextureToBuffer({ texture: tex[BED_SLOT] }, { buffer: nb, bytesPerRow: lay.bytesPerRow, rowsPerImage: g.h }, [g.w, g.h, 1]);
    device.queue.submit([enc.finish()]);
    bedBuf?.destroy(); bedBuf = nb;
  }
  function bakeInto(k) { const tm = bake(k, grids[k], tex[k]); mtex[k]?.destroy(); mtex[k] = tm; }

  // pipelines (built with every other at load)
  const drawSource = TERRAIN_DRAW_WGSL(frameStruct, { granite, bedBoulders, rock, meadow, stand, ground });
  const mDraw = reg.shader('terrain', drawSource);
  const dayDesc = { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: mDraw, entryPoint: 'vs' }, fragment: { module: mDraw, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } };
  reg.add('terrain', dayDesc);
  addDaylight(reg, 'terrain-day', dayDesc, drawSource);
  if (under) {   // phase 2a: the bed from under the water (a module of its own; the deferred 'under' group)
    const prevU = reg.group?.('under');
    const mU = reg.shader('terrain-under', TERRAIN_DRAW_WGSL(frameStruct, { granite, bedBoulders, rock, meadow, stand, ground }) + TERRAIN_UNDER_WGSL());
    reg.add('terrain-under', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: mU, entryPoint: 'vs' }, fragment: { module: mU, entryPoint: 'fsUnder', targets: [hdrTarget] },
      primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
    if (prevU != null) reg.group(prevU);
  }
  const probePts = probePoints();
  const pbgl = device.createBindGroupLayout({ label: 'terrain-probe', entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }] });
  // ultra M2: the bay's codes in the buffer against the texture (runBedProbe; built with the rest at load)
  const bpbgl = device.createBindGroupLayout({ label: 'terrain-bed-probe', entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }, { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }] });
  // perf(v2) iOS pipelines: the two probes (checks, never drawn) are their own group, built after the first frame; a probe
  // waits for it (whenReady)
  const probeGroup = reg.group?.('probes');
  const mBedProbe = reg.shader('terrain-bed-probe', BED_PACK_PROBE_WGSL);
  reg.add('terrain-bed-probe', { layout: device.createPipelineLayout({ bindGroupLayouts: [hbgl, bpbgl] }), compute: { module: mBedProbe, entryPoint: 'main' } });
  const mProbe = reg.shader('terrain-probe', TERRAIN_PROBE_WGSL);
  reg.add('terrain-probe', { layout: device.createPipelineLayout({ bindGroupLayouts: [hbgl, pbgl] }), compute: { module: mProbe, entryPoint: 'main' } });
  if (probeGroup != null) reg.group(probeGroup);
  const probesIn = () => reg.whenReady?.('probes');
  // the mirror's horizon texture and its pipeline (dispatched in the aerial pass: runReflect)
  const reflTex = device.createTexture({ label: 'terrain-reflect', size: [REFLECT.az, REFLECT.bins], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const rbgl = device.createBindGroupLayout({ label: 'terrain-reflect', entries: [{ binding: 0, visibility: C, texture: {} }, { binding: 1, visibility: C, texture: {} }, { binding: 2, visibility: C, sampler: {} }, { binding: 3, visibility: C, sampler: {} },
    { binding: 4, visibility: C, storageTexture: { access: 'write-only', format: 'rgba16float' } }] });
  const sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const sView = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'clamp-to-edge' });
  const rbg = device.createBindGroup({ layout: rbgl, entries: [{ binding: 0, resource: sky.textures.tT.createView() }, { binding: 1, resource: sky.textures.tV.createView() }, { binding: 2, resource: sLin }, { binding: 3, resource: sView }, { binding: 4, resource: reflTex.createView() }] });
  const mRefl = reg.shader('terrain-reflect', REFLECT_WGSL(frameStruct));
  reg.add('terrain-reflect', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, hbgl, rbgl] }), compute: { module: mRefl, entryPoint: 'main' } });
  const mBake = reg.shader('terrain-bake', BAKE_WGSL);
  reg.add('terrain-bake', { layout: device.createPipelineLayout({ bindGroupLayouts: [kbgl0, kbgl1] }), compute: { module: mBake, entryPoint: 'main' } });

  // the patch: 33 × 33 vertices (positions come from the instance and the vertex index), one index buffer
  const quads = PATCH * PATCH, idx = new Uint16Array(quads * 6), M1 = PATCH + 1;
  for (let j = 0, o = 0; j < PATCH; j++) for (let i = 0; i < PATCH; i++) {
    const v0 = j * M1 + i, v1 = v0 + 1, v2 = v0 + M1, v3 = v2 + 1;
    // split along the diagonal that alternates (a crossed lattice reads less as a grid on ridges)
    if ((i + j) & 1) { idx[o++] = v0; idx[o++] = v2; idx[o++] = v1; idx[o++] = v1; idx[o++] = v2; idx[o++] = v3; }
    else { idx[o++] = v0; idx[o++] = v2; idx[o++] = v3; idx[o++] = v0; idx[o++] = v3; idx[o++] = v1; }
  }
  const ibuf = device.createBuffer({ label: 'terrain-patch', size: idx.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(ibuf, 0, idx);

  // --- the stream: worker → upload queue → swap ---
  const stats = { bytes: 0, firstBytes: 0, files: 0, swaps: 0, uploads: 0, uploadBytes: 0, decodeMs: 0, landMsMax: 0, swapMsMax: 0, stage: -1, done: false, log: [] };
  const queue = [];   // { grid, codes, target, row, rows, bpt }
  let worker = null, nextId = 1;
  const pending = new Map();
  function ensureWorker() {
    if (worker) return worker;
    lmPoint('worker.terrain');
    worker = new Worker(new URL('../terrain/worker.js', import.meta.url), { type: 'module', name: 'velia-terrain' });
    worker.onmessage = (e) => { lmPoint('worker.terrain.reply'); const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data); };
    worker.onerror = (e) => { errors.push(`terrain worker: ${e.message}`); };
    return worker;
  }
  // perf/v2-phone-load: the first stage's files fetched by the page (prefetch), before the world build's long task, so
  // the download runs while the main thread builds (a module worker boots only when the main thread is free); the bytes
  // go to the worker (transferred), which decodes them as if it had fetched them itself
  const early = new Map();   // url → Promise<ArrayBuffer | null>
  const fetchGrid = async (grid, url) => {
    const pre = early.get(url); early.delete(url);
    const buf = pre ? await pre : null;
    return new Promise((resolve, reject) => {
      const id = nextId++; pending.set(id, { resolve, reject });
      ensureWorker().postMessage({ id, url, buf, grid: { kind: grid.kind, w: grid.w, h: grid.h, x0: grid.x0, z0: grid.z0, step: grid.step }, H, cells: { ox: TREE.origin, oz: TREE.origin, cell: TREE.cell } }, buf ? [buf] : []);
    });
  };
  // a landed grid: its bounds now (conservative at once), its texture made and queued for slices
  function land(grid, msg, first) {
    const t0 = performance.now();
    stats.bytes += msg.bytes; stats.files++; stats.decodeMs += msg.ms;
    if (first) stats.firstBytes += msg.bytes;
    if (msg.bounds) { bounds.merge(msg.bounds); boundsVersion++; }
    const isH = grid.kind === 'h', bpt = isH ? 2 : 1;
    const target = device.createTexture({ label: `terrain-${grid.slot}-${grid.variant}`, size: [grid.w, grid.h], format: isH ? 'r16uint' : 'r8uint', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | (isH ? GPUTextureUsage.COPY_SRC : 0) });   // ultra M2: a height grid may be copied (the bay's codes for the fragment)
    queue.push({ grid, codes: msg.codes, target, row: 0, bpt });
    const ms = performance.now() - t0; stats.landMsMax = Math.max(stats.landMsMax, ms);
    stats.log.push(`${grid.file} ${(msg.bytes / 1024).toFixed(0)} KB ${msg.ms.toFixed(0)} ms`);
  }
  function swap(job) {
    const t0 = performance.now();
    swapOne(job);
    stats.swapMsMax = Math.max(stats.swapMsMax, performance.now() - t0);
  }
  function swapOne(job) {
    const g = job.grid;
    if (g.kind === 'h') {
      const k = SLOTS.indexOf(g.slot);
      // a coarser variant never replaces a finer one that is already in (stages land in order, but be sure)
      if (grids[k] && grids[k].step < g.step) { job.target.destroy(); return; }
      tex[k]?.destroy(); tex[k] = job.target; grids[k] = g; field.setSlot(k, g, job.codes);
      if (k === BED_SLOT) copyBed(g);   // ultra M2: the fragment's copy of the bay's codes
      slotData[k] = { k, grid: g, codes: job.codes }; for (const fn of slotFns) fn(slotData[k]);
      writeLevels(); rebind();
      if (ready) bakeInto(k); else { mtex[k]?.destroy(); mtex[k] = null; }   // before the pipelines exist (stage 0): baked in ready()
    } else {
      const k = COVER_SLOTS.indexOf(g.slot);
      ctex[k]?.destroy(); ctex[k] = job.target; cgrids[k] = g;
      writeLevels(); rebind();
      if (ready) for (let s = 0; s < nS; s++) if (tex[s]) bakeInto(s);   // the albedo reads the cover: every held grid again
    }
    stats.swaps++;
    rebind();
  }
  // upload up to `budget` bytes of the queue's head; a finished grid swaps in; returns the bytes written
  function pump(budget = UPLOAD_BYTES) {
    let done = 0;
    while (queue.length && done < budget) {
      const j = queue[0], g = j.grid, rowBytes = g.w * j.bpt;
      const rows = Math.max(1, Math.min(g.h - j.row, Math.floor((budget - done) / rowBytes)));
      device.queue.writeTexture({ texture: j.target, origin: [0, j.row, 0] }, j.codes, { offset: j.row * rowBytes, bytesPerRow: rowBytes, rowsPerImage: rows }, [g.w, rows, 1]);
      j.row += rows; done += rows * rowBytes; stats.uploads++; stats.uploadBytes += rows * rowBytes;
      if (j.row >= g.h) { queue.shift(); swap(j); }
    }
    return done;
  }
  // fetch one stage (its files in parallel); each grid queues as it lands
  async function loadStage(stage, base, first = false) {
    await Promise.all(stage.map(async (g) => land(g, await fetchGrid(g, new URL(g.src ?? g.file, base).href), first)));
  }

  let ready = false;
  writeLevels(); writeM5c(); rebind();
  let probe = null, probeBG = null, probeOut = null, probeRead = null;
  return {
    bgl, hbgl, waterBGL, field, bounds, selector, stats, triangles: 0, look,
    get boundsVersion() { return boundsVersion; },
    gust,   // the glider's drawn gusts (render/gustDraw.js createGustDraw): the water binds it too, the glider writes it
    heightScale: H,   // audit W1: the codes' offset and step (createHeightField's H)
    onSlot(fn) { slotFns.push(fn); for (const d of slotData) if (d) fn(d); },   // audit W1: every height grid, now and as each lands
    patch: { index: ibuf, count: idx.length },   // M5c: the shadow pass draws the same patch
    coverBGL: kbgl1, get coverBindGroup() { return cbg; },   // M5b: the forest's scatter reads the cover grids as the bake does
    // M5c: the externals the draw reads (render/ground.js: the photo tiles and the detail set; render/water.js: the slope
    // cascades; render/shadow.js: the map, its sampler, its record); all before the first frame, then a rebind
    attach({ photo, detail, slope, shadow, sShadow, shadowU, towns, caustic, canopy, canopyMap } = {}) {
      if (canopyMap) ext.canopyMap = canopyMap;   // air mode's canopy map (render/canopyMap.js); its record comes with setCanopyMap
      if (canopy) { ext.canopy = canopy; const G = canopy.G; canopyU.splice(0, 8, G.x0, G.z0, 1 / G.texel, G.nx, G.nz, 1, canopyU[6], G.texel); writeLevels(); }   // T3: render/canopy.js's grid
      if (photo) ext.photo = photo; if (detail) ext.detail = detail; if (slope) ext.slope = slope;
      if (caustic) ext.caustic = caustic;   // ultra M2: render/caustics.js's texture
      if (towns) ext.towns = towns;   // 10a: the towns' mask buffer (render/towns.js), when it lands
      if (shadow) ext.shadow = shadow; if (sShadow) ext.sShadow = sShadow; if (shadowU) ext.shadowU = shadowU;
      rebind();
    },
    // M5c: the photo's level records (render/ground.js): x0, z0, texel, on, w, h, tile, layer
    setPhotoLevel(l, { x0, z0, texel, w, h, tile, layer, on = 1 }) {
      const o = l * 8; m5cData[o] = x0; m5cData[o + 1] = z0; m5cData[o + 2] = 1 / texel; m5cData[o + 3] = on; m5cData[o + 4] = w; m5cData[o + 5] = h; m5cData[o + 6] = tile; m5cData[o + 7] = layer;
      writeM5c();
    },
    setDrapeTier(i, rec) { m5cData.set(rec, 32 + i * 8); writeM5c(); },   // the air drape's tier i (terrain/photo.js drapeRecord)
    setLook(o) { Object.assign(look, o); writeM5c(); },
    setViewingWell(x = 0, z = 0, heading = 0, halfW = 0, halfL = 0) {
      if (!halfW && !m5cData[30]) return;
      m5cData[17] = x; m5cData[18] = z;
      m5cData[21] = Math.sin(heading); m5cData[22] = -Math.cos(heading);
      m5cData[30] = halfW; m5cData[31] = halfL;
      writeM5c();
    },
    // M5b: the forest's card range (v2/forest/lod.js FOREST): the floor shows under the drawn trees, the canopy past them
    // T3: the cards' wmax (the canopy takes what they leave)
    setForest(L, on) { forestU[0] = L.thin; forestU[1] = L.fade; forestU[2] = L.far; forestU[3] = on ? (L.flying ? 2 : 1) : 0; canopyU[6] = L.wmax ?? 2; writeLevels(); },
    // air mode's canopy map's record (render/canopyMap.js U), when a new map is in, while it fades in, or when it goes off
    setCanopyMap(u) { for (let i = 0; i < 11; i++) cmapU[i] = u[i]; writeLevels(); },
    setAirFloor(on) { cmapU[11] = on ? 1 : 0; writeLevels(); },   // measurement only (forest.js setAirParts): the air floor's terms off
    setCanopyOn(on) { if (ext.canopy) { canopyU[5] = on ? 1 : 0; writeLevels(); } },   // T3: the in-page A/B (the canopy layer off and on, the same frame)
    get bindGroup() { return bg; },
    get bakes() { return bakes; },
    get waterBindGroup() { return waterBG; },
    get heightsBindGroup() { return hbg; },
    // after buildAll(): bake the normal maps of the grids that landed before the pipelines existed
    ready() {
      ready = true;
      for (let k = 0; k < nS; k++) if (tex[k]) bakeInto(k);
      rebind();
    },
    get queued() { return queue.length; },
    get grids() { return grids.map((g) => (g ? `${g.slot}:${g.step}` : null)); },
    // perf/v2-phone-load: the first stage's requests out now (and the worker made), ahead of start(); a failed early fetch
    // leaves the file to the worker (its own fetch, its own error)
    prefetch(stage, base) {
      for (const g of stage) {
        const url = new URL(g.src ?? g.file, base).href;
        if (!early.has(url)) early.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
      }
      ensureWorker();
    },
    // stage 0 in full before the first frame (fetch, decode, upload, swap: no budget), the rest later (stream())
    async start(stages, base) {
      stats.stage = 0;
      await loadStage(stages[0], base, true);
      while (queue.length) pump(Infinity);
      return stats;
    },
    // the rest, stage by stage, in the background; uploads go out through pump() a slice a frame (budget Infinity: at once)
    async stream(stages, base, { budget = UPLOAD_BYTES, onStage } = {}) {
      for (let s = 1; s < stages.length; s++) { stats.stage = s; await loadStage(stages[s], base); onStage?.(s); }
      if (budget === Infinity) while (queue.length) pump(Infinity);
      stats.streamed = true;
    },
    pump,
    // per frame: the node quadrants for this camera into the instance buffer (one writeBuffer of count × 16 bytes)
    select(eye, viewProj) {
      frustumPlanes(viewProj, planes);
      const n = selector.select(eye, planes);
      if (n) device.queue.writeBuffer(instBuf, 0, selector.inst.buffer, 0, n * 16);
      this.triangles = n * quads * 2;
      return n;
    },
    draw(pass, c) {
      const n = selector.count; if (!n) return;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.setPipeline(reg.get(!UNDER_STATE.split && !UNDER_STATE.on && dayFrame(U) && reg.has?.('terrain-day') ? 'terrain-day' : underPipe(reg, 'terrain'))); pass.setIndexBuffer(ibuf, 'uint16'); pass.drawIndexed(idx.length, n); c.calls++; c.triangles += n * quads * 2;
    },
    // the GPU's heights at the probe points vs the CPU twin (call when the stream is done; one dispatch, one read)
    async runProbe() {
      await probesIn();
      if (!probe) {
        const pb = device.createBuffer({ label: 'terrain-probe-pts', size: probePts.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        device.queue.writeBuffer(pb, 0, probePts);
        probeOut = device.createBuffer({ label: 'terrain-probe-out', size: probePts.length * 2, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
        probeRead = device.createBuffer({ label: 'terrain-probe-read', size: probePts.length * 2, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        probeBG = device.createBindGroup({ layout: pbgl, entries: [{ binding: 0, resource: { buffer: pb } }, { binding: 1, resource: { buffer: probeOut } }] });
        probe = true;
      }
      const enc = device.createCommandEncoder({ label: 'terrain-probe' });
      const pass = enc.beginComputePass(); pass.setPipeline(reg.get('terrain-probe')); pass.setBindGroup(0, hbg); pass.setBindGroup(1, probeBG); pass.dispatchWorkgroups(Math.ceil(probePts.length / 2 / 64)); pass.end();
      enc.copyBufferToBuffer(probeOut, 0, probeRead, 0, probePts.length * 2);
      device.queue.submit([enc.finish()]);
      await probeRead.mapAsync(GPUMapMode.READ);
      const gpu = new Float32Array(probeRead.getMappedRange().slice(0));
      probeRead.unmap();
      let maxErr = 0, at = null;
      for (let i = 0; i < gpu.length; i++) { const cpu = field.height(probePts[2 * i], probePts[2 * i + 1]), err = Math.abs(cpu - gpu[i]); if (err > maxErr) { maxErr = err; at = [probePts[2 * i], probePts[2 * i + 1], +cpu.toFixed(3), +gpu[i].toFixed(3)]; } }
      return { n: gpu.length, maxErrM: +maxErr.toFixed(4), worst: at };
    },
    // ultra M2: the bay's codes as the bed's fragment reads them (the storage buffer) against the slot's texture: every
    // texel, and the bilinear height at the probe points; { texels, texelsDiffer, heights, heightsDiffer, w, h } (a page test)
    async runBedProbe() {
      const g = grids[BED_SLOT]; if (!g || !bedBuf) return null;
      await probesIn();
      const pb = device.createBuffer({ label: 'terrain-bed-probe-pts', size: probePts.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(pb, 0, probePts);
      const out = device.createBuffer({ label: 'terrain-bed-probe-out', size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
      const rd = device.createBuffer({ label: 'terrain-bed-probe-read', size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const b1 = device.createBindGroup({ layout: bpbgl, entries: [{ binding: 0, resource: { buffer: pb } }, { binding: 1, resource: { buffer: out } }, { binding: 2, resource: { buffer: bedBuf } }] });
      const enc = device.createCommandEncoder({ label: 'terrain-bed-probe' });
      const pass = enc.beginComputePass(); pass.setPipeline(reg.get('terrain-bed-probe')); pass.setBindGroup(0, hbg); pass.setBindGroup(1, b1); pass.dispatchWorkgroups(64); pass.end();
      enc.copyBufferToBuffer(out, 0, rd, 0, 16);
      device.queue.submit([enc.finish()]);
      await rd.mapAsync(GPUMapMode.READ);
      const [texelsDiffer, texels, heightsDiffer, heights] = new Uint32Array(rd.getMappedRange().slice(0));
      rd.unmap(); pb.destroy(); out.destroy(); rd.destroy();
      return { texels, texelsDiffer, heights, heightsDiffer, w: g.w, h: g.h, step: g.step };
    },
    reflectView: reflTex.createView(),
    // every frame, in the aerial pass: the mirror's horizon for this camera
    runReflect(pass, c) {
      pass.setPipeline(reg.get('terrain-reflect')); pass.setBindGroup(0, frameBG, [U.byteOffset]); pass.setBindGroup(1, hbg); pass.setBindGroup(2, rbg);
      pass.dispatchWorkgroups(REFLECT.az); c.dispatches++;
    },
    stop() { worker?.terminate(); worker = null; },
  };
}
