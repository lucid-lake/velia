// The load's measured quirks (v2/engine/loadQuirks.js, v2/engine/msaaProbe.js): the MSAA cost verdict (stored per GPU, probed when
// absent), the held-compiler watch on the frames, the first view's raised ceiling, the dev label
import test from 'node:test';
import assert from 'node:assert/strict';
import { perSample, readProbe, writeProbe, PROBE_DAYS, PER_SAMPLE_RATIO } from '../engine/msaaProbe.js';
import { loadQuirks, createHeldWatch, readLastBuild, writeLastBuild, HELD_MS } from '../engine/loadQuirks.js';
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
