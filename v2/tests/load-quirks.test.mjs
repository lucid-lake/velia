// The load's measured quirks (v2/engine/loadQuirks.js, v2/engine/msaaProbe.js): the MSAA cost verdict (stored per GPU, probed when
// absent), the held-compiler watch on the frames, the first view's raised ceiling, the dev label
import test from 'node:test';
import assert from 'node:assert/strict';
import { perSample, probeMsaa, readProbe, writeProbe, clearVerdict, PROBE_DAYS, PIXEL_DAYS, PER_SAMPLE_RATIO, CLEAR_BELOW, CLEAR_FROM } from '../engine/msaaProbe.js';
import { loadQuirks, createHeldWatch, readLastBuild, writeLastBuild, HELD_MS, coverGroups, coverCount } from '../engine/loadQuirks.js';
import { coverWeights, viewFraction, VIEW_WEIGHTS, HELD_PIPE_SHARE } from '../ui/loadLines.js';
import { profile } from '../../src/core/profile.js';
import { createFeatures } from '../../src/core/features.js';
import { createFirstView } from '../engine/firstView.js';
import { createDevLabel } from '../ui/devLabel.js';
import { RETRY_SLOW_MS } from '../engine/quality.js';

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const fakeProfile = () => { const q = {}; return { q, setQuirk: (n, on) => { q[n] = !!on; } }; };

test('perSample: 4x at PER_SAMPLE_RATIO times 1x or more (per-sample shading measured 3.4 to 4.4, per-pixel 0.9 to 1.2)', () => {
  assert.equal(perSample({ ratio: 3.67 }), true);
  assert.equal(perSample({ ratio: PER_SAMPLE_RATIO }), true);
  assert.equal(perSample({ ratio: 1.1 }), false);
  assert.equal(perSample(null), false);
  assert.equal(perSample({ ratio: NaN }), false);
});

test('the probe\'s stored verdict: this GPU only, PROBE_DAYS at most, unreadable storage is none', () => {
  const s = memStore(), t = 1e12;
  assert.equal(writeProbe(s, 'apple|apple|desk', { ratio: 3.6, ms1: 3, ms4: 11 }, t), true);
  assert.deepEqual(readProbe(s, 'apple|apple|desk', t + 1000), { ratio: 3.6, ms1: 3, ms4: 11, at: t });
  assert.equal(readProbe(s, 'intel|x|desk', t), null, 'another GPU');
  assert.equal(readProbe(s, 'apple|apple|desk', t + PROBE_DAYS * 864e5 + 1), null, 'too old');
  assert.equal(readProbe({ getItem: () => { throw new Error('blocked'); } }, 'k', t), null);
  assert.equal(writeProbe(s, 'k', null, t), false, 'no verdict, nothing stored');
});

test('a per-pixel verdict is kept PIXEL_DAYS, a per-sample one PROBE_DAYS; a reading between the clear bands is not stored', () => {
  const s = memStore(), t = 1e12;
  assert.ok(PIXEL_DAYS < PROBE_DAYS && CLEAR_BELOW < PER_SAMPLE_RATIO && PER_SAMPLE_RATIO < CLEAR_FROM);
  assert.equal(writeProbe(s, 'k', { ratio: 1.04, ms1: 5, ms4: 5.2 }, t), true);
  assert.ok(readProbe(s, 'k', t + PIXEL_DAYS * 864e5 - 1));
  assert.equal(readProbe(s, 'k', t + PIXEL_DAYS * 864e5 + 1), null, 'a per-pixel reading (maybe a busy GPU\'s) is measured again the next day');
  writeProbe(s, 'k', { ratio: 3.67, ms1: 3, ms4: 11 }, t);
  assert.ok(readProbe(s, 'k', t + (PROBE_DAYS - 1) * 864e5), 'per-sample: kept');
  for (const r of [1.6, 1.99, 2, 2.9]) {
    assert.equal(clearVerdict({ ratio: r }), false, `${r}: between the bands`);
    assert.equal(writeProbe(memStore(), 'k', { ratio: r, ms1: 5, ms4: 5 * r }, t), false, `${r}: not stored`);
  }
  assert.ok(clearVerdict({ ratio: 1.2 }) && clearVerdict({ ratio: 3.4 }) && !clearVerdict(null) && !clearVerdict({ ratio: NaN }));
});

