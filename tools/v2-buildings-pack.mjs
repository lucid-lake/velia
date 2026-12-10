// Phase B of the South Lake birthplace: the lake's buildings and the south shore's landmarks packed for v2.
//   node tools/v2-buildings-pack.mjs [--check]
// Input: OpenStreetMap's footprints in data/geo/tahoe-towns.json (ODbL; each an oriented box with its eaves' and ridge's
// heights from building:levels or height, else a default by type, its kind and, for the Stateline high-rises, a facade and
// their towers' floors from public sources), its aerialways (the gondola from Stateline) and its marinas and piers (Ski Run
// Marina's docks). Projected into the world frame as v1's towns are (UTM 10N → lon/lat → the shared projection).
// Output (v2/towns/buildings.js has the format): v2/assets/towns/buildings-lake.vbd.gz, buildings-south.vbd.gz and buildings-north.vbd.gz.
//   lake    the bay's buildings, every big building round the lake (a footprint of BIG_M2 or more, the mid- and high-rises,
//           the Stateline towers among them) and the gondola (its terminals, pylons, two cables and cabins)
//   south   the south shore's other buildings (inside SETS.south.box) and the boats in the marina's slips
//   north   the north shore's other buildings (inside SETS.north.box: Tahoe City, Kings Beach, Incline Village)
// The night's extra lights for the south (the towers' facades, the docks) are tools/v2-lights-pack.mjs's lights-south.bin,
// from southLights() here. No names: the data carries kinds and generic ids only, and no record has a sign or a word.
// --check (and v2/tests/buildings.test.mjs) compares the decoded content with a fresh pack (zlib builds differ in bytes).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { encodeBuildings, decodeBuildings, KIND, MODE, CLASS, SETS, BIG_M2, PART_ID, STYLE, LAKE_FACING, LAKE_END, IN_FOREST, SIG_SHIFT, TOWER_ROLE, TOWER_LOOK, SIGN_LAKE, groundBox, hash, inBox, TC_MARINA_BOX } from '../v2/towns/buildings.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'v2/assets/towns');
const DEG = Math.PI / 180;

export const RULES = Object.freeze({
  regionMarginM: 4000,     // a region with a birthplace keeps every building within its circle and this much round it (the lake set)
  inLakeM: 0.3,            // a footprint whose every corner is under this (m over the lake) is a pier house or not real ground yet: left out
  farH: 40,                // m: a building this tall (or a high-rise) draws to the far range
  lit: Object.freeze({ [KIND.high]: 0.7, [KIND.mid]: 0.4, [KIND.low]: 0.3 }),   // v1's lit window shares at night; the towers brighter (0.55 in v1)
  gondola: Object.freeze({ spacingM: 220, headM: 18, clearM: 10, gaugeM: 6, cableM: 0.5, cabinEveryM: 110, cabinDropM: 3.2, cabin: [2.4, 2.6, 2.4],
    pylon: [2.0, 2.0], arm: [1.0, 0.8, 8.0], bottom: [36, 18, 12], top: [28, 16, 10] }),
  // the south shore's houses (survey of Lakeside Park and the Tourist Core plan: mostly one storey under a dominant steep roof;
  // roofs 8/12 to 12/12, the roof at least 45 % of the height). OSM carries no levels here, so the towns tool's storey roll (55 %
  // two storeys) is redone: two storeys only on a big footprint and wide enough to carry the roof share, a share of those
  house: Object.freeze({ rolled: [3.5, 6.5], oneM: 3.2, lowM: 2.6, twoM: 6.1, twoShare: 0.3, twoMinM2: 150, pitch: [8 / 12, 12 / 12], roofShare: 0.45 }),
  lakeside: Object.freeze({ m: 150, stepM: 10, bearings: 24, waterM: -0.3 }),   // a house this near the lake faces it (render/buildings.js HOUSE.lakeM)
  // a building in the forest (outside the surveyed towns): at least `crowns` of the lidar's crowns (terrain/forest/treetops.tps,
  // USGS 3DEP, public domain) of minH or taller within radiusM. Emerald Bay's are private houses in the pines, the State Park's
  // entrance station and Eagle Point's homes (OSM landuse residential): each a house under the canopy (render/buildings.js
  // HOUSE.forest), a big low footprint there a big house under a pitched roof (OSM's 'low' is its size, not a shop)
  forest: Object.freeze({ radiusM: 40, minH: 8, crowns: 20, pitch: 8 / 12, maxRoofM: 4 }),
  // OSM footprints a landmark draws itself: each keeps its record's place in its set as a speck far under the ground (every other
  // record keeps its index, so its hashed colours and yard). Vikingsholm's visitor centre (OSM way 855154112, the house's duplex
  // of 1929: tools/vikingsholm.mjs VIKINGSHOLM.duplex stands on its footprint)
  landmarkOwn: Object.freeze([Object.freeze({ at: Object.freeze([-538.0, 325.3]), what: 'Vikingsholm\'s duplex' })]),
  types: Object.freeze({ maxM: 20, marginM: 4, maxLenM: 90, maxWidM: 30, tints: [0, 2, 4, 5, 7, 8],
    motel: Object.freeze({ levels: [1, 2], storeyM: 2.9, extraM: 0.5, pitch: 4 / 12, maxRoofM: 3.5 }),
    hotel: Object.freeze({ levels: [3, 3], storeyM: 3.1, extraM: 0.7, pitch: 9 / 12, maxRoofM: 8 }),
    condo: Object.freeze({ levels: [2, 3], storeyM: 2.9, extraM: 0.5, pitch: 10 / 12, maxRoofM: 6.5 }) }),
  // the Stateline casino towers' own looks (v2/towns/buildings.js TOWER_LOOK): each OSM tower box by its centre (UTM 10N, m from
  // the data's origin, within atM) and its look; the tower heights stay OSM's (19, 18, about 15 and 17 floors)
  towers: Object.freeze({ atM: 15, list: Object.freeze([
    Object.freeze({ at: [34906, 26810], sig: 1 }),
    Object.freeze({ at: [35065, 26712], sig: 2 }),
    Object.freeze({ at: [35037, 27031], sig: 3 }),
    Object.freeze({ at: [35240, 26956], sig: 4 }),
  ]) }),
  // Tahoe City Marina: its floating docks drawn from OSM's lines (the boats in its slips and on the buoy fields are the moored fleet's:
  // tools/v2-moored-pack.mjs)
  // Tahoe City's houses take the south shore's survey rules (cabins under a dominant steep roof, the lakeside ones facing the
  // water) inside townBox; the condo groups of Tahoe Tavern and Tavern Shores (OSM landuse=residential, 2-3 storeys, dark wood,
  // decks to the lake) inside condoBox take the condo type
  tahoeCity: Object.freeze({ townBox: Object.freeze([-4300, -1900, -25600, -22000]), condoBox: Object.freeze([-3910, -3320, -23600, -22660]), condoMinM2: 150,
    // the marina's buildings by the aerial (their roofs' colours)
    // the waterfront row on N Lake Blvd (restaurants and shops on decks over the beach, between the dam and the marina): the low
    // blocks within frontM of the lake there take the condo look (dark wood, gables, decks to the water)
    frontBox: Object.freeze([-3720, -2900, -24450, -23850]), frontM: 90, flatM2: 1100,
    // the town's parking lots (OSM's landuse parking inside the town): cars in rows, a July afternoon's share of the stalls taken
    fuel: Object.freeze({ at: Object.freeze([-3058, -24210]), dir: Object.freeze([0.715, 0.699]), len: 30, wid: 12 }),   // dir: along the E dock (unit, world x and z)
    huts: Object.freeze([Object.freeze({ at: Object.freeze([-3490, -23719]), yaw: Math.atan2(-(-23714 + 23765), -3479 + 3612), len: 6, wid: 4.5, h: 2.6, roof: 1.6, y: 1.2 })]),
    cars: Object.freeze({ stallW: 2.7, stallL: 5.4, aisleM: 7.0, fill: 0.62, size: Object.freeze([4.6, 1.85, 1.45]), edgeM: 2.0, maxSlope: 0.12 }),
    lodges: Object.freeze([Object.freeze({ at: Object.freeze([-3232, -24175]), roof: 9 }), Object.freeze({ at: Object.freeze([-3275, -24155]), roof: 9 })]),   // the marina's lodge (L-shaped) and the long building beside it, both under green metal in the 2022 aerial
    boatworks: Object.freeze({ at: Object.freeze([-3162, -24252]), roof: 7 }),   // the Boatworks building: wood walls under a big pale roof (the aerial)
    // the town's materials (the reference photos and the 2022 aerial: weathered cedar, grey-green and brown board; pale grey and tan
    // composite roofs on the commercial strip, some standing-seam green and rust-red metal): wall and roof palette indices (WALLS 9-11,
    // ROOFS 7-10) by share; the big low blocks of the strip take the low commercial look (the motel type: one or two storeys, a low roof)
    walls: Object.freeze([[9, 0.4], [10, 0.3], [11, 0.3]]), roofs: Object.freeze([[7, 0.38], [8, 0.3], [9, 0.18], [10, 0.14]]), strip: true,
    box: TC_MARINA_BOX, deckH: 0.45, deckY: 0.12, spineW: 2.2, fingerW: 0.9, breakW: 3.2, finger: [3.5, 11] }),
  marina: Object.freeze({ pitchM: 3.6, gapM: 0.6, deckHalfM: 1.25, minDepthM: 1.2, fill: 0.8, len: [6, 9.5], beam: 0.34, draftM: 0.35, freeM: 0.8, mastShare: 0.4 }),
});

