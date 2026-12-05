// the map's cursor reading and layers (v2/ui/chart/mapUx.js): where the reading sits, the magnet, the reading, the layers. The wake store: wake-store.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readingAt, snapTo, readout, distWords, dmLine, layerOf, barLayers, nearestOf, UX } from '../ui/chart/mapUx.js';
import { LAYERS } from '../ui/chart/layerIcons.js';
import { buildPois, poiShown, hitTest } from '../ui/chart/chartModel.js';

test('the cursor\'s reading sits beside the pointer, flips at the far edges, never under the open panel', () => {
  const box = { w: 1280, h: 720, left: 333, tw: 150, th: 34 };
  assert.deepEqual(readingAt(600, 300, box), { x: 616, y: 314 }, 'right of and below the pointer');
  assert.deepEqual(readingAt(600, 300, { ...box, snapped: true }), { x: 616, y: 324 }, 'snapped: under the point\'s name');
  assert.equal(readingAt(1200, 300, box).x, 1200 - 16 - 150, 'near the right edge: to the left of the pointer');
  assert.equal(readingAt(600, 680, box).y, 680 - 14 - 34, 'near the bottom: above it');
  assert.ok(readingAt(340, 300, { ...box, w: 480 }).x >= 333 + 6, 'flipped left, it stays clear of the panel');
});

test('the magnet: the nearest point within 22 px, none beyond', () => {
  const pts = [{ id: 'a', px: 100, py: 100 }, { id: 'b', px: 112, py: 100 }];
  assert.equal(snapTo(pts, 109, 100)?.id, 'b');
  assert.equal(snapTo(pts, 100, 100 + UX.snapPx + 1), null);
});

test('the reading: bearing true and distance from the boat; the position without one', () => {
  assert.equal(readout(0, -1852, { x: 0, z: 0 }).main, '000°T  1.00 nm');
  assert.equal(readout(100, 0, { x: 0, z: 0 }).main, '090°T  100 m');
  assert.equal(readout(0, 0).main, '38°57.25′ N  120°06.03′ W', 'Fannette Island, the origin');
  assert.equal(distWords(180.4), '180 m'); assert.equal(distWords(926), '0.50 nm');
  assert.equal(dmLine(-120.0, 'E', 'W'), '120°00.00′ W');
});

test('the bar by mode: exactly Birthplaces · Anchorages in Sail and Cruise; Regatta adds Races; no All, no Marks (owner 2026-11-25)', () => {
  assert.deepEqual(barLayers('boat', false).map((l) => l.word), ['Starts', 'Anchorages']);
  assert.deepEqual(barLayers('boat', true).map((l) => l.word), ['Starts', 'Anchorages', 'Races']);
  assert.deepEqual(LAYERS.filter((l) => l.kind === 'choice' && l.lenses.includes('boat') && !l.regatta).map((l) => l.id), ['birthplaces', 'anchorages']);
  for (const w of [...barLayers('boat', true)].map((l) => l.word.toLowerCase())) assert.ok(!/^(all|marks|places|wildlife|your wake)$/.test(w), w);
});

test('only birthplaces, anchorages and the race pins are in a chip; every other kind keeps drawing by the zoom rules', () => {
  assert.equal(layerOf('birthplace'), 'birthplaces');
  assert.equal(layerOf('anchorage'), 'anchorages');
  assert.equal(layerOf('racePin'), 'races');
  for (const k of ['place', 'corner', 'area', 'buoy', 'channel', 'raceMark', 'barge', 'wake']) assert.equal(layerOf(k), null, k);
  const rows = buildPois({ birthplaces: [{ id: 'a', name: 'A', x: 0, z: 0 }], places: [{ id: 'p', name: 'P', x: 9, z: 9 }], aids: [{ id: 'b', x: 5, z: 5, number: '1' }],
    areas: [{ id: 't', name: 'T', x: 50, z: 50, r: 10 }], barges: [{ x: 1, z: 1 }], corners: [{ id: 'c', name: 'C', x: 2, z: 2 }] }, { mode: 'play' });
  assert.deepEqual(rows.map((r) => r.kind).sort(), ['area', 'barge', 'birthplace', 'buoy', 'corner', 'place'], 'nothing is removed from the chart');
  const pl = rows.find((r) => r.kind === 'place');
  assert.ok(!poiShown(pl, 25, 'C') && poiShown(pl, 3, 'C'), 'a place still appears only as you zoom in');
});

