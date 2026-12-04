// Sand Harbor (the east shore's start in place of Rubicon Point's; Lake Tahoe-Nevada State Park): the sand-harbor row's birthplace,
// its own 4 m level and photo (terrain/sandharbor: tools/terrain/build_tahoe.py --region sandharbor, tools/ground/build_naip.py
// --levels sandharbor, tools/v2-photo-tiles.mjs --region sandharbor), loaded only for that start, its look layers by the level's key
// (the forest's box, the rocks' box and shore band, the shore-break bake), its boulder piles (render/places/sandHarbor.js), its
// paddlers and put-ins, and an old saved `lake` landing here. Behaviour, not source text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { lonLatToWorld } from '../../src/sim/geo.js';
import { dayWind } from '../../src/sim/wind.js';
import { regionsOf, birthplaceRows } from '../sim/regions.js';
import { resolveStart, birthPose } from '../sim/birthplace.js';
import { levelOfRegion, levelKeyOfBirth, startRegionLevel } from '../terrain/region.js';
import { rocksFor, ROCKS } from '../terrain/rocks-rules.js';
import { shoreFile, SHORE_FILE } from '../render/shore.js';
import { forestRegion, regionSlots, REGION } from '../forest/lod.js';
import { setsFor } from '../towns/buildings.js';
import { sandHarborFor, sandHarborParts, boulderMesh } from '../render/places/sandHarbor.js';
import { BOULDERS, CLUSTER_IDS } from '../render/places/sandHarborBoulders.js';
import { regionDepth, checkRows, bakedDepth } from '../../tools/birthplace-check.mjs';
import { polyline } from '../../src/sim/kayaks/routes.js';
import { residentKayaks } from '../living/busyLake.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const json = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const ROW = regionsOf(W).find((r) => r.id === 'sand-harbor');
const PIN = birthplaceRows(W).find((b) => b.id === 'sand-harbor');
const LV = levelOfRegion(W, 'sand-harbor');
const R = await regionDepth(LV);
const full = json('terrain/sandharbor/sandharbor.json'), lake = json('terrain/tahoe.json');
const bearing = (x0, z0, x1, z1) => ((Math.atan2(x1 - x0, -(z1 - z0)) * 180) / Math.PI + 360) % 360;
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

test('the row: Sand Harbor off the main bay, its own region and level; an old saved or flagged `lake` (Rubicon Point) starts here', () => {
  assert.equal(PIN.name, 'Sand Harbor'); assert.equal(PIN.region, 'sand-harbor');
  // off Sand Point's west face (a keel-safe start, its own minDepthM), 60-170 m off its nearest piled blocks (its stand-off: the opening sails along the shore from it); its look and its opening shot on
  // that pile (the stage on the spit, 39.19761 N, 119.93297 W, behind it): the stacked granite running into the water, pines on top
  const [sx, sz] = lonLatToWorld(-119.93297, 39.19761);
  const west = CLUSTER_IDS.indexOf('point-west'), pile = BOULDERS.filter((b) => b[6] === west && b[1] + 0.6 * b[3] > 0);
  const d = Math.min(...pile.map((b) => Math.hypot(PIN.x - b[0], PIN.z - b[2])));
  assert.ok(d >= 60 && d <= 170, `${d.toFixed(0)} m off the pile`);
  assert.ok(Math.hypot(PIN.look[0] - sx, PIN.look[1] - sz) < 200, 'the hero: Sand Point (its piles and pines, the spit behind)');
  const S = PIN.camShot;
  assert.ok(S && Math.hypot(S.at[0] - PIN.look[0], S.at[2] - PIN.look[1]) < 20, 'the opening shot on the hero');
  assert.ok(S.side > 0 && S.back > S.side * 2, 'she sits to one side of the shot, the pile in its left and centre');
  assert.ok(S.fov >= 18 && S.fov <= 40 && S.up >= 2 && S.up <= 15, 'a long lens from over the water');
  assert.ok(PIN.camHoldS >= 20, 'the opening glance held while she reaches toward the beach');
  assert.ok(Math.hypot(PIN.x - ROW.centre[0], PIN.z - ROW.centre[1]) < ROW.radiusM, 'inside its region\'s circle');
  assert.deepEqual({ ...ROW.level }, { dir: 'sandharbor', full: 'sandharbor.json', phone: 'sandharbor-phone.json', photo: 'photo/manifest.json' });
  assert.equal(resolveStart({ waters: W, settings: { get: (k) => (k === 'birthplace' ? 'lake' : null) } }).id, 'sand-harbor');
  assert.equal(resolveStart({ waters: W, flags: { birth: 'lake' } }).id, 'sand-harbor');
});

