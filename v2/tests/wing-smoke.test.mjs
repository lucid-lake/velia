import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wingTips, createWingSmoke, SMOKE, smokeWidth, smokePuff, smokeLit, smokeKink, smokeRag, smokeInk, smokePx, smokeNear, smokeSeen, smokeGrain, smokeFine } from '../render/wingSmoke.js';
import { createVapor, vaporTarget } from '../sim/glider/vapor.js';
import { ATMO, SUN, LAND_LOOK } from '../render/sky.js';
import { SMOKE_WGSL } from '../render/wingSmoke.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { createSunRays } from '../render/sunRays.js';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { HANG } from '../render/gliderMesh.js';
import { WING as SAIL_WING } from '../render/sailplaneMesh.js';

const level = (craft, extra = {}) => ({ craft, x: 100, y: 500, z: -40, heading: 0, pitch: 0, bank: 0, n: 1, swing: { roll: 0, pitch: 0 }, ...extra });
const dist = (t) => Math.hypot(t[0] - t[3], t[1] - t[4], t[2] - t[5]);

test('the tips: each craft\'s two wingtips, mirrored across its keel, turned with its heading and raised and lowered by its bank', () => {
  for (const [craft, span] of [['hang', HANG.spanM], ['sailplane', SAIL_WING.spanM], ['para', null]]) {
    const t = wingTips(level(craft));
    assert.ok(Math.abs((t[0] + t[3]) / 2 - 100) < 1e-6 && Math.abs(t[1] - t[4]) < 1e-6 && Math.abs(t[2] - t[5]) < 1e-6, `${craft}: mirrored (${[...t].map((v) => v.toFixed(2))})`);
    if (span) assert.ok(Math.abs(dist(t) - span) < 0.03 * span, `${craft}: ${dist(t).toFixed(2)} m apart, the span ${span} m`);
    else assert.ok(dist(t) > 6 && dist(t) < 11 && t[1] > 505, `the paraglider's canopy tips: ${dist(t).toFixed(2)} m apart, ${(t[1] - 500).toFixed(1)} m over the pilot`);
    const turned = wingTips(level(craft, { heading: Math.PI / 2 }));
    assert.ok(Math.abs(dist(turned) - dist(t)) < 1e-6 && Math.abs(turned[0] - turned[3]) < 0.1 * dist(t), `${craft}: turned 90°, the span lies along z`);
    const banked = wingTips(level(craft, { bank: 0.4 }));
    assert.ok(Math.abs(banked[1] - banked[4]) > 0.3 * dist(t), `${craft}: banked, one tip well under the other`);
  }
  const swung = wingTips(level('para', { swing: { roll: 0.2, pitch: 0 } })), still = wingTips(level('para'));
  assert.ok(Math.abs(swung[0] - still[0]) > 0.5, 'the paraglider\'s canopy tips swing with it');
});

// the puffs' widest and thinnest along a long trail
function puffRange(k) {
  const r = { w: [Infinity, 0], a: [Infinity, 0] };
  for (let s = 0; s < 3000; s += 0.05) { const p = smokePuff(s, k); r.w = [Math.min(r.w[0], p.w), Math.max(r.w[1], p.w)]; r.a = [Math.min(r.a[0], p.a), Math.max(r.a[1], p.a)]; }
  return r;
}

test('vapor builds with load and bank, earlier in rain, never unloaded', () => {
  const wet = { on: 1, rain: 1 };
  for (const w of [wet, null]) {
    assert.equal(vaporTarget(0, 1, w), 0);
    assert.equal(vaporTarget(0.75, 0.4, w), 0);
    assert.ok(vaporTarget(0, 2, w) > 0.65);
    assert.equal(vaporTarget(0.6, 1.1, w), vaporTarget(-0.6, 1.1, w));
  }
  assert.ok(vaporTarget(0.45, 1, wet) > vaporTarget(0.45, 1));
  assert.equal(vaporTarget(0.45, 1, { on: 0, rain: 1 }), 0);
});