test('loadQuirks: an unclear reading is used for this load and measured again on the next', async () => {
  const s = memStore(); let probes = 0;
  const probe = async () => { probes++; return { ratio: 2.4, ms1: 10, ms4: 24 }; };
  const p1 = fakeProfile();
  await loadQuirks({ profile: p1, storage: s, key: 'k', device: {}, probe, nowMs: 1e12 });
  assert.equal(p1.q['msaa-per-sample'], true, 'over PER_SAMPLE_RATIO: 1x for this load');
  await loadQuirks({ profile: fakeProfile(), storage: s, key: 'k', device: {}, probe, nowMs: 1e12 + 1000 });
  assert.equal(probes, 2, 'not stored: probed again');
});

test('the page\'s profile takes both measured quirks (setQuirk), and the features follow them', () => {
  const tiers = () => { const f = createFeatures({ profile, doc: null }).configure({ headless: false, flags: {} }); return [f.feature('sceneMsaa').tier, f.feature('compileCover').tier]; };
  profile.get();
  try {
    assert.deepEqual(tiers(), ['level', 'view']);
    profile.setQuirk('msaa-per-sample', true);
    assert.ok(profile.get().quirks.includes('msaa-per-sample')); assert.deepEqual(tiers(), ['one', 'view']);
    profile.setQuirk('held-compiler', true);
    assert.ok(profile.get().quirks.includes('held-compiler')); assert.deepEqual(tiers(), ['one', 'card']);
    profile.setQuirk('msaa-per-sample', false); profile.setQuirk('held-compiler', false);
    assert.deepEqual(tiers(), ['level', 'view']);
  } finally { profile.setQuirk('msaa-per-sample', false); profile.setQuirk('held-compiler', false); }
});

// a registry's surface for the card's count: name → group, the built ones
const fakeReg = (groups, built) => ({ names: () => Object.keys(groups), groupOf: (n) => groups[n], has: (n) => built.has(n) });

test('the card waits for and counts the same groups: the whole order and the glider under a held compiler, the first view\'s elsewhere', () => {
  const order = ['boatModels', 'forest', 'night', 'storm', 'fireworks'], view = ['boatModels', 'forest'];
  assert.deepEqual(coverGroups('view', { order, view, extra: ['glider'] }), view);
  assert.deepEqual(coverGroups('card', { order, view, extra: ['glider', 'forest'] }), [...order, 'glider']);
  const groups = { sky: 'core', water: 'core', hull: 'boatModels', trees: 'forest', stars: 'night', rain: 'storm', fw: 'fireworks', ui: 'sweep' };
  const built = new Set(['sky', 'water', 'hull', 'trees']);   // the first view's built, the later groups not
  const ready = new Set(['boatModels', 'forest']);
  const has = (g) => ready.has(g);
  assert.deepEqual(coverCount(fakeReg(groups, built), coverGroups('view', { order, view }), has), { done: 4, total: 4, unit: 'compiled' });
  const card = coverGroups('card', { order, view, extra: ['glider'] });
  const c = coverCount(fakeReg(groups, built), card, has);
  assert.deepEqual(c, { done: 4, total: 8, unit: 'compiled' }, 'night, storm, the fireworks and the glider (no pipeline declared yet: one) still to come; the sweep is not waited for');
  assert.ok(c.done < c.total && !card.every(has), 'the count reads done only when the wait does');
  for (const n of ['stars', 'rain', 'fw']) built.add(n);
  for (const g of ['night', 'storm', 'fireworks']) ready.add(g);
  assert.deepEqual(coverCount(fakeReg(groups, built), card, has), { done: 7, total: 8, unit: 'compiled' }, 'the glider\'s chunk not landed: not done');
  const withGlider = { ...groups, wing: 'glider', wire: 'glider' };
  assert.deepEqual(coverCount(fakeReg(withGlider, built), card, has), { done: 7, total: 9, unit: 'compiled' }, 'its pipelines declared: counted');
  built.add('wing'); built.add('wire'); ready.add('glider');
  assert.deepEqual(coverCount(fakeReg(withGlider, built), card, has), { done: 9, total: 9, unit: 'compiled' });
  const quiet = coverGroups('card', { order, view, extra: ['regatta'] });
  assert.deepEqual(coverCount(fakeReg(withGlider, built), quiet, (g) => g === 'regatta' || has(g)), { done: 7, total: 7, unit: 'compiled' }, 'a group ready with no pipeline declared is not one to come');
  assert.deepEqual(coverCount(fakeReg(withGlider, built), quiet, has), { done: 7, total: 8, unit: 'compiled' }, 'the same group not ready: one to come');
});

