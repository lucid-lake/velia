// The chart's Wind layer: the streaks' count by device, their heading and look from the wind module's field, the lee, the seeded frame,
// reduced motion, no loop while the map is closed or Wind is off, and the four lake buoys' arrows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STREAK, GRID_USABLE, streakCap, streakTarget, streakLook, loopHz, createWindGrid, createStreakField, createWindStreaks, drawStations, waterIn } from '../ui/chart/windStreaks.js';
import { WIND_STATIONS } from '../ui/chart/windStations.js';
import { WindField } from '../../src/sim/wind.js';
import { makeTerrain } from '../../src/sim/terrain.js';
import { EXTENT } from '../ui/chart/ground.js';
import { worldToLonLat } from '../../src/sim/geo.js';
import { readSailorRows } from '../ui/chart/mapUx.js';
import { LAYERS } from '../ui/chart/layerIcons.js';

const KN = 0.514444;
const V = { cx: 4000, cz: -9000, mpp: 12, w: 1280, h: 720 };
const grid = (windAt, water = null, view = V) => { const g = createWindGrid({ windAt, water }); g.fill(view); return g; };

test('the count: one a 3,000 px² of water, at most 300 on a desktop, 200 on a tablet, 150 on a phone', () => {
  assert.deepEqual([streakCap('full'), streakCap('mid'), streakCap('lite')], [300, 200, 150]);
  assert.equal(streakTarget(300, 1280, 720), 300);
  assert.equal(streakTarget(200, 1280, 720), 200);
  assert.equal(streakTarget(150, 1280, 720), 150);
  assert.equal(streakTarget(150, 844, 390), 109, 'a phone\'s view is smaller than its cap');
  assert.equal(streakTarget(300, 1280, 720, 0.5), 153, 'half water, half the streaks');
  const f = createStreakField({ seed: 3, cap: 150 }), g = grid(() => ({ vx: 4, vz: 0, speed: 4 }));
  f.resize(900, V, g, null);
  assert.equal(f.count, 150, 'a field never holds more than its cap');
});

test('a streak goes the way the wind goes and shows its strength: gusts brighter and longer, the lee sparse', () => {
  // west half: a 14 kn westerly (going east); east half: a 3 kn breeze going south-east
  const field = (x) => (x < V.cx ? { vx: 14 * KN, vz: 0, speed: 14 * KN } : { vx: 2 * KN, vz: 2 * KN, speed: 2 * KN * Math.SQRT2 });
  const g = grid(field), f = createStreakField({ seed: 11, cap: 300 });
  f.resize(300, V, g, null);
  const before = f.positions();
  f.step(0.5, V, g, null);
  const after = f.positions();
  let moved = 0, sumErr = 0;
  for (let i = 0; i < before.length; i++) {
    const [x0, z0] = before[i], [x1, z1] = after[i];
    const dx = x1 - x0, dz = z1 - z0;
    if (Math.hypot(dx, dz) < 1e-6 || Math.hypot(dx, dz) > 300 || x0 > V.cx - 400) continue;   // reborn elsewhere, or in the other wind
    const w = field(x0), a = Math.atan2(dz, dx) - Math.atan2(w.vz, w.vx);
    sumErr = Math.max(sumErr, Math.abs(((a + Math.PI) % (2 * Math.PI)) - Math.PI)); moved++;
  }
  assert.ok(moved > 20, `${moved} streaks moved in the westerly`);
  assert.ok(sumErr * (180 / Math.PI) < 5, `heading within 5 degrees of the field (${(sumErr * 180 / Math.PI).toFixed(2)})`);
  const gust = streakLook(18 * KN, 12), light = streakLook(3 * KN, 12);
  assert.ok(gust.alpha > light.alpha && gust.trail > light.trail && gust.pxS > light.pxS, 'a gust: brighter, longer, faster');
  assert.ok(gust.alpha <= STREAK.alpha.max && gust.trail <= STREAK.trail[1] && light.trail >= STREAK.trail[0]);
  assert.ok(streakLook(30 * KN).pxS <= 70 && streakLook(0.1).pxS >= STREAK.pxSMin, 'the drift in px/s stays in 4 to 70');
  // 6 to 30 kn does not saturate: 17 and 23 kn differ in alpha, trail and drift, and the drift does not depend on the zoom
  const k = (kn) => streakLook(kn * KN);
  assert.ok(k(23).alpha > k(17).alpha + 0.05 && k(23).trail > k(17).trail + 3 && k(23).pxS > k(17).pxS + 10, '17 and 23 kn look different');
  assert.ok(k(11).alpha < k(17).alpha && k(11).pxS < k(17).pxS && k(6).alpha < k(11).alpha, '6 < 11 < 17 kn, step by step');
  assert.ok(k(30).alpha === STREAK.alpha.max && k(40).alpha === STREAK.alpha.max, 'full at 30 kn');
  // a gust against the lee in one view: the gust's drift on screen is several times the lee's
  assert.ok(streakLook(20 * KN).pxS > 4 * streakLook(3 * KN).pxS, 'gust against lee');
  // the lee: a streak is born less often where the wind is light
  const lee = (x) => (x < V.cx ? { vx: 6, vz: 0, speed: 6 } : { vx: 0.4, vz: 0, speed: 0.4 });
  const g2 = grid(lee), f2 = createStreakField({ seed: 5, cap: 300 });
  f2.resize(300, V, g2, null);
  for (let i = 0; i < 40; i++) f2.step(0.1, V, g2, null);
  const p = f2.positions(), east = p.filter(([x]) => x >= V.cx).length;
  assert.ok(east < (p.length - east) / 3, `the lee is sparse (${east} east, ${p.length - east} west)`);
});

