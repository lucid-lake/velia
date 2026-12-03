// Off Tahoe City's place: its boats (a boat on most of the buoy fields' OSM moorings, lying to the afternoon wind, the marina's
// slips filled), loaded only for a start in Tahoe City; its town under tall pines (the region's own stand rules); its life on the
// water (the region rows' kayakers, paddleboarders and power boats, run only on its own level).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { birthplaceRows, regionsOf, trafficOf } from '../sim/regions.js';
import { decodeBuildings, setsFor, SETS, KIND } from '../towns/buildings.js';
import { forestRegion, REGION } from '../forest/lod.js';
import { rulesOf, RULES } from '../forest/scatter.js';
import { lonLatToWorld } from '../../src/sim/geo.js';

const ROOT = new URL('../../', import.meta.url);
const TC = regionsOf(W).find((r) => r.id === 'tahoe-city'), START = birthplaceRows(W).find((b) => b.id === 'tahoe-city');
const boats = () => {
  const D = decodeBuildings(gunzipSync(readFileSync(new URL(`v2/assets/towns/${SETS.tahoecity.file}`, ROOT))));
  return Array.from({ length: D.count }, (_, i) => D.rec(i));
};

test('Tahoe City\'s boats: a boat on most of the OSM moorings, the empty ones show their ball; the marina\'s slips taken; loaded only there', () => {
  const moor = JSON.parse(readFileSync(new URL('data/geo/tahoe-city-moorings.json', ROOT), 'utf8')).points.map(([lat, lon]) => lonLatToWorld(lon, lat));
  assert.ok(moor.length >= 300, `${moor.length} moorings`);
  const R = boats(), hulls = R.filter((r) => r.kind === KIND.hull);
  assert.ok(hulls.length >= 0.7 * moor.length, `${hulls.length} hulls for ${moor.length} moorings`);
  const nearBall = (h) => moor.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 12);
  const moored = hulls.filter(nearBall), inMarina = hulls.filter((h) => h.x > -3330 && h.x < -3020 && h.z > -24260 && h.z < -24030);
  assert.ok(moored.length >= 0.6 * moor.length, `${moored.length} boats on their balls`);
  assert.ok(inMarina.length >= 60, `${inMarina.length} boats in the marina`);
  const docks = R.filter((r) => r.kind === KIND.part && r.wid >= 0.8 && r.y <= 0.15 && r.h < 1 && r.x > -3330 && r.x < -3020 && r.z > -24260 && r.z < -24030);
  assert.ok(docks.length >= 300 && docks.every((d) => d.wid <= 3.5), `${docks.length} thin floating dock pieces on OSM's lines`);
  for (const h of hulls) assert.ok(h.len >= 5 && h.len <= 13, `a boat ${h.len.toFixed(1)} m long`);
  // the moored boats lie to the afternoon's south-westerly: bow toward 205° within the sheer
  for (const h of moored.filter((q) => !inMarina.includes(q))) {
    const brg = ((Math.atan2(Math.cos(h.yaw), Math.sin(h.yaw)) * 180) / Math.PI + 360) % 360;   // the bow's compass bearing (+x: fx = cos yaw, fz = −sin yaw)
    const off = Math.abs(((brg - 205 + 540) % 360) - 180);
    assert.ok(off <= 29, `a moored boat heads ${brg.toFixed(0)}°`);
  }
  assert.ok(setsFor(START.x, START.z).includes('tahoecity'), 'the start loads them');
  for (const b of birthplaceRows(W).filter((q) => q.region !== 'tahoe-city')) assert.ok(!setsFor(b.x, b.z).includes('tahoecity'), `${b.id}: not loaded`);
});

test('Tahoe City\'s town under tall pines: its own stand (finer cells, taller trees, the town\'s cover as forest); the bay\'s rules unchanged', () => {
  const F = forestRegion('tahoe-city'), R = rulesOf(F);
  assert.ok(F.cell < REGION.cell, 'finer cells than the bay\'s');
  assert.ok(R.h[0] + R.h[1] * 0.5 ** R.h[2] > 18, 'the median rule tree over 18 m');
  assert.equal(rulesOf(REGION), RULES, 'the bay keeps its rules');
  assert.equal(rulesOf(forestRegion('south-lake')), RULES, 'the south keeps its rules');
  assert.equal(forestRegion('tahoe-city', 'phone').n, 20, 'a phone keeps the bay\'s cells');
});

test('Tahoe City\'s life on the water: kayakers and a paddleboarder off the town, two runabouts and a jet ski off the shelf', () => {
  assert.ok(TC.kayaks.length >= 2 && TC.kayaks.every((k) => k.mate), 'two kayak pairs');
  assert.ok(TC.sups.length >= 1, 'a paddleboarder');
  const rows = trafficOf(W).filter((r) => r.region === 'tahoe-city');
  assert.deepEqual(rows.map((r) => r.kind).sort(), ['jetski', 'power', 'power']);
  // a kayak pair within the start's first look (650 m)
  assert.ok(TC.kayaks.some((k) => k.lane.every(([x, z]) => Math.hypot(x - START.x, z - START.z) <= 650)), "a pair near the start");
});
