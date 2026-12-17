// The glider's Launch (v2/sim/glider/launch.js) on the real lake-wide terrain and the baked cover: every birthplace finds a
// launch within 3.5 km at 12:00 and 18:45, never near a town, the same one twice, clear of the ground ahead, starting on the
// circle round the eagle's thermal (its core on her right, a roll-in ahead); no land gives the lake launch; a dark sky glides the
// hour; the search stays cheap; a start picked to launch from flies from a launch of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heightAt } from '../../src/sim/terrain.js';
import { findLaunch, LAUNCH } from '../sim/glider/launch.js';
import { createCover } from '../sim/glider/cover.js';
import { createThermals } from '../sim/thermals.js';
import { createSun } from '../sim/sun.js';
import { createAir } from '../sim/glider/lift.js';
import { POLARS } from '../sim/glider/polars.js';
import { gliderSitesOf } from '../sim/regions.js';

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
    const ex = L.eagle.x - p.x, ez = L.eagle.z - p.z, ahead = ex * Math.sin(heading) - ez * Math.cos(heading), right = ex * Math.cos(heading) + ez * Math.sin(heading);
    assert.ok(Math.abs(right - LAUNCH.circleM) < 1e-6 && Math.abs(ahead - LAUNCH.rollInM) < 1e-6 && L.eagle.y > p.y,
      `${what}: she starts on the eagle's circle, its core ${right.toFixed(1)} m to her right and ${ahead.toFixed(1)} m ahead, the eagle above`);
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
  for (const h of [20, 20.25, 20.5, 20.75]) assert.equal(launch(b, h).hourTo, null, `the sunset is flown at its own hour (${h} h)`);
  assert.equal(launch(b, 21).hourTo, 17.5, 'past the civil dusk');
  assert.equal(launch(b, 13).hourTo, null);
  const ms = [];
  for (let i = 0; i < 20; i++) { const t0 = performance.now(); findLaunch({ from: b, hour: 18.75, height: heightAt, sunAt, cover, towns }); ms.push(performance.now() - t0); }
  ms.sort((a, c) => a - c);
  console.log(`findLaunch median ${ms[10].toFixed(2)} ms`);
});

test('the launch aims at the core as the air leans it: by the wind at its source, not at the boat', () => {
  const b = births.find((x) => x.id === 'zephyr-cove');
  const windAt = (x) => (x < 13500 ? { vx: 1, vz: 0 } : { vx: 5, vz: -4 });   // a light breeze on the water, a stronger one on the slope
  const thermals = createThermals({ seed: 1, height: heightAt });
  const L = findLaunch({ from: b, hour: 15, height: heightAt, sunAt, cover, towns, thermals, windAt });
  const air = createAir({ windField: { sample: (x, z) => ({ ...windAt(x, z), speed: Math.hypot(windAt(x, z).vx, windAt(x, z).vz) }) }, height: heightAt, thermals,
    sun: () => sunAt(15), hour: () => 15, tReal: () => 0 });
  air.frame(L.at.p);
  const out = [], n = air.cues(L.at.p, out, 6), c = out.slice(0, n).find((q) => q.launch), y = L.at.p.y;
  assert.ok(c, 'the pinned column is a cue');
  const cx = c.x + c.leanX * (y - c.y0), cz = c.z + c.leanZ * (y - c.y0);
  assert.ok(Math.hypot(cx - L.eagle.x, cz - L.eagle.z) < 0.5, `the column at her height ${Math.hypot(cx - L.eagle.x, cz - L.eagle.z).toFixed(1)} m from where the launch put it`);
});