test('the zoom classes: birthplaces at every zoom; anchorages from the middle zoom (mpp 6) up; the Anchorages chip shows them all', () => {
  const src = { birthplaces: [{ id: 'a', name: 'A', x: 0, z: 0 }], anchorages: [{ x: 500, z: 100, name: 'Shallows by Fannette', depth: 8 }], aids: [{ id: 1, x: 0, z: 50, number: '1' }], places: [{ id: 'p', name: 'P', x: 9, z: 9 }] };
  for (const mode of ['play', 'entrance']) {
    const rows = buildPois(src, { mode }), of = (k) => rows.find((r) => r.kind === k);
    for (const mpp of [3, 6, 12, 25]) for (const mc of ['B', 'C']) assert.ok(poiShown(of('birthplace'), mpp, mc), `birthplace at ${mpp} m/px (max ${mc})`);
    for (const mpp of [1.4, 3, 6]) assert.ok(poiShown(of('anchorage'), mpp, 'C'), `anchorage at ${mpp} m/px`);
    for (const mpp of [6.5, 12, 25]) assert.ok(!poiShown(of('anchorage'), mpp, 'C'), `no anchorage at the wide ${mpp} m/px`);
    assert.ok(poiShown(of('place'), 6, 'C') && !poiShown(of('place'), 12, 'C'), 'a small place from the middle zoom');
    assert.ok(poiShown(of('buoy'), 2.5, 'C') && !poiShown(of('buoy'), 6, 'C'), 'a buoy at the closest zoom only');
    // the chip on (row.picked): every one of its kind at any zoom; a lit one (she is in it) too
    for (const mpp of [12, 25]) assert.ok(poiShown({ ...of('anchorage'), picked: true }, mpp, 'B') && poiShown({ ...of('anchorage'), lit: true }, mpp, 'B'));
    const toPx = (x, z, o) => { o[0] = x / 25; o[1] = z / 25; };
    assert.equal(hitTest(rows, toPx, 20, 4, 16, 25, 'B'), null, 'the overview: no anchorage to tap');
    assert.equal(hitTest(rows.map((r) => (r.kind === 'anchorage' ? { ...r, picked: true } : r)), toPx, 20, 4, 16, 25, 'B')?.kind, 'anchorage', 'with its chip on it is taken');
    assert.equal(hitTest(rows, toPx, 0, 0, 16, 25, 'B')?.kind, 'birthplace');
  }
});

test('where to: the nearest place or anchorage to the boat, the next on a second tap, the one she is at left out', () => {
  const rows = [
    { id: 'an-far', kind: 'anchorage', x: 900, z: 0 }, { id: 'an-near', kind: 'anchorage', x: 200, z: 0 }, { id: 'an-here', kind: 'anchorage', x: 5, z: 0, lit: true },
    { id: 'pl-a', kind: 'birthplace', x: 0, z: -400 }, { id: 'pl-b', kind: 'birthplace', x: 0, z: 100 }, { id: 'bp-far', kind: 'birthplace', x: 0, z: 50, far: true },
    { id: 'cn-1', kind: 'corner', x: 0, z: 10 }, { id: 'ar-t', kind: 'area', x: 0, z: 3 }, { id: 'bu-1', kind: 'buoy', x: 0, z: 1 },
  ];
  const boat = { x: 0, z: 0 }, A = LAYERS.find((l) => l.id === 'anchorages').kinds, P = LAYERS.find((l) => l.id === 'birthplaces').kinds;
  assert.equal(nearestOf(rows, A, boat, 0).id, 'an-near');
  assert.equal(nearestOf(rows, A, boat, 1).id, 'an-far', 'the second tap: the next nearest');
  assert.equal(nearestOf(rows, A, boat, 2).id, 'an-near', 'and round again');
  assert.equal(nearestOf(rows, P, boat, 0).id, 'pl-b', 'a far pin, a hunts corner and Tessie\'s water are not where to');
  assert.equal(nearestOf(rows, P, boat, 1).id, 'pl-a');
  assert.equal(nearestOf(rows, P, { x: 0, z: -390 }, 0).id, 'pl-a', 'from the start or the map centre when there is no boat');
  assert.equal(nearestOf([], A, boat), null);
  // she leaves the anchorage between two taps: it joins the list as the nearest, and the second tap would land on the card open now
  const left = rows.map((r) => (r.id === 'an-here' ? { ...r, lit: false } : r));
  assert.equal(nearestOf(left, A, boat, 1).id, 'an-near', 'without skip: the open card again (an-here, then an-near)');
  assert.equal(nearestOf(left, A, boat, 1, 'an-near').id, 'an-far', 'with the open card skipped: the next one');
  assert.equal(nearestOf(left, A, boat, 1, 'an-far').id, 'an-near', 'skip changes nothing when the pick is another card');
  assert.equal(nearestOf([rows[1]], A, boat, 1, 'an-near').id, 'an-near', 'one candidate: it stays');
});

