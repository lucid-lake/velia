// The arcade flight as played (v2/living/gliderPlayer.js with sim/glider/arcade.js): Arcade picked flies the arcade, Sim the real polar,
// and a pick mid-flight is said once and flown from the next launch or retry; Space is the brake (the sailplane's airbrakes out, the hang glider's pilot sat up,
// the paraglider's brakes deep); flow fills low over the lake. Its hands (sim/gliderInput.js): Space, the pad's left trigger and a second
// finger brake. Its feel: the chase's lens widens with speed (sim/gliderCam.js), the wind rises with speed and flow (audio/gliderMix.js),
// no streaks in the air at any speed, the dial's flow arc (ui/aircraftDial.js); the airbrake plates (render/sailplaneMesh.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { createKeyRamp, readGliderPad, touchFly, mergeHands, GPAD } from '../sim/gliderInput.js';
import { createGliderCam, GCAM } from '../sim/gliderCam.js';
import { gliderWind } from '../audio/gliderMix.js';
import { airReading, craftRow, DIAL } from '../ui/aircraftDial.js';
import { SPOILER } from '../render/sailplaneMesh.js';
import { VF, SLOT } from '../render/gliderMesh.js';
import { arcadeSpeeds } from '../sim/glider/arcade.js';
import { modeLine, PLAY } from '../living/gliderPlayer.js';
import { sailMesh } from './helpers/sailplane.mjs';

const DT = 1 / 60, sun = createSun();
// open water 50 m deep under a calm sky; pro() the pick (Sim); the drawn poses, the particles' records and the skipper's lines kept
function make({ craft = 'hang', pro = false, height = () => -50, wind = { vx: 0, vz: 0 } } = {}) {
  const sw = { pro }, poses = [], lines = [], fx = { motes: null, n: 0 }, hint = { note: (text, key, speak, o) => lines.push([text, o?.kind]) };
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height, windField: { sample: () => ({ ...wind, speed: Math.hypot(wind.vx, wind.vz) }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p, motes, n) { if (p) poses.push({ ...p }); fx.motes = motes; fx.n = n; } }), services: () => ({ get: (k) => (k === 'hint' ? hint : null) }),
    reduced: () => false, veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => craft, pro: () => sw.pro,
    birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass() { return null; }, glider() {} }) });
  return { G, sw, poses, lines, fx };
}
const run = (G, n) => { for (let i = 0; i < n; i++) { G.camera(DT, {}, null); G.step(DT); } };

test('Arcade flies the arcade, Sim the real polar; a pick aloft is said once and flown from the next retry or launch', () => {
  const { G, sw, lines } = make();
  assert.ok(G.swap().ok); run(G, 30);
  assert.equal(G.stats().mode, 'arcade'); assert.equal(G.flight, 'arcade');
  assert.equal(G.craft.arcade?.id, 'hang', 'an arcade craft');
  G.place({ x: 100, y: 400, z: 0, heading: 0 }); run(G, 120);
  const mine = () => lines.filter(([, k]) => k === 'glider.flight');
  sw.pro = true; run(G, 60);
  assert.equal(G.stats().mode, 'arcade', 'flown on in the arcade: the pick waits for the next launch or retry');
  assert.ok(G.craft.arcade, 'still the arcade\'s craft');
  assert.deepEqual(mine(), [[modeLine('pro'), 'glider.flight']], 'said once on the skipper\'s line');
  assert.equal(modeLine('pro'), 'Sim from the next launch or retry.');
  run(G, 60); assert.equal(mine().length, 1, 'once a pick, not every frame');
  const at = G.stats().craft;
  assert.ok(G.retry()); run(G, 2);
  const s = G.stats();
  assert.equal(s.mode, 'pro'); assert.equal(G.flight, 'pro'); assert.equal(G.craft.arcade, undefined, 'the retry flies the real polar\'s craft');
  assert.ok(Math.hypot(s.craft.x - at.x, s.craft.z - at.z) < 60 && Math.abs(s.craft.y - 400) < 40, `from the retry's point on the line: ${JSON.stringify(s.craft)} after ${JSON.stringify(at)}`);
  sw.pro = false; run(G, 10);
  assert.equal(mine().at(-1)[0], 'Arcade from the next launch or retry.');
  assert.ok(G.again()); run(G, 30);
  assert.equal(G.stats().mode, 'arcade', 'a fresh launch flies the pick');
  sw.pro = true; sw.pro = false; run(G, 10);
  assert.equal(mine().length, 2, 'a pick back to the flight flown says nothing');
  const pro = make({ pro: true });
  pro.G.swap(); run(pro.G, 30); assert.equal(pro.G.stats().mode, 'pro');
});

