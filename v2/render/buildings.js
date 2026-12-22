// The lake's buildings and the south shore's landmarks (Phase B of the South Lake birthplace; data: v2/towns/buildings.js,
// tools/v2-buildings-pack.mjs): OpenStreetMap's footprints, the Stateline high-rises, the gondola's terminals, pylons, cables
// and cabins, the boats in the marina's slips. One mesh in blocks (the main body, a cross-gabled wing, a chimney: HOUSE below),
// one pipeline, two instanced draws a frame: the loaded sets' chunks within their range of the eye (4 km; the landmarks 16 km)
// and in the frustum are kept, the near ones (HOUSE.nearM) first with the full mesh, the rest with the far mesh (walls, slopes,
// gables and the wing), their records' indices written to a list (only when the kept set changes), and the draws read the
// instance through it. A compute pass grounds the kept boxes each frame on the terrain the page draws (the coarse levels, the
// south level once it is in: the terrain's own height function, render/terrain.js TERRAIN_HEIGHT; v2/towns/buildings.js
// groundBox is the CPU's twin). Lit as the piers are (render/towns.js SHORE_LIGHT_WGSL: the sun through the transmittance,
// the terrain's shadow (past its map's box the grounding pass's march to the terrain's horizon, HORIZON), the sky's diffuse (toward neutral, as the tea house's) and reflection, the aerial perspective, the
// clouds in front); no texture: every surface is procedural in the fragment stage and filters to its mean when small. The
// houses (HOUSE): overhanging eaves and rakes with fascia and soffit, an L wing, a chimney, lap siding, corner boards, a stone
// foundation, framed windows and a door, shingle or metal roofs, the eave's shadow, warm lit windows at night. The big blocks:
// v1's walls and the high-rises' facades, a framed window grid, a coping band (dark glass by day; lit by a share of windows at
// night, the high-rises brightest). The four Stateline casino towers each their own (TOWER_LOOK: the walls' colour and
// material, the window rhythm, a crown band, a blank sign panel toward the lake, their night lights; no brand drawn). Desktop and tablet only (src/core/features.js buildings; buildingsTier lite: the far mesh
// everywhere).
//
//   const BD = createBuildings({ device, reg, frameBGL, frameStruct, sky, shadow, terrain, hdrTarget, msaa, depthFormat, errors })
//   BD.load(['lake', 'south']) after the first frame (a capture: await BD.prime(sets)); BD.update(eye, viewProj) in fill();
//   BD.run(pass, c) in a compute pass (the grounding); BD.draw(pass, c) in the scene, opaque, after the towns
import { ATMO_WGSL, SKY_READ, AP_READ, LAND_SKY } from './sky.js';
import { TERRAIN_BIND, TERRAIN_HEIGHT } from './terrain.js';
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';
import { SHORE_LIGHT_WGSL } from './towns.js';
import { frustumPlanes, boxInFrustum } from '../terrain/quadtree.js';
import { createLift, LIFT_SHADER } from './heavenly.js';
import { inflate } from '../terrain/decode.js';
import { decodeBuildings, instanceArray, pickChunks, SETS, GROUND, KIND, PART_ID, MODE, INST_FLOATS, STYLE, hash, TOWER_LOOK, SIGN_LAKE, TOWER_ROLE } from '../towns/buildings.js';

export const BUILDING_FILES = Object.freeze(Object.fromEntries(Object.values(SETS).map((s) => [s.id, new URL(`../assets/towns/${s.file}`, import.meta.url)])));
// the look: the big blocks' window grid (m), the panes' share of a cell, the glass, the night's radiance of a lit window (HDR,
// × the high-rises' gain), when it comes on (the sun's elevation, as sin); the houses' own (HOUSE below)
export const LOOK = Object.freeze({ colM: 3.0, floorM: 3.2, pane: [0.16, 0.84, 0.28, 0.82], glass: 0x1d2328, glassTower: 0.8, winRad: 0.02, towerGain: 3.0, nightSin: [0.12, -0.04], rough: 0.85 });
// the houses, cabins, lodges and boathouses (OSM's small kinds) built as a real lakeside house, not a box: the eaves' and the
// rakes' overhang, the fascia (a coping band on a flat roof), a cross-gabled wing on about half the pitched ones (an L inside
// the footprint, its ridge across the main one at the same pitch), a stone chimney on about two in three; lap siding with
// corner boards, a stone foundation (the downhill side's basement wall on a slope), framed windows on a 3 m bay and a door,
// shingle or standing-seam metal roofs, the soffit's shadow line and the eave's cast shadow; warm lit windows after dusk.
// Every pattern filters to its mean as it shrinks under a few pixels, so the far house keeps its value and never pops.
export const HOUSE = Object.freeze({
  ohM: 0.55, rakeM: 0.35, fasciaM: 0.22, copingOhM: 0.18, copingM: 0.45,   // overhangs and bands (m)
  wingShare: 0.55, chimneyShare: 0.65, metalShare: 0.3,                       // how many get a wing, a chimney, a metal roof
  boardM: 0.21, bayM: 3.0, storeyM: 2.9, footM: 0.55, cornerM: 0.14,          // siding, window bays, storeys, foundation, corner boards (m)
  litShare: [0.3, 0.65], houseGain: 4.0,                                      // a lit window's share at night, its radiance × LOOK.winRad
  skyNeutral: 0.6,                                                           // the sky's light toward neutral (the tea house's rule: no blue cast)
  lotM: 5.0, treeN: [3, 6], lotTreeShare: 0.5, treeM: [20.0, 35.0], treeOffM: [1.5, 6.0],   // the yard; its trees (the forest's: yardTrees)
  lakeM: 150, lakeOhM: 0.95, lakeRakeM: 0.6, lakeMetalShare: 0.65, deckM: 2.4,   // a lakeside house (within lakeM of the water): eaves, rakes, metal roofs, its deck
  pitchK: [0.95, 1.05], nightAmb: 0.25, porchShare: 0.7,                     // the roofs' pitch spread; the night's ambient trim; porch lamps
  nearM: 800,                                                                 // a chunk this close draws the full mesh; past it, the far one
  wall: 0x5f5548, trim: [0x2f2b27, 0x3a2c22, 0x34402f],   // trim[0]: a weathered grey-brown, never white (2026-12-02: bright trim read as a toy's outline; then a step darker: beige casings in a low sun)
  roofLum: [0.05, 2.2],   // a house roof's floor (linear value: weathered composition shingle and aged paint, as aerials show them) and its most lift
  flatRoof: [0x8b8983, 0x6c6a65, 0x7a766d],   // a big block's flat roof: pale membrane, gravel ballast, a sun-worn cap sheet (sRGB)
  wallLum: [0.12, 0.035],   // the walls' top linear value: a house, a motel, hotel or condo (Munsell value about 4 and 2.3: dark stained timber)
  stone: 0x59544c, glass: 0x141a20, door: 0x3a281c,   // (stone a step darker, 2026-12-02: the foundations read as a pale band)
  // a house in the forest (the pack's IN_FOREST: the lidar's crowns round it; under open-sky light and a sky-bright metal roof
  // Emerald Bay's houses read as pale grey boxes behind the trees). The canopy hides most of the sky: skyK of its light
  // reaches the walls and roofs, tinted to the stand's shade; no metal roof; the roof a dark needle-strewn shingle (roofMix toward
  // roof); the walls a step darker (wallK); the sky's reflection down to specK
  forest: Object.freeze({ skyK: 0.5, shade: 0x8f9a7c, roof: 0x2a2820, roofMix: 0.55, wallK: 0.8, specK: 0.35 }),
});
// what each vertex is: its part (the material) and, in n.w, its code: the block (0 the main body, 1 the wing, 2 the chimney)
// and how the vertex stage moves it (out along x by the rake, out along z by the eave, down by the eave's drop at the roof's
// pitch, on the roof's height scale, down by the fascia's depth)
export const PART = Object.freeze({ wall: 0, slope: 1, top: 2, bow: 3, gable: 4, fascia: 5, soffit: 6, chimney: 7, apron: 8, deck: 9, rail: 10 });
export const CODE = Object.freeze({ pushX: 8, pushZ: 16, drop: 32, roofY: 64, fdown: 128 });
// the blocks: the main body, the wing, the chimney (a big block's rooftop plant), the yard (a ring draped on the terrain round
// the footprint). The yard's trees are the forest's own (yardTrees below, render/forest.js setYard)
export const BLOCK = Object.freeze({ main: 0, wing: 1, chimney: 2, apron: 3, deck: 4 });

// the unit mesh, in blocks: each block x, z ∈ [−0.5, 0.5], y ∈ [0, 1] (walls: base to eaves; with CODE.roofY: eaves to ridge).
// The main block: the walls (their bow third, x > 0.15: part bow, which a hull pinches to a point), the flat top, two slopes
// (ridge along x), two gables, the slopes' undersides (the soffit), the eaves' and the rakes' fascia. The wing: the same
// without the top and the bow. The chimney: a box. Each vertex: x, y, z, part, the normal (a slope's is made in the vertex
// stage), the code. Faces wound counter-clockwise from outside (checked here against the normal on the moved positions).
// The yard: free vertices (below). → { V, I, near: the full mesh's index count, farFirst, farCount: the far mesh's (the walls,
// slopes, gables and the yard) }
export function unitMesh() {
  const V = [], I = [], far = [];
  const at = (p, code) => {   // a stand-in position with every move applied (for the winding check only)
    const sx = Math.sign(p[0]), sz = Math.sign(p[2]);
    let y = p[1];
    if (code & CODE.roofY) y = 1 + p[1] * 0.5 - (code & CODE.drop ? 0.05 : 0) - (code & CODE.fdown ? 0.1 : 0);
    return [p[0] + (code & CODE.pushX ? 0.1 * sx : 0), y, p[2] + (code & CODE.pushZ ? 0.1 * sz : 0)];
  };
  const face = (pts, n, part, codes, isFar) => {
    const b = V.length / 8;
    pts.forEach((p, k) => V.push(p[0], p[1], p[2], part, n[0], n[1], n[2], codes[k]));
    const P = pts.map((p, k) => at(p, codes[k]));
    const nn = part === PART.slope ? [0, 1, n[2]] : part === PART.soffit ? [0, -1, n[2]] : n;
    const tri = (a, c, d) => {
      const A = P[a], C = P[c], D = P[d];
      const u = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], w = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
      const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const t = (x[0] * nn[0] + x[1] * nn[1] + x[2] * nn[2]) >= 0 ? [b + a, b + c, b + d] : [b + a, b + d, b + c];
      I.push(...t); if (isFar) far.push(...t);
    };
    tri(0, 1, 2); if (pts.length === 4) tri(0, 2, 3);
  };
  const { pushX, pushZ, drop, roofY, fdown } = CODE;
  function gabled(blk, withTop, bowSplit) {
    const c = (k) => blk | k, X = 0.15;
    const w4 = c(0);
    for (const s of [-1, 1]) {
      if (bowSplit) {
        face([[-0.5, 0, s * 0.5], [X, 0, s * 0.5], [X, 1, s * 0.5], [-0.5, 1, s * 0.5]], [0, 0, s], PART.wall, [w4, w4, w4, w4], true);
        face([[X, 0, s * 0.5], [0.5, 0, s * 0.5], [0.5, 1, s * 0.5], [X, 1, s * 0.5]], [0, 0, s], PART.bow, [w4, w4, w4, w4], true);
        face([[s * 0.5, 0, -0.5], [s * 0.5, 0, 0.5], [s * 0.5, 1, 0.5], [s * 0.5, 1, -0.5]], [s, 0, 0], s > 0 ? PART.bow : PART.wall, [w4, w4, w4, w4], true);
      } else {
        face([[-0.5, 0, s * 0.5], [0.5, 0, s * 0.5], [0.5, 1, s * 0.5], [-0.5, 1, s * 0.5]], [0, 0, s], PART.wall, [w4, w4, w4, w4], true);
        face([[s * 0.5, 0, -0.5], [s * 0.5, 0, 0.5], [s * 0.5, 1, 0.5], [s * 0.5, 1, -0.5]], [s, 0, 0], PART.wall, [w4, w4, w4, w4], true);
      }
    }
    if (withTop) {
      face([[-0.5, 1, -0.5], [X, 1, -0.5], [X, 1, 0.5], [-0.5, 1, 0.5]], [0, 1, 0], PART.top, [w4, w4, w4, w4], true);
      face([[X, 1, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5], [X, 1, 0.5]], [0, 1, 0], PART.top, [w4, w4, w4, w4], true);
    }
    const eave = c(roofY | pushX | pushZ | drop), ridge = c(roofY | pushX), wallTop = c(roofY);
    for (const s of [-1, 1]) {
      const sl = [[-0.5, 0, s * 0.5], [0.5, 0, s * 0.5], [0.5, 1, 0], [-0.5, 1, 0]], sc = [eave, eave, ridge, ridge];
      face(sl, [0, 1, s], PART.slope, sc, true);                   // a slope (its normal: the vertex stage's)
      face(sl, [0, -1, s], PART.soffit, sc, false);                // its underside: the soffit under the eave and the rake
      face([[s * 0.5, 0, -0.5], [s * 0.5, 0, 0.5], [s * 0.5, 1, 0]], [s, 0, 0], PART.gable, [wallTop, wallTop, wallTop], true);   // a gable end
      // the eave's fascia (a flat roof's coping band) and the rakes' barge boards
      face([[-0.5, 0, s * 0.5], [0.5, 0, s * 0.5], [0.5, 0, s * 0.5], [-0.5, 0, s * 0.5]], [0, 0, s], PART.fascia, [c(roofY | pushX | pushZ | drop | fdown), c(roofY | pushX | pushZ | drop | fdown), eave, eave], false);
      for (const t of [-1, 1]) face([[s * 0.5, 0, t * 0.5], [s * 0.5, 1, 0], [s * 0.5, 1, 0], [s * 0.5, 0, t * 0.5]], [s, 0, 0], PART.fascia, [c(roofY | pushX | pushZ | drop | fdown), c(roofY | pushX | fdown), ridge, eave], false);
    }
  }
  gabled(0, true, true);
  gabled(1, false, false);
  // the chimney: four sides and its cap
  const ch = 2;
  for (const s of [-1, 1]) {
    face([[-0.5, 0, s * 0.5], [0.5, 0, s * 0.5], [0.5, 1, s * 0.5], [-0.5, 1, s * 0.5]], [0, 0, s], PART.chimney, [ch, ch, ch, ch], false);
    face([[s * 0.5, 0, -0.5], [s * 0.5, 0, 0.5], [s * 0.5, 1, 0.5], [s * 0.5, 1, -0.5]], [s, 0, 0], PART.chimney, [ch, ch, ch, ch], false);
  }
  face([[-0.5, 1, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]], [0, 1, 0], PART.chimney, [ch, ch, ch, ch], false);
  // a lakeside house's deck (block 4) off the main block's −z wall: x ∈ [−0.5, 0.5], z ∈ [−1, 0] (0 at the wall), y 0 (the ground)
  // to 1 (the deck), its railing y 1 to 2 on the three open edges, both faces (the shader cuts the pickets); the far mesh keeps
  // the deck and its skirt
  const dk = BLOCK.deck, d4 = [dk, dk, dk, dk];
  face([[-0.5, 1, -1], [0.5, 1, -1], [0.5, 1, 0], [-0.5, 1, 0]], [0, 1, 0], PART.deck, d4, true);
  face([[-0.5, 0, -1], [0.5, 0, -1], [0.5, 1, -1], [-0.5, 1, -1]], [0, 0, -1], PART.deck, d4, true);
  for (const sx of [-1, 1]) face([[sx * 0.5, 0, -1], [sx * 0.5, 0, 0], [sx * 0.5, 1, 0], [sx * 0.5, 1, -1]], [sx, 0, 0], PART.deck, d4, true);
  for (const sg of [-1, 1]) {
    face([[-0.5, 1, -1], [0.5, 1, -1], [0.5, 2, -1], [-0.5, 2, -1]], [0, 0, -sg], PART.rail, d4, false);
    for (const sx of [-1, 1]) face([[sx * 0.5, 1, -1], [sx * 0.5, 1, 0], [sx * 0.5, 2, 0], [sx * 0.5, 2, -1]], [sx * sg, 0, 0], PART.rail, d4, false);
  }
  // free vertices with their own (smooth) normals; a triangle wound counter-clockwise seen along `out` (its outside)
  const vtx = (p, part, n, code) => { V.push(p[0], p[1], p[2], part, n[0], n[1], n[2], code); return V.length / 8 - 1; };
  const tri3 = (a, b, c, out, isFar, P) => {
    const A = P(a), B = P(b), C = P(c);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const t = x[0] * out[0] + x[1] * out[1] + x[2] * out[2] >= 0 ? [a, b, c] : [a, c, b];
    I.push(...t); if (isFar) far.push(...t);
  };
  const posOf = (i) => [V[i * 8], V[i * 8 + 1], V[i * 8 + 2]];
  // the yard: the footprint's 4 corners (samples 8–11) to a ring of 8 points out past it (samples 0–7), each point's height the
  // grounding pass's sample (p.y holds the sample's index)
  const OUT = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], IN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const ring = OUT.map((o, i) => vtx([o[0], i, o[1]], PART.apron, [0, 1, 0], BLOCK.apron));
  const inner = IN.map((o, i) => vtx([o[0], 8 + i, o[1]], PART.apron, [0, 1, 0], BLOCK.apron));
  const flat = (i) => { const k = V[i * 8 + 1] >= 8 ? 1 : 1.5; return [V[i * 8] * k, 0, V[i * 8 + 2] * k]; };
  for (let sd = 0; sd < 4; sd++) {
    const a = inner[sd], b = inner[(sd + 1) % 4], o0 = ring[2 * sd], o1 = ring[2 * sd + 1], o2 = ring[(2 * sd + 2) % 8];
    tri3(a, o0, o1, [0, 1, 0], true, flat); tri3(a, o1, b, [0, 1, 0], true, flat); tri3(b, o1, o2, [0, 1, 0], true, flat);
  }
  const near = I.length;
  I.push(...far);
  return { V: new Float32Array(V), I: new Uint16Array(I), near, farFirst: near, farCount: far.length };
}

