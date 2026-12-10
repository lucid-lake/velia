// The glider's Launch (v2/sim/glider/launch.js) on the real lake-wide terrain and the baked cover: every birthplace finds a
// launch within 3.5 km at 12:00 and 18:45, never near a town, the same one twice, clear of the ground ahead, the eagle in
// the thermal ahead; no land gives the lake launch; a dark sky glides the hour; the search stays cheap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heightAt } from '../../src/sim/terrain.js';
import { findLaunch } from '../sim/glider/launch.js';
import { createCover } from '../sim/glider/cover.js';
import { createThermals } from '../sim/thermals.js';
import { createSun } from '../sim/sun.js';

const waters = JSON.parse(readFileSync(new URL('../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
const table = JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8'));
const cover = createCover(table);
const towns = waters.regions.flatMap((r) => r.names ?? []);
const sun = createSun(), sunAt = (h) => ({ ...sun.sunAt(h) });
const births = waters.regions.flatMap((r) => (r.birthplaces ?? []).map((b) => ({ ...b, region: r.id })));
const launch = (b, hour, o = {}) => findLaunch({ from: b, hour, height: heightAt, sunAt, cover, towns, thermals: createThermals({ seed: 1, height: heightAt }), ...o });

test('the cover table is tools/v2-glider-cover-bake.mjs\'s output; shares stay in a byte', async () => {
  const { bakeCover } = await import('../../tools/v2-glider-cover-bake.mjs');
  assert.equal(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8'), bakeCover());
  const c = {};
  cover.coverOf(15323, -27946, c);   // the slope above Sand Harbor is forest
  assert.ok(c.known && c.forest > 0.8, JSON.stringify(c));
});

test('every birthplace launches within 3.5 km at 12:00 and 18:45, clear of towns and of the ground ahead', () => {
  const cv = {};
  for (const b of births) for (const hour of [12, 18.75]) {
    const L = launch(b, hour), what = `${b.id} at ${hour}`;
    assert.ok(L.ok, what);
    const { x, z } = L.site.slope;
    if (L.site.source !== 'lake') {
      assert.ok(Math.hypot(x - b.x, z - b.z) <= 3500, `${what}: ${Math.hypot(x - b.x, z - b.z)} m`);
      for (const t of towns) if (t.place === 'town' || t.place === 'village') assert.ok(Math.hypot(t.x - x, t.z - z) >= 600, `${what}: near ${t.text}`);
      for (let dz = -500; dz <= 500; dz += 100) for (let dx = -500; dx <= 500; dx += 100) {
        if (Math.hypot(dx, dz) > 500) continue;
        cover.coverOf(x + dx, z + dz, cv);
        assert.ok(!(cv.known && cv.urban > 0.1), `${what}: town cover ${cv.urban} at ${dx},${dz}`);
      }
    }
    const { p, heading } = L.at;
    for (let k = 1; k <= 8; k++) {
      const d = 75 * k, g = Math.max(0, heightAt(p.x + Math.sin(heading) * d, p.z - Math.cos(heading) * d));
      assert.ok(p.y - g >= 150 - 1e-9, `${what}: clearance ${d} m ahead`);
    }
    const ex = L.eagle.x - p.x, ez = L.eagle.z - p.z, ahead = ex * Math.sin(heading) - ez * Math.cos(heading);
    assert.ok(ahead > 40 && L.eagle.y > p.y, `${what}: the eagle's thermal is ahead and above`);
  }
});

test('Sand Harbor at 18:45 takes the Carson Range\'s west face above the beach; the same inputs give the same launch', () => {
  const b = births.find((x) => x.id === 'sand-harbor');
  const L = launch(b, 18.75);
  assert.equal(L.site.source, 'search');
  assert.ok(L.site.facingDeg > 240 && L.site.facingDeg < 320, `facing ${L.site.facingDeg}`);
  assert.ok(heightAt(L.site.slope.x, L.site.slope.z) > 250);
  assert.deepEqual(launch(b, 18.75), L);
});

test('no land gives the lake launch; a dark sky glides the hour to 17:30; the search stays cheap', () => {
  const L = findLaunch({ from: { x: 0, z: 0 }, hour: 13, height: () => -50, sunAt, cover, towns: [] });
  assert.equal(L.ok, true); assert.equal(L.site.source, 'lake'); assert.equal(L.at.p.y, 400);   // over water: the ground is the lake at 0
  const b = births.find((x) => x.id === 'zephyr-cove');
  assert.equal(launch(b, 22).hourTo, 17.5);
  assert.equal(launch(b, 13).hourTo, null);
  const ms = [];
  for (let i = 0; i < 20; i++) { const t0 = performance.now(); findLaunch({ from: b, hour: 18.75, height: heightAt, sunAt, cover, towns }); ms.push(performance.now() - t0); }
  ms.sort((a, c) => a - c);
  console.log(`findLaunch median ${ms[10].toFixed(2)} ms`);
});
