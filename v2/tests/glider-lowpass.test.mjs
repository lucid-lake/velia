// The low pass's feel: the chase rides close behind a wing low over the pines (the crowns are its surface) and keeps a clear line
// to it through them; the lens widens 50° to 56° low and fast, none under Reduce Motion, the same path at 30, 60 and 120 Hz; the
// crown swish (one shot a crown abeam within 8 m, at most 6 a second, only over trees, panned by its side); the ground's rush;
// the skim (the feet's spray and its drag, the downwash on the lake); the beds play the shots and the hiss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGliderCam, GCAM } from '../sim/gliderCam.js';
import { createCrownSwish, gliderWind, SWISH, GLIDER_WIND } from '../audio/gliderMix.js';
import { createSkim, SKIM } from '../sim/glider/skim.js';
import { createCraft, stepFrame, airspeed } from '../sim/glider/flight.js';
import { createBeds } from '../audio/beds.js';
import { BedsMix } from '../audio/bedsMix.js';

const DEG = Math.PI / 180;
// a level glide north at V m/s, y m up, x and z from t
const pose = (t, { V = 12, y = 145, airspeed = V, vTrim = 12 } = {}) => ({ x: 0, y, z: -V * t, vx: 0, vy: 0, vz: -V, heading: 0, turn: 0, bank: 0, gamma: 0, airspeed, vTrim });
const behind = (o, p) => Math.hypot(o.pos[0] - p.x, o.pos[2] - p.z);
const forest = { groundAt: () => 100, crownsAt: () => 130, aspect: 16 / 9 };   // 30 m pines on ground 100 m up

test('15 m over the crowns the chase eases in close behind, as over the ground (the crowns are its surface); without them it stays far', () => {
  for (const [env, near] of [[forest, true], [{ groundAt: () => 100, aspect: 16 / 9 }, false]]) {
    const cam = createGliderCam(); let o, p;
    for (let i = 0; i < 900; i++) { p = pose(i / 60); o = cam.step(1 / 60, p, null, env); }
    const share = (40 - 15) / 37, want = GCAM.chase.back + (GCAM.approach.back - GCAM.chase.back) * share;
    if (near) assert.ok(Math.abs(behind(o, p) + 12 * (1 / 60) - want) < 0.05, `${behind(o, p).toFixed(2)} m behind, ${want.toFixed(2)} asked`);
    else assert.ok(behind(o, p) > GCAM.chase.back - 0.5, 'over bare ground 45 m down: the chase\'s own distance');
    assert.ok(o.pos[1] - 130 >= GCAM.ground.clearM - 1e-6, 'the eye over the crowns');
  }
});

test('a stand of pines between the chase and the wing pulls the eye in along its line, never under 8 m', () => {
  // the wing 10 m over the ground, a 45 m stand of pines 2 to 7 m behind it, across the chase's line
  const env = { groundAt: () => 100, crownsAt: (x, z) => (z > 2 && z < 7 ? 145 : 100), aspect: 16 / 9 };
  const cam = createGliderCam(); let o;
  for (let i = 0; i < 60; i++) o = cam.step(1 / 60, { ...pose(0, { y: 135 }), vz: 0, z: 0 }, null, env);
  const d = Math.hypot(o.pos[0], o.pos[1] - 135, o.pos[2]);
  assert.ok(d >= 8 - 1e-6 && d < GCAM.chase.back - 1, `${d.toFixed(2)} m from the wing`);
});

