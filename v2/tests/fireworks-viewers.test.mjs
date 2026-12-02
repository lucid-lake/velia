// South Lake's show night on its shore (v2/sim/fireworksViewers.js, the bake tools/v2-fireworks-viewers.mjs): the beaches' people on
// the sand by the water, the campground fires in the trees behind, the spectators' boats at anchor outside the barges' fallout ring
// with their anchor lights; and the paddle-wheeler's fireworks cruise (sim/fireworksSite.js PADDLE_CRUISE). Behaviour only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VIEWERS, viewerLamps, viewerBoats, anchorLights, VIEWER } from '../sim/fireworksViewers.js';
import { bake, terrainSampler, FLEET, PERSON_Y } from '../../tools/v2-fireworks-viewers.mjs';
import { southSite, paddleHold, paddleCruiseOn, PADDLE_CRUISE } from '../sim/fireworksSite.js';
import { createPaddleWheeler, paddleRoute } from '../sim/paddleWheeler.js';
import { trafficOf } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { GLOW_FLOATS } from '../sim/night.js';
import { lampLevels } from '../sim/fireworks.js';

const T = await terrainSampler();

test('the shipped file is the bake\'s (deterministic)', async () => {
  assert.deepEqual(await bake(), VIEWERS);
});

test('the people stand on the beaches by the water; the fires burn in the campgrounds behind them', () => {
  assert.ok(VIEWERS.beaches.length >= 8);
  for (const b of VIEWERS.beaches) for (const [x, y, z] of b.people) {
    const h = -T.depthAt(x, z), s = T.shoreAt(x, z);
    assert.ok(h > 0.2 && s >= 2 && s <= 42, `${b.id}: on the beach (${h.toFixed(1)} m up, ${s.toFixed(0)} m from the water)`);
    assert.ok(Math.abs(y - h - PERSON_Y) < 0.2, `${b.id}: the point at a person's height`);
  }
  for (const [x, , z] of VIEWERS.campfires) assert.ok(T.shoreAt(x, z) >= 85, `a fire ${T.shoreAt(x, z).toFixed(0)} m back from the water`);
});

test('the spectators\' boats lie at anchor round the barges, outside the fallout ring, in water to anchor in', () => {
  const site = southSite();
  assert.ok(VIEWERS.boats.length >= 40);
  for (const [x, z] of VIEWERS.boats) {
    for (const b of site.barges) assert.ok(Math.hypot(b.x - x, b.z - z) >= FLEET.ringM[0] - 0.5);
    assert.ok(T.depthAt(x, z) >= FLEET.depthM - 0.2, `${T.depthAt(x, z).toFixed(1)} m`);
    assert.ok(Math.hypot(site.centre[0] - x, site.centre[1] - z) <= FLEET.ringM[1] + 1);
  }
});

test('the phone tier keeps about half; the lamps are the three viewer kinds; the level rises once the show runs', () => {
  const d = viewerLamps(VIEWERS, { tier: 'desktop' }), p = viewerLamps(VIEWERS, { tier: 'phone' });
  assert.ok(p.length < d.length * 0.6 && p.length > d.length * 0.4, `${p.length} of ${d.length}`);
  assert.ok(viewerBoats(VIEWERS, { tier: 'phone' }).length <= Math.ceil(VIEWERS.boats.length / 2));
  assert.deepEqual([...new Set(d.map((l) => l.kind))].sort(), [5, 6, 7]);
  assert.ok(d.length < 700, `${d.length} points: cheap`);
  assert.equal(lampLevels(null, 0).viewers, 0, 'none by day');
  assert.ok(lampLevels(10, 1).viewers > lampLevels(null, 1).viewers, 'more during the show');
});

test('their anchor lights: none by day, the nearest boats first, never past the room or the cap', () => {
  const boats = viewerBoats(VIEWERS), out = new Float32Array(72 * GLOW_FLOATS), eye = [12546, 2, -2400];
  assert.equal(anchorLights(out, 0, { boats, eye, sunElevDeg: 20 }), 0);
  const n = anchorLights(out, 0, { boats, eye, sunElevDeg: -12 });
  assert.equal(n, Math.min(VIEWER.anchorMax, boats.length));
  const d = (k) => Math.hypot(out[k * GLOW_FLOATS] - eye[0], out[k * GLOW_FLOATS + 2] - eye[2]);
  for (let k = 1; k < n; k++) assert.ok(d(k) >= d(k - 1) - 1e-6);
  assert.ok(out[3] < 0, 'a far point light (render/night.js)');
  assert.equal(anchorLights(out, 70 * GLOW_FLOATS, { boats, eye, sunElevDeg: -12 }), 2, 'the room left');
});

test('the paddle-wheeler\'s fireworks cruise: her hold on the lake side of the barges, clear of them and the fleet', () => {
  const site = southSite(), h = paddleHold(site);
  assert.ok(T.depthAt(h.x, h.z) > 15, `${T.depthAt(h.x, h.z).toFixed(1)} m at her hold`);
  for (const b of site.barges) assert.ok(Math.hypot(b.x - h.x, b.z - h.z) > 900);
  for (const [x, z] of VIEWERS.boats) assert.ok(Math.hypot(x - h.x, z - h.z) > 100);
  assert.equal(paddleCruiseOn(21.75), true); assert.equal(paddleCruiseOn(13), false); assert.equal(paddleCruiseOn(PADDLE_CRUISE.hours[1] + 0.1), false);
});

test('she steers to her hold, stops there facing the show, then rejoins her route; a cut places her at once', () => {
  const route = paddleRoute(trafficOf(CURRENT_WATERS, 'paddle')[0]), h = paddleHold();
  const depthAt = (x, z) => T.depthAt(x, z);
  const S = createPaddleWheeler({ route, hour: 13, seed: 1, depthAt });
  S.setHold(h);
  assert.equal(S.boat.mode, 'outbound');
  let t = 0;
  for (; t < 3600 && S.boat.mode !== 'hold'; t += 0.5) S.post(0.5);
  assert.equal(S.boat.mode, 'hold', `held after ${t} s`);
  for (let k = 0; k < 240; k++) S.post(0.5);
  assert.ok(Math.hypot(S.boat.x - h.x, S.boat.z - h.z) < 40, 'at her hold');
  assert.ok(S.boat.v < 0.1, 'stopped');
  const err = Math.abs((((S.boat.heading * 180 / Math.PI - h.headingDeg) % 360) + 540) % 360 - 180);
  assert.ok(err < 10, `facing the show (${err.toFixed(1)} deg off)`);
  S.setHold(null);
  assert.equal(S.boat.mode, 'run');
  for (let k = 0; k < 600; k++) S.post(0.5);
  assert.ok(S.boat.v > 1, 'under way on her route again');
  const C = createPaddleWheeler({ route, hour: 13, seed: 1, depthAt });
  C.setHold(h, { snap: true });
  assert.equal(C.boat.mode, 'hold'); assert.ok(Math.hypot(C.boat.x - h.x, C.boat.z - h.z) < 1e-6);
});