const hexLin = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((b) => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(5)).join(', ')})`;
// the canopy's light on a house in the forest: the stand's shade colour at unit luminance, × skyK
const CANOPY_SKY = ((c) => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((x) => x / l * HOUSE.forest.skyK); })(hexLin(HOUSE.forest.shade));
const INST_STRUCT = 'struct Inst { a: vec4f, b: vec4f, c: vec4f, d: vec4u }';
const isHouseKind = (k) => k === KIND.house || k === KIND.lodge || k === KIND.boathouse;
// the yard's trees: the south shore's houses stand under tall pines (Lakeside Park: cabins tucked under Jeffrey pines that tower
// over the roofs and hide them from above; Jeffrey pine 24–43 m): three to six trees round every house (HOUSE.treeN), one or two
// at a big lot's edge, 20–35 m, 1.5 to 6 m out from the walls so their crowns reach over the eaves; Jeffrey pines mostly, white
// firs and lodgepoles among them (the forest's own cards, lod and tier: render/forest.js setYard). None inside another record's
// footprint (a 1 m margin), none in the lake (the place pass drops those). D: a decoded set; first: its records' global index
// (the draw's hash runs on it) → [{ x, z, h, r, layer }]
export function yardTrees(D, first = 0) {
  const out = [], recs = [], grid = new Map(), G = 40;
  for (let i = 0; i < D.count; i++) {
    const r = D.rec(i); recs.push(r);
    if (r.kind >= KIND.hull || r.mode !== MODE.ground) continue;
    const k = `${Math.floor(r.x / G)},${Math.floor(r.z / G)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  }
  const inside = (x, z) => {
    const gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (const j of grid.get(`${gx + dx},${gz + dz}`) ?? []) {
      const q = recs[j], ca = Math.cos(q.yaw), sa = Math.sin(q.yaw), ux = x - q.x, uz = z - q.z;
      if (Math.abs(ux * ca - uz * sa) < q.len / 2 + 1 && Math.abs(ux * sa + uz * ca) < q.wid / 2 + 1) return true;
    }
    return false;
  };
  for (let i = 0; i < D.count; i++) {
    const r = recs[i], rid = first + i;
    if (r.kind >= KIND.hull || r.mode !== MODE.ground) continue;
    const house = isHouseKind(r.kind);
    const n = house ? HOUSE.treeN[0] + Math.floor(hash(rid, 101) * (HOUSE.treeN[1] - HOUSE.treeN[0] + 1)) : hash(rid, 101) < HOUSE.lotTreeShare ? 1 + Math.floor(hash(rid, 102) * 2) : 0;
    const ca = Math.cos(r.yaw), sa = Math.sin(r.yaw), c0 = Math.floor(hash(rid, 103) * 4);
    for (let j = 0; j < n; j++) {
      // round the lot: each tree on its own side (then round again), along it anywhere, out from the wall by 1.5 to 6 m
      const side = (c0 + j) % 4, t = hash(rid, 110 + j) * 2 - 1, off = HOUSE.treeOffM[0] + (HOUSE.treeOffM[1] - HOUSE.treeOffM[0]) * hash(rid, 120 + j);
      const lx = side < 2 ? t * (r.len / 2 + off * 0.6) : (side === 2 ? 1 : -1) * (r.len / 2 + off);
      const lz = side < 2 ? (side === 0 ? 1 : -1) * (r.wid / 2 + off) : t * (r.wid / 2 + off * 0.6);
      const x = r.x + lx * ca + lz * sa, z = r.z - lx * sa + lz * ca;
      if (inside(x, z)) continue;
      const h = HOUSE.treeM[0] + (HOUSE.treeM[1] - HOUSE.treeM[0]) * hash(rid, 130 + j);
      const u = hash(rid, 140 + j), layer = u < 0.7 ? 0 : u < 0.88 ? 2 : 1;
      out.push({ x, z, h, r: (0.9 + 0.09 * h) * (0.8 + 0.4 * hash(rid, 150 + j)) * 1.1, layer });
    }
  }
  return out;
}
// a building's own numbers (its record's index hashed): the same in the grounding pass and the draw
const HASH_WGSL = `fn pcg(v: u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn hr(i: u32, k: u32) -> f32 { return f32(pcg(i * 16u + k) >> 8u) / 16777216.0; }
fn isHouse(kind: u32) -> bool { return kind == ${KIND.house}u || kind == ${KIND.lodge}u || kind == ${KIND.boathouse}u; }
// the yard's reach past the footprint (m): a big block's lot 5; none for a house (it stands on the ground round it: a yard drawn
// over the terrain read as a model's plinth from the air), a hull or a part
fn yardM(kind: u32) -> f32 { return select(0.0, ${HOUSE.lotM.toFixed(2)}, kind < ${KIND.hull}u && !isHouse(kind)); }`;

// the terrain's horizon toward the sun (a building past the shadow map's box read no shadow and stood lit on a slope already in
// the evening shade): a march from the point toward the sun over the terrain's heights, its steps growing 13 % (12 m to about
// 15 km), stopped once the ray clears the basin's highest ground; the margin of the highest ground over the sun's ray, as a
// slope, through a soft edge about the sun's disc wide (the 1.3 km relief 2.5 km out, the map's box edge, needs a sun under 27°).
// sun: the unit vector to the sun, w 1 when the sun shadow is on
export const HORIZON = Object.freeze({ firstM: 12, grow: 1.13, steps: 64, clearM: 1600, edge: 0.006, highTan: 0.47 });   // highTan: over about 25° no march
const SUN_HORIZON_WGSL = `fn sunOverHorizon(x: f32, z: f32, y: f32, sun: vec4f) -> f32 {
  if (sun.w < 0.5) { return 1.0; }
  let hl = length(sun.xz); if (hl < 1e-4) { return 1.0; }
  let dir = sun.xz / hl; let tanE = sun.y / hl;
  if (tanE > ${HORIZON.highTan.toFixed(2)}) { return 1.0; }   // a sun this high clears the basin's ridges past the map's box (the map holds the near ones)
  var d = ${HORIZON.firstM.toFixed(1)}; var worst = -1.0;
  for (var i = 0; i < ${HORIZON.steps}; i++) {
    let ry = y + d * tanE;
    if (ry > ${HORIZON.clearM.toFixed(1)}) { break; }
    let t = terrainHeight(x + dir.x * d, z + dir.y * d);
    worst = max(worst, (t - ry) / d);
    if (worst > ${HORIZON.edge.toFixed(4)}) { break; }
    d = d * ${HORIZON.grow.toFixed(3)};
  }
  return 1.0 - smoothstep(-${HORIZON.edge.toFixed(4)}, ${HORIZON.edge.toFixed(4)}, worst);
}`;

// the grounding: one thread a kept box; → G[k] = (base, top) for the box in slot k (groundBox's twin)
export const GROUND_WGSL = `${TERRAIN_BIND(0)}
${TERRAIN_HEIGHT}
${INST_STRUCT}
struct GP { n: u32, p1: u32, p2: u32, p3: u32, sun: vec4f }
@group(1) @binding(0) var<storage, read> INST: array<Inst>;
@group(1) @binding(1) var<storage, read> IDX: array<u32>;
@group(1) @binding(2) var<storage, read_write> G: array<vec2f>;
@group(1) @binding(3) var<uniform> GPU_: GP;
@group(1) @binding(4) var<storage, read_write> GY: array<vec4f>;
@group(1) @binding(5) var<storage, read_write> SV: array<vec2f>;
${HASH_WGSL}
${SUN_HORIZON_WGSL}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; if (k >= GPU_.n) { return; }
  let rid = IDX[k]; let q = INST[rid];
  let mode = (u32(q.c.y) >> 4u) & 3u;
  if (mode == ${MODE.abs}u) {
    G[k] = vec2f(q.a.y, q.a.y + q.b.z);
    // a box on the water (a floating dock, a pier's hut: under 3 m over the lake) takes the sun over the horizon as a grounded one
    if (q.a.y < 3.0) { let sv = sunOverHorizon(q.a.x, q.a.z, q.a.y + 1.5, GPU_.sun); SV[k] = vec2f(sv, sv); }
    return;
  }
  if (mode == ${MODE.foot}u) {
    let fb = terrainHeight(q.a.x, q.a.z) - ${GROUND.footSink.toFixed(2)}; G[k] = vec2f(fb, q.a.y);
    // a Stateline tower's boxes (a look in the facade's high nibble): the sun over the horizon too, as a grounded box's
    if (((u32(q.c.y) >> 12u) & 15u) > 0u) { SV[k] = vec2f(sunOverHorizon(q.a.x, q.a.z, fb + 1.5, GPU_.sun), sunOverHorizon(q.a.x, q.a.z, q.a.y, GPU_.sun)); }
    return;
  }
  let ca = cos(q.a.w); let sa = sin(q.a.w); let hl = q.b.x * 0.5; let hw = q.b.y * 0.5;
  var y0 = 1e9; var y1 = -1e9; var ym = 0.0;
  for (var c = 0; c < 4; c++) {
    let u = select(-1.0, 1.0, c == 1 || c == 2); let v = select(-1.0, 1.0, c >= 2);
    let y = terrainHeight(q.a.x + u * hl * ca + v * hw * sa, q.a.z - u * hl * sa + v * hw * ca);
    y0 = min(y0, y); y1 = max(y1, y); ym += 0.25 * y;
  }
  let base = max(y0, ym - ${GROUND.sinkMax.toFixed(2)}) - ${GROUND.under.toFixed(2)};
  // the yard's 12 heights: a ring of 8 past the footprint (corners and mids), then the footprint's 4 corners
  let e = yardM(u32(q.c.y) & 15u);
  var hs: array<f32, 12>;
  for (var i = 0; i < 12; i++) {
    var u = 0.0; var v = 0.0; var r = 1.0;
    if (i < 8) { let o = array<vec2f, 8>(vec2f(-1.0, -1.0), vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 0.0)); u = o[i].x * (hl + e); v = o[i].y * (hw + e); }
    else { let o = array<vec2f, 4>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0)); u = o[i - 8].x * hl; v = o[i - 8].y * hw; }
    hs[i] = terrainHeight(q.a.x + u * ca + v * sa, q.a.z - u * sa + v * ca);
  }
  GY[3u * k] = vec4f(hs[0], hs[1], hs[2], hs[3]); GY[3u * k + 1u] = vec4f(hs[4], hs[5], hs[6], hs[7]); GY[3u * k + 2u] = vec4f(hs[8], hs[9], hs[10], hs[11]);
  let top = ym + q.b.z + min(${GROUND.uphill.toFixed(2)}, max(0.0, y1 - ${GROUND.uphillFree.toFixed(2)} - ym));
  G[k] = vec2f(base, top);
  // the sun over the terrain's horizon at the foot and at the eaves (1 lit, 0 behind a ridge)
  SV[k] = vec2f(sunOverHorizon(q.a.x, q.a.z, base + 1.5, GPU_.sun), sunOverHorizon(q.a.x, q.a.z, top, GPU_.sun));
}`;

