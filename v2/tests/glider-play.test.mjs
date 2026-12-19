// The glider as played (v2/living/gliderPlayer.js flying sim/glider/glide.js): one flight for every craft; Space is the craft's real
// descent tool (glide.js DESCENT: the sailplane's airbrakes out, the hang glider's drogue with its pilot sat up, the paraglider's big
// ears); a dive buys speed and a pull-up spends it; no stall break, no spin; a landing hands off or flared is soft; the descent tip
// names the craft's tool. Its hands (sim/gliderInput.js): Space, the pad's left trigger and a second finger. Its feel: the chase's lens
// widens with the dive's speed (sim/gliderCam.js), the wind's rush rises with it (audio/gliderMix.js), no streaks in the air at any
// speed; the airbrake plates (render/sailplaneMesh.js); the hands-off sweep's sample (tests/helpers/glideStarts.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGliderPlayer, brakeTip, TIPS } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { createKeyRamp, readGliderPad, touchFly, mergeHands, GPAD } from '../sim/gliderInput.js';
import { createGliderCam, GCAM } from '../sim/gliderCam.js';
import { gliderWind } from '../audio/gliderMix.js';
import { SPOILER } from '../render/sailplaneMesh.js';
import { VF, SLOT } from '../render/gliderMesh.js';
import { DESCENT, trimMs } from '../sim/glider/glide.js';
import { SAMPLE, hard } from './helpers/glideStarts.mjs';
import { sailMesh } from './helpers/sailplane.mjs';

const DT = 1 / 60, sun = createSun(), CRAFTS = ['para', 'hang', 'sailplane'];
// open water 50 m deep under a calm sky; the drawn poses, the particles' records and the skipper's lines kept
function make({ craft = 'hang', height = () => -50, wind = { vx: 0, vz: 0 } } = {}) {
  const poses = [], lines = [], fx = { motes: null, n: 0 }, hint = { note: (text, key, speak, o) => lines.push([text, o?.kind]) };
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height, windField: { sample: () => ({ ...wind, speed: Math.hypot(wind.vx, wind.vz) }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p, motes, n) { if (p) poses.push({ ...p }); fx.motes = motes; fx.n = n; } }), services: () => ({ get: (k) => (k === 'hint' ? hint : null) }),
    reduced: () => false, veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => craft,
    birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass() { return null; }, glider() {} }) });
  return { G, poses, lines, fx };
}
const run = (G, n) => { for (let i = 0; i < n; i++) { G.camera(DT, {}, null); G.step(DT); } };

test('one flight for every craft: glide.js\'s craft, no flight pick', () => {
  for (const craft of CRAFTS) {
    const { G } = make({ craft });
    assert.ok(G.swap().ok); run(G, 30);
    assert.equal(G.craft.assist?.bankDeg > 0, true, `${craft}: an assisted craft`);
    assert.equal(G.flight, undefined); assert.equal(G.stats().mode, undefined);
  }
});

test('Space is the craft\'s descent tool: 2.5 m/s down or more, at least 1.4 times the hands-off sink, no speed gained; the sailplane\'s airbrakes out, the hang glider\'s pilot sat up', () => {
  for (const craft of CRAFTS) {
    const { G, poses } = make({ craft });
    G.swap(); run(G, 30); G.place({ x: 4000, y: 900, z: 0, heading: 0 }); Object.assign(G.craft.w, { x: 0, y: 0, z: 0 }); run(G, 600);   // far from the launch's thermal
    const free = -G.stats().craft.climb, v0 = G.stats().craft.airspeed;
    G.hold(['Space']); run(G, 600);
    const s = G.stats(), last = poses.at(-1);
    assert.ok(s.descent > 0.95 && -s.craft.climb > Math.max(2.5, 1.4 * free) && s.craft.airspeed < v0 * 1.15, `${craft} (${DESCENT[craft]}): ${-s.craft.climb} m/s down, hands off ${free}; ${s.craft.airspeed} m/s, was ${v0}`);
    if (craft === 'sailplane') assert.ok(last.spoiler > 0.95, `airbrakes ${last.spoiler}`);
    if (craft === 'hang') assert.ok(last.upright > 0.95, `pilot upright ${last.upright}`);
    G.hold([]); run(G, 120);
    assert.ok(G.stats().descent < 0.05 && poses.at(-1).spoiler < 0.05, `${craft}: let go, the tool is in again`);
  }
  for (const craft of CRAFTS) {
    const t = brakeTip(craft);
    assert.equal(t.kind, TIPS.brake.kind);
    assert.ok(t.keys.includes(DESCENT[craft]) && t.touch.includes(DESCENT[craft]) && !/\{tool\}/.test(t.keys + t.touch), `${craft}: ${t.keys} / ${t.touch}`);
  }
});