test('the lens: 56° low and fast, 50° at trim, 50° above 60 m, 50° under Reduce Motion; eased (τ 0.8 s); the same at 30, 60 and 120 Hz', () => {
  const run = (hz, o = {}, env = forest, s = 6) => { const cam = createGliderCam(); let r; for (let i = 0; i < s * hz; i++) r = cam.step(1 / hz, pose(i / hz, o), null, env); return r; };
  assert.ok(Math.abs(run(60, { V: 21 }).fov - 56) < 0.01, 'W full, 15 m over the pines');
  assert.ok(Math.abs(run(60, { V: 12 }).fov - 50) < 1e-9, 'trim');
  assert.ok(Math.abs(run(60, { V: 21, y: 200 }).fov - 50) < 1e-9, '70 m over the pines');
  assert.ok(Math.abs(run(60, { V: 21 }, { ...forest, reduced: true }).fov - 50) < 1e-9, 'Reduce Motion');
  assert.ok(Math.abs(run(60, { V: 18, y: 175 }).fov - (50 + 6 * 0.5 * 0.5)) < 0.01, 'half low, half fast');
  // the ease: a wing that turns fast low stands at 50° and reaches 63 % of the way in 0.8 s
  const cam = createGliderCam(); let r;
  for (let i = 0; i < 120; i++) r = cam.step(1 / 60, pose(i / 60, { V: 12 }), null, forest);
  for (let i = 0; i < 48; i++) r = cam.step(1 / 60, pose(2 + i / 60, { V: 21, airspeed: 21 }), null, forest);
  assert.ok(Math.abs(r.fov - (50 + 6 * (1 - Math.exp(-1)))) < 0.25, `after 0.8 s: ${r.fov.toFixed(2)}°`);
  const ref = run(60, { V: 21 }, forest, 3);
  for (const hz of [30, 120]) { const o = run(hz, { V: 21 }, forest, 3); assert.ok(Math.abs(o.fov - ref.fov) < 0.02 && Math.abs(o.pos[1] - ref.pos[1]) < 0.05 && Math.abs(o.pos[2] - ref.pos[2]) < 0.05, `${hz} Hz`); }
});

test('a position jump skips the intervening forest and resumes at the new wing', () => {
  const sw = createCrownSwish();
  let reads = 0;
  const top = () => { reads++; return 130; };
  const fly = (x, z) => sw.step(1 / 30, { x, y: 131, z, vx: 0, vz: -30 }, top);
  fly(-7000, 5000);
  assert.equal(fly(3900, 2400).length, 0);
  assert.equal(reads, 0);
  let shots = 0;
  for (let i = 1; i <= 60; i++) shots += fly(3900, 2400 - i).length;
  assert.ok(reads > 0 && shots > 0);
});

test('the crown swish: one shot a crown abeam within 8 m, louder nearer, panned to its side; at most 6 a second; none over bare ground or high', () => {
  const fly = (y, top, s = 4, V = 20.8) => {
    const sw = createCrownSwish(), shots = [], out = [];
    for (let i = 0; i <= s * 60; i++) { sw.step(1 / 60, { x: 0, y, z: -V * i / 60, vx: 0, vz: -V }, top, out); shots.push(...out.map((o) => ({ ...o, t: i / 60 }))); }
    return shots;
  };
  const pines = () => 130, low = fly(131, pines);
  assert.ok(low.length >= 20, `${low.length} shots in 4 s at 1 m over the crowns`);
  for (let k = 0; k + 6 < low.length; k++) assert.ok(low[k + 6].t - low[k].t >= 1 - 1 / 60 - 1e-9, 'never 7 within a second');
  assert.ok(low.every((o) => o.gain > 0 && o.gain <= SWISH.gain && Math.abs(o.pan) <= 1));
  assert.ok(low.some((o) => o.pan < 0) && low.some((o) => o.pan > 0), 'both sides');
  assert.equal(fly(131, () => NaN).length, 0, 'no trees, no swish');
  assert.equal(fly(130 + SWISH.nearM + SWISH.jitterM + 0.1, pines).length, 0, 'over 8 m above every crown');
  const mid = fly(136, pines);
  const mean = (a) => a.reduce((s, o) => s + o.gain, 0) / a.length;
  assert.ok(mid.length > 0 && mean(mid) < mean(low), 'farther, quieter');
});

