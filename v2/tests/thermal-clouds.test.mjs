// The clouds that mark the thermals (v2/sim/thermalClouds.js, thermals.js lives, the air's lives, the glider sky, render/clouds.js in
// air mode): on the real basin and three seeds, a cumulus over each strong live thermal that reaches the ceiling and none over a weak or
// shallow one; at most one in the spacing; the base on the ceiling; the lift ends at the base; the same seed and hour give the same
// sky; a cloud grows from its thermal's birth and thins after its end; the map; the glider sky's Fair; the key in air mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heightAt } from '../../src/sim/terrain.js';
import { createThermals, THERMALS } from '../sim/thermals.js';
import { createAir, LIFT } from '../sim/glider/lift.js';
import { createSun } from '../sim/sun.js';
import { THERMAL_CLOUDS as C, pickClouds, rasterClouds, mapCentre, skyWeight } from '../sim/thermalClouds.js';
import { DEFAULT_COVER, CLEAR_COVER, KEY } from '../sim/clouds.js';
import { createGliderSky, skyMenu } from '../sim/gliderSky.js';
import { weatherMenu } from '../../src/sim/weather/weatherMenu.js';
import { createClouds } from '../render/clouds.js';
import { createPipelineRegistry } from '../engine/pipelines.js';
import { smooth } from '../../src/sim/core/math.js';

const sunAt = (h) => { const s = createSun().sunAt(h); return { x: s.x, y: s.y, z: s.z, elevDeg: s.elevDeg }; };
const AT = [700, -500], T0 = 5000, CEIL = THERMALS.ceilM;
const sky = (seed, hour, t = T0, th = createThermals({ seed, height: heightAt })) => {
  const lives = [], out = [];
  const n = th.lives(AT[0], AT[1], C.reachM, t, hour, sunAt(hour), { ceilM: CEIL }, lives, C.decayS);
  const m = pickClouds(lives, n, { ceilM: CEIL, tReal: t }, out);
  return { lives: lives.slice(0, n), clouds: out.slice(0, m), th };
};
const top = (l) => [l.cx + l.leanX * (CEIL - l.sy), l.cz + l.leanZ * (CEIL - l.sy)];
const strong = (l) => l.wStar / THERMALS.wPeak >= C.strength[1] && l.sy + l.zi >= CEIL + C.depthM;
const grown = (l, t) => l.kind !== 'house' || (t >= l.born + C.growS && l.ended <= 0);

test('three seeds, 11:00 to 17:00: a cloud over each strong live thermal that reaches the ceiling, unless a stronger one holds the place; at most one in the spacing', () => {
  let held = 0, shown = 0;
  for (const seed of [1, 2, 3]) for (const hour of [11, 14, 17]) {
    const { lives, clouds } = sky(seed, hour), full = clouds.filter((c) => c.w >= 0.5);
    if (hour === 14) assert.ok(full.length >= 20, `seed ${seed} at 14:00: ${full.length} full clouds over 10 km round the eye`);
    for (const l of lives.filter((x) => strong(x) && grown(x, T0))) {
      const [x, z] = top(l);
      if (full.some((c) => Math.hypot(c.x - x, c.z - z) <= 300)) { shown++; continue; }
      assert.ok(clouds.some((c) => c.w >= 0.5 && Math.hypot(c.x - x, c.z - z) <= C.spacingM), `seed ${seed} ${hour}:00 thermal ${l.id}: no cloud, none holding it out`);
      held++;
    }
    for (const c of full) {
      const l = lives.find((x) => x.id === c.id);
      assert.ok(Math.hypot(...top(l).map((v, i) => v - [c.x, c.z][i])) <= 300, 'over its own column\'s top');
      for (const o of full) if (o !== c) assert.ok(Math.hypot(o.x - c.x, o.z - c.z) >= 0.85 * C.spacingM, `two full clouds ${Math.hypot(o.x - c.x, o.z - c.z).toFixed(0)} m apart`);
    }
  }
  assert.ok(shown > 30 && held > 30, `shown ${shown}, held out ${held}`);
});

test('a weak or shallow column stays blue: no cloud over it', () => {
  let blue = 0;
  for (const seed of [1, 2, 3]) for (const hour of [11, 14, 17, 18.75]) {
    const { lives, clouds } = sky(seed, hour);
    for (const l of lives) {
      if (l.wStar / THERMALS.wPeak > C.strength[0] && l.sy + l.zi > CEIL - C.depthM) continue;
      blue++;
      assert.ok(!clouds.some((c) => c.id === l.id), `seed ${seed} ${hour}: a cloud over a blue thermal`);
    }
  }
  assert.ok(blue > 500, `${blue} blue thermals`);
  assert.equal(sky(1, 18.75).clouds.length, 0, 'the evening: no column strong enough');
});