// a device whose queue takes the times given, in the probe's order: one warm-up each, then runs of (1x, 4x)
const fakeDevice = () => {
  globalThis.GPUTextureUsage ??= { RENDER_ATTACHMENT: 16 };   // node has no WebGPU constants
  const tex = () => ({ createView: () => ({}), destroy() {} });
  return {
    createShaderModule: () => ({}), createRenderPipelineAsync: async () => ({}), createTexture: tex,
    createCommandEncoder: () => ({ beginRenderPass: () => ({ setPipeline() {}, draw() {}, end() {} }), finish: () => ({}) }),
    queue: { submit() {}, onSubmittedWorkDone: async () => {} },
  };
};
const clockOf = (ms) => { let t = 0, i = 0, start = true; return () => { if (start) { start = false; return t; } t += ms[i++]; start = true; return t; }; };

test('probeMsaa: the ratio of the fastest 4x run to the fastest 1x run (the least disturbed), after one warm-up each', async () => {
  const r = await probeMsaa(fakeDevice(), { runs: 3, now: clockOf([50, 50, 4, 12, 2, 8, 9, 30]) });
  assert.deepEqual(r, { ratio: 4, ms1: 2, ms4: 8 }, 'min 8 / min 2 (the medians would read 3; the warm-ups 1)');
  const floor = await probeMsaa(fakeDevice(), { runs: 1, now: clockOf([1, 1, 0.1, 1.5]) });
  assert.equal(floor.ratio, 3, '1x under 0.5 ms reads as 0.5 ms');
  const bad = fakeDevice(); bad.createRenderPipelineAsync = async () => { throw new Error('no'); };
  assert.equal(await probeMsaa(bad), null, 'a failed probe: no verdict');
});

test('a card covering the whole build gives the shaders HELD_PIPE_SHARE of the bar; any other cover the measured weights', () => {
  const vw = VIEW_WEIGHTS.desk;
  assert.equal(coverWeights(vw, 'view'), vw); assert.equal(coverWeights(vw, undefined), vw);
  const w = coverWeights(vw, 'card'), sum = Object.values(w).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(w.pipelines / sum - HELD_PIPE_SHARE) < 1e-9, `the shaders' share ${w.pipelines / sum}`);
  const names = Object.keys(vw);
  const info = (done) => ({ names, items: [{ name: 'pipelines', done, total: 160, unit: 'compiled' }] });   // every other check landed
  const f0 = viewFraction(info(0), w), f80 = viewFraction(info(80), w);
  assert.ok(Math.abs(f0 - (1 - HELD_PIPE_SHARE)) < 1e-9 && Math.abs(f80 - (1 - HELD_PIPE_SHARE / 2)) < 1e-9, `the bar moves with the compiles: ${f0.toFixed(3)} → ${f80.toFixed(3)}`);
  assert.ok(viewFraction(info(0), vw) > 0.78, 'the measured weights: the bar would stand near its end');
});