test('the ground\'s rush: + 25 % at 5 m over the surface, nothing over 30 m; the shots and the hiss pass to the beds', () => {
  const base = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1 }, hz: { wind: 1000 }, rate: { buffetDepth: 0.3 }, pan: { wind: 0, rig: 0 }, shots: [] });
  const at = (o) => gliderWind(base(), { airspeed: 12, vTrim: 12, vs: 10, hAgl: 300, ...o });
  assert.ok(Math.abs(at({ hOver: 5 }).gains.wind - 1.25) < 1e-9); assert.ok(Math.abs(at({ hOver: 30 }).gains.wind - 1) < 1e-9);
  const o = at({ shots: [{ gain: 0.03, pan: -0.5 }], hiss: 1 });
  assert.deepEqual(o.shots, [{ gain: 0.03, pan: -0.5 }]); assert.equal(o.gains.hiss, GLIDER_WIND.hiss);
  // the wind step clears them each frame: a boat's ear has none
  const mix = new BedsMix(), inp = { state: {}, earWind: 5, hour: 12, t: 0 };
  mix.stepWind({ ...inp, windAdjust: (w) => gliderWind(w, { airspeed: 12, vTrim: 12, vs: 10, hAgl: 3, shots: [{ gain: 0.03, pan: 0 }], hiss: 1 }) });
  const w = mix.stepWind(inp);
  assert.equal(w.shots.length, 0); assert.equal(w.gains.hiss, 0);
});

test('the beds play each shot as a short envelope on its panner, and the hiss on its own gain', () => {
  const calls = [];
  const param = (name) => ({ value: 0, setTargetAtTime: (v, at, tau) => calls.push([name, 'target', v, tau]), setValueAtTime: (v) => calls.push([name, 'set', v]), cancelAndHoldAtTime() {}, cancelScheduledValues() {} });
  let k = 0;
  const node = (extra = {}) => ({ connect: (n) => n, ...extra });
  const ctx = { sampleRate: 8000, currentTime: 0, destination: node(),
    createGain: () => node({ gain: param(`g${k++}`) }), createBiquadFilter: () => node({ frequency: param('f'), Q: param('q'), gain: param('fg') }),
    createBufferSource: () => node({ playbackRate: param('r'), start() {} }), createStereoPanner: () => node({ pan: param(`pan${k++}`) }),
    createChannelSplitter: () => node(), createChannelMerger: () => node(), createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createWaveShaper: () => node(), createBuffer: (ch, n) => { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { duration: n / 8000, getChannelData: (c) => d[c] }; } };
  const beds = createBeds(ctx);
  const m = { gains: { wind: 0.2, bus: 0, rig: 0, whistle: 0, hiss: 0.05 }, hz: { wind: 500, windShelfDb: 0, dist: 16000, whistleCs: 900, whistle: 1900 }, rate: { buffet: 1, buffetDepth: 0.2 }, pan: { wind: 0, rig: 0 }, shots: [{ gain: 0.04, pan: 0.7 }] };
  calls.length = 0;
  beds.update(m, 1);
  const up = calls.filter((c) => c[1] === 'target' && c[2] === 0.04), down = calls.filter((c) => c[1] === 'target' && c[2] === 0 && c[3] < 0.05), pan = calls.filter((c) => c[1] === 'set' && c[2] === 0.7);
  assert.equal(up.length, 1, 'the swish up'); assert.ok(down.length >= 1, 'and down'); assert.equal(pan.length, 1, 'panned');
  assert.equal(calls.filter((c) => c[1] === 'target' && c[2] === 0.05 && c[3] === 0.08).length, 1, 'the hiss');
});