test('the same seed gives the same frame; a streak is born on water only', () => {
  const run = (seed) => { const g = grid(() => ({ vx: 3, vz: 1, speed: Math.hypot(3, 1) })), f = createStreakField({ seed, cap: 120 }); f.resize(120, V, g, null); for (let i = 0; i < 20; i++) f.step(0.05, V, g, null); return JSON.stringify(f.positions()); };
  assert.equal(run(9), run(9)); assert.notEqual(run(9), run(10));
  const water = (x) => x > V.cx;   // a lake in the east half
  const g = grid(() => ({ vx: 3, vz: 0, speed: 3 }), water), f = createStreakField({ seed: 2, cap: 300 });
  f.resize(300, V, g, water);
  assert.ok(f.positions().length > 50 && f.positions().every(([x]) => x > V.cx), 'every streak on water');
  assert.ok(Math.abs(g.waterFrac() - 0.5) < 0.05);
  assert.equal(waterIn({ x0: 0, x1: 10, z0: 0, z1: 10 }, () => 5, 5, 5), true);
  assert.equal(waterIn({ x0: 0, x1: 10, z0: 0, z1: 10 }, () => -2, 5, 5), false, 'land');
  assert.equal(waterIn({ x0: 0, x1: 10, z0: 0, z1: 10 }, () => 5, 50, 5), false, 'past the extent');
});

test('a streak that drifts ashore is born again on water', () => {
  const water = (x) => x > V.cx, g = grid(() => ({ vx: -8, vz: 0, speed: 8 }), water), f = createStreakField({ seed: 4, cap: 300 });
  f.resize(300, V, g, water);
  for (let i = 0; i < 90; i++) f.step(0.05, V, g, water);
  const p = f.positions(), ashore = p.filter(([x]) => x <= V.cx).length;
  assert.ok(p.length > 100 && ashore <= p.length * 0.05, `${ashore} of ${p.length} ashore after a westerly blew them at the shore`);
});

test('the wind grid reads the field in slices of a few ms and a refresh takes 640 samples at most', () => {
  let calls = 0, t = 0;
  const g = createWindGrid({ windAt: () => { calls++; t += 0.05; return { vx: 1, vz: 0, speed: 1 }; }, now: () => t });
  g.refresh(V);
  let slices = 0; while (g.step(STREAK.sliceMs)) slices++;
  assert.equal(calls, STREAK.nx * STREAK.nz); assert.ok(calls <= 640);
  assert.ok(slices > 3, `sliced (${slices})`); assert.ok(g.ready);
});

test('a cold field is usable on a dozen nodes and sharpens as it fills; a later refresh swaps in whole', () => {
  let t = 0; const calls = [];
  const g = createWindGrid({ windAt: (x) => { calls.push(x); t += 8; return { vx: x < V.cx ? 4 : 0, vz: 0, speed: x < V.cx ? 4 : 0 }; }, now: () => t });   // each sample as slow as a tile build
  g.refresh(V);
  assert.equal(g.usable, false);
  let steps = 0; while (!g.usable) { g.step(STREAK.sliceMs); steps++; }
  assert.ok(steps <= 14 && g.filled >= GRID_USABLE && !g.ready, `usable after ${steps} slices on ${g.filled} nodes`);
  const o = [0, 0, 0]; g.read(V.cx - 3000, V.cz, o); assert.ok(o[2] > 0.5 && o[2] <= 4.0001, 'the westerly (or the mean of the nodes there are) is read');
  const e = [0, 0, 0]; g.read(V.cx + 9000, V.cz - 2000, e); assert.ok(Number.isFinite(e[2]), 'where no node is near: the mean, never NaN');
  const xs = calls.map((x) => Math.round((x - (V.cx - 640 * V.mpp)) / (V.w * V.mpp / STREAK.nx))); assert.ok(new Set(xs).size >= 8, 'the first nodes spread over the view');
  while (g.step(1e9)); assert.ok(g.ready && g.filled === 640);
  const before = g.filled; g.refresh({ ...V, cx: V.cx + 500 }); g.step(STREAK.sliceMs); assert.equal(g.filled, before, 'the field in use is untouched while the next fills');
});

