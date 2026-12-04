// The chart's Services layer (v2/ui/chart/services.js): real sites with a source each, one mark a site, thinned where marks would touch,
// a fuel dock's pump only up close (a marina's ramp and pump-out stay in its card), names clear of the companions; its row in the layer switch is off by default and remembered.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SERVICE_SITES, SERVICES, placeServices, serviceLine, nameDx, drawSite, withApproach } from '../ui/chart/services.js';
import { buildPois, chartView, actionFor } from '../ui/chart/chartModel.js';
import { EXTENT } from '../ui/chart/ground.js';
import { readSailorRows } from '../ui/chart/mapUx.js';
import { LAYERS, layerRow } from '../ui/chart/layerIcons.js';
import { worldToLonLat } from '../../src/sim/geo.js';

const MAIN = new Set(['marina', 'ramp', 'cg']), MORE = new Set(['fuel', 'ramp', 'pumpout']);

test('every site is a real place on the chart with its OpenStreetMap feature and a public source', () => {
  assert.equal(SERVICE_SITES.length, 20);
  assert.equal(new Set(SERVICE_SITES.map((s) => s.id)).size, 20, 'ids unique');
  assert.equal(new Set(SERVICE_SITES.map((s) => s.name)).size, 20, 'one mark a site');
  for (const s of SERVICE_SITES) {
    assert.match(s.osm, /^(way|node)\/\d+/, `${s.id}: an OSM feature`);
    assert.match(s.src, /^https:\/\/[a-z0-9.-]+\.(gov|com|org)\//, `${s.id}: a public source`);
    assert.ok(s.x > EXTENT.box.x0 && s.x < EXTENT.box.x1 && s.z > EXTENT.box.z0 && s.z < EXTENT.box.z1, `${s.id} on the chart`);
    const [lon, lat] = worldToLonLat(s.x, s.z);
    assert.ok(lat > 38.9 && lat < 39.28 && lon > -120.2 && lon < -119.9, `${s.id} round Lake Tahoe (${lat}, ${lon})`);
    assert.ok(MAIN.has(s.kinds[0]) && s.kinds.slice(1).every((k) => MORE.has(k)) && new Set(s.kinds).size === s.kinds.length, `${s.id}: ${s.kinds}`);
    assert.ok(!/[<>]|logo/i.test(s.name + s.line), `${s.id}: plain words`);
  }
  const by = (k) => SERVICE_SITES.filter((s) => s.kinds.includes(k)).length;
  assert.deepEqual({ marina: by('marina'), fuel: by('fuel'), ramp: by('ramp'), pumpout: by('pumpout'), cg: by('cg') }, { marina: 13, fuel: 10, ramp: 16, pumpout: 11, cg: 1 });
  // the starts' 2 km rings: South Lake's marinas, Tahoe City's marina, ramp and the Coast Guard, Zephyr Cove's marina, Sand Harbor's ramp
  const near = (x, z) => SERVICE_SITES.filter((s) => Math.hypot(s.x - x, s.z - z) < 2000).map((s) => s.id).sort();
  assert.deepEqual(near(12897, -553), ['lakeside', 'ski-run', 'timber-cove']);
  assert.deepEqual(near(-2650, -24075), ['coast-guard', 'lake-forest', 'tahoe-city']);
  assert.deepEqual(near(12860, -6000), ['zephyr-cove']);
  assert.deepEqual(near(14300, -27175), ['sand-harbor']);
});

test('the card line says what the site is and what it offers', () => {
  assert.equal(serviceLine(['marina', 'fuel', 'ramp', 'pumpout']), 'Marina. Fuel, a boat ramp and a pump-out.');
  assert.equal(serviceLine(['marina', 'fuel']), 'Marina. Fuel.');
  assert.equal(serviceLine(['ramp']), 'Boat ramp. Public.');
  assert.equal(serviceLine(['ramp'], 'Closed.'), 'Boat ramp. Public. Closed.');
  assert.match(serviceLine(['cg']), /^US Coast Guard station\./);
  assert.match(SERVICE_SITES.find((s) => s.id === 'lake-forest').line, /dredging/);
});

test('rows: kind service, at every zoom, Set as target in play, Start nearby at the entrance, nothing in the hub', () => {
  assert.equal(actionFor('service', 'play'), 'target');
  assert.equal(actionFor('service', 'entrance'), 'startNear');
  assert.equal(actionFor('service', 'hub'), null);
  const rows = buildPois({ services: SERVICE_SITES }, { mode: 'play' });
  assert.equal(rows.length, 20);
  assert.ok(rows.every((r) => r.kind === 'service' && r.zoomClass === 'A' && r.action === 'target' && r.id.startsWith('sv-') && r.kinds.length));
  assert.equal(buildPois({}, { mode: 'play' }).length, 0, 'no services source: no rows');
});

test('placement: one mark a site, none touching at the whole lake, none under a pin\'s head, companions only up close', () => {
  const rows = buildPois({ services: SERVICE_SITES }, { mode: 'play' });
  const lake = chartView({ cx: 5000, cz: -14000, mpp: 60, w: 1280, h: 720 });
  const far = placeServices(rows, (x, z, o) => lake.toPx(x, z, o), 60);
  const pts = [...far.values()];
  assert.ok(pts.length >= 10 && pts.length < 20, `thinned at the whole lake: ${pts.length}`);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) >= SERVICES.minPx);
  assert.ok(far.has('sv-coast-guard') && !far.has('sv-lake-forest'), 'the Coast Guard outranks the ramp beside it');
  assert.ok(pts.every((p) => p.extra.length === 0), 'no companions far off');
  const close = chartView({ cx: -2900, cz: -24400, mpp: 2, w: 1280, h: 720 });
  const near = placeServices(rows, (x, z, o) => close.toPx(x, z, o), 2);
  const tc = near.get('sv-tahoe-city');
  assert.deepEqual(tc.extra, ['fuel'], 'a fuel dock: its pump, nothing more');
  assert.ok(tc.box[2] - tc.box[0] >= SERVICES.mainPx + SERVICES.extraPx, 'the box covers the pump');
  assert.deepEqual(near.get('sv-lake-forest').extra, [], 'a ramp alone: no companion');
  const sk = placeServices(rows, (x, z, o) => chartView({ cx: 12229, cz: 395, mpp: 2, w: 1280, h: 720 }).toPx(x, z, o), 2).get('sv-ski-run');
  assert.deepEqual(sk.extra, [], 'a marina without fuel: no companion (its pump-out is in the card)');
  assert.ok(near.has('sv-lake-forest') && near.has('sv-coast-guard'), 'up close both stand');
  const head = [tc.x - 5, tc.y - 5, tc.x + 5, tc.y + 5];
  assert.ok(!placeServices(rows, (x, z, o) => close.toPx(x, z, o), 2, [head]).has('sv-tahoe-city'), 'under a pin\'s head: not drawn');
  assert.equal(placeServices([], (x, z, o) => close.toPx(x, z, o), 2).size, 0);
});

