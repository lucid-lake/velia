// Lakeside Marina in detail (docking phase 1: v2/render/harbourMesh.js on v2/assets/towns/harbour.json, drawn by v2/render/harbour.js):
// the plan is a fresh bake (tools/v2-harbour-bake.mjs) on the marina's OSM outline inside South Lake's level and traffic; the mesh has
// every part the owner asked for (floating docks at 0.45 m of freeboard over a dark float, capped piles from the bed, horn cleats on
// every finger, pedestals, bumpers, gangways to the bank, riprap, the sheet-pile crib, a light on each entrance head, the fuel kiosk,
// its canopy and pumps); every
// triangle faces its own normal (the back faces cull); the lite tier is light; the scale is real (an 8.6 m boat in a 5 m slip, clear of
// both fingers); the neighbours in their slips are the plan's; the player's own lines are built from the tackle's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHarbour, dynamicHarbour, slipPose, STRIDE, PART, TIERS, HARBOUR, TAG } from '../render/harbourMesh.js';
import { nearHarbour, RANGE } from '../render/harbour.js';
import { CRAFT, groundAt } from '../render/rentalCraft.js';
import { ANCHORED_BOATS } from '../sim/anchoredBoats.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { piersOf, hullToWorld } from '../sim/seamanship.js';
import { createTackle } from '../../src/sim/boat/tackle.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const H = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/harbour.json'), 'utf8'));
const PIERS = piersOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')));
const SLIPS = ANCHORED_BOATS.filter((r) => r.slip);
const NEIGHBOURS = SLIPS.map((r) => r.slip);
const FULL = buildHarbour(H, { tier: 'full', neighbours: NEIGHBOURS }), LITE = buildHarbour(H, { tier: 'lite', neighbours: NEIGHBOURS });
const DEG = Math.PI / 180;

// the vertices of a built mesh: position (world), normal, part
function verts(M) {
  const f = new Float32Array(M.V), i8 = new Int8Array(M.V), u8 = new Uint8Array(M.V), n = M.verts;
  return Array.from({ length: n }, (_, k) => { const o = k * STRIDE; return { p: [f[o / 4] + M.origin[0], f[o / 4 + 1], f[o / 4 + 2] + M.origin[1]], n: [i8[o + 12] / 127, i8[o + 13] / 127, i8[o + 14] / 127], part: u8[o + 16], ground: u8[o + 19] / TAG.groundK, eave: i8[o + 15] / TAG.eaveK }; });
}
const VF = verts(FULL);