// --- the inputs ---
export async function inputs() {
  const { loadTownsData } = await import('../classic/src/towns-layout.js');
  const { fromUTM } = await import('../src/sim/geo/utm.js');
  const { makeGeo } = await import('../src/sim/geo.js');
  const { CURRENT_WATERS } = await import('../src/sim/waters/current.js');
  const { loadTerrain, makeSampler } = await import('../src/sim/terrain-data.js');
  const data = await loadTownsData(), g = makeGeo(CURRENT_WATERS), S = makeSampler(await loadTerrain('full'));
  const [E0, N0] = data.origin;
  const toW = (e, n) => { const q = fromUTM(e + E0, n + N0); return g.lonLatToWorld(q.lon, q.lat); };
  const types = JSON.parse(readFileSync(resolve(ROOT, 'data/geo/lakeside-types.json'), 'utf8')).points.map(([lat, lon, type, levels]) => { const [x, z] = g.lonLatToWorld(lon, lat); return { x, z, type, levels }; });
  // Tahoe City's boats sit on the water the page draws there: the region level's 4 m bed (v1's coarse grid reads the shelf as dry)
  const { regionDepths } = await import('./birthplace-check.mjs');
  const tcDepth = (await regionDepths(CURRENT_WATERS))['tahoe-city'] ?? null;
  // the forest round a building: the lidar's crowns (v1's treetops, as tools/v2-forest-pack.mjs reads them)
  const { decodeTops, forEachTop } = await import('../classic/src/forest/treetops.js');
  const tb = readFileSync(resolve(ROOT, 'terrain/forest/treetops.tps')), tops = decodeTops(tb.buffer.slice(tb.byteOffset, tb.byteOffset + tb.byteLength));
  const F = RULES.forest, crownsNear = (x, z) => {
    let n = 0; forEachTop(x - F.radiusM, x + F.radiusM, z - F.radiusM, z + F.radiusM, (i) => { if (tops.h[i] >= F.minH && Math.hypot(tops.x[i] - x, tops.z[i] - z) < F.radiusM) n++; }, tops);
    return n;
  };
  return { data, toW, heightAt: S.height, waters: CURRENT_WATERS, types, tcDepth, crownsNear };
}

// a south-shore house's walls and ridge (m): OSM's rolled defaults redone (RULES.house); a tagged height is kept. The roof's pitch
// is 8/12 to 12/12 by the footprint's hash, raised (to 12/12 at most) until the roof is roofShare of the height; a two-storey
// house too narrow for that stays one storey, and a narrow cabin's walls come down
export function houseShape(k, len, wid, wall, roof) {
  const R = RULES.house;
  if (!R.rolled.includes(wall)) return { wall, roof };
  const half = wid / 2, need = (h) => h * R.roofShare / (1 - R.roofShare);
  const two = len * wid > R.twoMinM2 && hash(k, 31) < R.twoShare && half * R.pitch[1] >= need(R.twoM);
  // a narrow cabin keeps the share with lower walls (down to lowM) rather than a roof over 12/12
  const h = two ? R.twoM : Math.max(R.lowM, Math.min(R.oneM, half * R.pitch[1] * (1 - R.roofShare) / R.roofShare));
  const pitch = R.pitch[0] + (R.pitch[1] - R.pitch[0]) * hash(k, 32);
  return { wall: h, roof: Math.min(half * R.pitch[1], Math.max(half * pitch, need(h))), two };
}

// the strip's three other building types (data/geo/lakeside-types.json: OSM's motels, hotels and apartments by their centres):
// a footprint holding a type's centre (within marginM) takes that type's shape and look (render/buildings.js STYLE): the 1960s
// motel block (one or two storeys, a low 4/12 roof, an exterior walkway), the 2013 three-storey timber hotel (a stone ground
// storey, a steep roof), the 1970s condo group (two or three storeys, steep gables, decks)
export function typeAt(types, x, z, len, wid, yaw) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw), m = RULES.types.marginM;
  let best = null, bd = Infinity;
  for (const t of types) {
    const ux = t.x - x, uz = t.z - z, a = Math.abs(ux * ca - uz * sa), b = Math.abs(ux * sa + uz * ca);
    if (a < len / 2 + m && b < wid / 2 + m) { const d = Math.hypot(ux, uz); if (d < bd) { bd = d; best = t; } }
  }
  return best;
}
export function typeShape(t, k, wid) {
  const T = RULES.types[t.type], lv = t.levels > 0 ? Math.min(T.levels[1], Math.max(T.levels[0], t.levels)) : T.levels[0] + Math.floor(hash(k, 33) * (T.levels[1] - T.levels[0] + 1));
  return { wall: lv * T.storeyM + T.extraM, roof: Math.min(wid / 2 * T.pitch, T.maxRoofM) };
}

// the way to the lake from (x, z) within RULES.lakeside.m: [dx, dz] (unit) toward the nearest water among the bearings, or null
export function lakeward(heightAt, x, z) {
  const L = RULES.lakeside;
  for (let d = L.stepM; d <= L.m + 1e-6; d += L.stepM) {
    let sx = 0, sz = 0;
    for (let k = 0; k < L.bearings; k++) { const a = (k / L.bearings) * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a); if (heightAt(x + dx * d, z + dz * d) < L.waterM) { sx += dx; sz += dz; } }
    const n = Math.hypot(sx, sz); if (n > 1e-6) return [sx / n, sz / n];
  }
  return null;
}

const FESTIVAL = [14469, -27041];   // the Sand Harbor festival building's OSM centre (world m)

