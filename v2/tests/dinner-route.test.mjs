// The dinner cruise at the default start: Zephyr Cove's paddle-wheeler leaves at 17:50, runs the east and south shore (the real dinner
// cruises run toward Emerald Bay along the south shore) and lies off Ski Run, lit, through the dusk, so a player who starts
// Off Ski Run at 18:45 finds her about 1.6 km off to the north-north-west with open water between, a short look left of the bow. Behaviour only.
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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const W = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const C = planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/ui/planChart.bin'))))), chartInputs(JSON.parse(readFileSync(resolve(ROOT, 'v2/cruise/chartWorld.json'), 'utf8'))));
const depthAt = (x, z) => C.depthAt(x, z);
const ROW = trafficOf(W, 'paddle')[0], SKI = birthplaceRows(W).find((b) => b.id === 'ski-run');
const LIFE = lifeOf(castOf(W).find((c) => c.id === ROW.id), { lapS: paddleLapS(ROW) });

test('from 18:30 to 19:15 the dinner paddle-wheeler is 1.5 to 3 km off Off Ski Run, in open water with no shore between', () => {
  const S = createPaddleWheeler({ route: paddleRoute(ROW), laps: paddleLaps(ROW), life: LIFE, K: paddleRunFor(ROW), depthAt, hour: 18.5, seed: 1 });
  let h = 18.5, seen = 0;
  for (let t = 0; t < 45 * 60; t++) {
    S.post(1, null, { hour: h }); h += 1 / 3600;
    if (t % 30) continue;
    const b = S.boat, d = Math.hypot(b.x - SKI.x, b.z - SKI.z);
    assert.ok(d >= 1500 && d <= 3000, `${h.toFixed(2)} h: ${d.toFixed(0)} m off`);
    for (let k = 1; k < 40; k++) assert.ok(depthAt(SKI.x + (b.x - SKI.x) * k / 40, SKI.z + (b.z - SKI.z) * k / 40) > 1, `${h.toFixed(2)} h: shore between`);
    if (Math.abs(h - 18.75) < 0.005) assert.equal(b.mode, 'stop', 'at the default start she lies off Ski Run, lit (a stop, not on her pier)');
    seen++;
  }
  assert.ok(seen > 70);
});
