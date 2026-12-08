// The dinner cruise at the default start: Zephyr Cove's paddle-wheeler leaves at 17:50, runs the east and south shore (the real dinner
// cruises run toward Emerald Bay along the south shore) and lies off Ski Run, lit, through the dusk, so a player who starts
// Off Ski Run at 18:45 finds her about 450 m off the starboard quarter, in the default view's right third, with open water between. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createPaddleWheeler, paddleRoute, paddleLaps, paddleLapS, paddleRunFor } from '../sim/paddleWheeler.js';
import { lifeOf } from '../sim/lakeLife.js';
import { trafficOf, birthplaceRows, castOf } from '../sim/regions.js';
import { decodePlanGrid, planChart } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';
import { birthPose } from '../sim/birthplace.js';
import { dayWind } from '../../src/sim/wind.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const W = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const C = planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/ui/planChart.bin'))))), chartInputs(JSON.parse(readFileSync(resolve(ROOT, 'v2/cruise/chartWorld.json'), 'utf8'))));
const depthAt = (x, z) => C.depthAt(x, z);
const ROW = trafficOf(W, 'paddle')[0], SKI = birthplaceRows(W).find((b) => b.id === 'ski-run');
const LIFE = lifeOf(castOf(W).find((c) => c.id === ROW.id), { lapS: paddleLapS(ROW) });

test('from 18:30 to 19:15 the dinner paddle-wheeler is 300 to 900 m off Off Ski Run, in open water with no shore between', () => {
  const S = createPaddleWheeler({ route: paddleRoute(ROW), laps: paddleLaps(ROW), life: LIFE, K: paddleRunFor(ROW), depthAt, hour: 18.5, seed: 1 });
  let h = 18.5, seen = 0;
  for (let t = 0; t < 45 * 60; t++) {
    S.post(1, null, { hour: h }); h += 1 / 3600;
    if (t % 30) continue;
    const b = S.boat, d = Math.hypot(b.x - SKI.x, b.z - SKI.z);
    assert.ok(d >= 300 && d <= 900, `${h.toFixed(2)} h: ${d.toFixed(0)} m off`);
    for (let k = 1; k < 40; k++) assert.ok(depthAt(SKI.x + (b.x - SKI.x) * k / 40, SKI.z + (b.z - SKI.z) * k / 40) > 1, `${h.toFixed(2)} h: shore between`);
    if (Math.abs(h - 18.75) < 0.005) assert.equal(b.mode, 'stop', 'at the default start she lies off Ski Run, lit (a stop, not on her pier)');
    seen++;
  }
  assert.ok(seen > 70);
});

test('the first-minute rule at 18:45 leaves her 300 to 900 m off, in the default view (the right third of the frame)', () => {
  for (const seed of [1, 2, 3]) {
    const pose = birthPose(SKI, { windDeg: dayWind(18.75, { seed }).dirDeg, depthAt });
    const S = createPaddleWheeler({ route: paddleRoute(ROW), laps: paddleLaps(ROW), life: LIFE, K: paddleRunFor(ROW), depthAt, hour: 18.75, seed, birth: { x: pose.x, z: pose.z, headingDeg: pose.headingDeg, look: SKI.look } });
    const b = S.boat, d = Math.hypot(b.x - SKI.x, b.z - SKI.z), brg = (Math.atan2(b.x - SKI.x, -(b.z - SKI.z)) * 180 / Math.PI + 360) % 360, off = ((brg - pose.headingDeg + 540) % 360) - 180;
    assert.ok(d >= 300 && d <= 900, `seed ${seed}: ${d.toFixed(0)} m`);
    assert.ok(off > 20 && off < 60, `seed ${seed}: ${off.toFixed(0)} degrees right of the bow`);
  }
});