// a stand-in for the page: a canvas that records, a loop that runs by hand
function rig({ on = true, open = true, reduced = false, tier = 'full' } = {}) {
  const ctx = new Proxy({ strokes: 0 }, { get: (t, k) => (k === 'stroke' ? () => { t.strokes++; } : k in t ? t[k] : () => {}), set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  const el = { appendChild() {} };
  const q = []; let t = 0;
  const S = { on, open, reduced, vx: 4, view: { ...V } };
  const o = createWindStreaks({ el, makeCanvas: () => cv, view: () => ({ ...S.view }), windAt: () => ({ vx: S.vx, vz: 1, speed: 4.1 }), tier: () => tier, on: () => S.on, open: () => S.open, reduced: () => S.reduced,
    now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  const run = (n = 1) => { for (let i = 0; i < n; i++) { t += 17; const f = q.shift(); f?.(); } };
  return { o, cv, ctx, q, S, run };
}

test('no animation while the map is closed or Wind is off: no loop, no pixels', () => {
  for (const [name, c] of [['wind off', { on: false }], ['map closed', { open: false }]]) {
    const r = rig(c); r.o.sync();
    assert.equal(r.o.running, false, name); assert.equal(r.q.length, 0, `${name}: no frame asked for`); assert.equal(r.cv.width, 0, `${name}: no canvas`);
  }
  const r = rig(); r.o.sync(); assert.equal(r.o.running, true, 'open with Wind on: it runs');
  r.run(80);
  const s = r.o.stats();
  assert.ok(s.frames >= 10 && s.count > 100 && s.count <= 300 && s.drawn > 50, `drawn ${s.drawn} of ${s.count}`);
  assert.ok(r.cv.width === 1280, 'its canvas has the view\'s size while it runs');
  r.S.open = false; r.run(1);
  assert.equal(r.o.running, false, 'the map closes: the loop stops'); assert.equal(r.q.length, 0); assert.equal(r.cv.width, 0, 'and gives its canvas back');
  const frames = r.o.stats().frames; r.run(5); assert.equal(r.o.stats().frames, frames, 'no frame after it');
  r.S.open = true; r.o.sync(); assert.equal(r.o.running, true, 'it starts again on opening');
});

test('the wind grid sleeps while the view and the wind are still: one sampling, then none until either changes', () => {
  const r = rig(); r.o.sync(); r.run(240);   // about 4 s of frames: eight refresh ticks
  const s = r.o.stats(), n = s.grid.samples;
  assert.equal(n, 640, `sampled once (${n})`); assert.ok(s.sleeps >= 6, `slept ${s.sleeps} times`); assert.ok(s.frames > 70, 'the streaks still move');
  r.S.vx = 6; r.run(40); assert.equal(r.o.stats().grid.samples, 1280, 'the wind changed: sampled again');
  r.S.view = { ...V, cx: V.cx + 300 }; r.run(40); assert.equal(r.o.stats().grid.samples, 1920, 'the view moved: sampled again');
});

test('a follow\'s slow drift samples nothing: the grid holds until the view has moved movePx, the wind changes windMs or the zoom changes', () => {
  const r = rig(); r.o.sync(); r.run(60);
  const n0 = r.o.stats().grid.samples;
  for (let i = 1; i <= 120; i++) { r.S.view = { ...V, cx: V.cx + i * 0.06 * V.mpp }; r.run(1); }   // 0.06 px a frame for 2 s: 7 px in all
  r.S.vx = 4.1; r.run(60);   // a breath under windMs at the corners
  assert.equal(r.o.stats().grid.samples, n0, `no sampling while the view drifted ${(120 * 0.06).toFixed(1)} px`);
  r.S.view = { ...V, cx: V.cx + (STREAK.movePx + 1) * V.mpp }; r.run(40);
  assert.equal(r.o.stats().grid.samples, n0 + 640, 'past movePx: sampled again');
  r.S.view = { ...r.S.view, mpp: V.mpp * 1.1 }; r.run(40);
  assert.equal(r.o.stats().grid.samples, n0 + 1280, 'a zoom: sampled again');
});

test('a slice takes one sample at least and stops at its budget: a frame\'s share, never the whole grid', () => {
  let t = 0, calls = 0;
  const g = createWindGrid({ windAt: () => { calls++; t += 0.2; return { vx: 1, vz: 0, speed: 1 }; }, now: () => t });
  g.refresh(V);
  g.step(STREAK.sliceMs); assert.equal(calls, GRID_USABLE, 'the first slice samples the first dozen, well inside firstMs');
  calls = 0; g.step(STREAK.sliceMs); assert.equal(calls, Math.ceil(STREAK.sliceMs / 0.2), 'stopped at the budget');
  assert.ok(STREAK.sliceMs <= 1, `the budget is under a millisecond (${STREAK.sliceMs})`);
  calls = 0; g.step(0); assert.equal(calls, 1, 'one sample even on no budget: a refresh always ends');
});

test('the caps by device: a phone runs at most 150, a tablet 200, a desktop 300', () => {
  for (const [tier, cap] of [['lite', 150], ['mid', 200], ['full', 300]]) {
    const r = rig({ tier }); r.o.sync(); r.run(40);
    const s = r.o.stats(); assert.equal(s.cap, cap); assert.ok(s.count <= cap && s.maxDrawn <= cap, `${tier}: ${s.count} of ${cap}`); assert.equal(s.count, cap, `${tier}: the 1280 x 720 view fills it`);
  }
});

test('reduced motion: a still field of short ticks, no loop', () => {
  const r = rig({ reduced: true }); r.o.sync();
  assert.equal(r.o.running, false);
  r.run(80);
  assert.equal(r.q.length, 0, 'no frame loop once the field is filled');
  const s = r.o.stats(); assert.equal(s.stills, 1); assert.ok(s.drawn > 50, `${s.drawn} ticks`);
  r.o.sync(); r.run(5); assert.equal(r.o.stats().stills, 1, 'the same view: not filled again');
});

test('reduced motion: the still field is sampled in slices over frames, never 640 samples in one call', () => {
  let t = 0, calls = 0, worst = 0, inCall = 0;
  const q = []; const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  let view = { ...V };
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...view }), windAt: () => { calls++; inCall++; t += 8; return { vx: 4, vz: 1, speed: 4.1 }; },   // each sample as slow as a cold tile
    on: () => true, open: () => true, reduced: () => true, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  const frame = () => { t += 17; inCall = 0; q.shift()?.(); worst = Math.max(worst, inCall); };
  o.sync();
  assert.equal(calls, 0, 'nothing is sampled inside sync');
  let frames = 0; while (q.length && frames < 2000) { frame(); frames++; }
  assert.equal(calls, 640, 'the whole grid in the end');
  assert.ok(worst <= 2 && frames > 100, `at most ${worst} samples a frame over ${frames} frames`);
  assert.equal(o.stats().stills, 1, 'painted when it was whole');
  // a pan: the field is painted again at once, the new grid fills in slices, then once more
  view = { ...view, cx: view.cx + 2000 }; calls = 0; o.sync();
  assert.ok(o.stats().stillSlices > 0 && calls === 0, 'the pan starts a fill without sampling in the call');
  frames = 0; while (q.length && frames < 2000) { frame(); frames++; }
  assert.equal(calls, 640); assert.equal(o.stats().stills, 2, 'refreshed at once after the pan, not after a second');
});

test('a fill in flight is dropped when the map leaves its view: the samples go to the view shown, a small drift keeps the fill', () => {
  let t = 0; const at = [];
  const q = []; const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  const LAKE = { cx: 5000, cz: -15000, mpp: 56, w: 1280, h: 720 }, BOAT = { cx: 400, cz: -400, mpp: 3.2, w: 1280, h: 720 };
  let view = { ...LAKE };
  const inView = (p, v) => Math.abs(p[0] - v.cx) <= (v.w / 2) * v.mpp && Math.abs(p[1] - v.cz) <= (v.h / 2) * v.mpp;
  const windAt = (x, z) => { at.push([x, z]); t += 8; return { vx: 4, vz: 1, speed: 4.1 }; };   // each sample as slow as a cold tile
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...view }), windAt,
    on: () => true, open: () => true, reduced: () => false, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  const frames = (n) => { for (let i = 0; i < n && q.length; i++) { t += 33; q.shift()(); } };
  o.sync(); frames(40);
  assert.ok(o.grid.refreshing && o.grid.filled < 100, `the whole lake's fill is in flight (${o.grid.filled} nodes)`);
  // the boat's drift across the same view: the fill goes on from where it was
  const n0 = o.grid.filled; view = { ...LAKE, cx: LAKE.cx + 30 * LAKE.mpp }; frames(40);
  assert.ok(o.grid.filled > n0 + 20, `a 30 px drift keeps the fill (${n0} → ${o.grid.filled} nodes)`);
  // the chart opens on the boat: within the next look (refreshS) every sample is in the boat's view
  view = { ...BOAT }; frames(Math.ceil(STREAK.refreshS * 1000 / 33) + 1); at.length = 0; frames(60);
  assert.ok(at.length > 30 && at.every((p) => inView(p, BOAT)), `${at.length} samples, all in the view shown`);
  frames(2000);
  assert.ok(o.grid.ready && !o.grid.refreshing, 'the boat\'s view fills whole');
  assert.ok(at.every((p) => inView(p, BOAT)), 'nothing sampled on the lake the map has left');
  o.destroy();
});

