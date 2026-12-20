// Zephyr Cove (the east shore's start, in place of Off Incline Village): its row, region and 4 m level; the paddle-wheeler's home run
// from the cove's pier; the buoy field (TRPA's buoys in the moored fleet); the cove's other piers in its own shore file (its own pier, beach and
// resort buildings are the place plan's: places.test.mjs); the south buildings (the resort's) and the power traffic loaded for the start only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { birthplaceRows, trafficOf, castOf } from '../sim/regions.js';
import { levelOfBirth, levelKeyOfBirth, levelFiles } from '../terrain/region.js';
import { chooseBirthplace, listBirthplaces } from '../sim/birthplace.js';
import { paddleRowFor, paddleRoute, paddleRunFor, paddleLaps, paddleLapS, createPaddleWheeler } from '../sim/paddleWheeler.js';
import { lifeOf } from '../sim/lakeLife.js';
import { decodeShore, shoreSetsFor, SHORE_SETS, inArea, MESH } from '../towns/format.js';
import { setsFor } from '../towns/buildings.js';
import { forestRegion, REGION } from '../forest/lod.js';
import { rocksFor } from '../terrain/rocks-rules.js';
import { shoreFile } from '../render/shore.js';
import { checkRows, bakedDepth, regionDepths, regionDepth } from '../../tools/birthplace-check.mjs';
import { spotBy } from '../living/tessieSpot.js';
import { PLAYER } from '../living/tessiePlayer.js';

const terrain = new URL('../../terrain/', import.meta.url);
const readJson = (f) => JSON.parse(readFileSync(new URL(f, terrain), 'utf8'));
const ROW = birthplaceRows(W).find((r) => r.id === 'zephyr-cove');
const PIER = [[13132.3, -5890.6], [13029.1, -5914.9]];   // OSM's pier way (the paddle-wheeler's landing at its outer end)
const segD = (p, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz))); return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t); };

test('the start: Zephyr Cove in its own region on its own 4 m level, passing the birthplace check, its one pin; Off Incline Village\'s and Off Zephyr Cove\'s saved picks read Zephyr Cove; Tessie rises in deep water off the cove', async () => {
  assert.ok(ROW, 'the row');
  assert.equal(ROW.region, 'zephyr-cove');
  assert.equal(levelKeyOfBirth(W, 'zephyr-cove'), 'zephyr-cove');
  assert.ok(!birthplaceRows(W).some((r) => r.id === 'incline'), 'no Incline start');
  assert.equal(chooseBirthplace(listBirthplaces(W), 'incline').id, 'zephyr-cove');
  const c = checkRows(W, bakedDepth(), await regionDepths()).find((q) => q.id === 'zephyr-cove');
  assert.ok(c.ok, c.fail.join('; '));
  assert.ok(c.depth >= 4, `${c.depth} m: the keel's start inside the cove (keel safety: 4 m)`);
  // one pin: Off Zephyr Cove (a 13 m start kept for Tessie's dive) is gone; its saved pick reads Zephyr Cove
  assert.deepEqual(birthplaceRows(W).filter((r) => r.region === 'zephyr-cove').map((r) => r.id), ['zephyr-cove']);
  assert.equal(chooseBirthplace(listBirthplaces(W), 'zephyr-deep').id, 'zephyr-cove');
  const L = levelOfBirth(W, 'zephyr-cove'), M = readJson(`${L.dir}/${L.full}`);
  assert.equal(M.y0, readJson('tahoe.json').y0); assert.equal(M.levels[0].step, 4);
  const bytes = levelFiles(L, readJson).reduce((s, f) => s + statSync(new URL(f, terrain)).size, 0);
  assert.ok(bytes < 2.7e6, `${bytes} B`);   // measured 2,576 kB (2026-12-02): the cove and the ridge behind it (5.6 x 4 km)
  // the beach 0.6-0.7 km ahead: the look's bearing crosses the shore within a kilometre
  const R = await regionDepth(L);
  const [lx, lz] = ROW.look, d = Math.hypot(lx - ROW.x, lz - ROW.z);
  let shore = null; for (let s = 0; s <= 1200; s += 5) { const x = ROW.x + (lx - ROW.x) * s / d, z = ROW.z + (lz - ROW.z) * s / d; if (R.depthAt(x, z) < 0) { shore = s; break; } }
  assert.ok(shore > 200 && shore < 1000, `the beach ${shore} m along the look`);
  // Tessie from Zephyr Cove: the menu's and the chart's entry find 12 m water within 500 m of the start (not the 60 m fallback)
  const sp = spotBy({ x: ROW.x, z: ROW.z, heading: 95 * Math.PI / 180 }, R.depthAt, PLAYER.offM);
  assert.ok(R.depthAt(sp.x, sp.z) >= 12, `Tessie's spot ${R.depthAt(sp.x, sp.z).toFixed(1)} m deep`);
});