test('the start: open water off the main bay\'s flat, clear of the shore; the depth check passes; the opening view toward the point and the beach', () => {
  const row = checkRows(W, bakedDepth(), { 'sand-harbor': R }).find((r) => r.id === 'sand-harbor');
  assert.equal(row.ok, true, row.fail.join('; '));
  assert.equal(row.ground, 'sand-harbor');
  assert.ok(PIN.minDepthM >= 4 && row.depth >= PIN.minDepthM, `${row.depth} m (its keel-safe floor ${PIN.minDepthM} m; never under 4)`);
  assert.ok(PIN.minClearM >= 40 && row.minClear >= PIN.minClearM, `clear ${row.minClear} m (its own floor ${PIN.minClearM} m; never under 40: the postcard's start over the flat, off Sand Point's piles)`);
  const toLook = bearing(PIN.x, PIN.z, PIN.look[0], PIN.look[1]);
  for (const hour of [13, 16]) {
    const p = birthPose(PIN, { windDeg: dayWind(hour, { seed: 1 }).dirDeg, depthAt: R.depthAt });
    assert.equal(p.blocked, false, `${hour} h`);
    assert.ok(p.camShot === PIN.camShot || Math.abs(wrap180(p.headingDeg + p.camYawDeg - toLook)) <= 35, `${hour} h: the view toward the point (heading ${p.headingDeg.toFixed(0)}, the point at ${toLook.toFixed(0)})`);   // the row's shot frames it whatever her heading
  }
});

test('the level: the lake-wide frame and codes, its box round the harbour, small files; its photo flown in July\'s season', () => {
  for (const M of [full, json('terrain/sandharbor/sandharbor-phone.json')]) {
    assert.equal(M.proj, lake.proj); assert.equal(M.y0, lake.y0);
    assert.deepEqual(M.height, lake.height); assert.deepEqual(M.box, { x0: 12996, z0: -28400, x1: 15596, z1: -25800 });
  }
  assert.ok(PIN.x > full.box.x0 + 300 && PIN.x < full.box.x1 - 300 && PIN.z > full.box.z0 + 300 && PIN.z < full.box.z1 - 300);
  const bytes = full.levels.reduce((s, L) => s + statSync(resolve(ROOT, 'terrain/sandharbor', L.height)).size + statSync(resolve(ROOT, 'terrain/sandharbor', L.distance)).size, 0);
  assert.ok(bytes > 0.05e6 && bytes < 0.5e6, `${bytes} B`);
  const photo = json('terrain/sandharbor/photo/manifest.json');
  assert.ok(photo.grade.share.forest > 0.3, `the photo's forest class: ${photo.grade.share.forest.toFixed(2)} (the June flight's conifers re-fitted)`);
  // the main beach shelves gently (waist-deep 50 m out in the photos), not the lake's 1:6
  // from the beach's middle (OSM 39.19557 N, 119.93036 W) out into its bay, toward the south-west: under 6 m there and no steeper than
  // 1:12 over the next 60 m (the lake's 1:6 fill gave 10 m)
  const [bx, bz] = lonLatToWorld(-119.93036, 39.19557), d0 = R.depthAt(bx, bz), d60 = R.depthAt(bx - 0.6 * 60, bz + 0.8 * 60);
  assert.ok(d0 > 0 && d0 < 6 && (d60 - d0) / 60 <= 1 / 12, `the beach's shallows: ${d0.toFixed(1)} m, then ${d60.toFixed(1)} m 60 m out`);
});

