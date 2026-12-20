// Off Tahoe City's place: its boats (a boat on most of the buoy fields' OSM moorings, lying to the afternoon wind, the marina's
// slips filled), loaded only for a start in Tahoe City; its town under tall pines (the region's own stand rules); its life on the
// water (the region rows' kayakers, paddleboarders and power boats, run only on its own level).
import test from 'node:test';
import { TC_BED, bedWgsl, BED_CELL_WGSL } from '../render/bed.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { birthplaceRows, regionsOf, trafficOf } from '../sim/regions.js';
import { decodeBuildings, setsFor, SETS, KIND, TC_MARINA_BOX } from '../towns/buildings.js';
import { rowsOf } from '../sim/mooredFleet.js';
import { forestRegion, REGION } from '../forest/lod.js';
import { rulesOf, RULES } from '../forest/scatter.js';
import { lonLatToWorld } from '../../src/sim/geo.js';

const ROOT = new URL('../../', import.meta.url);
const TC = regionsOf(W).find((r) => r.id === 'tahoe-city'), START = birthplaceRows(W).find((b) => b.id === 'tahoe-city');
const boats0 = () => {
  const D = decodeBuildings(gunzipSync(readFileSync(new URL(`v2/assets/towns/${SETS.tahoecity.file}`, ROOT))));
  return Array.from({ length: D.count }, (_, i) => D.rec(i));
};

test('Tahoe City\'s boats: the moored fleet on TRPA\'s Tahoe City and Lake Forest buoys (40 carry a boat, 40 an empty ball: the busy dusk fleet) and in the marina\'s slips; the marina\'s docks in the place plan; the town\'s parked cars in the tahoecity set, loaded only there', () => {
  const moor = JSON.parse(readFileSync(new URL('data/geo/tahoe-city-moorings.json', ROOT), 'utf8')).points.map(([lat, lon]) => lonLatToWorld(lon, lat));
  assert.ok(moor.length >= 400, `${moor.length} buoys`);
  const fleet = rowsOf(JSON.parse(readFileSync(new URL('v2/assets/towns/moored.json', ROOT), 'utf8'))).filter((r) => r.z < -20000);
  const onBuoys = fleet.filter((r) => r.heading == null), boats = onBuoys.filter((r) => r.kind !== 'ball');
  assert.ok(onBuoys.length >= 70 && onBuoys.length <= 0.25 * moor.length, `${onBuoys.length} rows on ${moor.length} buoys (the buoys by the start and the marina only)`);
  assert.ok(boats.length >= 0.4 * onBuoys.length && boats.length <= 0.6 * onBuoys.length, `${boats.length} boats on ${onBuoys.length} buoys (40 boats, 40 empty balls)`);
  const B = TC_MARINA_BOX, inMarina = fleet.filter((r) => r.heading != null && r.x > B[0] && r.x < B[1] && r.z > B[2] && r.z < B[3]);
  assert.ok(inMarina.length >= 60, `${inMarina.length} boats in the marina's slips`);
  const R = boats0();
  assert.ok(R.every((r) => r.kind === KIND.part && r.h < 2 && r.len > 4 && r.len < 5), 'the tahoecity set holds the parked cars only (no box boats, no slab docks)');
  assert.ok(R.length >= 300, 'parked cars on the town\'s lots');
  // the docks are the place mesh's (render/placeMesh.js): OSM's outlines, the fuel dock, guide piles in the water
  const P = JSON.parse(readFileSync(new URL('v2/assets/towns/place-tahoecity.json', ROOT), 'utf8'));
  assert.ok(P.docks.length >= 10 && P.fingers.length >= 150, `${P.docks.length} dock outlines, ${P.fingers.length} fingers`);
  for (const d of P.docks) for (const [x, z] of d) assert.ok(x > B[0] - 5 && x < B[1] + 5 && z > B[2] - 5 && z < B[3] + 5, 'a dock inside the marina\'s box');
  assert.ok(P.piles.length >= 100 && P.piles.every((q) => q[3] < -0.6), `${P.piles.length} guide piles, each in water`);
  assert.ok(Math.hypot(P.fuel.x + 3058, P.fuel.z + 24210) < 1 && P.fuel.wid > 3.5, 'one platform: the fuel dock (the aerial)');
  assert.ok(setsFor(START.x, START.z).includes('tahoecity'), 'the start loads the set');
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

test('Tahoe City\'s life on the water: kayakers and a paddleboarder off the town, two runabouts and a jet ski off the shelf, her own paddle-wheeler at the Lighthouse pier', () => {
  assert.ok(TC.kayaks.length >= 2 && TC.kayaks.every((k) => k.mate), 'two kayak pairs');
  assert.ok(TC.sups.length >= 1, 'a paddleboarder');
  const rows = trafficOf(W).filter((r) => r.region === 'tahoe-city');
  assert.deepEqual(rows.map((r) => r.kind).sort(), ['jetski', 'paddle', 'power', 'power']);
  // a kayak pair within the start's first look (650 m)
  assert.ok(TC.kayaks.some((k) => k.lane.every(([x, z]) => Math.hypot(x - START.x, z - START.z) <= 650)), "a pair near the start");
});

test('the rules that kept Tahoe City from looking real are gone: the start check asks keel safety only, the row holds its opening glance, the stand draws to the tier\'s reach', async () => {
  const { checkRows, bakedDepth, regionDepths } = await import('../../tools/birthplace-check.mjs');
  const { listBirthplaces } = await import('../sim/birthplace.js');
  const rows = checkRows(W, bakedDepth(), await regionDepths());
  const tc = rows.find((r) => r.id === 'tahoe-city');
  assert.ok(tc.ok && tc.depth >= 4 && tc.depth < 8, `the shelf start passes on keel safety (${tc.depth} m)`);
  const row = listBirthplaces(W).find((r) => r.id === 'tahoe-city');
  assert.ok(row.camHoldS >= 20, 'its opening glance holds');
  assert.equal(forestRegion('tahoe-city').thinM, undefined, 'no nearer thin for its stand');
});

test('Tahoe City silt excludes large granite in placed, painted and low-detail beds', () => {
  const [x0, x1, z0, z1] = TC_BED.box;
  const inside = (x, z) => Math.max(x0 - x, x - x1, z0 - z, z - z1);
  assert.ok(inside(-2666, -23784) < 0);
  for (const [x, z] of [[0, 0], [1400, -1300], [12900, -6000]]) assert.ok(inside(x, z) > TC_BED.edge);
  assert.match(BED_CELL_WGSL, /o\.keep \*= 1\.0 - cityShelf\(o\.c\)/);
  for (const big of [true, false]) {
    const shader = bedWgsl({ big });
    assert.match(shader, /let tc = cityShelf\(pb\);\s*rocky \*= 1\.0 - tc/);
    assert.match(shader, /BO_DENS \* \(1\.0 - tc\)/);
  }
});
