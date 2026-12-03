// The whole lake's north shore: two starts (Off Tahoe City, Off Incline Village), each on its own 4 m level fetched only for its start,
// with its breakers, rocks, rule forest and the north buildings set (loaded only there); the chart's extent holds them; Emerald Bay
// keeps two starts (a saved Vikingsholm starts Off Fannette); every region rounds two starts at most.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { birthplaceRows, regionsOf } from '../sim/regions.js';
import { levelOfBirth, levelKeyOfBirth, levelFiles } from '../terrain/region.js';
import { chooseBirthplace, listBirthplaces } from '../sim/birthplace.js';
import { setsFor } from '../towns/buildings.js';
import { forestRegion, regionSlots, REGION } from '../forest/lod.js';
import { rocksFor } from '../terrain/rocks-rules.js';
import { shoreFile, SHORE_FILES } from '../render/shore.js';
import { EXTENT } from '../ui/chart/ground.js';
import { checkRows, bakedDepth, regionDepths } from '../../tools/birthplace-check.mjs';

const terrain = new URL('../../terrain/', import.meta.url);
const readJson = (f) => JSON.parse(readFileSync(new URL(f, terrain), 'utf8'));
// Off Incline Village gave its start to Zephyr Cove (the east shore): Incline Village keeps its row, its level, its scenery and its chart sheet
const NORTH = { 'tahoe-city': 'tahoe-city' };

test('the north starts: their rows, regions and levels; the checks pass; two starts a region at most', async () => {
  const rows = birthplaceRows(W), by = Object.fromEntries(rows.map((r) => [r.id, r]));
  for (const [id, region] of Object.entries(NORTH)) {
    assert.equal(by[id]?.region, region, `${id} in ${region}`);
    assert.equal(levelKeyOfBirth(W, id), region, `${id} starts on its own level`);
    const b = by[id], B = EXTENT.box;
    assert.ok(b.x > B.x0 && b.x < B.x1 && b.z > B.z0 && b.z < B.z1, `${id} on the chart`);
    assert.ok(b.z < -20000, `${id} on the north shore`);
  }
  for (const r of regionsOf(W)) assert.ok((r.birthplaces ?? []).length <= 2, `${r.id}: ${r.birthplaces?.length} starts`);
  assert.deepEqual(rows.filter((r) => r.region === 'emerald-bay').map((r) => r.id), ['fannette', 'narrows']);
  const checks = checkRows(W, bakedDepth(), await regionDepths());
  for (const c of checks.filter((q) => NORTH[q.id])) assert.ok(c.ok, `${c.id}: ${c.fail.join('; ')}`);
  assert.equal(chooseBirthplace(listBirthplaces(W), 'vikingsholm').id, 'fannette', 'a saved Vikingsholm starts Off Fannette');
});

test('the north levels: in the lake-wide frame, their files small, their photo tiles present; only their starts fetch them', () => {
  const budget = { 'tahoe-city': 760e3, 'incline-village': 960e3 };   // measured 701 kB and 914 kB (2026-12-02)   // bytes: every file of both sets (grids, manifests, photo)
  for (const [id, region] of Object.entries(NORTH)) {
    const L = levelOfBirth(W, id), files = levelFiles(L, readJson);
    const bytes = files.reduce((s, f) => s + statSync(new URL(f, terrain)).size, 0);
    assert.ok(bytes < budget[region], `${region}: ${bytes} B`);
    const M = readJson(`${L.dir}/${L.full}`);
    assert.equal(M.y0, readJson('tahoe.json').y0, 'the lake\'s surface');
    assert.equal(M.levels[0].step, 4);
    for (const b of birthplaceRows(W).filter((q) => !NORTH[q.id])) assert.notEqual(levelOfBirth(W, b.id)?.id, region, `${b.id} never fetches ${region}`);
  }
});

