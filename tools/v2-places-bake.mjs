// The plans of the other starts' places for the detailed draw (v2/render/places.js, v2/render/placeMesh.js: the harbour's own kit
// and pipeline): Zephyr Cove's beach, pier and resort buildings, Tahoe City's marina and Commons Beach, and Emerald Bay's piers.
// Every object's ground is baked here from its region's 4 m level (Emerald Bay's: the bay's own grid, v1's terrain, which v2 draws
// there), so the page needs no terrain to place it.
//   node tools/v2-places-bake.mjs [--check]   → v2/assets/towns/place-zephyr.json, place-tahoecity.json, place-emerald.json (--check
//   demands the shipped bytes)
// Sources: OpenStreetMap (ODbL: the pier's line, the marina's dock outlines; data/geo/tahoe-towns.json), the 2022 USGS NAIP aerial
// (public domain: the store's and the shack's footprints, the fuel dock), public photos for what stands on a July beach (looked
// at, not traced). What no source gives (the pier head's shed, the store's porch, where a family put its umbrella) is ours.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shorePlan } from './v2-harbour-bake.mjs';
import { houseRing } from '../v2/render/harbourMesh.js';
import { GRANITE } from '../v2/terrain/rocks-rules.js';
import { TC_PIER } from '../v2/towns/buildings.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PLACE_FILES = Object.freeze({ zephyr: resolve(ROOT, 'v2/assets/towns/place-zephyr.json'), tahoecity: resolve(ROOT, 'v2/assets/towns/place-tahoecity.json'), emerald: resolve(ROOT, 'v2/assets/towns/place-emerald.json') });

const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const unit = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const hash = (a, b = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663), 0x27d4eb2d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// Zephyr Cove (world m). The pier: OSM's way from the beach to the paddle-wheeler's landing; the head 24 m across and 9 m along
// (the public photos: no published plan). The store and the rental shack: the aerial's roofs. The beach: a July afternoon
export const ZEPHYR = Object.freeze({
  origin: Object.freeze([13120, -5960]),
  pier: Object.freeze({ a: [13132.3, -5890.6], b: [13029.1, -5914.9], width: 4.2, deckY: 2.0, head: [24, 9], bay: 4.4, bayJit: 0.9, shoreM: 14, float: Object.freeze({ from: 44, len: 24, off: 5.2, width: 2.4 }) }),
  shore: Object.freeze({
    axis: [0.974, -0.225],   // along the pier: the store and the shack stand square to it
    buildings: Object.freeze([
      { kind: 'store', at: [13228, -5943], w: 14, d: 9, h: 3.0, storeys: 1, roof: 'charcoal', wall: 'timber' },    // the marina's store and office by the pier's foot (brown lap siding)
      { kind: 'shack', at: [13147, -5913], w: 6, d: 4.5, h: 2.7, storeys: 1, roof: 'brown', wall: 'timber' },     // the rental shack on the beach
    ]),
    rentals: Object.freeze({ a: [13134, -5929], b: [13152, -5926] }),   // the rental craft on the sand south of the pier, from the water inland
    craft: Object.freeze([4, 7, 5, 6, 0]),   // the kayaks on the sand: olive, tan, an old white, charcoal, a faded mustard (render/harbour.js CRAFT_HEX)
    rackColours: Object.freeze([[4, 5, 7, 6, 4, 1], [7, 4, 0, 5, 6, 4]]), pedalColours: Object.freeze([7, 4, 7, 6]),   // the racks' kayaks; the pedal boats: tan, olive, charcoal (a white one glows on the sand)
    walk: Object.freeze([[13219.5, -5941.5], [13190, -5928], [13160, -5913], [13151, -5911.5], [13143.5, -5893.4]]),   // the boardwalk: the store's deck, past the shack's window, to the pier's ramp
    lane: Object.freeze({ a: [13216, -5936], b: [13146, -5896], width: 2.4 }),   // the walk from the store down to the pier's foot
    rows: Object.freeze([]), paths: Object.freeze([]), trees: Object.freeze([]),
  }),
  // painted signs on two posts (no words): by the boardwalk under the store, and at the rental corner ([x, z, the board's long axis, its colour])
  signs: Object.freeze([[13196, -5925.5, 0.42, 0.91, 2], [13141.5, -5921, 0.25, 0.97, 4]]),
  // the beach's groups: one every stepM along the crescent on average, thicker by the pier; each a family's spot (placeMesh.js lays
  // it out): an umbrella with chairs and towels, or a pop-up canopy over chairs and a cooler. Few: seen from the air and from a
  // landing wing a carpet of gear read as toys, and towels alone as flat coloured tiles
  beach: Object.freeze({ z: [-6400, -5585], x: [12930, 13260], stepM: 30, apartM: 4.2, nearPier: [240, 2.2], back: [6, 30], ground: [0.45, 3.2], pierM: 9, kinds: [['umbrella', 0.8], ['canopy', 0.2]] }),
});

// a spot's ground: its height and its slope over ±2 m (the props and their shadows lie on that plane)
const plane = (g, x, z) => [r2(g(x, z)), r3((g(x + 2, z) - g(x - 2, z)) / 4), r3((g(x, z + 2) - g(x, z - 2)) / 4)];