test('vapor spreads and dissipates within four seconds, soft even by the eye', () => {
  assert.ok(SMOKE.lifeS[1] < 4 && SMOKE.alpha < 0.4 && SMOKE.flat === 0);
  assert.ok(smokeNear(0) < 0.1 && smokeNear(10) === 1);
  for (const k of [0, 1]) {
    assert.ok(smokeWidth(0) * puffRange(k).w[1] < 0.15);
    assert.ok(smokeWidth(3) > smokeWidth(0) * 3);
    assert.deepEqual(smokeKink(12, 0, k), [0, 0]);
    assert.ok(Math.hypot(...smokeKink(12, 2, k)) > 0.01);
  }
  for (const h of [720, 1440]) {
    assert.ok(smokePx(0.3, 1, 1.6, h).wide <= 5 * h / 720);
    assert.ok(smokePx(0.1, 800, 1.6, h).alpha < 0.2);
  }
});
const seenAt = (d, lines = 720) => ({ mpp: d / (0.5 * lines * (1 / Math.tan((55 * Math.PI) / 360))), k720: Math.max(1, lines / 720) });
test('a ragged edge in cells of about 3 pixels at any range, 1x or 2x: the core\'s width and the density break up between 1 less their share and 1, never wider than the quad', () => {
  for (const d of [30, 200, 800]) for (const lines of [720, 1440]) {
    const v = seenAt(d, lines), r = [];
    for (let i = 0; i < 6000; i++) r.push(smokeRag(40 + (i * v.mpp * v.k720) / 10, 0, v.mpp, v.k720));   // a tenth of a 720-line pixel a step
    const e = r.map((x) => x.edge), al = r.map((x) => x.a);
    assert.ok(Math.max(...e) <= 1 && Math.min(...e) <= 0.75 && Math.min(...al) >= 1 - SMOKE.rag.a - 1e-9,
      `${d} m, ${lines} lines: core × ${Math.min(...e).toFixed(2)} to ${Math.max(...e).toFixed(2)}`);
    // cells about 3 px: along 600 px of the line the edge turns (a local extreme) between 36 and 240 times
    let turns = 0;
    for (let i = 1; i < e.length - 1; i++) if ((e[i] - e[i - 1]) * (e[i + 1] - e[i]) < 0) turns++;
    assert.ok(turns >= 36 && turns <= 240, `${d} m, ${lines} lines: ${turns} turns over 600 px`);
  }
  // the same metres at 1x and 2x; each tip its own
  const a = seenAt(100, 720), b = seenAt(100, 1440);
  assert.deepEqual(smokeRag(77.7, 0, a.mpp, a.k720), smokeRag(77.7, 0, b.mpp, b.k720));
  assert.notEqual(smokeRag(77.7, 0, a.mpp).edge, smokeRag(77.7, 1, a.mpp).edge);
});
test('a fuzzy, broken-up thread: its density and its edge vary along it in fine and coarse cells, each tip its own; the finest cells fade out where they fall under a pixel', () => {
  for (const k of [0, 1]) {
    const a = [], e = [];
    for (let s = 0; s < 800; s += 0.02) { const g = smokeGrain(s, k); a.push(g.a); e.push(g.edge); }
    assert.ok(Math.min(...a) <= 0.85 && Math.min(...a) >= 0.75 && Math.max(...a) >= 0.95 && Math.min(...e) <= 0.8 && Math.max(...e) >= 0.95,
      `tip ${k}: alpha × ${Math.min(...a).toFixed(2)} to ${Math.max(...a).toFixed(2)}, core × ${Math.min(...e).toFixed(2)} to ${Math.max(...e).toFixed(2)}`);
    // fine: neighbouring 2 cm steps differ (cells 0.13 m), so it is not just a slow swell
    let moves = 0; for (let i = 1; i < a.length; i++) if (Math.abs(a[i] - a[i - 1]) > 0.0008) moves++;
    assert.ok(moves > 0.9 * a.length, 'fine-grained');
  }
  assert.notEqual(smokeGrain(100, 0).a, smokeGrain(100, 1).a);
  // sub-pixel cells are dropped: with no fine share the alpha moves only with the coarse cells (1.1 m), not the 0.13 m ones
  let swing = 0; for (let s = 0; s < 0.5; s += 0.02) swing = Math.max(swing, Math.abs(smokeGrain(300 + s, 0, 0).a - smokeGrain(300, 0, 0).a));
  let swingFine = 0; for (let s = 0; s < 0.5; s += 0.02) swingFine = Math.max(swingFine, Math.abs(smokeGrain(300 + s, 0, 1).a - smokeGrain(300, 0, 1).a));
  assert.ok(swing < 0.6 * swingFine, `over 0.5 m: ${swing.toFixed(2)} without the fine grain, ${swingFine.toFixed(2)} with it`);
  assert.ok(smokeFine(0.3) === 0 && smokeFine(3) === 1 && smokeFine(1.5) > 0 && smokeFine(1.5) < 1, 'under a pixel gone, over 2.5 px all');
});