test('the north starts\' life: breakers, rocks and a rule forest round each; the north buildings only there', () => {
  for (const region of Object.values(NORTH)) {
    assert.ok(SHORE_FILES[region] && shoreFile(region) !== shoreFile('bay'), `${region}: its own breakers`);
    assert.ok(statSync(shoreFile(region)).size < 400e3, `${region}: its breakers' file`);
    assert.notEqual(rocksFor(region).key, 'bay', `${region}: rocks over its box`);
    const F = forestRegion(region);
    assert.notEqual(F, REGION, `${region}: a forest round it`);
    assert.ok(regionSlots(F) === regionSlots(REGION) || regionSlots(F) <= regionSlots(forestRegion('south-lake')), 'the bay\'s slot count, or the south\'s finer cells at most (Tahoe City\'s town under tall pines)');
    const b = birthplaceRows(W).find((q) => q.region === region);
    assert.ok(b.x > F.x0 && b.x < F.x0 + F.tw * F.tile && b.z > F.z0 && b.z < F.z0 + F.th * F.tile, `${region}: the start inside its forest`);
    assert.deepEqual(setsFor(b.x, b.z).slice(0, 3), ['lake', 'north', 'towers'], `${region}: the north buildings with the lake's (and the towers' small set)`);
  }
  // (Sand Harbor's start, on the east shore inside the north set's box, loads them too: v2/tests/sand-harbor.test.mjs)
  for (const b of birthplaceRows(W).filter((q) => !NORTH[q.id] && q.id !== 'sand-harbor')) assert.ok(!setsFor(b.x, b.z).includes('north'), `${b.id}: no north buildings`);
});

test('the chart\'s north: the north sheet covers the lake past the overview\'s, fetched only when the view reaches it or a start is there; the two detail sheets', async () => {
  const { SHEETS } = await import('../ui/chart/ground.js');
  const { sheetWanted } = await import('../ui/chart/chartModel.js');
  const { SHEET_BAKE } = await import('../ui/chart/sheetData.js');
  const N = SHEETS.north, B = EXTENT.box;
  assert.ok(N.box.x0 <= B.x0 && N.box.x1 >= B.x1 && N.box.z0 <= B.z0 && N.box.z1 >= SHEETS.lake.box.z0, 'the north sheet meets the lake sheet and covers the extent\'s north');
  assert.equal(SHEET_BAKE.north.soundings.length, 0, 'no soundings on the overview\'s scale');
  assert.equal(sheetWanted(N, { cx: 5000, cz: -1000, mpp: 17 }, { w: 1280, h: 720, lit: { x: 210, z: 50 } }), false, 'not for the south\'s first view');
  assert.equal(sheetWanted(N, { cx: 5000, cz: -1000, mpp: 17 }, { w: 1280, h: 720, lit: { x: -2400, z: -23500 } }), true, 'a north start');
  assert.equal(sheetWanted(N, { cx: 4000, cz: -13650, mpp: 60 }, { w: 1280, h: 720 }), true, 'a zoom out to the whole lake');
  assert.ok(SHEETS.incline?.lazy, 'Incline Village\'s detail sheet kept');
  for (const [id, b] of [['tahoecity', 'tahoe-city']]) {
    const S = SHEETS[id], r = birthplaceRows(W).find((q) => q.id === b);
    assert.ok(S.lazy && S.mpp === 6.25 && r.x > S.box.x0 && r.x < S.box.x1 && r.z > S.box.z0 && r.z < S.box.z1, `${id}: the start's detail sheet`);
    assert.ok(SHEET_BAKE[id].soundings.length > 20, `${id}: its soundings`);
  }
  for (const id of ['north', 'tahoecity', 'incline']) for (const p of Object.keys(SHEET_BAKE[id]).filter((k) => SHEET_BAKE[id][k]?.bytes)) assert.ok(SHEET_BAKE[id][p].bytes < 120e3, `${id} ${p}: ${SHEET_BAKE[id][p].bytes} B`);
});

test('one half of the lake on a phone (src/core/features.js lakeHalf): a phone holds its start\'s half, a tablet or a desktop both', async () => {
  const { createFeatures } = await import('../../src/core/features.js');
  const { profileOf, readFacts, forcedOf } = await import('../../src/core/profile.js');
  const { DEVICES } = await import('../../tests/helpers/devices.mjs');
  const tier = (dev) => { const win = { ...DEVICES[dev], location: { search: '' } }; return createFeatures({ profile: { get: () => profileOf(readFacts(win), forcedOf(''), { gpu: 1 }), on: () => () => {} }, doc: null }).configure({ headless: false, flags: {} }).feature('lakeHalf').tier; };
  assert.equal(tier('desktop'), 'both');
  assert.equal(tier('iphoneTurned'), 'one');
});
