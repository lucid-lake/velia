// The film cameras that fly (tools/film/gliderCam.mjs): the camera ship's keyed path, frames, roll and lag, the chase that rolls
// and lags, the keyed lens and pan; a take's slow motion, its pick of one of a shot's cameras and the frame-match check of one
// flight's takes (tools/film/glider-shot.mjs); the arcade guard's height over the lake for a film take's low pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GliderRig, keyed, rolledUp } from '../../tools/film/gliderCam.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { takeFrames, takeRate, takeQuery, withCamera, flightMatch, flightRow, MATCH } from '../../tools/film/glider-shot.mjs';
import { ARC, createCraft, stepFrame } from '../sim/glider/arcade.js';

const DT = 1 / 60, DEG = Math.PI / 180, V = 20;
// a wing flying north at 20 m/s and 100 m; from 2 s it banks 50° right and turns east at 0.4 rad/s
const TURN = 0.4, T1 = 2;
const craftAt = (t) => {
  if (t <= T1) return { x: 0, y: 100, z: -V * t, heading: 0, bank: 0, vx: 0, vy: 0, vz: -V };
  const h = TURN * (t - T1), R = V / TURN;
  return { x: R * (1 - Math.cos(h)), y: 100, z: -V * T1 - R * Math.sin(h), heading: h, bank: 50 * DEG, vx: V * Math.sin(h), vy: 0, vz: -V * Math.cos(h) };
};
const fly = (cam, s = 4, t0 = 0) => { const r = new GliderRig(cam, t0); const out = []; for (let i = 0; i <= s * 60; i++) out.push(r.pose(craftAt(i * DT), i ? DT : 0)); return out; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const P = (t) => { const c = craftAt(t); return [c.x, c.y, c.z]; };
// the angle (deg) between the lens axis and the craft, and the horizon's tilt in the frame (deg, + the right side down)
const offAxis = (p, t) => { const a = p.target.map((v, j) => v - p.pos[j]), b = P(t).map((v, j) => v - p.pos[j]); return Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)))) / DEG; };
const tilt = (p) => { const d = p.target.map((v, j) => v - p.pos[j]), level = rolledUp(d, 0), right = rolledUp(d, Math.PI / 2); return Math.atan2(p.up[0] * right[0] + p.up[1] * right[1] + p.up[2] * right[2], p.up[0] * level[0] + p.up[1] * level[1] + p.up[2] * level[2]) / DEG; };

test('a keyed value flies a smooth curve through its keys, rests at a stop and holds outside them', () => {
  const f = keyed([{ t: 0, fov: 40 }, { t: 1, fov: 30 }, { t: 2, fov: 12, stop: true }, { t: 9, roll: 3 }], 'fov');
  assert.equal(f(-1), 40); assert.equal(f(0), 40); assert.ok(Math.abs(f(1) - 30) < 1e-12); assert.equal(f(2), 12); assert.equal(f(5), 12);
  assert.ok(Math.abs((f(2) - f(1.99)) / 0.01) < 1 && Math.abs((f(1.5) - f(1.49)) / 0.01) > 15, 'at rest into the stop');
  assert.ok(Math.abs((f(0.01) - f(0)) / 0.01 + 10) < 0.5, 'an end key with no stop is left in motion');
  const jump = (g) => { let m = 0; for (let t = 0; t < 2; t += 0.01) m = Math.max(m, Math.abs(g(t + 0.01) - g(t))); return m; };
  assert.ok(jump(f) < 0.25, `no step in the curve (${jump(f).toFixed(3)} a hundredth of a second)`);
  const v = keyed([{ t: 0, pos: [0, 0, 0] }, { t: 2, pos: [4, 2, -8] }], 'pos');
  assert.deepEqual(v(1), [2, 1, -4]);
  assert.equal(keyed([{ t: 0, pos: [0, 0, 0] }], 'roll'), null);
});