test('the ink kept: a piece\'s alpha falls as its wobbles stretch it, so a tight wobble seen from afar never stacks into a dark bead', () => {
  const ds = SMOKE.spacingM / SMOKE.sub;
  for (const k of [0, 1]) {
    let worst = 0, least = 1;
    for (let s = 40; s < 440; s += ds) {
      const a = smokeKink(s, 15, k), b = smokeKink(s + ds, 15, k), len = Math.hypot(ds, b[0] - a[0], b[1] - a[1]), ink = smokeInk(s, s + ds, 15, k);
      // the ink a piece lays (its alpha × its curled length) never more than its share of the trail's run, but at the floor inkMin
      if (ink > SMOKE.inkMin) worst = Math.max(worst, (ink * len) / ds);
      least = Math.min(least, ink);
    }
    assert.ok(worst <= 1 + 1e-9 && least < 1 && least >= SMOKE.inkMin, `tip ${k}: at most ${worst.toFixed(3)} of the run's ink; the least kept ${least.toFixed(2)}`);
  }
  assert.equal(smokeInk(50, 50 + ds, 0, 0), 1, 'fresh and straight: all of it');
});

test('two threads a span apart: the longest cells shared, the tips\' own wobbles never closing the gap by more than a fifth of the smallest span', () => {
  const span = Math.min(dist(wingTips(level('para'))), HANG.spanM, SAIL_WING.spanM);
  let worst = 0;
  for (const age of [5, 15, 30]) for (let s = 0; s < 2000; s += 0.25) {
    const a = smokeKink(s, age, 0), b = smokeKink(s, age, 1);
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  assert.ok(worst <= 0.2 * span, `the threads' offsets differ by at most ${worst.toFixed(2)} m (the span ${span.toFixed(1)} m)`);
  assert.notDeepEqual(smokeKink(100, 15, 0), smokeKink(100, 15, 1), 'each its own wobbles');
});

// the sun's light at the lake (render/sky.js's atmosphere: Rayleigh, Mie and ozone along the ray to the top) at an elevation (deg)
function sunAt(elevDeg) {
  const r0 = ATMO.Rg + SUN.lakeAltKm, mu = Math.sin((elevDeg * Math.PI) / 180), b = r0 * mu, d = -b + Math.sqrt(b * b - r0 * r0 + ATMO.Rt ** 2), n = 400, od = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * d, h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * mu) - ATMO.Rg;
    const ray = Math.exp(-h / ATMO.rayleighH), mie = Math.exp(-h / ATMO.mieH), oz = Math.max(0, 1 - Math.abs(h - ATMO.ozoneCentre) / ATMO.ozoneWidth);
    for (let c = 0; c < 3; c++) od[c] += (ATMO.rayleigh[c] * ray + (ATMO.mie + ATMO.mieAbs) * mie + ATMO.ozone[c] * oz) * (d / n);
  }
  return od.map((o) => SUN.illuminance * Math.exp(-o));
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);

