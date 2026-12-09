// The harbour's plan for v2's own harbour draw (v2/render/harbour.js, v2/render/harbourMesh.js): Lakeside Marina, 4041 Lakeshore
// Blvd, South Lake Tahoe (the owner's pick, 2026-11-27). Measured from public-domain USGS NAIP orthoimagery (The National Map, USGS
// NAIP Plus image service, scene m_3811901_nw_11_060_20220813, flown 2022-08-13, 0.6 m), exported in UTM 10N and read in the map's
// own frame (src/sim/geo.js; the old Lakeside Pier's pilings land on OpenStreetMap's line to 0.3 m). What the image shows: a walled
// basin of about 45 m a side standing out from the shore (about 2,000 m² of water); a freestanding steel sheet-pile wall off its
// north-west corner, kinked at its outer end (the State Lands lease sketch's "freestanding sheet pile breakwater"); the entrance
// between that wall and the north side's dock, facing north; a central floating main dock with fingers both sides, a slip row off
// the west wall, short fingers off the east bulkhead, boats lying alongside the north dock; the old pier's pilings in a line outside.
// Where the image cannot say (the fuel float's and the ramp's places), the plan is ours: the fuel berth at the north dock's beach
// end, the ramp at the north-east corner. The plan has the same shape as v1's harbourLayout (src/harbour-layout.js) so the mesh,
// the tackle, the logbook and the chart read it unchanged; `alongside` holds the berths along a dock's face (her own is the first).
//   node tools/v2-harbour-bake.mjs [--check]   → v2/assets/towns/harbour.json (rounded to 1 cm; --check demands the shipped bytes)
//   lakesidePlan(depthAt)  the plan (depthAt(x, z): m of water, negative on land); harbourPlan() the committed file, parsed
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { houseRing } from '../v2/render/harbourMesh.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const HARBOUR_FILE = resolve(ROOT, 'v2/assets/towns/harbour.json');
export const harbourPlan = () => JSON.parse(readFileSync(HARBOUR_FILE, 'utf8'));

// the site in world metres (x east, z south), from the NAIP image (2022-08-13)
export const LAKESIDE = Object.freeze({
  outline: Object.freeze({ x0: 12858, x1: 12976, z0: -565, z1: -444 }),   // OSM way 441988178's box (the lease's site)
  centre: Object.freeze([12895, -520]),
  basin: Object.freeze({ NW: [12871.4, -542.4], SW: [12862.2, -496.7], SE: [12902.4, -479.9], NE: [12924.3, -525.7] }),
  northDock: Object.freeze({ a: [12928.8, -539.2], b: [12889.3, -560.4] }),   // from the beach to its outer end
  freeWall: Object.freeze([[12869.1, -542.7], [12884.1, -575.8], [12887.4, -579.6]]),   // root to head; the head's kink
  mainDock: Object.freeze({ a: [12883.4, -489.1], b: [12897.7, -535.1] }),   // from the south wall to its north end
  pilings: Object.freeze({ a: [12899.5, -599.6], b: [12901.7, -709.2] }),   // the old Lakeside Pier's line (OSM runs on to −738)
  ramp: Object.freeze({ a: [12944, -531], b: [12918, -522], width: 6 }),
  dockWidth: 2.4, fingerLen: 6.5, fingerWidth: 0.9, slipPitch: 5.0, deckY: 0.45, keelM: 2.6,
  // her berth and the other alongside berths on the north dock's basin face: along m from its outer end
  alongside: Object.freeze([10.5, 21.5]),
  // the shore, from the same image: the buildings' footprints and roofs (their walls, storeys and trim are ours: no source shows them),
  // the rental craft on the sand, the gravel lane and its angled parking, the paths, the pines
  shore: Object.freeze({
    axis: [0.922, 0.385],   // the basin's south wall's direction: the buildings stand square to it
    buildings: Object.freeze([
      // NAIP 2022 shows three roofs by the basin (checked 2026-12-02): a dark hip roof of about 26 x 16 m with a lighter wing, a
      // grey-brown L of about 20 m, a grey roof of about 10 m at the basin's south-east corner. No source gives their storeys or
      // uses; the beach's grill and patio are listed, the marina's snack bar and restrooms too. So: one storey each, steep roofs
      { kind: 'pavilion', at: [12938, -485.3], w: 26, d: 16, h: 3.4, storeys: 1, roof: 'charcoal', wall: 'timber' },   // the dark hip roof: the beach grill's pavilion, its lake patio
      { kind: 'office', at: [12938.7, -506.7], w: 14, d: 11, h: 3.2, storeys: 1, roof: 'brown', wall: 'green' },    // the light brown roof by the lawn: the marina office and rentals
      { kind: 'restrooms', at: [12910.2, -481.2], w: 10, d: 8, h: 3.0, storeys: 1, roof: 'grey', wall: 'green' },   // the grey roof at the basin's corner: restrooms and the snack bar
      { kind: 'grill', at: [12971, -573], w: 6, d: 4, h: 3.0, storeys: 1, roof: 'brown', wall: 'timber' },           // the beach's order window and patio
    ]),
    rentals: Object.freeze({ a: [12930, -565], b: [12946, -546] }),   // the craft on the sand by the north dock's root
    lane: Object.freeze({ a: [13010, -598.6], b: [12980.3, -475.7], width: 7 }),
    rows: Object.freeze([{ a: [12985.2, -550.4], b: [12976.2, -511.9] }, { a: [12999.6, -596.4], b: [13010.1, -562.5] }]),
    paths: Object.freeze([
      [[12978, -515], [12952, -511], [12946, -508]],   // the lane to the office
      [[12933, -512], [12931, -527], [12930, -537]],   // the office along the basin's east edge to the north dock's root
      [[12980, -540], [12960, -548], [12950, -552]],   // the lane to the beach and the rentals
      [[12938, -477], [12926, -481], [12917, -487]],   // the pavilion's patio to the restrooms and the south wall's walk
    ]),
    trees: Object.freeze([
      [12951, -563, 6], [12962, -556, 4], [12912, -475, 2], [12930, -468, 4], [12960, -470, 4], [12996, -528, 3], [12992, -610, 4], [12975, -604, 3],
    ]),
  }),
});