test('the plan is a fresh bake measured from NAIP (2022-08-13) in the map frame: the basin, its walls, the freestanding sheet-pile wall, the north dock and the central main dock, 30 slips and 2 alongside berths, the old pier\'s pilings; inside the OSM outline, South Lake\'s 4 m level and its traffic circle', async () => {
  execFileSync(process.execPath, [resolve(ROOT, 'tools/v2-harbour-bake.mjs'), '--check'], { stdio: 'pipe' });
  assert.ok(readFileSync(resolve(ROOT, 'v2/assets/towns/harbour.json')).length < 18000);   // about 17 kB with the shore and the rental craft's ground
  assert.equal(H.site.name, 'Lakeside Marina'); assert.match(H.site.image, /NAIP/);
  const kinds = (k) => H.docks.filter((d) => d.kind === k).length;
  assert.deepEqual([kinds('main'), kinds('finger'), H.slips.length, H.alongside.length, H.breakwaters.length], [2, 34, 30, 2, 3]);
  assert.ok(H.oldPiles.length > 25, `${H.oldPiles.length} old pilings`);
  assert.deepEqual(H.buildings.map((b) => b.kind), ['kiosk']);
  // the shore (the same image's footprints and roofs; walls, storeys and trim ours): the pavilion, the office, the restrooms, the grill;
  // the gravel lane and its angled parking, the paths, the rental craft, the pines; every object on the baked ground of the south level
  assert.deepEqual(H.shore.buildings.map((b) => b.kind), ['pavilion', 'office', 'restrooms', 'grill']);
  assert.ok(H.shore.cars.length >= 10 && H.shore.trees.length >= 20 && H.shore.paths.length === 4, JSON.stringify({ cars: H.shore.cars.length, trees: H.shore.trees.length }));
  for (const b of H.shore.buildings) assert.ok(b.y > 0.5 && b.base <= b.y, `${b.kind} on the bank`);
  assert.ok(H.shore.buildings.every((b) => b.storeys === 1 && b.h <= 3.6), 'the marina\'s buildings are low: one storey each (no source shows a two-storey lodge)');
  assert.deepEqual(H.breakwaters.map((b) => b.light ?? null), [null, 'green', 'red'], 'red right returning on the freestanding wall, green on the north wall\'s head');
  assert.ok(H.breakwaters.every((b) => b.kind === 'crib'), 'sheet pile all round (the lease: a freestanding sheet-pile breakwater; the placard: the metal breakwater)');
  // the basin's water about 45 m a side (about 2,000 m²): its four corners from the image
  const [p0, p1, p2] = [H.enclosure[6], H.enclosure[0], H.enclosure[5]];
  const side = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
  assert.ok(side(p0, p1) > 40 && side(p0, p1) < 52 && side(p0, p2) > 38 && side(p0, p2) < 50, `${side(p0, p1).toFixed(1)} × ${side(p0, p2).toFixed(1)} m`);
  // every dock root and end inside the OSM outline (a few metres' grace)
  const O = H.site.outline, inO = (x, z, g = 0) => x > O.x0 - g && x < O.x1 + g && z > O.z0 - g && z < O.z1 + g;
  for (const d of H.docks) assert.ok(inO(d.a[0], d.a[1], 4) && inO(d.b[0], d.b[1], 4), `${d.kind} at ${d.a}`);
  const south = CURRENT_WATERS.regions.find((r) => r.id === 'south-lake');
  assert.ok(Math.hypot(H.frame.origin[0] - south.centre[0], H.frame.origin[1] - south.centre[1]) < south.radiusM, 'inside the traffic circle');
  assert.ok(H.frame.origin[0] > 6994 && H.frame.origin[0] < 14514, 'inside the south level\'s box');
  for (const s of H.slips) assert.equal(s.boat, s.depth >= 2.6);
  assert.ok(H.alongside[0].boat && H.alongside[0].depth > 3, 'her berth: 3.3 m under her');
});

test('every part is in the mesh: decks, rub rails, floats, piles and caps, horn cleats on every finger, pedestals, bumpers, gangways, the sheet-pile walls, two entrance lights, the old pilings, the kiosk, its canopy and pumps, the pavilion, the office, the restrooms, the grill, cars, gravel, paths, the rental craft', () => {
  const have = new Set(FULL.parts);
  const shoreOnly = new Set([PART.rock, PART.core, PART.rail, PART.berth, PART.cloth, PART.tube, PART.sign]);   // riprap: none here (sheet pile all round); railings are timber (trim) now; the berth's outline is the dynamic draw's; beach cloth and tubes are the other places' (placeMesh.js)
  for (const [k, id] of Object.entries(PART)) if (!shoreOnly.has(id)) assert.ok(have.has(id), `the full tier has ${k}`);
  const c = FULL.counts;
  assert.equal(c.piles, H.piles.length); assert.equal(c.gangways, 2); assert.equal(c.lights, 2); assert.equal(c.buildings, 5, 'the kiosk, the pavilion, the office, the restrooms, the grill'); assert.equal(c.oldPiles, H.oldPiles.length);
  assert.equal(c.cars, H.shore.cars.length);
  assert.equal(c.cleats, 34 * 4 + 4, 'four on every finger (root and tip, both edges) and two at each main dock\'s end');
  assert.ok(c.pedestals >= 10 && c.bumpers === 68 && c.rocks === 0, JSON.stringify(c));
  assert.equal(c.fenders, undefined, 'no fenders on the neighbours'); assert.equal(c.lines, 2 * NEIGHBOURS.length);
  // the lite tier keeps the docks, piles, tip cleats, the riprap (fewer, coarser), the buildings and the lights
  assert.equal(LITE.counts.cleats, 34 * 2 + 4); assert.equal(LITE.counts.bumpers, 0); assert.equal(LITE.counts.lines, 0);
  assert.equal(LITE.counts.piles, H.piles.length); assert.equal(LITE.counts.buildings, 5); assert.equal(LITE.counts.lights, 2); assert.ok(LITE.counts.cars <= 8);
});