test('cool vapor under a low sun with bounded forward scattering', () => {
  for (const elev of [2, 4, 8, 15, 30, 60]) {
    const sun = sunAt(elev);
    // the sun alone (no sky light to grey it): the colour's saturation and its share of the sun's light
    const back = smokeLit([0, 0, 0], sun, 1), side = smokeLit([0, 0, 0], sun, 0);
    assert.ok(sat(back) <= 0.22 && sat(side) <= 0.22, `sun ${elev}°: backlit saturation ${sat(back).toFixed(3)} (the sun's own ${sat(sun).toFixed(2)}; ${back.map((v) => v.toFixed(4))})`);
    assert.ok(lum(back) <= 1.5 * lum(side), `sun ${elev}°: backlit ${(lum(back) / lum(side)).toFixed(2)} × the side-lit trail`);
    assert.ok(lum(back) > 0.1 * lum(sun) && lum(back) < 0.3 * lum(sun), `sun ${elev}°: backlit, ${((100 * lum(back)) / lum(sun)).toFixed(2)} % of the sun's light`);
  }
});

test('the air: the trail takes the land\'s share of the aerial perspective, greyed, so the haze never paints it paler or tan', () => {
  const lit = [0.002, 0.002, 0.002], T = [0.7, 0.75, 0.8];
  for (const inS of [[0.5, 0.45, 0.4], [0.6, 0.38, 0.18]]) {   // a warm haze, a golden one
    const seen = smokeSeen(lit, T, inS);
    // the ground's air (sky.js aerialLand: mix(col, col × T + inS, hazeK)) for a shadowed forest as dark as the trail
    const land = lit.map((c, i) => c + (c * T[i] + inS[i] - c) * LAND_LOOK.hazeK);
    assert.ok(lum(seen) <= lum(land) + 1e-9, `the trail ${lum(seen).toFixed(4)}, the land ${lum(land).toFixed(4)}`);
    assert.ok(lum(seen) < 0.2 * lum(inS), `the air on it ${(lum(seen) / lum(inS)).toFixed(2)} of the full in-scatter`);
    assert.ok(sat(seen) <= 0.02, `through the haze (its own saturation ${sat(inS).toFixed(2)}): ${sat(seen).toFixed(2)}, grey`);
  }
  // lit by a golden sky and a low sun, backlit: the light greyed too
  const gold = smokeLit([0.9, 0.55, 0.3], sunAt(3), 1);
  assert.ok(sat(gold) <= 0.22, `a golden sky's light on it: saturation ${sat(gold).toFixed(2)}`);
});