test('loadQuirks: probes only when asked and none is stored; sets msaa-per-sample and slow-compiler from the measurements', async () => {
  const s = memStore(); let probes = 0;
  const probe = async () => { probes++; return { ratio: 3.7, ms1: 3, ms4: 11 }; };
  const p1 = fakeProfile();
  const a = await loadQuirks({ profile: p1, storage: s, key: 'k', device: {}, probe, nowMs: 1e12 });
  assert.equal(probes, 1); assert.equal(a.fresh, true); assert.equal(p1.q['msaa-per-sample'], true); assert.equal(p1.q['slow-compiler'], false);
  const p2 = fakeProfile();
  const b = await loadQuirks({ profile: p2, storage: s, key: 'k', device: {}, probe, nowMs: 1e12 + 1000 });
  assert.equal(probes, 1, 'the stored verdict, no second probe'); assert.equal(b.fresh, false); assert.equal(p2.q['msaa-per-sample'], true);
  const p3 = fakeProfile();
  const c = await loadQuirks({ profile: p3, storage: memStore(), key: 'k', device: {}, probe, ask: false });
  assert.equal(probes, 1, 'a capture, a phone or ?msaa=: no probe'); assert.equal(c.msaa, null); assert.equal(p3.q['msaa-per-sample'], false);
  const p4 = fakeProfile(), s4 = memStore();
  writeLastBuild(s4, 'k', RETRY_SLOW_MS + 1, 40);
  assert.equal(readLastBuild(s4, 'k'), RETRY_SLOW_MS + 1);
  await loadQuirks({ profile: p4, storage: s4, key: 'k', device: {}, probe: async () => ({ ratio: 1.05, ms1: 5, ms4: 5.2 }) });
  assert.equal(p4.q['slow-compiler'], true); assert.equal(p4.q['msaa-per-sample'], false, 'per-pixel shading keeps the levels\' MSAA');
  const p5 = fakeProfile();
  await loadQuirks({ profile: p5, storage: memStore(), key: 'k', device: {}, probe: async () => null });
  assert.equal(p5.q['msaa-per-sample'], false, 'a failed probe: no verdict');
});

test('the held watch: one frame interval over HELD_MS while the build runs, the page visible at both ends; once', () => {
  let building = true, held = [];
  const w = createHeldWatch({ building: () => building, onHeld: (ms) => held.push(ms) });
  w.tick(0); w.tick(16); w.tick(16 + HELD_MS - 1);
  assert.equal(held.length, 0, 'under the line');
  w.tick(2000, false); w.tick(5000, true);
  assert.equal(held.length, 0, 'a hidden tab\'s gap is not a hold');
  building = false; w.tick(5000 + HELD_MS + 100);
  assert.equal(held.length, 0, 'no build running: a slow frame is something else');
  building = true; w.tick(5800); w.tick(8000);
  assert.deepEqual(held, [2200]); assert.equal(w.seen, true);
  w.tick(12000); assert.equal(held.length, 1, 'once');
});

test('the first view\'s ceiling can be raised (a held-compiler load: the whole build under the card)', () => {
  const fv = createFirstView({ maxMs: 1000, warn: () => {} });
  fv.need('pipelines', () => false).start(0);
  fv.extend(5000); fv.extend(2000);
  assert.equal(fv.tick(1500), false, 'past the old ceiling, still waiting');
  assert.equal(fv.tick(5000), true); assert.equal(fv.state().why, 'ceiling'); assert.equal(fv.state().maxMs, 5000);
});

test('the dev label: the hour, the wind and the boat, written only when one changed', () => {
  const el = () => ({ textContent: '' });
  const els = { 'label-hour': el(), 'label-wind': el(), 'label-boat': el() };
  const doc = { getElementById: (id) => els[id] };
  let hour = 13.5; const wind = { speedMs: 5.14444, dirDeg: 225 }, boat = { sog: 2.57222, heading: Math.PI / 2, heel: -0.2 };
  const label = createDevLabel({ doc, hour: () => hour, wind: () => wind, boat: () => boat });
  label();
  assert.equal(els['label-hour'].textContent, '13:30');
  assert.equal(els['label-wind'].textContent, '10 kn from 225°');
  assert.equal(els['label-boat'].textContent, '5.0 kn · 090° · heel 11°');
  els['label-hour'].textContent = 'x'; label();
  assert.equal(els['label-hour'].textContent, 'x', 'nothing changed: nothing written');
  hour = 14; label();
  assert.equal(els['label-hour'].textContent, '14:00');
});
