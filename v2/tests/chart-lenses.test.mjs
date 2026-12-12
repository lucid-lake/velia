// The chart's lenses (v2/ui/chart/chartLenses.js): each activity a lens on the one chart, with its starts, its two pills, its pins and
// its one card verb. Behaviour only: the module's output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LENSES, lensOf, lensRows, lensStarts, sightingNotes, startMarks, startLine } from '../ui/chart/chartLenses.js';
import { buildPois, ACTION_WORDS, frameBirthplaces, chartAriaLabel, chartRegions } from '../ui/chart/chartModel.js';
import { barLayers, layerOf } from '../ui/chart/mapUx.js';
import { LAYERS, layersFor } from '../ui/chart/layerIcons.js';

const births = [
  { id: 'fannette', name: 'Off Fannette', x: 210, z: 50, mark: 'tessie' },
  { id: 'narrows', name: 'The narrows', x: 800, z: -910 },
  { id: 'harbour', name: 'Lakeside Marina', x: 12897, z: -553, berth: true },
];
const depthOf = { '210|50': 59, '800|-910': 31, '12897|-553': 3 };
const env = (deepM = 10) => ({ depth: (x, z) => depthOf[`${Math.round(x)}|${Math.round(z)}`] ?? 40, deepM });
const src = { birthplaces: births, current: 'fannette', anchorages: [{ x: 500, z: -300, name: 'North cove', depth: 8 }], places: [{ id: 'vikingsholm', name: 'Vikingsholm', x: -549, z: 217 }], aids: [{ id: 'g1', x: 900, z: -800, number: '1', colour: 'green' }] };

test('lensOf: the panel\'s activity ids map to a lens; Sail is the default', () => {
  assert.equal(lensOf('halcyon'), LENSES.sail);
  assert.equal(lensOf('boat'), LENSES.sail);
  assert.equal(lensOf('tessie'), LENSES.tessie);
  assert.equal(lensOf('glider'), LENSES.glider);
  assert.equal(lensOf(undefined), LENSES.sail);
  for (const L of [LENSES.sail, LENSES.tessie]) assert.equal(barLayers(L.id).length, 2, `${L.id} has two chips`);
  assert.deepEqual(barLayers(LENSES.glider.id), [], 'the glider: no choice chips (its air is always drawn)');
  assert.deepEqual(layersFor(LENSES.glider.id).map((l) => l.id), ['depth'], 'the glider keeps Depth only: no Marks, Wind or Services');
  assert.deepEqual(barLayers(LENSES.tessie.id).map((l) => l.word), ['Dive spots', 'Sightings']);
  assert.deepEqual(barLayers(LENSES.sail.id).map((l) => l.word), ['Starts', 'Anchorages']);
});

test('the Sail lens leaves the chart\'s rows as they were', () => {
  const rows = buildPois(src, { mode: 'play' });
  assert.equal(lensRows(rows, LENSES.sail, env()), rows);
});

test('the Tessie lens: deep starts only, each with "Dive in here"; no anchorage, buoy or Sail verb', () => {
  for (const mode of ['entrance', 'play']) {
    const rows = lensRows(buildPois(src, { mode }), LENSES.tessie, env(), mode);
    const bps = rows.filter((r) => r.kind === 'birthplace');
    assert.deepEqual(bps.map((r) => r.ref).sort(), ['fannette', 'narrows'], `${mode}: the 3 m marina is not hers`);
    for (const r of bps) { assert.equal(r.action, 'swim'); assert.equal(r.actions, undefined, 'one verb (no Be Tessie, no Sail from here)'); }
    assert.equal(ACTION_WORDS.swim, 'Dive in here');
    assert.ok(!rows.some((r) => r.kind === 'anchorage' || r.kind === 'buoy'), `${mode}: no Sail marks`);
    assert.ok(!rows.some((r) => ['sail', 'target', 'anchor', 'race', 'startNear'].includes(r.action)), `${mode}: no Sail action`);
    assert.ok(rows.some((r) => r.kind === 'place' && r.action === null), 'a place keeps its card, with no action');
  }
});

test('the depth threshold is read from deepM, not a second literal', () => {
  const rows = buildPois(src, { mode: 'play' });
  assert.deepEqual(lensRows(rows, LENSES.tessie, env(40)).filter((r) => r.kind === 'birthplace').map((r) => r.ref), ['fannette']);
  assert.equal(lensRows(rows, LENSES.tessie, env(60)).filter((r) => r.kind === 'birthplace').length, 0);
});