test('Space is the brake in the arcade: the craft drops at 10 m/s; the sailplane\'s airbrakes out, the hang glider\'s pilot sat up, the paraglider\'s brakes deep', () => {
  for (const craft of ['hang', 'para', 'sailplane']) {
    const { G, poses } = make({ craft });
    G.swap(); run(G, 30); G.place({ x: 0, y: 800, z: 0, heading: 0 });
    G.hold(['Space']); run(G, 180);
    const s = G.stats(), last = poses.at(-1);
    assert.ok(s.arcade.brake > 0.95 && s.craft.climb < -9.5, `${craft}: brake ${s.arcade.brake}, climb ${s.craft.climb}`);
    if (craft === 'sailplane') assert.ok(last.spoiler > 0.95, `airbrakes ${last.spoiler}`);
    if (craft === 'hang') assert.ok(last.upright > 0.95, `pilot upright ${last.upright}`);
    if (craft === 'para') assert.ok(last.brake.every((b) => b > 0.99), `brakes ${last.brake}`);
    G.hold([]); run(G, 120);
    assert.ok(G.stats().arcade.brake < 0.05 && poses.at(-1).spoiler < 0.05, `${craft}: let go, the brake is in again`);
  }
  const pro = make({ craft: 'sailplane', pro: true });
  pro.G.swap(); run(pro.G, 30); pro.G.place({ x: 0, y: 800, z: 0, heading: 0 }); pro.G.hold(['Space']); run(pro.G, 120);
  assert.equal(pro.poses.at(-1).spoiler, 0, 'PRO\'s sailplane has no arcade brake');
});

test('flow: low over the lake it fills, high over it it stays empty', () => {
  const { G } = make();
  G.swap(); run(G, 30);
  G.place({ x: 0, y: 300, z: 0, heading: 0 }); run(G, 120);
  assert.equal(G.stats().arcade.flow, 0);
  G.place({ x: 0, y: 9, z: 0, heading: 0 }); run(G, 300);
  assert.ok(G.stats().arcade.flow > 0.95, `flow ${G.stats().arcade.flow}`);
});

// from upM over the surface at x heading north (in wind { vx, vz } m/s), fly plan(hFeet, t) → keys until the flight ends (or s
// seconds), each step to each(G); → { state, end, t }
function approach(craft, ground, plan, { s = 30, upM = 40, wind, x = 0, each = () => {} } = {}) {
  const { G } = make({ craft, height: () => ground, wind });
  G.swap(); run(G, 30);
  G.place({ x, y: Math.max(0, ground) + G.craft.polar.footM + upM, z: 0, heading: 0 });
  Object.assign(G.craft.w, { x: 0, y: 0, z: 0 });   // the launch's air left behind (place keeps it)
  for (let i = 0; i < s / DT; i++) {
    G.hold(plan(G.craft.contact.hFeet, i * DT)); G.camera(DT, {}, null); G.step(DT); each(G);
    const st = G.stats();
    if (st.state !== 'aloft' && st.state !== 'flare') return { state: st.state, end: st.end, t: i * DT };
  }
  return { state: G.stats().state, end: null, t: s };
}

