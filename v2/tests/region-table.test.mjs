// The region table (refactor round 3 C5, v2/sim/regions.js): every reader's output equals the separate tables it replaced, digit
// for digit (fixtures/regions-before.json: busyLake.js REGIONS, kayakLaunch.js LAUNCH_SPOTS, places.js CUPS and cupAt on a 50 m
// grid, the chart's NAMES and the birthplaces, written from main at cd963ce3 before the merge into one table).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REGIONS } from '../living/busyLake.js';
import { LAUNCH_SPOTS } from '../living/kayakLaunch.js';
import { CUPS, cupAt, listCups } from '../sim/racePlaces.js';
import { NAMES, LAKE_NAME } from '../ui/chart/chartModel.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const BEFORE = JSON.parse(readFileSync(new URL('./fixtures/regions-before.json', import.meta.url), 'utf8'));
const plain = (v) => JSON.parse(JSON.stringify(v));
// the rows added since the merge into one table (South Lake, Phase A: its row, its pin, its chart names, its level; the harbour's slip,
// docking phase 1: birthplace.test.mjs), taken out so the
// old rows still read digit for digit; the added rows have their own test (region-level.test.mjs)
// the whole lake (2026-12-02): the north shore's two rows (Tahoe City, Incline Village), their pins and names, the west and east shores' names
const ADDED = { regions: ['south-lake', 'zephyr-cove', 'tahoe-city', 'incline-village', 'sand-harbor'], birthplaces: ['ski-run', 'harbour', 'zephyr-cove', 'tahoe-city', 'incline', 'sand-harbor'],
  names: ['n-fallen-leaf', 'n-cascade-lake', 'n-south-lake', 'n-ski-run', 'n-tahoe-keys', 'n-camp-richardson', 'n-rubicon', 'n-meeks-bay', 'n-sugar-pine', 'n-tahoma', 'n-homewood', 'n-sunnyside',
    'n-zephyr-cove', 'n-cave-rock', 'n-tahoe-city', 'n-lake-forest', 'n-dollar-point', 'n-carnelian-bay', 'n-tahoe-vista', 'n-incline', 'n-kings-beach',
    'n-crystal-bay', 'n-diamond-peak', 'n-sand-harbor', 'n-glenbrook', 'n-sand-harbor-park'] };
// the rows taken out since (two starts a region with the whole lake: Vikingsholm stays a name and an anchorage, its saved pick reads Off Fannette;
// Rubicon Point's start, its region kept with its scenery and life: its saved pick reads Sand Harbor)
const REMOVED = { birthplaces: ['vikingsholm', 'lake'] };
// the rows moved since (the open lake's start moved to Rubicon Point: its pin, its region's circle and level, one kayak lane, the lake boats near it;
// v2/tests/rubicon.test.mjs holds the new values; tessie and fannette became one pin: birthplace.test.mjs): compared without the moved parts, the rest digit for digit
const MOVED = { birthplaces: ['lake', 'tessie', 'fannette'], kayaks: ['kayak-lake-round'], boats: ['lake-north', 'lake-point', 'lake-rubicon'] };
const unmoved = (rows) => rows.map(({ level, ...r }) => (r.id !== 'tahoe-west' ? r : { ...r, centre: null, radiusM: null,
  kayaks: r.kayaks.filter((k) => !MOVED.kayaks.includes(k.id)), boats: r.boats.filter((b) => !MOVED.boats.includes(b.id)).map(({ prio, ...b }) => b) }));
const old = (rows) => plain(rows).filter((r) => !ADDED.regions.includes(r.id)).map((r) => (r.neighbours ? { ...r, neighbours: r.neighbours.filter((n) => !ADDED.regions.includes(n)) } : r));

test('region table: the busy lake, the launch spots, the cups and the birthplaces are the old tables', () => {
  assert.deepEqual(unmoved(old(REGIONS)), unmoved(BEFORE.REGIONS));
  assert.deepEqual(Object.fromEntries(Object.entries(plain(LAUNCH_SPOTS)).filter(([id]) => !ADDED.regions.includes(id))), BEFORE.LAUNCH_SPOTS);   // (South Lake's put-ins: south-paddlers.test.mjs)
  assert.deepEqual(plain(CUPS), BEFORE.CUPS);
  const keep = (b) => !ADDED.birthplaces.includes(b.id) && !MOVED.birthplaces.includes(b.id) && !REMOVED.birthplaces.includes(b.id);
  assert.deepEqual(plain(listBirthplaces(CURRENT_WATERS, { all: true })).filter(keep), BEFORE.birthplaces.filter(keep));
  assert.deepEqual(REGIONS.map((r) => r.id), ['emerald-bay', 'tahoe-west', 'south-lake', 'zephyr-cove', 'tahoe-city', 'incline-village', 'sand-harbor']);
  assert.deepEqual(listCups().map((c) => c.hunt.name), ['Chart the Bay', 'Chart the Mouth']);
});

test('region table: the chart names are the old ones (the regions\' names first) and cupAt is the old rule everywhere', () => {
  const byId = (a) => [...a].sort((p, q) => p.id.localeCompare(q.id));
  // the island's name gained a last spot (175 m north, when every other spot is taken: live-chart.test.mjs); the rest digit for digit
  const lastAlt = (n) => (n.id !== 'n-fannette' ? n : { ...n, alt: n.alt.filter(([x, z]) => !(x === 0 && z === -175)) });
  // the lake's name moved to the lake's middle with its own style (chartModel.js LAKE_NAME); its words, class and kind the old ones
  const was = BEFORE.NAMES.find((n) => n.id === 'n-tahoe');
  assert.deepEqual(plain(NAMES.find((n) => n.id === 'n-tahoe')), plain({ ...was, ...LAKE_NAME }));
  const lakeName = (n) => (n.id !== 'n-tahoe' ? n : was);
  const unranked = ({ place, ...n }) => n;   // each name now carries its place kind (chartNames.js RANK); the rest digit for digit
  assert.deepEqual(byId(plain(NAMES).filter((n) => !ADDED.names.includes(n.id)).map(unranked).map(lastAlt).map(lakeName)), byId(BEFORE.NAMES));
  const { x0, z0, step, rows, nan } = BEFORE.cupAt;
  rows.forEach((row, j) => { let s = ''; for (let i = 0; i < row.length; i++) { const c = cupAt(x0 + i * step, z0 + j * step); s += c === 'the-mouth' ? 'm' : c === 'emerald-bay' ? 'e' : '?'; } assert.equal(s, row, `z ${z0 + j * step}`); });
  assert.equal(cupAt(NaN, 0), nan);
});
