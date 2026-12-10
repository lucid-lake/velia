// The glider's helicopter pass (v2/sim/helicopter.js GLIDER_PASS): one R44 below her in the first minutes, never too close.
// A glider circling (28° of bank) or gliding straight over Zephyr Cove at 15:00: a helicopter 3 km or more away is reserved at Launch,
// its leg starts 35 s in and passes her closest about 80–110 s in, 150 m or more of slant away and below her; a pilot who chases it
// at full speed with random banks never gets within 150 m of it with less than 60 m between them; none north of the tours' box, none
// within 10 min of the last, and none out of the tour hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTracks, createHelicopters, MAP_BOX, GLIDER_PASS } from '../sim/helicopter.js';
import { mulberry32 } from '../../src/sim/core/rng.js';

const DEG = Math.PI / 180, ground = () => 0;
const tracks = buildTracks({ groundAt: ground });
const START = { x: 14180, z: -6400, y: 470 };   // over Zephyr Cove's slope, the lake to the west

// a glider: circling at turnDegS (0: straight north) climbing 1 m/s; its pose and the helicopters stepped together for `s` seconds
function fly({ turnDegS = 24, s = 150, hour = 15, start = START, chase = null } = {}) {
  const S = createHelicopters({ tracks, hour, seed: 3 });
  S.post(0.5, { hour });
  const V = 12.5, pass = S.gliderPass({ x: start.x, z: start.z, y: start.y, headingDeg: 0, facingDeg: 270 });
  let x = start.x, z = start.z, y = start.y, h = 0, minSlant = Infinity, worst = Infinity, closeT = null;
  const rnd = mulberry32(7);
  for (let t = 0; t < s; t += 0.25) {
    if (chase) {   // at full speed (20.8 m/s, 2.5 m/s down) straight at the passing helicopter, with random banks on top
      const H = S.helis.find((q) => q.flight === 'glider');
      if (H) h = Math.atan2(H.pose.x - x, -(H.pose.z - z)) + (rnd() - 0.5) * 0.6;
      x += Math.sin(h) * 20.8 * 0.25; z -= Math.cos(h) * 20.8 * 0.25; y -= 2.5 * 0.25;
      S.glider({ x, y, z, vx: Math.sin(h) * 20.8, vy: -2.5, vz: -Math.cos(h) * 20.8, wx: 0, wz: 0, climb: -2.5, headingDeg: h / DEG, turnDegS: 0 }, ground);
    } else {
      const w = turnDegS * DEG; h += w * 0.25; x += Math.sin(h) * V * 0.25; z -= Math.cos(h) * V * 0.25; y += 0.25;
      S.glider({ x, y, z, vx: Math.sin(h) * V, vy: 1, vz: -Math.cos(h) * V, wx: 0, wz: 0, climb: 1, headingDeg: h / DEG, turnDegS }, ground);
    }
    S.post(0.25, { hour });
    for (const H of S.helis) {
      if (H.flight !== 'glider' || !H.pose.on) continue;
      const dH = Math.hypot(H.pose.x - x, H.pose.z - z), slant = Math.hypot(dH, H.pose.y - y);
      if (slant < minSlant) { minSlant = slant; closeT = t; }
      if (dH < GLIDER_PASS.hold.turnM) worst = Math.min(worst, y - H.pose.y);
    }
  }
  return { S, pass, minSlant, closeT, worst };
}

test('a pass: reserved at Launch from 3 km or more, closest about 80–110 s in, 150 m or more of slant, below her', () => {
  for (const turnDegS of [24, -24, 0]) {
    const r = fly({ turnDegS });
    assert.ok(r.pass, `turn ${turnDegS}: a helicopter reserved`);
    assert.ok(r.minSlant >= 150 && r.minSlant < 400, `turn ${turnDegS}: closest slant ${r.minSlant.toFixed(0)} m`);
    assert.ok(r.closeT >= 75 && r.closeT <= 115, `turn ${turnDegS}: closest at ${r.closeT} s`);
    assert.ok(r.worst >= GLIDER_PASS.hold.floorM, `turn ${turnDegS}: within 150 m it was ${r.worst.toFixed(0)} m below her`);
  }
});

test('the guard: a pilot chasing it at full speed never gets within 150 m with less than 60 m between them', () => {
  const r = fly({ chase: true, s: 130 });
  assert.ok(r.pass);
  assert.ok(r.worst >= GLIDER_PASS.hold.floorM, `the gap within 150 m: ${r.worst.toFixed(1)} m`);
});

test('no pass north of the tours\' box, within 10 min of the last, or out of the tour hours', () => {
  const S = createHelicopters({ tracks, hour: 15, seed: 3 });
  assert.equal(S.gliderPass({ x: 15800, z: MAP_BOX.z0 - 1000, y: 700 }), null, 'Sand Harbor: no route mapped there');
  assert.ok(S.gliderPass({ ...START }));
  assert.equal(S.gliderPass({ ...START }), null, 'a second Launch at once');
  const night = createHelicopters({ tracks, hour: 22, seed: 3 });
  assert.equal(night.gliderPass({ ...START }), null, 'at night');
});