test('a dive buys speed and a pull-up spends it: W gains speed, S after it climbs while the speed falls, and never more height back than was lost', () => {
  for (const craft of CRAFTS) {
    const { G } = make({ craft });
    G.swap(); run(G, 30); G.place({ x: 0, y: 900, z: 0, heading: 0 }); run(G, 300);
    const a = G.stats().craft;
    G.hold(['KeyW']); run(G, 360);
    const b = G.stats().craft;
    G.hold(['KeyS']); let top = b.y, vTop = b.airspeed;
    for (let i = 0; i < 900; i++) { run(G, 1); const c = G.stats().craft; if (c.y > top) { top = c.y; vTop = c.airspeed; } }
    assert.ok(b.airspeed > a.airspeed * 1.2, `${craft}: the dive ${a.airspeed} → ${b.airspeed} m/s`);
    assert.ok(top > b.y + 1 && vTop < b.airspeed, `${craft}: the pull-up climbs ${(top - b.y).toFixed(1)} m and spends speed (${b.airspeed} → ${vTop})`);
    assert.ok(top < a.y, `${craft}: never more height back than the dive lost (${top} vs ${a.y})`);
  }
});

test('no stall break, no spin: S held for a minute and full roll with S never drops a wing past the bank asked, and the flight goes on', () => {
  for (const craft of CRAFTS) {
    const { G } = make({ craft });
    G.swap(); run(G, 30); G.place({ x: 0, y: 900, z: 0, heading: 0 }); run(G, 60);
    G.hold(['KeyS']); let worst = 0;
    for (let i = 0; i < 3600; i++) { run(G, 1); worst = Math.max(worst, Math.abs(G.stats().craft.bank)); }
    assert.ok(worst < 2 && G.craft.clEff <= 0.9 * G.craft.polar.clMax + 1e-9, `${craft}: wings level (${worst}°), the CL under 0.9 clMax (${G.craft.clEff})`);
    G.hold(['KeyS', 'KeyD']); let over = 0;
    for (let i = 0; i < 1800; i++) { run(G, 1); over = Math.max(over, G.stats().craft.bank - G.craft.assist.bankDeg); }
    assert.ok(over < 1 && G.stats().state === 'aloft', `${craft}: the bank held to its limit (${over.toFixed(2)}° over), still aloft`);
  }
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

// from 40 m over a meadow and over the lake: hands off, Space then S, S held, Space let go at 2 m (calm, or on the meadow with 10 m/s
// behind). On the lake the paraglider lands in the water; a hang glider or a sailplane ditching past the water's speed line is a soft
// ditch: the crash card (then Try again), at no more than 3 m/s down, never a dive in
const calmEnd = (craft, ground, r) => (ground > 0 ? r.state === 'ground' && ['clean', 'runout'].includes(r.end?.grade)
  : craft === 'para' ? r.state === 'water' && r.end?.grade === 'water' : (r.end?.grade === 'water' || r.end?.cause === 'water') && (r.end?.vDown ?? 0) <= 3);
test('a landing is forgiving: every craft is down calmly inside 90 s, hands off or flared, whichever natural way it comes in', () => {
  const S = (h) => (h > 3 ? ['Space'] : ['KeyS']), calm = { vx: 0, vz: 0 }, behind = { vx: 0, vz: -10 };
  const plans = [['hands off', () => [], calm], ['hands off', () => [], behind], ['Space then S', S, calm], ['S held', () => ['KeyS'], calm], ['Space let go', (h) => (h > 2 ? ['Space'] : []), calm]];
  for (const craft of CRAFTS) for (const [where, ground] of [['meadow', 50], ['lake', -50]]) for (const [what, plan, wind] of plans) {
    if (wind === behind && (ground < 0 || craft === 'sailplane')) continue;   // 10 m/s behind over the water, or a sailplane's 33 m/s over the ground: too fast, as a real wing
    const r = approach(craft, ground, plan, { wind, s: 90 });
    const how = wind === behind ? 'a 10 m/s tailwind' : 'calm', ok = calmEnd(craft, ground, r);
    assert.ok(ok && r.t < 90, `${craft} on the ${where}, ${what}, ${how}: ${r.state} ${JSON.stringify(r.end && { grade: r.end.grade, cause: r.end.cause, vDown: r.end.vDown, gs: r.end.groundMs ?? r.end.groundSpeed })} at ${r.t.toFixed(1)} s`);
  }
});

test('S held near the ground lands from an unbraked pass too (the nose down onto it, then S): no float, no climb away', () => {
  for (const craft of CRAFTS) for (const [where, ground] of [['meadow', 50], ['lake', -50]]) {
    const r = approach(craft, ground, (h, t) => (t < 0.4 ? ['KeyW'] : ['KeyS']), { upM: 3.5, s: 12 });
    const ok = calmEnd(craft, ground, r) && (r.end?.vDown ?? 0) <= 3;
    assert.ok(ok, `${craft} on the ${where}: ${r.state} ${JSON.stringify(r.end && { grade: r.end.grade, cause: r.end.cause })} at ${r.t.toFixed(1)} s`);
  }
});

test('hands off from the starts (the sweep\'s sample): every craft that comes down does so softly', () => {
  assert.deepEqual(hard(SAMPLE), []);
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
test('the chase\'s lens widens with the dive\'s speed: its own at trim, 15° wider at the craft\'s top; Reduce Motion holds it', () => {
  const pose = (airspeed, vTop) => ({ x: 0, y: 500, z: 0, vx: 0, vy: 0, vz: -airspeed, heading: 0, turn: 0, bank: 0, gamma: 0, airspeed, vTrim: 16, vTop });
  const env = (reduced = false) => ({ groundAt: () => 0, aspect: 16 / 9, reduced });
  const lens = (p, e = env()) => { const cam = createGliderCam(); let o; for (let i = 0; i < 300; i++) o = cam.step(DT, p, null, e); return o.fov; };
  const F = GCAM.chase.fov;
  assert.ok(Math.abs(lens(pose(16, 40)) - F) < 0.01 && Math.abs(lens(pose(40, 40)) - F - 15) < 0.01 && Math.abs(lens(pose(28, 40)) - F - 7.5) < 0.01);
  assert.ok(Math.abs(lens(pose(40, 40), env(true)) - F) < 0.01, 'Reduce Motion: the trim\'s lens');
});

test('the wind\'s rush rises with the dive\'s speed past the gain\'s cap', () => {
  const o = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1 }, hz: { wind: 1000 }, rate: { buffetDepth: 0 }, pan: {} });
  const at = (airspeed, vTop = 40) => gliderWind(o(), { airspeed, vTrim: 16, vTop, vs: 10, hAgl: 300 });
  const trim = at(16), fast = at(40), capped = at(40, 0);
  assert.ok(fast.gains.wind > capped.gains.wind * 1.39 && fast.hz.wind > capped.hz.wind * 1.49, 'faster, louder and brighter than the capped rush');
  assert.ok(Math.abs(trim.gains.wind - at(16, 0).gains.wind) < 1e-9, 'at trim the same');
});

test('no speed streaks: in a full dive the air holds only the thermals\' motes and the feet\'s spray, never a line past the eye', () => {
  const { G, fx } = make();
  assert.ok(G.swap().ok); run(G, 30);
  G.place({ x: 0, y: 900, z: 0, heading: 0 }); G.hold(['KeyW']); run(G, 600);
  const v = G.stats().craft.airspeed;
  assert.ok(v > 1.5 * trimMs('hang', 900), `diving fast (${v} m/s)`);
  const kinds = new Set(); for (let i = 0; i < fx.n; i++) kinds.add(Math.floor(fx.motes[i * 4 + 3] / 2));
  for (const k of kinds) assert.ok(k === 0 || k === 4, `a record of kind ${k} in the air at speed`);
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
test('the comfort rules hold in the tightest turn: the chase\'s yaw within its cap, its roll within 5°, while the wing turns past 180° in 9 s', () => {
  for (const craft of ['para', 'hang', 'sailplane']) {
    const { G } = make({ craft });
    G.swap(); run(G, 30);
    G.setView('chase'); run(G, 60);
    G.place({ x: 0, y: 600, z: 0, heading: 0 }); run(G, 60);
    assert.equal(G.view().view, 'chase');
    G.hold(['KeyD']);
    let prev = null, maxYaw = 0, maxRoll = 0, turned = 0, h = G.craft.heading;
    for (let i = 0; i < 540; i++) {
      const o = G.camera(DT, {}, null); G.step(DT);
      turned += Math.atan2(Math.sin(G.craft.heading - h), Math.cos(G.craft.heading - h)); h = G.craft.heading;
      const yaw = Math.atan2(o.target[0] - o.pos[0], -(o.target[2] - o.pos[2]));
      if (prev != null) maxYaw = Math.max(maxYaw, Math.abs(Math.atan2(Math.sin(yaw - prev), Math.cos(yaw - prev))) / DT);
      prev = yaw;
      const right = [-(o.target[2] - o.pos[2]), 0, o.target[0] - o.pos[0]], rl = Math.hypot(right[0], right[2]) || 1;
      maxRoll = Math.max(maxRoll, Math.abs(Math.asin((o.up[0] * right[0] + o.up[2] * right[2]) / rl)));
    }
    assert.ok(turned > Math.PI, `${craft}: the wing turned ${(turned * 57.3).toFixed(0)}° in 9 s`);
    assert.ok(maxYaw <= GCAM.chase.yawMax * Math.PI / 180 + 1e-6, `${craft}: the chase's yaw ${(maxYaw * 57.3).toFixed(1)}°/s, the cap ${GCAM.chase.yawMax}°/s`);
    assert.ok(maxRoll <= GCAM.chase.rollMaxDeg * Math.PI / 180 + 1e-3, `${craft}: its roll ${(maxRoll * 57.3).toFixed(2)}°`);
  }
});