test('a camera ship on the craft: the eye flies its keyed offsets in the craft\'s frame, rolls and changes its lens', () => {
  // the dive-in hook: from high behind, rolled 80°, down to two spans behind and level
  const cam = { kind: 'ship', frame: 'craft', keys: [{ t: 0, pos: [10, 60, -70], roll: 80, fov: 50 }, { t: 1.5, pos: [0, 4, -22], roll: 0, fov: 38, stop: true }] };
  const a = fly(cam, 1.8);
  assert.ok(dist(a[0].pos, [10, 160, 70]) < 1e-9, `the first key, off the craft (${a[0].pos})`);
  assert.ok(dist(a[90].pos, [0, 104, -V * 1.5 + 22]) < 1e-6 && dist(a[108].pos, [0, 104, -V * 1.8 + 22]) < 1e-6, 'the last key, held behind the craft as it flies on');
  assert.ok(Math.abs(tilt(a[0]) - 80) < 1e-6 && Math.abs(tilt(a[90])) < 1e-6 && tilt(a[40]) > 5 && tilt(a[40]) < 75, `the horizon rolls level through the dive (${tilt(a[40]).toFixed(1)}° at 0.67 s)`);
  assert.equal(a[0].fov, 50); assert.ok(Math.abs(a[90].fov - 38) < 1e-9 && a[40].fov < 50 && a[40].fov > 38);
  const size = (i) => 1 / (dist(a[i].pos, P(i * DT)) * Math.tan(a[i].fov * DEG / 2));
  assert.ok(size(90) > 2.5 * size(0), 'the craft grows in the frame');
  assert.ok(a.every((p, i) => offAxis(p, i * DT) < 0.5), 'the aim holds the craft');
  for (let i = 1; i < a.length; i++) assert.ok(Math.abs(Math.hypot(...a[i].up) - 1) < 1e-9 && Math.abs(a[i].up.reduce((s, u, j) => s + u * (a[i].target[j] - a[i].pos[j]), 0)) < 1e-6, 'the up is a unit vector square to the lens axis');
});

test('the roll\'s sign: a right bank leans the frame\'s up to the right of the lens', () => {
  // a lens looking north, rolled 30° right side down: its up leans east
  const up = rolledUp([0, 0, -1], 30 * DEG);
  assert.ok(dist(up, [0.5, Math.cos(30 * DEG), 0]) < 1e-12, `north, + 30°: up ${up}`);
  assert.ok(dist(rolledUp([3, 0, 0], -90 * DEG), [0, 0, -1]) < 1e-12, 'east, − 90°: the up lies north (the left side down)');
  // a chase behind a craft flying north and banked right, a ship with a bank share, and a ship's keyed roll
  const banked = (t) => ({ x: 0, y: 100, z: -V * t, heading: 0, bank: 50 * DEG, vx: 0, vy: 0, vz: -V });
  const end = (cam) => { const r = new GliderRig(cam); let p; for (let i = 0; i <= 120; i++) p = r.pose(banked(i * DT), i ? DT : 0); return p.up; };
  const chase = end({ kind: 'chase', off: [0, 0, -10], roll: 1 }), ship = end({ kind: 'ship', bank: 1, keys: [{ t: 0, pos: [0, 0, -10] }] }), key = end({ kind: 'ship', keys: [{ t: 0, pos: [0, 0, -10], roll: 50 }] });
  for (const [n, u] of [['chase', chase], ['ship', ship], ['keyed', key]]) assert.ok(Math.abs(u[0] - Math.sin(50 * DEG)) < 1e-3 && Math.abs(u[1] - Math.cos(50 * DEG)) < 1e-3, `${n}: behind a 50° right bank the up leans east (${u})`);
});