// the home card's view: the whole lake on a desktop (about four fifths land), a lake 18 by 34 km
const LAKE_VIEW = { cx: 5000, cz: -15000, mpp: 56, w: 1280, h: 720 };
const inLake = (x, z) => ((x - 5000) / 9000) ** 2 + ((z + 15000) / 17000) ** 2 < 1;
// a node is worth a sample when water lies within one node spacing of it (the four cells it is a corner of): checked here on a fine lattice
const nodeNeeded = (x, z, v = LAKE_VIEW) => {
  const dx = (v.w * v.mpp) / STREAK.nx, dz = (v.h * v.mpp) / STREAK.nz;
  for (let j = -16; j <= 16; j++) for (let i = -16; i <= 16; i++) if (inLake(x + (i / 16) * dx, z + (j / 16) * dz)) return true;
  return false;
};

test('the whole lake samples only the nodes near water: a fifth of the 640, and every read on the water is the full grid\'s', () => {
  const field = (x, z) => ({ vx: 3 + Math.sin(x / 1700) * 2, vz: Math.cos(z / 2300) * 2, speed: 1 });
  let calls = 0; const at = [];
  const g = createWindGrid({ windAt: (x, z) => { calls++; at.push([x, z]); return field(x, z); }, water: inLake }); g.fill(LAKE_VIEW);
  const all = createWindGrid({ windAt: field, water: null }); all.fill(LAKE_VIEW);
  const wet = g.waterFrac() * 640;
  assert.ok(calls >= wet && calls <= 0.3 * 640, `${calls} samples of 640 (${Math.round(wet)} nodes on the water)`);
  assert.equal(g.stats().perRefresh, calls); assert.equal(g.filled, 640, 'every node is looked at');
  assert.ok(at.every(([x, z]) => nodeNeeded(x, z)), 'no sample on land a node away from the water');
  assert.ok(at.slice(0, Math.round(wet)).every(([x, z]) => inLake(x, z)), 'the nodes on the water first: the first streaks\' dozen is theirs');
  let t = 0; const early = createWindGrid({ windAt: (x, z) => { t += 8; return field(x, z); }, water: inLake, now: () => t });
  early.refresh(LAKE_VIEW); while (!early.usable) early.step(STREAK.sliceMs);
  assert.ok(Math.abs(early.waterFrac() - g.waterFrac()) < 0.1, `the water's share while it fills (${early.waterFrac().toFixed(2)}) is the view's (${g.waterFrac().toFixed(2)}): the streaks' count`);
  // every water point a kilometre in from the shore reads exactly the full grid's wind (its four nodes all sampled)
  const a = [0, 0, 0], b = [0, 0, 0]; let n = 0;
  for (let k = 0; k < 4000; k++) {
    const x = 5000 + (((k * 7919) % 1000) / 1000 - 0.5) * 18000, z = -15000 + (((k * 104729) % 1000) / 1000 - 0.5) * 34000;
    if (((x - 5000) / 8000) ** 2 + ((z + 15000) / 16000) ** 2 >= 1) continue;
    g.read(x, z, a); all.read(x, z, b); n++;
    assert.deepEqual(a, b, `the wind at ${x | 0}, ${z | 0}`);
  }
  assert.ok(n > 2000, `${n} water points read`);
  assert.ok(Math.abs(g.meanSpeed() - all.meanSpeed()) < 2, 'the mean (the loop\'s rate) is the water\'s and its shore\'s');
  // the boat's view on the shore: its nodes 128 m apart share their terrain tiles, so all 640 are sampled and nothing is probed
  calls = 0; const near = createWindGrid({ windAt: (x, z) => { calls++; return field(x, z); }, water: inLake });
  near.fill({ cx: 5000 + 9000, cz: -15000, mpp: 3.2, w: 1280, h: 720 });
  assert.equal(calls, 640); assert.equal(near.stats().probes, 0);
});

