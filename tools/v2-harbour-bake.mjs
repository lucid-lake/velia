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
    { kind: 'crib', path: [K.basin.NW, K.basin.SW, K.basin.SE].map(pt), crestY: 1.2, crestWidth: 2.4, baseY: -6, walk: true },
    { kind: 'crib', path: [behind(K.northDock.a), behind(K.northDock.b)].map(pt), crestY: 1.2, crestWidth: 0.8, baseY: -6, light: 'green' },
    // the freestanding wall: one row of steel sheet piles, a thin cap; red on its head (the right hand coming in from the north)
    { kind: 'crib', path: K.freeWall.map(pt), crestY: 1.4, crestWidth: 0.6, baseY: -8, light: 'red', free: true },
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
  const ramp = { a: pt(K.ramp.a), b: pt(K.ramp.b), width: K.ramp.width, yA: r2(Math.max(0.6, -depthAt(...K.ramp.a))), yB: -1.4 };
  const t = unit(0.39, -0.92), n = [r4(t[1]), r4(-t[0])];
  return {
    v: 3, note: 'Lakeside Marina from USGS NAIP 2022-08-13 (public domain) in the map frame; tools/v2-harbour-bake.mjs',
    site: { name: 'Lakeside Marina', outline: K.outline, image: 'USGS NAIP Plus m_3811901_nw_11_060_20220813' },
    frame: { origin: pt(K.centre), t: [r4(t[0]), r4(t[1])], n },
    fingerLen: K.fingerLen, entrance, enclosure, docks, piles, oldPiles, slips, alongside, breakwaters, buildings: [kiosk], ramp,
  };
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