// --- the buildings: OSM's boxes in the world frame (v1's towns-layout: the yaw from a 10 m step along the long axis) ---
export function buildingRecords({ data, toW, heightAt, waters, types = [], crownsNear = null }) {
  // (a region with its own detail level counts as one with a birthplace: Rubicon's west shore keeps its buildings after its start moved)
  const regions = (waters.regions ?? []).filter((r) => (r.birthplaces?.length || r.level) && !inBox(SETS.south.box, r.centre[0], r.centre[1]) && !inBox(SETS.north.box, r.centre[0], r.centre[1]));
  const nearRegion = (x, z) => regions.some((r) => Math.hypot(x - r.centre[0], z - r.centre[1]) < r.radiusM + RULES.regionMarginM);
  const TC = RULES.tahoeCity, inTown = (x, z) => x > TC.townBox[0] && x < TC.townBox[1] && z > TC.townBox[2] && z < TC.townBox[3];
  const styled = (x, z) => inBox(SETS.south.box, x, z) || inTown(x, z);   // the south shore's and Tahoe City's surveyed houses
  const D = data.buildings, F = data.buildingFields.length, out = { lake: [], south: [], north: [], towers: [] }, stats = { osm: D.length / F, inLake: 0, dropped: 0 };
  for (let k = 0; k < D.length / F; k++) {
    const o = k * F, len = D[o + 2] / 2, wid = D[o + 3] / 2, ang = D[o + 4] / 10 * DEG;
    const [x, z] = toW(D[o], D[o + 1]), [x2, z2] = toW(D[o] + Math.cos(ang) * 10, D[o + 1] + Math.sin(ang) * 10);
    const yaw = Math.atan2(-(z2 - z), x2 - x), ca = Math.cos(yaw), sa = Math.sin(yaw);
    let y1 = -Infinity;
    for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) y1 = Math.max(y1, heightAt(x + u * len * ca + v * wid * sa, z - u * len * sa + v * wid * ca));
    if (y1 < RULES.inLakeM) { stats.inLake++; continue; }
    const kind = D[o + 7], facade = D[o + 8], shape = { wall: D[o + 5] / 2, roof: D[o + 6] / 2 };
    // Tahoe City's waterfront buildings are the place mesh's (v2/render/placeMesh.js lodges): each keeps its record's place in its set
    // (every other record keeps its index, so its hashed colours and yard) as a speck far under the ground
    const placed = TC_PLACE.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 8), own = RULES.landmarkOwn.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 6);
    if (x > SB.x0 && x < SB.x1 && z > SB.z0 && z < SB.z1) { stats.marinaShore = (stats.marinaShore ?? 0) + 1; continue; }   // Lakeside Marina's shore: its own buildings (render/harbour.js)
    if (kind === KIND.house && styled(x, z)) Object.assign(shape, houseShape(k, len, wid, shape.wall, shape.roof));
    const s = Math.floor(hash(k, 7) * 1e6), big = len * wid >= BIG_M2 || kind === KIND.high || kind === KIND.mid;
    let style = 0;
    if (inBox(SETS.south.box, x, z) && kind !== KIND.high && shape.wall < RULES.types.maxM) {
      const t = len <= RULES.types.maxLenM && wid <= RULES.types.maxWidM ? typeAt(types, x, z, len, wid, yaw) : null;   // (a shopping block holding a motel's point stays a block)
      if (t) { Object.assign(shape, typeShape(t, k, wid)); style = STYLE[t.type]; stats.typed = (stats.typed ?? 0) + 1; }
    } else if (inTown(x, z) && (kind === KIND.house || kind === KIND.low) && len * wid >= TC.condoMinM2 && len <= RULES.types.maxLenM && wid <= RULES.types.maxWidM
      && x > TC.condoBox[0] && x < TC.condoBox[1] && z > TC.condoBox[2] && z < TC.condoBox[3]) {
      const t = { type: 'condo', levels: 0 };
      Object.assign(shape, typeShape(t, k, wid)); style = STYLE.condo; stats.tcCondo = (stats.tcCondo ?? 0) + 1;
    }
    // the Sand Harbor festival's building beside the stage on the spit (OSM's 24 x 15 m footprint matches the roof on the aerial): the
    // park's own build in public photos, a low brown timber house over stone under a dark pitched roof, not OSM's grey arts box
    const festival = Math.hypot(x - FESTIVAL[0], z - FESTIVAL[1]) < 12;
    if (festival) Object.assign(shape, { wall: 4.2, roof: 2.6 });
    const lodge = inTown(x, z) ? TC.lodges.find((q) => Math.hypot(q.at[0] - x, q.at[1] - z) < 10) : null;
    const FB = TC.frontBox, front = !lodge && !style && kind === KIND.low && x > FB[0] && x < FB[1] && z > FB[2] && z < FB[3] && len <= 70 && (() => {
      for (let d = 10; d <= TC.frontM; d += 10) for (let b = 0; b < 16; b++) { const a = b / 16 * 2 * Math.PI; if (heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d) < -0.3) return true; }
      return false; })();
    if (front) { Object.assign(shape, typeShape({ type: 'condo', levels: 2 }, k, Math.min(wid, 24))); style = STYLE.condo; stats.tcFront = (stats.tcFront ?? 0) + 1; }
    // the strip's big low blocks (shops, restaurants, the shopping centre) inside the town: the low commercial look with a pale roof
    const flatBig = !style && !lodge && inTown(x, z) && (kind === KIND.low || kind === KIND.mid) && len * wid >= TC.flatM2;   // the Safeway, the Lighthouse Center, the shopping blocks: flat pale roofs
    if (!style && !lodge && !flatBig && inTown(x, z) && TC.strip && (kind === KIND.low || kind === KIND.mid) && shape.wall < RULES.types.maxM) {
      Object.assign(shape, typeShape({ type: 'motel', levels: 0 }, k, Math.min(wid, 30))); style = STYLE.motel; stats.tcStrip = (stats.tcStrip ?? 0) + 1;
    }
    if (lodge) { Object.assign(shape, typeShape({ type: 'condo', levels: 2 }, k, Math.min(wid, 24))); style = STYLE.condo; stats.tcLodge = (stats.tcLodge ?? 0) + 1; }
    const forest = !styled(x, z) && !style && !festival && crownsNear && (kind === KIND.house || kind === KIND.low || kind === KIND.lodge || kind === KIND.boathouse) && crownsNear(x, z) >= RULES.forest.crowns;
    if (forest && kind === KIND.low && shape.roof < 1) shape.roof = Math.min(wid / 2 * RULES.forest.pitch, RULES.forest.maxRoofM);
    const { wall, roof } = shape;
    const r = { x, z, len, wid, h: wall, y: 0, shear: 0, yaw, roof, kind, mode: MODE.ground, tint: (s % (big ? 5 : 9)) | (((s >> 3) % 7) << 4), facade,
      lit: RULES.lit[kind] ?? 0, cls: kind === KIND.high || wall >= RULES.farH ? CLASS.far : CLASS.near };
    if (style) { r.kind = KIND.house; r.facade = style; r.lit = 0; r.tint = RULES.types.tints[s % RULES.types.tints.length] | (r.tint & 0xf0); }
    if (festival) { r.kind = KIND.house; r.facade = 0; r.lit = 0; r.tint = 6 | (1 << 4); stats.festival = 1; }   // the chart's ochre timber chip, a brown roof
    if (flatBig && wall > 9) {   // a three-storey block (it read as a hospital in the grey box's window grid): wood board, three storeys under a gable
      const ts = typeShape({ type: 'condo', levels: 3 }, k, Math.min(wid, 24));
      Object.assign(r, { h: ts.wall, roof: ts.roof, kind: KIND.house, facade: STYLE.condo, lit: 0, cls: CLASS.near, tint: 10 | (8 << 4) }); stats.tcTall = (stats.tcTall ?? 0) + 1;
    } else if (flatBig) { r.tint = ((r.tint & 15) % 5) | ((hash(k, 63) < 0.6 ? 7 : 8) << 4); stats.tcFlat = (stats.tcFlat ?? 0) + 1; }   // a pale composite or tan flat roof over the block's own wall chip
    if (inTown(x, z) && r.kind === KIND.house) {   // Tahoe City's own boards and roofs
      const pickI = (mix, u) => { let a = 0; for (const [i, w] of mix) { a += w; if (u < a) return i; } return mix[mix.length - 1][0]; };
      r.tint = pickI(TC.walls, hash(k, 61)) | (pickI(TC.roofs, hash(k, 62)) << 4);
    }
    if (lodge) r.tint = (r.tint & 15) | (lodge.roof << 4);   // its green metal roof
    if (inTown(x, z) && Math.hypot(TC.boatworks.at[0] - x, TC.boatworks.at[1] - z) < 10) r.tint = 9 | (TC.boatworks.roof << 4);   // cedar under the pale roof   // a typed block's walls from the chart's darker chips (olive, brown, umber, dark olive, green, rust brown)
    // a house near the water faces it: its −z wall or its −x end (the deck and the lake glass, render/buildings.js) turned to the lake
    if (r.kind === KIND.house && !style && styled(x, z)) {
      const lk = lakeward(heightAt, x, z);
      if (lk) {
        // the long wall (−z) or the end (−x, its gable) toward the lake, whichever faces it more
        const dz = lk[0] * -Math.sin(r.yaw) + lk[1] * -Math.cos(r.yaw), dx = lk[0] * -Math.cos(r.yaw) + lk[1] * Math.sin(r.yaw);
        const end = Math.abs(dx) > Math.abs(dz) * 1.2;
        if ((end ? dx : dz) < 0) r.yaw += Math.PI;
        r.facade = LAKE_FACING | (end ? LAKE_END : 0); stats.lakeside = (stats.lakeside ?? 0) + 1;
      }
    }
    if (forest) { r.kind = kind === KIND.low ? KIND.house : r.kind; r.facade = IN_FOREST; r.lit = 0; stats.forest = (stats.forest ?? 0) + 1; }
    const tw = kind === KIND.high ? towerAt(D[o], D[o + 1]) : null;
    if (tw) {
      // a Stateline tower: its look in the facade's high nibble; its massing (towerParts) in the towers set, which loads last,
      // so every other record keeps its index and its hashed colours and yard. The tower and its parts stand on one floor
      // level (the CPU's grounding of the OSM box): each a foot-grounded box with an absolute top, so their roofs line up
      r.facade = (r.facade & 15) | (tw.sig << SIG_SHIFT);
      const floor = groundBox(heightAt, r)[1] - wall, M = towerParts(tw.sig, len, wid, wall);
      Object.assign(r, { len: M.core.len, wid: M.core.wid, mode: MODE.foot, y: floor + M.core.top, h: M.core.top });   // (h: the top over the floor, which the draw's floors count from)
      for (const q of M.parts) {
        const lx = q.x, lz = q.z;
        out.towers.push({ x: x + lx * ca + lz * sa, z: z - lx * sa + lz * ca, len: q.len, wid: q.wid, h: q.top, y: floor + q.top, shear: 0,
          yaw: yaw + (q.yaw ?? 0), roof: 0, kind: KIND.mid, mode: MODE.foot, tint: 0, facade: q.role | (tw.sig << SIG_SHIFT), lit: q.role === TOWER_ROLE.windows ? r.lit : 0, cls: CLASS.far });
      }
      stats.towers = (stats.towers ?? 0) + 1;
    }
    if (placed || own) { Object.assign(r, { len: 0.2, wid: 0.2, h: 0.1, roof: 0, shear: 0, mode: MODE.abs, y: -120, kind: KIND.part, facade: 0, lit: 0, tint: 0 }); stats[own ? 'landmarkOwn' : 'tcPlace'] = (stats[own ? 'landmarkOwn' : 'tcPlace'] ?? 0) + 1; }
    if (inBox(SETS.south.box, x, z)) out[big ? 'lake' : 'south'].push(r);
    else if (inBox(SETS.north.box, x, z)) out[big ? 'lake' : 'north'].push(r);
    else if (big || nearRegion(x, z)) out.lake.push(r);
    else stats.dropped++;
  }
  return { ...out, stats };
}