test('over the whole lake a pond 400 m across, wherever it lies on land, is found: every point of it reads the full grid\'s wind', () => {
  const field = (x, z) => ({ vx: 3 + Math.sin(x / 1700) * 2, vz: Math.cos(z / 2300) * 2, speed: 1 });
  const ponds = Array.from({ length: 24 }, (_, k) => [5000 + (k % 2 ? 1 : -1) * (11500 + ((k * 397) % 5000)), -15000 + ((k * 2711) % 30000) - 15000]);
  const inPond = (x, z) => ponds.some(([px, pz]) => (x - px) ** 2 + (z - pz) ** 2 < 200 ** 2);
  const g = createWindGrid({ windAt: field, water: (x, z) => inLake(x, z) || inPond(x, z) }); g.fill(LAKE_VIEW);
  const all = createWindGrid({ windAt: field, water: null }); all.fill(LAKE_VIEW);
  const a = [0, 0, 0], b = [0, 0, 0]; let n = 0;
  for (const [px, pz] of ponds) for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
    const x = px + i * 21, z = pz + j * 21; if (!inPond(x, z) || inLake(x, z)) continue;
    g.read(x, z, a); all.read(x, z, b); n++;
    assert.deepEqual(a, b, `the pond at ${px | 0}, ${pz | 0}: the wind at ${x | 0}, ${z | 0}`);
  }
  assert.ok(n > 24 * 200, `${n} pond points read`);
});

test('a cold sample gives way between terrain tiles: the same node goes on next slice, the slices stay short and the fill ends', () => {
  // a node's first sample costs 5 tiles of 4 ms; it gives way when its slice's time is up, as WindField.sampleWithin does
  let t = 0, worst = 0; const built = new Map();
  const windAt = (x, z, over) => {
    const k = `${x}|${z}`; let n = built.get(k) ?? 0, first = true;
    while (n < 5) { if (!first && over()) { built.set(k, n); return undefined; } n++; t += 4; first = false; }
    built.set(k, n); return { vx: 4, vz: 1, speed: 4.1 };
  };
  const g = createWindGrid({ windAt, water: null, now: () => t });
  g.refresh(V);
  let slices = 0, first = 0;
  while (g.refreshing) {
    const t0 = t, early = !g.usable; g.step(STREAK.sliceMs); slices++;
    if (early) first = Math.max(first, t - t0); else worst = Math.max(worst, t - t0);
  }
  assert.ok(g.ready && g.stats().perRefresh === 640, 'every node sampled once whole');
  assert.ok(first > STREAK.buildMs + 4 && first <= STREAK.firstMs + 4, `the first dozen nodes' longest slice ${first} ms: firstMs and one tile`);
  assert.ok(worst <= STREAK.buildMs + 4, `the longest slice after ${worst} ms: its build time and one tile`);
  assert.ok(slices >= 640 * 5 * 4 / (STREAK.buildMs + 4), `${slices} slices for 640 × 20 ms of tiles`);
  for (const n of built.values()) assert.equal(n, 5, 'no tile built twice');
});

test('the first dozen nodes: a slice samples node after node for firstMs, then the fill goes back to sliceMs slices', () => {
  // each node's first sample costs 2 tiles of 3 ms: a slice of firstMs holds two nodes until the grid is usable
  let t = 0; const built = new Map();
  const windAt = (x, z, over) => {
    const k = `${x}|${z}`; let n = built.get(k) ?? 0, first = true;
    while (n < 2) { if (!first && over()) { built.set(k, n); return undefined; } n++; t += 3; first = false; }
    built.set(k, n); return { vx: 4, vz: 1, speed: 4.1 };
  };
  const g = createWindGrid({ windAt, water: null, now: () => t });
  g.refresh(V);
  let early = 0, longest = 0, late = 0;
  while (!g.usable) { const t0 = t; g.step(STREAK.sliceMs); early++; longest = Math.max(longest, t - t0); }
  assert.ok(early <= Math.ceil(GRID_USABLE / Math.floor(STREAK.firstMs / 6)), `usable after ${early} slices on ${g.filled} nodes`);
  assert.ok(longest <= STREAK.firstMs + 3, `the longest early slice ${longest} ms: firstMs and one tile`);
  for (let i = 0; i < 20; i++) { const n0 = g.filled; g.step(STREAK.sliceMs); late = Math.max(late, g.filled - n0); }
  assert.equal(late, 1, 'after the first dozen a slice samples one cold node');
});

test('scattered sky survey matches dense wind across tile boundaries without filling whole directional grids', () => {
  const T = makeTerrain({ seed: 1 });
  const field = () => {
    const f = new WindField({ seed: 3 });
    f.setTerrain((x, z) => T.heightAt(x, z));
    return f;
  };
  const dense = field(), sparse = field();
  let lee = 0;
  const leeAt = sparse.leeAt.bind(sparse);
  sparse.leeAt = (...args) => { lee++; return leeAt(...args); };
  for (const [x, z] of [[-8000, 4000], [-7999.25, 4001], [3201, -4800.5], [0, 0]]) {
    const expected = dense.sample(x, z, 120);
    let value;
    for (let i = 0; !value && i < 32; i++) value = sparse.sampleWithin(x, z, 120, () => true, true);
    assert.deepEqual(value, expected);
    const before = lee;
    assert.deepEqual(sparse.sample(x, z, 120, true), expected);
    assert.equal(lee, before);
  }
  assert.ok(lee > 0 && lee <= 4 * 4 * 4, 'at most four lattice points per direction per source');
  assert.deepEqual(sparse.sample(-8000, 4000, 120), dense.sample(-8000, 4000, 120));
});