test('South Lake and Zephyr Cove take their authored launches: the launch thermal over forest, never over town (the search found no slope from South Lake and put it over Stateline)', async () => {
  const { gliderSitesOf } = await import('../sim/regions.js');
  const sites = gliderSitesOf(waters), cv = {};
  for (const id of ['ski-run', 'harbour', 'zephyr-cove']) for (const hour of [12, 18.75]) {
    const b = births.find((x) => x.id === id), L = launch(b, hour, { sites });
    assert.equal(L.site.source, 'authored', `${id} at ${hour}`);
    cover.coverOf(L.eagle.x, L.eagle.z, cv);
    assert.ok(cv.known && cv.urban <= 0.1 && heightAt(L.eagle.x, L.eagle.z) > 60, `${id} at ${hour}: the thermal over ${JSON.stringify(cv)}`);
  }
  const ski = launch(births.find((x) => x.id === 'ski-run'), 18.75);
  cover.coverOf(ski.eagle.x, ski.eagle.z, cv);
  assert.ok(ski.site.source === 'lake' && cv.urban > 0.5, 'without the rows: the lake launch, its thermal over the town');
  const far = launch(births.find((x) => x.id === 'tahoe-city'), 12, { sites });
  assert.notEqual(far.site.source, 'authored', 'an authored launch past 3.5 km is not taken');
});

test('the launch heads where the chase view holds the lake, a low sun out of the frame', async () => {
  const { gliderSitesOf } = await import('../sim/regions.js');
  const sites = gliderSitesOf(waters);
  // the water's share of the chase view's lower part (3° to 34° under the horizon), 1° apart
  const share = (p, hd) => { let w = 0, n = 0; for (let a = 3; a <= 34; a++, n++) { const d = p.y / Math.tan(a * Math.PI / 180); if (heightAt(p.x + Math.sin(hd) * d, p.z - Math.cos(hd) * d) < 0) w++; } return w / n; };
  for (const [id, hour, min] of [['zephyr-cove', 15, 0.6], ['zephyr-cove', 18.75, 0.4], ['sand-harbor', 15, 0.9], ['sand-harbor', 18.75, 0.9], ['fannette', 12, 0.5], ['tahoe-city', 12, 0.5], ['ski-run', 12, 0.4]]) {
    const L = launch(births.find((x) => x.id === id), hour, { sites });
    assert.ok(share(L.at.p, L.at.heading) >= min, `${id} at ${hour}: lake ${share(L.at.p, L.at.heading).toFixed(2)} of the view`);
    const s = sunAt(hour);
    if (s.elevDeg < LAUNCH.view.sunHighDeg) {
      const az = Math.atan2(s.x, -s.z), off = Math.abs(Math.atan2(Math.sin(L.at.heading - az), Math.cos(L.at.heading - az)));
      assert.ok(off >= LAUNCH.view.sunOffDeg * Math.PI / 180 - 1e-9, `${id} at ${hour}: the low sun ${(off * 180 / Math.PI).toFixed(0)}° off the view`);
    }
  }
});

test('a start picked to launch from flies from its own launch: two starts of one bay never share a slope, in any craft', () => {
  const sites = gliderSitesOf(waters);
  const own = (b, hour, polar) => launch(b, hour, { sites, polar: POLARS[polar], others: births.filter((o) => o !== b) });
  for (const hour of [12, 18.75]) for (const polar of ['hang', 'para', 'sailplane']) {
    const got = new Map(births.map((b) => [b.id, own(b, hour, polar)]));
    for (const b of births) {
      const { x, z } = got.get(b.id).site.slope, d = Math.hypot(x - b.x, z - b.z);
      for (const o of births) if (o !== b) assert.ok(Math.hypot(x - o.x, z - o.z) >= d, `${polar} ${hour} ${b.id}: its launch is nearer ${o.id}`);
      for (const o of births) if (o !== b && Math.hypot(o.x - b.x, o.z - b.z) < 4000) {
        const p = got.get(b.id).at.p, q = got.get(o.id).at.p;
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 1000, `${polar} ${hour}: ${b.id} and ${o.id} launch ${Math.round(Math.hypot(p.x - q.x, p.z - q.z))} m apart`);
      }
    }
  }
  const fannette = births.find((b) => b.id === 'fannette'), narrows = births.find((b) => b.id === 'narrows');
  assert.equal(own(fannette, 12, 'hang').site.id, 'emerald-north', 'Off Fannette keeps the north wall of Emerald Bay');
  assert.notEqual(own(narrows, 12, 'hang').site.id, 'emerald-north', 'the narrows flies from its own');
  assert.equal(launch(narrows, 12, { sites }).site.id, 'emerald-north', 'from the boat (no start picked) the nearest authored launch, as before');
});
