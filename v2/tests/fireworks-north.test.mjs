// The north shore's July 4th shows (v2/sim/fireworksSite.js NORTH_SHOWS): Tahoe City, Kings Beach and Incline Village as data and
// placement behind the same show system; only where the map holds them (a region covers the barges), forced with ?fwnorth=1.
// Behaviour only: the modules' outputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fireworksSites, northSites, NORTH_SHOWS, siteInMap, nearestSite, northSite } from '../sim/fireworksSite.js';
import { lakeShow, lakeBarges, siteShow, createShowState, FAR, SHOW_LENGTH } from '../sim/fireworks.js';
import { parseV2Flags } from '../engine/flags.js';
import { bakedDepth } from '../../tools/birthplace-check.mjs';

test('the region table holds Tahoe City and Incline, so their shows play by default; ?fwnorth=1 forces them, =0 none; Kings Beach (no event) is not a show', () => {
  const ids = (q) => fireworksSites(parseV2Flags(q)).map((s) => s.id);
  assert.deepEqual(ids(''), ['mouth', 'south', 'tahoe-city', 'incline']);
  assert.deepEqual(ids('?fwnorth=1'), ['mouth', 'south', 'tahoe-city', 'incline']);
  assert.deepEqual(ids('?fwnorth=0'), ['mouth', 'south']);
  assert.deepEqual(ids('?fwnorth=1&fwsouth=0'), ['mouth', 'tahoe-city', 'incline']);
  assert.ok(!NORTH_SHOWS.some((r) => r.id === 'kings-beach'));
});

test('a map that holds a north region turns its show on by itself (the full-lake map)', () => {
  const tc = northSite(NORTH_SHOWS[0]);
  const waters = { regions: [{ id: 'north-west', centre: [tc.centre[0] + 500, tc.centre[1]], radiusM: 3000 }] };
  assert.equal(siteInMap(tc, waters), true);
  assert.deepEqual(northSites({}, waters).map((s) => s.id), ['tahoe-city']);
  assert.deepEqual(northSites({ fwnorth: '0' }, waters), []);
});

test('each north barge is on the water off its own beach: 200 m or more out, deep enough, its patrol boats on the beach side', () => {
  const { depthAt, shoreAt } = bakedDepth();
  for (const s of northSites({ fwnorth: '1' })) {
    assert.equal(s.barges.length, 1, `${s.id}: one barge (the sources name "a barge")`);
    const b = s.barges[0], need = s.id === 'tahoe-city' ? 4 : 10;
    assert.ok(depthAt(b.x, b.z) >= need, `${s.id}: ${depthAt(b.x, b.z).toFixed(1)} m under the barge`);
    assert.ok(shoreAt(b.x, b.z) <= -200, `${s.id}: ${-shoreAt(b.x, b.z).toFixed(0)} m from the shore`);
    const d = Math.hypot(b.x - s.crowd[0], b.z - s.crowd[2]);
    assert.ok(d > 200 && d < 900, `${s.id}: ${d.toFixed(0)} m from its beach`);
    assert.deepEqual(b.toward, [s.crowd[0], s.crowd[2]]);
  }
});

test('one script for every show: each north show its own seed and barge, a few show s after the mouth\'s, within the clock\'s window', () => {
  const sites = fireworksSites({ fwnorth: '1' }), show = lakeShow(1, { sites }), B = lakeBarges(sites);
  assert.equal(B.length, 2 + 2 + 2);
  for (let k = 2; k < sites.length; k++) {
    const ev = show.events.filter((e) => e.site === k);
    assert.ok(ev.length > 100, `${sites[k].id}: ${ev.length} shells`);
    assert.ok(ev.every((e) => B[e.barge].site === k), `${sites[k].id}: every shell on its own barge`);
    const first = Math.min(...ev.map((e) => e.t)), mouthFirst = Math.min(...show.events.filter((e) => e.site === 0).map((e) => e.t));
    assert.ok(Math.abs(first - mouthFirst - sites[k].offsetS) < 1e-6);
    assert.equal(siteShow(show, k, sites).events.length, ev.length);
  }
  assert.ok(show.length <= SHOW_LENGTH + 60);
});

test('the Fireworks pick faces the nearest show; from the south the north shows draw as far shows (cheap)', () => {
  const sites = fireworksSites({ fwnorth: '1' });
  for (const s of sites) assert.equal(nearestSite(sites, s.centre[0] + 300, s.centre[1] + 300).s.id, s.id);
  const show = lakeShow(1, { sites }), S = createShowState({ show, barges: lakeBarges(sites), tier: 'desktop' });
  S.setEye([12000, 2, -1000]);
  const far = lakeBarges(sites).map((b) => Math.hypot(b.x - 12000, b.z + 1000) > FAR.m);
  assert.deepEqual(far, [true, true, false, false, true, true]);
});