test('a ship straight over the craft: the frame\'s top is the way ahead, and the horizon never jumps', () => {
  const turn = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / DEG;
  const square = (p) => Math.abs(Math.hypot(...p.up) - 1) < 1e-9 && Math.abs(p.up.reduce((s, u, j) => s + u * (p.target[j] - p.pos[j]), 0)) < 1e-6;
  for (const lag of [0, 0.6]) {
    const a = fly({ kind: 'ship', frame: 'craft', lag, turn: 0.4, keys: [{ t: 0, pos: [0, 38, 0] }] }, 6);
    assert.ok(dist(a[0].up, [0, 0, -1]) < 1e-9 && dist(a[100].up, [0, 0, -1]) < 0.01, `lag ${lag}: over a craft flying north the top of the frame is north (${a[0].up})`);
    assert.ok(a.every(square), `lag ${lag}: a unit up square to the lens at every frame`);
    let worst = 0; for (let i = 1; i < a.length; i++) worst = Math.max(worst, turn(a[i].up, a[i - 1].up));
    assert.ok(worst < 1, `lag ${lag}: the frame turns at most ${worst.toFixed(2)}° a frame through the craft's turn`);
    const h = craftAt(6).heading, top = [Math.sin(h), 0, -Math.cos(h)];
    assert.ok(turn(a[360].up, top) < 12, `lag ${lag}: 4 s into the turn the top of the frame is the craft's way ahead (${turn(a[360].up, top).toFixed(1)}° off)`);
  }
  // the heading's share fades by 20° off the vertical: there and beyond, the world's level horizon (no heading in it)
  for (const el of [20, 45, 80]) { const d = [Math.sin(el * DEG), -Math.cos(el * DEG), 0]; assert.ok(dist(rolledUp(d, 0, 1.1), rolledUp(d, 0, -2)) < 1e-12 && Math.abs(rolledUp(d, 0, 1.1)[2]) < 1e-12, `${el}° off the vertical`); }
  // straight up, the same right: the top of the frame is the way back
  assert.ok(dist(rolledUp([0, 1, 0], 0, 0), [0, 0, 1]) < 1e-12);
  // where the frame turns over (a steep lens looking back down the heading, the two rights cancelling): the heading's right
  for (const h of [0, 0.7, 2, -1.3, 3]) {
    const flat = Math.sin(20 * DEG) / 2, fall = Math.sqrt(1 - flat * flat), back = [-Math.sin(h) * flat, -fall, Math.cos(h) * flat], up = rolledUp(back, 0, h);
    assert.ok(dist(up, [Math.sin(h) * fall, -flat, -Math.cos(h) * fall]) < 1e-6, `heading ${h}: the turn-over's up ${up}`);
  }
});

test('a camera ship\'s polar keys orbit the craft from tail to nose at their radius', () => {
  const a = fly({ kind: 'ship', keys: [{ t: 0, polar: [180, 30, 3] }, { t: 2, polar: [0, 30, 3] }] }, 2);
  const bearing = (i) => { const c = craftAt(i * DT); return Math.atan2(a[i].pos[0] - c.x, -(a[i].pos[2] - c.z)) / DEG; };
  assert.ok(Math.abs(Math.abs(bearing(0)) - 180) < 1e-6 && Math.abs(bearing(60) - 90) < 1e-6 && Math.abs(bearing(120)) < 1e-6, `behind, off the right wing, ahead (${bearing(0)}, ${bearing(60)}, ${bearing(120)})`);
  for (const i of [0, 30, 60, 90, 120]) assert.ok(Math.abs(Math.hypot(a[i].pos[0] - P(i * DT)[0], a[i].pos[2] - P(i * DT)[2]) - 30) < 1e-6 && Math.abs(a[i].pos[1] - 103) < 1e-9, `frame ${i}: on the circle`);
  assert.throws(() => new GliderRig({ kind: 'ship', keys: [{ t: 0, polar: [0, 9, 0] }, { t: 1, pos: [0, 0, 0] }] }), /polar/);
  assert.throws(() => new GliderRig({ kind: 'ship', frame: 'world', keys: [{ t: 0, polar: [0, 9, 0] }] }), /polar/);
  assert.throws(() => new GliderRig({ kind: 'ship', keys: [{ t: 0, roll: 3 }] }), /no key/);
  assert.throws(() => new GliderRig({ kind: 'ship', frame: 'moon', keys: [{ t: 0, pos: [0, 0, 0] }] }), /unknown frame/);
});