test('budgets: the full tier under 58k triangles (40k before the shore buildings\' gutters and drip beds and the sheet piles\' pans in geometry), the lite (a phone, and every device\'s far level) under 15k: one draw, no new download but the 15 kB plan; the shadow caster draws only the buildings (their plinths and railings too) and the canopy', () => {
  assert.ok(FULL.I.length / 3 < 58000, `full ${FULL.I.length / 3}`);
  assert.ok(LITE.I.length / 3 < 15000, `lite ${LITE.I.length / 3}`);
  assert.ok(LITE.V.byteLength < 0.6e6, `lite vertex bytes ${LITE.V.byteLength}`);
  const casters = new Set([PART.wall, PART.roof, PART.trim, PART.soffit, PART.glass, PART.door, PART.terrace, PART.rail, PART.canopy, PART.pump, PART.pole, PART.lamp, PART.concrete, PART.metal, PART.timber]);
  for (let k = 0; k < FULL.shadowCount; k++) assert.ok(casters.has(VF[FULL.I[k]].part), `shadow index ${k}: part ${VF[FULL.I[k]].part}`);
  assert.ok(FULL.shadowCount > 0 && FULL.shadowCount < FULL.I.length / 4, `casters ${FULL.shadowCount / 3} of ${FULL.I.length / 3}`);   // the detailed shore buildings: under a quarter
});

test('every triangle faces its own normal (wound counter-clockwise from outside: the back faces cull without holes)', () => {
  let bad = 0, n = 0;
  for (let k = 0; k < FULL.I.length; k += 3) {
    const a = VF[FULL.I[k]], b = VF[FULL.I[k + 1]], c = VF[FULL.I[k + 2]];
    const u = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], w = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]];
    const g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...g);
    if (L < 1e-9) continue;
    const nn = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]];
    n++; if (g[0] * nn[0] + g[1] * nn[1] + g[2] * nn[2] <= 0) bad++;
  }
  assert.equal(bad, 0, `${bad} of ${n} triangles face away from their normal`);
});

test('the floating docks: the deck at 0.45 m of freeboard, the dark rub rail under its lip, the float\'s body down to 0.35 m under the water', () => {
  const ys = (part) => VF.filter((v) => v.part === part).map((v) => v.p[1]);
  const deckTop = Math.max(...ys(PART.deck).filter((y) => y < 1));
  assert.ok(Math.abs(deckTop - HARBOUR.freeboard) < 1e-3 && HARBOUR.freeboard >= 0.4 && HARBOUR.freeboard <= 0.5, `deck ${deckTop}`);
  assert.ok(Math.min(...ys(PART.float)) <= HARBOUR.floatBot + 1e-3);
  const rub = ys(PART.rub).filter((y) => y < 0.9); assert.ok(Math.max(...rub) <= HARBOUR.freeboard && Math.min(...rub) < HARBOUR.freeboard - 0.2);
  // the piles from the bed (or 6 m down) to about 1.6 m, each top varied within ±0.18 m
  const tops = []; for (const [x, z] of H.piles.slice(0, 30)) tops.push(Math.max(...VF.filter((v) => v.part === PART.pile && Math.hypot(v.p[0] - x, v.p[2] - z) < 0.2).map((v) => v.p[1])));
  assert.ok(Math.max(...tops) - Math.min(...tops) > 0.1 && tops.every((t) => t > 1.3 && t < 1.85), tops.map((t) => t.toFixed(2)).join(' '));
});