const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 10000) / 10000;
const pt = (p) => [r2(p[0]), r2(p[1])];
const unit = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function lakesidePlan(depthAt, K = LAKESIDE) {
  const bed = (x, z) => r2(Math.max(-12, -depthAt(x, z)));
  const docks = [], piles = [], slips = [], alongside = [];
  const pile = (x, z, top = 1.6) => piles.push([r2(x), r2(z), top, bed(x, z)]);
  const dock = (kind, a, b, width) => docks.push({ kind, a: pt(a), b: pt(b), width, deckY: K.deckY, bedA: bed(...a), bedB: bed(...b) });
  // a wall's drawn toe, 3 m down (in shallower water it runs into the bed). The real piles reach the bed, but the water's look
  // shows a steel face 9 m deep as a dark box under the wall: the cheat is on where the steel ends, not on any motion
  const toeOf = () => -3;
  const deepOf = (c, dir, len) => Math.min(...[-len / 2 + 0.5, 0, len / 2 - 0.5].map((o) => depthAt(c[0] + dir[0] * o, c[1] + dir[1] * o)));
  // a row of finger slips off a line a → b (a dock's edge or a wall's face), the fingers toward `into`: each slip between two fingers
  const fingerRow = (a, b, into, { from = 2, to = 0.5, len = K.fingerLen, dockIndex = -1, side = 0, halfW = 0 } = {}) => {
    const e = unit(b[0] - a[0], b[1] - a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 0; ; k++) {
      const v = from + K.slipPitch / 2 + k * K.slipPitch;
      if (v + K.slipPitch / 2 > L - to) break;
      const fv = v + K.slipPitch / 2, f0 = [a[0] + e[0] * fv + into[0] * halfW, a[1] + e[1] * fv + into[1] * halfW], f1 = [f0[0] + into[0] * len, f0[1] + into[1] * len];
      dock('finger', f0, f1, K.fingerWidth); pile(f1[0] + into[0] * 0.3, f1[1] + into[1] * 0.3);
      if (k === 0) { const g0 = [a[0] + e[0] * (fv - K.slipPitch) + into[0] * halfW, a[1] + e[1] * (fv - K.slipPitch) + into[1] * halfW]; dock('finger', g0, [g0[0] + into[0] * len, g0[1] + into[1] * len], K.fingerWidth); }
      const c = [a[0] + e[0] * v + into[0] * (halfW + 0.6 + 4.3), a[1] + e[1] * v + into[1] * (halfW + 0.6 + 4.3)];
      const depth = deepOf(c, into, 8.6);
      slips.push({ id: slips.length, dock: dockIndex, side, x: r2(c[0]), z: r2(c[1]), dir: [r4(into[0]), r4(into[1])], depth: r2(depth), boat: depth >= K.keelM });
    }
  };
  // the north dock (a main dock from the beach) and the central main dock (from the south wall), floating
  dock('main', K.northDock.a, K.northDock.b, K.dockWidth);
  dock('main', K.mainDock.a, K.mainDock.b, K.dockWidth);
  // the central dock's fingers both sides (index 1 among the mains); the west wall's row; the east bulkhead's short row
  { const a = K.mainDock.a, b = K.mainDock.b, e = unit(b[0] - a[0], b[1] - a[1]), left = [-e[1], e[0]];
    for (const side of [-1, 1]) fingerRow(a, b, [left[0] * side, left[1] * side], { from: 3, dockIndex: 1, side, halfW: K.dockWidth / 2 });
    for (let s = 6; s < 46; s += 10) for (const sd of [-1, 1]) pile(a[0] + e[0] * s + left[0] * sd * (K.dockWidth / 2 + 0.25), a[1] + e[1] * s + left[1] * sd * (K.dockWidth / 2 + 0.25)); }
  { const a = K.basin.SW, b = K.basin.NW, e = unit(b[0] - a[0], b[1] - a[1]), inward = [-e[1], e[0]];   // the west wall, south to north: inward is east
    fingerRow(a, b, inward, { from: 3, to: 3, halfW: 1.4 }); }
  { const a = K.basin.SE, b = K.basin.NE, e = unit(b[0] - a[0], b[1] - a[1]), inward = [e[1], -e[0]];   // the east bulkhead, south to north: inward is west
    fingerRow(a, b, inward, { from: 3, to: 16, len: 5, halfW: 0.6 }); }
  // the north dock's piles along both edges, every 9 m
  { const a = K.northDock.a, b = K.northDock.b, e = unit(b[0] - a[0], b[1] - a[1]), left = [-e[1], e[0]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 8; s < L - 1; s += 9) for (const sd of [-1, 1]) pile(a[0] + e[0] * s + left[0] * sd * (K.dockWidth / 2 + 0.25), a[1] + e[1] * s + left[1] * sd * (K.dockWidth / 2 + 0.25));
    // the alongside berths on its basin face (the face toward the basin: −left for a dock running west from the beach), bow into
    // the basin (toward the beach), port side to the dock, 0.2 m off it
    const face = [-left[0], -left[1]], fwd = [-e[0], -e[1]], H = ((Math.atan2(fwd[0], -fwd[1]) * 180 / Math.PI) + 360) % 360;
    for (const s of K.alongside) {
      const c = [b[0] - e[0] * s + face[0] * (K.dockWidth / 2 + 0.2 + 1.574), b[1] - e[1] * s + face[1] * (K.dockWidth / 2 + 0.2 + 1.574)];
      const depth = deepOf(c, fwd, 8.6);
      alongside.push({ id: alongside.length, x: r2(c[0]), z: r2(c[1]), headingDeg: r2(H), depth: r2(depth), boat: depth >= K.keelM });
    } }
  // the fuel berth: the north dock's beach end (the last 9 m of its basin face), the kiosk and its canopy on the dock's root
  const ne = unit(K.northDock.b[0] - K.northDock.a[0], K.northDock.b[1] - K.northDock.a[1]);
  const kioskAt = [K.northDock.a[0] + ne[0] * 3.5, K.northDock.a[1] + ne[1] * 3.5];
  const kiosk = { kind: 'kiosk', x: r2(kioskAt[0]), z: r2(kioskAt[1]), y: K.deckY, dir: [r4(ne[0]), r4(ne[1])], w: 3.4, d: 2.0, h: 2.6 };
  // the walls: the west and south (sheet pile, a walking cap), the north wall behind the north dock, the freestanding wall
  const nW = [-ne[1], ne[0]], behind = (p) => [p[0] + nW[0] * 2.0, p[1] + nW[1] * 2.0];   // 2 m north of the north dock's line (nW points north)
  const breakwaters = [
    { kind: 'crib', path: [K.basin.NW, K.basin.SW, K.basin.SE].map(pt), crestY: 1.2, crestWidth: 2.4, baseY: toeOf([K.basin.NW, K.basin.SW, K.basin.SE]), walk: true },
    { kind: 'crib', path: [behind(K.northDock.a), behind(K.northDock.b)].map(pt), crestY: 1.2, crestWidth: 0.8, baseY: toeOf([behind(K.northDock.a), behind(K.northDock.b)]), light: 'green' },
    // the freestanding wall: one row of steel sheet piles, a thin cap; red on its head (the right hand coming in from the north)
    { kind: 'crib', path: K.freeWall.map(pt), crestY: 1.4, crestWidth: 0.6, baseY: toeOf(K.freeWall), light: 'red', free: true },
  ];
  // the old pier's pilings: pairs every 4.5 m along OSM's line, weathered, uneven, some gone (deterministic)
  const oldPiles = [];
  { const a = K.pilings.a, b = K.pilings.b, e = unit(b[0] - a[0], b[1] - a[1]), left = [-e[1], e[0]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let k = 0;
    for (let s = 0; s <= L; s += 4.5, k++) for (const sd of [-1, 1]) {
      const h = ((k * 73 + (sd > 0 ? 31 : 0)) % 97) / 97;
      if (h < 0.18) continue;   // a pile long gone
      const p = [a[0] + e[0] * s + left[0] * sd * 1.6, a[1] + e[1] * s + left[1] * sd * 1.6];
      oldPiles.push([r2(p[0]), r2(p[1]), r2(0.4 + 1.1 * h), bed(...p)]);
    } }
  const entrance = { a: pt(K.freeWall[1]), b: pt(K.northDock.b), centre: pt(lerp(K.freeWall[1], K.northDock.b, 0.5)) };
  const enclosure = [K.basin.NW, K.freeWall[1], K.northDock.b, K.northDock.a, K.basin.NE, K.basin.SE, K.basin.SW].map(pt);
  // the ramp's head at the lower of its two top corners' ground, 10 cm under it: the bank falls across the ramp, and a head set on
  // its centre's ground left the low corner's slab standing out of the dirt as a pale triangle
  const rE = unit(K.ramp.b[0] - K.ramp.a[0], K.ramp.b[1] - K.ramp.a[1]), rHw = K.ramp.width / 2;
  const rHead = Math.min(...[-1, 1].map((sd) => -depthAt(K.ramp.a[0] - rE[1] * rHw * sd, K.ramp.a[1] + rE[0] * rHw * sd)));
  const ramp = { a: pt(K.ramp.a), b: pt(K.ramp.b), width: K.ramp.width, yA: r2(Math.max(0.6, rHead - 0.1)), yB: -1.4 };
  const shore = shorePlan(depthAt, K.shore);
  const t = unit(0.39, -0.92), n = [r4(t[1]), r4(-t[0])];
  return {
    v: 3, note: 'Lakeside Marina from USGS NAIP 2022-08-13 (public domain) in the map frame; tools/v2-harbour-bake.mjs',
    site: { name: 'Lakeside Marina', outline: K.outline, image: 'USGS NAIP Plus m_3811901_nw_11_060_20220813' },
    frame: { origin: pt(K.centre), t: [r4(t[0]), r4(t[1])], n },
    fingerLen: K.fingerLen, entrance, enclosure, docks, piles, oldPiles, slips, alongside, breakwaters, buildings: [kiosk], ramp, shore,
  };
}

// a deterministic hash in [0, 1)
const hash = (a, b = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663), 0x27d4eb2d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// the shore's plan: every object on the ground with its height (the south level's: the page needs no terrain to place them)
export function shorePlan(depthAt, S) {
  const ground = (x, z) => r2(Math.max(0.3, -depthAt(x, z)));
  const ax = unit(...S.axis);
  const buildings = S.buildings.map((b) => {
    // the floor: the footprint's highest corner (a plinth takes the fall), its lowest for the base
    let lo = Infinity, hi = -Infinity;
    for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) { const x = b.at[0] + ax[0] * u * b.w - ax[1] * v * b.d, z = b.at[1] + ax[1] * u * b.w + ax[0] * v * b.d, g = ground(x, z); lo = Math.min(lo, g); hi = Math.max(hi, g); }
    const rec = { kind: b.kind, x: b.at[0], z: b.at[1], y: r2(hi + 0.15), base: r2(lo - 0.3), dir: [r4(ax[0]), r4(ax[1])], w: b.w, d: b.d, h: b.h, storeys: b.storeys, roof: b.roof, wall: b.wall };
    // the ground round it (the drip bed's and the shrubs' heights: render/harbourMesh.js houseRing)
    rec.ring = houseRing(rec).world.map(([x, z]) => ground(x, z));
    return rec;
  });
  // a rental fleet is bought in batches: sun-faded yellow with a few orange and one red (render/harbour.js CRAFT_HEX), every hull a
  // hard-used one (worn: duller, greyer), never a candy row of five colours
  const FLEET = [0, 0, 1, 0, 2, 0];
  // the rental craft: kayaks, paddleboards on two racks and a row of pedal boats on the sand, along the line a → b
  const re = unit(S.rentals.b[0] - S.rentals.a[0], S.rentals.b[1] - S.rentals.a[1]), rl = Math.hypot(S.rentals.b[0] - S.rentals.a[0], S.rentals.b[1] - S.rentals.a[1]);
  const racks = [0.2, 0.55].map((t) => { const x = S.rentals.a[0] + re[0] * rl * t, z = S.rentals.a[1] + re[1] * rl * t; return { x: r2(x), z: r2(z), y: ground(x, z), dir: [r4(re[0]), r4(re[1])], colours: FLEET }; });
  // the beach's own lie (the shore runs along sd, the water down the line's −re): a row of sit-on-top kayaks on the sand beside the
  // first rack, side by side with their bows to the water, each a little off square (one turned hull up to drain); the pedal boats in a
  // row of four along the shore past the second rack, bows to the water, a hand's width apart (2.4 m long, 1.65 m wide: Sun Dolphin's
  // Sun Slider, 96 × 65 in)
  const sd = [-re[1], re[0]], jit = (k, s) => (hash(k, s) - 0.5);
  const sand = []; for (let k = 0; k < 5; k++) {
    const o = -(2.3 + 1.0 * k + 0.12 * jit(k, 21)), along = -0.4 + 0.5 * jit(k, 22), x = racks[0].x + sd[0] * o + re[0] * along, z = racks[0].z + sd[1] * o + re[1] * along;
    const yaw = 0.09 * jit(k, 23) * 2, c = Math.cos(yaw), s = Math.sin(yaw), d = [-(re[0] * c - re[1] * s), -(re[1] * c + re[0] * s)];
    sand.push([r2(x), r2(z), ground(x, z), r4(d[0]), r4(d[1]), [0, 1, 0, 0, 2][k], k === 3 ? 1 : 0]);   // x, z, ground, the bow's direction, the colour, hull up
  }
  const pedal = []; for (let k = 0; k < 4; k++) { const o = -1.2 - 2.0 * k, along = 3.6 + 0.3 * jit(k, 24), x = racks[1].x + sd[0] * o + re[0] * along, z = racks[1].z + sd[1] * o + re[1] * along; pedal.push([r2(x), r2(z), ground(x, z), k]); }
  const pedalDir = [r4(-re[0]), r4(-re[1])];
  // the ground under the rental craft on a 2 m grid (cm), so the craft sit on it and their contact shade lies on it (render/harbour.js)
  const pts = [...racks.map((r) => [r.x, r.z]), ...sand.map((q) => [q[0], q[1]]), ...pedal.map((q) => [q[0], q[1]])];
  const GS = 2, gx0 = 2 * Math.floor((Math.min(...pts.map((q) => q[0])) - 8) / 2), gz0 = 2 * Math.floor((Math.min(...pts.map((q) => q[1])) - 8) / 2);
  const gnx = Math.ceil((Math.max(...pts.map((q) => q[0])) + 8 - gx0) / GS) + 1, gnz = Math.ceil((Math.max(...pts.map((q) => q[1])) + 8 - gz0) / GS) + 1;
  const gh = []; for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) gh.push(Math.round(-depthAt(gx0 + i * GS, gz0 + j * GS) * 100));
  const rentGround = { x0: gx0, z0: gz0, step: GS, nx: gnx, nz: gnz, cm: gh };
  // the gravel lane (a strip, its heights every 4 m) and its angled parking: a car in about two bays of three
  const strip = (a, b, w, step = 4) => { const e = unit(b[0] - a[0], b[1] - a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), pts = []; for (let s = 0; s <= L + 1e-6; s += Math.min(step, L)) { const x = a[0] + e[0] * s, z = a[1] + e[1] * s; pts.push([r2(x), r2(z), ground(x, z)]); } return { w, pts }; };
  const lane = strip(S.lane.a, S.lane.b, S.lane.width);
  const cars = [], lots = [];
  S.rows.forEach((row, ri) => {
    const e = unit(row.b[0] - row.a[0], row.b[1] - row.a[1]), L = Math.hypot(row.b[0] - row.a[0], row.b[1] - row.a[1]), side = [e[1], -e[0]];
    lots.push(strip([row.a[0] + side[0] * 3, row.a[1] + side[1] * 3], [row.b[0] + side[0] * 3, row.b[1] + side[1] * 3], 7, 4));
    for (let s = 2, k = 0; s < L - 1; s += 3, k++) {
      if (hash(ri * 100 + k, 5) > 0.68) continue;
      const x = row.a[0] + e[0] * s + side[0] * 3, z = row.a[1] + e[1] * s + side[1] * 3;
      const yaw = Math.atan2(side[0] * 0.8 + e[0] * 0.6, side[1] * 0.8 + e[1] * 0.6);   // nosed in at about 37° off square: the angled bays
      cars.push([r2(x), r2(z), ground(x, z), r4(yaw), Math.floor(hash(ri * 100 + k, 9) * 8)]);
    }
  });
  const paths = S.paths.map((pts) => { const out = []; for (let i = 1; i < pts.length; i++) { const sg = strip(pts[i - 1], pts[i], 2.0, 3); out.push(...(i > 1 ? sg.pts.slice(1) : sg.pts)); } return { w: 2.0, pts: out }; });
  // the pines: clusters round each centre (the forest's own trees: render/forest.js setYard), clear of the buildings and the water;
  // 20–35 m (Jeffrey pines reach 24–43 m: they stand over every roof here)
  const trees = [];
  S.trees.forEach(([cx, cz, n], ci) => { for (let k = 0; k < n; k++) {
    const a = hash(ci * 31 + k, 1) * Math.PI * 2, r = (n > 2 ? 3 + 6 * hash(ci * 31 + k, 2) : 2.5 * k), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (depthAt(x, z) > -0.3) continue;
    if (buildings.some((b) => Math.hypot(x - b.x, z - b.z) < Math.max(b.w, b.d) / 2 + 2)) continue;
    const h = 20 + 15 * hash(ci * 31 + k, 3), u = hash(ci * 31 + k, 4);
    trees.push([r2(x), r2(z), r2(h), u < 0.7 ? 0 : u < 0.88 ? 2 : 1, ground(x, z)]);   // the last: its ground (the duff under it)
  } });
  return { buildings, racks, sand, worn: true, pedal, pedalDir, rentGround, lane, lots, cars, paths, trees, box: { x0: 12895, x1: 12995, z0: -570, z1: -465 } };
}

