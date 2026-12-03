// Zephyr Cove (the east shore's start, in place of Off Incline Village): its row, region and 4 m level; the paddle-wheeler's home run
// from the cove's pier; the buoy field and the boats on it; the cove's pier on pilings and its beach (umbrellas, canopies, towels,
// the rental kayaks) in its own shore file; the south buildings (the resort's) and the power traffic loaded for the start only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { birthplaceRows, trafficOf } from '../sim/regions.js';
import { levelOfBirth, levelKeyOfBirth, levelFiles } from '../terrain/region.js';
import { chooseBirthplace, listBirthplaces } from '../sim/birthplace.js';
import { paddleRowFor, paddleRoute, paddleRunFor, createPaddleWheeler } from '../sim/paddleWheeler.js';
import { resolveMoorings } from '../sim/moorings.js';
import { ANCHORED_BOATS, createAnchoredBoats } from '../sim/anchoredBoats.js';
import { createMarkBodies } from '../sim/channelMarks.js';
import { decodeShore, shoreSetsFor, SHORE_SETS, inArea, MESH } from '../towns/format.js';
import { setsFor } from '../towns/buildings.js';
import { forestRegion, REGION } from '../forest/lod.js';
import { rocksFor } from '../terrain/rocks-rules.js';
import { shoreFile } from '../render/shore.js';
import { checkRows, bakedDepth, regionDepths, regionDepth } from '../../tools/birthplace-check.mjs';

const terrain = new URL('../../terrain/', import.meta.url);
const readJson = (f) => JSON.parse(readFileSync(new URL(f, terrain), 'utf8'));
const ROW = birthplaceRows(W).find((r) => r.id === 'zephyr-cove');
const MOOR = JSON.parse(readFileSync(new URL('../sim/moorings.json', import.meta.url), 'utf8'));
const PIER = [[13132.3, -5890.6], [13029.1, -5914.9]];   // OSM's pier way (the paddle-wheeler's landing at its outer end)
const segD = (p, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz))); return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t); };

test('the start: Zephyr Cove in its own region on its own 4 m level, passing the birthplace check; Off Incline Village\'s saved pick reads Zephyr Cove', async () => {
  assert.ok(ROW, 'the row');
  assert.equal(ROW.region, 'zephyr-cove');
  assert.equal(levelKeyOfBirth(W, 'zephyr-cove'), 'zephyr-cove');
  assert.ok(!birthplaceRows(W).some((r) => r.id === 'incline'), 'no Incline start');
  assert.equal(chooseBirthplace(listBirthplaces(W), 'incline').id, 'zephyr-cove');
  const c = checkRows(W, bakedDepth(), await regionDepths()).find((q) => q.id === 'zephyr-cove');
  assert.ok(c.ok, c.fail.join('; '));
  assert.ok(c.depth >= 10, `${c.depth} m: deep enough for Tessie's way in`);
  const L = levelOfBirth(W, 'zephyr-cove'), M = readJson(`${L.dir}/${L.full}`);
  assert.equal(M.y0, readJson('tahoe.json').y0); assert.equal(M.levels[0].step, 4);
  const bytes = levelFiles(L, readJson).reduce((s, f) => s + statSync(new URL(f, terrain)).size, 0);
  assert.ok(bytes < 2.7e6, `${bytes} B`);   // measured 2,576 kB (2026-12-02): the cove and the ridge behind it (5.6 x 4 km)
  // the beach 0.6-0.7 km ahead: the look's bearing crosses the shore within a kilometre
  const R = await regionDepth(L);
  const [lx, lz] = ROW.look, d = Math.hypot(lx - ROW.x, lz - ROW.z);
  let shore = null; for (let s = 0; s <= d; s += 5) { const x = ROW.x + (lx - ROW.x) * s / d, z = ROW.z + (lz - ROW.z) * s / d; if (R.depthAt(x, z) < 0) { shore = s; break; } }
  assert.ok(shore > 400 && shore < 1000, `the beach ${shore} m ahead`);
});

