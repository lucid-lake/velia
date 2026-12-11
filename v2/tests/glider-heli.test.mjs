// The glider's helicopter pass (v2/sim/helicopter.js GLIDER_PASS): one R44 below her in her first half minute, never too close.
// A glider over Zephyr Cove at 15:00 flying straight on to the launch column for 9 s and then circling it either way (24°/s), or
// gliding straight: a helicopter 3 km or more away is put on its leg at Launch and passes her closest 15–35 s in, 150 m or more of
// slant away and below her; circling the way the pass was aimed for (the eagle's), her chase camera sees it side-on: in view 4 s or
// more at 40 px or more, and over the real Zephyr Cove slope it is seen against the lake; a pilot who chases it at full speed with random banks never gets within 150 m of it with less than 50 m
// between them; none north of the tours' box, none within 10 min of the last, and none out of the tour hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTracks, createHelicopters, MAP_BOX, GLIDER_PASS } from '../sim/helicopter.js';
import { mulberry32 } from '../../src/sim/core/rng.js';
import { heightAt } from '../../src/sim/terrain.js';

const DEG = Math.PI / 180, ground = () => 0;
const tracks = buildTracks({ groundAt: ground });
const START = { x: 14180, z: -6400, y: 470 };   // over Zephyr Cove's slope, the lake to the west
const JOIN = 9, V = 12.5, COLUMN = { x: START.x, z: START.z - V * JOIN };   // the launch column 9 s of flight north of her

// a glider: circling at turnDegS (0: straight north) climbing 1 m/s; its pose and the helicopters stepped together for `s` seconds
// the helicopter's size on her chase camera's screen (px, 1280 × 720, the 50° lens, the camera 18 m behind her, 6 m up, 10° down), 0 out of view
function onScreen(P, x, y, z, h) {
  const ex = x - Math.sin(h) * 18, ez = z + Math.cos(h) * 18, ey = y + 6, p = -10 * DEG;
  const f = [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)], r = [Math.cos(h), 0, Math.sin(h)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [P.x - ex, P.y - ey, P.z - ez], zc = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], k = 360 / Math.tan(25 * DEG);
  if (zc <= 0) return 0;
  const sx = k * (d[0] * r[0] + d[2] * r[2]) / zc, sy = k * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / zc;
  return Math.abs(sx) < 640 && Math.abs(sy) < 360 ? (k * 11.66) / Math.hypot(...d) : 0;
}

function fly({ turnDegS = 24, s = 60, hour = 15, start = START, chase = null, side = 1, column = COLUMN, groundAt = ground } = {}) {
  const S = createHelicopters({ tracks, hour, seed: 3 });
  S.post(0.5, { hour });
  const pass = S.gliderPass({ x: start.x, z: start.z, y: start.y, headingDeg: 0, facingDeg: 270, speedMs: V, column: turnDegS ? column : null, side }, groundAt);
  let x = start.x, z = start.z, y = start.y, h = 0, minSlant = Infinity, worst = Infinity, closeT = null, seen = 0, close = null;
  const rnd = mulberry32(7);
  for (let t = 0; t < s; t += 0.25) {
    if (chase) {   // at full speed (20.8 m/s, 2.5 m/s down) straight at the passing helicopter, with random banks on top
      const H = S.helis.find((q) => q.flight === 'glider');
      if (H) h = Math.atan2(H.pose.x - x, -(H.pose.z - z)) + (rnd() - 0.5) * 0.6;
      x += Math.sin(h) * 20.8 * 0.25; z -= Math.cos(h) * 20.8 * 0.25; y -= 2.5 * 0.25;
      S.glider({ x, y, z, vx: Math.sin(h) * 20.8, vy: -2.5, vz: -Math.cos(h) * 20.8, wx: 0, wz: 0, climb: -2.5, headingDeg: h / DEG, turnDegS: 0 }, ground);
    } else {
      const w = t >= JOIN ? turnDegS * DEG : 0; h += w * 0.25; x += Math.sin(h) * V * 0.25; z -= Math.cos(h) * V * 0.25; y += 0.25;
      S.glider({ x, y, z, vx: Math.sin(h) * V, vy: 1, vz: -Math.cos(h) * V, wx: 0, wz: 0, climb: 1, headingDeg: h / DEG, turnDegS: w / DEG }, groundAt);
    }
    S.post(0.25, { hour });
    for (const H of S.helis) {
      if (H.flight !== 'glider' || !H.pose.on) continue;
      const dH = Math.hypot(H.pose.x - x, H.pose.z - z), slant = Math.hypot(dH, H.pose.y - y);
      if (slant < minSlant) { minSlant = slant; closeT = t; close = { eye: [x - Math.sin(h) * 18, y + 6, z + Math.cos(h) * 18], at: [H.pose.x, H.pose.y, H.pose.z] }; }
      if (dH < GLIDER_PASS.hold.turnM) worst = Math.min(worst, y - H.pose.y);
      if (!chase && onScreen(H.pose, x, y, z, h) >= 40) seen += 0.25;
    }
  }
  return { S, pass, minSlant, closeT, worst, seen, close };
}