// a blend state's result for a source and a destination (rgba), the factors the pipelines name
function blended(b, src, dst) {
  const k = { zero: () => 0, one: () => 1, 'src-alpha': () => src[3], 'one-minus-src-alpha': () => 1 - src[3], 'dst-alpha': () => dst[3] }, ch = (op, i) => src[i] * k[op.srcFactor]() + dst[i] * k[op.dstFactor]();
  return [0, 1, 2].map((i) => ch(b.color, i)).concat(ch(b.alpha, 3));
}
test('the sun\'s rays are never lit over the smoke: the smoke leaves the share of the frame it does not cover in the frame\'s alpha, and the rays add their light scaled by it', () => {
  const smokeReg = {}, raysReg = {}, noop = () => ({});
  const g = fakeGpu();
  createWingSmoke({ device: g.device, reg: { shader: noop, add: (n, d) => { smokeReg[n] = d; }, get: noop }, frameBGL: {}, frameStruct: '', sky: { skyBGL: {}, skyBG: 0 }, hdrTarget: { format: 'rgba16float' } });
  const had = { u: globalThis.GPUBufferUsage, s: globalThis.GPUShaderStage };
  globalThis.GPUBufferUsage ??= { UNIFORM: 64, COPY_DST: 8 }; globalThis.GPUShaderStage ??= { FRAGMENT: 2, VERTEX: 1 };
  try {
    createSunRays({ device: { ...g.device, createBindGroupLayout: noop, createPipelineLayout: noop }, reg: { shader: noop, add: (n, d) => { raysReg[n] = d; }, has: () => true }, frameBGL: {}, sky: { skyBGL: {} }, frameStruct: '', hdrFormat: 'rgba16float' });
  } finally { globalThis.GPUBufferUsage = had.u; globalThis.GPUShaderStage = had.s; if (had.u === undefined) delete globalThis.GPUBufferUsage; if (had.s === undefined) delete globalThis.GPUShaderStage; }
  const smoke = smokeReg['glider-smoke'].fragment.targets[0].blend, rays = raysReg['sun-rays-up'](1).fragment.targets[0].blend;
  const scene = [0.5, 0.4, 0.3, 1], haze = [0.8, 0.7, 0.6, 0];
  for (const cover of [0, 0.5, 1]) {
    const black = blended(smoke, [0, 0, 0, cover], scene), end = blended(rays, haze, black);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(end[c] - (scene[c] * (1 - cover) + haze[c] * (1 - cover))) < 1e-9, `cover ${cover}: the rays on a black thread ${end[c].toFixed(3)}`);
    assert.ok(Math.abs(end[3] - (1 - cover)) < 1e-9, 'the rays leave the frame\'s alpha');
  }
  assert.deepEqual(blended(rays, haze, scene).slice(0, 3), [1.3, 1.1, 0.9].map((v, i) => scene[i] + haze[i]), 'off the smoke the rays add all their light');
});

// a device that keeps every write: [buffer label, byte offset, the floats written]
function fakeGpu() {
  const writes = [], destroyed = [];
  const device = { createBuffer: (d) => ({ ...d, destroy() { destroyed.push(d.label); } }), createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d,
    queue: { writeBuffer: (b, o, data, off = 0, n) => writes.push([b.label, o, Float32Array.from(n == null ? data : data.subarray(off, off + n))]) } };
  const reg = { shader: (n, code) => ({ n, code }), add() {}, get: () => 'smoke-pipe' };
  return { device, reg, writes, destroyed };
}
const make = (g, slots) => createWingSmoke({ device: g.device, reg: g.reg, frameBGL: {}, frameStruct: 'struct Frame { cam: vec4f }',
  sky: { skyBGL: {}, skyBG: 'sky' }, hdrTarget: { format: 'rgba16float' }, slots });
const lay = (x, s) => ({ tips: [x - 5, 100, 0, x + 5, 100, 0], s, dir: [1, 0], drift: [2, -1] });
// the points the ring holds, in the order written: for the left tip { x, t0, s, cut }
const points = (writes) => writes.filter(([l]) => l === 'glider-smoke').flatMap(([, , f]) => Array.from({ length: f.length / 20 }, (_, i) => {
  const o = i * 20;
  return { x: f[o], t0: f[o + 3], drift: [f[o + 4], f[o + 5]], s: f[o + 6], cut: f[o + 7] > 5 };
}));