test('a camera ship on its own line holds its course when the craft breaks away: the craft leaves the frame', () => {
  // beside and a little ahead of the right wingtip, looking back down its own line at where the craft flew
  const cam = { kind: 'ship', frame: 'line', look: 'frame', fov: 35, keys: [{ t: 0, pos: [14, 1, 6], look: [0, 0, 0] }] };
  const a = fly(cam, 5);
  for (const i of [0, 120, 300]) assert.ok(dist(a[i].pos, [14, 101, -V * i * DT - 6]) < 1e-6, `frame ${i}: the ship flies north at the craft's first speed`);
  assert.ok(offAxis(a[100], 100 * DT) < 1e-6, 'the craft sits on the ship\'s mark while it flies the line');
  assert.ok(offAxis(a[300], 5) > 35, `3 s into the break the craft is out of a 35° lens (${offAxis(a[300], 5).toFixed(0)}° off the axis)`);
  // the same keys on the craft's own frame ride round with it: it never leaves (the fault the ship's line mends)
  assert.ok(fly({ ...cam, frame: 'craft', look: 'craft' }, 5).every((p, i) => offAxis(p, i * DT) < 6));
  // a standing ship and a world one do not move
  const s = fly({ kind: 'ship', frame: 'start', keys: [{ t: 0, pos: [5, 0, 40] }] }, 2), w = fly({ kind: 'ship', frame: 'world', keys: [{ t: 0, pos: [7, 0.3, -90] }] }, 2);
  assert.ok(dist(s[0].pos, [5, 100, -40]) < 1e-9 && dist(s[120].pos, s[0].pos) === 0);
  assert.deepEqual(w[120].pos, [7, 0.3, -90]);
});

test('the keys run on the take\'s clock: a rig first posed before frame 0 reaches its keys on time', () => {
  const cam = { kind: 'ship', frame: 'start', keys: [{ t: 0, pos: [0, 0, 0] }, { t: 1, pos: [0, 10, 0] }] };
  const a = fly(cam, 1.25, -0.25);
  assert.equal(a[0].pos[1], 100); assert.equal(a[15].pos[1], 100); assert.ok(Math.abs(a[45].pos[1] - 105) < 1e-9 && Math.abs(a[75].pos[1] - 110) < 1e-9);
});

test('a ship\'s lag tows the eye behind its path, and its bank share rolls the frame with the craft', () => {
  const keys = [{ t: 0, pos: [0, 3, -15] }], stiff = fly({ kind: 'ship', keys, turn: 0.01 }, 5), towed = fly({ kind: 'ship', keys, turn: 0.01, lag: 0.5, bank: 1 }, 5);
  assert.ok(dist(towed[100].pos, stiff[100].pos) < 0.05, 'on a steady line the towed eye sits on its path');
  assert.ok(dist(towed[240].pos, stiff[240].pos) > 1.5, `in the turn it falls behind (${dist(towed[240].pos, stiff[240].pos).toFixed(2)} m)`);
  assert.ok(Math.abs(tilt(stiff[240])) < 1e-9, 'no bank share: a level horizon');
  assert.ok(Math.abs(tilt(towed[300]) - 50) < 1 && Math.abs(tilt(towed[100])) < 1e-9, `the frame rolls with the craft's 50° bank (${tilt(towed[300]).toFixed(1)}°)`);
});