test('the boat as her quiet second mark: "Back to the boat" in play, a card only at the entrance', () => {
  assert.equal(LENSES.tessie.actions('second', 'play'), 'backToBoat');
  assert.equal(LENSES.tessie.actions('second', 'entrance'), null);
  assert.equal(ACTION_WORDS.backToBoat, 'Back to the boat');
});

test('Sightings: a note on the chart, never a point (no row, so no ring, card or hit)', () => {
  assert.equal(buildPois({ seen: [{ x: 300, z: -130 }] }).length, 0, 'no point of interest for a sighting');
  assert.ok(!LENSES.tessie.kinds.includes('seen') && LAYERS.find((l) => l.id === 'seen').kinds.length === 0, 'the Sightings chip selects no point kind');
  assert.deepEqual(sightingNotes([{ x: 300, z: -130, when: 'today' }, { x: 1, z: 2, text: 'Tessie often seen here' }, { x: NaN, z: 0 }]),
    [{ id: 'note-0', x: 300, z: -130, text: 'Tessie seen here · today' }, { id: 'note-1', x: 1, z: 2, text: 'Tessie often seen here' }]);
  const rows = lensRows(buildPois(src, { mode: 'play' }), LENSES.tessie, env());
  assert.ok(rows.every((r) => r.kind !== 'birthplace' || r.action === 'swim'), 'the dive spots stay the only round marks with an action');
});

test('Tessie\'s frame is the box of her dive spots near the chosen one: a deep start outside Emerald Bay is inside it', () => {
  const list = [
    { id: 'fannette', x: 210, z: 50 }, { id: 'narrows', x: 800, z: -910 }, { id: 'harbour', x: 12897, z: -553 },   // the harbour is shallow
    { id: 'tahoe-city', x: -2000, z: -20000 }, { id: 'ski-run', x: 6000, z: -8000 },   // deep, 8 km off: Sail's frame holds it, Tessie's does not
  ];
  const depth = (x, z) => (x === 12897 ? 3 : 40);
  assert.deepEqual(lensStarts(list, LENSES.sail, { depth, deepM: 10 }).map((r) => r.id), list.map((r) => r.id), 'Sail frames every start');
  assert.deepEqual(lensStarts(list, LENSES.tessie, { depth, deepM: 10 }).map((r) => r.id), ['fannette', 'narrows', 'tahoe-city', 'ski-run'], 'Tessie frames her dive spots');
  const view = { w: 1280, h: 720, insets: { left: 300 }, range: { min: 1.2, max: 160 } };
  const inside = (v, r) => {
    const l = v.center.x + (300 - 1280 / 2) * v.mpp, rt = v.center.x + (1280 / 2) * v.mpp, t = v.center.z - (720 / 2) * v.mpp, bt = v.center.z + (720 / 2) * v.mpp;
    return r.x >= l && r.x <= rt && r.z >= t && r.z <= bt;
  };
  const away = frameBirthplaces(lensStarts(list, LENSES.tessie, { depth, deepM: 10 }), { ...view, near: list[3], nearM: LENSES.tessie.nearM });
  assert.ok(inside(away, list[3]), 'a deep start far from the bay is in its own frame');
  assert.ok(!inside(away, list[0]), 'and the bay is not the frame');
  const bay = frameBirthplaces(lensStarts(list, LENSES.tessie, { depth, deepM: 10 }), { ...view, near: list[0], nearM: LENSES.tessie.nearM });
  assert.ok(inside(bay, list[0]) && inside(bay, list[1]), 'at the bay both its dive spots are in the frame');
  assert.ok(!inside(bay, list[4]), 'a deep start 8 km off is past her reach');
  assert.ok(!inside(bay, list[2]), 'the shallow harbour does not widen it');
});

test('the chart\'s aria-label names the regions that have starts on it', () => {
  assert.match(chartAriaLabel(['Emerald Bay', 'South Lake Tahoe', 'Sand Harbor']), /^Chart of Emerald Bay, South Lake Tahoe and Sand Harbor: /);
  assert.match(chartAriaLabel(['Emerald Bay']), /^Chart of Emerald Bay: /);
  assert.deepEqual(chartRegions(), ['Emerald Bay', 'South Lake Tahoe', 'Zephyr Cove', 'Tahoe City', 'Sand Harbor']);
  assert.ok(chartAriaLabel().startsWith('Chart of Emerald Bay, South Lake Tahoe, Zephyr Cove, Tahoe City and Sand Harbor: '));
});

