// The chart's Wind layer: the streaks' count by device, their heading and look from the wind module's field, the lee, the seeded frame,
// reduced motion, no loop while the map is closed or Wind is off, and the four lake buoys' arrows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STREAK, GRID_USABLE, streakCap, streakTarget, streakLook, createWindGrid, createStreakField, createWindStreaks, drawStations, waterIn } from '../ui/chart/windStreaks.js';
import { WIND_STATIONS } from '../ui/chart/windStations.js';
import { EXTENT } from '../ui/chart/ground.js';
import { worldToLonLat } from '../../src/sim/geo.js';
import { SAILOR_ROWS, readSailorRows } from '../ui/chart/mapUx.js';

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
  assert.ok(streakLook(1, 0.5).pxS <= 60 && streakLook(0.2, 100).pxS >= 8, 'the speed in px/s stays in 8 to 60');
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
  const el = { ownerDocument: { createElement: () => cv }, appendChild() {} };
  const q = []; let t = 0;
  const S = { on, open, reduced };
  const o = createWindStreaks({ el, view: () => ({ ...V }), windAt: () => ({ vx: 4, vz: 1, speed: 4.1 }), tier: () => tier, on: () => S.on, open: () => S.open, reduced: () => S.reduced,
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
  r.run(30);
  const s = r.o.stats();
  assert.ok(s.frames >= 20 && s.count > 100 && s.count <= 300 && s.drawn > 50, `drawn ${s.drawn} of ${s.count}`);
  assert.ok(r.cv.width === 1280, 'its canvas has the view\'s size while it runs');
  r.S.open = false; r.run(1);
  assert.equal(r.o.running, false, 'the map closes: the loop stops'); assert.equal(r.q.length, 0); assert.equal(r.cv.width, 0, 'and gives its canvas back');
  const frames = r.o.stats().frames; r.run(5); assert.equal(r.o.stats().frames, frames, 'no frame after it');
  r.S.open = true; r.o.sync(); assert.equal(r.o.running, true, 'it starts again on opening');
});

test('the caps by device: a phone runs at most 150, a tablet 200, a desktop 300', () => {
  for (const [tier, cap] of [['lite', 150], ['mid', 200], ['full', 300]]) {
    const r = rig({ tier }); r.o.sync(); r.run(40);
    const s = r.o.stats(); assert.equal(s.cap, cap); assert.ok(s.count <= cap && s.maxDrawn <= cap, `${tier}: ${s.count} of ${cap}`); assert.equal(s.count, cap, `${tier}: the 1280 x 720 view fills it`);
  }
});

test('reduced motion: a still field of short ticks, no loop', () => {
  const r = rig({ reduced: true }); r.o.sync();
  assert.equal(r.o.running, false); assert.equal(r.q.length, 0, 'no frame loop');
  const s = r.o.stats(); assert.equal(s.stills, 1); assert.ok(s.drawn > 50, `${s.drawn} ticks`);
  r.o.sync(); assert.equal(r.o.stats().stills, 1, 'not redrawn within the second');
});

test('Wind is a row of the layer switch, off by default, remembered; the four lake buoys stand at their real moorings', () => {
  assert.ok(SAILOR_ROWS.some((r) => r.id === 'wind'));
  assert.equal(readSailorRows(null).wind, false);
  assert.equal(readSailorRows({ getItem: () => JSON.stringify({ wind: true }) }).wind, true);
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
  assert.equal(drawStations(g, v, null, { inView: () => true }), 0, 'no wind to read, none drawn');
  log.length = 0; drawStations(g, { ...v, mpp: 160 }, () => ({ vx: 3, vz: 3, speed: 4.2 }), { inView: () => true, inkOver: () => ({ ink: [0, 0, 0], halo: [255, 255, 255] }), rgba: () => '#000', font: '13px x', haloA: 0.6 });
  assert.equal(log.filter((k) => k === 'fillText').length, 0, 'a phone\'s whole-lake box: the arrows alone');
});