test('a chase rolls with the craft and lags it: the horizon tilts and the craft slides off the centre in a turn', () => {
  const a = fly({ kind: 'chase', off: [0, 2.5, -10], aim: [0, 0, 0], lag: 0.6, tau: 1, roll: 0.8, rollTau: 0.3, fov: 55 }, 5);
  assert.ok(dist(a[0].pos, [0, 102.5, 10]) < 1e-9 && Math.abs(tilt(a[0])) < 1e-9, 'at its offset behind, level');
  assert.ok(dist(a[110].pos, [0, 102.5, -V * 110 * DT + 10]) < 0.05 && offAxis(a[110], 110 * DT) < 1, 'steady behind a steady craft');
  assert.ok(Math.abs(tilt(a[240]) - 40) < 1, `0.8 of the 50° bank (${tilt(a[240]).toFixed(1)}°)`);
  const slide = Math.max(...a.slice(120).map((p, k) => offAxis(p, (120 + k) * DT))), early = tilt(a[130]);
  assert.ok(slide > 10 && slide < 27.5, `the craft slides off the centre and stays inside a 55° lens (${slide.toFixed(1)}° off the axis)`);
  assert.ok(early > 5 && early < 25, `the roll eases in (${early.toFixed(1)}° a sixth of a second into the bank)`);
  const off = fly({ kind: 'chase', roll: 0 }, 5);
  assert.ok(Math.abs(tilt(off[240])) < 1e-9, 'no roll asked: a level horizon');
  for (let i = 2; i < a.length; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(a[i].pos[j] - 2 * a[i - 1].pos[j] + a[i - 2].pos[j]) < 0.02, 'no jump in the eye');
});

test('a keyed lens pushes in on any camera, and a keyed pan whips the aim onto the craft', () => {
  const tripod = { kind: 'tripod', off: [20, 0, 60], fov: 38 };
  const push = fly({ ...tripod, lens: [{ t: 0, fov: 38 }, { t: 3, fov: 14, stop: true }] }, 4);
  assert.equal(push[0].fov, 38); assert.ok(push[90].fov < 30 && push[90].fov > 18); assert.equal(push[200].fov, 14);
  assert.ok(fly(tripod, 4).every((p) => p.fov === 38 && p.up === undefined), 'no lens keys: one lens, the world\'s up');
  const plain = fly(tripod, 1), whip = fly({ ...tripod, pan: [{ t: 0, yaw: -70, pitch: 5 }, { t: 0.35, yaw: 0, pitch: 0, stop: true }] }, 1);
  assert.ok(Math.abs(offAxis(whip[0], 0) - offAxis(plain[0], 0)) > 60, 'the take opens looking 70° off the craft');
  assert.ok(dist(whip[21].target, plain[21].target) < 1e-9 && dist(whip[60].target, plain[60].target) < 1e-9, 'on the craft 0.35 s in, and it stays');
  assert.ok(dist(whip[10].pos, plain[10].pos) === 0, 'the eye does not move');
});

test('slow motion: a take at half speed steps twice the frames a second of flight; a speed that splits a frame is refused', () => {
  const shot = { duration: 3, fps: 60 };
  assert.equal(takeRate(shot), 60); assert.equal(takeFrames(shot), 180);
  assert.equal(takeRate({ ...shot, speed: 0.5 }), 120); assert.equal(takeFrames({ ...shot, speed: 0.5 }), 360);
  assert.equal(takeFrames({ ...shot, speed: 0.25 }), 720);
  for (const speed of [0.7, 0, -1, 4]) assert.throws(() => takeRate({ ...shot, speed }), /speed/, String(speed));
});