// a Stateline tower's massing from its OSM box (len × wid, its roof at h; m): the core box (its length, width and top over the
// floor) and its parts, each a box in the tower's frame (x along its length, z across, yaw a turn about +y; top over the floor)
// with a role (TOWER_ROLE: windows, a plain solid, the crown and sign box, a balcony stack). From the public photos
// (a survey of public photos, 2026-12-02): 1 the lake tower's walls in glass bays turned 45° (a sawtooth in plan), a taller block
// at one end under the crown box; 2 a slab whose end walls carry deep vertical fins, a sign box on the roof; 3 a slab with stacked
// balconies at its ends and a tall crown box over its middle; 4 a long slab stepped up to a taller middle block, a crown box on it
export function towerParts(sig, L, W, H) {
  const P = [], R = TOWER_ROLE;
  const box = (x, z, len, wid, top, role = R.windows, yaw = 0) => P.push({ x, z, len, wid, top, role, yaw });
  if (sig === 1) {
    const d = 3.0, pitch = 2 * d, cl = L - 2 * d, cw = W - 2 * d, side = pitch / Math.SQRT2;
    // the sawtooth: a square glass bay turned 45° on every pitch of the core's four walls, standing out d (its corner)
    for (const sz of [-1, 1]) for (let u = -cl / 2 + d; u <= cl / 2 - d + 1e-6; u += pitch) box(u, sz * cw / 2, side, side, H - 0.4, R.windows, Math.PI / 4);
    for (const sx of [-1, 1]) for (let u = -cw / 2 + d; u <= cw / 2 - d + 1e-6; u += pitch) box(sx * cl / 2, u, side, side, H - 0.4, R.windows, Math.PI / 4);
    box(cl / 2 - 18, 0, 34, cw - 4, H + 6);                     // the taller block at the east end
    box(cl / 2 - 18, 0, 26, cw - 10, H + 11.5, R.crown);        // its crown and sign box
    box(-cl / 4, 0, 16, 12, H + 3.2, R.solid);                  // rooftop plant
    return { core: { len: cl, wid: cw, top: H }, parts: P };
  }
  if (sig === 2) {
    // deep vertical fins on the two end walls (0.7 m thick, standing 1.8 m out, every 3 m)
    for (const sx of [-1, 1]) for (let u = -W / 2 + 1.5; u <= W / 2 - 1.5 + 1e-6; u += 3.0) box(sx * (L / 2 + 0.7), u, 2.4, 0.7, H - 0.3, R.solid);
    box(0, 0, 36, 20, H + 7.5, R.crown);                         // the sign box on the roof
    for (const sx of [-1, 1]) box(sx * 30, 0, 10, 14, H + 3.0, R.solid);   // rooftop plant
    return { core: { len: L, wid: W, top: H }, parts: P };
  }
  if (sig === 3) {
    // the balcony stacks: four, two on each long wall near the ends, full height
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sx * (L / 2 - 13), sz * (W / 2 + 1.1), 9, 2.4, H - 1.6, R.balcony);
    box(0, 0, 22, 18, H + 9, R.crown);                           // the tall crown box over the middle
    return { core: { len: L, wid: W, top: H }, parts: P };
  }
  if (sig === 4) {
    // the wings lower; the middle block standing out 1.2 m on both long walls, up to the full height
    box(0, 0, 40, W + 2.4, H);
    box(0, 0, 30, W - 12, H + 5, R.crown);                        // the crown box on the middle block
    for (const sx of [-1, 1]) box(sx * 38, 0, 9, 12, H - 7 + 3, R.solid);   // the wings' plant
    return { core: { len: L, wid: W, top: H - 7 }, parts: P };
  }
  return { core: { len: L, wid: W, top: H }, parts: P };
}

// the Stateline tower (RULES.towers) whose OSM box is centred at (e, n), or null
export function towerAt(e, n) { const T = RULES.towers; return T.list.find((t) => Math.hypot(e - t.at[0], n - t.at[1]) < T.atM) ?? null; }