// the Stateline towers' looks (v2/towns/buildings.js TOWER_LOOK) as WGSL: one struct a look, the colours linear, the night's
// lights × LOOK.winRad × their gain
const f3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`;
const lit3 = (a, g) => f3(a.map((x) => x * g * LOOK.winRad));
const TOWER_WGSL = `struct TL { band: vec3f, glass: vec3f, crown: vec3f, crownN: vec3f, signDay: vec3f, signN: vec3f, wash: vec3f, pane: vec4f, sign: vec3f, curtain: f32, colM: f32, facet: f32, pier: f32, crownM: f32, strip: f32 }
fn towerLook(i: u32) -> TL {
  let a = array<TL, ${TOWER_LOOK.length}>(${TOWER_LOOK.map((L) => (L ? `TL(${v3(hexLin(L.band))}, ${v3(hexLin(L.glass))}, ${v3(hexLin(L.crown))}, ${lit3(L.crownN, L.crownGain)}, ${v3(hexLin(L.signDay))}, ${lit3(L.signN, L.signGain)}, ${lit3(L.wash, L.washGain)}, vec4f(${L.pane.map((x) => x.toFixed(3)).join(', ')}), ${f3(L.sign)}, ${L.curtain.toFixed(1)}, ${L.colM.toFixed(2)}, ${L.facet.toFixed(3)}, ${L.pier.toFixed(3)}, ${L.crownM.toFixed(2)}, ${L.strip.toFixed(1)})`
    : 'TL(vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0), vec4f(0.0), vec3f(0.0), 0.0, 3.0, 0.0, 0.0, 0.0, 0.0)')).join(',\n    ')});
  return a[min(i, ${TOWER_LOOK.length - 1}u)];
}`;

export const BUILDINGS_WGSL = (fs) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
@group(2) @binding(0) var tShadowT: texture_depth_2d;
@group(2) @binding(1) var sShadowT: sampler_comparison;
${SHADOW_STRUCT}
@group(2) @binding(2) var<uniform> SH: Shadow;
${SHADOW_READ('tShadowT', 'sShadowT')}
${INST_STRUCT}
@group(3) @binding(0) var<storage, read> INST: array<Inst>;
@group(3) @binding(1) var<storage, read> IDX: array<u32>;
@group(3) @binding(2) var<storage, read> G: array<vec2f>;
@group(3) @binding(3) var<storage, read> GY: array<vec4f>;
@group(3) @binding(4) var<storage, read> SV: array<vec2f>;
fn srgbToLin(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
fn unpackRGB(w: u32) -> vec3f { return srgbToLin(vec3f(f32(w & 255u), f32((w >> 8u) & 255u), f32((w >> 16u) & 255u)) / 255.0); }
${HASH_WGSL}
${TOWER_WGSL}
fn desat(c: vec3f, k: f32) -> vec3f { return mix(c, vec3f(dot(c, vec3f(0.2126, 0.7152, 0.0722))), k); }
fn yardH(k: u32, i: u32) -> f32 { let a = GY[3u * k + i / 4u]; let j = i % 4u; return select(select(select(a.w, a.z, j == 2u), a.y, j == 1u), a.x, j == 0u); }
struct VI { @location(0) p: vec4f, @location(1) n: vec4f }
// wl: along the face (m, from its middle), over the base (m), the face's half width (m), under the eaves (m)
// info: the material, the kind, the lit share, the building's hash; ex: the mean ground over the base, the door's x on the
// face (1e9: none; a big block: its facade), the storeys' top over the ground, the eave's overhang; rf: the roof's along-ridge
// and down-slope metres (the yard: its share of the way out, 0 at the walls, and 0)
struct VO { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) alb: vec3f, @location(3) wl: vec4f,
  @location(4) @interpolate(flat) info: vec4f, @location(5) @interpolate(flat) ex: vec4f, @location(6) rf: vec2f,
  @location(7) @interpolate(flat) sv: vec4f }   // sv: the sun over the horizon at the foot and the eaves, the base and the eaves' height
@vertex fn vs(v: VI, @builtin(instance_index) k: u32) -> VO {
  let rid = IDX[k]; let q = INST[rid]; let g = G[k];
  let flags = u32(q.c.y); let kind = flags & 15u; let style = select(0u, (flags >> 8u) & 15u, isHouse(flags & 15u)); let lakeH = isHouse(flags & 15u) && ((flags >> 12u) & 1u) == 1u; let lakeEnd = lakeH && ((flags >> 13u) & 1u) == 1u; let inForest = isHouse(flags & 15u) && ((flags >> 14u) & 1u) == 1u; let part = u32(v.p.w + 0.5); let code = u32(v.n.w + 0.5); let blk = code & 7u;
  let len = q.b.x; let wid = q.b.y; let base = g.x;
  // The gondola bake uses a canvas roof on both cabin liveries.
  let trimId = u32(q.c.w);
  let car = kind == ${KIND.part}u && (trimId >> 4u) == ${PART_ID.canvas}u && abs(len - 2.4) < 0.02 && abs(q.b.z - 2.6) < 0.02;
  let wire = kind == ${KIND.part}u && trimId == ${PART_ID.cable * 17}u && len > 10.0 && wid < 0.55;
  let isBld = kind < ${KIND.hull}u;
  let house = isHouse(kind);
  let pitched = isBld && q.b.w > 0.3;
  // the spread: a house's roof pitch and its eaves' height vary by its hash, so a row never repeats
  let roof = select(q.b.w, q.b.w * mix(${HOUSE.pitchK[0].toFixed(2)}, ${HOUSE.pitchK[1].toFixed(2)}, hr(rid, 13u)), house && pitched);
  let top = g.y + select(0.0, (hr(rid, 14u) - 0.5) * 0.9, house);
  // the eaves: a lakeside house's deeper (snow country: the eave shades the lake glass and drops the snow clear of the deck)
  let oh = select(select(select(0.0,0.085,car), ${HOUSE.copingOhM.toFixed(2)}, isBld), select(${HOUSE.ohM.toFixed(2)}, ${HOUSE.lakeOhM.toFixed(2)}, lakeH), pitched);
  let ohx = select(oh, select(${HOUSE.rakeM.toFixed(2)}, ${HOUSE.lakeRakeM.toFixed(2)}, lakeH), pitched);
  let fh = select(select(select(0.0,0.13,car), ${HOUSE.copingM.toFixed(2)}, isBld), ${HOUSE.fasciaM.toFixed(2)}, pitched);
  let pitch = select(0.0, roof / max(wid * 0.5, 0.1), pitched);
  // the massing: an L (a cross-gabled wing inside the footprint) and a chimney, by the building's hash
  let hasL = house && pitched && len > 7.5 && wid > 6.5 && hr(rid, 1u) < ${HOUSE.wingShare.toFixed(2)} && style != ${STYLE.motel}u;
  let d = select(0.0, mix(0.3, 0.42, hr(rid, 2u)), hasL);
  let mW = (1.0 - d) * wid; let mCz = -0.5 * d * wid;
  let mRoof = select(roof, pitch * mW * 0.5, pitched);
  let sgn = select(-1.0, 1.0, hr(rid, 3u) > 0.5);
  let wW = min(mix(0.38, 0.5, hr(rid, 4u)) * len, 0.85 * mW);
  let wL = wid * 0.5 - mCz;
  let wC = vec2f(sgn * (len * 0.5 - wW * 0.5), (mCz + wid * 0.5) * 0.5);
  let hasC = house && pitched && len > 5.0 && hr(rid, 5u) < ${HOUSE.chimneyShare.toFixed(2)} && style != ${STYLE.motel}u && style != ${STYLE.condo}u;
  let plant = isBld && !house && !pitched && len > 12.0 && wid > 10.0;   // a big block's rooftop plant (the chimney block)
  // a Stateline tower's look (TOWER_LOOK) and its part's role (TOWER_ROLE)
  let sig = select(0u, (flags >> ${8 + 4}u) & 15u, kind == ${KIND.high}u || kind == ${KIND.mid}u);
  let role = select(0u, (flags >> 8u) & 15u, kind == ${KIND.mid}u && sig > 0u);   // TOWER_ROLE (the tower's own box: windows)
  let e = select(yardM(kind), 0.0, sig > 0u);   // (a tower's boxes stand on its podium: no yard)
  var BL = len; var BW = mW; var BR = mRoof; var en = 1.0;
  // Set the relief beyond the ends of the fins, under the cornice.
  if (sig == 2u && kind == ${KIND.high}u && blk == 0u) { BL += 5.25; }
  if (sig == 1u && role == ${TOWER_ROLE.crown}u && blk == 0u) { BW += 5.0; }
  if (blk == 1u) { BL = wL; BW = wW; BR = pitch * wW * 0.5; en = select(0.0, 1.0, hasL); }
  if (blk == 2u) {
    BL = select(0.9, len * mix(0.15, 0.3, hr(rid, 16u)), plant); BW = select(0.7, wid * mix(0.2, 0.35, hr(rid, 17u)), plant); BR = 0.0;
    en = select(0.0, 1.0, hasC || plant);
    if (sig > 0u) { en = 0.0; }   // a tower's plant is its own parts
  }
  var mx = v.p.x * BL; var mz = v.p.z * BW;
  if ((code & ${CODE.pushX}u) != 0u) { mx += sign(v.p.x) * ohx; }
  if ((code & ${CODE.pushZ}u) != 0u) { mz += sign(v.p.z) * oh; }
  var ly: f32;
  if (blk == 2u) { ly = select(mix(top - 0.5, top + 0.7 * mRoof + 1.1, v.p.y), mix(top - 0.3, top + 2.6, v.p.y), plant); }
  else if ((code & ${CODE.roofY}u) != 0u) {
    ly = top + v.p.y * BR;
    if ((code & ${CODE.drop}u) != 0u) { ly -= oh * pitch; }
    if ((code & ${CODE.fdown}u) != 0u) { ly -= fh; }
  } else { ly = mix(base, top, v.p.y); }
  var nl = v.n.xyz;
  if (part == ${PART.slope}u) { nl = normalize(vec3f(0.0, 0.5 * BW, v.n.z * max(BR, 1e-3))); }
  if (part == ${PART.soffit}u) { nl = -normalize(vec3f(0.0, 0.5 * BW, v.n.z * max(BR, 1e-3))); }
  if (kind == ${KIND.hull}u && blk == 0u && v.p.x > 0.15) {   // a hull's bow: the sides pinched to the stem
    mz *= 1.0 - (v.p.x - 0.15) / 0.35;
    if (part == ${PART.bow}u && abs(v.n.z) > 0.5) { nl = normalize(vec3f(0.5 * wid, 0.0, v.n.z * 0.35 * len)); }
  }
  if (blk == 0u) { ly += q.c.x * v.p.x; }   // a cable span's rise (its shear)
  if (car && blk == 0u) {
    let taper = mix(0.89,1.0,v.p.y);
    mx *= taper; mz *= taper;
  }
  if (wire && blk == 0u) {
    // Project a slender haul rope, retaining subpixel coverage at range.
    let width = clamp(distance(F.cam.xyz, q.a.xyz) * 0.00046, 0.054, 0.21);
    mz *= width / wid;
    let level = select(v.p.y, 1.0, (code & ${CODE.roofY}u) != 0u);
    ly = base + 0.5*q.b.z + q.c.x*v.p.x + width*(level - 0.5);
  }
  let along = select(mz, mx, abs(v.n.z) > 0.5); let halfX = 0.5 * select(BW, BL, abs(v.n.z) > 0.5);
  mx *= en; mz *= en;
  var fx = mx; var fz = mCz + mz; var nf = nl;
  var yt = 0.0;   // the yard: its share of the way out
  if (blk == 1u) { fx = wC.x - mz; fz = wC.y + mx; nf = vec3f(-nl.z, nl.y, nl.x); }
  if (blk == 2u) {
    fx = select(-sgn * (len * 0.5 - 1.1), (hr(rid, 18u) - 0.5) * (len - BL) * 0.8, plant) + mx;
    fz = select(mCz + 0.15 * mW, (hr(rid, 19u) - 0.5) * (wid - BW) * 0.8, plant) + mz;
  }
  // Reuse the unused rooftop plant block as the 3.2 m hanger.
  if (car && blk == 2u) {
    fx = v.p.x * 0.14; fz = v.p.z * 0.12;
    ly = top + v.p.y * 3.28;
  }
  // The ribbed concrete tower has a recessed top storey with a broad
  // overhanging cornice. Reuse its otherwise dormant roof mesh.
  if (sig == 2u && kind == ${KIND.high}u && blk == 2u) {
    fx = v.p.x * (len + 9.2); fz = v.p.z * (wid + 4.6);
    ly = top - 0.6 + v.p.y * 1.45;
  }
  var deckY = 0.0;
  if (blk == ${BLOCK.deck}u) {
    // the deck: along the main block's −z wall (the lake's side), its top at the floor, its railing a metre over it
    // (on a lake end: along the −x end wall instead, the mesh turned a quarter about y)
    let dl = select(min(len * 0.75, len - 1.0), min(wid * 0.8, wid - 0.6), lakeEnd) * select(0.0, 1.0, lakeH && pitched && style == 0u); let dd = ${HOUSE.deckM.toFixed(2)};
    deckY = top - q.b.z + ${HOUSE.footM.toFixed(2)} + 0.1;
    let on = select(0.0, 1.0, dl > 0.0);
    fx = v.p.x * dl; fz = -wid * 0.5 + v.p.z * dd * on; nf = v.n.xyz;
    if (lakeEnd) { fx = -len * 0.5 + v.p.z * dd * on; fz = -v.p.x * dl; nf = vec3f(v.n.z, v.n.y, -v.n.x); }
    ly = select(deckY + (v.p.y - 1.0) * 1.0, mix(base, deckY, v.p.y), v.p.y <= 1.001);
  }
  if (blk == ${BLOCK.apron}u) {
    let i = u32(v.p.y + 0.5); let out = select(e, 0.0, i >= 8u);
    fx = v.p.x * (len * 0.5 + out); fz = v.p.z * (wid * 0.5 + out); ly = yardH(k, i) + 0.07;
    yt = select(1.0, 0.0, i >= 8u);
    if (e <= 0.0) { fx = 0.0; fz = 0.0; }
  }
  let ca = cos(q.a.w); let sa = sin(q.a.w);
  let w = vec3f(q.a.x + fx * ca + fz * sa, ly, q.a.z - fx * sa + fz * ca);
  var o: VO; o.pos = F.viewProj * vec4f(w, 1.0); o.world = w; o.n = vec3f(nf.x * ca + nf.z * sa, nf.y, -nf.x * sa + nf.z * ca);
  // the materials: 0 plain (a hull, a part), 1 siding, 2 a big block's wall, 3 shingle, 4 metal, 5 a flat roof, 6 trim, 7 soffit,
  // 8 the chimney's stone, 9 a gable's siding, 10 the yard, 13 rooftop plant
  let hb = hr(rid, 0u);
  let wallC = unpackRGB(q.d.x); let roofC = unpackRGB(q.d.y);
  let tr = hr(rid, 6u);
  let trim = select(select(${v3(hexLin(HOUSE.trim[2]))}, ${v3(hexLin(HOUSE.trim[1]))}, tr < 0.85), ${v3(hexLin(HOUSE.trim[0]))}, tr < 0.6);
  let roofPart = part == ${PART.slope}u || part == ${PART.top}u;
  let wallPart = part == ${PART.wall}u || part == ${PART.bow}u;
  var mat = 0u; var alb = select(wallC, roofC, roofPart);
  if (house) {
    var wv = desat(wallC, 0.08) * (0.62 + 0.25 * hr(rid, 7u));
    // (2026-12-02: a pale chip still lit as a pale flat box in a low sun, the 3-storey hotel most) the walls' value capped, a big
    // multi-storey front lower still: a large pale face reads flat where a small one reads as a house
    let wl0 = dot(wv, vec3f(0.2126, 0.7152, 0.0722));
    let big = style >= ${STYLE.motel}u;
    wv *= min(1.0, select(${HOUSE.wallLum[0].toFixed(3)}, ${HOUSE.wallLum[1].toFixed(3)}, big) / max(wl0, 1e-4));   // the TRPA chart's chips kept in hue (a desaturated chip reads grey), stained and darker in the sun   // muted, darker natural stains (Munsell value about 3 to 4 lit by the sun) (the basin's rule: no bright walls)   // stained wood and paint, warmer and a touch darker than the palette
    let metal = hr(rid, 8u) < select(select(${HOUSE.metalShare.toFixed(2)}, 0.5, kind == ${KIND.lodge}u), ${HOUSE.lakeMetalShare.toFixed(2)}, lakeH) && !inForest;
    var rv = desat(roofC, 0.25) * (0.7 + 0.3 * hr(rid, 9u));
    rv *= clamp(${HOUSE.roofLum[0].toFixed(3)} / max(dot(rv, vec3f(0.2126, 0.7152, 0.0722)), 1e-4), 1.0, ${HOUSE.roofLum[1].toFixed(2)});
    if (inForest) { rv = mix(rv, ${v3(hexLin(HOUSE.forest.roof))} * (0.85 + 0.3 * hr(rid, 9u)), ${HOUSE.forest.roofMix.toFixed(2)}); wv *= ${HOUSE.forest.wallK.toFixed(2)}; }
    if (wallPart) { mat = 1u; alb = wv; }
    if (part == ${PART.gable}u) { mat = 9u; alb = wv; }
    if (roofPart) { mat = select(5u, select(3u, 4u, metal), pitched); alb = rv; }
    if (part == ${PART.fascia}u) { mat = 6u; alb = trim; }
    if (part == ${PART.soffit}u) { mat = 7u; alb = trim * 0.75; }
    if (part == ${PART.chimney}u) { mat = 8u; alb = ${v3(hexLin(HOUSE.stone))} * (0.8 + 0.35 * hr(rid, 10u)); }
  } else if (isBld) {
    if (wallPart || part == ${PART.gable}u) { mat = 2u; }
    if (roofPart) { mat = select(5u, 3u, pitched); let fr = hr(rid, 23u);
      alb = select(desat(roofC, 0.2), select(select(${v3(hexLin(HOUSE.flatRoof[2]))}, ${v3(hexLin(HOUSE.flatRoof[1]))}, fr < 0.7), ${v3(hexLin(HOUSE.flatRoof[0]))}, fr < 0.4), !pitched && sig == 0u); }
    if (part == ${PART.fascia}u) { mat = 6u; alb = ${v3(hexLin(0x37332e))}; }   // (the coping a weathered dark grey-brown: a pale one read as a white outline; a step darker, 2026-12-02: pale in a low sun)
    if (part == ${PART.soffit}u) { mat = 7u; alb = ${v3(hexLin(0x3e3a34))}; }
    if (part == ${PART.chimney}u) { mat = 13u; alb = ${v3(hexLin(0x3a3c3c))} * (0.85 + 0.25 * hr(rid, 10u)); }   // (the rooftop plant a weathered dark grey: a pale one read as a white box)
  }
  if (part == ${PART.deck}u) { mat = 11u; alb = ${v3(hexLin(0x5a4836))} * (0.85 + 0.25 * hr(rid, 21u)); }
  if (part == ${PART.rail}u) { mat = 12u; alb = ${v3(hexLin(0x3e3328))}; }
  if (part == ${PART.apron}u) { mat = 10u; alb = ${v3(hexLin(0x3a3b3b))} * (0.8 + 0.25 * hr(rid, 27u)); }
  if (car && blk == 0u && wallPart) { mat = 14u; }
  if (car && (blk == 2u || roofPart)) { alb = vec3f(0.085,0.094,0.11); }
  o.alb = alb;
  o.wl = vec4f(along, ly - base, halfX, top - ly);
  if (blk == ${BLOCK.deck}u) { o.wl = vec4f(select(fz, fx, abs(nf.x) < 0.5), ly - deckY, select(fz, fx, lakeEnd), 0.0); }
  let ground = top - q.b.z - base;
  let lit = select(q.c.z, mix(${HOUSE.litShare[0].toFixed(2)}, ${HOUSE.litShare[1].toFixed(2)}, hr(rid, 11u)), house);
  // info.y: the kind, the style (× 16), the main block's front (+z) wall (256) and back (−z) wall (512), a lakeside house (1024), a
  // house in the forest (2048)
  // (512 is the lake's wall: the −z wall, or on a lake end the −x end wall and its gable)
  let lakeWall = select(blk == 0u && wallPart && v.n.z < -0.5, blk == 0u && (wallPart || part == ${PART.gable}u) && v.n.x < -0.5, lakeEnd);
  let faceBits = select(0u, 256u, blk == 0u && wallPart && v.n.z > 0.5) + select(0u, 512u, lakeWall) + select(0u, 1024u, lakeH) + select(0u, 2048u, inForest);
  // a Stateline tower's look in the style's place (a big block has no style)
  o.info = vec4f(f32(mat), f32(kind + 16u * (style + sig) + faceBits), lit, hb);
  // the door: the main block's front (+z) wall, in the free part of it beside the wing
  let doorX = -sgn * len * mix(0.05, 0.25, hr(rid, 12u));
  let front = blk == 0u && wallPart && v.n.z > 0.5;
  var door = select(select(f32((flags >> 8u) & 15u), 1e9, house), doorX, house && front);
  if (house && roofPart) { door = 0.5 * BW * sqrt(1.0 + pitch * pitch); }   // a roof: its slope's length from the ridge to the walls' line
  o.ex = vec4f(ground, door, q.b.z, select(select(0.0, oh, pitched), -1.0 - f32(role), sig > 0u));   // (ex.w −1 − role: a tower's box)
  o.sv = vec4f(SV[k], g.x, g.y);
  o.rf = select(vec2f(mx, abs(v.p.z * BW) * sqrt(1.0 + pitch * pitch)), vec2f(yt, 0.0), part == ${PART.apron}u);
  return o;
}
fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), u.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// a box's coverage on [a, b] with the pixel's footprint w (filtered: 0..1)
fn band(x: f32, a: f32, b: f32, w: f32) -> f32 { return clamp((min(x + w, b) - max(x - w, a)) / (2.0 * w), 0.0, 1.0); }
${SHORE_LIGHT_WGSL}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = v.world; var n = normalize(v.n); let s = normalize(F.sun.xyz);
  let mat = u32(v.info.x + 0.5); let hb = v.info.w;
  var A = v.alb; var emit = vec3f(0.0); var rough = ${LOOK.rough.toFixed(2)}; var metal = 0.0; var ao = 1.0; var sunVis = 1.0; var specK = 1.0;
  let night = 1.0 - smoothstep(${LOOK.nightSin[1].toFixed(3)}, ${LOOK.nightSin[0].toFixed(3)}, s.y);
  let id = floor(hb * 997.0);
  let kc0 = u32(v.info.y + 0.5); let sig = select(0u, (kc0 >> 4u) & 15u, mat == 2u);
  // Roof membrane panels, parapet shade and service strips on the towers.
  if (mat == 5u && ((kc0 >> 4u) & 15u) != 0u && v.ex.w < -0.5 && n.y > 0.7) {
    let uvRoof = v.rf * vec2f(0.35, 0.12);
    let joint = min(fract(uvRoof),1.0-fract(uvRoof));
    let seamK = 1.0 - smoothstep(0.01,0.04,min(joint.x,joint.y));
    A = vec3f(0.149,0.158,0.173) * (0.74 + 0.23*vnoise(v.rf*0.49) + 0.20*hash2(floor(uvRoof)));
    A *= 1.0-0.16*seamK*(1.0-smoothstep(0.1,0.38,fwidth(uvRoof.x)));
    rough = 0.84;
  }
  if (mat == 14u) {
    let x = abs(v.wl.x); let y = v.wl.y;
    let dx = max(0.003, 0.5*fwidth(v.wl.x)); let dy = max(0.003, 0.5*fwidth(y));
    let corner = max(0.0,abs(y-1.53)-0.64);
    let surround = band(x,-1.0,1.09-corner*0.28,dx) * band(y,0.63,2.46,dy);
    let pane = band(x,0.048,1.007-corner*0.56,dx) * band(y,0.76,2.35,dy);
    let frame = vec3f(0.023,0.027,0.03);
    let glazing = mix(vec3f(0.015,0.032,0.045),vec3f(0.09,0.16,0.20),smoothstep(1.15,2.32,y));
    A = mix(mix(A,frame,surround),glazing,pane);
    A = mix(A,vec3f(0.64,0.65,0.61),band(y,0.48,0.55,dy));
    A = mix(A,frame,band(y,-0.1,0.15,dy));
    let gasket = band(y,0.68,0.703,dy)*surround;
    let latch = band(x,0.13,0.255,dx)*band(y,0.81,0.855,dy);
    A = mix(A,vec3f(0.42,0.43,0.41),max(gasket,latch));
    A = mix(A,frame,band(v.wl.x,-0.014,0.014,dx));
    rough = mix(0.41,0.12,pane); specK = 1.0 + pane;
  }
  if (mat == 2u && sig == 0u) {
    // a big block: a ground floor of its own (stone and shop glass under a canopy line), then storeys of 3.2 m with a slab band
    // and its shadow, balconies' rails on about half, piers between recessed window bays; muted colours (no pure white)
    let yg = v.wl.y - v.ex.x;
    let fwx = max(fwidth(v.wl.x), 1e-4); let fwy = max(fwidth(v.wl.y), 1e-4);
    let lum = dot(A, vec3f(0.2126, 0.7152, 0.0722));
    A = desat(A, 0.15) * min(1.0, 0.11 / max(lum, 1e-3)) * 0.52 * (0.9 + 0.15 * vnoise(v.wl.xy * vec2f(0.15, 0.08) + id));   // (× 0.52: stained wood in the sun, as the houses' walls; the block read cream in a low sun)   // (2026-12-02: darker, the chart's hue kept: a pale block read as stucco)
    let tower = v.ex.y > 1.5 && v.ex.y < 2.5;
    if (!tower) {
      // the cladding (flat stucco): board and batten, a batten every 0.32 m and its shadow line, each
      // board its own stain; broad weathering at 3 to 8 m, the wall darker toward the ground and under the coping; their mean
      // when small
      let fu = v.wl.x / 0.32; let fb = fract(fu); let fwb = fwx / 0.32; let kB = 1.0 - smoothstep(0.35, 1.1, fwb);
      A *= mix(1.0, (1.0 + 0.15 * band(fb, 0.0, 0.22, fwb * 0.5) - 0.3 * band(fb, 0.22, 0.34, fwb * 0.5)) * (0.93 + 0.14 * hash2(vec2f(floor(fu), id))), kB);
      A *= (0.84 + 0.28 * vnoise(v.wl.xy * vec2f(0.14, 0.22) + id * 1.7)) * mix(0.82, 1.0, smoothstep(0.0, 2.5, yg)) * mix(0.78, 1.0, smoothstep(0.0, 1.4, v.wl.w));
    }
    let gH = 4.0;
    let cx = v.wl.x / ${LOOK.colM.toFixed(2)}; let fx = fract(cx); let cxi = floor(cx);
    let fy = (yg - gH) / ${LOOK.floorM.toFixed(2)}; let fyy = fract(fy); let fl = floor(fy);
    let sharp = 1.0 - smoothstep(0.25, 0.6, max(fwx / ${LOOK.colM.toFixed(2)}, fwy / ${LOOK.floorM.toFixed(2)}));
    let wx = fwx / ${LOOK.colM.toFixed(2)} * 0.5; let wy = fwy / ${LOOK.floorM.toFixed(2)} * 0.5;
    let upper = smoothstep(-fwy, fwy, yg - gH) * step(fy, (v.ex.z - gH) / ${LOOK.floorM.toFixed(2)});
    let p0 = select(0.14, 0.05, tower); let p1 = 1.0 - p0;
    let win = band(fx, p0 + 0.04, p1 - 0.04, wx) * band(fyy, select(0.3, 0.12, tower), 0.86, wy);
    let recess = band(fx, p0, p1, wx) * band(fyy, 0.1, 0.9, wy);
    let slab = band(fyy, 0.0, 0.09, wy); let slabShade = band(fyy, 0.86, 1.0, wy);
    let rails = select(0.0, band(fyy, 0.12, 0.38, wy) * band(fx, p0, p1, wx), hb > 0.5 && !tower);
    let frameW = band(fx, p0 + 0.04, p1 - 0.04, wx) * band(fyy, select(0.3, 0.12, tower), 0.86, wy) - band(fx, p0 + 0.07, p1 - 0.07, wx) * band(fyy, select(0.33, 0.15, tower), 0.83, wy);
    // the means a small facade reads as (the same shares, flat)
    let wA = (p1 - p0 - 0.08) * (0.86 - select(0.3, 0.12, tower));
    let gWin = mix(wA * 0.85, win - frameW, sharp) * upper;
    var B = A;
    B = mix(B, B * 0.78, mix((p1 - p0) * 0.8, recess, sharp));
    B = mix(B, min(A * 1.12, vec3f(0.2)), mix(0.09, slab, sharp));   // (the slab's band a little lighter than the wall, never a pale stripe)
    B = mix(B, B * 0.62, mix(0.14, slabShade, sharp) * (1.0 - slab));
    B = mix(B, ${v3(hexLin(0x2a2c2e))}, mix(0.15, rails, sharp) * select(0.0, 1.0, hb > 0.5 && !tower) * 0.7);
    let curtain = select(0.0, 1.0, hash2(vec2f(cxi * 1.7 + id, fl * 3.1)) < 0.3);   // drawn blinds and curtains in some windows
    B = mix(B, mix(${v3(hexLin(0x101418))}, ${v3(hexLin(0x4c4338))}, curtain * sharp + 0.3 * 0.4 * (1.0 - sharp)), gWin);
    A = mix(A, B, upper);
    // the ground floor
    let gf = 1.0 - smoothstep(-fwy, fwy, yg - gH);
    let shop = band(fx, 0.08, 0.92, wx) * band(yg, 0.4, 3.0, fwy * 0.5);
    let canopy = band(yg, 3.2, 3.65, fwy * 0.5);
    var Gc = ${v3(hexLin(0x3d3934))} * (0.85 + 0.25 * vnoise(v.wl.xy * 0.7 + id));
    Gc = mix(Gc, ${v3(hexLin(0x1c1a17))}, mix(0.6, shop, sharp));
    Gc = mix(Gc, ${v3(hexLin(0x2a2622))}, band(fract(v.wl.x / 1.5), 0.0, 0.06, fwx / 3.0) * shop * sharp);   // the shopfront's mullions
    Gc = mix(Gc, ${v3(hexLin(0x26282a))}, canopy);
    A = mix(A, Gc, gf * step(0.0, yg + 8.0));
    let glassAll = gWin + gf * mix(0.6, shop, sharp);
    rough = mix(rough, 0.4, glassAll); specK = mix(1.0, 0.45, glassAll);
    if (night > 0.0) {
      let litShare = v.info.z;
      let lit = mix(litShare, step(hash2(vec2f(cxi, fl) + vec2f(id, 0.0)), litShare), sharp);
      let gain = select(1.0, ${LOOK.towerGain.toFixed(2)}, v.info.y > 1.5 && v.info.y < 2.5);
      emit = vec3f(1.0, 0.72, 0.45) * (${LOOK.winRad.toFixed(4)} * gain * night) * (lit * gWin + 0.8 * gf * mix(0.6, shop, sharp));
    }
    ao *= 0.7 + 0.3 * smoothstep(0.0, 1.5, v.wl.y);
  }
  if (sig > 0u) {
    // a Stateline tower's box (TOWER_LOOK; its role, TOWER_ROLE, in ex.w): its walls, the floor-and-window grid, the crown band,
    // a blank sign panel on the crown box's walls toward the lake, the night's lights. The grid is box-filtered per axis (band:
    // the pixel's coverage), so the floors' lines still read at 2 to 3 px a floor (a 63 m tower 1.9 km off) and fade to their
    // mean, never shimmering, below that
    let L = towerLook(sig);
    let role = u32(-v.ex.w - 1.0 + 0.5);
    let solid = role == ${TOWER_ROLE.solid}u; let crownBox = role == ${TOWER_ROLE.crown}u; let balc = role == ${TOWER_ROLE.balcony}u;
    let yg = v.wl.y - v.ex.x;
    let fwx = max(fwidth(v.wl.x), 1e-4); let fwy = max(fwidth(v.wl.y), 1e-4);
    let endPanel = sig == 2u && !solid && !crownBox && v.wl.z < 26.0 && v.wl.z > 22.0;
    let colM = select(L.colM, 3.0, balc);
    let cx = v.wl.x / colM; let fxc = fract(cx); let cxi = floor(cx);
    let fy = (yg - 4.0) / ${LOOK.floorM.toFixed(2)}; let fyy = fract(fy); let fl = floor(fy);
    let px = fwx / colM; let py = fwy / ${LOOK.floorM.toFixed(2)};   // the pixel's share of a bay and of a floor
    let sx = 1.0 - smoothstep(0.35, 0.9, px); let sy = 1.0 - smoothstep(0.35, 0.9, py);   // each axis to its mean as it shrinks
    let wx = px * 0.5; let wy = py * 0.5;
    let crownB = smoothstep(L.crownM + fwy, L.crownM - fwy, v.wl.w);   // the top band under the coping
    let upper = smoothstep(-fwy, fwy, yg - 4.0) * (1.0 - crownB) * select(1.0, 0.0, solid || crownBox);
    let pane = select(L.pane, vec4f(0.08, 0.92, 0.32, 0.86), balc);
    let inX = mix(pane.y - pane.x, band(fxc, pane.x, pane.y, wx), sx);
    let inY = mix(pane.w - pane.z, band(fyy, pane.z, pane.w, wy), sy);
    let gWin = inX * select(inY, 1.0, L.strip > 0.5) * upper * select(1.0, 0.0, endPanel);
    let pid = hash2(vec2f(cxi * 1.3 + id, fl * 2.7 + 11.0));   // a pane's own number: blinds, its tint, its tilt
    // broad weathering, and on a solid wall dirt streaks run down under the windows' sills
    A *= 0.92 + 0.14 * vnoise(v.wl.xy * vec2f(0.1, 0.05) + id);
    if (L.curtain < 0.5) { A *= mix(1.0, 0.86 + 0.18 * vnoise(vec2f(v.wl.x * 0.9, v.wl.y * 0.035) + id * 3.0), sx); }
    var B = A;
    if (balc) { B = L.band; }
    if (L.curtain > 0.5) {
      // the glass curtain wall: the glass is the wall; mullions and the floor's spandrel in the band's metal, the panes' tint and
      // tilt by pane (their reflections differ), a few with their blinds drawn
      B = mix(L.band, L.glass * (0.85 + 0.3 * pid), inX * inY);
      B = mix(B, mix(B, vec3f(0.07, 0.068, 0.062), step(0.93, pid)), inX * inY * sx * sy);
      let tng = normalize(cross(vec3f(0.0, 1.0, 0.0), n));
      n = normalize(n + (tng * (pid - 0.5) + vec3f(0.0, hash2(vec2f(pid, 3.0)) - 0.5, 0.0)) * L.facet * upper * sx * sy);
      rough = mix(rough, mix(0.1, 0.22, pid * sx), upper); specK = mix(specK, 1.0, upper);
    } else {
      // windows in a solid wall: piers in the band's colour, the spandrel's line a floor (its shadow under the window head), recessed glass
      let pierB = select(0.0, mix(L.pier * 2.0, band(fxc, 0.0, L.pier, wx) + band(fxc, 1.0 - L.pier, 1.0, wx), sx), L.pier > 0.0);
      B = mix(B, L.band, pierB * upper);
      B = mix(B, B * 0.62, mix(0.1, band(fyy, pane.w, min(pane.w + 0.08, 1.0), wy), sy) * upper * select(1.0, 0.0, L.strip > 0.5));   // the head's shadow line
      let glassC = L.glass * (0.8 + 0.35 * pid) * select(1.0, mix(0.7, 1.0, inY), L.strip > 0.5);   // (a strip: its spandrels darker)
      B = mix(B, mix(glassC, vec3f(0.11, 0.1, 0.09), step(0.9, pid) * sx * sy), gWin);
      rough = mix(rough, 0.3, gWin); specK = mix(1.0, 0.7, gWin);
    }
    // A row of panes follows the local sky environment. Scattered blinds
    // and the mullions mask the reflection across the room interior.
    let rGlass = reflect(normalize(v.world-F.cam.xyz),n);
    let visGlass = smoothstep(-.29,.025,rGlass.y+.045*(pid-.5)) * (.5+.5*pid);
    var glassSky = vec3f(0.0);
    if (night > 0.0) { glassSky = envAt(rGlass) * visGlass * .091 * night * sx * sy; }
    let rail = band(fxc,0.475,0.525,wx) * sx;
    let blinds = band(fyy,0.49 + 0.31 * pid,0.95,wy) * step(0.66,pid) * sy * sx;
    let horizon = smoothstep(0.18,0.84,fyy) * sy;
    B = mix(B, B * (1.0 + 0.38*horizon - 0.17*sy), gWin);
    B = mix(B, vec3f(0.23,0.205,0.165), blinds * gWin * 0.7);

    B = mix(B,L.band,rail * gWin * 0.77);
    emit += glassSky * gWin * (1.0 - blinds) * (1.0 - rail) * (0.67 + 0.33 * horizon);
    if (sig == 1u && !solid && !crownBox) {
      // Sawtooth glazing picks up the opposite horizon. Wide metal
      // spandrels stay dark even where the sunset catches the glass.
      let ray = reflect(normalize(v.world - F.cam.xyz), n);
      let skyStrip = smoothstep(-0.12, 0.16, ray.y);
      let steel = vec3f(0.025, 0.041, 0.069) + skyStrip * vec3f(0.085, 0.123, 0.168);
      B = mix(B, steel * (0.75 + 0.43 * pid), gWin * (1.0 - blinds) * 0.81);
      let gleam = pow(max(0.0, dot(ray, s)), 9.0);
      emit += gWin * (1.0 - blinds) * (gleam * vec3f(0.063, 0.033, 0.013) + vec3f(0.009,0.014,0.024) * skyStrip) * (1.0 - night);
    }
    if (sig == 2u) {
      if (!endPanel && !solid && !crownBox) {
        B = mix(B, vec3f(0.044,0.058,0.072),gWin*0.57);
        let reveals = band(fxc,0.06,0.21,wx)*sx;
        B *= 1.0 - 0.32 * reveals;
        emit += gWin*vec3f(0.007,0.010,0.016)*(0.4+0.6*pid)*(1.0-night);
      }
      if (endPanel) {
        let relief = vnoise(v.wl.xy * vec2f(5.1, 0.84) + vnoise(v.wl.xy * 0.65) * 2.3);
        let edgeP = v.wl.z - abs(v.wl.x);
        let copper = vec3f(0.43, 0.145, 0.06) * (0.15 + 1.28 * relief);
        let bevel = band(edgeP, 3.7, 4.35, fwx * 0.5);
        B = mix(L.band * (0.53 + bevel), copper, smoothstep(4.3, 4.6, edgeP));
        rough = 0.49;
      }
      B = mix(B, vec3f(0.019,0.026,0.035), band(v.wl.w, 0.2, 3.2, fwy * 0.5));
    }
    if (sig == 3u && !crownBox) {
      let fascia = band(fyy,0.01,0.15,wy) * sy;
      B = mix(B, vec3f(0.40,0.33,0.245), max(fascia, 1.0 - inX) * 0.68);
      if (balc) {
        B = mix(vec3f(0.042,0.025,0.014),vec3f(0.47,0.205,0.06),fascia);
        B *= 0.68 + 0.32 * inX;
      }
    }
    B = mix(B, L.crown, crownB);
    let coping = band(v.wl.w,0.0,0.55,fwy*0.5);
    B = mix(B,L.band*1.35,coping*0.8);
    A = mix(A, B, smoothstep(-fwy, fwy, yg - 4.0) + select(0.0, 1.0, solid || crownBox));
    if (crownBox) { A = mix(A * 0.9, L.crown, crownB); }
    ao *= 0.75 + 0.25 * smoothstep(0.0, 6.0, v.wl.w + 0.5);   // the coping's shadow at the top
    // the sign: a blank panel of the real one's size, centred on the crown box's walls toward the lake, under its top (no
    // word, no mark): its frame a step lighter by day
    let nw = normalize(v.n);
    let toLake = crownBox && dot(nw.xz, vec2f(${SIGN_LAKE.dir[0].toFixed(3)}, ${SIGN_LAKE.dir[1].toFixed(3)})) > ${SIGN_LAKE.min.toFixed(2)} && abs(nw.y) < 0.3;
    let sw = min(L.sign.x, 1.8 * v.wl.z) * 0.5;
    let sy0 = L.sign.z; let sy1 = L.sign.z + L.sign.y;
    let inSign = select(0.0, band(v.wl.x, -sw, sw, fwx * 0.5) * band(v.wl.w, sy0, sy1, fwy * 0.5), toLake);
    let edge = 0.5;
    let inner = select(0.0, band(v.wl.x, -sw + edge, sw - edge, fwx * 0.5) * band(v.wl.w, sy0 + edge, sy1 - edge, fwy * 0.5), toLake);
    A = mix(A, mix(L.signDay * 0.55, L.signDay, inner), inSign);   // (its frame a step darker than the panel)
    rough = mix(rough, 0.5, inSign);
    if (night > 0.0) {
      // A floor may have a dark wing, with small pools of lit rooms elsewhere.
      // Hash the room and facade, never the eye or time. Below one pixel, blend
      // the rooms back into the block mean before the block itself disappears.
      let face = floor(dot(v.n.xz, vec2f(37.0, 71.0)) + 0.5);
      let room = vec2f(cxi + id, fl + face);
      let wing = hash2(floor((room + vec2f(floor(4.0 * hash2(vec2f(floor(fl * 0.5), id))), 0.0)) / vec2f(4.0, 2.0)));
      let share = clamp(v.info.z * mix(0.05, 0.96, smoothstep(0.14, 0.78, wing)), 0.0, 1.0);
      let occupied = step(hash2(room + vec2f(43.0, 71.0)), share);
      let lamp = hash2(room + vec2f(13.0, 7.0));
      let power = 0.075 + 1.42 * lamp * lamp * lamp;
      let tone = hash2(room + vec2f(4.0, 107.0));
      let warm = mix(vec3f(1.0,0.37,0.095),vec3f(1.0,0.85,0.64),tone);
      let colour = select(warm,vec3f(0.48,0.72,1.0),tone > 0.86);
      let level = mix(v.info.z * 0.52, share, 1.0 - smoothstep(0.35, 0.9, max(px * 0.25, py * 0.5)));
      let litC = mix(vec3f(0.41,0.256,0.144) * level, colour * power * occupied, sx * sy);
      emit += litC * (0.76 - 0.38 * blinds) * (${LOOK.winRad.toFixed(4)} * ${LOOK.towerGain.toFixed(2)} * night) * gWin * select(1.0, 0.6, L.curtain > 0.5);
      let lip = band(v.wl.w, 0.3, 0.57, fwy * 0.5);
      emit += L.crownN * night * (0.12*crownB + 0.52*lip) * (1.0 - inSign) * select(0.23, 0.48, crownBox);
      if (endPanel) {
        emit += vec3f(0.050,0.016,0.005) * exp(-abs(v.wl.w - 9.0)/23.0) * night * smoothstep(4.1,4.6,v.wl.z - abs(v.wl.x));
      }
      if (balc && sig == 3u) { emit += night * vec3f(0.066,0.022,0.006) * (1.0 - fyy) * sy; }
      emit += L.signN * night * mix(0.6, 1.0, inner) * inSign;
      // the up-light wash: bright at the foot of the shaft and under the crown, a glow between
      let shaftH = max(v.ex.z, 1.0);
      let wash = 0.25 + 0.75 * exp(-max(yg - 10.0, 0.0) / 10.0) + 0.8 * smoothstep(shaftH - 16.0, shaftH - 2.0, v.wl.y);
      emit += L.wash * night * wash * 0.46 * (1.0 - gWin) * (1.0 - inSign);
    }
  }
  if (mat == 1u || mat == 9u) {
    // a house's walls: lap siding, corner boards, a stone foundation, framed windows on a bay, a door; weathered
    let yg = v.wl.y - v.ex.x;   // over the mean ground
    let fwy = max(fwidth(v.wl.y), 1e-4); let fwx = max(fwidth(v.wl.x), 1e-4);
    let st0 = (u32(v.info.y + 0.5) >> 4u) & 15u;
    if (st0 == ${STYLE.hotel}u || st0 == ${STYLE.condo}u) {
      // (the big blocks read as flat stucco) board and batten: 0.3 m boards, a 7 cm batten over each
      // joint catching the light and its shadow line beside it, each board its own stain; kept at the distance the strip is
      // seen from (the battens a pixel or two at 300 m), their mean below that
      let per = 0.32; let fu = v.wl.x / per; let fb = fract(fu); let fwb = fwx / per;
      let kB = 1.0 - smoothstep(0.35, 1.1, fwb);
      let bat = band(fb, 0.0, 0.22, fwb * 0.5); let sl = band(fb, 0.22, 0.34, fwb * 0.5);
      A *= mix(1.0, (1.0 + 0.16 * bat - 0.3 * sl) * (0.93 + 0.14 * hash2(vec2f(floor(fu), id + 3.0))), kB);
    } else if (st0 == ${STYLE.motel}u) {
      // a motel's panel siding: grooves every 0.2 m, a panel joint every 1.22 m, the panels' paint faded unevenly
      let fu = v.wl.x / 0.2; let fwb = fwx / 0.2; let kB = 1.0 - smoothstep(0.35, 1.1, fwb);
      let gr = band(fract(fu), 0.0, 0.12, fwb * 0.5); let pj = band(fract(v.wl.x / 1.22), 0.0, 0.03, fwx / 2.44);
      A *= mix(0.97, (1.0 - 0.25 * gr) * (1.0 - 0.3 * pj) * (0.92 + 0.16 * hash2(vec2f(floor(v.wl.x / 1.22), id + 9.0))), kB);
    } else {
      let bu = v.wl.y / ${HOUSE.boardM.toFixed(3)}; let bf = fract(bu); let bsh = 1.0 - smoothstep(0.25, 0.7, fwy / ${HOUSE.boardM.toFixed(3)});
      let lip = 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.22, bf));
      A *= mix(1.0 - 0.22 * 0.12, lip * (0.95 + 0.1 * hash2(vec2f(floor(bu), id))), bsh);
    }
    A *= 0.86 + 0.22 * vnoise(vec2f(v.wl.x * 0.6, v.wl.y * 0.12) + id);   // weathering streaks
    if (st0 != 0u) {
      // a big block's weathering: broad faded and stained patches at 3 to 8 m, darker toward the ground and under the eave
      A *= (0.84 + 0.28 * vnoise(v.wl.xy * vec2f(0.14, 0.22) + id * 1.7)) * mix(0.86, 1.0, smoothstep(0.0, 2.5, v.wl.y - v.ex.x)) * mix(0.8, 1.0, smoothstep(0.0, 1.6, v.wl.w));
    }
    A *= mix(0.82, 1.0, smoothstep(0.0, 1.2, yg - ${HOUSE.footM.toFixed(2)}));   // the splash line
    let trimC = select(${v3(hexLin(HOUSE.trim[0]))}, ${v3(hexLin(HOUSE.trim[1]))}, hb > 0.6);
    let corner = 1.0 - band(v.wl.x, -v.wl.z + ${HOUSE.cornerM.toFixed(2)}, v.wl.z - ${HOUSE.cornerM.toFixed(2)}, fwx * 0.5);
    A = mix(A, trimC * 0.9, corner * select(1.0, 0.0, mat == 9u));
    // the style (STYLE: 0 a house, motel, hotel, condo) and which wall this is
    let kc = u32(v.info.y + 0.5); let style = (kc >> 4u) & 15u; let frontW = (kc & 256u) != 0u; let backW = (kc & 512u) != 0u; let lakeW = (kc & 1024u) != 0u && backW;
    let motel = style == ${STYLE.motel}u; let hotel = style == ${STYLE.hotel}u; let condo = style == ${STYLE.condo}u;
    let stM = select(${HOUSE.storeyM.toFixed(2)}, 3.1, hotel); let bay = select(select(${HOUSE.bayM.toFixed(2)}, 3.6, motel), 3.5, condo);
    // windows: storeys from the foundation, bays from the face's middle
    let storeys = max(1.0, floor((v.ex.z - ${HOUSE.footM.toFixed(2)} + 0.3) / stM));
    let fy = (yg - ${HOUSE.footM.toFixed(2)}) / stM; let fl = floor(fy); let uy = fract(fy) * stM;
    let cx = v.wl.x / bay + 0.5; let ci = floor(cx); let ux = (fract(cx) - 0.5) * bay;
    let ww = select(select(0.5 + 0.25 * fract(hb * 7.31), 0.7, motel || hotel || condo), 1.15, lakeW);
    let isDoor = abs(v.wl.x - v.ex.y) < 0.55 && fl == 0.0 && style == 0u;
    let doorBay = abs(floor(v.ex.y / bay + 0.5) - ci) < 0.5 && fl == 0.0 && style == 0u;
    let has = hash2(vec2f(ci + id * 3.1, fl + 17.0)) > select(0.15, -1.0, style != 0u || lakeW) && abs(v.wl.x) < v.wl.z - 0.9 && fl >= 0.0 && fl < storeys && mat == 1u && !doorBay;
    let sharp = 1.0 - smoothstep(0.3, 0.8, max(fwx, fwy) / 0.35);
    // a motel's front: a door and a slider in every bay; the lake wall: tall glass, floor to near the ceiling
    let wx0 = select(0.0, 0.35, motel && frontW);
    let wy0 = select(0.85, 0.45, lakeW); let wy1 = select(2.15, 2.5, lakeW || hotel);
    let win = band(ux - wx0, -ww, ww, fwx * 0.5) * band(uy, wy0, wy1, fwy * 0.5) * select(0.0, 1.0, has || (lakeW && fl < storeys && fl >= 0.0 && abs(v.wl.x) < v.wl.z - 0.6));
    let glassIn = band(ux - wx0, -ww + 0.08, ww - 0.08, fwx * 0.5) * band(uy, wy0 + 0.08, wy1 - 0.08, fwy * 0.5) * (1.0 - band(ux - wx0, -0.03, 0.03, fwx * 0.5)) * (1.0 - select(band(uy, 1.5, 1.56, fwy * 0.5), 0.0, lakeW)) * win;
    let mean = 0.85 * (2.0 * ww * (wy1 - wy0)) / (bay * stM) * step(0.0, fy) * step(fy, storeys) * select(0.0, 1.0, mat == 1u && abs(v.wl.x) < v.wl.z - 0.9);
    let g = mix(mean, glassIn, sharp); let fr = mix(mean * 0.35, win - glassIn, sharp);
    A = mix(A, trimC, fr);
    let cur = select(0.0, 1.0, hash2(vec2f(ci * 1.3 + id, fl * 2.7 + 5.0)) < 0.3);
    A = mix(A, mix(${v3(hexLin(HOUSE.glass))}, ${v3(hexLin(0x4c4338))}, cur * sharp + 0.12 * (1.0 - sharp)), g);   // (the blinds a muted dark linen: a pale one read as a white pane)
    rough = mix(rough, 0.12, g);
    if (isDoor) { let dr = band(uy, 0.0, 2.1, fwy * 0.5); A = mix(A, ${v3(hexLin(HOUSE.door))}, dr * band(abs(v.wl.x - v.ex.y), -1.0, 0.47, fwx * 0.5)); }
    if (motel && frontW && mat == 1u && fl >= 0.0 && fl < storeys) {
      // the motel's room doors (one a bay, on every storey: the upper ones off the walkway), flat-panel, dark
      let dd = band(ux, -1.45, -0.6, fwx * 0.5) * band(uy, 0.0, 2.1, fwy * 0.5) * select(0.0, 1.0, abs(v.wl.x) < v.wl.z - 0.9);
      A = mix(A, ${v3(hexLin(0x2f2a24))} * (0.9 + 0.2 * hash2(vec2f(ci, fl + id))), mix(0.25, dd, sharp));
    }
    if ((motel && frontW && storeys > 1.5) || ((hotel || condo) && (frontW || backW) && storeys > 1.5) || (lakeW && storeys > 1.5)) {
      // the walkway or the balconies along an upper floor: the slab's edge, its shadow on the wall under it, the railing's
      // top rail and pickets in front (filtered to their mean when small); a condo's decks broken by the units' fins
      let upF = fl >= 1.0 && fl < storeys;
      let slab = band(uy, 0.0, 0.22, fwy * 0.5) * select(0.0, 1.0, upF);
      let shade = band(uy, stM - 1.1, stM, fwy * 0.5) * smoothstep(stM - 1.1, stM, uy) * select(0.0, 1.0, fl >= 0.0 && fl < storeys - 1.0);
      let rail = band(uy, 0.22, 1.1, fwy * 0.5) * select(0.0, 1.0, upF);
      let pick = mix(0.35, band(fract(v.wl.x / 0.14), 0.0, 0.3, fwx / 0.28) + band(uy, 1.0, 1.1, fwy * 0.5), sharp);
      A = mix(A, A * 0.55, shade * 0.8);
      A = mix(A, ${v3(hexLin(0x3b342c))}, slab);
      A = mix(A, ${v3(hexLin(0x2c2924))}, rail * min(pick, 1.0) * 0.85);
    }
    if (style != 0u && mat == 1u && storeys > 1.5) {
      // the floor lines: a trim board (a darker band with its shadow under it) at every floor
      let fb2 = band(uy, stM - 0.18, stM, fwy * 0.5) * select(0.0, 1.0, fl >= 0.0 && fl < storeys - 1.0);
      let fs2 = band(uy, 0.0, 0.12, fwy * 0.5) * select(0.0, 1.0, fl >= 1.0 && fl < storeys);
      A = mix(A, trimC * 0.8, fb2 * 0.85); A *= 1.0 - 0.3 * fs2;
    }
    if (style != 0u && mat == 1u) {
      // the stains under each window's sill, run down by the rain (each its own length)
      let dl = 0.6 + 1.0 * hash2(vec2f(ci, fl + id * 0.3));
      let drip = band(ux - wx0, -ww * 0.85, ww * 0.85, fwx * 0.5) * band(uy, wy0 - dl, wy0, fwy * 0.5) * smoothstep(wy0 - dl, wy0, uy) * select(0.0, 1.0, has);
      A *= 1.0 - 0.18 * drip * (0.5 + vnoise(vec2f(v.wl.x * 3.0, v.wl.y * 0.6) + id));
    }
    if (condo && mat == 1u) {
      // the units' fins: a dark board every two bays, wall to eave
      let fin = band(fract(v.wl.x / (2.0 * bay) + 0.5), 0.0, 0.05, fwx / (2.0 * bay));
      A = mix(A, ${v3(hexLin(0x2e2822))}, fin * mix(0.5, 1.0, sharp));
    }
    if (lakeW && mat == 9u) {
      // a lake end's gable: a tall window up into it over the lake glass, framed
      let up = -v.wl.w;
      let gw = band(v.wl.x, -0.95, 0.95, fwx * 0.5) * band(up, 0.25, 2.1, fwy * 0.5);
      let gi = band(v.wl.x, -0.87, 0.87, fwx * 0.5) * band(up, 0.33, 2.02, fwy * 0.5) * (1.0 - band(v.wl.x, -0.03, 0.03, fwx * 0.5));
      A = mix(A, trimC, mix(0.1, gw - gi, sharp));
      A = mix(A, ${v3(hexLin(HOUSE.glass))}, mix(0.25 * gw, gi, sharp)); rough = mix(rough, 0.12, gi);
    }
    if (hotel && mat == 1u) {
      // the hotel's ground storey in local granite, the timber above it
      let gs = 1.0 - smoothstep(-fwy, fwy, yg - ${HOUSE.footM.toFixed(2)} - stM);
      let st2 = ${v3(hexLin(0x4a4239))} * (0.6 + 0.4 * vnoise(vec2f(v.wl.x * 1.6, v.wl.y * 2.4) + id)) * (0.85 + 0.3 * hash2(floor(vec2f(v.wl.x / 0.55, v.wl.y / 0.32)) + id));   // a warm, weathered granite in coursed blocks (a pale stone base read as a white band)
      A = mix(A, st2, gs * (1.0 - g));
    }
    if (night > 0.0) {
      let lit = mix(v.info.z, step(hash2(vec2f(ci + id, fl + 3.0)), v.info.z), sharp);
      emit = vec3f(1.0, 0.68, 0.38) * (${LOOK.winRad.toFixed(4)} * ${HOUSE.houseGain.toFixed(2)} * night) * lit * g;
    }
    // the foundation: stone from the base to the floor line (a basement wall on the downhill side)
    let foot = 1.0 - smoothstep(-fwy, fwy, yg - ${HOUSE.footM.toFixed(2)});
    let st = ${v3(hexLin(HOUSE.stone))} * (0.75 + 0.4 * vnoise(vec2f(v.wl.x * 2.2, v.wl.y * 3.3) + id));
    A = mix(A, st, foot * select(1.0, 0.0, mat == 9u)); rough = mix(rough, 0.95, foot);
    ao *= 0.6 + 0.4 * smoothstep(0.0, 1.2, v.wl.y);
    // the eave's shadow line and its cast shadow on the wall (the sun's elevation seen across the wall)
    if (v.ex.w > 0.0 && mat == 1u) {
      ao *= 0.72 + 0.28 * smoothstep(0.0, 0.7, v.wl.w);
      let nxz = normalize(vec2f(n.x, n.z) + vec2f(1e-5));
      let tanE = s.y / max(dot(vec2f(s.x, s.z), nxz), 1e-3);
      sunVis = smoothstep(-0.05, 0.05, v.wl.w - v.ex.w * max(tanE, 0.0));
    }
  }
  if (mat == 3u) {
    // shingle: courses down the slope, staggered tabs, each its own shade; lichen; never shiny
    let fw = max(fwidth(v.rf.y), 1e-4); let sh = 1.0 - smoothstep(0.2, 0.6, fw / 0.2);
    let cu = v.rf.y / 0.2; let row = floor(cu);
    let tab = floor(v.rf.x / 0.34 + 0.5 * fract(row * 0.5));
    let line = 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.25, 1.0 - fract(cu)));
    A *= mix(0.965, line * (0.88 + 0.24 * hash2(vec2f(tab, row) + id)), sh);
    A = mix(A, A * vec3f(0.9, 1.02, 0.85), smoothstep(0.55, 0.85, vnoise(v.rf * 0.35 + id)));
    rough = 0.93; specK = 0.6;
  }
  if (mat == 11u) {
    // the deck: boards along it on the top (a gap every 14 cm), the skirt dark with its posts every 1.8 m
    let fw = max(fwidth(v.wl.x), 1e-4);
    if (n.y > 0.5) { A *= mix(0.92, 1.0 - 0.45 * band(fract(v.world.x * 0.0 + v.wl.z / 0.14), 0.0, 0.12, max(fwidth(v.wl.z) / 0.14, 1e-4)), 1.0 - smoothstep(0.3, 0.8, fwidth(v.wl.z) / 0.14)); rough = 0.8; }
    else { A *= 0.45 + 0.4 * band(fract(v.wl.x / 1.8), 0.0, 0.08, fw / 1.8); ao *= 0.7; }
  }
  if (mat == 12u) {
    // the railing: a cap rail, a bottom rail and pickets every 13 cm; between them open (cut), their mean coverage when small
    let fw = max(fwidth(v.wl.x), 1e-4); let fy = max(fwidth(v.wl.y), 1e-4);
    let solid = max(band(v.wl.y, 0.92, 1.02, fy * 0.5), band(v.wl.y, 0.06, 0.14, fy * 0.5));
    let pk = band(fract(v.wl.x / 0.13), 0.0, 0.3, fw / 0.26);
    let sharpR = 1.0 - smoothstep(0.3, 0.9, fw / 0.13);
    let cov = mix(0.42, max(solid, pk), sharpR);
    if (cov < hash2(floor(v.pos.xy)) * 0.98 + 0.01) { discard; }
    rough = 0.8;
  }
  if (mat == 4u) {
    // standing-seam metal: a seam every 0.45 m along the ridge catches the light; aged paint, not shiny
    let u = v.rf.x / 0.45; let fw = max(fwidth(u), 1e-4); let sh = 1.0 - smoothstep(0.2, 0.6, fw);
    let seam = band(fract(u), 0.0, 0.07, fw * 0.5);
    A *= mix(1.0, 1.0 + 0.35 * seam, sh) * (0.93 + 0.1 * vnoise(v.rf * vec2f(0.2, 0.6) + id));
    // a lakeside house's snow guards: two rows of bars above the eave, so the snow drops in small slides, not over the deck
    if ((u32(v.info.y + 0.5) & 1024u) != 0u) {
      let te = v.ex.y - v.rf.y; let fy = max(fwidth(te), 1e-4); let shG = 1.0 - smoothstep(0.2, 0.6, fy / 0.08);
      let rowG = max(band(te, 0.5, 0.58, fy * 0.5), band(te, 1.3, 1.38, fy * 0.5));
      A = mix(A, A * 0.5, rowG * mix(0.5, 1.0, shG));
    }
    rough = 0.5;
  }
  if (mat == 5u) {
    // Low-slope roofing sheets with laps and weathering around seams.
    let sheet = v.rf / vec2f(3.1, 8.4);
    let aa = max(fwidth(sheet)*0.5, vec2f(0.001));
    let lap = max(band(fract(sheet.x),0.01,0.05,aa.x),band(fract(sheet.y),0.01,0.035,aa.y));
    let wear = vnoise(v.rf * 0.3 + id);
    A *= (0.79 + 0.27 * wear + 0.09 * hash2(floor(sheet) + id)) * (1.0 - 0.36*lap);
    rough = 0.95; specK = 0.5;
  }
  if (mat == 6u) { rough = 0.75; }
  if (mat == 7u) { rough = 0.9; ao *= 0.6; }
  if (mat == 8u) {
    let fw = max(fwidth(v.world.y), 1e-4); let sh = 1.0 - smoothstep(0.1, 0.4, fw / 0.18);
    let row = floor(v.world.y / 0.18);
    A *= mix(1.0, 0.8 + 0.35 * hash2(vec2f(row, floor((v.world.x + v.world.z) / 0.3)) + id), sh);
    rough = 0.95; ao *= 0.85;
  }
  if (mat == 10u) {
    // the yard: a big block's lot asphalt, sand and needles toward its ragged edge into the ground
    let t = v.rf.x;
    let nz = vnoise(p.xz * 0.45 + id) * 0.5 + vnoise(p.xz * 1.9) * 0.3 + vnoise(p.xz * 6.0) * 0.2;
    if (t > 0.25 + 0.7 * nz) { discard; }
    A *= 0.75 + 0.4 * vnoise(p.xz * 2.3 + id) * (0.6 + 0.4 * vnoise(p.xz * 9.0));
    A = mix(A, A * vec3f(1.05, 0.95, 0.85), smoothstep(0.3, 0.9, t));   // needles and sand toward the edge, never lawn (the lots stand under pines)
    rough = 0.97; specK = 0.3; ao *= mix(0.7, 1.0, t);
  }
  if (mat == 13u) { A *= 0.9 + 0.2 * vnoise(p.xz * 2.0); rough = 0.6; }
  // Pine shade and sun-bleached cladding along Tahoe City's first row.
  if ((mat == 1u || mat == 2u || mat == 9u) && abs(p.x + 3150.) < 880. && abs(p.z + 24200.) < 580.) {
    let q = p.xz + p.y*vec2f(.39,.27);
    let dapple = vnoise(.22*q) + .37*vnoise(.94*q);
    let stain = vnoise(vec2f(dot(p.xz,vec2f(.9,.78))*2.4,p.y*.17));
    let shade = smoothstep(.39,1.12,dapple);
    A *= mix(vec3f(.94,.98,1.), vec3f(1.13,1.01,.86), stain);
    ao *= .61 + .39*shade;
    sunVis *= .52+.48*shade;
    specK *= .72+.25*stain;
  }
  // the porch lamp: a warm lamp beside the door on most houses, its pool on the wall
  if (mat == 1u && night > 0.0 && v.ex.y < 1e8 && hash2(vec2f(id, 5.0)) < ${HOUSE.porchShare.toFixed(2)}) {
    let yg = v.wl.y - v.ex.x;
    let dl = vec2f(v.wl.x - (v.ex.y + 0.85), yg - ${HOUSE.footM.toFixed(2)} - 2.25);
    let r = length(dl);
    emit += vec3f(1.0, 0.62, 0.3) * night * (${LOOK.winRad.toFixed(4)} * 18.0 * (1.0 - smoothstep(0.06, 0.12, r)) + A.g * 0.06 * exp(-r * r / 0.9));
  }
  let nl = max(dot(n, s), 0.0);
  // the terrain's shadow: the map near the eye, the horizon past its box (both near it: the two agree on the same ground)
  let horizon = mix(v.sv.x, v.sv.y, clamp((p.y - v.sv.z) / max(v.sv.w - v.sv.z, 1.0), 0.0, 1.0));
  var shadow = 0.0; if (nl > 0.001) { shadow = shadowAt(p, nl) * sunVis * horizon; }
  let eSky = LIGHT.sky.rgb + nightLand();
  let eSun = sunLand(p, s) * nl * shadow;
  var sk = skyIrr(n); sk = mix(sk, vec3f(dot(sk, vec3f(0.2126, 0.7152, 0.0722))), select(0.0, ${HOUSE.skyNeutral.toFixed(2)}, mat != 0u));
  let trimN = select(1.0, mix(1.0, ${HOUSE.nightAmb.toFixed(2)}, night), mat != 0u);   // at night the walls and roofs sit dark: only the windows and lamps glow
  // the sky's light: the shore's (v1's sky cube, its horizon haze under the eaves) where the ground round the house is in the sun;
  // the terrain's own (landSky) where that ground lies in the terrain's shadow, so a house on a hillside in the evening shade takes
  // the slope's light and never sits brighter and warmer than it (the shore's horizon haze lit it as if the sun were on it).
  // gl: the house's foot in the sun (the map at its foot, the horizon past the map's box)
  let gl = min(v.sv.x, shadowAt(vec3f(p.x, v.sv.z + 1.0, p.z), 0.7));
  let skyShore = (sk + eSky * (0.5 + 0.5 * n.y)) * SKY_K;
  let skyLand = landSky(n, ${LAND_SKY.terrain.toFixed(3)}, ${LAND_SKY.desat.toFixed(3)}) + nightLand() * (0.5 + 0.5 * n.y);
  // under the canopy (a house in the forest): the stand hides most of the sky, and what light gets through is the needles' shade
  let canopy = (u32(v.info.y + 0.5) & 2048u) != 0u && mat != 0u;
  let skyC = select(vec3f(1.0), ${v3(CANOPY_SKY)}, canopy);
  // the roofs and a lot face the sky as the ground round them does: the terrain's own sky light, so from the air a roof or a lot is lit
  // as the yards and the streets beside it (the shore's sky, brighter and bluer, read them blue-grey over the ground)
  let up = mat == 3u || mat == 4u || mat == 5u || mat == 10u;

  // Broad reflected twilight on walls facing the lake. The roof plant only sees skylight.
  let lakeward = max(0.,dot(n,normalize(vec3f(-.84,.19,-.49))));
  let upperFloor = smoothstep(2.,50.,v.world.y - v.sv.z);
  let twilightWash = (vec3f(.0029,.0033,.0041)*(.45+.55*max(0.,n.y)) + vec3f(.0072,.0040,.0024)*lakeward)*ao*night*(.25+.75*upperFloor);
  let E = select(twilightWash * skyC, vec3f(0.0), up) + eSun + select(mix(skyLand, skyShore, gl), skyLand, up) * skyC * ao * trimN;
  let V = normalize(F.cam.xyz - p);
  // (the roofs and a lot take the ground's sheen too: the shore's sky lobe glazed a roof seen from above in the sky's blue, a metal one
  // most, as a mirror; a standing-seam roof is painted steel, its sheen a paint's)
  let sheen = select(shoreSpec(n, V, s, A, rough, metal, eSun), landSpec(n, V, s, eSun, rough), up);
  let col = A * E / PI + sheen * specK * select(1.0, ${HOUSE.forest.specK.toFixed(2)}, canopy) * mix(1.0, ao, 0.7) * trimN + emit;
  var out = aerial(col, v.pos.xy, p);
  let toP = p - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }
  return vec4f(out, 1.0);
}
${LIFT_SHADER}`;