// the sand under a spot: its heights (cm) at the nine points of a PATCH m grid round it, rows along z (the props stand on these;
// their shadows lie on the plane)
export const PATCH = 3;
const patch = (g, x, z) => { const o = []; for (const dz of [-PATCH, 0, PATCH]) for (const dx of [-PATCH, 0, PATCH]) o.push(Math.round(g(x + dx, z + dz) * 100)); return o; };
// the groups along a beach: [x, z, ground, slope x, slope z, kind (0 umbrella, 1 canopy, 2 towels), the lake's bearing (rad: where the open
// water lies, the chairs face it), seed, the sand's patch]
export function beachGroups(g, B, { pier = null, discs = [], keep = () => true, seed = 0 } = {}) {
  const out = [];
  const nearSeg = (x, z) => { if (!pier) return Infinity; const vx = pier.b[0] - pier.a[0], vz = pier.b[1] - pier.a[1], t = Math.max(-0.2, Math.min(1, ((x - pier.a[0]) * vx + (z - pier.a[1]) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - pier.a[0] - vx * t, z - pier.a[1] - vz * t); };
  let k = 0;
  for (let z = B.z[0]; z <= B.z[1]; k++) {
    const busy = pier ? 1 + (B.nearPier[1] - 1) * Math.max(0, 1 - Math.abs(z - pier.a[1]) / B.nearPier[0]) : 1;
    // a July beach is never evenly taken: crowds where the sand is best (a camp every few metres, three rows deep), then a
    // stretch with a towel or two; crowd: a smooth 0 to 1 along the shore (about 90 m a swell), its own for each beach
    const cz = z / 90, c0 = Math.floor(cz), cf = cz - c0, cs = cf * cf * (3 - 2 * cf), crowd = hash(seed + 500 + c0, 70) * (1 - cs) + hash(seed + 501 + c0, 70) * cs;
    const dens = 0.22 + 2.6 * crowd * crowd;
    z += (B.stepM / (busy * dens)) * (0.5 + 1.0 * hash(seed + k, 1));
    const dirX = B.lake === 'east' ? -1 : 1, xs = dirX > 0 ? B.x[0] : B.x[1];   // the lake lies west of the beach (Zephyr), or east of it
    const water = (zz) => { for (let x = xs; x >= B.x[0] && x <= B.x[1]; x += 0.5 * dirX) if (g(x, zz) > 0.05) return x; return null; };
    if (water(z) == null || water(z) === xs) continue;
    // families sit in bunches: one to five spots a few metres apart, at one depth up the beach or in two rows, then open sand
    const u0 = hash(seed + k, 2), n0 = u0 < 0.22 ? 1 : u0 < 0.5 ? 2 : u0 < 0.75 ? 3 : u0 < 0.92 ? 4 : 5, n = dens < 0.5 ? Math.min(n0, 2) : dens > 1.4 ? n0 + 1 : n0;
    const depth = B.back[0] + (B.back[1] - B.back[0]) * Math.pow(hash(seed + k, 3), dens > 1.2 ? 0.9 : 1.6);   // the crowd fills the beach's depth; a lone camp sits by the water
    for (let j = 0; j < n; j++) {
      const zz = z + (j - (n - 1) / 2) * (4.8 + 1.6 * hash(seed + k, 30 + j)) + 1.2 * (hash(seed + k, 40 + j) - 0.5), xw = water(zz);
      if (xw == null || xw === xs) continue;
      const x = xw + dirX * (depth + (hash(seed + k, 50 + j) < 0.3 ? 5.5 : 0) + 2.4 * (hash(seed + k, 60 + j) - 0.5)), gy = g(x, zz);
      if (gy < B.ground[0] || gy > B.ground[1] || nearSeg(x, zz) < B.pierM || !keep(x, zz)) continue;
      if (discs.some(([gx, gz, gr]) => Math.hypot(x - gx, zz - gz) < gr + 8)) continue;   // the granite point: rock, not beach
      const sl = Math.hypot(g(x + 2, zz) - g(x - 2, zz), g(x, zz + 2) - g(x, zz - 2)) / 4;
      if (sl > 0.16) continue;   // the bank behind the beach: nobody sits on it
      const u = hash(seed + k, 11 + j); let kind = 0, acc = 0;
      for (let q = 0; q < B.kinds.length; q++) { acc += B.kinds[q][1]; if (u < acc) { kind = q; break; } kind = q; }
      if (out.some((q) => Math.hypot(q[0] - x, q[1] - zz) < (kind === 1 || q[5] === 1 ? B.apartM + 1.2 : B.apartM))) continue;   // every spot keeps its own sand
      // the lake's bearing: down the ground's slope (the beach faces its own water)
      const sx = g(x + 3, zz) - g(x - 3, zz), sz = g(x, zz + 3) - g(x, zz - 3), lake = Math.atan2(-sz, -sx);
      out.push([r2(x), r2(zz), ...plane(g, x, zz), kind, r3(lake), (seed + k * 8 + j) | 0, patch(g, x, zz)]);
    }
  }
  return out;
}

export function zephyrPlan(depthAt, K = ZEPHYR) {
  const g = (x, z) => -depthAt(x, z);
  const P = K.pier, e = unit(P.b[0] - P.a[0], P.b[1] - P.a[1]), L = Math.hypot(P.b[0] - P.a[0], P.b[1] - P.a[1]);
  // the pier's bents: a pile each side every bay from the head back to where the deck meets the sand, each with its bed
  const bents = [];
  for (let s = -P.shoreM, k = 0; s <= L - P.head[1] + 1e-6; s += P.bay + (hash(8800 + k, 1) - 0.5) * P.bayJit, k++) {   // the bents: never quite evenly driven
    const x = P.a[0] + e[0] * s, z = P.a[1] + e[1] * s, gy = g(x, z);
    if (gy > P.deckY - 0.55) continue;   // the deck sits on the sand there
    bents.push([r2(s), r2(Math.max(-8, gy))]);
  }
  // the deck's landward end: where the sand comes up to it
  let s0 = -P.shoreM; for (let s = 0; s >= -P.shoreM; s -= 0.5) if (g(P.a[0] + e[0] * s, P.a[1] + e[1] * s) >= P.deckY - 0.2) { s0 = s; break; }
  const rampM = 3.6, rx = P.a[0] + e[0] * (s0 - rampM), rz = P.a[1] + e[1] * (s0 - rampM), ramp = { len: rampM, y: r2(g(rx, rz)) };   // the plank ramp from the deck's end down to the sand
  const head = { c: [r2(P.b[0] - e[0] * P.head[1] / 2), r2(P.b[1] - e[1] * P.head[1] / 2)], across: P.head[0], along: P.head[1], bed: r2(Math.max(-8, g(P.b[0], P.b[1]))) };
  const F = P.float, fa = [P.a[0] + e[0] * F.from + e[1] * F.off, P.a[1] + e[1] * F.from - e[0] * F.off], fb = [fa[0] + e[0] * F.len, fa[1] + e[1] * F.len];   // the float lies off the pier's south side
  const pier = { a: [r2(P.a[0]), r2(P.a[1])], dir: [r3(e[0]), r3(e[1])], len: r2(L), from: r2(s0), width: P.width, deckY: P.deckY, bay: P.bay, bents, ramp, head,
    float: { a: fa.map(r2), b: fb.map(r2), width: F.width, bedA: r2(g(...fa)), bedB: r2(g(...fb)) } };
  const sh = shorePlan(depthAt, K.shore);
  // a public beach's rental corner, not a showroom's: the kayaks on the sand each a little off its neighbour and its own way round
  // (two hull up), the second rack set askew of the first, the pedal boats pulled up where they were left; hard-used colours
  sh.worn = true; sh.pedalColours = K.shore.pedalColours;
  sh.sand.forEach((q, i) => {
    const a = (hash(7300 + i, 1) - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a), x = q[0] + (hash(7300 + i, 2) - 0.5) * 1.1, z = q[1] + (hash(7300 + i, 3) - 0.5) * 1.1;
    q[0] = r2(x); q[1] = r2(z); q[2] = r2(g(x, z)); [q[3], q[4]] = [r3(q[3] * c - q[4] * s), r3(q[4] * c + q[3] * s)]; q[5] = K.shore.craft[i % K.shore.craft.length]; q[6] = i === 1 || i === 3 ? 1 : 0;
  });
  sh.racks.forEach((rk, i) => { rk.colours = K.shore.rackColours[i % K.shore.rackColours.length]; if (i === 1) { const a = 0.3, c = Math.cos(a), s = Math.sin(a); rk.dir = [r3(rk.dir[0] * c - rk.dir[1] * s), r3(rk.dir[1] * c + rk.dir[0] * s)]; rk.x = r2(rk.x + 0.7); rk.z = r2(rk.z + 0.5); rk.y = r2(g(rk.x, rk.z)); } });
  sh.pedal = sh.pedal.map(([x, z, , k], i) => { const nx = x + (hash(7400 + i, 1) - 0.5) * 1.2, nz = z + (hash(7400 + i, 2) - 0.5) * 1.0; return [r2(nx), r2(nz), r2(g(nx, nz)), k, r3((hash(7400 + i, 3) - 0.5) * 0.7)]; });
  // the boardwalk on the sand: its middle line every 2 m with the ground under it
  const walk = { w: 1.8, pts: [] };
  { const W = K.shore.walk; for (let i = 0; i + 1 < W.length; i++) { const L = Math.hypot(W[i + 1][0] - W[i][0], W[i + 1][1] - W[i][1]), n = Math.max(1, Math.round(L / 2)); for (let j = i ? 1 : 0; j <= n; j++) { const x = W[i][0] + (W[i + 1][0] - W[i][0]) * j / n, z = W[i][1] + (W[i + 1][1] - W[i][1]) * j / n; walk.pts.push([r2(x), r2(z), r2(Math.max(0.3, g(x, z)))]); } } }
  const B = K.beach, rent = sh.rentGround, inRent = (x, z) => x > rent.x0 - 2 && x < rent.x0 + rent.nx * rent.step + 2 && z > rent.z0 - 2 && z < rent.z0 + rent.nz * rent.step + 2;
  const nearB = (x, z) => sh.buildings.some((b) => Math.hypot(x - b.x, z - b.z) < Math.max(b.w, b.d) / 2 + 7);
  const nearWalk = (x, z) => walk.pts.some((q) => Math.hypot(x - q[0], z - q[1]) < 4);
  const groups = beachGroups(g, B, { pier: P, discs: GRANITE.discs['zephyr-cove'] ?? [], keep: (x, z) => !inRent(x, z) && !nearB(x, z) && !nearWalk(x, z), seed: 9100 });
  return { v: 1, id: 'zephyr', note: 'Zephyr Cove: the pier (OSM), the store and the shack (USGS NAIP 2022, public domain), the beach\'s groups; tools/v2-places-bake.mjs',
    frame: { origin: K.origin }, pier, shore: { worn: true, pedalColours: sh.pedalColours, buildings: sh.buildings, racks: sh.racks, sand: sh.sand, pedal: sh.pedal, pedalDir: sh.pedalDir, rentGround: sh.rentGround, walk, lots: [], cars: [], paths: [], trees: [] }, groups,
    signs: K.signs.map(([x, z, dx, dz, code]) => { const d = unit(dx, dz); return [x, z, r2(g(x, z)), r3(d[0]), r3(d[1]), code]; }) };
}

// Tahoe City (world m): the marina's docks are OSM's own outlines (each closed way a dock with its fingers, filled as it is drawn;
// an open way a walkway or the floating breakwater); the fuel dock at the outer corner (the aerial); Commons Beach's sand
export const TAHOE_CITY = Object.freeze({
  origin: Object.freeze([-3170, -24140]),
  deckY: 0.45, walkW: 1.6, breakW: 3.2, fingerW: 1.1, finger: Object.freeze([3, 12]), tipCos: 0.72, endM: 1.8, pileM: 14, tipShare: 0.22,   // a finger's two edges: 3 to 12 m, under 44° apart
  lakeDir: Object.freeze([0.5, 0.866]),   // toward the open lake from the town's front (unit, world x and z)
  fuel: Object.freeze({ at: [-3058, -24210], dir: [0.715, 0.699], len: 24, wid: 9, linkM: 20 }),   // the float itself (the aerial's pale platform is it and the boats on it)
  // the Lighthouse Center's pier (v2/towns/buildings.js TC_PIER: OSM's outline): a timber walk out to an L head that runs north-west
  // off its end, the slips' fingers on the head's shore side (OSM's five, the last along the head's far end), the lake face along
  // which the north-shore paddle-wheeler lies. walkU: the walk's middle along the head from its corner; along: the head's depth in
  // from its face; fingers: each one's middle along the head (m), their length past the head and width; bay: the bents' spacing
  lpier: Object.freeze({ walkW: 2.4, walkU: 1.3, along: 3.6, deckY: 1.2, bay: 4.4, bayJit: 0.6, shoreM: 14, fingers: Object.freeze([9.6, 15.2, 20.9, 27.3, 32.8]), fingerL: 6.3, fingerW: 1.0 }),
  hut: Object.freeze({ at: [-3490, -23719], dir: unit(-3479 + 3612, -23714 + 23765), w: 6, d: 4.5, h: 2.6, y: 1.2 }),   // the Commons pier's shed at its lake end
  // the waterfront's buildings behind the marina (OSM's footprints: centre, length, width, the long axis' yaw as the buildings set
  // reads it; the 2022 aerial's roofs: green metal on the marina's L-shaped lodge and the long building beside it). What they look
  // like from the water in public photos (looked at, not traced): two storeys of dark-stained wood under steep gables, cross
  // gables with glazed ends toward the lake, shopfronts and restaurant decks below, stone at the foot. Each a plan of wings:
  //   barn: one long two-storey wing, a low shopfront wing and a deck along its lake side, a glazed cross gable
  //   row: a long two-storey wing with two cross gables toward the lake, a veranda between them
  //   court: a two-storey wing at the back, two wings toward the lake (one low), a railed deck with tables between them
  //   lodge: a two-storey house, a glazed one-storey bay and a deck toward the lake
  buildings: Object.freeze([
    { at: [-3336, -24176], len: 61, wid: 24, yaw: 2.46, style: 'barn', wall: 1, roof: 1 },
    { at: [-3275, -24155], len: 50.5, wid: 16, yaw: 2.36, style: 'row', wall: 3, roof: 3 },
    { at: [-3232, -24175], len: 48.5, wid: 44, yaw: 0.73, style: 'court', wall: 2, roof: 3 },
    { at: [-3161, -24251], len: 55, wid: 50.5, yaw: 2.35, style: 'court', wall: 1, roof: 0 },
    { at: [-3378, -24158], len: 24.5, wid: 22, yaw: 0.8, style: 'lodge', wall: 4, roof: 1 },
    { at: [-3298, -24146], len: 20, wid: 17, yaw: 2.06, style: 'lodge', wall: 3, roof: 1 },
    { at: [-3179, -24189], len: 18.5, wid: 16.5, yaw: 0.81, style: 'lodge', wall: 2, roof: 0 },
  ].map(Object.freeze)),
  beach: Object.freeze({ lake: 'east', z: [-24120, -23880], x: [-3660, -3380], stepM: 15, apartM: 4.2, back: [5, 18], ground: [0.45, 2.6], kinds: [['umbrella', 0.5], ['canopy', 0.1], ['towels', 0.4]] }),
});

// a waterfront building's wings (world m): [{ x, z, dir (its ridge), w, d, h, y (its floor), base (the lowest ground under it), storeys,
// pitch, wall, roof, win, bigEnd, door, chimney, deck: { dep, w, tables } | null }]; a wing's front (+its own z axis) faces the lake
// where it can, so its shopfront band and its deck do
export function lodgeWings(g, B, k) {
  const e0 = [Math.cos(B.yaw), -Math.sin(B.yaw)], z0 = [-e0[1], e0[0]];
  // the lake's side of the footprint (K.lakeDir: the marina lies south-east of the town's front)
  const LK = TAHOE_CITY.lakeDir, out = z0[0] * LK[0] + z0[1] * LK[1] > 0 ? 1 : -1;
  const e = out > 0 ? e0 : [-e0[0], -e0[1]], ez = [-e[1], e[0]];   // the wings' front (+ez) toward the lake
  const endOn = e[0] * LK[0] + e[1] * LK[1], lakeEnd = Math.abs(endOn) > 0.6 ? { side: Math.sign(endOn), n: 4 } : null;   // a gable end to the lake: glazed
  const P = (u, v) => [B.at[0] + e[0] * u + ez[0] * v, B.at[1] + e[1] * u + ez[1] * v];
  const wings = [], h2 = 5.5, h1 = 3.1, hw = B.wid / 2, hl = B.len / 2, u1 = hash(9900 + k, 1), u2 = hash(9900 + k, 2);
  const wing = (u, v, w, d, h, storeys, o = {}) => {
    const cross = !!o.cross, dir = cross ? ez : e, [x, z] = P(u, v), a = cross ? [d / 2, w / 2] : [w / 2, d / 2];
    let lo = Infinity, hi = -Infinity; for (const su of [-1, 1]) for (const sv of [-1, 1]) { const [cx, cz] = P(u + su * a[0], v + sv * a[1]), y = g(cx, cz); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    wings.push({ x: r2(x), z: r2(z), dir: [r3(dir[0]), r3(dir[1])], w: r2(w), d: r2(d), h: r2(h), storeys, balcony: o.balcony ?? 0, lo: r2(lo), hi: r2(hi), pitch: o.pitch ?? 0.5, wall: B.wall, roof: B.roof, win: o.win ?? {}, bigEnd: o.bigEnd ?? null, door: o.door ?? null, chimney: o.chimney ?? null, deck: o.deck ?? null });
  };
  if (B.style === 'barn') {
    const dm = 17, dl = B.wid - dm + 0.4;
    wing(0, -hw + dm / 2, B.len, dm, h2 + 0.4, 2, { pitch: 0.62, win: { front: 3.6, back: 2.9, ends: !lakeEnd }, bigEnd: lakeEnd, balcony: 0, chimney: lakeEnd ? null : { side: -1, v: 2.5 } });
    wing(-hl * 0.12, hw - dl / 2, B.len * 0.74, dl, h1, 1, { pitch: 0.32, win: { front: 2.3, ends: true }, door: { u: B.len * 0.2, w: 1.8, h: 2.3, side: 1 }, deck: { dep: 3.6, w: B.len * 0.7, tables: 4 } });
    wing(hl * 0.62, hw - dl / 2 - 1.5, dl + 5, 10, h2, 2, { cross: true, pitch: 0.7, bigEnd: { side: 1, n: 4 }, win: { front: 3.2 } });
  } else if (B.style === 'row') {
    wing(0, 0, B.len, B.wid - 3, h2, 2, { balcony: 0.3, pitch: 0.5, win: { front: 2.5, back: 3.4, ends: !lakeEnd }, bigEnd: lakeEnd, door: { u: -B.len * 0.08, w: 1.6, h: 2.2, side: 1 }, deck: { dep: 3.0, w: B.len * 0.36, tables: 2 }, chimney: { side: 1, v: -1.5 } });
    wing(-hl * 0.62, hw - 5.5, 11, 8.5, h2, 2, { cross: true, pitch: 0.75, bigEnd: { side: 1, n: 3 }, win: { front: 3.0, back: 3.0 } });
    wing(hl * 0.58, hw - 5, 10, 7.5, h2 - 0.3, 2, { cross: true, pitch: 0.7, bigEnd: { side: 1, n: 3 }, win: { back: 2.6 } });
  } else if (B.style === 'court') {
    const db = 15, lw = B.wid - db + 1.5, wa = 13.5, wb = 12;
    wing(0, -hw + db / 2, B.len, db, h2 + 0.3, 2, { balcony: 0.42, pitch: 0.55, win: { front: 3.3, back: 2.7, ends: !lakeEnd }, bigEnd: lakeEnd, chimney: { side: u1 < 0.5 ? 1 : -1, v: 2 } });
    wing(-hl + wa / 2, hw - lw / 2, lw, wa, h2, 2, { cross: true, pitch: 0.6, bigEnd: { side: 1, n: 4 }, win: { front: 2.8, back: 3.6 } });
    wing(hl - wb / 2, hw - lw / 2 - 3, lw - 6, wb, h1 + 0.3, 1, { cross: true, pitch: 0.55, bigEnd: { side: 1, n: 3 }, win: { front: 2.4 }, door: { u: 2, w: 1.6, h: 2.2, side: 1 } });
    wing(0, -hw + db + 0.1, B.len - wa - wb - 1, 0.2, 0.2, 0, { deck: { dep: Math.min(lw - 4, 16), w: B.len - wa - wb - 1.5, tables: 5 + Math.floor(u2 * 3) } });   // the courtyard's deck alone
  } else {
    const dm = Math.min(B.wid - 5, 11.5), bw = 7.5 + 2 * u1;
    wing(0, -hw + dm / 2, B.len, dm, h2 - 0.3 * u2, 2, { balcony: u2 < 0.7 ? 0.5 : 0, pitch: r2(0.65 + 0.15 * u2), win: { front: 2.6 + u1, back: 3.2, ends: true }, chimney: { side: u2 < 0.5 ? 1 : -1, v: -1.5 }, door: { u: -B.len * 0.2, w: 1.0, h: 2.1, side: 1 }, deck: { dep: B.wid - dm - 0.5, w: B.len - bw - 1.5, tables: 2, u: -(bw + 1.5) / 2 * (u1 < 0.5 ? 1 : -1) } });
    wing((hl - bw / 2 - 0.4) * (u1 < 0.5 ? 1 : -1), hw - (B.wid - dm + 2) / 2, B.wid - dm + 2, bw, h1, 1, { cross: true, pitch: 0.7, bigEnd: { side: 1, n: 3 } });
  }
  // one floor for the whole building: just over its highest ground, never more than 1.6 m over its lowest (a stone foot takes the rest)
  const lo = Math.min(...wings.map((w) => w.lo)), hi = Math.max(...wings.map((w) => w.hi)), y = r2(Math.min(hi, lo + 1.6) + 0.15);
  // each housed wing's drip bed stands on its own ground (the ring round its walls: render/harbourMesh.js houseRing)
  return wings.map(({ lo: l, hi: _h, ...w }) => ({ ...w, y, base: r2(Math.min(l, y - 0.8)), ...(w.storeys > 0 ? { ring: houseRing(w).world.map(([x, z]) => r2(g(x, z))) } : {}) }));
}

// the ground a waterfront building stands in (no bare dirt to its walls): the terrain's heights on a grid round its footprint (the
// building's frame: e along it, ez toward the lake), a mown lawn toward the lake and a gravel yard behind as loose patches (each
// [x, z, radius, seed]; none on the beach, in the water or on a bank), and a painted sign on two posts by the lawn's lake edge
// ([x, z, ground, the board's long axis, its colour]; no words: the shader paints letter-like marks)
export const YARD = Object.freeze({ step: 5, side: 8, back: 11, front: 15, lawnR: [4.2, 6.8], gravelR: [4.2, 6.6], minY: 0.9, maxSlope: 0.22, signs: Object.freeze({ barn: 0, row: 3, court: 1 }) });
export function yardOf(g, B, k, wings, Y = YARD) {
  const e0 = [Math.cos(B.yaw), -Math.sin(B.yaw)], z0 = [-e0[1], e0[0]], LK = TAHOE_CITY.lakeDir, out = z0[0] * LK[0] + z0[1] * LK[1] > 0 ? 1 : -1;
  const e = out > 0 ? e0 : [-e0[0], -e0[1]], ez = [-e[1], e[0]], hl = B.len / 2, hw = B.wid / 2;
  const P = (u, v) => [B.at[0] + e[0] * u + ez[0] * v, B.at[1] + e[1] * u + ez[1] * v];
  const u0 = -hl - Y.side, v0 = -hw - Y.back, nu = Math.ceil((B.len + 2 * Y.side) / Y.step) + 1, nv = Math.ceil((B.wid + Y.back + Y.front) / Y.step) + 1, h = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) h.push(r2(g(...P(u0 + i * Y.step, v0 + j * Y.step))));
  const ok = (x, z, r) => { const y = g(x, z); if (y < Y.minY) return false; for (let a = 0; a < 6; a++) { const q = g(x + Math.cos(a) * r, z + Math.sin(a) * r); if (q < Y.minY - 0.3 || Math.abs(q - y) / r > Y.maxSlope) return false; } return true; };
  const inWing = (x, z) => wings.some((w) => { if (!(w.storeys > 0)) return false; const dx = x - w.x, dz = z - w.z, a = dx * w.dir[0] + dz * w.dir[1], b = -dx * w.dir[1] + dz * w.dir[0]; return Math.abs(a) < w.w / 2 - 1 && Math.abs(b) < w.d / 2 - 1; });
  const lawn = [], gravel = [], H = (q) => hash(9800 + k, q);
  for (let row = 0; row < 3; row++) for (let u = -hl - 3, i = 0; u <= hl + 3; u += 5.2 + 2.6 * H(100 * row + i), i++) {
    const r = Y.lawnR[0] + (Y.lawnR[1] - Y.lawnR[0]) * H(300 + 100 * row + i), [x, z] = P(u, hw - 2 + row * 4.6 + 3 * H(600 + 100 * row + i));
    if (H(900 + 100 * row + i) < 0.12 * row || inWing(x, z) || !ok(x, z, r)) continue;
    lawn.push([r2(x), r2(z), r2(r), Math.floor(H(1200 + 100 * row + i) * 997)]);
  }
  for (let row = 0; row < 2; row++) for (let u = -hl - 2, i = 0; u <= hl + 2; u += 5 + 2.5 * H(1500 + 100 * row + i), i++) {
    const r = Y.gravelR[0] + (Y.gravelR[1] - Y.gravelR[0]) * H(1800 + 100 * row + i), [x, z] = P(u, -hw - 1.5 - row * 4.5 - 2 * H(2100 + 100 * row + i));
    if (inWing(x, z) || !ok(x, z, r)) continue;
    gravel.push([r2(x), r2(z), r2(r), Math.floor(H(2400 + 100 * row + i) * 997)]);
  }
  let sign = null;
  if (B.style in Y.signs) for (let t = 0; t < 8 && !sign; t++) { const [x, z] = P((H(2700 + t) - 0.5) * B.len * 0.7, hw + 6.5 + 2.5 * H(2800 + t)); if (ok(x, z, 2) && !inWing(x, z)) sign = [r2(x), r2(z), r2(g(x, z)), r3(e[0]), r3(e[1]), Y.signs[B.style]]; }
  const o = P(u0, v0);
  return { o: [r2(o[0]), r2(o[1])], e: [r3(e[0]), r3(e[1])], step: Y.step, nu, nv, h, lawn, gravel, sign };
}

// the Lighthouse pier's plan (g: the ground over the lake, m): its frame (the walk's root a, the way out e, the head's face corner and
// its run along ez), the walk's bents with their beds, the deck's landward end, the head's rows of piles and its fingers with their beds
export function lighthousePier(g, Q, P = TC_PIER) {
  const [f0, f1] = P.face, across = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]), ez = unit(f1[0] - f0[0], f1[1] - f0[1]), e = [ez[1], -ez[0]];   // e: out to the lake, square to the face
  const mid = [f0[0] + ez[0] * Q.walkU, f0[1] + ez[1] * Q.walkU], L = (mid[0] - P.root[0]) * e[0] + (mid[1] - P.root[1]) * e[1];
  const a = [mid[0] - e[0] * L, mid[1] - e[1] * L], at = (s) => [a[0] + e[0] * s, a[1] + e[1] * s];
  let s0 = -Q.shoreM; for (let s = 0; s >= -Q.shoreM; s -= 0.5) if (g(...at(s)) >= Q.deckY - 0.2) { s0 = s; break; }
  const bents = [];
  for (let s = s0 + 1.2, k = 0; s <= L - Q.along + 1e-6; s += Q.bay + (hash(8900 + k, 1) - 0.5) * Q.bayJit, k++) { const gy = g(...at(s)); if (gy > Q.deckY - 0.55) continue; bents.push([r2(s), r2(Math.max(-8, gy))]); }
  const hat = (u, w) => [f0[0] + ez[0] * u - e[0] * w, f0[1] + ez[1] * u - e[1] * w];   // w: in from the face
  const rows = [];   // the head's piles: its face row and its back row, every bay
  for (let u = 0.5, k = 0; u <= across - 0.4; u += Q.bay + (hash(9000 + k, 1) - 0.5) * Q.bayJit, k++) for (const w of [0.25, Q.along - 0.25]) rows.push([r2(u), w, r2(Math.max(-8, g(...hat(u, w))))]);
  const fingers = Q.fingers.map((u) => [u, r2(Math.max(-8, g(...hat(u, Q.along + Q.fingerL))))]);
  return { a: [r2(a[0]), r2(a[1])], dir: [r3(e[0]), r3(e[1])], len: r2(L), from: r2(s0), width: Q.walkW, deckY: Q.deckY, bents,
    head: { face: [r2(f0[0]), r2(f0[1])], across: r2(across), along: Q.along, walkU: Q.walkU, piles: rows, fingers, fingerL: Q.fingerL, fingerW: Q.fingerW } };
}