test('a strong column that tops out under the ceiling stays blue; the same column reaching it carries a cloud', () => {
  const col = (id, top) => ({ id, kind: 'anchor', wStar: THERMALS.wPeak, sy: 300, zi: top - 300, cx: id * 5000, cz: 0, leanX: 0, leanZ: 0, born: -Infinity, ended: -Infinity, hmax: 1 });
  const out = [];
  assert.equal(pickClouds([col(1, CEIL - 2 * C.depthM)], 1, { ceilM: CEIL, tReal: T0 }, out), 0, 'strong but shallow: blue');
  assert.equal(pickClouds([col(1, CEIL + 2 * C.depthM)], 1, { ceilM: CEIL, tReal: T0 }, out), 1, 'strong and deep: a cloud');
  assert.equal(out[0].w, 1);
});

test('a wing\'s sky scans compute only the cells newly in reach, past the memo\'s size (no whole re-scan)', () => {
  const th = createThermals({ seed: 1, height: heightAt }), lives = [], sun = sunAt(14);
  th.lives(AT[0], AT[1], C.reachM, T0, 14, sun, { ceilM: CEIL }, lives, C.decayS);
  const first = th.stats.cells, side = 2 * Math.ceil(C.reachM / THERMALS.cellM) + 1;
  let worst = 0;
  for (let k = 1; k <= 400; k++) {   // 60 km east, a scan each 150 m: the window passes THERMALS.memoMax cells
    const was = th.stats.cells;
    th.lives(AT[0] + k * 150, AT[1], C.reachM, T0 + k, 14, sun, { ceilM: CEIL }, lives, C.decayS);
    worst = Math.max(worst, th.stats.cells - was);
  }
  assert.ok(th.stats.cells > THERMALS.memoMax, `${th.stats.cells} cells read in all`);
  assert.ok(first > 1000 && worst <= side + 1, `the first scan ${first} cells, then at most ${worst} a scan (a new column ${side})`);
});

test('the lift ends at the cloud base: none at the ceiling or above it, lift under it', () => {
  const { lives } = sky(1, 14), l = lives.find((x) => strong(x) && x.kind === 'house' && x.sy < 400);
  const th = createThermals({ seed: 1, height: heightAt });
  const air = createAir({ windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, height: heightAt, thermals: th, sun: () => sunAt(14), hour: () => 14, tReal: () => T0, gusts: false, L: LIFT });
  const at = (y) => { const p = { x: l.cx, y, z: l.cz }; air.frame(p); air.at(p, {}); return air.view().terms.thermal; };
  assert.ok(at(CEIL - 300) > 0.5, `lift under the base: ${at(CEIL - 300)}`);
  for (const dy of [0, 50, 200]) assert.ok(at(CEIL + dy) <= 0, `${at(CEIL + dy)} m/s at ${dy} m over the base`);
});

test('the same seed and hour give the same sky; another seed another', () => {
  const a = sky(2, 14).clouds, b = sky(2, 14).clouds, c = sky(3, 14).clouds;
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map((o) => [o.x, o.z]), c.map((o) => [o.x, o.z]));
});

test('a cloud grows over 3 min from its thermal\'s birth, holds while it works, thins over 5 min after its end, then is gone', () => {
  const th = createThermals({ seed: 1, height: heightAt });
  const { lives, clouds } = sky(1, 14, T0, th);
  const c = clouds.find((o) => o.w > 0.9 && lives.find((l) => l.id === o.id).kind === 'house'), l = lives.find((x) => x.id === c.id);
  const w = (t) => sky(1, 14, t, th).clouds.find((o) => o.id === c.id)?.w ?? 0;
  const end = l.born + l.life;
  assert.equal(w(l.born - THERMALS.fadeS - 1), 0, 'before its birth');
  assert.ok(w(l.born + 30) < 0.5 * c.w, `young: ${w(l.born + 30)}`);
  assert.ok(Math.abs(w(l.born + C.growS + 1) - c.w) < 1e-9 && Math.abs(w(end) - c.w) < 1e-9, 'held while it works');
  assert.ok(w(end + C.decayS / 2) > 0.2 * c.w && w(end + C.decayS / 2) < 0.8 * c.w, `fraying: ${w(end + C.decayS / 2)}`);
  assert.equal(w(end + C.decayS + 1), 0, 'gone');
});