// from 40 m over a meadow and over the lake: the brake then S (calm, or with 10 m/s behind), the brake held, the brake let go at 2 m
test('a landing is forgiving: every craft is down calmly inside 15 s, whichever natural way it comes in', () => {
  const S = (h) => (h > 3 ? ['Space'] : ['KeyS']), calm = { vx: 0, vz: 0 }, behind = { vx: 0, vz: -10 };
  const plans = [['brake then S', S, calm], ['brake then S', S, behind], ['brake held', () => ['Space'], calm], ['brake let go', (h) => (h > 2 ? ['Space'] : []), calm]];
  for (const craft of ['para', 'hang', 'sailplane']) for (const [where, ground] of [['meadow', 50], ['lake', -50]]) for (const [what, plan, wind] of plans) {
    const r = approach(craft, ground, plan, { wind });
    const how = wind === behind ? 'a 10 m/s tailwind' : 'calm';
    const calm = ground > 0 ? r.state === 'ground' && ['clean', 'runout'].includes(r.end?.grade) : r.state === 'water' && r.end?.grade === 'water';
    assert.ok(calm && r.t < 15, `${craft} on the ${where}, ${what}, ${how}: ${r.state} ${JSON.stringify(r.end && { grade: r.end.grade, cause: r.end.cause })} at ${r.t.toFixed(1)} s`);
  }
});

test('S held near the ground lands from an unbraked pass too (the nose down onto it, then S): no float, no climb away', () => {
  for (const craft of ['para', 'hang', 'sailplane']) for (const [where, ground] of [['meadow', 50], ['lake', -50]]) {
    const r = approach(craft, ground, (h, t) => (t < 0.25 ? ['KeyW'] : ['KeyS']), { upM: 3.5, s: 8 });
    const calm = ground > 0 ? r.state === 'ground' && ['clean', 'runout'].includes(r.end?.grade) : r.state === 'water';
    assert.ok(calm, `${craft} on the ${where}: ${r.state} ${JSON.stringify(r.end && { grade: r.end.grade, cause: r.end.cause })} at ${r.t.toFixed(1)} s`);
  }
});

test('drop, then run: Space from 300 m down to 25 or 15 m over the lake, then hands off, flies on low and the flow fills past half', () => {
  // 1.5 km east of the launch's thermal, so the run is the lake's and not the column's
  for (const craft of ['para', 'hang', 'sailplane']) for (const rel of [25, 15]) {
    let out = false, flow = 0;
    const r = approach(craft, -50, (h) => ((out ||= h < rel) ? [] : ['Space']), { upM: 300, s: 50, x: 1500, each: (G) => { if (out) flow = Math.max(flow, G.stats().arcade.flow); } });
    assert.ok(r.state === 'aloft' && flow > 0.5, `${craft}, let go at ${rel} m: ${r.state} at ${r.t.toFixed(1)} s, flow at most ${flow.toFixed(2)}`);
  }
});

test('the hands: Space, the pad\'s left trigger and a second finger brake; the strongest hand wins', () => {
  const ramp = createKeyRamp(), k = {}, pad = {}, f = {}, out = {};
  ramp.step(DT, new Set(['Space']), k); assert.equal(k.brake, 1);
  ramp.step(DT, new Set(), k); assert.equal(k.brake, 0);
  const gp = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === GPAD.brakeBtn, value: i === GPAD.brakeBtn ? 0.6 : 0 })) };
  readGliderPad(gp, [], DT, pad); assert.equal(GPAD.brakeBtn, 6); assert.equal(pad.brake, 0.6);
  touchFly({ x0: 0, y0: 0, x: 0, y: 0, brake: true }, 1000, 800, f); assert.equal(f.brake, 1);
  mergeHands(out, k, pad, f); assert.equal(out.brake, 1);
  mergeHands(out, k, pad, { roll: 0, pitch: 0, brake: 0 }); assert.equal(out.brake, 0.6);
});

test('the chase\'s lens widens with the arcade\'s speed: its own at cruise (PRO\'s frame), 15° wider at the top; Reduce Motion holds it', () => {
  const pose = (airspeed, vTop) => ({ x: 0, y: 500, z: 0, vx: 0, vy: 0, vz: -airspeed, heading: 0, turn: 0, bank: 0, gamma: 0, airspeed, vTrim: 16, vTop });
  const env = (reduced = false) => ({ groundAt: () => 0, aspect: 16 / 9, reduced });
  const lens = (p, e = env()) => { const cam = createGliderCam(); let o; for (let i = 0; i < 300; i++) o = cam.step(DT, p, null, e); return o.fov; };
  const F = GCAM.chase.fov;
  assert.ok(Math.abs(lens(pose(16, 40)) - F) < 0.01 && Math.abs(lens(pose(40, 40)) - F - 15) < 0.01 && Math.abs(lens(pose(28, 40)) - F - 7.5) < 0.01);
  assert.equal(lens(pose(40, 0)), F, 'PRO: no speed lens high over the ground');
  assert.ok(Math.abs(lens(pose(40, 40), env(true)) - F) < 0.01, 'Reduce Motion: the cruise\'s lens');
});