test('region loading: only the Sand Harbor start loads its level and its look; the approved starts load nothing new', () => {
  assert.equal(levelKeyOfBirth(W, 'sand-harbor'), 'sand-harbor');
  assert.deepEqual(startRegionLevel({ waters: W, birth: { id: 'sand-harbor', source: 'saved' } }), LV);
  assert.equal(startRegionLevel({ waters: W, birth: { id: 'sand-harbor', source: 'saved' }, race: true }), null, 'Regatta: its own start in the bay');
  assert.deepEqual({ ...rocksFor('sand-harbor').box }, { x0: 13000, z0: -28400, x1: 15600, z1: -25800 });
  assert.match(String(shoreFile('sand-harbor')), /shore-sandharbor\.vsf\.gz$/);
  const F = forestRegion('sand-harbor');
  assert.ok(regionSlots(F) <= regionSlots(REGION), 'no more slots than the bay\'s (the same buffers)');
  assert.ok(F.cell < REGION.cell && F.keepK > 1, 'a finer, denser stand (its hills stand inside the cards\' near range)');
  assert.ok(PIN.x > F.x0 && PIN.z > F.z0 && PIN.z < F.z0 + F.th * F.tile, 'the start inside its forest');
  assert.ok(['lake', 'north'].every((s) => setsFor(PIN.x, PIN.z).includes(s)), 'the north buildings with the lake\'s (the visitor centre, the restrooms)');
  for (const id of ['fannette', 'narrows', 'ski-run', 'harbour']) {
    const key = levelKeyOfBirth(W, id);
    assert.notEqual(key, 'sand-harbor');
    assert.equal(sandHarborFor(key), null, `${id}: no boulders fetched`);
    if (key === 'bay') { assert.deepEqual(rocksFor(key).box, ROCKS.box); assert.equal(shoreFile(key), SHORE_FILE); assert.equal(rocksFor(key).shore, ROCKS.shore); }
  }
});

test('the boulders: a fresh placement on the shipped level; each on the shore or in the shallows, round the point, the coves and the islet; cheap', () => {
  execFileSync(process.execPath, [resolve(ROOT, 'tools/v2-sandharbor-boulders.mjs'), '--check'], { stdio: 'pipe' });
  assert.ok(BOULDERS.length >= 100 && BOULDERS.length <= 480, `${BOULDERS.length} boulders`);
  const [sx, sz] = lonLatToWorld(-119.93297, 39.19761);
  for (const [x, y, z, r] of BOULDERS) {
    assert.ok(r >= 0.6 && r <= 7.0, `r ${r}`);
    assert.ok(Math.hypot(x - sx, z - sz) < 900, `(${x}, ${z}) near the harbour`);
    assert.ok(y + 0.6 * r > -4.5, `(${x}, ${z}): its top within 4.5 m of the surface (a block seen through the clear water, darker with depth)`);
    assert.ok(Math.hypot(x - PIN.x, z - PIN.z) > 40, 'none at the start (its clear-water floor)');
  }
  const { parts, stats } = sandHarborParts();
  assert.ok(stats.triangles < 40000, `${stats.triangles} triangles`);
  for (const p of parts) { assert.equal(p.pos.length, p.nrm.length); assert.ok(p.idx.every((i) => i < p.pos.length / 3)); }
  // a boulder's faces wind counter-clockwise from outside and its corner normals point out from its centre (smooth-shaded)
  const m = boulderMesh(BOULDERS[0]), [bx, by, bz] = BOULDERS[0], P = (i) => [m.pos[3 * i] - bx, m.pos[3 * i + 1] - by, m.pos[3 * i + 2] - bz];
  for (let k = 0; k < m.idx.length; k += 3) {
    const A = P(m.idx[k]), B = P(m.idx[k + 1]), C = P(m.idx[k + 2]), u = B.map((v, q) => v - A[q]), w = C.map((v, q) => v - A[q]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], c = A.map((v, q) => (v + B[q] + C[q]) / 3);
    assert.ok(n[0] * c[0] + n[1] * c[1] + n[2] * c[2] > 0, `face ${k / 3} outward`);
  }
  for (let i = 0; i < m.pos.length / 3; i++) { const p = P(i); assert.ok(p[0] * m.nrm[3 * i] + p[1] * m.nrm[3 * i + 1] + p[2] * m.nrm[3 * i + 2] > 0, `corner ${i}'s normal outward`); }
});