test('the map: a disc of coverage with a crown, centred on its texel grid; the weight is 0 under Clear and 1 from Fair', () => {
  const tm = C.map.spanM / C.map.side, [cx, cz] = mapCentre(1234.5, -987.6);
  assert.equal(cx / tm, Math.round(cx / tm)); assert.equal(cz / tm, Math.round(cz / tm));
  const data = new Uint8Array(C.map.side ** 2 * 2), cl = { x: cx + 2000, z: cz - 1000, rM: 500, topM: 600, w: 1 };
  rasterClouds([cl], 1, cx, cz, data);
  const at = (x, z) => { const i = Math.floor((x - cx) / tm + C.map.side / 2), j = Math.floor((z - cz) / tm + C.map.side / 2), o = 2 * (j * C.map.side + i); return [data[o] / 255, data[o + 1] / 255]; };
  assert.ok(at(cl.x, cl.z)[0] > 0.75 && at(cl.x + 400, cl.z)[0] < at(cl.x + 150, cl.z)[0], 'full at the centre, easing out');
  assert.equal(at(cl.x + 560, cl.z)[0], 0, 'nothing past its radius');
  assert.ok(at(cl.x, cl.z)[1] > at(cl.x + 400, cl.z)[1] + 0.08, 'the crown: highest at the centre');
  assert.equal(skyWeight(CLEAR_COVER), 0); assert.equal(skyWeight(DEFAULT_COVER), 1); assert.equal(skyWeight(0.85), 1);
  assert.ok(skyWeight((CLEAR_COVER + DEFAULT_COVER) / 2) === 0.5);
});

test('the glider sky: a flight under the opening Clear sets Fair and gives Clear back; a chosen weather is kept', () => {
  const deck = { value: DEFAULT_COVER };
  const g = createGliderSky(weatherMenu({ deck, start: 'clear' }));
  g.air(true); assert.equal(g.menu.current(), 'fair'); assert.ok(g.set);
  assert.equal(g.saved(), 'clear', 'a reload under the glider\'s Fair carries Clear: the next card has no chosen weather');
  g.air(true); assert.equal(g.menu.current(), 'fair');
  g.air(false); assert.equal(g.menu.current(), 'clear'); assert.ok(!g.set);
  g.menu.pick('clear'); g.air(true); assert.equal(g.menu.current(), 'clear', 'the player picked Clear: a blue day aloft');
  const opened = createGliderSky(weatherMenu({ deck, start: 'clear' }), { chosen: true });
  opened.air(true); assert.equal(opened.menu.current(), 'clear', 'the URL or the card chose it');
  for (const [start, kept] of [[{ card: 'clear' }, 'fair'], [{ card: 'fair' }, 'fair'], [{ flag: 'clear' }, 'clear'], [{}, 'fair']]) {
    const page = skyMenu({ deck: { value: DEFAULT_COVER }, start }); page.air(true);
    assert.equal(page.menu.current(), kept, `opened on ${JSON.stringify(start)}: aloft ${kept}`);
  }
  const mid = createGliderSky(weatherMenu({ deck, start: 'clear' }));
  mid.air(true); mid.menu.pick('fair'); assert.equal(mid.saved(), 'fair', 'Fair picked in flight: a reload carries it');
  mid.air(false); assert.equal(mid.menu.current(), 'fair', 'Fair picked in flight: kept on the boat');
});

function fakeDevice() {
  const calls = { dispatches: [], textures: 0 };
  return {
    calls,
    createTexture: (d) => ({ ...d, createView: () => ({}) }), createSampler: () => ({}), createBuffer: (d) => ({ size: d.size }),
    createBindGroupLayout: (d) => ({ entries: d.entries }), createBindGroup: (d) => ({ entries: d.entries }), createPipelineLayout: (d) => d,
    createShaderModule: ({ label, code }) => ({ label, code, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d) => ({ label: d.label }), createRenderPipelineAsync: async (d) => ({ label: d.label }),
    createCommandEncoder: () => ({ beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} }), finish: () => ({}) }),
    queue: { writeBuffer() {}, writeTexture() { calls.textures++; }, submit() {} },
    pushErrorScope() {}, popErrorScope: async () => null,
  };
}