test('a point each spacingM flown through the air, placed and timed between the frames, in one write a frame; nothing laid while off', () => {
  const g = fakeGpu(), S = make(g);
  S.update(0, null);
  assert.equal(g.writes.length, 0, 'never smoked: nothing written'); assert.equal(S.stats.alive, false);
  const c = { calls: 0, triangles: 0 }; S.draw({ setPipeline() { throw new Error('recorded'); } }, c);
  // 20 m/s through the air (2 m of ground a frame at 10 fps): the first point at the tips, then one each 0.5 m
  for (let i = 0; i <= 10; i++) S.update(i * 0.1, lay(i * 2, i * 2));
  const P = points(g.writes);
  assert.equal(P.length, 1 + 20 / SMOKE.spacingM, `${P.length} points over 20 m`);
  assert.ok(P[0].cut && P.slice(1).every((p) => !p.cut), 'the first starts the trail');
  assert.ok(P.every((p, i) => Math.abs(p.s - i * SMOKE.spacingM) < 1e-4 && Math.abs(p.x - (i * SMOKE.spacingM - 5)) < 1e-4), 'evenly along the air, each between its frames');
  assert.ok(P.every((p, i) => i === 0 || p.t0 > P[i - 1].t0), 'each later than the one before');
  assert.deepEqual(P[3].drift, [2, -1], 'drifting with the wind it was laid in');
  assert.equal(g.writes.filter(([l]) => l === 'glider-smoke').length, 11, 'one write a frame');
  const n = P.length;
  S.update(1.1, null); S.update(1.2, null);
  assert.equal(points(g.writes).length, n, 'off: nothing more laid'); assert.equal(S.stats.alive, true, 'the trail still hangs');
  S.draw({ setPipeline() {}, setBindGroup() {}, draw: (v, k) => { c.v = v; c.k = k; } }, c);
  assert.deepEqual([c.v, c.k, c.calls], [6 * SMOKE.sub, 2 * n, 1], 'both tips\' ribbons in one instanced draw, each segment in SMOKE.sub pieces');
  S.update(1 + SMOKE.lifeS[1], null);
  assert.equal(S.stats.alive, false, 'gone once the last point has lived its longest');
  S.draw({ setPipeline() { throw new Error('recorded'); } }, c);
});

test('bounded vapor work after wrap, decay and relaunch', () => {
  const g = fakeGpu(), trail = make(g, 4);
  for (let i = 0; i < 7; i++) trail.update(i, lay(i, i / 2));
  assert.equal(trail.stats.points, 4);
  assert.equal(trail.stats.head, 2);
  trail.update(9, null);
  assert.equal(trail.stats.points, 2, 'last point and its predecessor');
  assert.equal(g.writes.at(-1)[2][7], 2, 'shader indexes both tips over the live span');
  const bytes = trail.stats.bytes;
  trail.reset();
  assert.equal(trail.stats.alive, false);
  assert.equal(trail.stats.bytes, bytes, 'cuts reuse storage');
  trail.update(10, lay(0, 0));
  assert.equal(trail.stats.points, 1);
  assert.equal(points(g.writes).at(-1).cut, true);
  trail.free();
  assert.equal(trail.stats.bytes, 0);
});

test('an emitter belongs to one flight and forgets its wind on a cut', () => {
  const a = createVapor(), b = createVapor();
  const sample = wx => a.step(0.5, { bank: 1, v: { x: 1, z: 0 } }, 10, { wx, wz: 0 }, 1.2, null, true);
  const first = sample(10);
  assert.equal(first.s, 5);
  assert.equal(sample(9), first, 'no new record on every step');
  assert.equal(b.strength, 0);
  a.reset();
  assert.equal(a.strength, 0);
  assert.equal(sample(-3).drift[0], -3);
  assert.equal(first.s, 5, 'new distance origin');
});

test('a jump starts a new trail; a fast frame lays its points in one write, two where the ring wraps; free gives the buffers back', () => {
  const g = fakeGpu(), S = make(g, 8);
  S.update(0, lay(0, 0)); S.update(0.1, lay(1, 1));
  S.update(0.2, lay(500, 1.5));   // a retry: far from the last tips
  let P = points(g.writes);
  assert.ok(P.at(-1).cut && Math.abs(P.at(-1).x - 495) < 1e-4, 'the jump: a new trail at the tips');
  const before = g.writes.length;
  S.update(0.3, lay(503, 4.5));   // 3 m in a frame: 6 points, over the ring's end
  const ring = g.writes.slice(before).filter(([l]) => l === 'glider-smoke');
  assert.equal(ring.length, 2, 'wrapped: two writes');
  assert.ok(ring[0][1] > 0 && ring[1][1] === 0, `the second at the ring's start (${ring.map((w) => w[1])})`);
  P = points(g.writes);
  assert.equal(P.slice(-6).length, 6); assert.ok(P.slice(-6).every((p) => !p.cut));
  assert.equal(S.stats.points, 8, 'the ring full');
  S.free();
  assert.deepEqual(g.destroyed.sort(), ['glider-smoke', 'glider-smoke-u']); assert.equal(S.stats.alive, false);
});