test('the wind\'s rush rises with the arcade\'s speed past the gain\'s cap, and the flow adds its own', () => {
  const o = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1 }, hz: { wind: 1000 }, rate: { buffetDepth: 0 }, pan: {} });
  const at = (airspeed, flow = 0, vTop = 40) => gliderWind(o(), { airspeed, vTrim: 16, vTop, flow, vs: 10, hAgl: 300 });
  const cruise = at(16), fast = at(40), flowing = at(40, 1), pro = at(40, 0, 0);
  assert.ok(fast.gains.wind > pro.gains.wind * 1.39 && fast.hz.wind > pro.hz.wind * 1.49, 'faster, louder and brighter than PRO\'s capped rush');
  assert.ok(Math.abs(flowing.gains.wind / fast.gains.wind - 1.3) < 1e-9, 'the flow\'s soft rush');
  assert.ok(Math.abs(cruise.gains.wind - at(16, 0, 0).gains.wind) < 1e-9, 'at cruise the same as PRO\'s');
});

test('no speed streaks: at the arcade\'s top speed the air holds only the thermals\' motes and the feet\'s spray, never a line past the eye', () => {
  const { G, fx } = make();
  assert.ok(G.swap().ok); run(G, 30);
  G.place({ x: 0, y: 400, z: 0, heading: 0 }); G.hold(['KeyW']); run(G, 600);
  const S = arcadeSpeeds('hang'), v = G.stats().craft.airspeed;
  assert.ok(v > 0.9 * S.topMs, `at the top speed (${v} of ${S.topMs} m/s)`);
  const kinds = new Set(); for (let i = 0; i < fx.n; i++) kinds.add(Math.floor(fx.motes[i * 4 + 3] / 2));
  for (const k of kinds) assert.ok(k === 0 || k === 4, `a record of kind ${k} in the air at speed`);
});

test('the dial\'s flow arc: the arcade\'s face shows it from the scale\'s zero as far as the flow is full; PRO\'s has none', () => {
  const S = arcadeSpeeds('hang'), row = craftRow('hang', { stallMs: S.floorMs, smoothMs: S.topMs, vneMs: S.topMs, flow: true, scale: { kn: { max: 80, major: 20, minor: 5 } } });
  assert.equal(airReading(row, { flow: 0 }).flowAngle, DIAL.a0);
  assert.equal(airReading(row, { flow: 0.5 }).flowAngle, DIAL.a0 + DIAL.sweep / 2);
  assert.equal(row.scale.kn.max, 80, 'the arcade\'s own scale');
  assert.equal(airReading(craftRow('hang', { stallMs: 10, smoothMs: 20, vneMs: 24 }), { flow: 1 }).flowAngle, null);
});

test('the sailplane\'s airbrakes: a plate on each wing\'s top at the cover, built standing SPOILER.h tall (the shader folds it in)', () => {
  const M = sailMesh(), R = M.runs.near, xs = [], top = [];
  for (let i = R.first; i < R.first + R.count; i++) {
    const o = i * VF;
    if (M.data[o + 6] === SLOT.sailWing && M.data[o + 8] >= SPOILER.code - 0.5) { xs.push(M.data[o]); top.push(M.data[o + 8] - SPOILER.code); }
  }
  assert.ok(xs.some((x) => x > 2) && xs.some((x) => x < -2), 'both wings');
  assert.ok(Math.abs(Math.max(...top) - SPOILER.h) < 1e-5 && Math.abs(Math.min(...top)) < 1e-5, `standing from the skin to its height: ${Math.min(...top)} to ${Math.max(...top)}`);
  const span = xs.filter((x) => x > 0);
  assert.ok(Math.min(...span) >= 7.5 * SPOILER.s[0] - 1e-6 && Math.max(...span) <= 7.5 * SPOILER.s[1] + 1e-6, 'under the airbrake\'s cover');
});

