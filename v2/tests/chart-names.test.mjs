// The chart's names and rows from the real modules (chartNames.js buildNames, MARK; ground.js SHEETS; sheetData.js PATCH_BAKE;
// riversData.js; ground.js smoothShelf): a point's name sits beside its mark, a new kind of point needs no code edit, every row's file
// exists, the rivers and marshes lie on the chart, and the sheets' paint smooths the lake grid's filled shelf only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildNames, markSpots, MARK, labelled } from '../ui/chart/chartNames.js';
import { NAMES, buildPois, layoutLabels, START_NEAR, START_TIERS } from '../ui/chart/chartModel.js';
import { SHEETS, EXTENT, smoothShelf, SHELF } from '../ui/chart/ground.js';
import { PATCH_BAKE } from '../ui/chart/sheetData.js';
import { RIVER_BAKE } from '../ui/chart/riversData.js';
import { decodeRivers, drawRivers, RIVER } from '../ui/chart/rivers.js';

const asset = (name) => fileURLToPath(new URL(`../assets/chart/${name}`, import.meta.url));
const PIN = { H: 22, R: 7.2 };

test('a point\'s name sits beside its mark: every spot round it within its gap (an anchorage\'s 6 px glyph: within 17 px)', () => {
  for (const kind of Object.keys(MARK).filter((k) => MARK[k].ink)) {
    const m = MARK[kind], s = markSpots(kind), all = [[s.dx, s.dy], ...(s.altPx ?? []).map(([dx, dy]) => [dx, dy])];
    for (const [dx, dy] of all) assert.ok(Math.max(Math.abs(dx), Math.abs(dy)) <= m.r + m.gap + (m.vy ?? 0), `${kind}: spot ${dx}, ${dy}`);
  }
  const an = buildNames({ rows: buildPois({ anchorages: [{ x: 100, z: 200, name: 'Cove' }] }), mpp: 3, pin: PIN, startFs: 14 })[NAMES.length];
  assert.equal(an.text, 'Cove'); assert.equal(an.kind, 'water'); assert.equal(an.dx, 11);
  assert.ok(Math.max(...an.altPx.map(([dx, dy]) => Math.hypot(dx, dy))) < 18, 'no spot far off the anchor (the old ring reached 45 px)');
});

test('the names from the rows: a start\'s name off its pin, a place with one of the names keeps that name, notes and the deepest point', () => {
  const places = [{ id: 'vik', name: 'Vikingsholm', x: -549, z: 217 }, { id: 'p', name: 'Pier', x: 9, z: 9 }];
  const rows = buildPois({ birthplaces: [{ id: 'a', name: 'Off Ski Run', x: 500, z: 500 }], places }, { mode: 'entrance' });
  const ns = buildNames({ rows, mpp: 3, entrance: true, pin: PIN, startFs: 14, notes: [{ id: 's1', text: 'Seen here', x: 1, z: 2 }], deepest: true });
  const st = ns.find((n) => n.id === 'n-bp-a');
  assert.ok(st.must && st.cls === 'A' && st.short === 'Ski Run' && st.altPx.length > 10, 'a start: class A at the entrance, its short name, its spots');
  assert.equal(ns.filter((n) => n.text === 'Vikingsholm').length, 1, 'the place keeps the chart\'s own name, not a second one');
  assert.deepEqual([...labelled(rows, NAMES)], [['pl-vik', 'n-vikingsholm']]);
  assert.ok(ns.find((n) => n.id === 'n-pl-p').dx === MARK.place.r + MARK.place.gap, 'another place beside its mark');
  assert.ok(ns.some((n) => n.id === 'n-s1' && n.note) && ns.some((n) => n.id === 'n-deepest'));
  const named = buildNames({ rows: buildPois({ birthplaces: [{ id: 'v', name: 'Vikingsholm', x: -549, z: 217 }] }), mpp: 3, pin: PIN, startFs: 14 });
  assert.ok(!named.some((n) => n.id === 'n-vikingsholm'), 'a start of that name: the pin\'s label alone');
});

test('every sheet\'s and every resort patch\'s row names its file, and the file is there', () => {
  for (const S of Object.values(SHEETS)) assert.ok(S.asset && existsSync(asset(S.asset)), `sheet ${S.id}: ${S.asset}`);
  assert.ok(Object.keys(PATCH_BAKE).length >= 6);
  for (const [id, P] of Object.entries(PATCH_BAKE)) assert.ok(P.asset && existsSync(asset(P.asset)), `patch ${id}: ${P.asset}`);
});