export function tahoeCityPlan(depthAt, segs, K = TAHOE_CITY) {
  const g = (x, z) => -depthAt(x, z);
  const lines = [...new Set(segs.map((s) => s.line))];
  const docks = [], fingers = [], walks = [], breakwater = [], piles = [];
  const pile = (x, z, top) => { const b = g(x, z); if (b < -0.6) piles.push([r2(x), r2(z), top, r2(Math.max(-7, b))]); };
  for (const l of lines) {
    const q = l.q, closed = q.length > 3 && Math.hypot(q[0][0] - q.at(-1)[0], q[0][1] - q.at(-1)[1]) < 0.05;
    if (l.wide) { breakwater.push(q.map(([x, z]) => [r2(x), r2(z)])); continue; }
    if (!closed) { walks.push(q.map(([x, z]) => [r2(x), r2(z)])); continue; }
    // OSM draws a dock as one outline with each finger a wedge or a spike off it (two long edges meeting at the tip): the wedges
    // become fingers of a real width along their middle lines, what is left of the outline is the walkway itself
    let ring = q.slice(0, -1).filter((p, i, a) => { const o = a[(i + a.length - 1) % a.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 0.02; });
    const n = ring.length, tip = ring.map((p, i) => {
      const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      return la >= K.finger[0] && lb >= K.finger[0] && la <= K.finger[1] && lb <= K.finger[1] && ((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / (la * lb) > K.tipCos;
    });
    const finger = (a, b, p) => {
      const root = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = unit(p[0] - root[0], p[1] - root[1]);
      fingers.push([r2(root[0] - d[0] * 0.5), r2(root[1] - d[1] * 0.5), r2(p[0]), r2(p[1])]);
      if (hash(4400 + fingers.length, 3) < K.tipShare) pile(p[0] + d[0] * 0.32, p[1] + d[1] * 0.32, 1.9);   // a guide pile off some fingers' ends (a boat lies either side of it, never in a slip)
    };
    ring.forEach((p, i) => { if (tip[i]) finger(ring[(i + n - 1) % n], ring[(i + 1) % n], p); });
    // a finger drawn with a square end: a short edge between two long ones that run back the same way
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = ring[(i + n - 1) % n], p = ring[i], q2 = ring[j], b = ring[(j + 1) % n];
      if (tip[i] || tip[j] || tip[(i + n - 1) % n] || tip[(j + 1) % n]) continue;
      const le = Math.hypot(q2[0] - p[0], q2[1] - p[1]), la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - q2[0], b[1] - q2[1]);
      if (le > K.endM || la < K.finger[0] || lb < K.finger[0] || la > K.finger[1] || lb > K.finger[1]) continue;
      if (((a[0] - p[0]) * (b[0] - q2[0]) + (a[1] - p[1]) * (b[1] - q2[1])) / (la * lb) < K.tipCos) continue;
      finger(a, b, [(p[0] + q2[0]) / 2, (p[1] + q2[1]) / 2]); tip[i] = tip[j] = true;
    }
    ring = ring.filter((_, i) => !tip[i]).filter((p, i, a) => { const o = a[(i + a.length - 1) % a.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 0.02; });
    if (ring.length < 3) continue;
    docks.push(ring.map(([x, z]) => [r2(x), r2(z)]));
    const m = ring.length;
    let area = 0; for (let i = 0; i < m; i++) { const a = ring[i], b = ring[(i + 1) % m]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = area > 0 ? 1 : -1;   // the outward side of an edge
    // the walkway's own piles: at its corners (a turn of 50° or more), in the corner's hoop, none nearer than pileM to the last:
    // never out in a slip
    let last = null;
    for (let i = 0; i < m; i++) {
      const a = ring[(i + m - 1) % m], p = ring[i], b = ring[(i + 1) % m], d0 = unit(p[0] - a[0], p[1] - a[1]), d1 = unit(b[0] - p[0], b[1] - p[1]);
      if (d0[0] * d1[0] + d0[1] * d1[1] > 0.64 || (d0[0] * d1[1] - d0[1] * d1[0]) * sg < 0) continue;   // straight on, or a reflex corner
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < K.pileM) continue;
      const o = unit(d0[0] - d1[0], d0[1] - d1[1]); pile(p[0] + o[0] * 0.3, p[1] + o[1] * 0.3, 2.3); last = p;
    }
  }
  for (const bw of breakwater) for (let i = 0; i + 1 < bw.length; i++) {
    const a = bw[i], b = bw[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = unit(b[0] - a[0], b[1] - a[1]);
    for (let s = 4; s < L - 2; s += 14) for (const sd of [-1, 1]) pile(a[0] + d[0] * s - d[1] * sd * (K.breakW / 2 + 0.3), a[1] + d[1] * s + d[0] * sd * (K.breakW / 2 + 0.3), 2.6);
  }
  const F = K.fuel, fd = unit(...F.dir);
  const fuel = { x: F.at[0], z: F.at[1], dir: [r3(fd[0]), r3(fd[1])], len: F.len, wid: F.wid, bed: r2(Math.max(-7, g(...F.at))), link: null };
  { // the walkway to the fuel dock: from the nearest dock's edge square onto its back face ([u along the dock, v where it starts])
    let best = null;
    const near = (a, b) => { for (let t = 0; t <= 1; t += 0.02) { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, u = (x - F.at[0]) * fd[0] + (z - F.at[1]) * fd[1], v = -(x - F.at[0]) * fd[1] + (z - F.at[1]) * fd[0]; if (Math.abs(u) < F.len / 2 - 2 && v > F.wid / 2 && (!best || v < best[1])) best = [r2(u), r2(v)]; } };
    for (const ring of docks) ring.forEach((a, i) => near(a, ring[(i + 1) % ring.length]));
    for (const w of walks) for (let i = 0; i + 1 < w.length; i++) near(w[i], w[i + 1]);
    if (best && best[1] - F.wid / 2 < F.linkM) fuel.link = best;
  }
  for (const su of [-1, 1]) for (const sv of [-1, 1]) pile(F.at[0] + fd[0] * su * (F.len / 2 - 1.5) - fd[1] * sv * (F.wid / 2 + 0.3), F.at[1] + fd[1] * su * (F.len / 2 - 1.5) + fd[0] * sv * (F.wid / 2 + 0.3), 2.6);
  const H = K.hut, hut = { x: H.at[0], z: H.at[1], dir: [r3(H.dir[0]), r3(H.dir[1])], w: H.w, d: H.d, h: H.h, y: H.y };
  const lpier = lighthousePier(g, K.lpier);
  const groups = beachGroups(g, K.beach, { seed: 9500 });
  // Commons Beach's picnic tables under market umbrellas: behind the sand, on gentle ground, one every 30 m or so
  const picnic = [];
  for (let z = K.beach.z[0] + 12, k = 0; z < K.beach.z[1]; z += 24 + 14 * hash(9700 + k, 1), k++) {
    let xw = null; for (let x = K.beach.x[1]; x >= K.beach.x[0]; x -= 0.5) if (g(x, z) > 0.05) { xw = x; break; }
    if (xw == null || xw === K.beach.x[1]) continue;
    const x = xw - 26 - 10 * hash(9700 + k, 2), gy = g(x, z), sl = Math.hypot(g(x + 2, z) - g(x - 2, z), g(x, z + 2) - g(x, z - 2)) / 4, a = hash(9700 + k, 3) * Math.PI;
    if (gy < 1.2 || gy > 6 || sl > 0.07 || groups.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6)) continue;
    picnic.push([r2(x), r2(z), r2(gy), r3(Math.cos(a)), r3(Math.sin(a)), 2 + (k % 4)]);
  }
  return { v: 1, id: 'tahoecity', note: 'Tahoe City: the marina\'s docks (OpenStreetMap, ODbL), its fuel dock (USGS NAIP 2022, public domain), Commons Beach\'s groups; tools/v2-places-bake.mjs',
    frame: { origin: K.origin }, deckY: K.deckY, walkW: K.walkW, breakW: K.breakW, fingerW: K.fingerW, docks, fingers, walks, breakwater, piles, fuel, hut, lpier, groups, picnic,
    buildings: K.buildings.map((B, k) => { const wings = lodgeWings(g, B, k); return { style: B.style, wings, yard: yardOf(g, B, k, wings) }; }) };
}

// Emerald Bay's piers (world m): OpenStreetMap's piers in the bay and along the shore south of Eagle Point (v2/towns/format.js
// isEmeraldPier; src/shoreline-layout.js straightens each way to its root, heading and length), none with a building on it. The
// Boat Camp's is a State Parks loading pier (vessels under 30 ft load and unload there, sunrise to sunset: the 2025 superintendent's
// order); Vikingsholm's is the park's old pier, "in a state of deterioration" (the Lake Tahoe EIP's fact sheet); the rest are private
// piers. deckY: the deck over the lake; bay: the bents' spacing (m) and its jitter; shoreM: how far landward the deck may run on;
// landM: a bent whose ground is within this of the deck stands on the beach (v2/render/placeMesh.js parkPier: two short posts on a
// timber mudsill bedded in the sand, in place of its piles), landBay apart, so no span of the deck goes unsupported over the beach.
const EMERALD = Object.freeze({
  origin: Object.freeze([800, 100]),
  deckY: 1.4, shoreM: 10, landM: 0.75, landBay: 1.9, bay: Object.freeze({ park: 3.6, private: 3.0, jit: 0.6 }),
  park: Object.freeze([Object.freeze({ name: 'boat-camp', at: Object.freeze([342.5, -627.6]) }), Object.freeze({ name: 'vikingsholm', at: Object.freeze([-534.8, 131.5]), wear: 1 })]),
});
// piers: the shoreline layout's ({ x, z, dirX, dirZ, length, width }); g: the ground over the lake (m)
export function emeraldPlan(g, piers, K = EMERALD) {
  const out = piers.map((q, k) => {
    const park = K.park.find((p) => Math.hypot(p.at[0] - q.x, p.at[1] - q.z) < 3), kind = park ? 'park' : 'private', e = unit(q.dirX, q.dirZ), y = K.deckY;
    const at = (s) => [q.x + e[0] * s, q.z + e[1] * s];
    // the deck's landward end: the last point, coming in from the middle, where the ground is up to the deck
    let from = -K.shoreM; for (let s = q.length / 2; s >= -K.shoreM; s -= 0.5) if (g(...at(s)) >= y - 0.2) { from = s; break; }
    const bents = [], bay = K.bay[kind];
    for (let s = q.length - 0.4, i = 0; s > from + 0.6; i++) {   // from the end in: the outer bent at the end
      const gy = g(...at(s));
      bents.push([r2(s), r2(Math.max(-8, gy))]);   // (a bent on the beach, its bed within landM of the deck: posts on a mudsill in the sand)
      s -= (gy > y - K.landM ? K.landBay : bay) + (hash(9300 + k * 31 + i, 1) - 0.5) * K.bay.jit;
    }
    bents.reverse();
    return { name: park?.name ?? `pier-${k}`, kind, wear: park?.wear ?? 0, seed: k, a: [r2(q.x), r2(q.z)], dir: [r3(e[0]), r3(e[1])], len: r2(q.length), from: r2(from), width: q.width, deckY: y, landM: K.landM, bents };
  });
  return { v: 1, id: 'emerald', note: 'Emerald Bay: its piers (OpenStreetMap, ODbL), on capped bents; tools/v2-places-bake.mjs', frame: { origin: K.origin }, piers: out };
}

export async function bakePlaces() {
  const { regionDepths } = await import('./birthplace-check.mjs');
  const { inputs, tcMarinaSegs } = await import('./v2-buildings-pack.mjs');
  const R = await regionDepths();
  return { zephyr: JSON.stringify(zephyrPlan(R['zephyr-cove'].depthAt)) + '\n', tahoecity: JSON.stringify(tahoeCityPlan(R['tahoe-city'].depthAt, tcMarinaSegs(await inputs()))) + '\n',
    emerald: JSON.stringify(emeraldPlan(...await emeraldInputs())) + '\n' };
}
// Emerald Bay's ground and piers: v1's terrain and its shoreline layout on the towns' OSM piers (as tools/v2-towns-pack.mjs reads them)
async function emeraldInputs() {
  const { makeTerrain } = await import('../src/sim/terrain.js');
  const { makeGeo } = await import('../src/sim/geo.js');
  const { CURRENT_WATERS } = await import('../src/sim/waters/current.js');
  const { loadTownsData, buildTownsLayout } = await import('../classic/src/towns-layout.js');
  const { layoutShoreline } = await import('../src/shoreline-layout.js');
  const { isEmeraldPier } = await import('../v2/towns/format.js');
  const terrain = makeTerrain({ seed: 1 });
  const L = buildTownsLayout(await loadTownsData(), { heightAt: terrain.heightAt, lonLatToWorld: makeGeo(CURRENT_WATERS).lonLatToWorld });
  const SH = layoutShoreline(terrain, { seed: 1, realPiers: L.osmPiers });
  return [terrain.heightAt, SH.piers.filter((q) => isEmeraldPier(q.x, q.z))];
}

// (not awaited at the top: tools/v2-buildings-pack.mjs reads TAHOE_CITY from this module while the bake reads that one)
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) (async () => {
  const out = await bakePlaces(), check = process.argv.includes('--check');
  let bad = 0;
  for (const [id, text] of Object.entries(out)) {
    if (check) { const same = readFileSync(PLACE_FILES[id], 'utf8') === text; console.log(`place-${id}.json: ${same ? 'matches the bake' : 'DIFFERS'} (${text.length} B)`); if (!same) bad++; }
    else {
      writeFileSync(PLACE_FILES[id], text); const p = JSON.parse(text);
      const what = p.id === 'emerald' ? `${p.piers.length} piers, ${p.piers.reduce((a, w) => a + w.bents.length, 0)} bents`
        : `${p.groups.length} beach groups${p.docks ? `, ${p.docks.length} docks, ${p.fingers.length} fingers, ${p.piles.length} piles` : `, ${p.pier.bents.length} bents`}`;
      console.log(`place-${id}.json: ${text.length} B; ${what}`);
    }
  }
  if (bad) process.exit(1);
})();
