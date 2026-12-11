// The glider's helicopter pass (v2/sim/helicopter.js GLIDER_PASS): one R44 below her in her first half minute, never too close.
// A glider over Zephyr Cove at 15:00 on the launch column's circle, flying straight 1 s and then circling it either way (24°/s,
// climbing 2 m/s), or gliding straight: a helicopter 3 km or more away is put on its leg at Launch and crosses her view 15–35 s in,
// 150 m or more of slant away and below her; circling the way the pass was aimed for (the eagle's), her chase camera sees its 9 m
// body side-on crossing her view 4 s or more at 33 px or more, 37 px or more at its nearest (the slant floor allows 42 at most; the
// guard keeps 10 m over it),
// and from the game's own Launch over the real Zephyr Cove slope it crosses her view (28 px or more) 4 s or more, the lake behind it
// all that time, its gap under her held; at its key moment her view toward it lies past the slope's facing the way she turns; its
// orbit is level over spurs and gullies; in a 9 m/s wind the orbit drifts with her circle; a pilot who chases it at full speed with random banks never
// gets within 150 m of it with less than 50 m between them; none north of the tours' box, none within 10 min of the last, and none
// out of the tour hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTracks, createHelicopters, MAP_BOX, GLIDER_PASS, gliderPassTrack, TRACK_STRIDE } from '../sim/helicopter.js';
import { mulberry32 } from '../../src/sim/core/rng.js';
import { heightAt } from '../../src/sim/terrain.js';
import { readFileSync } from 'node:fs';
import { WindField } from '../../src/sim/wind.js';
import { findLaunch } from '../sim/glider/launch.js';
import { createCover } from '../sim/glider/cover.js';
import { createThermals } from '../sim/thermals.js';
import { createSun } from '../sim/sun.js';
import WATERS from '../../src/waters/tahoe-emerald.json' with { type: 'json' };

const DEG = Math.PI / 180, ground = () => 0;
const tracks = buildTracks({ groundAt: ground });
const START = { x: 14180, z: -6400, y: 470 };   // over Zephyr Cove's slope, the lake to the west
const JOIN = 1, V = 12.5, COLUMN = { x: START.x + 32, z: START.z };   // the launch column 32 m east of her: she heads north on its circle

// the helicopter's body (nose to tail fin) on her chase camera's screen (px, 1280 × 720, the 50° lens, the camera 18 m behind her
// and 8° behind her heading in the turn, 6 m up, 10° down): its 9 m length across the line of sight, 0 out of view
const BODY_M = 9.0;
function onScreen(P, x, y, z, h) {
  const ex = x - Math.sin(h) * 18, ez = z + Math.cos(h) * 18, ey = y + 6, p = -10 * DEG;
  const f = [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)], r = [Math.cos(h), 0, Math.sin(h)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [P.x - ex, P.y - ey, P.z - ez], zc = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], k = 360 / Math.tan(25 * DEG);
  if (zc <= 0) return 0;
  const sx = k * (d[0] * r[0] + d[2] * r[2]) / zc, sy = k * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / zc;
  const dist = Math.hypot(...d), along = Math.abs(Math.sin(P.heading) * d[0] - Math.cos(P.heading) * d[2]) / dist;
  return Math.abs(sx) < 640 && Math.abs(sy) < 360 ? (k * BODY_M * Math.sqrt(1 - along * along)) / dist : 0;
}
// the chase camera's line through the helicopter, on past it: the height of what it meets first (negative: the lake's bed)
function behind(eye, at) {
  const d = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
  for (let k = 1; k < 4000; k++) { const t = 1 + k / d, x = eye[0] + (at[0] - eye[0]) * t, y = eye[1] + (at[1] - eye[1]) * t, z = eye[2] + (at[2] - eye[2]) * t; if (y <= Math.max(0, heightAt(x, z))) return heightAt(x, z); }
  return Infinity;
}

// a glider: circling at turnDegS (0: straight north) climbing 2 m/s; its pose and the helicopters stepped together for `s` seconds