// --- the gondola: OSM's line from Stateline up the mountain (the one gondola whose foot is inside the south box, the lowest
// one if several), pylons every spacingM raised until both cables clear the ground by clearM, the two cables gaugeM apart,
// cabins hanging under them, a terminal at each end ---
export function gondolaRecords({ data, toW, heightAt }) {
  const G = RULES.gondola;
  const lines = data.lifts.filter((l) => l.k === 1).map((l) => { const p = []; for (let k = 0; k < l.p.length; k += 2) p.push(toW(l.p[k], l.p[k + 1])); return p; })
    .map((p) => (heightAt(...p[0]) > heightAt(...p[p.length - 1]) ? p.reverse() : p))
    .filter((p) => inBox(SETS.south.box, p[0][0], p[0][1]));
  if (!lines.length) return { records: [], line: null };
  lines.sort((a, b) => heightAt(...a[0]) - heightAt(...b[0]));
  const P = lines[0];
  // the stations along the polyline: its vertices and pylons between them
  const st = [];
  for (let s = 0; s + 1 < P.length; s++) {
    const [ax, az] = P[s], [bx, bz] = P[s + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / G.spacingM));
    for (let i = s ? 1 : 0; i <= n; i++) st.push({ x: ax + (bx - ax) * i / n, z: az + (bz - az) * i / n });
  }
  for (const q of st) { q.g = heightAt(q.x, q.z); q.top = q.g + G.headM; }
  st[0].top = st[0].g + 10; st[st.length - 1].top = st[st.length - 1].g + 8;   // the terminals' sheaves
  // raise the pylons until every span clears the ground (sampled each 10 m, both cables) by clearM
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i], b = st[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
      let need = 0;
      for (let t = 0.05; t < 1; t += 10 / L) for (const sd of [-1, 1]) {
        const x = a.x + (b.x - a.x) * t + nx * sd * G.gaugeM / 2, z = a.z + (b.z - a.z) * t + nz * sd * G.gaugeM / 2;
        need = Math.max(need, heightAt(x, z) + G.clearM - (a.top + (b.top - a.top) * t));
      }
      if (need > 0.01) { for (const q of [a, b]) if (q !== st[0] && q !== st[st.length - 1]) q.top += need; if (a === st[0] && b === st[st.length - 1]) break; moved = true; }
    }
    if (!moved) break;
  }
  const recs = [], part = (r) => recs.push({ shear: 0, roof: 0, facade: 0, lit: 0, kind: KIND.part, cls: CLASS.far, ...r });
  // the terminals (grounded boxes, the low one's long side along the line) and the pylons with their cross-arms
  const yawOf = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x);
  const y0 = yawOf(st[0], st[1]), y1 = yawOf(st[st.length - 2], st[st.length - 1]);
  part({ x: st[0].x, z: st[0].z, len: G.bottom[0], wid: G.bottom[1], h: G.bottom[2], y: 0, yaw: y0, mode: MODE.ground, tint: PART_ID.white | (PART_ID.steel << 4) });
  part({ x: st.at(-1).x, z: st.at(-1).z, len: G.top[0], wid: G.top[1], h: G.top[2], y: 0, yaw: y1, mode: MODE.ground, tint: PART_ID.white | (PART_ID.steel << 4) });
  for (let i = 1; i + 1 < st.length; i++) {
    const q = st[i], yw = yawOf(st[i - 1], st[i + 1]);
    part({ x: q.x, z: q.z, len: G.pylon[0], wid: G.pylon[1], h: 0, y: q.top - 0.6, yaw: yw, mode: MODE.foot, tint: PART_ID.steel | (PART_ID.steel << 4) });
    part({ x: q.x, z: q.z, len: G.arm[0], wid: G.arm[2], h: G.arm[1], y: q.top - 0.6, yaw: yw, mode: MODE.abs, tint: PART_ID.steel | (PART_ID.steel << 4) });
  }
  // the cables (one sheared box a span each side) and the cabins under them every cabinEveryM (up one side, down the other)
  let along = 0;
  for (let i = 0; i + 1 < st.length; i++) {
    const a = st[i], b = st[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, yw = yawOf(a, b);
    for (const sd of [-1, 1]) {
      const ox = nx * sd * G.gaugeM / 2, oz = nz * sd * G.gaugeM / 2;
      part({ x: (a.x + b.x) / 2 + ox, z: (a.z + b.z) / 2 + oz, len: L, wid: G.cableM, h: G.cableM, y: (a.top + b.top) / 2 - G.cableM / 2, shear: b.top - a.top, yaw: yw, mode: MODE.abs, tint: PART_ID.cable | (PART_ID.cable << 4) });
      for (let t = (G.cabinEveryM - (along % G.cabinEveryM)) % G.cabinEveryM + (sd > 0 ? G.cabinEveryM / 2 : 0); t < L; t += G.cabinEveryM) {
        const f = t / L, c = G.cabin;
        part({ x: a.x + (b.x - a.x) * f + ox, z: a.z + (b.z - a.z) * f + oz, len: c[0], wid: c[2], h: c[1], y: a.top + (b.top - a.top) * f - G.cabinDropM - c[1], yaw: yw, mode: MODE.abs, cls: CLASS.near,
          tint: (Math.floor(t + along) % 3 ? PART_ID.cabin : PART_ID.white) | (PART_ID.canvas << 4) });
      }
    }
    along += L;
  }
  return { records: recs, line: st.map((q) => ({ x: +q.x.toFixed(1), z: +q.z.toFixed(1), ground: +q.g.toFixed(1), top: +q.top.toFixed(1) })) };
}

// --- the marina's boats: OSM's docks (piers inside a marina's ring in the south box) with boats in slips on both sides, bow to
// the dock, where the water is deep enough and no other dock or boat is in the way; fill share of the slips taken ---
function inRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
const segD = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / L2)); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
// Lakeside Marina's box (tools/v2-tackle-bake.mjs MARINA_BOX): the game's harbour stands there with its own docks and boats
import { LAKESIDE } from './v2-harbour-bake.mjs';
import { TAHOE_CITY as TC_PLACE_PLAN } from './v2-places-bake.mjs';
const TC_PLACE = TC_PLACE_PLAN.buildings;
import { MARINA_BOX } from './v2-tackle-bake.mjs';
const MB = MARINA_BOX(LAKESIDE), SB = { x0: 12895, x1: 12995, z0: -570, z1: -465 };   // SB: the marina's shore box (its plan's shore.box)
export function marinaDocks({ data, toW }) {
  const rings = data.land.filter((l) => l.k === 5).map((l) => { const r = []; for (let k = 0; k < l.r.length; k += 2) r.push(...toW(l.r[k], l.r[k + 1])); return r; })
    .filter((r) => inBox(SETS.south.box, r[0], r[1]));
  const near = (r, x, z, m) => inRing(r, x, z) || (() => { for (let i = 0; i + 3 < r.length; i += 2) if (segD(x, z, r[i], r[i + 1], r[i + 2], r[i + 3]) < m) return true; return false; })();
  const docks = [];
  for (const p of data.piers) {
    if (p.k !== 0) continue;
    const q = []; for (let k = 0; k < p.p.length; k += 2) q.push(toW(p.p[k], p.p[k + 1]));
    if (q.some(([x, z]) => x > MB.x0 && x < MB.x1 && z > MB.z0 && z < MB.z1)) continue;   // Lakeside Marina: its own docks and boats (render/harbour.js)
    const ring = rings.find((r) => q.some(([x, z]) => near(r, x, z, 30)));
    if (ring) docks.push({ pts: q, ring });
  }
  return docks;
}
export function marinaRecords(I) {
  const M = RULES.marina, { heightAt } = I, docks = marinaDocks(I), segs = [];
  for (const d of docks) for (let i = 0; i + 1 < d.pts.length; i++) segs.push([...d.pts[i], ...d.pts[i + 1]]);
  const recs = [], boats = [];
  let id = 0;
  for (let s = 0; s < segs.length; s++) {
    const [ax, az, bx, bz] = segs[s], L = Math.hypot(bx - ax, bz - az);
    if (L < M.pitchM) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
    for (let t = M.pitchM / 2; t < L; t += M.pitchM) for (const sd of [-1, 1]) {
      const k = id++;
      if (hash(k, 11) > M.fill) continue;
      const len = M.len[0] + (M.len[1] - M.len[0]) * hash(k, 12), beam = len * M.beam, off = M.deckHalfM + M.gapM + len / 2;
      const cx = ax + ux * t + nx * sd * off, cz = az + uz * t + nz * sd * off;
      // deep enough under her middle and her stern; clear of every other dock and of the boats placed
      const sx = cx + nx * sd * len / 2, sz = cz + nz * sd * len / 2;
      if (heightAt(cx, cz) > -M.minDepthM || heightAt(sx, sz) > -M.minDepthM) continue;
      let clear = true;
      for (let o = 0; o < segs.length && clear; o++) if (o !== s && Math.min(segD(cx, cz, ...segs[o]), segD(sx, sz, ...segs[o])) < M.deckHalfM + beam / 2 + 0.3) clear = false;
      for (const b of boats) if (clear && Math.hypot(b[0] - cx, b[1] - cz) < Math.max(b[2], beam) + 0.8) clear = false;
      if (!clear) continue;
      boats.push([cx, cz, beam]);
      // the bow (the hull's +x) toward the dock: her heading is −n·sd
      const yaw = Math.atan2(nz * sd, -nx * sd);
      const top = [PART_ID.white, PART_ID.white, PART_ID.white, PART_ID.navy, PART_ID.green, PART_ID.maroon][Math.floor(hash(k, 13) * 6)];
      const base = { shear: 0, roof: 0, facade: 0, lit: 0, cls: CLASS.near, mode: MODE.abs, yaw };
      recs.push({ ...base, kind: KIND.hull, x: cx, z: cz, len, wid: beam, h: M.draftM + M.freeM, y: -M.draftM, tint: top | ((hash(k, 14) < 0.7 ? PART_ID.white : PART_ID.teak) << 4) });
      // the cabin, a little aft of her middle (−x is aft): its centre (x, z) shifted along her heading
      const fx = Math.cos(yaw), fz = -Math.sin(yaw), cl = len * 0.38, ch = 0.7 + 0.5 * hash(k, 15);
      recs.push({ ...base, kind: KIND.part, x: cx - fx * len * 0.08, z: cz - fz * len * 0.08, len: cl, wid: beam * 0.7, h: ch, y: M.freeM - 0.05, tint: PART_ID.white | (PART_ID.white << 4) });
      if (hash(k, 16) < M.mastShare) recs.push({ ...base, kind: KIND.part, x: cx + fx * len * 0.12, z: cz + fz * len * 0.12, len: 0.14, wid: 0.14, h: len * 1.3, y: M.freeM, tint: PART_ID.white | (PART_ID.white << 4) });
    }
  }
  return { records: recs, boats: boats.length, docks: docks.length, segments: segs.length };
}