test('WindField.sampleWithin builds the tiles one sample needs in steps, none twice, and returns sample()\'s wind', () => {
  const T = makeTerrain({ seed: 1 }), at = [-600, 900, 120];
  // the work: terrain reads (the height caches' builds) and the lattice points the valley, lee and crest tiles compute
  const cold = () => {
    const f = new WindField({ seed: 3 }), n = { reads: 0, points: 0 };
    f.setTerrain((x, z) => { n.reads++; return T.heightAt(x, z); });
    for (const k of ['valleyPoint', 'leeAt', 'crestAt']) { const own = f[k]; f[k] = (...a) => { n.points++; return own.apply(f, a); }; }
    return { f, n };
  };
  const A = cold(), whole = A.f.sample(...at);
  // its time is up 40,000 terrain reads into each ask: inside a tile's build, which finishes before it gives way
  const B = cold(); let asks = 0, w;
  do { const r0 = B.n.reads; w = B.f.sampleWithin(...at, () => B.n.reads - r0 > 40000); asks++; } while (w === undefined && asks < 500);
  assert.deepEqual(w, whole, 'the same wind as one sample()');
  assert.ok(asks >= 2, `given way ${asks - 1} times`);
  assert.deepEqual(B.n, A.n, `the same work (${A.n.reads} terrain reads, ${A.n.points} tile points): nothing built twice`);
  const C = cold(); let k = 0;
  do { w = C.f.sampleWithin(...at, () => true); k++; } while (w === undefined && k < 500);
  assert.ok(k > asks, `out of time at once: one tile an ask (${k} asks)`); assert.deepEqual(C.n, A.n);
  const D = cold(); assert.deepEqual(D.f.sampleWithin(...at, () => false), whole, 'time left: one call');
  assert.deepEqual(D.f.sampleWithin(...at, null), D.f.sample(...at), 'no over: sample()');
});

test('the home card: the whole lake\'s fill and its looks sample only near the water, a look builds no tile on land', () => {
  let t = 0, gust = 0; const at = [];
  const q = []; const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...LAKE_VIEW }), water: inLake,
    windAt: (x, z) => { at.push([x, z]); t += 0.3; return { vx: 4 + gust, vz: 1, speed: Math.hypot(4 + gust, 1) }; },
    on: () => true, open: () => true, reduced: () => false, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  const frames = (n) => { for (let i = 0; i < n && q.length; i++) { t += 17; q.shift()(); } };
  o.sync(); frames(600);
  const s = o.stats();
  assert.ok(o.grid.ready && s.grid.samples <= 0.3 * 640, `one fill: ${s.grid.samples} samples`);
  gust = 1.5; frames(300);   // a gust: the looks see it and the field fills again, a slice a loop frame
  assert.ok(o.stats().grid.samples >= 2 * s.grid.samples - 3, 'the wind changed over the water: sampled again');
  assert.equal(o.stats().grid.probes, s.grid.probes, `the same view: its ${s.grid.probes} water probes are not taken again`);
  assert.ok(at.every(([x, z]) => nodeNeeded(x, z)), `${at.length} wind reads, none on land a node away from the water`);
  assert.ok(o.stats().drawn > 20, 'the streaks run');
  o.destroy();
});

// a loop on a fake page: windAt(x, z, over) is the test's; the frames run by hand at 60 Hz
function loopRig({ view, water = null, windAt }) {
  const S = { t: 0 }, q = []; const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...view }), water, windAt: (x, z, over) => windAt(x, z, over, S),
    on: () => true, open: () => true, reduced: () => false, now: () => S.t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  const frames = (n) => { for (let i = 0; i < n && q.length; i++) { S.t += 17; q.shift()(); } };
  o.sync();
  return { o, S, frames };
}
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;

test('a gust at one mark fills a close view again; over the whole lake (nodes 2 km apart, the gusts smaller) the marks\' mean must change', () => {
  for (const [name, view, water, refills] of [['close view', V, null, true], ['whole lake', LAKE_VIEW, inLake, false]]) {
    let at = null, gust = 0;
    const r = loopRig({ view, water, windAt: (x, z) => { const g = at && near([x, z], at) ? gust : 0; return { vx: 4 + g, vz: 1, speed: Math.hypot(4 + g, 1) }; } });
    r.frames(900);
    const n0 = r.o.stats().grid.samples; assert.ok(r.o.grid.ready, `${name}: whole`);
    at = r.o.grid.marks()[0]; gust = 1.5; r.frames(300);
    assert.equal(r.o.stats().grid.samples > n0, refills, `${name}: a 1.5 m/s gust at one mark ${refills ? 'fills it again' : 'is a third of the mean: no fill'}`);
    r.o.destroy();
    // the wind over the whole view rises 1.5 m/s: both fill again
    const r2 = loopRig({ view, water, windAt: (x, z, over, S) => ({ vx: 4 + (S.rise ? 1.5 : 0), vz: 1, speed: 4 }) });
    r2.frames(900); const m0 = r2.o.stats().grid.samples; r2.S.rise = true; r2.frames(300);
    assert.ok(r2.o.stats().grid.samples > m0, `${name}: the view's wind rose: filled again`);
    r2.o.destroy();
  }
});