test('the comfort rules hold in the arcade\'s tightest turn: the chase\'s yaw within its cap, its roll within 5°, while the wing turns past 180° in 7 s', () => {
  for (const craft of ['para', 'hang', 'sailplane']) {
    const { G } = make({ craft });
    G.swap(); run(G, 30); G.place({ x: 0, y: 600, z: 0, heading: 0 }); run(G, 60);
    G.hold(['KeyD']);
    let prev = null, maxYaw = 0, maxRoll = 0, turned = 0, h = G.craft.heading;
    for (let i = 0; i < 420; i++) {
      const o = G.camera(DT, {}, null); G.step(DT);
      turned += Math.atan2(Math.sin(G.craft.heading - h), Math.cos(G.craft.heading - h)); h = G.craft.heading;
      const yaw = Math.atan2(o.target[0] - o.pos[0], -(o.target[2] - o.pos[2]));
      if (prev != null) maxYaw = Math.max(maxYaw, Math.abs(Math.atan2(Math.sin(yaw - prev), Math.cos(yaw - prev))) / DT);
      prev = yaw;
      const right = [-(o.target[2] - o.pos[2]), 0, o.target[0] - o.pos[0]], rl = Math.hypot(right[0], right[2]) || 1;
      maxRoll = Math.max(maxRoll, Math.abs(Math.asin((o.up[0] * right[0] + o.up[2] * right[2]) / rl)));
    }
    assert.ok(turned > Math.PI, `${craft}: the wing turned ${(turned * 57.3).toFixed(0)}° in 7 s`);
    assert.ok(maxYaw <= GCAM.chase.yawMax * Math.PI / 180 + 1e-6, `${craft}: the chase's yaw ${(maxYaw * 57.3).toFixed(1)}°/s, the cap ${GCAM.chase.yawMax}°/s`);
    assert.ok(maxRoll <= GCAM.chase.rollMaxDeg * Math.PI / 180 + 1e-3, `${craft}: its roll ${(maxRoll * 57.3).toFixed(2)}°`);
  }
});

test('the lift column\'s motes: drawn round a craft in the column, faint, and none past 150 m of the eye (no pale specks on the far sky)', () => {
  const far = { n: 0, lit: 0, max: 0, eye: null };
  const sw = { pro: false }, B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: () => 300, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, services: () => null, reduced: () => false, veil: null, headless: true, aspect: () => 16 / 9,
    card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => 'para', pro: () => sw.pro, birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass() { return null; }, glider() {} }),
    render: () => ({ update(p, motes, n, eye) {
      if (!eye || G.stats().state !== 'aloft') return;
      for (let i = 0; i < n; i++) { const o = i * 4, a = motes[o + 3]; if (a >= 2) continue;   // (kind 0: a thermal's mote)
        const d = Math.hypot(motes[o] - eye[0], motes[o + 1] - eye[1], motes[o + 2] - eye[2]); far.lit++; far.max = Math.max(far.max, a); if (d > PLAY.columns.fadeM[1] + 1e-6) far.n++; }
    } }) });
  assert.ok(G.swap().ok); run(G, 30);
  // in the launch's own column, then 400 m off it
  const col = G.column(G.stats().craft.y);
  assert.ok(col, 'the launch\'s lift column');
  G.place({ x: col.x + 20, y: 300 + 250, z: col.z, heading: 0 }); G.hold(['KeyA']); run(G, 240);
  assert.ok(far.lit > 0, 'in the column its motes are drawn');
  assert.equal(far.n, 0, 'no mote past the fade');
  assert.ok(far.max <= PLAY.columns.k + 1e-6 && PLAY.columns.k <= 0.6, `a mote at most ${PLAY.columns.k} of a Sim mote's strength (${far.max})`);
  const lit = far.lit; G.hold([]);
  G.place({ x: col.x + 400, y: 300 + 250, z: col.z, heading: Math.PI / 2 }); run(G, 20);
  assert.equal(far.n, 0, '400 m off the column: none on the far sky');
  assert.ok(far.lit - lit < lit, 'and few or none at all');
});