// --- Tahoe City Marina (the tahoecity set): its docks from OSM's lines; its slips for the moored fleet (tools/v2-moored-pack.mjs) ---
export function tcMarinaSegs({ data, toW }) {
  const B = RULES.tahoeCity.box, inB = (x, z) => x > B[0] && x < B[1] && z > B[2] && z < B[3], lines = [];
  for (const p of data.piers) {
    const q = []; for (let j = 0; j < p.p.length; j += 2) q.push(toW(p.p[j], p.p[j + 1]));
    if (q.some(([x, z]) => inB(x, z))) lines.push({ q, wide: p.k === 1 });
  }
  const segs = []; for (const l of lines) for (let j = 0; j + 1 < l.q.length; j++) segs.push({ a: l.q[j], b: l.q[j + 1], line: l });
  return segs;
}
export const isFinger = (sg, M) => { const L = Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]); return !sg.line.wide && sg.line.q.length >= 6 && L >= M.finger[0] && L <= M.finger[1]; };
export function tahoeCityRecords(I) {
  const M = RULES.tahoeCity, recs = [];
  // (the marina's docks, its fuel dock and the Commons pier's shed are the place mesh's: v2/render/placeMesh.js from
  // v2/assets/towns/place-tahoecity.json, tools/v2-places-bake.mjs)
  // the town's parking lots: cars in double rows along each lot's longest edge, nose to nose across a 0.6 m gap, an aisle between
  // the pairs; inside the ring by edgeM; on gentle ground; dark, dusty colours (charcoal, graphite, a brown, a maroon, a dusty grey)
  const C = M.cars, TB = M.townBox, inT = (x, z) => x > TB[0] && x < TB[1] && z > TB[2] && z < TB[3];
  const segDist = (px, pz, r) => { let d = Infinity; for (let j = 0; j + 1 < r.length; j++) d = Math.min(d, segD(px, pz, r[j][0], r[j][1], r[j + 1][0], r[j + 1][1])); return d; };
  const inPoly = (px, pz, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) c = !c; } return c; };
  const COL = [PART_ID.steel, PART_ID.steel, PART_ID.steel, PART_ID.cable, PART_ID.cable, PART_ID.skirt, PART_ID.skirt, PART_ID.maroon, PART_ID.teak, PART_ID.dock];   // dark and dusty: a white or a blue box in a row glows through the pines
  let cars = 0, ck = 0;
  for (const l of I.data.land) {
    if (l.k !== 4) continue;
    const ring = []; for (let j = 0; j < l.r.length; j += 2) ring.push(I.toW(l.r[j], l.r[j + 1]));
    if (!ring.every(([x, z]) => inT(x, z))) continue;
    let best = 0, ux = 1, uz = 0;
    for (let j = 0; j + 1 < ring.length; j++) { const dx = ring[j + 1][0] - ring[j][0], dz = ring[j + 1][1] - ring[j][1], L = Math.hypot(dx, dz); if (L > best) { best = L; ux = dx / L; uz = dz / L; } }
    const nx = -uz, nz = ux, cx0 = ring.reduce((a, q) => a + q[0], 0) / ring.length, cz0 = ring.reduce((a, q) => a + q[1], 0) / ring.length;
    const yaw = Math.atan2(-nz, nx);   // a car's length across the rows (its +x along n)
    const pitchN = 2 * C.stallL + 0.6 + C.aisleM;
    for (let v = -400; v <= 400; v += pitchN) for (const side of [0, 1]) {
      const off = v + side * (C.stallL + 0.6) + C.stallL / 2;
      for (let u = -400; u <= 400; u += C.stallW) {
        const x = cx0 + ux * u + nx * off, z = cz0 + uz * u + nz * off;
        if (!inPoly(x, z, ring) || segDist(x, z, ring) < C.edgeM + C.size[0] / 2) continue;
        const i = ck++;
        if (hash(i, 71) > C.fill) continue;
        const g = I.heightAt(x, z), gs = Math.hypot(I.heightAt(x + 3, z) - g, I.heightAt(x, z + 3) - g) / 3;
        if (g < 0.5 || gs > C.maxSlope) continue;
        const col = COL[Math.floor(hash(i, 72) * COL.length)];
        recs.push({ shear: 0, roof: 0, facade: 0, lit: 0, cls: CLASS.near, mode: MODE.ground, yaw: yaw + (hash(i, 73) - 0.5) * 0.06 + (hash(i, 74) < 0.5 ? 0 : Math.PI), kind: KIND.part,
          x, z, len: C.size[0], wid: C.size[1], h: C.size[2], y: 0, tint: col | (col << 4) });
        cars++;
      }
    }
  }
  return { records: recs, docks: 0, cars, huts: 0 };
}
// the marina's slips (the moored fleet's rows: v2/sim/mooredFleet.js planFleet `slips`): beside each finger on either side, clear of every
// other dock line and slip, in water deep enough on the Tahoe City level's bed; and alongside the floating breakwater's inner face.
// → [{ x, z, heading (compass deg: the bow), maxL (m) }]
export function tahoeCitySlips(I) {
  const M = RULES.tahoeCity, B = M.box, segs = tcMarinaSegs(I), out = [];
  const heightAt = I.tcDepth ? (x, z) => -I.tcDepth.depthAt(x, z) : I.heightAt;
  const offFuel = (x, z) => Math.hypot(x - M.fuel.at[0], z - M.fuel.at[1]) > M.fuel.len / 2 + 3;   // the fuel dock's platform
  const placed = [], clearOf = (cx, cz, r, own) => offFuel(cx, cz) && segs.every((s) => s === own || segD(cx, cz, s.a[0], s.a[1], s.b[0], s.b[1]) > r) && placed.every((b) => Math.hypot(b[0] - cx, b[1] - cz) > r + b[2]);
  const compass = (ux, uz) => ((Math.atan2(ux, -uz) / DEG) + 360) % 360;
  // the clear water along (dx, dz) from a slip's middle: up to where a dock's edge (not her own finger's) comes within 0.3 m of her
  // middle line or of either rail (1.15 m off it: a finger set askew of hers)
  const run = (cx, cz, dx, dz, own) => { for (let t = 0; t <= 12; t += 0.2) for (const lat of [0, -1.15, 1.15]) { const px = cx + dx * t - dz * lat, pz = cz + dz * t + dx * lat; if (!offFuel(px, pz) || segs.some((q) => q !== own && segD(px, pz, q.a[0], q.a[1], q.b[0], q.b[1]) < (lat ? 0.12 : 0.3))) return +t.toFixed(1); } return 12; };
  let k = 0;
  for (const s of segs) {
    if (!isFinger(s, M)) continue;
    const [ax, az] = s.a, [bx, bz] = s.b, Lf = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / Lf, uz = (bz - az) / Lf, nx = -uz, nz = ux;
    for (const sd of [-1, 1]) {
      const i = k++, beam = 2.6;
      const cx = (ax + bx) / 2 + nx * sd * (beam / 2 + 0.75), cz = (az + bz) / 2 + nz * sd * (beam / 2 + 0.75);
      if (heightAt(cx, cz) > -0.8 || !clearOf(cx, cz, beam / 2 + 0.25, s)) continue;
      placed.push([cx, cz, beam / 2]);
      // bow in to the walkway (the end with less clear water), her stern and its outboard to the fairway
      const fa = run(cx, cz, ux, uz, s), fb = run(cx, cz, -ux, -uz, s), dir = fa < fb - 0.4 ? 1 : fb < fa - 0.4 ? -1 : hash(i, 52) < 0.5 ? 1 : -1;
      out.push({ x: +cx.toFixed(2), z: +cz.toFixed(2), heading: +compass(ux * dir, uz * dir).toFixed(2), maxL: +(Lf + 1.2).toFixed(2), bowM: dir > 0 ? fa : fb, sternM: dir > 0 ? fb : fa });
    }
  }
  // the long dock runs (not fingers, not the breakwater): boats side-tied end to end on both faces, where clear
  for (const s of segs) {
    if (s.line.wide || isFinger(s, M)) continue;
    const [ax, az] = s.a, [bx, bz] = s.b, Lf = Math.hypot(bx - ax, bz - az);
    if (Lf < 12) continue;
    const ux = (bx - ax) / Lf, uz = (bz - az) / Lf, nx = -uz, nz = ux;
    for (const sd of [-1, 1]) for (let t = 2; t + 7 < Lf; t += 8.2) {
      const beam = 2.6, c = t + 3.5, cx = ax + ux * c + nx * sd * (1.1 + beam / 2 + 0.4), cz = az + uz * c + nz * sd * (1.1 + beam / 2 + 0.4);
      if (heightAt(cx, cz) > -0.9 || !clearOf(cx, cz, beam / 2 + 0.25, s)) continue;
      placed.push([cx, cz, beam / 2]);
      out.push({ x: +cx.toFixed(2), z: +cz.toFixed(2), heading: +compass(ux, uz).toFixed(2), maxL: 7.4, bowM: run(cx, cz, ux, uz, s), sternM: run(cx, cz, -ux, -uz, s) });
    }
  }
  for (const s of segs) {
    if (!s.line.wide) continue;
    const [ax, az] = s.a, [bx, bz] = s.b, Lf = Math.hypot(bx - ax, bz - az);
    if (Lf < 15) continue;
    const ux = (bx - ax) / Lf, uz = (bz - az) / Lf, mx = (B[0] + B[1]) / 2, mz = (B[2] + B[3]) / 2, nx0 = -uz, nz0 = ux, sd = (mx - ax) * nx0 + (mz - az) * nz0 > 0 ? 1 : -1;
    for (let t = 4; t < Lf - 12; t += 10.5) {
      const beam = 3, c = t + 4.5, cx = ax + ux * c + nx0 * sd * (3 + beam / 2 + 0.5), cz = az + uz * c + nz0 * sd * (3 + beam / 2 + 0.5);
      if (heightAt(cx, cz) > -1 || !clearOf(cx, cz, beam / 2 + 0.2, s)) continue;
      placed.push([cx, cz, beam / 2]);
      out.push({ x: +cx.toFixed(2), z: +cz.toFixed(2), heading: +compass(ux, uz).toFixed(2), maxL: 9.5, bowM: run(cx, cz, ux, uz, s), sternM: run(cx, cz, -ux, -uz, s) });
    }
  }
  return out;
}