test('the key in air mode: the slab on the ceiling, the map written once a version, no re-bake for a wing\'s flight, a whole one on the switch and on a jump', async () => {
  const dev = fakeDevice(), reg = createPipelineRegistry(dev, { errors: [] });
  const cl = createClouds({ device: dev, reg, frameBGL: {}, frameBG: {}, U: { byteOffset: 0 }, frameStruct: 'struct Frame { x: vec4f }', pixels: 1280 * 720 });
  const wind = { speedMs: 0, dirDeg: 0 }, { clouds } = sky(1, 14);
  const air = { clouds, n: clouds.length, version: 1, x: 700, z: -500, ceilM: CEIL };
  cl.update({ wind, t: 0, eye: [700, 300, -500] });
  assert.equal(cl.params[32], 0, 'Sail first');
  assert.equal(cl.update({ wind, t: 0.02, eye: [700, 300, -500], air }).rows, cl.size[1], 'into air mode: the whole key');
  assert.equal(dev.calls.textures, 1); assert.deepEqual([cl.params[6], cl.params[7], cl.params[32]], [CEIL, C.thickM, 1]);
  near(cl.params[35], 1, 1e-6, 'the weight at Fair\'s deck');
  const full = cl.stats.full;
  for (let f = 1; f <= 1800; f++) cl.update({ wind, t: f / 60, eye: [700 + f * 0.5, 300, -500], air });   // 30 s at 30 m/s
  assert.equal(cl.stats.full, full, 'no re-bake along the flight'); assert.equal(dev.calls.textures, 1, 'one write a version');
  air.version++; cl.update({ wind, t: 31, eye: [1600, 300, -500], air }); assert.equal(dev.calls.textures, 2);
  cl.update({ wind, t: 31.1, eye: [4000, 300, -500], air }); assert.equal(cl.stats.full, full + 1, 'a jump (a launch, a retry)');
  cl.update({ wind, t: 31.2, eye: [4000, 300, -500], deck: { coverage: CLEAR_COVER }, air }); assert.equal(cl.params[35], 0, 'Clear: a blue day');
  cl.update({ wind, t: 31.3, eye: [4000, 1.6, -500] }); assert.equal(cl.stats.full, full + 2, 'back to Sail: the whole key');
  assert.deepEqual([cl.params[6], cl.params[32]], [700, 0]);
});

test('the far cumulus\'s coverage read: the cubic B-spline at L0-L1 (the key stepped every frame), bilinear at L2-L3 (every 2nd), none in Sail', async () => {
  const dev = fakeDevice(), reg = createPipelineRegistry(dev, { errors: [] });
  const cl = createClouds({ device: dev, reg, frameBGL: {}, frameBG: {}, U: { byteOffset: 0 }, frameStruct: 'struct Frame { x: vec4f }', pixels: 1280 * 720 });
  const wind = { speedMs: 0, dirDeg: 0 }, { clouds } = sky(1, 14), air = { clouds, n: clouds.length, version: 1, x: 700, z: -500, ceilM: CEIL };
  cl.update({ wind, t: 0, eye: [700, 1.6, -500] });
  assert.equal(cl.params[36], 0, 'Sail: no thermal map');
  cl.update({ wind, t: 0.02, eye: [700, 300, -500], air });
  assert.equal(cl.params[36], 1, 'L0-L1: cubic');
  cl.setEvery(2);
  for (let f = 0; f < 4; f++) cl.update({ wind, t: 0.04 + f / 60, eye: [700, 300, -500], air });
  assert.equal(cl.params[36], 0, 'L2-L3: bilinear');
  cl.setEvery(1); cl.update({ wind, t: 0.2, eye: [700, 300, -500], air });
  assert.equal(cl.params[36], 1, 'back up the ladder: cubic again');
});
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);

test('thermal identity shapes the crown while the base and world registration stay fixed', () => {
  const n = C.map.side, step = C.map.spanM / n;
  const map = (id, cx) => rasterClouds([{ id, x: 0, z: 0, w: 1, rM: 600, topM: 900 }],
    1, cx, 0, new Uint8Array(n * n * 2));
  const a = map(7, 0), b = map(13, 0), shifted = map(7, step);
  let distinct = 0;
  for (let i = 2; i < a.length; i += 2) {
    assert.equal(a[i], b[i]);
    if (a[i + 1] !== b[i + 1]) distinct++;
    assert.equal(a[i], shifted[i - 2]);
    assert.equal(a[i + 1], shifted[i - 1]);
  }
  assert.ok(distinct > 20);
});