export function createBuildings({ device, reg, frameBGL, frameStruct, sky, shadow, terrain, hdrTarget, msaa = 1, depthFormat = 'depth32float', errors = [], fetchImpl = (u) => fetch(u), lite = false, onYard = null }) {
  const nearM = lite ? 0 : HOUSE.nearM;   // a lite tier draws the far mesh everywhere (src/core/features.js buildingsTier)
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT, CP = GPUShaderStage.COMPUTE, BU = GPUBufferUsage;
  const mesh = unitMesh();
  const vbuf = device.createBuffer({ label: 'buildings-verts', size: mesh.V.byteLength, usage: BU.VERTEX | BU.COPY_DST }); device.queue.writeBuffer(vbuf, 0, mesh.V);
  const ibuf = device.createBuffer({ label: 'buildings-index', size: Math.ceil(mesh.I.byteLength / 4) * 4, usage: BU.INDEX | BU.COPY_DST });
  { const a = new Uint16Array(Math.ceil(mesh.I.length / 2) * 2); a.set(mesh.I); device.queue.writeBuffer(ibuf, 0, a); }
  const shBGL = device.createBindGroupLayout({ label: 'buildings-shadow', entries: [{ binding: 0, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 1, visibility: FR, sampler: { type: 'comparison' } }, { binding: 2, visibility: FR, buffer: { type: 'uniform' } }] });
  const shBG = device.createBindGroup({ label: 'buildings-shadow', layout: shBGL, entries: [{ binding: 0, resource: shadow.view }, { binding: 1, resource: shadow.sampler }, { binding: 2, resource: { buffer: shadow.buffer } }] });
  const dBGL = device.createBindGroupLayout({ label: 'buildings-draw', entries: [0, 1, 2, 3, 4].map((b) => ({ binding: b, visibility: VX, buffer: { type: 'read-only-storage' } })) });
  const gBGL = device.createBindGroupLayout({ label: 'buildings-ground', entries: [{ binding: 0, visibility: CP, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: CP, buffer: { type: 'read-only-storage' } }, { binding: 2, visibility: CP, buffer: { type: 'storage' } }, { binding: 3, visibility: CP, buffer: { type: 'uniform' } }, { binding: 4, visibility: CP, buffer: { type: 'storage' } }, { binding: 5, visibility: CP, buffer: { type: 'storage' } }] });
  const mod = reg.shader('buildings', BUILDINGS_WGSL(frameStruct));
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, shBGL, dBGL] });
  const lift = createLift({ device, reg, mod, layout, hdrTarget, msaa, depthFormat, lite });
  let parked;
  reg.add('buildings', { layout,
    vertex: { module: mod, entryPoint: 'vs', buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }] }] },
    fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const gMod = reg.shader('buildings-ground', GROUND_WGSL);
  reg.add('buildings-ground', { layout: device.createPipelineLayout({ bindGroupLayouts: [terrain.hbgl, gBGL] }), compute: { module: gMod, entryPoint: 'main' } });
  const gpU = device.createBuffer({ label: 'buildings-ground-u', size: 32, usage: BU.UNIFORM | BU.COPY_DST });
  const gpA = new Uint32Array(8), gpF = new Float32Array(gpA.buffer);

  const stats = { sets: [], records: 0, bytes: 0, drawn: 0, near: 0, chunks: 0, draws: 0, repicks: 0, ready: false, loadMs: null, errors: 0 };
  const loaded = new Map();   // set id → { D, first }
  let all = [], instBuf = null, idxBuf = null, gBuf = null, yBuf = null, sBuf = null, dBG = null, gBG = null, cap = 0, n = 0;
  const kept = [], picked = [], prevKept = [], planes = new Float64Array(20);
  let nNear = 0, prevNear = -1;
  let idxArr = new Uint32Array(0), dirty = true, on = true;
  const t0 = performance.now();
  // the loaded sets as one list (lake first, then south): the GPU's records, the chunks with their records' global offsets
  function rebuild() {
    roofs = null;
    const order = Object.keys(SETS).filter((id) => loaded.has(id));
    let total = 0; for (const id of order) total += loaded.get(id).D.count;
    const inst = new Uint8Array(total * INST_FLOATS * 4);
    all = [];
    let first = 0;
    for (const id of order) {
      const { D } = loaded.get(id);
      const packed = instanceArray(D, first);
      if (id === 'lake') parked = lift.load(D, new Float32Array(packed.buffer));
      inst.set(packed, first * INST_FLOATS * 4);
      for (const c of D.chunks) all.push({ ...c, first: c.first + first });
      first += D.count;
    }
    cap = Math.max(1, total);
    instBuf?.destroy(); idxBuf?.destroy(); gBuf?.destroy(); yBuf?.destroy(); sBuf?.destroy();
    instBuf = device.createBuffer({ label: 'buildings-inst', size: Math.max(64, inst.byteLength), usage: BU.STORAGE | BU.COPY_DST }); device.queue.writeBuffer(instBuf, 0, inst);
    idxBuf = device.createBuffer({ label: 'buildings-idx', size: cap * 4, usage: BU.STORAGE | BU.COPY_DST });
    gBuf = device.createBuffer({ label: 'buildings-ground', size: cap * 8, usage: BU.STORAGE | BU.COPY_SRC });   // COPY_SRC: readGround
    yBuf = device.createBuffer({ label: 'buildings-yard', size: cap * 48, usage: BU.STORAGE });   // the yard's 12 heights a kept box
    sBuf = device.createBuffer({ label: 'buildings-sun', size: cap * 8, usage: BU.STORAGE });   // the sun over the horizon, foot and eaves
    idxArr = new Uint32Array(cap);
    dBG = device.createBindGroup({ label: 'buildings-draw', layout: dBGL, entries: [{ binding: 0, resource: { buffer: instBuf } }, { binding: 1, resource: { buffer: idxBuf } }, { binding: 2, resource: { buffer: gBuf } }, { binding: 3, resource: { buffer: yBuf } }, { binding: 4, resource: { buffer: sBuf } }] });
    gBG = device.createBindGroup({ label: 'buildings-ground', layout: gBGL, entries: [{ binding: 0, resource: { buffer: instBuf } }, { binding: 1, resource: { buffer: idxBuf } }, { binding: 2, resource: { buffer: gBuf } }, { binding: 3, resource: { buffer: gpU } }, { binding: 4, resource: { buffer: yBuf } }, { binding: 5, resource: { buffer: sBuf } }] });
    stats.records = total; stats.sets = order; stats.ready = true; dirty = true; n = 0; nNear = 0;
    // the yards' trees to the forest, in 1 km cells (its tile picker culls them by cell)
    if (onYard) {
      const cells = new Map(); let f = 0;
      for (const id of order) {
        const { D } = loaded.get(id);
        for (const t of yardTrees(D, f)) { const k = `${Math.floor(t.x / 1000)},${Math.floor(t.z / 1000)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
        f += D.count;
      }
      const list = [...cells.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, recs]) => { const [cx, cz] = k.split(',').map(Number); return { x0: cx * 1000 - 30, z0: cz * 1000 - 30, x1: cx * 1000 + 1030, z1: cz * 1000 + 1030, recs }; });
      stats.yardTrees = list.reduce((a, c) => a + c.recs.length, 0);
      onYard(list);
    }
  }
  const loads = new Map();
  async function fetchSet(id) {
    const r = await fetchImpl(BUILDING_FILES[id].href); if (!r.ok) throw new Error(`buildings: ${r.status} ${id}`);
    const b = new Uint8Array(await r.arrayBuffer()); stats.bytes += b.length;
    // a host (Vite's dev server among them) may send the .gz with Content-Encoding gzip: the browser inflated it already
    return decodeBuildings(b[0] === 0x1f && b[1] === 0x8b ? await inflate(b) : b);
  }
  function load(ids) {
    return Promise.all(ids.filter((id) => SETS[id]).map((id) => {
      if (!loads.has(id)) loads.set(id, fetchSet(id).then((D) => { loaded.set(id, { D }); rebuild(); stats.loadMs = +(performance.now() - t0).toFixed(1); })
        .catch((e) => { stats.errors++; errors.push(`buildings: ${e?.message ?? e}`); }));
      return loads.get(id);
    }));
  }
  // the roofs over a point (the glider's replay keeps its tripod above them): the loaded records' footprints in 50 m cells, made on
  // the first ask after a set lands; a record's top is its ground (the terrain at its centre) plus its height and its roof
  let roofs = null;
  function roofIndex() {
    const cells = new Map(), C = 50;
    for (const { D } of loaded.values()) for (let i = 0; i < D.count; i++) {
      const r = D.rec(i), top = r.mode === MODE.ground ? (terrain.field?.height?.(r.x, r.z) ?? 0) + r.h + r.roof : r.y + r.h, reach = Math.hypot(r.len, r.wid) / 2;
      for (let cx = Math.floor((r.x - reach) / C); cx <= Math.floor((r.x + reach) / C); cx++) for (let cz = Math.floor((r.z - reach) / C); cz <= Math.floor((r.z + reach) / C); cz++) {
        const k = `${cx},${cz}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push({ x: r.x, z: r.z, ca: Math.cos(r.yaw), sa: Math.sin(r.yaw), hl: r.len / 2, hw: r.wid / 2, top });
      }
    }
    return cells;
  }
  function roofAt(x, z) {
    roofs ??= roofIndex();
    let best = -Infinity;
    for (const q of roofs.get(`${Math.floor(x / 50)},${Math.floor(z / 50)}`) ?? []) {
      const ux = x - q.x, uz = z - q.z;
      if (Math.abs(ux * q.ca - uz * q.sa) < q.hl + 1 && Math.abs(ux * q.sa + uz * q.ca) < q.hw + 1 && q.top > best) best = q.top;
    }
    return best;
  }
  return {
    stats, get loaded() { return [...loaded.keys()]; },
    roofAt,   // (x, z) → the tallest roof over the point (m above the lake), −Infinity where none
    load, prime: (ids) => load(ids),
    setOn(v) { on = !!v; },
    // the records of a set (the tests, the probes): its decoded file
    set(id) { return loaded.get(id)?.D ?? null; },
    update(eye, viewProj, seconds = 0) {
      if (!stats.ready || !on) { stats.drawn = 0; stats.draws = 0; return; }
      frustumPlanes(viewProj, planes);
      lift.update(eye, planes, seconds);
      pickChunks(all, eye, planes, boxInFrustum, picked);
      // the near chunks first (the full mesh), then the far ones (the far mesh): a chunk whose box is within HOUSE.nearM
      kept.length = 0; let nn = 0;
      for (const pass of [0, 1]) for (const j of picked) {
        const b = all[j].box, dx = Math.max(b[0] - eye[0], 0, eye[0] - b[3]), dz = Math.max(b[2] - eye[2], 0, eye[2] - b[5]);
        const near = dx * dx + dz * dz < nearM * nearM;
        if (near === (pass === 0)) { kept.push(j); if (near) nn++; }
      }
      let same = !dirty && kept.length === prevKept.length && nn === prevNear;
      for (let i = 0; same && i < kept.length; i++) same = kept[i] === prevKept[i];
      if (!same) {
        n = 0; nNear = 0;
        kept.forEach((j, t) => { const c = all[j]; for (let i = 0; i < c.count; i++) if (!parked?.has(c.first + i)) idxArr[n++] = c.first + i; if (t === nn - 1) nNear = n; });
        if (nn === 0) nNear = 0;
        if (n) device.queue.writeBuffer(idxBuf, 0, idxArr, 0, n);
        prevKept.length = 0; prevKept.push(...kept); prevNear = nn; dirty = false; stats.repicks++;
      }
      stats.drawn = n; stats.near = nNear; stats.chunks = kept.length; stats.draws = (nNear ? 1 : 0) + (n - nNear ? 1 : 0);
    },
    // the grounding of this frame's kept boxes (a compute pass with the terrain's heights)
    run(pass, c) {
      if (!n || !on || !terrain.heightsBindGroup) return;
      // the sun from the shadow's light (its view's third row is the sun's unit vector); w: the shadow on (it is off under −2°, or by flag)
      const L = shadow.matrix, sv = L.view;
      gpA[0] = n; gpF[4] = sv[2]; gpF[5] = sv[6]; gpF[6] = sv[10]; gpF[7] = L.on ? 1 : 0;
      device.queue.writeBuffer(gpU, 0, gpA);
      pass.setPipeline(reg.get('buildings-ground')); pass.setBindGroup(0, terrain.heightsBindGroup); pass.setBindGroup(1, gBG);
      pass.dispatchWorkgroups(Math.ceil(n / 64)); c.dispatches++;
    },
    draw(pass, c) {
      if (!n || !on) return;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, shBG); pass.setBindGroup(3, dBG);
      pass.setPipeline(reg.get('buildings')); pass.setVertexBuffer(0, vbuf); pass.setIndexBuffer(ibuf, 'uint16');
      if (nNear) { pass.drawIndexed(mesh.near, nNear); c.calls++; c.triangles += nNear * mesh.near / 3; }
      if (n > nNear) { pass.drawIndexed(mesh.farCount, n - nNear, mesh.farFirst, 0, nNear); c.calls++; c.triangles += (n - nNear) * mesh.farCount / 3; }
      lift.draw(pass, c);
    },
    // the ground the GPU gave the kept boxes (allocates: the page test's, not a frame's): [{ i, base, top }]
    async readGround() {
      if (!n) return [];
      const rb = device.createBuffer({ size: n * 8, usage: BU.MAP_READ | BU.COPY_DST });
      const enc = device.createCommandEncoder(); enc.copyBufferToBuffer(gBuf, 0, rb, 0, n * 8); device.queue.submit([enc.finish()]);
      await rb.mapAsync(GPUMapMode.READ); const g = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy();
      return Array.from({ length: n }, (_, k) => ({ i: idxArr[k], base: g[2 * k], top: g[2 * k + 1] }));
    },
    // a global record index → its set and decoded record
    rec(i) { for (const id of Object.keys(SETS)) { const L = loaded.get(id); if (!L) continue; if (i < L.D.count) return { set: id, ...L.D.rec(i) }; i -= L.D.count; } return null; },
  };
}
