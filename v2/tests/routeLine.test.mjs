// The route's line on the live chart (v2/ui/routeLine.js): from inside Emerald Bay to waypoints on the open lake, every leg follows the
// planner's own bends (src/ui/chartplotterData.js routePlan over the whole-lake chart's findPath): out through the narrows, never over
// land; with NAV on the route the leg to the active waypoint is left to the pilot's line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { OUT } from '../../tools/v2-plan-bake.mjs';
import { decodePlanGrid, planChart } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';
import { findPath } from '../../src/sim/modes/chill/navigator.js';
import { routePlan } from '../../src/ui/chartplotterData.js';
import { chillWorld } from '../../src/modes/chill/sim.js';
import { CHILL } from '../../src/sim/modes/chill/params.js';
import { CHANNEL, channelAt } from '../terrain/channel.js';
import { routeLine } from '../ui/routeLine.js';

const WORLD = JSON.parse(readFileSync(new URL('../cruise/chartWorld.json', import.meta.url), 'utf8'));
const chart = planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(OUT)))), chartInputs(WORLD));
const W = chillWorld({ seed: 1, hour: parseFloat(CHILL.hour) });
const BOAT = { x: 1300, z: -950 };   // inside the narrows, at the bay's end of the channel; the open lake due east is behind the point
const ROUTE = [{ x: 4000, z: -1000 }, { x: 3200, z: -3000 }, { x: 3000, z: -5000 }, { x: 6500, z: -2000 }];
const env = { windFrom: 0, twsKn: 10, path: (a, b) => findPath(chart, a, b), depthAt: chart.depthAt, gates: chart.gates, t: 0 };
const paths = (plan, from = 0) => ROUTE.map((_, i) => (i < from ? null : plan.legs[i - from]?.path ?? null));
// the least depth every 10 m along a polyline
function least(P) {
  let d = Infinity;
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 10));
    for (let k = 0; k <= n; k++) d = Math.min(d, -W.terrain.heightAt(ax + (bx - ax) * k / n, az + (bz - az) * k / n));
  }
  return d;
}

test('a route from inside Emerald Bay to the open lake draws out through the narrows, never over land', () => {
  assert.ok(least([[BOAT.x, BOAT.z], [ROUTE[0].x, ROUTE[0].z]]) < 0, 'the straight line to waypoint 1 crosses land (the case)');
  const plan = routePlan(BOAT, ROUTE, env);
  for (const active of [false, true]) {
    const L = routeLine(BOAT, { pts: ROUTE, active, leg: 0, paths: paths(plan) });
    assert.deepEqual(L[0], [BOAT.x, BOAT.z], 'from the boat');
    for (const w of ROUTE) assert.ok(L.some((q) => Math.hypot(q[0] - w.x, q[1] - w.z) < 1), `through (${w.x}, ${w.z})`);
    const d = least(L);
    assert.ok(d > 1, `the least depth under the line ${d.toFixed(1)} m (active ${active})`);
    const end = channelAt(...CHANNEL.pts.at(-1)).along;
    assert.ok(L.some((q) => channelAt(q[0], q[1]).d < 40 && channelAt(q[0], q[1]).along >= end - 20), 'down the channel to its lake end');
  }
});

test('the boat moved on: the leg from her joins the bend path where she is; NAV on: the route line starts at the active waypoint', () => {
  const plan = routePlan(BOAT, ROUTE, env), here = { x: 1540, z: -1157 };   // half way down the channel
  const L = routeLine(here, { pts: ROUTE, active: true, leg: 0, paths: paths(plan) });
  assert.deepEqual(L[0], [here.x, here.z]);
  assert.ok(least(L) > 1, `no land from her place (${least(L).toFixed(1)} m)`);
  const nav = [[here.x, here.z], [1720, -1360], [4000, -1000]];
  const N = routeLine(here, { pts: ROUTE, active: true, leg: 0, paths: paths(plan) }, nav);
  assert.deepEqual(N[0], [ROUTE[0].x, ROUTE[0].z], 'the pilot\'s line draws the leg to waypoint 1');
  assert.ok(least(N) > 1);
  // a stale bend path (its end not at its waypoint) is not drawn as that leg
  const S = routeLine(BOAT, { pts: ROUTE, active: false, paths: [[[0, 0], [10, 10]], null, null, null] });
  assert.deepEqual(S.slice(0, 2), [[BOAT.x, BOAT.z], [ROUTE[0].x, ROUTE[0].z]]);
});