test('real scale: an 8.6 m boat alongside the north dock (her berth: the plan\'s first alongside berth to 1 cm) and the neighbours in the main dock\'s 5 m slips; each clear of every pier (0.14 m to 0.8 m), inside the 1 m tie-up', () => {
  const row = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour'), me = H.alongside[0];
  assert.equal(row.name, 'Lakeside Marina');
  assert.ok(Math.hypot(me.x - row.berth.x, me.z - row.berth.z) < 0.01 && Math.abs(me.headingDeg - row.berth.headingDeg) < 0.01, JSON.stringify(me));
  const f = H.docks.filter((d) => d.kind === 'finger'), pitch = Math.hypot(f[2].a[0] - f[0].a[0], f[2].a[1] - f[0].a[1]);   // (each row: its first finger, the one before it, then on)
  assert.ok(Math.abs(pitch - 5.0) < 0.01, `slip pitch ${pitch}`);
  const tk = createTackle({ piers: PIERS });
  for (const p of [me, ...NEIGHBOURS]) {
    const s = { x: p.x, z: p.z, heading: p.headingDeg * DEG, u: 0, v: 0, yawRate: 0, sog: 0 }, gap = tk.hullGap(s);
    assert.ok(gap > 0.14 && gap < 0.8, `gap ${gap.toFixed(3)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    assert.ok(tk.canTie(s).ok);
  }
});

test('the neighbours: four boats in the main dock\'s deep slips (slipPose to 1 cm), made fast (no swing, no riding light); the small-boat rows off the walls stay empty (the sloop overhangs their 6.5 m fingers)', () => {
  assert.equal(SLIPS.length, 4);
  for (const r of SLIPS) {
    const p = slipPose(H, r.slip.id);
    assert.ok(Math.hypot(p.x - r.slip.x, p.z - r.slip.z) < 0.01 && Math.abs(p.headingDeg - r.slip.headingDeg) < 0.01, `${r.id}: ${JSON.stringify(p)}`);
    assert.equal(H.slips[r.slip.id].dock, 1, `${r.id}: on the central main dock`); assert.ok(H.slips[r.slip.id].boat, `${r.id}: deep enough`);
  }
});

test('her own lines: a cleat and a sagging rope for each of the tackle\'s lines, no fenders; nothing when none', () => {
  const pose = { x: 12897.15, z: -552.81, heading: 118.22 * DEG, heave: 0, heel: 0, pitch: 0 };
  const lines = [{ px: 3.8, py: -1.2, cleat: [12899.6, -556.6] }, { px: -3.9, py: -1.2, cleat: [12893.0, -560.2] }];
  const a = dynamicHarbour(pose, lines, FULL.origin, hullToWorld);
  assert.ok(a.count > 300 && a.verts > 100, `${a.count} indices`);
  const parts = new Set(); const u8 = new Uint8Array(a.V); for (let k = 0; k < a.verts; k++) parts.add(u8[k * STRIDE + 16]);
  assert.deepEqual([...parts].sort((p, q) => p - q), [PART.metal, PART.line].sort((p, q) => p - q));
  const none = dynamicHarbour(pose, [], FULL.origin, hullToWorld);
  assert.equal(none.count, 0);
});

test('the range: the tier\'s mesh within 3 km (a phone\'s lite: 12 km), the lite one beyond out to 25 km (the old harbour\'s far range); Off Fannette on a phone and the far lake never build it', () => {
  assert.ok(nearHarbour([12897, 0, -553], FULL.box, RANGE.full) && nearHarbour([12897, 0, -553], null, RANGE.full));
  assert.ok(!nearHarbour([11800, 0, -875], null, RANGE.full * 0.3), 'Off Ski Run: past the near detail, inside the far level');
  assert.ok(nearHarbour([11800, 0, -875], null, RANGE.far) && nearHarbour([11800, 0, -875], null, RANGE.farPhone));
  assert.ok(!nearHarbour([210, 0, 50], null, RANGE.farPhone), 'Off Fannette on a phone: never (12.7 km)');
  assert.ok(nearHarbour([210, 0, 50], null, RANGE.far), 'Off Fannette on a desktop: the far level (18k triangles)');
  assert.ok(!nearHarbour([-2000, 0, -30000], null, RANGE.far), 'the north end of the lake (33 km): never');
  assert.ok(TIERS.full.pileSides > TIERS.lite.pileSides);
});

test('device policy: the full harbour on a desktop and a tablet, the lite one on a phone; a capture is always full', () => {
  const fakeProfile = (win) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu: 1 }), on: () => () => {} });
  const tier = (dev, headless = false) => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search: '' } }), doc: null }).configure({ headless, flags: {} }).feature('harbourDetail').tier;
  assert.equal(tier('desktop'), 'full');
  assert.equal(tier('iphoneTurned'), 'lite');
  assert.equal(tier('iphoneTurned', true), 'full');
});

test('the shore buildings weather from their own ground and eave: each house\'s walls carry its ground and eave line (the end walls the ridge, flagged negative), nothing else does; and a drip bed on the plan\'s ground ring round each', () => {
  const lodge = H.shore.buildings.find((b) => b.kind === 'office');
  const e = lodge.dir, near = VF.filter((v) => { if (v.part !== PART.wall) return false; const dx = v.p[0] - lodge.x, dz = v.p[2] - lodge.z; return Math.abs(dx * e[0] + dz * e[1]) < lodge.w / 2 + 0.2 && Math.abs(-dx * e[1] + dz * e[0]) < lodge.d / 2 + 0.2; });
  const long = near.filter((v) => Math.abs(v.n[0] * e[0] + v.n[2] * e[1]) < 0.1), ends = near.filter((v) => Math.abs(v.n[0] * e[0] + v.n[2] * e[1]) > 0.9);
  assert.ok(long.length > 0 && ends.length > 0);
  for (const v of long) { assert.ok(Math.abs(v.ground - (lodge.y - 0.6)) < 0.07, `ground ${v.ground}`); assert.ok(Math.abs(v.eave - (lodge.y + lodge.h)) < 0.07, `eave ${v.eave}`); }
  for (const v of ends) assert.ok(v.eave < -(lodge.y + lodge.h), `end wall ${v.eave}`);
  for (const v of VF.filter((q) => q.part === PART.deck || q.part === PART.pile)) assert.equal(v.eave, 0);
  assert.equal(H.shore.buildings.every((b) => Array.isArray(b.ring) && b.ring.every((g) => g > 0.3 && g < b.y)), true);
});

test('the sheet-pile walls: the full tier draws the pans in geometry (facets turned in and out every 0.6 m over the water), the lite keeps flat faces; the caps\' top edges chamfered; bollards on the walking cap', () => {
  const facets = (M) => verts(M).filter((v) => v.part === PART.sheet && v.p[1] > 0).length;   // the faces' corners over the water
  const len = H.breakwaters.reduce((t, b) => t + b.path.slice(1).reduce((u, p, i) => u + Math.hypot(p[0] - b.path[i][0], p[1] - b.path[i][1]), 0), 0);
  assert.ok(facets(FULL) > 2 * 4 * 2 * (len / 0.6) * 0.9, `full ${facets(FULL)} for ${len.toFixed(0)} m`);   // two faces, four facets a pan, two corners up
  assert.ok(facets(LITE) < 100, `lite ${facets(LITE)}`);
  assert.ok(VF.some((v) => v.part === PART.concrete && v.n[1] > 0.6 && v.n[1] < 0.8), 'a chamfer');
  assert.ok(VF.some((v) => v.part === PART.tyre && v.p[1] > 1.3 && v.p[1] < 1.8), 'a bollard on the walking cap');
});

test('the rental craft: real sizes, apart from each other, on the beach\'s ground, each with its contact shade (full: the racks, the sand row and the paddles; lite: the pedal boats alone)', () => {
  const sh = H.shore;
  assert.ok(Math.abs(CRAFT.kayakL - 3.5) < 0.05 && Math.abs(CRAFT.kayakB - 0.79) < 0.02 && Math.abs(CRAFT.pedalB - 1.65) < 0.05, 'Malibu 11.5 and Sun Slider sizes');
  // the pedal boats side by side, never overlapping (they lay in a chain, each through the next, until 2026-12-02)
  const d = sh.pedal.slice(1).map((p, i) => Math.hypot(p[0] - sh.pedal[i][0], p[1] - sh.pedal[i][1]));
  assert.ok(Math.min(...d) > CRAFT.pedalB + 0.1, `pedal boats ${d.map((v) => v.toFixed(2))} m apart`);
  const ds = sh.sand.slice(1).map((p, i) => Math.hypot(p[0] - sh.sand[i][0], p[1] - sh.sand[i][1]));
  assert.ok(Math.min(...ds) > CRAFT.kayakB + 0.1, `sand kayaks ${ds.map((v) => v.toFixed(2))} m apart`);
  for (const [x, z, y] of [...sh.sand, ...sh.pedal]) assert.ok(Math.abs(groundAt(sh.rentGround, x, z) - y) < 0.15, `the grid's ground at ${x}, ${z}`);
  assert.equal(FULL.counts.kayaks, 15); assert.equal(FULL.counts.pedalBoats, 4); assert.ok(FULL.counts.paddles >= 6);
  assert.equal(LITE.counts.kayaks, 0); assert.equal(LITE.counts.pedalBoats, 4);
  assert.equal(FULL.shade.count, 2 * 2 + 10 + 5 + 4, 'a record per rack frame and per craft'); assert.equal(LITE.shade.count, 4);
  assert.ok(FULL.shade.I.length / 3 < 2000 && FULL.shade.count <= CRAFT.shadeMax);
});
