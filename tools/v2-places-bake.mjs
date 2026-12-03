// The plans of the other starts' places for the detailed draw (v2/render/places.js, v2/render/placeMesh.js: the harbour's own kit
// and pipeline): Zephyr Cove's beach, pier and resort buildings, and Tahoe City's marina and Commons Beach. Every object's ground is
// baked here from its region's 4 m level, so the page needs no terrain to place it.
//   node tools/v2-places-bake.mjs [--check]   → v2/assets/towns/place-zephyr.json, place-tahoecity.json (--check demands the shipped bytes)
// Sources: OpenStreetMap (ODbL: the pier's line, the marina's dock outlines; data/geo/tahoe-towns.json), the 2022 USGS NAIP aerial
// (public domain: the store's and the shack's footprints, the fuel dock), public photos for what stands on a July beach (looked
// at, not traced). What no source gives (the pier head's shed, the store's porch, where a family put its umbrella) is ours.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shorePlan } from './v2-harbour-bake.mjs';
import { GRANITE } from '../v2/terrain/rocks-rules.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PLACE_FILES = Object.freeze({ zephyr: resolve(ROOT, 'v2/assets/towns/place-zephyr.json'), tahoecity: resolve(ROOT, 'v2/assets/towns/place-tahoecity.json') });

const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const unit = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const hash = (a, b = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663), 0x27d4eb2d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// Zephyr Cove (world m). The pier: OSM's way from the beach to the paddle-wheeler's landing; the head 24 m across and 9 m along
// (the public photos: no published plan). The store and the rental shack: the aerial's roofs. The beach: a July afternoon
export const ZEPHYR = Object.freeze({
  origin: Object.freeze([13120, -5960]),
  pier: Object.freeze({ a: [13132.3, -5890.6], b: [13029.1, -5914.9], width: 3.6, deckY: 2.0, head: [24, 9], bay: 3.0, shoreM: 14, float: Object.freeze({ from: 44, len: 24, off: 5.2, width: 2.4 }) }),
  shore: Object.freeze({
    axis: [0.974, -0.225],   // along the pier: the store and the shack stand square to it
    buildings: Object.freeze([
      { kind: 'store', at: [13228, -5943], w: 14, d: 9, h: 3.0, storeys: 1, roof: 'charcoal', wall: 'grey' },    // the marina's store and office by the pier's foot (brown lap siding)
      { kind: 'shack', at: [13147, -5913], w: 6, d: 4.5, h: 2.7, storeys: 1, roof: 'brown', wall: 'timber' },     // the rental shack on the beach
    ]),
    rentals: Object.freeze({ a: [13134, -5929], b: [13152, -5926] }),   // the rental craft on the sand south of the pier, from the water inland
    craft: Object.freeze([4, 3, 5, 1, 3]),   // the kayaks on the sand: olive, teal, an old white, a faded orange (render/harbour.js CRAFT_HEX)
    walk: Object.freeze([[13219.5, -5941.5], [13190, -5928], [13160, -5913], [13151, -5911.5], [13143.5, -5893.4]]),   // the boardwalk: the store's deck, past the shack's window, to the pier's ramp
    lane: Object.freeze({ a: [13216, -5936], b: [13146, -5896], width: 2.4 }),   // the walk from the store down to the pier's foot
    rows: Object.freeze([]), paths: Object.freeze([]), trees: Object.freeze([]),
  }),
  // the beach's groups: one every stepM along the crescent on average, thicker by the pier; each a family's spot (placeMesh.js lays
  // it out): an umbrella with chairs and towels, a pop-up canopy over chairs and a cooler, or towels alone
  beach: Object.freeze({ z: [-6400, -5585], x: [12930, 13260], stepM: 12, apartM: 4.2, nearPier: [240, 2.2], back: [6, 30], ground: [0.45, 3.2], pierM: 9, kinds: [['umbrella', 0.52], ['canopy', 0.14], ['towels', 0.34]] }),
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
    z += (B.stepM / busy) * (0.5 + 1.0 * hash(seed + k, 1));
    const dirX = B.lake === 'east' ? -1 : 1, xs = dirX > 0 ? B.x[0] : B.x[1];   // the lake lies west of the beach (Zephyr), or east of it
    const water = (zz) => { for (let x = xs; x >= B.x[0] && x <= B.x[1]; x += 0.5 * dirX) if (g(x, zz) > 0.05) return x; return null; };
    if (water(z) == null || water(z) === xs) continue;
    // families sit in bunches: one to five spots a few metres apart, at one depth up the beach or in two rows, then open sand
    const u0 = hash(seed + k, 2), n = u0 < 0.22 ? 1 : u0 < 0.5 ? 2 : u0 < 0.75 ? 3 : u0 < 0.92 ? 4 : 5;
    const depth = B.back[0] + (B.back[1] - B.back[0]) * Math.pow(hash(seed + k, 3), 1.25);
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
  for (let s = -P.shoreM; s <= L - P.head[1] + 1e-6; s += P.bay) {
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
  sh.sand.forEach((q, i) => { q[5] = K.shore.craft[i % K.shore.craft.length]; });
  // the boardwalk on the sand: its middle line every 2 m with the ground under it
  const walk = { w: 1.8, pts: [] };
  { const W = K.shore.walk; for (let i = 0; i + 1 < W.length; i++) { const L = Math.hypot(W[i + 1][0] - W[i][0], W[i + 1][1] - W[i][1]), n = Math.max(1, Math.round(L / 2)); for (let j = i ? 1 : 0; j <= n; j++) { const x = W[i][0] + (W[i + 1][0] - W[i][0]) * j / n, z = W[i][1] + (W[i + 1][1] - W[i][1]) * j / n; walk.pts.push([r2(x), r2(z), r2(Math.max(0.3, g(x, z)))]); } } }
  const B = K.beach, rent = sh.rentGround, inRent = (x, z) => x > rent.x0 - 2 && x < rent.x0 + rent.nx * rent.step + 2 && z > rent.z0 - 2 && z < rent.z0 + rent.nz * rent.step + 2;
  const nearB = (x, z) => sh.buildings.some((b) => Math.hypot(x - b.x, z - b.z) < Math.max(b.w, b.d) / 2 + 7);
  const nearWalk = (x, z) => walk.pts.some((q) => Math.hypot(x - q[0], z - q[1]) < 4);
  const groups = beachGroups(g, B, { pier: P, discs: GRANITE.discs['zephyr-cove'] ?? [], keep: (x, z) => !inRent(x, z) && !nearB(x, z) && !nearWalk(x, z), seed: 9100 });
  return { v: 1, id: 'zephyr', note: 'Zephyr Cove: the pier (OSM), the store and the shack (USGS NAIP 2022, public domain), the beach\'s groups; tools/v2-places-bake.mjs',
    frame: { origin: K.origin }, pier, shore: { buildings: sh.buildings, racks: sh.racks, sand: sh.sand, pedal: sh.pedal, pedalDir: sh.pedalDir, rentGround: sh.rentGround, walk, lots: [], cars: [], paths: [], trees: [] }, groups };
}

// Tahoe City (world m): the marina's docks are OSM's own outlines (each closed way a dock with its fingers, filled as it is drawn;
// an open way a walkway or the floating breakwater); the fuel dock at the outer corner (the aerial); Commons Beach's sand
export const TAHOE_CITY = Object.freeze({
  origin: Object.freeze([-3170, -24140]),
  deckY: 0.45, walkW: 1.6, breakW: 3.2, fingerW: 0.9, finger: Object.freeze([3, 12]), tipCos: 0.72, endM: 1.8, pileM: 34, tipPiles: 3,   // a finger's two edges: 3 to 12 m, under 44° apart
  fuel: Object.freeze({ at: [-3058, -24210], dir: [0.715, 0.699], len: 30, wid: 12 }),
  hut: Object.freeze({ at: [-3490, -23719], dir: unit(-3479 + 3612, -23714 + 23765), w: 6, d: 4.5, h: 2.6, y: 1.2 }),   // the Commons pier's shed at its lake end
  beach: Object.freeze({ lake: 'east', z: [-24120, -23880], x: [-3660, -3380], stepM: 15, apartM: 4.2, back: [5, 18], ground: [0.45, 2.6], kinds: [['umbrella', 0.5], ['canopy', 0.1], ['towels', 0.4]] }),
});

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
      if (fingers.length % K.tipPiles === 0) pile(p[0] + d[0] * 0.3, p[1] + d[1] * 0.3, 1.9);   // a guide pile off every third finger's end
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
    let run = 0;
    for (let i = 0; i < m; i++) {   // a pile beside the walkway every pileM along its outline
      const a = ring[i], b = ring[(i + 1) % m], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = unit(b[0] - a[0], b[1] - a[1]), out = [d[1] * sg, -d[0] * sg];
      for (let s = K.pileM - run; s < L; s += K.pileM) pile(a[0] + d[0] * s + out[0] * 0.28, a[1] + d[1] * s + out[1] * 0.28, 2.3);
      run = (run + L) % K.pileM;
    }
  }
  for (const bw of breakwater) for (let i = 0; i + 1 < bw.length; i++) {
    const a = bw[i], b = bw[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = unit(b[0] - a[0], b[1] - a[1]);
    for (let s = 4; s < L - 2; s += 14) for (const sd of [-1, 1]) pile(a[0] + d[0] * s - d[1] * sd * (K.breakW / 2 + 0.3), a[1] + d[1] * s + d[0] * sd * (K.breakW / 2 + 0.3), 2.6);
  }
  const F = K.fuel, fd = unit(...F.dir);
  const fuel = { x: F.at[0], z: F.at[1], dir: [r3(fd[0]), r3(fd[1])], len: F.len, wid: F.wid, bed: r2(Math.max(-7, g(...F.at))) };
  for (const su of [-1, 1]) for (const sv of [-1, 1]) pile(F.at[0] + fd[0] * su * (F.len / 2 - 1.5) - fd[1] * sv * (F.wid / 2 + 0.3), F.at[1] + fd[1] * su * (F.len / 2 - 1.5) + fd[0] * sv * (F.wid / 2 + 0.3), 2.6);
  const H = K.hut, hut = { x: H.at[0], z: H.at[1], dir: [r3(H.dir[0]), r3(H.dir[1])], w: H.w, d: H.d, h: H.h, y: H.y };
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
    frame: { origin: K.origin }, deckY: K.deckY, walkW: K.walkW, breakW: K.breakW, fingerW: K.fingerW, docks, fingers, walks, breakwater, piles, fuel, hut, groups, picnic };
}

export async function bakePlaces() {
  const { regionDepths } = await import('./birthplace-check.mjs');
  const { inputs, tcMarinaSegs } = await import('./v2-buildings-pack.mjs');
  const R = await regionDepths();
  return { zephyr: JSON.stringify(zephyrPlan(R['zephyr-cove'].depthAt)) + '\n', tahoecity: JSON.stringify(tahoeCityPlan(R['tahoe-city'].depthAt, tcMarinaSegs(await inputs()))) + '\n' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = await bakePlaces(), check = process.argv.includes('--check');
  let bad = 0;
  for (const [id, text] of Object.entries(out)) {
    if (check) { const same = readFileSync(PLACE_FILES[id], 'utf8') === text; console.log(`place-${id}.json: ${same ? 'matches the bake' : 'DIFFERS'} (${text.length} B)`); if (!same) bad++; }
    else { writeFileSync(PLACE_FILES[id], text); const p = JSON.parse(text); console.log(`place-${id}.json: ${text.length} B; ${p.groups.length} beach groups${p.docks ? `, ${p.docks.length} docks, ${p.fingers.length} fingers, ${p.piles.length} piles` : `, ${p.pier.bents.length} bents`}`); }
  }
  if (bad) process.exit(1);
}