test('the skim: the feet 0–0.4 m over the lake at over 10 m/s throw spray, hiss and drag; higher, slower or over land, none; the downwash under 5 m of wing', () => {
  const at = (o) => { const sk = createSkim(), out = new Float32Array(400); let n = 0; for (let i = 0; i < 30; i++) n = sk.step(1 / 60, { x: 0, y: 0.2, z: -i * 0.3, vx: 0, vz: -18, hWing: 1.5, water: true, ...o }, out, 8); return { sk, n, out }; };
  const on = at({});
  assert.ok(on.n > 20 && on.sk.drag === SKIM.dragCd && on.sk.hiss > 0, `${on.n} drops`);
  assert.ok(Math.floor(on.out[8 + 3] / 2) === 4 && on.out[8 + 3] > 8 && on.out[8 + 1] >= 0, 'a drop: the motes\' skim kind (4), over the water');
  assert.equal(on.out[3], 0, 'the motes before it untouched');
  for (const o of [{ y: 0.5 }, { vz: -9 }, { water: false }]) { const r = at(o); assert.equal(r.n, 0, JSON.stringify(o)); assert.equal(r.sk.drag, 0); assert.equal(r.sk.hiss, 0); }
  assert.ok(Math.abs(at({}).sk.wash.k - 1) < 1e-9 && Math.abs(at({ hWing: 3.25 }).sk.wash.k - 0.5) < 1e-9);
  assert.equal(at({ hWing: 5.1 }).sk.wash, null); assert.equal(at({ water: false }).sk.wash, null);
  assert.deepEqual([at({}).sk.wash.ux, at({}).sk.wash.uz], [0, -1], 'along the track');
});

test('the spray reads from the chase view: a rooster tail up over 0.8 m that trails 4 m or more behind the feet', () => {
  const sk = createSkim(), out = new Float32Array(4 * SKIM.max);
  let top = 0, back = 0;
  for (let i = 0; i < 90; i++) {
    const z = -i * 0.3, n = sk.step(1 / 60, { x: 0, y: 0.2, z, vx: 0, vz: -18, hWing: 1.5, water: true }, out, 0);
    for (let k = 0; k < n; k++) { top = Math.max(top, out[4 * k + 1]); back = Math.max(back, out[4 * k + 2] - z); }
  }
  assert.ok(top > 0.8 && back >= 4, `up to ${top.toFixed(2)} m, ${back.toFixed(1)} m behind`);
});

test('the spray\'s drag slows the wing (energy lost, the rest of the model as it was)', () => {
  const fly = (dragCd) => { const c = createCraft('hang', { p: { x: 0, y: 300, z: 0 }, heading: 0, speedMs: 18, w: { x: 0, y: 0, z: 0 } }); for (let i = 0; i < 60; i++) stepFrame(c, { pitch: 0.6, roll: 0, dragCd }, { wx: 0, wy: 0, wz: 0, dw: 0 }, () => -1000, 1 / 60); return c; };
  const a = fly(0), b = fly(SKIM.dragCd);
  assert.ok(airspeed(b) < airspeed(a) - 0.05, `${airspeed(a).toFixed(2)} vs ${airspeed(b).toFixed(2)} m/s`);
  assert.deepEqual(fly(0), a, 'no drag: the same flight');
});

test('a seated sailplane loads the shell and pans toward the lifting tip, then goes quiet', () => {
  const mix = new BedsMix(), ear = { state: {}, earWind: 25, hour: 12, t: 0 };
  const at = (extra) => mix.stepWind({ ...ear, windAdjust: (o) => gliderWind(o, {
    craft: 'sailplane', seated: true, airspeed: 25, vTrim: 23, vs: 16, hAgl: 300, ...extra,
  }) });
  const steady = at({}).gains.airframe;
  assert.ok(steady > 0 && at({ load: 1.5 }).gains.airframe > steady);
  assert.ok(at({ spoiler: 1 }).gains.airframe > steady);
  assert.ok(at({ spanLift: 1 }).pan.wind < 0 && at({ spanLift: -1 }).pan.wind > 0);
  assert.equal(at({ cut: 1 }).gains.airframe, 0);
  assert.equal(at({ seated: false }).gains.airframe, 0);
  assert.equal(at({ craft: 'para' }).gains.airframe, 0);
  at({ gust: 2 });
  assert.equal(mix.stepWind(ear).gains.airframe, 0);
});