// South Lake's 4 m level's depths (the ground the page starts the harbour on)
async function southDepth() {
  const { regionDepths } = await import('./birthplace-check.mjs');
  return (await regionDepths())['south-lake'].depthAt;
}

export async function bakeHarbour() {
  return JSON.stringify(lakesidePlan(await southDepth())) + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = await bakeHarbour();
  if (process.argv.includes('--check')) {
    const shipped = readFileSync(HARBOUR_FILE, 'utf8');
    if (shipped !== text) { console.error('harbour.json differs from the bake'); process.exit(1); }
    console.log(`harbour.json matches the bake (${text.length} B)`);
  } else {
    mkdirSync(dirname(HARBOUR_FILE), { recursive: true });
    writeFileSync(HARBOUR_FILE, text);
    const p = JSON.parse(text);
    console.log(`v2/assets/towns/harbour.json: ${text.length} B; ${p.docks.filter((d) => d.kind === 'finger').length} fingers, ${p.slips.length} slips (${p.slips.filter((s) => s.boat).length} deep enough for her), ${p.alongside.length} alongside, ${p.piles.length} piles, ${p.oldPiles.length} old pilings`);
    for (const s of p.slips) console.log(`  slip ${s.id}: dock ${s.dock} side ${s.side} (${s.x}, ${s.z}) depth ${s.depth}${s.boat ? '' : ' (shallow)'}`);
    for (const s of p.alongside) console.log(`  alongside ${s.id}: (${s.x}, ${s.z}) heading ${s.headingDeg} depth ${s.depth}${s.boat ? '' : ' (shallow)'}`);
  }
}