test('a name stands past the pump, else beside or above or below the mark', () => {
  const n4 = nameDx(['marina', 'fuel', 'ramp', 'pumpout']), n1 = nameDx(['ramp']), np = nameDx(['marina', 'ramp', 'pumpout']);
  assert.ok(n4.dx >= SERVICES.mainPx / 2 + SERVICES.gapPx + SERVICES.extraPx, `past the pump: ${n4.dx}`);
  assert.ok(n1.dx > SERVICES.mainPx / 2 && n1.dx < n4.dx);
  assert.equal(np.dx, n1.dx, 'no fuel: the name sits by the mark itself');
  assert.equal(n4.align, 'left');
  assert.ok(n4.kind === 'land' && n4.altPx.length >= 8 && n4.altPx.every((s) => s.length === 3));
});

test('drawing: the main mark always, a fuel dock pump only at the closest zoom', () => {
  const calls = [];
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { calls.push(k); }), set: (t, k, v) => { t[k] = v; return true; } });
  const k = { ink: [28, 35, 64], halo: [244, 236, 220] };
  drawSite(g, ['marina', 'fuel', 'ramp', 'pumpout'], 100, 100, k, 6, 'serif');
  const far = calls.filter((c) => c === 'save').length;
  calls.length = 0; drawSite(g, ['marina', 'fuel', 'ramp', 'pumpout'], 100, 100, k, 2, 'serif');
  const close = calls.filter((c) => c === 'save').length, filled = calls.filter((c) => c === 'fill').length;
  calls.length = 0; drawSite(g, ['marina', 'ramp', 'pumpout'], 100, 100, k, 2, 'serif');
  assert.deepEqual([far, close, calls.filter((c) => c === 'save').length], [1, 2, 1]);
  assert.ok(filled >= 1, 'the pump is a filled shape');
  calls.length = 0; drawSite(g, ['cg'], 100, 100, k, 2, 'serif');
  assert.ok(calls.includes('fillText') && calls.includes('strokeText'), 'CG in letters on a halo');
});

test('the Services row: last in the switch, off by default, its label, a stored on remembered', () => {
  assert.equal(LAYERS.filter((l) => l.kind === 'toggle').at(-1).id, 'services');
  assert.deepEqual([layerRow('services').default, layerRow('services').lenses], [false, ['boat']]);
  assert.equal(readSailorRows(null).services, false);
  assert.equal(readSailorRows({ getItem: () => JSON.stringify({ services: true }) }).services, true);
  assert.equal(readSailorRows({ getItem: () => JSON.stringify({ depth: false }) }).services, false, 'a stored set from before the row: off');
  assert.equal(layerRow('services').hint, 'marinas, fuel and ramps');
  assert.match(layerRow('services').icon, /<path d="/);
});

test('the approach: the nearest water deep enough off each site, where Sail here aims; none without a bed', () => {
  const depth = (x, z) => (z < 0 ? 10 : -1);   // water north of z = 0
  const shore = { ...SERVICE_SITES[0], id: 't', x: 0, z: 100 };
  const [a] = withApproach([shore], depth);
  assert.ok(a.at && a.at.z < 0 && Math.hypot(a.at.x, a.at.z - 100) <= 120, `north, just past the shore: ${JSON.stringify(a.at)}`);
  assert.equal(withApproach([shore], () => -5)[0].at, undefined, 'all land: no approach');
  assert.equal(withApproach([shore], null)[0], shore, 'no depth source: the site as it is');
  const rows = buildPois({ services: withApproach([shore], depth) }, { mode: 'play' });
  assert.deepEqual(rows[0].at, a.at, 'the row carries it (aimOf reads row.at)');
});