test('the opening pile: a heap stacked over the water on Sand Point\'s west face, a sparse stand of pines over it', async () => {
  const west = CLUSTER_IDS.indexOf('point-west'), S = PIN.camShot.at;
  const heap = BOULDERS.filter((b) => b[6] === west && Math.hypot(b[0] - S[0], b[2] - S[2]) < 25);
  const top = Math.max(...heap.map((b) => b[1] + 0.6 * b[3]));
  assert.ok(heap.length >= 20 && top >= 5 && top <= 12, `${heap.length} blocks, the heap's top ${top.toFixed(1)} m over the lake`);
  // every lifted block rests on one under it (none hangs in the air): another block's centre within its radius, lower
  for (const b of heap) if (b[1] - 0.4 * b[3] > 2.5) assert.ok(BOULDERS.some((o) => o !== b && o[1] < b[1] && Math.hypot(o[0] - b[0], o[2] - b[2]) < Math.max(o[3], b[3])), `(${b[0]}, ${b[2]}) rests on a block`);
  // the stand over it: the region's clearing keeps under two thirds of the trees a closed stand would hold there
  const { scatterSlot } = await import('../forest/scatter.js');
  const F = forestRegion('sand-harbor'), ctx = { field: { height: () => 6 }, cover: () => [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], S: { snowLine: 3000, fullM: 100, aspectM: 0, maxSlope: 1 }, treeline: 3200, y0: 1897 };
  const count = (R) => { let n = 0; const [ox, oz, or] = F.open[0], i0 = Math.floor((ox - or - R.x0) / R.cell), j0 = Math.floor((oz - or - R.z0) / R.cell), m = Math.ceil(2 * or / R.cell);
    for (let i = i0; i <= i0 + m; i++) for (let j = j0; j <= j0 + m; j++) { const t = scatterSlot(i, j, ctx, R); if (t.valid && !t.shrub && Math.hypot(t.x - ox, t.z - oz) < 0.6 * or) n++; } return n; };   // (trees: the understory's shrubs fill the clearing's empty slots)
  const open = count(F), closed = count({ ...F, open: null });
  assert.ok(closed > 10 && open > 0 && open < 0.67 * closed, `${open} trees of a closed stand's ${closed}`);
});

test('the paddlers: kayak pairs round the point, among the north coves and off the main beach, SUPs off the beach and in Divers Cove, two put-ins; on water on the level; only for its start', () => {
  assert.deepEqual(ROW.kayaks.map((k) => k.id), ['kayak-sand-point', 'kayak-sand-coves', 'kayak-sand-beach']);
  assert.ok(ROW.kayaks.filter((k) => k.mate).length >= 2, 'mostly pairs');
  for (const k of [...ROW.kayaks, ...ROW.sups]) {
    const p = polyline(k.lane, true);
    const minD = k.board ? 0.6 : 1.0;   // a paddleboard stands in knee-deep water off the sand, a kayak in a metre or more
    for (let s = 0; s < p.length; s += 5) { const q = p.at(s); assert.ok(R.depthAt(q.x, q.z) >= minD && -R.shoreAt(q.x, q.z) >= 10, `${k.id}: (${q.x.toFixed(0)}, ${q.z.toFixed(0)}) ${R.depthAt(q.x, q.z).toFixed(1)} m deep`); }
  }
  // one pair paddles along the point's west face within 150 m of the start: kayakers in the first view, by the pile
  const near = ROW.kayaks.find((k) => k.id === 'kayak-sand-point');
  assert.ok(Math.min(...near.lane.map(([x, z]) => Math.hypot(x - PIN.x, z - PIN.z))) < 150);
  assert.deepEqual(ROW.launchSpots.map((s) => s.id), ['sand-harbor-ramp', 'sand-harbor-beach']);
  const live = residentKayaks(regionsOf(W), birthplaceRows(W), { seed: 1, hour: 13, polyline, loaded: 'sand-harbor' }).filter((s) => s.region === 'sand-harbor');
  assert.equal(live.length, 6, 'three pairs');
  assert.equal(residentKayaks(regionsOf(W), birthplaceRows(W), { seed: 1, hour: 13, polyline, loaded: 'bay' }).filter((s) => s.region === 'sand-harbor').length, 0, 'none on a bay start');
});

test('its Cruise round: Sand Harbor and the east shore coves, the start\'s own', () => {
  const r = W.rounds.sandHarbor;
  assert.deepEqual(r.births, ['sand-harbor']);
  assert.ok(r.stops.length >= 4);
  assert.deepEqual(W.rounds.rubicon.births, [], 'Rubicon Point\'s round stays, with no start of its own');
});