test('the region\'s life: its own breakers, rocks and forest box; its pier file; the south buildings (the resort\'s) load for the start', () => {
  assert.notEqual(shoreFile('zephyr-cove'), shoreFile('bay'));
  assert.equal(rocksFor('zephyr-cove').key, 'zephyr-cove');
  const F = forestRegion('zephyr-cove');
  assert.notEqual(F, REGION);
  assert.ok(ROW.x > F.x0 && ROW.x < F.x0 + F.tw * F.tile && ROW.z > F.z0 && ROW.z < F.z0 + F.th * F.tile);
  assert.ok(shoreSetsFor(ROW.x, ROW.z).includes('zephyr'), 'the cove\'s piers');
  assert.ok(setsFor(ROW.x, ROW.z).includes('south'), 'the south set (the resort\'s buildings)');
  assert.deepEqual(shoreSetsFor(11800, -875), ['south'], 'Off Ski Run: the south\'s piers only');
  assert.ok(!setsFor(1200, -1050).includes('south'), 'Emerald Bay: no south set');
});

test('the paddle-wheeler: Zephyr Cove\'s (alongside the cove\'s pier head; down the south shore past Ski Run into Emerald Bay and back; a dinner lap to a stop off Ski Run) for the cove\'s, South Lake\'s and the bay\'s starts; Tahoe City its own; the east shore none', () => {
  const rows = trafficOf(W, 'paddle'), centre = (id) => W.regions.find((r) => r.id === id).centre;
  assert.equal(paddleRowFor(rows, 'zephyr-cove').id, 'paddle-zephyr');
  assert.equal(paddleRowFor(rows, 'south-lake', centre('south-lake')).id, 'paddle-zephyr', 'South Lake sees her pass off Ski Run');
  assert.equal(paddleRowFor(rows, 'bay', centre('emerald-bay')).id, 'paddle-zephyr', 'the bay sees Zephyr Cove\'s boat on her bay run');
  assert.equal(paddleRowFor(rows, 'tahoe-city', centre('tahoe-city')).id, 'paddle-tc', 'Tahoe City: her own');
  for (const k of ['sand-harbor', 'incline-village']) assert.equal(paddleRowFor(rows, k, centre(k)), null, `${k}: none`);
  const laps = paddleLaps(paddleRowFor(rows, 'zephyr-cove'));
  assert.deepEqual(Object.keys(laps).sort(), ['dinner', 'main']);
  for (const [k, r] of Object.entries(laps)) {
    assert.ok(segD(r[0].at, ...PIER) < 45 && r[0].stop === 'pier', `${k}: from her stop off the pier head`);
    let len = 0; for (let i = 0; i < r.length; i++) { const a = r[i].at, b = r[(i + 1) % r.length].at; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    if (k === 'main') assert.ok(len > 30000 && len < 42000, `${len.toFixed(0)} m: the run to Emerald Bay and back by the south shore`);
    else assert.ok(len > 8000 && len < 14000, `${len.toFixed(0)} m: the dinner run down the east shore to Ski Run and back`);
  }
  assert.ok(laps.main.some((p) => Math.hypot(p.at[0] + 280, p.at[1] - 250) < 150), 'her turn under Vikingsholm, inside the bay');
  assert.ok(laps.dinner.some((p) => p.stop === 'shore'), 'a stop off Ski Run');
});

test('the buoy field: TRPA\'s 2016 buoys round the cove in the moored fleet, boats of the real mix on most, clear of the start and the paddle-wheeler\'s run', async () => {
  const { rowsOf } = await import('../sim/mooredFleet.js');
  const rows = rowsOf(JSON.parse(readFileSync(new URL('../assets/towns/moored.json', import.meta.url), 'utf8'))).filter((r) => r.x > 11000 && r.x < 14600 && r.z > -8400 && r.z < -4400);
  assert.ok(rows.length >= 70, `${rows.length} buoys and balls (the busy dusk's cove: 48 boats on their balls, 30 empty balls)`);
  const boats = rows.filter((r) => r.kind !== 'ball'), kinds = new Set(boats.map((r) => r.kind));
  for (const k of ['bowrider', 'wake', 'pontoon', 'cruiser']) assert.ok(kinds.has(k), `a ${k}`);
  const cove = boats.filter((r) => r.z > -6450 && r.z < -5600 && r.x > 12500);
  assert.ok(cove.length >= 40 && cove.length <= 60, `${cove.length} boats in the cove (48 on their balls)`);
  const laps = Object.values(paddleLaps(paddleRowFor(trafficOf(W, 'paddle'), 'zephyr-cove'))).map((l) => l.map((p) => p.at));
  for (const r of rows) {
    assert.ok(Math.hypot(r.x - ROW.x, r.z - ROW.z) >= 50, 'off the start (a boat\'s swing)');
    for (const route of laps) for (let i = 0; i + 1 < route.length; i++) assert.ok(segD([r.x, r.z], route[i], route[i + 1]) >= 44, `off her run (${r.x.toFixed(0)}, ${r.z.toFixed(0)})`);
  }
});

test('the cove\'s shore file holds its other piers; the paddle-wheeler\'s pier, the beach and the resort\'s two buildings are the place plan\'s', () => {
  const S = decodeShore(gunzipSync(readFileSync(new URL(`../assets/towns/${SHORE_SETS.zephyr.file}`, import.meta.url))));
  assert.equal(S.meshes.length, 2, 'box, pile: no roof prisms on sticks');
  const at = (k) => { const m = S.meshes[k], out = []; for (let i = m.first; i < m.first + m.count; i++) out.push({ x: S.mats[i * 12 + 9], y: S.mats[i * 12 + 10], z: S.mats[i * 12 + 11] }); return out; };
  const piles = at(MESH.pile), boxes = at(MESH.box);
  for (const p of [...piles, ...boxes]) assert.ok(inArea(SHORE_SETS.zephyr.area, p.x, p.z), 'inside the area');
  assert.equal([...piles, ...boxes].filter((p) => segD([p.x, p.z], ...PIER) < 6).length, 0, 'none of the paddle-wheeler\'s pier here');
  assert.ok(piles.length > 300 && boxes.length > 30, `${piles.length} pilings, ${boxes.length} decks and breakwaters on the cove's other piers`);
  const P = JSON.parse(readFileSync(new URL('../assets/towns/place-zephyr.json', import.meta.url), 'utf8'));
  assert.ok(Math.hypot(P.pier.a[0] - PIER[0][0], P.pier.a[1] - PIER[0][1]) < 0.1 && Math.abs(P.pier.len - Math.hypot(PIER[1][0] - PIER[0][0], PIER[1][1] - PIER[0][1])) < 0.1, 'OSM\'s pier way');
  assert.ok(P.pier.bents.length >= 18 && P.pier.bents.length <= 30 && P.pier.head.across === 24 && P.pier.deckY === 2, 'its bents and its head');
  assert.deepEqual(P.shore.buildings.map((b) => b.kind), ['store', 'shack']);
  assert.ok(P.groups.length >= 40 && P.groups.length <= 170, `${P.groups.length} groups on the beach (a few real ones, not a carpet)`);
  for (const g of P.groups) { assert.ok(g[2] > 0.4 && g[2] < 3.3, 'on the sand'); assert.ok(segD([g[0], g[1]], ...PIER) >= 9, 'clear of the pier'); }
});

test('a Zephyr Cove start at 10:45 meets the paddle-wheeler at her pier, boarding; at 11:00 she casts off and runs her route; at night she lies there with no running lights', () => {
  const row = paddleRowFor(trafficOf(W, 'paddle'), 'zephyr-cove'), life = lifeOf(castOf(W).find((c) => c.id === row.id), { lapS: paddleLapS(row) });
  const make = (hour) => createPaddleWheeler({ route: paddleRoute(row), laps: paddleLaps(row), life, hour, seed: 1, birth: { x: ROW.x, z: ROW.z, headingDeg: 95, look: ROW.look }, K: paddleRunFor(row), depthAt: () => 20 });
  const empty = make(10);
  assert.equal(empty.boat.boarding, false);
  empty.post(.1, null, { hour: 10.5 });
  assert.equal(empty.boat.boarding, true);
  const S = make(10.75);
  assert.equal(S.boat.boarding, true);
  assert.equal(S.boat.mode, 'stop'); assert.ok(S.boat.home, 'at home'); assert.ok(segD([S.boat.x, S.boat.z], ...PIER) < 45, 'at the pier head');
  for (let i = 0; i < 300; i++) S.post(0.1, null, { hour: 10.75 + i / 36000 });
  assert.equal(S.boat.mode, 'stop', 'still boarding before 11:00');
  for (let i = 0; i < 1200; i++) S.post(0.1, null, { hour: 11.0 + i / 36000 });
  assert.equal(S.boat.mode, 'run'); assert.ok(S.boat.v > 1, 'under way'); assert.ok(!S.boat.home);
  const N = make(22.5), out = new Float32Array(64);
  assert.ok(N.boat.home && N.boat.mode === 'stop', 'at her pier at night'); assert.equal(N.lights(out, 0, { sunElevDeg: -20 }), 0, 'no running lights alongside');
  assert.ok(N.boat.due > 24 + 10.9 && N.boat.due < 24 + 11.1, `next out tomorrow at 11:00 (${N.boat.due})`);
});

test('the cove\'s look: a warm Jeffrey pine stand in its box only, a sand shelf with few stones but off the granite point, proud boulders on the point', async () => {
  const { standTone, warmAt, WARM, vary, varietyOf, VARIETY, JEFFREY_DATA } = await import('../forest/variety.js');
  const { REGIONS } = await import('../forest/lod.js');
  const { bedSand, SAND_BED, GRANITE, SHORE_INLAND, rockSlot, ROCKS } = await import('../terrain/rocks-rules.js');
  // the stand's warm tone: full at the beach, exactly none at the approved places (the bay, the marina, Ski Run) and past the soft edge
  assert.equal(warmAt(13150, -5950), 1);
  for (const [x, z] of [[0, 0], [820, -1100], [10600, 1400], [9000, 2000], [WARM.x0 - WARM.edge, -6000], [13000, WARM.z1 + WARM.edge]]) assert.equal(warmAt(x, z), 0, `${x},${z}`);
  const t = standTone(13150, -5950), far = standTone(13150 - 40000, -5950);
  assert.ok(t[0] / t[2] > 1.4 && t[1] > t[0] * 0.8, `a yellow-green: ${t}`);
  assert.ok(far.every((v) => v > 0.8 && v < 1.2), `the shared tone elsewhere: ${far}`);
  // a crown near the eye keeps the pine's own dark green: within WARM.near[0] m no warm tone at all (the tone the stand has outside
  // the box's rule), whole again past near[1] (the stand seen from the water)
  const { warmNear } = await import('../forest/variety.js');
  const near = standTone(13150, -5950, 60), mid = standTone(13150, -5950, 300);
  assert.ok(near.every((v) => v > 0.8 && v < 1.2) && near[0] / near[2] < 1.2, `near the eye no lime: ${near}`);
  assert.deepEqual(standTone(13150, -5950, WARM.near[1] + 1), t, 'past the near band: the cove\'s warm stand');
  assert.ok(mid[0] > near[0] && mid[0] < t[0], 'growing in between');
  assert.equal(warmNear(WARM.near[0]), 0); assert.equal(warmNear(WARM.near[1]), 1); assert.ok(WARM.near[1] <= 500, 'the hero view from the water (0.6 km and more) keeps its tone');
  // four in five firs and cedars stand as pines there; none change by default
  const V = varietyOf(REGIONS['zephyr-cove']);
  assert.equal(VARIETY.pine, 0); assert.equal(V.pine, 0.8);
  const run = (Vx, layer) => { let pines = 0; for (let i = 0; i < 400; i++) { const o = vary({ x: 13200 + i, z: -5900, y: 30, steep: 0.05, c: new Array(11).fill(0), h: 20, r: 2, layer, p: 0, u: (k) => ((i * 0.6180339887 + k * 0.137) % 1) }, Vx); if (!o.why && (o.layer === 0 || Object.values(JEFFREY_DATA).includes(o.layer))) pines++; } return pines; };   // (a Jeffrey pine is a pine)
  assert.equal(run({ ...VARIETY, lodgeShore: 0 }, 2), 0);
  const n = run({ ...V, lodgeShore: 0 }, 2); assert.ok(n > 260 && n < 380, `pines of 400 firs: ${n}`);
  // the sand shelf's 3D stones: a few on the sand, all of them in the ring off the north point, untouched outside the box and on other levels
  const B = SAND_BED['zephyr-cove'], [gx, gz, gr] = GRANITE.discs['zephyr-cove'][0];
  assert.equal(bedSand(12900, -6000, 'zephyr-cove'), B.keep);
  assert.equal(bedSand(gx + gr + 1, gz + 30, 'zephyr-cove') > 0.9, true, 'the ring off the point keeps its stones');
  assert.ok(Math.abs(bedSand(gx + 10, gz, 'zephyr-cove') - (B.keep + (1 - B.keep) * B.core)) < 1e-9, 'few flat-topped stones among the headland\'s boulders');
  assert.equal(bedSand(B.x0 - 1, -6000, 'zephyr-cove'), 1); assert.equal(bedSand(12900, -6000, 'south-lake'), 1); assert.equal(bedSand(12900, -6000), 1);
  assert.match(rocksFor('zephyr-cove').wgsl, /fn bedSand[\s\S]*var near/); assert.match(rocksFor('bay').wgsl, /fn bedSand\(p: vec2f\) -> f32 \{ return 1\.0; \}/);
  // the sand beach takes no shore rocks unless the land behind climbs steeply; the point's boulders are big and sit proud
  assert.ok(SHORE_INLAND['zephyr-cove'] > SHORE_INLAND['south-lake']);
  const flat = { field: { height: (x) => (x - gx) * 0.02 }, cover: () => new Array(11).fill(0), S: { snowLine: 9999, aspectM: 0, fullM: 1, maxSlope: 1 }, y0: 1897 };
  const R = rocksFor('zephyr-cove'); let n2 = 0, big = 0;
  for (let cj = 0; cj < 40; cj++) for (let ci = 0; ci < 40; ci++) {
    const o = rockSlot(Math.floor((gx - R.box.x0) / ROCKS.cell) - 20 + ci, Math.floor((gz - R.box.z0) / ROCKS.cell) - 20 + cj, flat, R.box, R.inland, R.granite);
    if (!o.valid) continue;
    assert.ok(R.granite.some(([x0, z0, r0]) => Math.hypot(o.x - x0, o.z - z0) < r0), 'a rock on the gentle sand only inside a granite disc');
    n2++; if (o.r > 2) big++;
    assert.ok(flat.field.height(o.x) - o.y < o.r * 0.2, 'proud of the ground');
  }
  assert.ok(n2 > 30 && big > n2 * 0.3, `${n2} boulders, ${big} over 2 m`);
});