// --- the night's extra lights for the south (tools/v2-lights-pack.mjs → v2/assets/night/lights-south.bin): the high-rises'
// facades (a grid of lit windows on each face, warm and cool) and a lamp every 10 m along the marina's docks; v1's light layout
// ({ count, data: x, y, z, r, g, b, size m, on deg }) ---
export const SOUTH_LIGHTS = Object.freeze({ facadeColM: 7, facadeRowM: 6.4, facadeShare: 0.55, facadeSize: 1.6, facadeOn: 3, crownEveryM: 4, crownSize: 2.2, crownOn: 4, signEveryM: 3, signSize: 3.2, dockEveryM: 10, dockY: 1.3, dockSize: 1.0, dockOn: 2 });
export function southLights(I, towns = buildingRecords(I)) {
  const L = [], L2 = [], K = SOUTH_LIGHTS, WARM = [1.0, 0.7, 0.42], COOL = [0.9, 0.93, 1.0], LED = [1.0, 0.82, 0.62];
  let id = 0;
  // (a Stateline tower's boxes with windows too: its glass bays and blocks; a foot box's floor is its top less its height)
  const facades = [...towns.lake.filter((r) => r.kind === KIND.high), ...(towns.towers ?? []).filter((r) => (r.facade & 15) === TOWER_ROLE.windows)];
  for (const r of facades) {
    if (!inBox(SETS.south.box, r.x, r.z) || r.h < 30) continue;
    const ca = Math.cos(r.yaw), sa = Math.sin(r.yaw), g = r.mode === MODE.foot ? r.y - r.h : I.heightAt(r.x, r.z);
    for (const [ax, w, nrm] of [[0, r.len, r.wid / 2], [0, r.len, -r.wid / 2], [1, r.wid, r.len / 2], [1, r.wid, -r.len / 2]]) {
      for (let u = -w / 2 + K.facadeColM / 2; u < w / 2; u += K.facadeColM) for (let v = 8; v < r.h - 2; v += K.facadeRowM) {
        const k = id++;
        if (hash(k, 21) > K.facadeShare) continue;
        const lu = ax ? nrm + Math.sign(nrm) * 0.4 : u, lv = ax ? u : nrm + Math.sign(nrm) * 0.4;   // along the long axis (ca, −sa), across (sa, ca)
        L.push(r.x + lu * ca + lv * sa, g + v, r.z - lu * sa + lv * ca, ...(hash(k, 22) < 0.6 ? WARM : COOL), K.facadeSize, K.facadeOn - 2 * hash(k, 23));
      }
    }
  }
  // the Stateline towers' crowns and sign panels as lamps too (their glow and their streaks on the water): along each crown
  // box's top band in its crown light, over its sign panel on the walls toward the lake in the sign's light (no word: a panel)
  for (const r of towns.towers ?? []) {
    const sig = (r.facade >> SIG_SHIFT) & 15, TL = TOWER_LOOK[sig];
    if (!TL || (r.facade & 15) !== TOWER_ROLE.crown) continue;
    const ca = Math.cos(r.yaw), sa = Math.sin(r.yaw);
    for (const [ax, w, nrm] of [[0, r.len, r.wid / 2], [0, r.len, -r.wid / 2], [1, r.wid, r.len / 2], [1, r.wid, -r.len / 2]]) {
      const nx = ax ? Math.sign(nrm) * ca : Math.sign(nrm) * sa, nz = ax ? -Math.sign(nrm) * sa : Math.sign(nrm) * ca;   // the wall's outward normal (world)
      const at = (u, v, off) => { const lu = ax ? nrm + Math.sign(nrm) * off : u, lv = ax ? u : nrm + Math.sign(nrm) * off; return [r.x + lu * ca + lv * sa, v, r.z - lu * sa + lv * ca]; };
      const lit = (c) => c;   // (the lamp at its colour: the night draw gives it its energy)
      if (TL.crownGain > 0) for (let u = -w / 2 + 2; u <= w / 2 - 2 + 1e-6; u += K.crownEveryM) L2.push(...at(u, r.y - TL.crownM / 2, 0.5), ...lit(TL.crownN, TL.crownGain), K.crownSize, K.crownOn);
      if (nx * SIGN_LAKE.dir[0] + nz * SIGN_LAKE.dir[1] > SIGN_LAKE.min) {
        const sw = Math.min(TL.sign[0], 0.9 * w) / 2;
        for (let u = -sw + 1.5; u <= sw - 1.5 + 1e-6; u += K.signEveryM) for (let v = TL.sign[2] + 1.2; v <= TL.sign[2] + TL.sign[1] - 1.2 + 1e-6; v += K.signEveryM) L2.push(...at(u, r.y - v, 0.6), ...lit(TL.signN, TL.signGain), K.signSize, K.crownOn);
      }
    }
  }
  L.push(...L2);
  for (const d of marinaDocks(I)) {
    for (let i = 0; i + 1 < d.pts.length; i++) {
      const [ax, az] = d.pts[i], [bx, bz] = d.pts[i + 1], Lg = Math.hypot(bx - ax, bz - az);
      for (let t = K.dockEveryM / 2; t < Lg; t += K.dockEveryM) { const k = id++; L.push(ax + (bx - ax) * t / Lg, K.dockY, az + (bz - az) * t / Lg, ...(hash(k, 24) < 0.7 ? COOL : LED), K.dockSize, K.dockOn - hash(k, 25)); }
    }
  }
  return { count: L.length / 8, data: Float32Array.from(L) };
}