test('a look that needs new tiles (the wind turned into a new 5° bin) builds them buildMs a frame, then decides', () => {
  // after the fill each mark's next read needs 5 tiles of 4 ms; a read gives way when its look's time is up, as sampleWithin does
  let cold = null; const built = new Map();
  const r = loopRig({ view: V, windAt: (x, z, over, S) => {
    if (cold) {
      const k = `${x}|${z}`; let n = built.get(k) ?? 0, first = true;
      while (n < 5) { if (over && !first && over()) { built.set(k, n); return undefined; } n++; S.t += 4; first = false; }
      built.set(k, n);
    }
    return { vx: 4, vz: 1, speed: 4.1 };
  } });
  r.frames(600); assert.ok(r.o.grid.ready);
  const s0 = r.o.stats(); cold = true;
  let worst = 0; for (let i = 0; i < 240; i++) { const t0 = r.S.t; r.frames(1); worst = Math.max(worst, r.S.t - t0 - 17); }
  const s1 = r.o.stats();
  assert.equal(built.size, 3, 'the three marks were read'); for (const n of built.values()) assert.equal(n, 5, 'each built whole, no tile twice');
  assert.ok(worst <= STREAK.buildMs + 4, `the longest frame's look ${worst} ms: buildMs and one tile, not 3 × 20 ms at once`);
  assert.ok(s1.sleeps > s0.sleeps && s1.grid.samples === s0.grid.samples, 'the wind had not changed: it sleeps, no fill');
});

test('the first fill takes a slice on every frame; a later fill a slice a loop frame (20 to 30 Hz), as the streaks run', () => {
  const r = loopRig({ view: V, windAt: (x, z, over, S) => { S.t += 0.2; return { vx: 4 + (S.rise ? 1.5 : 0), vz: 1, speed: 4 }; } });
  r.frames(20);
  const a = r.o.stats(); assert.ok(a.grid.slices >= 19 && a.grid.slices > a.frames + 5, `first fill: ${a.grid.slices} slices in 20 frames (${a.frames} loop frames)`);
  r.frames(600); assert.ok(r.o.grid.ready);
  r.S.rise = true; r.frames(40); assert.ok(r.o.grid.refreshing, 'the wind rose: a refill in flight');
  const c0 = r.o.stats(); r.frames(60); const c = r.o.stats(), slices = c.grid.slices - c0.grid.slices, loops = c.frames - c0.frames;
  assert.ok(slices > 0 && slices <= loops && loops <= 31, `a refill: ${slices} slices in 60 frames, ${loops} loop frames`);
});

test('no wind to read (windAt null everywhere): the field is usable on a dozen nodes, as with wind', () => {
  let t = 0;
  const g = createWindGrid({ windAt: () => { t += 8; return null; }, water: null, now: () => t });
  g.refresh(V); let steps = 0; while (!g.usable) { g.step(STREAK.sliceMs); steps++; }
  assert.ok(g.filled >= GRID_USABLE && g.filled < 640 && !g.ready, `usable on ${g.filled} nodes after ${steps} slices, before it is whole`);
  const o = [9, 9, 9]; g.read(V.cx, V.cz, o); assert.deepEqual(o, [0, 0, 0], 'it reads calm');
});

test('the streaks keep clear of the drawn names, soundings and arrows (their boxes are cleared)', () => {
  const cleared = [];
  const ctx = new Proxy({}, { get: (t, k) => (k === 'clearRect' ? (...a) => cleared.push(a) : () => {}), set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  const q = []; let t = 0; const boxes = [[100, 100, 180, 114], [600, 300, 640, 320], [-90, -90, -50, -50]];
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...V }), windAt: () => ({ vx: 4, vz: 1, speed: 4.1 }), mask: () => boxes,
    on: () => true, open: () => true, reduced: () => false, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  o.sync(); for (let i = 0; i < 6; i++) { t += 40; q.shift()?.(); }
  const full = cleared.filter((a) => a[2] > 5 && a[3] > 5);
  assert.ok(full.some((a) => a[0] === 100 - STREAK.maskPad && a[1] === 100 - STREAK.maskPad && a[2] === 80 + 2 * STREAK.maskPad && a[3] === 14 + 2 * STREAK.maskPad), 'a name\'s box, padded, is cleared');
  assert.ok(full.some((a) => a[0] === 600 - STREAK.maskPad), 'a sounding\'s box is cleared too');
  assert.equal(o.stats().masked, 2, 'a box wholly off the canvas is skipped');
});

test('a still field is painted again when any box of the mask moves, however the boxes sum', () => {
  const q = []; let t = 0, paints = 0;
  const ctx = new Proxy({}, { get: (_, k) => (k === 'clearRect' ? (...a) => { if (a[2] === V.w) paints++; } : () => {}), set: () => true });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  let boxes = [[100, 100, 180, 114], [600, 300, 640, 320]];
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...V }), windAt: () => ({ vx: 4, vz: 1, speed: 4.1 }), mask: () => boxes,
    on: () => true, open: () => true, reduced: () => true, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  o.sync(); for (let i = 0; i < 400 && q.length; i++) { t += 17; q.shift()(); }
  assert.equal(o.stats().stills, 1);
  const n0 = paints; o.remask(); assert.equal(paints, n0, 'the same boxes: no repaint');
  boxes = [[103, 99, 183, 113], [600, 300, 640, 320]];   // +3 in x, -1 in y: the old weighted sum (x0 + 3 y0 + 7 x1 + 11 y1) did not move
  o.remask(); assert.equal(paints, n0 + 1, 'a box moved +3 and -1: repainted');
  o.remask(); assert.equal(paints, n0 + 1, 'and once');
  boxes = [[103, 99, 183, 113]]; o.remask(); assert.equal(paints, n0 + 2, 'a box gone: repainted');
});