test('the region\'s life: its own breakers, rocks and forest box; its pier file; the south buildings (the resort\'s) load for the start', () => {
  assert.notEqual(shoreFile('zephyr-cove'), shoreFile('bay'));
  assert.equal(rocksFor('zephyr-cove').key, 'zephyr-cove');
  const F = forestRegion('zephyr-cove');
  assert.notEqual(F, REGION);
  assert.ok(ROW.x > F.x0 && ROW.x < F.x0 + F.tw * F.tile && ROW.z > F.z0 && ROW.z < F.z0 + F.th * F.tile);
  assert.deepEqual(shoreSetsFor(ROW.x, ROW.z), ['zephyr']);
  assert.deepEqual(setsFor(ROW.x, ROW.z), ['lake', 'south', 'zephyr']);
  assert.deepEqual(shoreSetsFor(11800, -875), ['south'], 'Off Ski Run: the south\'s piers only');
  assert.deepEqual(setsFor(1200, -1050), ['lake'], 'Emerald Bay: the lake\'s buildings only');
  assert.deepEqual(setsFor(11800, -875), ['lake', 'south'], 'Off Ski Run: no Zephyr boats');
});

test('the paddle-wheeler: a Zephyr Cove start runs her home row (the cove\'s pier, Emerald Bay and back); every other start South Lake\'s', () => {
  const rows = trafficOf(W, 'paddle');
  assert.equal(paddleRowFor(rows, 'zephyr-cove').id, 'paddle-zephyr');
  for (const k of ['bay', 'south-lake', 'tahoe-west', 'tahoe-city', undefined]) assert.equal(paddleRowFor(rows, k).id, 'paddle', `${k}`);
  const r = paddleRoute(paddleRowFor(rows, 'zephyr-cove'));
  const stop = r.find((p) => p.stop);
  assert.ok(segD(stop.at, ...PIER) < 45, 'her stop off the pier head');
  assert.ok(r.some((p) => Math.hypot(p.at[0] - 3500, p.at[1] + 2000) < 700), 'her turn off Emerald Bay\'s mouth');
  let len = 0; for (let i = 0; i < r.length; i++) { const a = r[i].at, b = r[(i + 1) % r.length].at; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  assert.ok(len > 18000 && len < 26000, `${len.toFixed(0)} m: the real cruise's run (about 45 min each way at 8 kn)`);
});

test('the buoy field: 71 balls off the beach in 3.6-10.5 m, clear of the pier, the paddle-wheeler\'s run and the start; the fleet\'s sloops on 20 of them', async () => {
  const balls = resolveMoorings(MOOR).filter((b) => b.field === 'zephyr-cove');
  assert.equal(balls.length, 71);
  const R = await regionDepth(levelOfBirth(W, 'zephyr-cove'));
  const route = paddleRoute(paddleRowFor(trafficOf(W, 'paddle'), 'zephyr-cove')).map((p) => p.at);
  for (const b of balls) {
    const d = R.depthAt(b.x, b.z); assert.ok(d >= 3.5 && d <= 11, `${b.id} in ${d.toFixed(1)} m`);
    assert.ok(segD([b.x, b.z], ...PIER) >= 30, `${b.id} off the pier`);
    assert.ok(Math.hypot(b.x - ROW.x, b.z - ROW.z) >= 240, `${b.id} off the start`);
    for (let i = 0; i + 1 < route.length; i++) if (Math.hypot(route[i][0] - 12900, route[i][1] + 5950) < 900 || Math.hypot(route[i + 1][0] - 12900, route[i + 1][1] + 5950) < 900)
      assert.ok(segD([b.x, b.z], route[i], route[i + 1]) >= 40, `${b.id} off her run`);
  }
  const rows = ANCHORED_BOATS.filter((r) => r.anchorage === 'Zephyr Cove moorings');
  assert.equal(rows.length, 20);
  const AB = createAnchoredBoats(rows, { depthAt: () => 9, balls: createMarkBodies(balls).bodies });
  assert.equal(AB.boats.length, 20, 'each on its ball');
});

test('the cove\'s shore file: the pier on pilings with the landing\'s head, the beach\'s umbrellas, canopies, towels and kayaks on the sand', () => {
  const S = decodeShore(gunzipSync(readFileSync(new URL(`../assets/towns/${SHORE_SETS.zephyr.file}`, import.meta.url))));
  assert.equal(S.meshes.length, 3, 'box, pile, roof');
  const at = (k) => { const m = S.meshes[k], out = []; for (let i = m.first; i < m.first + m.count; i++) out.push({ x: S.mats[i * 12 + 9], y: S.mats[i * 12 + 10], z: S.mats[i * 12 + 11] }); return out; };
  const piles = at(MESH.pile), boxes = at(MESH.box), roofs = at(MESH.roof);
  for (const p of [...piles, ...boxes, ...roofs]) assert.ok(inArea(SHORE_SETS.zephyr.area, p.x, p.z), 'inside the area');
  assert.ok(piles.filter((p) => segD([p.x, p.z], ...PIER) < 6).length > 40, 'the pier\'s pilings');
  assert.ok(roofs.length > 150 && roofs.length < 400, `${roofs.length} umbrellas and canopies`);
  assert.ok(boxes.filter((b) => b.y < 3).length > 300, 'towels and kayaks on the sand');
});

test('the power boats on the buoys: a set of their own (last in the table), on the field\'s free balls, bow to the afternoon wind', async () => {
  const { SETS, decodeBuildings, KIND } = await import('../towns/buildings.js');
  assert.equal(Object.keys(SETS).at(-1), 'zephyr', 'last: every other set keeps its place in the page\'s list');
  const D = decodeBuildings(gunzipSync(readFileSync(new URL(`../assets/towns/${SETS.zephyr.file}`, import.meta.url))));
  const hulls = Array.from({ length: D.count }, (_, i) => D.rec(i)).filter((r) => r.kind === KIND.hull);
  const balls = resolveMoorings(MOOR).filter((b) => b.field === 'zephyr-cove'), taken = new Set(ANCHORED_BOATS.map((r) => r.ball).filter(Boolean));
  assert.ok(hulls.length >= 30 && hulls.length <= balls.length - taken.size, `${hulls.length} power boats`);
  for (const h of hulls) {
    const b = balls.filter((q) => !taken.has(q.id)).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0];
    const d = Math.hypot(b.x - h.x, b.z - h.z); assert.ok(d > 5 && d < 9, `a hull ${d.toFixed(1)} m from its ball`);
  }
});

test('a Zephyr Cove start meets the paddle-wheeler lying at her pier; she casts off within her 5 minute stop and runs her route', () => {
  const row = paddleRowFor(trafficOf(W, 'paddle'), 'zephyr-cove');
  const S = createPaddleWheeler({ route: paddleRoute(row), hour: 13, seed: 1, birth: { x: ROW.x, z: ROW.z, headingDeg: 95, look: ROW.look }, birthAt: row.birthAt, K: paddleRunFor(row), depthAt: () => 20 });
  assert.equal(S.boat.mode, 'stop'); assert.ok(segD([S.boat.x, S.boat.z], ...PIER) < 45, 'at the pier head');
  assert.ok(S.boat.stopLeft > 200 && S.boat.stopLeft <= 300, `${S.boat.stopLeft} s left at the pier`);
  for (let i = 0; i < 400 * 10; i++) S.post(0.1, null);
  assert.equal(S.boat.mode, 'run'); assert.ok(S.boat.v > 1, 'under way');
  // every other start: South Lake's row and its birth rule, unchanged
  const south = paddleRowFor(trafficOf(W, 'paddle'), 'south-lake');
  assert.equal(south.birthAt, undefined); assert.equal(paddleRunFor(south).stopS.pier, 90);
});