// --- Zephyr Cove Resort's buildings missing from OpenStreetMap, from the 2022 NAIP aerial photo (0.6 m; public domain): its one-storey
// log cabins under the pines south-east of the parking lot, the marina's store at the pier's foot, the rental shack on the beach.
// [x, z, len, wid, yaw (deg), storeys] world m; the south shore's house rules (dark wood walls, dark roofs, steep gables) ---
export const ZEPHYR_EXTRA = Object.freeze([
  [13148, -5631, 10, 7, 4, 1], [13234, -5613, 9, 7, 8, 1], [13264, -5615, 11, 8, 2, 1], [13120, -5617, 9, 6, 10, 1],
  [13206, -5664, 8, 6, 6, 1], [13175, -5600, 10, 7, 0, 1], [13290, -5650, 9, 7, 3, 1],
].map(Object.freeze));   // (the marina's store by the pier's foot and the rental shack on the beach are the place mesh's: v2/render/placeMesh.js)
// the resort's parking lots (OSM's landuse parking inside the cove's box): cars in double rows along each lot's longest edge, an aisle
// between the pairs, a July afternoon's share of the stalls taken; dark, dusty colours
export const ZEPHYR_CARS = Object.freeze({ box: Object.freeze([12950, 13450, -6500, -5450]), stallW: 2.7, stallL: 5.4, aisleM: 7.0, fill: 0.55,
  size: Object.freeze([4.6, 1.85, 1.45]), edgeM: 2.0, maxSlope: 0.12 });
const segDz = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / L2)); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
export function zephyrCars(I) {
  const C = ZEPHYR_CARS, B = C.box, inB = (x, z) => x > B[0] && x < B[1] && z > B[2] && z < B[3], recs = [];
  const inPoly = (px, pz, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) c = !c; } return c; };
  // under the pines behind the beach a lot reads as dark shapes in shade: charcoal, graphite, a dusty grey, a brown, a maroon (a white
  // or a blue box in a row there reads as a bright strip from the water)
  const COL = [PART_ID.steel, PART_ID.steel, PART_ID.steel, PART_ID.cable, PART_ID.cable, PART_ID.skirt, PART_ID.skirt, PART_ID.maroon, PART_ID.teak];
  let ck = 0;
  for (const l of I.data.land) {
    if (l.k !== 4) continue;
    const ring = []; for (let j = 0; j < l.r.length; j += 2) ring.push(I.toW(l.r[j], l.r[j + 1]));
    if (!ring.every(([x, z]) => inB(x, z))) continue;
    let best = 0, ux = 1, uz = 0;
    for (let j = 0; j + 1 < ring.length; j++) { const dx = ring[j + 1][0] - ring[j][0], dz = ring[j + 1][1] - ring[j][1], L = Math.hypot(dx, dz); if (L > best) { best = L; ux = dx / L; uz = dz / L; } }
    const nx = -uz, nz = ux, cx0 = ring.reduce((a, q) => a + q[0], 0) / ring.length, cz0 = ring.reduce((a, q) => a + q[1], 0) / ring.length, yaw = Math.atan2(-nz, nx);
    const pitchN = 2 * C.stallL + 0.6 + C.aisleM, edge = (x, z) => { let d = Infinity; for (let j = 0; j + 1 < ring.length; j++) d = Math.min(d, segDz(x, z, ...ring[j], ...ring[j + 1])); return d; };
    for (let v = -300; v <= 300; v += pitchN) for (const side of [0, 1]) {
      const off = v + side * (C.stallL + 0.6) + C.stallL / 2;
      for (let u = -300; u <= 300; u += C.stallW) {
        const x = cx0 + ux * u + nx * off, z = cz0 + uz * u + nz * off;
        if (!inPoly(x, z, ring) || edge(x, z) < C.edgeM + C.size[0] / 2) continue;
        const i = ck++;
        if (hash(800000 + i, 71) > C.fill) continue;
        const g = I.heightAt(x, z), gs = Math.hypot(I.heightAt(x + 3, z) - g, I.heightAt(x, z + 3) - g) / 3;
        if (g < 0.5 || gs > C.maxSlope) continue;
        const col = COL[Math.floor(hash(800000 + i, 72) * COL.length)];
        recs.push({ shear: 0, roof: 0, facade: 0, lit: 0, cls: CLASS.near, mode: MODE.ground, yaw: yaw + (hash(800000 + i, 73) - 0.5) * 0.06 + (hash(800000 + i, 74) < 0.5 ? 0 : Math.PI), kind: KIND.part,
          x, z, len: C.size[0], wid: C.size[1], h: C.size[2], y: 0, tint: col | (col << 4) });
      }
    }
  }
  return recs;
}
export function zephyrRecords(I = null) {
  return [...ZEPHYR_EXTRA.map(([x, z, len, wid, yawDeg, st], i) => {
    const s = Math.floor(hash(700000 + i, 7) * 1e6);
    return { x, z, len, wid, h: st > 1 ? 6.1 : 3.0, y: 0, shear: 0, yaw: yawDeg * Math.PI / 180, roof: Math.min(wid / 2 * (10 / 12), 3.6), kind: KIND.house, mode: MODE.ground,
      tint: [2, 4, 8, 2][s % 4] | ((s >> 3) % 2 ? 0 : 1) << 4, facade: 0, lit: 0.3, cls: CLASS.near };
  }), ...(I ? zephyrCars(I) : [])];
}

export async function packBuildings(I = null) {
  I ??= await inputs();
  const B = buildingRecords(I), Gd = gondolaRecords(I), Mr = marinaRecords(I), Tc = tahoeCityRecords(I);
  const lake = [...B.lake, ...Gd.records], south = [...B.south, ...Mr.records];
  return {
    files: { [SETS.lake.file]: encodeBuildings(lake, I.heightAt), [SETS.south.file]: encodeBuildings(south, I.heightAt), [SETS.north.file]: encodeBuildings(B.north, I.heightAt), [SETS.towers.file]: encodeBuildings(B.towers, I.heightAt), [SETS.tahoecity.file]: encodeBuildings(Tc.records, I.heightAt), [SETS.zephyr.file]: encodeBuildings(zephyrRecords(I), I.heightAt) },
    stats: { ...B.stats, lake: B.lake.length, south: B.south.length, north: B.north.length, gondola: Gd.records.length, gondolaLine: Gd.line, marina: { boats: Mr.boats, records: Mr.records.length, docks: Mr.docks }, tahoeCity: { docks: Tc.docks, cars: Tc.cars, records: Tc.records.length } },
  };
}

// the decoded content of two files, record by record (the check: zlib builds differ in bytes, the content must not)
export function sameContent(a, b) {
  const A = decodeBuildings(a), B = decodeBuildings(b);
  if (A.count !== B.count || A.chunks.length !== B.chunks.length) return `counts ${A.count}/${A.chunks.length} vs ${B.count}/${B.chunks.length}`;
  for (let i = 0; i < A.count; i++) { const x = A.rec(i), y = B.rec(i); for (const k of Object.keys(x)) if (Math.abs(x[k] - y[k]) > 1e-6) return `record ${i} ${k}: ${x[k]} vs ${y[k]}`; }
  return null;
}

async function main() {
  const check = process.argv.includes('--check');
  const { files, stats } = await packBuildings();
  let bad = 0;
  for (const [name, bytes] of Object.entries(files)) {
    const p = resolve(OUT, name), gz = gzipSync(bytes, { level: 9 });
    if (check) {
      const diff = existsSync(p) ? sameContent(gunzipSync(readFileSync(p)), bytes) : 'missing';
      console.log(`${name}: ${diff ? `DIFFERS (${diff})` : 'matches'}`); if (diff) bad++;
    } else { writeFileSync(p, gz); console.log(`${name}: ${decodeBuildings(bytes).count} records, ${bytes.length} B raw, ${gz.length} B gzip`); }
  }
  console.log(JSON.stringify({ ...stats, gondolaLine: `${stats.gondolaLine?.length ?? 0} stations, tops ${stats.gondolaLine?.map((q) => Math.round(q.top - q.ground)).join(' ')} m over the ground` }));
  if (bad) process.exit(1);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