test('the bar\'s chips follow the lens; Races joins only Sail\'s, in Regatta', () => {
  assert.deepEqual(barLayers('boat', true).map((l) => l.id), ['birthplaces', 'anchorages', 'races']);
  assert.deepEqual(barLayers('boat', false).map((l) => l.id), ['birthplaces', 'anchorages']);
  assert.deepEqual(barLayers('tessie', true).map((l) => l.id), ['dive', 'seen']);
  assert.deepEqual(layersFor('tessie').map((l) => l.id), ['dive', 'seen', 'depth'], 'Tessie hides Marks, Wind and Services');
  assert.deepEqual(layersFor('boat').map((l) => l.id), ['birthplaces', 'anchorages', 'depth', 'marks', 'wind', 'services']);
  assert.equal(layerOf('seen', barLayers('tessie')), null, 'a sighting is no point kind');
  assert.equal(layerOf('anchorage', barLayers('tessie')), null);
  assert.equal(layerOf('anchorage'), 'anchorages');
  assert.equal(layerOf('racePin', barLayers('boat', true)), 'races');
});

test('the glider lens: no Sail verb, route, boat speed or wind; its starts at the entrance ("Launch near here") and in flight ("Launch here"), the boat\'s card in flight', () => {
  const G = LENSES.glider;
  assert.deepEqual({ glyph: G.glyph, routes: G.routes, vector: G.vector, wind: G.wind, flight: G.flight, second: G.second },
    { glyph: 'craft', routes: false, vector: false, wind: false, flight: true, second: 'boat' });
  for (const L of [LENSES.sail, LENSES.tessie]) assert.equal(L.flight, false, `${L.id}: no glider air`);
  assert.equal(LENSES.sail.routes, true); assert.equal(LENSES.tessie.routes, false, 'Tessie: no Sail route either');
  const ent = lensRows(buildPois(src, { mode: 'entrance' }), G, env(), 'entrance');
  assert.deepEqual(ent.filter((r) => r.kind === 'birthplace').map((r) => [r.ref, r.action]), [['fannette', 'launchNear'], ['narrows', 'launchNear'], ['harbour', 'launchNear']]);
  assert.equal(ACTION_WORDS.launchNear, 'Launch near here');
  const play = lensRows(buildPois(src, { mode: 'play' }), G, env(), 'play');
  assert.deepEqual(play.filter((r) => r.kind === 'birthplace').map((r) => [r.ref, r.action]), [['fannette', 'launchHere'], ['narrows', 'launchHere'], ['harbour', 'launchHere']],
    'in flight every start offers Launch here (no Start here)');
  assert.equal(ACTION_WORDS.launchHere, 'Launch here');
  for (const rows of [ent, play]) {
    assert.ok(!rows.some((r) => ['anchorage', 'buoy', 'racePin', 'raceMark', 'corner'].includes(r.kind)), 'no Sail marks');
    assert.ok(!rows.some((r) => ['sail', 'target', 'anchor', 'race', 'raceHere', 'startNear', 'swim'].includes(r.action)), 'no Sail or Tessie verb');
    assert.ok(rows.some((r) => r.kind === 'place' && r.action === null), 'a place keeps its card, with no action');
  }
  assert.equal(G.actions('second', 'play'), 'backToBoat'); assert.equal(G.actions('second', 'entrance'), null); assert.equal(G.actions('birthplace', 'hub'), null);
  assert.deepEqual(lensStarts([{ id: 'a', x: 0, z: 0 }], G, env()).map((r) => r.id), ['a'], 'it frames every start, as Sail');
});

test('a start\'s card under a lens: the glider\'s shows its own mark and no water line; Tessie\'s keeps the sloop and the water', () => {
  const row = { kind: 'birthplace', x: 0, z: 0, line: 'Off the island.', mark: '' }, depth = () => 31.4;
  const g = startMarks(LENSES.glider, row), t = startMarks(LENSES.tessie, row);
  assert.ok(g.includes('class="cg"') && !g.includes('class="sg"') && g.includes('class="pn'), 'the glider: the pin and its own mark, no sloop');
  assert.ok(t.includes('class="sg"') && !t.includes('class="cg"'), 'Tessie: the sloop as before');
  assert.equal(startLine(LENSES.glider, row, depth), '', 'the glider: no water line on a flight\'s start');
  assert.equal(startLine(LENSES.tessie, row, depth), '31 m of water.', 'Tessie: the water at her dive');
  assert.equal(startLine(LENSES.tessie, row, null), 'Off the island.', 'Tessie with no depth source: the row\'s own line');
});