function fly({ turnDegS = 24, s = 60, hour = 15, start = START, heading0 = 0, facingDeg = 270, chase = null, side = 1, column = COLUMN, groundAt = ground, wind = [0, 0] } = {}) {
  const S = createHelicopters({ tracks, hour, seed: 3 });
  S.post(0.5, { hour });
  const pass = S.gliderPass({ x: start.x, z: start.z, y: start.y, headingDeg: heading0 / DEG, facingDeg, speedMs: V, column: turnDegS || chase ? column : null, side }, groundAt);
  let x = start.x, z = start.z, y = start.y, h = heading0, minSlant = Infinity, worst = Infinity, seenAt = null, seen = 0, peak = 0;
  const gapRange = [Infinity, -Infinity];
  const views = [];
  const rnd = mulberry32(7);
  for (let t = 0; t < s; t += 0.25) {
    if (chase) {   // at full speed (20.8 m/s, 2.5 m/s down) straight at the passing helicopter, with random banks on top
      const H = S.helis.find((q) => q.flight === 'glider');
      if (H) h = Math.atan2(H.pose.x - x, -(H.pose.z - z)) + (rnd() - 0.5) * 0.6;
      x += Math.sin(h) * 20.8 * 0.25; z -= Math.cos(h) * 20.8 * 0.25; y -= 2.5 * 0.25;
      S.glider({ x, y, z, vx: Math.sin(h) * 20.8, vy: -2.5, vz: -Math.cos(h) * 20.8, wx: 0, wz: 0, climb: -2.5, headingDeg: h / DEG, turnDegS: 0 }, ground);
    } else {
      const w = t >= JOIN ? turnDegS * DEG : 0, [wx, wz] = wind; h += w * 0.25; x += (Math.sin(h) * V + wx) * 0.25; z += (-Math.cos(h) * V + wz) * 0.25; y += 2 * 0.25;
      S.glider({ x, y, z, vx: Math.sin(h) * V + wx, vy: 2, vz: -Math.cos(h) * V + wz, wx, wz, climb: 2, headingDeg: h / DEG, turnDegS: w / DEG }, groundAt);
    }
    S.post(0.25, { hour });
    for (const H of S.helis) {
      if (H.flight !== 'glider' || !H.pose.on) continue;
      const dH = Math.hypot(H.pose.x - x, H.pose.z - z), slant = Math.hypot(dH, H.pose.y - y);
      minSlant = Math.min(minSlant, slant);
      if (dH < GLIDER_PASS.hold.turnM) worst = Math.min(worst, y - H.pose.y);
      if (chase) continue;
      const cy = h - Math.sign(turnDegS) * 8 * DEG * (t >= JOIN ? 1 : 0), px = onScreen(H.pose, x, y, z, cy);
      if (px >= 33) { seen += 0.25; seenAt ??= t; }
      if (px > 0 && t > 10) { gapRange[0] = Math.min(gapRange[0], y - H.pose.y); gapRange[1] = Math.max(gapRange[1], y - H.pose.y); }
      if (px >= 28) views.push({ eye: [x - Math.sin(cy) * 18, y + 6, z + Math.cos(cy) * 18], at: [H.pose.x, H.pose.y + 1.2, H.pose.z] });
      peak = Math.max(peak, px);
    }
  }
  return { S, pass, minSlant, worst, seen, seenAt, peak, views, gapRange };
}

test('a pass: on its leg at Launch from 3 km or more, 150 m or more of slant and below her all the way; circling the way it was aimed, in her view 15–35 s in', () => {
  for (const [turnDegS, side] of [[24, 1], [-24, -1], [-24, 1], [0, 1]]) {
    const r = fly({ turnDegS, side }), what = `turn ${turnDegS}, aimed for ${side}`;
    assert.ok(r.pass, `${what}: a helicopter on its leg`);
    assert.ok(r.minSlant >= 150 && r.minSlant < 400, `${what}: closest slant ${r.minSlant.toFixed(0)} m`);
    assert.ok(r.worst >= GLIDER_PASS.hold.floorM, `${what}: within 150 m it was ${r.worst.toFixed(0)} m below her`);
    if (turnDegS * side > 0) assert.ok(r.seenAt >= 15 && r.seenAt <= 35, `${what}: in her view at ${r.seenAt} s`);
  }
});

test('circling the way it was aimed for, her chase camera sees its body side-on crossing her view: 33 px or more for 4 s, 37 px or more at its nearest', () => {
  for (const [turnDegS, side] of [[24, 1], [-24, -1]]) {
    const r = fly({ turnDegS, side });
    assert.ok(r.seen >= 4 && r.peak >= 37, `turn ${turnDegS}: ${r.seen} s at 33 px or more, ${r.peak.toFixed(1)} px at most`);
  }
});

test('her circle 50 m off the column it was aimed at: the pass re-aims where it crosses, and her camera still holds it 4 s or more at 33 px', () => {
  const r = fly({ turnDegS: 24, side: 1, column: { x: COLUMN.x - 45, z: COLUMN.z + 20 } });
  assert.ok(r.seen >= 4, `${r.seen} s at 33 px or more`);
  assert.ok(r.minSlant >= 150, `closest slant ${r.minSlant.toFixed(0)} m`);
});

test('in a 9 m/s wind her circle drifts and the orbit, flown in the same air, drifts with it: still 4 s or more at 33 px, 150 m or more away', () => {
  const r = fly({ turnDegS: 24, side: 1, wind: [3, -8.5] });
  assert.ok(r.seen >= 4, `${r.seen} s at 33 px or more`);
  assert.ok(r.minSlant >= 150 && r.worst >= GLIDER_PASS.hold.floorM, `closest slant ${r.minSlant.toFixed(0)} m`);
});