// course: a course's id to fly from its start, else a free flight
function flyer(course = '') {
  const sun = createSun(), fed = [];
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: () => 50, windField: { sample: () => ({ vx: 3, vz: 0, speed: 3 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update() {} }), services: () => null, reduced: () => false, veil: null, headless: true,
    aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => 'hang',
    birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass: () => null, glider() {} }),
    smoke: () => ({ update: (t, L) => fed.push(L && { ...L, tips: [...L.tips] }), stats: { points: fed.length } }), course: () => course });
  G.swap();
  for (let i = 0; i < 120; i++) { G.camera(1 / 60, {}, null); G.step(1 / 60); }
  return { G, fed };
}


test('steady flight stays clear and a sustained steep bank sheds vapor from both tips', () => {
  const on = flyer(), course = flyer('narrows');
  assert.ok(on.fed.every(x => !x) && course.fed.every(x => !x));
  on.G.hold(['KeyD']);
  for (let i = 0; i < 240; i++) { on.G.camera(1 / 60, {}, null); on.G.step(1 / 60); }
  const L = on.fed.at(-1), c = on.G.stats().craft;
  assert.ok(L?.strength > 0.1, JSON.stringify(c));
  assert.ok(L && L.s > 0 && on.fed.filter(Boolean).every((x, i, a) => i === 0 || x.s > a[i - 1].s), 'the air flown grows each frame');
  const mid = [(L.tips[0] + L.tips[3]) / 2, (L.tips[2] + L.tips[5]) / 2];
  assert.ok(Math.hypot(mid[0] - c.x, mid[1] - c.z) < 3 && Math.abs(dist(L.tips) - HANG.spanM) < 0.5, `the tips about the craft (${mid.map((v) => v.toFixed(1))} by ${c.x}, ${c.z})`);
  assert.ok(Math.abs(L.drift[0] - 3) < 0.5 && Math.abs(L.drift[1]) < 0.5, `drifting with the wind (${L.drift})`);
  assert.ok(Math.abs(Math.hypot(...L.dir) - 1) < 1e-9, 'the trail\'s axis a unit vector');
});

test('the shader is its twins: the width by age, the core and its feather in pixels, the floor\'s alpha and the near fade compute as the WGSL does', () => {
  const W = SMOKE_WGSL(''), close = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: the shader's ${a} vs the twin's ${b}`);
  for (const age of [0, 0.5, 2, 8, 30]) close(wgslScope(W, 'o.w = ').expr('o.w = ', { o: { age } }), smokeWidth(age), `the width at ${age} s`);
  for (const [w, depth, fy, resY] of [[0.3, 20, 1.6, 720], [0.6, 400, 1.6, 1440], [2, 3000, 1.2, 2160], [0.4, 2, 1.6, 1080]]) {
    const env = { w, fy, half: { y: resY / 2 }, P0: { w: depth }, F: { res: { y: resY } } }, S = wgslScope(W, 'let px = 0.5 * w');
    const { core, wide } = S.lets(['px', 'k720', 'floorPx', 'core', 'wide'], env), want = smokePx(w, depth, fy, resY);
    close(core, want.half, `the core at ${depth} m`); close(wide, want.wide, `the feather at ${depth} m`);
    const alpha = S.expr('o.alpha = ', { ...env, a: { a: 1 }, b: { a: 1 }, fv: 0, pf: { y: 1 }, ink: 1, near: 1 });
    close(alpha, want.alpha, `the floor's alpha at ${depth} m`);
  }
  for (const dist of [0, 5, 20, 60, 500]) {
    const near = wgslScope(W, 'let wide = core').lets(['near'], { distance: () => dist, wp: 0, F: { cam: { xyz: 0 } } }).near;
    close(near, smokeNear(dist), `the near fade at ${dist} m`);
  }
});