test('a pass: on its leg at Launch from 3 km or more, closest 15–35 s in, 150 m or more of slant, below her', () => {
  for (const [turnDegS, side] of [[24, 1], [-24, -1], [-24, 1], [0, 1]]) {
    const r = fly({ turnDegS, side }), what = `turn ${turnDegS}, aimed for ${side}`;
    assert.ok(r.pass, `${what}: a helicopter on its leg`);
    assert.ok(r.minSlant >= 150 && r.minSlant < 400, `${what}: closest slant ${r.minSlant.toFixed(0)} m`);
    assert.ok(r.closeT >= 15 && r.closeT <= 35, `${what}: closest at ${r.closeT} s`);
    assert.ok(r.worst >= GLIDER_PASS.hold.floorM, `${what}: within 150 m it was ${r.worst.toFixed(0)} m below her`);
  }
});

test('circling the way it was aimed for, her chase camera sees it side-on: 40 px or more for 4 s or more', () => {
  for (const [turnDegS, side] of [[24, 1], [-24, -1]]) {
    const r = fly({ turnDegS, side });
    assert.ok(r.seen >= 4, `turn ${turnDegS}: ${r.seen} s at 40 px or more`);
  }
});

test('her circle 50 m off the column it was aimed at: the pass re-aims where it crosses, and her camera still holds it 4 s or more at 40 px', () => {
  const r = fly({ turnDegS: 24, side: 1, column: { x: COLUMN.x - 45, z: COLUMN.z + 20 } });
  assert.ok(r.seen >= 4, `${r.seen} s at 40 px or more`);
  assert.ok(r.minSlant >= 150, `closest slant ${r.minSlant.toFixed(0)} m`);
});

test('over the real Zephyr Cove slope, at its closest the helicopter is seen against the lake: the chase camera\'s line through it meets water', () => {
  const r = fly({ turnDegS: 24, side: 1, groundAt: heightAt });
  assert.ok(r.pass && r.close, 'a pass');
  const [ex, ey, ez] = r.close.eye, [hx, hy, hz] = r.close.at, d = Math.hypot(hx - ex, hy - ey, hz - ez);
  let hit = null;
  for (let k = 1; k < 4000 && !hit; k++) { const t = 1 + k / d, x = ex + (hx - ex) * t, y = ey + (hy - ey) * t, z = ez + (hz - ez) * t; if (y <= Math.max(0, heightAt(x, z))) hit = { x, z, h: heightAt(x, z) }; }
  assert.ok(hit && hit.h < 0, `the line through it meets ${hit ? `ground ${hit.h.toFixed(0)} m up at (${hit.x.toFixed(0)}, ${hit.z.toFixed(0)})` : 'nothing'}`);
});

test('the guard: a pilot chasing it at full speed never gets within 150 m with less than 50 m between them', () => {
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