test('one flight, many cameras: a shot taken from one of its cameras, and the frame-match check of the takes', () => {
  const shot = { name: 'pass', camera: { kind: 'tripod', off: [1, 2, 3] }, cameras: { tail: { kind: 'chase' }, shore: { kind: 'flyby', ahead: 80 } } };
  assert.equal(withCamera(shot), shot);
  const tail = withCamera(shot, 'tail');
  assert.equal(tail.name, 'pass-tail'); assert.deepEqual(tail.camera, { kind: 'chase' }); assert.equal(shot.name, 'pass');
  assert.throws(() => withCamera(shot, 'moon'), /no camera "moon" \(tail, shore\)/);
  // three written frames of a craft flying north-east; b's last frame moved by [dx, dBank]
  const rec = (name, dx = 0, dBank = 0) => ({ shot: name, frames: [30, 32], fps: 60, speed: 1, track: [[0, 50, 0, 359.9, 10], [0.2, 50, -0.2, 0.1, 20], [0.4 + dx, 50, -0.4, 0.3, 30 + dBank]].map((r) => flightRow({ x: r[0], y: r[1], z: r[2], heading: r[3] * DEG, bank: r[4] * DEG })) });
  assert.deepEqual(rec('a').track[1], [0.2, 50, -0.2, 0.1, 20]);
  const one = flightMatch([rec('a'), rec('b', 0.004), rec('c', 0, 0.1)]);
  assert.equal(one.same, true); assert.ok(Math.abs(one.m - 0.004) < 1e-9 && Math.abs(one.deg - 0.1) < 1e-9, `the largest differences reported (${one.m} m, ${one.deg}°)`);
  const parted = flightMatch([rec('a'), rec('b', MATCH.m * 1.2)]);
  assert.equal(parted.same, false); assert.match(parted.why, /b is not a's flight: at frame 32 the craft is 0\.300 m/);
  assert.equal(flightMatch([rec('a'), rec('b', 0, MATCH.deg * 2)]).same, false, 'a bank apart');
  assert.equal(flightMatch([{ ...rec('a'), track: [[0, 0, 0, 359.95, 0]] }, { ...rec('b'), track: [[0, 0, 0, 0.05, 0]] }]).same, true, 'a heading compared across north');
  assert.equal(flightMatch([rec('a'), { ...rec('b'), frames: [30, 99] }]).same, false);
});

test('a film take\'s low pass: hands off over the lake the guard holds the height asked; without it, the game\'s 12 m', () => {
  const lake = () => 0;
  const settle = (waterM) => {
    const c = createCraft('hang', { p: { x: 0, y: 6, z: 0 }, heading: 0, speedMs: 20 });
    let low = Infinity;
    for (let i = 0; i < 20 * 60; i++) { stepFrame(c, { pitch: 0, roll: 0, brake: 0, waterM }, { near: c.p.y }, lake, DT); if (i > 15 * 60) low = Math.min(low, c.p.y); }
    return { y: c.p.y, low, wet: c.contact.touched || c.ground };
  };
  const game = settle(undefined), film = settle(2);
  assert.ok(Math.abs(game.y - ARC.guard.waterM) < 1.5, `the game's guard lifts a craft left at 6 m to its ${ARC.guard.waterM} m (${game.y.toFixed(2)} m)`);
  assert.ok(film.low > 1.6 && film.y < 2.6 && !film.wet, `the film's holds 2 m, dry (${film.low.toFixed(2)} to ${film.y.toFixed(2)} m)`);
});

test('the camera reference takes (tools/film/cameras): each pins its page, its clocks and its place, and its cameras build', () => {
  const dir = new URL('../../tools/film/cameras/', import.meta.url), takes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]);
  const kinds = new Set(), opts = new Set();
  for (const [f, s] of takes) {
    assert.equal(`${s.name}.json`, f);
    const q = new URLSearchParams(takeQuery(s));
    for (const k of ['birth', 'hour', 'seed']) assert.ok(q.has(k), `${s.name}: ${k}`);
    assert.deepEqual([q.get('testclock'), q.get('filmcam'), s.size, s.clean], ['1', '1', [1920, 1080], true], s.name);
    assert.ok(s.pin >= 20 && (s.course || s.place?.x != null), `${s.name}: the clocks pinned, a free flight placed`);
    assert.equal(takeFrames(s), Math.round(s.duration * 60 / (s.speed ?? 1)));
    for (const cam of [s.camera, ...Object.keys(s.cameras ?? {}).map((n) => withCamera(s, n).camera)].filter(Boolean)) {
      new GliderRig(cam); kinds.add(cam.kind);
      for (const k of ['lens', 'pan', 'lag', 'bank']) if (cam[k] != null) opts.add(k);
      if (cam.frame) opts.add(cam.frame);
    }
    for (const k of ['speed', 'lowPass', 'cameras']) if (s[k] != null) opts.add(k);
  }
  for (const k of ['ship', 'chase']) assert.ok(kinds.has(k), `a take flies the ${k}`);
  for (const k of ['craft', 'line', 'lens', 'pan', 'lag', 'bank', 'speed', 'lowPass', 'cameras']) assert.ok(opts.has(k), `a take shows "${k}"`);
});