test('the rivers and marshes: the Upper Truckee and its marsh at South Lake Tahoe, every line on the chart, drawn by zoom', () => {
  const rv = decodeRivers(RIVER_BAKE), E = EXTENT.box;
  assert.match(RIVER_BAKE.source, /National Hydrography Dataset/);
  for (const l of [...rv.lines, ...rv.marshes]) assert.ok(l.box.x0 >= E.x0 && l.box.x1 <= E.x1 && l.box.z0 >= E.z0 && l.box.z1 <= E.z1, 'inside the extent');
  const marsh = rv.marshes.find((m) => m.box.x0 < 9500 && m.box.x1 > 9500 && m.box.z0 < 1500 && m.box.z1 > 1500);
  assert.ok(marsh && (marsh.box.x1 - marsh.box.x0) > 800, 'the Truckee Marsh west of South Lake Tahoe');
  assert.ok(rv.lines.some((l) => l.river && l.box.x1 > 9000 && l.box.x0 < 11000 && l.box.z1 > 2000), 'the Upper Truckee River through it');
  let strokes = 0, fills = 0;
  const g = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {}, fill() { fills++; }, stroke() { strokes++; } };
  const view = (mpp) => ({ mpp, toWorld: (px, py) => [9000 + (px - 400) * mpp, 1500 + (py - 300) * mpp],
    toPx: (x, z, o) => { o[0] = 400 + (x - 9000) / mpp; o[1] = 300 + (z - 1500) / mpp; return o; } });
  assert.equal(drawRivers(g, view(RIVER.riverMpp + 1), rv, { w: 800, h: 600 }), 0, 'nothing past the rivers\' zoom');
  const far = drawRivers(g, view(RIVER.creekMpp + 1), rv, { w: 800, h: 600 }), near = drawRivers(g, view(RIVER.creekMpp - 1), rv, { w: 800, h: 600 });
  assert.ok(far > 0 && near > far, `the creeks join closer in (${far} → ${near})`);
  assert.ok(strokes > 0 && fills > 0);
});

test('the sheets\' paint smooths the lake grid\'s filled shelf: the fans go, the shore, the deep bed and the finer levels stay', () => {
  // a shelf 4 to 10 m deep with fans of 1.5 m every 60 m across it (the survey's gap filled by triangles); land past x 0; deep past z 2000
  const bed = (x, z) => (x > 0 ? 10 : z > 2000 ? -200 : -4 - (z / 2000) * 6 + (Math.floor(Math.atan2(z, x - 500) * 30) % 2) * 1.5);
  const all = smoothShelf(bed, () => true), none = smoothShelf(bed, () => false);
  const row = (f) => Array.from({ length: 40 }, (_, i) => f(-2000 + i * 25, 600));
  const spread = (a) => Math.max(...a.map((v, i) => (i ? Math.abs(v - a[i - 1]) : 0)));
  assert.ok(spread(row(bed)) >= 1.4 && spread(row(all)) < 0.5, `the fans' steps ${spread(row(bed)).toFixed(2)} → ${spread(row(all)).toFixed(2)} m`);
  assert.deepEqual(row(none), row(bed), 'a finer level\'s bed is its own');
  assert.equal(all(100, 600), 10, 'land stays land'); assert.equal(all(-1000, 3000), -200, `deeper than ${SHELF.fadeM} m: its own`);
  for (let x = -50; x < 0; x += 5) assert.ok(all(x, 600) < 0, 'water at the shore stays water');
});

// a start's name in a narrow cove: no spot reads within 3 times its reach, only past the ridge (5 times): it takes that spot and carries
// a leader to its pin; a name that reads at its pin has none
test('a start\'s name set past a narrow cove\'s ridge carries a leader to its pin; one at its pin does not', () => {
  const toPx = (x, z, o) => { o[0] = x; o[1] = z; return o; }, measure = (n) => ({ w: String(n.text).length * 8 * (n.scale ?? 1), h: 18 });
  const spots = [[13, 0, 'left'], [-13, 0, 'right'], [13 + 40, 0, 'left'], [13 + 60, 0, 'left']];
  const name = (id, x) => ({ id, text: 'Off Fannette', x, z: 200, cls: 'A', kind: 'water', must: true, near: START_NEAR, dx: 13, dy: 0, align: 'left', altPx: spots });
  const ridge = (l, b) => (l.id === 'n-cove' && b[0] - l.x < START_NEAR * START_TIERS.far[0][1] + 13 ? 1 : 9);   // the cove's spots: ink that never reads
  const lay = layoutLabels([name('n-cove', 100), name('n-open', 500)], toPx, measure, { w: 800, h: 400, mpp: 2, even: ridge, evenMin: 3 });
  const cove = lay.find((L) => L.id === 'n-cove'), open = lay.find((L) => L.id === 'n-open');
  assert.ok(cove.shown && cove.x - 100 > START_NEAR * START_TIERS.far[0][1], `the cove's name past the ridge (${cove.x - 100} px out)`);
  assert.equal(cove.lead, true, 'it carries a leader to its pin');
  assert.ok(open.shown && open.x - 500 <= START_NEAR && !open.lead, 'a name at its pin: no leader');
});