test('from the game\'s own Launch over the real Zephyr Cove slope the helicopter crosses her view 4 s or more, level, with the lake behind it: the chase camera\'s line through it meets water', () => {
  // the game's own Launch at Zephyr Cove at 15:00 (the search, the pinned thermal, the wind's lean): she starts on the column's circle
  const sunAt = (h) => ({ ...createSun().sunAt(h) }), birth = WATERS.regions.flatMap((r) => r.birthplaces ?? []).find((b) => b.id === 'zephyr-cove');
  const wind = new WindField({ seed: 1, day: { hour: 15 } }), cover = createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8')));
  const L = findLaunch({ from: birth, hour: 15, height: heightAt, sunAt, cover, thermals: createThermals({ seed: 1, height: heightAt }), windAt: (x, z) => wind.sample(x, z, 0) });
  // this glider turns at once (no roll-in), so it starts on the circle centred on the column: its radius to the column's left
  const h0 = L.at.heading, R = V / (24 * DEG), start = { x: L.eagle.x - Math.cos(h0) * R, y: L.at.p.y, z: L.eagle.z - Math.sin(h0) * R };
  const r = fly({ turnDegS: 24, side: 1, start, heading0: h0, facingDeg: L.site.facingDeg, column: { x: L.eagle.x, z: L.eagle.z }, groundAt: heightAt });
  assert.ok(r.pass && r.views.length >= 16, `a pass in view ${r.views.length / 4} s`);
  const ground = r.views.map((v) => behind(v.eye, v.at)).filter((h) => !(h < 0));
  assert.equal(ground.length, 0, `${ground.length} of ${r.views.length} views meet ground (${ground.slice(0, 3).map((h) => h.toFixed(0)).join(', ')} m up)`);
  // the orbit is flown level over the slope's spurs and gullies: the gap under her holds while it crosses her view
  assert.ok(r.gapRange[1] - r.gapRange[0] < 6, `the gap under her ranged ${r.gapRange.map((g) => g.toFixed(0)).join('–')} m while in view`);
});

test('at its key moment her view toward it lies past the slope\'s facing the way she turns, so the crossing that follows spans the water', () => {
  for (const [turnDegS, side] of [[24, 1], [-24, -1]]) for (const facingDeg of [270, 200]) {
    const S = createHelicopters({ tracks, hour: 15, seed: 3 });
    S.post(0.5, { hour: 15 });
    const column = { x: START.x + 32 * side, z: START.z };
    const pass = S.gliderPass({ ...START, headingDeg: 0, facingDeg, speedMs: V, column, side }, ground);
    let x = START.x, z = START.z, y = START.y, h = 0, past = null;
    for (let t = 0; past == null && t < 40; t += 0.25) {
      const w = t >= JOIN ? turnDegS * DEG : 0; h += w * 0.25; x += Math.sin(h) * V * 0.25; z -= Math.cos(h) * V * 0.25; y += 0.5;
      S.glider({ x, y, z, vx: Math.sin(h) * V, vy: 2, vz: -Math.cos(h) * V, wx: 0, wz: 0, climb: 2, headingDeg: h / DEG, turnDegS: w / DEG }, ground);
      S.post(0.25, { hour: 15 });
      const H = S.helis.find((q) => q.flight === 'glider');
      if (H && t + 0.25 >= pass.closeS) past = side * ((((Math.atan2(H.pose.x - x, -(H.pose.z - z)) / DEG - facingDeg) % 360) + 540) % 360 - 180);
    }
    assert.ok(past >= 5, `turn ${turnDegS}, facing ${facingDeg}: her view to it ${past?.toFixed(1)}° past the facing`);
  }
});

test('the orbit is flown level over ridges and gullies (its height the key point\'s, as she circles in the air)', () => {
  const centre = [START.x, START.z], c = [centre[0] + 150, centre[1]];
  // spurs and gullies under the orbit and round it (a lake past 500 m, so the legs in and out lift it nowhere)
  const ridges = (x, z) => (Math.hypot(x - centre[0], z - centre[1]) < 500 ? 200 + 120 * Math.sin(x / 70) * Math.cos(z / 90) : 0);
  const tr = gliderPassTrack({ c, y: 600, courseDeg: 180, inM: 900, centre, side: 1, groundAt: ridges });
  const onOrbit = [];
  for (let k = 0; k < tr.n; k++) { const o = k * TRACK_STRIDE; if (Math.abs(Math.hypot(tr.S[o] - centre[0], tr.S[o + 2] - centre[1]) - 150) < 8) onOrbit.push(tr.S[o + 1]); }
  assert.ok(onOrbit.length >= 15, `${onOrbit.length} samples on the orbit`);
  assert.ok(Math.max(...onOrbit) - Math.min(...onOrbit) < 2, `its height ranged ${Math.min(...onOrbit).toFixed(0)}–${Math.max(...onOrbit).toFixed(0)} m`);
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