test('the loop\'s rate follows the streaks\' speed on screen: 20 Hz in a light breeze, 30 Hz in a strong one', () => {
  assert.equal(loopHz(4 * KN), 20); assert.equal(loopHz(30 * KN), 30);
  const k = loopHz(12 * KN); assert.ok(k > 20 && k < 30, `${k} Hz at 12 kn`);
  for (const [kn, hz] of [[6, 20], [30, 30]]) {
    const q = []; let t = 0; const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
    const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
    const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...V }), windAt: () => ({ vx: kn * KN, vz: 0, speed: kn * KN }),
      on: () => true, open: () => true, reduced: () => false, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
    o.sync(); for (let i = 0; i < 120; i++) { t += 1000 / 60; q.shift()?.(); }   // 2 s of a 60 Hz display
    const f = o.stats().frames; assert.ok(Math.abs(f - 2 * hz) <= 3, `${kn} kn: ${f} frames in 2 s (${hz} Hz)`);
  }
});

test('the ink: navy over the pale shallows, cream over the dark water; the loop is capped at 30 fps', () => {
  const strokes = [];
  const ctx = new Proxy({}, { get: (t, k) => (k === 'stroke' ? () => strokes.push(t.s) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const cv = { width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => ctx, remove() {}, parentNode: null };
  const q = []; let t = 0;
  const o = createWindStreaks({ el: { appendChild() {} }, makeCanvas: () => cv, view: () => ({ ...V }), windAt: () => ({ vx: 9, vz: 0, speed: 9 }), tone: (x) => x > V.cx, ink: [244, 236, 220], inkDark: [28, 35, 64],
    on: () => true, open: () => true, reduced: () => false, now: () => t, raf: (f) => { q.push(f); return q.length; }, caf: () => { q.length = 0; }, dpr: () => 1 });
  const seen = new Set(); ctx.strokeStyle = ''; Object.defineProperty(ctx, 'strokeStyle', { get() { return this.s; }, set(v) { this.s = v; seen.add(v.replace(/,[\d.]+\)$/, '')); } });
  o.sync(); for (let i = 0; i < 80; i++) { t += 17; q.shift()?.(); }
  assert.ok([...seen].some((c) => c.startsWith('rgba(244,236,220')) && [...seen].some((c) => c.startsWith('rgba(28,35,64')), `both inks used: ${[...seen].join(' ')}`);
  const f = o.stats().frames; assert.ok(f <= 80 * 17 / 33 + 3, `${f} frames in 1.36 s: at most 30 a second`);
});

test('Wind is a row of the layer switch, on by default, remembered; the four lake buoys stand at their real moorings', () => {
  assert.deepEqual(LAYERS.filter((l) => l.kind === 'toggle').map((l) => l.word), ['Depth', 'Marks', 'Wind', 'Services']);
  assert.equal(readSailorRows(null).wind, true);
  assert.equal(readSailorRows({ getItem: () => JSON.stringify({ wind: false }) }).wind, false);
  assert.deepEqual(WIND_STATIONS.map((s) => s.id), ['TB1', 'TB2', 'TB3', 'TB4']);
  // the observatory's current positions (decimal degrees, its measurements page)
  const REAL = { TB1: [39.1553311, -120.004269], TB2: [39.108767, -120.006167], TB3: [39.111983, -120.070617], TB4: [39.155481, -120.07074] };
  for (const s of WIND_STATIONS) {
    const [lon, lat] = worldToLonLat(s.x, s.z);
    assert.ok(Math.abs(lat - REAL[s.id][0]) < 1e-5 && Math.abs(lon - REAL[s.id][1]) < 1e-5, `${s.id} at its mooring`);
    assert.ok(s.x > EXTENT.box.x0 && s.x < EXTENT.box.x1 && s.z > EXTENT.box.z0 && s.z < EXTENT.box.z1, `${s.id} on the chart`);
  }
  const log = []; const g = new Proxy({}, { get: (t, k) => (k === 'save' || k === 'restore' ? () => {} : () => { log.push(k); }), set: () => true });
  const v = { mpp: 58, toPx: (x, z, o) => { o[0] = 100 + x / 20; o[1] = 100 + z / 20; return o; } };
  const n = drawStations(g, v, (x, z) => ({ vx: 3, vz: 3, speed: 4.2 }), { inView: () => true, inkOver: () => ({ ink: [0, 0, 0], halo: [255, 255, 255] }), rgba: () => '#000', font: '13px x', haloA: 0.6 });
  assert.equal(n, 4, 'four arrows, one a buoy'); assert.equal(log.filter((k) => k === 'fillText').length, 4, 'each with its knots');
  const bx = []; drawStations(g, { ...v, mpp: 58 }, () => ({ vx: 4, vz: 0, speed: 4 }), { inView: () => true, inkOver: () => ({ ink: [0, 0, 0], halo: [255, 255, 255] }), rgba: () => '#000', font: '13px x', haloA: 0.6, boxes: bx });
  assert.equal(bx.length, 4, 'each arrow reports its box'); assert.ok(bx.every((b) => b[2] - b[0] > 30 && b[3] - b[1] > 8), 'wide enough for the arrow and its knots');
  assert.equal(drawStations(g, v, null, { inView: () => true }), 0, 'no wind to read, none drawn');
  log.length = 0; drawStations(g, { ...v, mpp: 160 }, () => ({ vx: 3, vz: 3, speed: 4.2 }), { inView: () => true, inkOver: () => ({ ink: [0, 0, 0], halo: [255, 255, 255] }), rgba: () => '#000', font: '13px x', haloA: 0.6 });
  assert.equal(log.filter((k) => k === 'fillText').length, 0, 'a phone\'s whole-lake box: the arrows alone');
});
