// The Chart dial at a glance (v2/ui/chart/chartGlance.js): the zoom keeps a shore and a landmark on the card at the four places a
// new player starts or sails to (Lakeside Marina, the open lake, Emerald Bay, Off Fannette); the place line names where she is;
// north-up by default.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GLANCE, glanceScale, placeLine, probeAround, chartUp } from '../ui/chart/chartGlance.js';
import { birthplaceRows } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const BPS = birthplaceRows(CURRENT_WATERS);
const pick = (name) => BPS.find((b) => b.name === name);
// a toy lake: land west of x = -500 and south of z = 900 (heights in m above the lake)
const toy = (x, z) => (x < -500 || z > 900 ? 5 : -30);

test('the probe: the nearest land on 24 bearings, the nearest landmark past hereM (the one she is at is not one)', () => {
  const p = probeAround(toy, 0, 0, [{ x: 50, z: 0 }, { x: 600, z: 0 }]);
  assert.ok(p.landM >= 480 && p.landM <= 540, `land ${p.landM}`);
  assert.equal(p.markM, 600);
  const open = probeAround(() => -100, 0, 0, []);
  assert.equal(open.landM, Infinity); assert.equal(open.markM, Infinity);
});

test('the zoom: the smallest fixed scale whose fit holds the land and a landmark; a step in waits for the margin', () => {
  assert.equal(glanceScale({ landM: 200, markM: 400 }).rimM, 1600);
  assert.equal(glanceScale({ landM: 200, markM: 1500 }).rimM, 3200);
  assert.equal(glanceScale({ landM: 3000, markM: 3600 }).rimM, 6400);
  assert.equal(glanceScale({ landM: 6000, markM: 7000 }).rimM, 12800);
  assert.equal(glanceScale({ landM: Infinity, markM: Infinity }).rimM, GLANCE.scales.at(-1));   // nothing in reach: the widest
  for (const s of GLANCE.scales) assert.ok(GLANCE.scales.includes(glanceScale({ landM: s * 0.3, markM: s * 0.3 }).rimM));
  // hysteresis: 1000 m fits 1600 (0.7 x 1600 = 1120) but not its margin (0.55 x 1600 = 880), so from 3200 it holds; 800 m steps in
  assert.equal(glanceScale({ landM: 1000, markM: 1000 }, 3200).rimM, 3200);
  assert.equal(glanceScale({ landM: 800, markM: 800 }, 3200).rimM, 1600);
  // a step out is at once
  assert.equal(glanceScale({ landM: 1300, markM: 1300 }, 1600).rimM, 3200);
  // the scale label is the range ring's
  assert.deepEqual([1600, 3200, 6400, 12800].map((r) => glanceScale({ landM: r * 0.5, markM: r * 0.5 }).label), ['½ nm', '1 nm', '2 nm', '4 nm']);
});

// the four places of the audit (world m, the birthplaces' own rows where there is one), with their land distance as the probe reads
// it on the lake's terrain (tools: renders/chart-dial audit, 2026-11-28)
const PLACES = [
  { id: 'Lakeside Marina', at: pick('Lakeside Marina'), landM: 30, place: 'Lakeside Marina' },
  { id: 'the open lake', at: { x: 4200, z: -4200 }, landM: 3000, place: 'Mid-lake' },
  { id: 'Emerald Bay', at: { x: 420, z: -330 }, landM: 200, place: 'Emerald Bay' },
  { id: 'Off Fannette', at: pick('Off Fannette'), landM: 150, place: 'Off Fannette' },
];

test('the zoom keeps a shore and a landmark in view at the four places', () => {
  for (const p of PLACES) {
    const markM = Math.min(...BPS.map((b) => Math.hypot(b.x - p.at.x, b.z - p.at.z)).filter((d) => d >= GLANCE.hereM));
    const sc = glanceScale({ landM: p.landM, markM });
    assert.ok(p.landM <= sc.rimM * GLANCE.fit, `${p.id}: the shore (${p.landM} m) inside the card at ${sc.rimM} m`);
    assert.ok(markM <= sc.rimM * GLANCE.fit || sc.rimM === GLANCE.scales.at(-1), `${p.id}: a landmark (${Math.round(markM)} m) inside the card at ${sc.rimM} m`);
  }
});

test('the place line names where she is, short', () => {
  for (const p of PLACES) {
    const t = placeLine(p.at, { places: BPS, landM: p.landM });
    assert.equal(t, p.place, p.id);
    assert.ok(t.length <= GLANCE.maxChars);
  }
  assert.equal(placeLine({ x: 9000, z: -2500 }, { places: BPS, landM: 2500 }), 'Mid-lake');
  assert.equal(placeLine({ x: 9600, z: -300 }, { places: BPS, landM: 700 }), 'South Lake Tahoe');   // near the south shore, off no named point
  assert.equal(placeLine({ x: 1010, z: -900 }, { places: BPS, landM: 150 }), 'The narrows');
  assert.equal(placeLine(null), '');
});

test('north-up by default; ?chartup=head the heading-up card', () => {
  assert.equal(chartUp(undefined), 'north');
  assert.equal(chartUp('head'), 'head');
  assert.equal(chartUp('north'), 'north');
});
