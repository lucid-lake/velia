// The one failure path (engine/bootFail.js): one table maps each kind of failure to its card, its load_fail and its resume rule.
// The launch gate tells a browser with no WebGPU ('unsupported': the friendly card, not a failure) from a driver that threw or never
// answered by the give-up (the failed card); a failed start names its stage (the open load-mark span), the error (scrubbed) and the
// GPU probe the gate took before anything could throw; a chunk that failed to load is counted (reload or error); the frame loop's
// end is counted and saves the voyage. load_fail's fields stay those the server (functions/api/e.js pointOf) and the report read.
// No browser: the page half is v2/tests/pages/launchGate.page.mjs (parts 5 and 6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { adapterGpu } from '../ui/metrics.js';
import { fail, failProps, startStage, FAIL_KINDS, GATE_TEXT, showGate, saveResume } from '../engine/bootFail.js';
import { guardFrames, FRAME_FAIL_LIMIT } from '../engine/plugins.js';
import { checkGpu } from '../engine/gpuCheck.js';
import { lmStart, lmEnd, lmOpen, lmFact } from '../engine/loadMarks.js';
import { EVENTS, LOAD_WHY } from '../../src/metrics.js';
import { pointOf } from '../../functions/api/e.js';

// the page's side effects, recorded: what was sent, which card, the voyage saved, the loading card disposed
function io({ recover = false, probe = { device: 'desktop', gpu: 'apple' }, send = null } = {}) {
  const r = { sent: [], gate: [], load: 0, saved: 0, disposed: 0, marks: 0 };
  r.io = { send: send ?? ((n, p) => r.sent.push([n, p])), recover: () => recover, gate: (kind, line) => r.gate.push([kind, line]), load: () => { r.load++; },
    probe, ms: 1308, mark: () => { r.marks++; }, loading: { dispose: () => { r.disposed++; } } };
  r.save = () => { r.saved++; };
  return r;
}

test('the table: only no API and a null adapter are the no-WebGPU card; every why is one the server keeps; every card exists', () => {
  assert.deepEqual(Object.keys(FAIL_KINDS).filter((k) => FAIL_KINDS[k].card === 'nogpu').sort(), ['no-adapter', 'no-api']);
  for (const [k, row] of Object.entries(FAIL_KINDS)) {
    assert.ok(row.why === null || LOAD_WHY.includes(row.why), `${k}: why ${row.why}`);
    assert.ok(row.card === 'load' || row.card in GATE_TEXT, `${k}: card ${row.card}`);
  }
  assert.deepEqual(Object.keys(FAIL_KINDS).filter((k) => FAIL_KINDS[k].resume).sort(), ['frame', 'lost'], 'only a loop that ran saves the voyage');
  assert.ok(LOAD_WHY.includes('reload'));
});

test('the gate: no API or no adapter is the nogpu card, unsupported, no err; a throw or the give-up is the failed card with its line', async () => {
  const noApi = await checkGpu({ nav: {} });
  const a = io({ probe: { device: 'desktop', gpu: '' } });
  assert.deepEqual(fail({ stage: `gpu:${noApi.kind}`, kind: noApi.kind, err: noApi.why }, a.io), { card: 'nogpu', why: 'unsupported', reload: false });
  assert.deepEqual(a.sent, [['load_fail', { stage: 'gpu:no-api', why: 'unsupported', ms: 1308, device: 'desktop' }]], 'the gate row as before: no backend, no err');
  assert.deepEqual(a.gate, [['nogpu', 'navigator.gpu is missing (no WebGPU in this browser)']]);
  assert.deepEqual([a.disposed, a.marks, a.saved], [1, 1, 0]);
  const noAdapter = await checkGpu({ nav: { gpu: { requestAdapter: async () => null } } });
  const b = io(); fail({ stage: 'gpu:no-adapter', kind: noAdapter.kind, err: noAdapter.why }, b.io);
  assert.equal(b.gate[0][0], 'nogpu'); assert.equal('err' in b.sent[0][1], false);
  const threw = await checkGpu({ nav: { gpu: { requestAdapter: async () => { throw new Error('driver blocklisted, see https://x.test/a?id=9'); } } } });
  const c = io({ probe: { device: 'phone', gpu: '' } }); fail({ stage: 'gpu:error', kind: threw.kind, err: threw.why }, c.io);
  assert.deepEqual(c.sent[0][1], { stage: 'gpu:error', why: 'error', ms: 1308, err: 'requestAdapter threw: driver blocklisted, see /a', device: 'phone' });
  assert.equal(c.gate[0][0], 'failed', 'a driver that threw has WebGPU: the failed card, not "no WebGPU"');
  const hung = await checkGpu({ nav: { gpu: { requestAdapter: () => new Promise(() => {}) } }, slowMs: 1, giveUpMs: 5 });
  const d = io(); fail({ stage: 'gpu:timeout', kind: hung.kind, err: hung.why }, d.io);
  assert.deepEqual([d.sent[0][1].why, d.sent[0][1].err, d.gate[0][0]], ['timeout', 'requestAdapter did not answer in 0.005 s', 'failed']);
});

test('a failed start: the stage open when it threw, the error, the probe, backend webgpu; the failed card; no resume', () => {
  lmStart('lf-device'); lmEnd('lf-device'); lmStart('lf-world'); lmStart('lf-pipelines');
  assert.equal(lmOpen(), 'lf-pipelines', 'the latest span not yet ended');
  assert.equal(startStage(), 'start:lf-pipelines');
  lmEnd('lf-pipelines'); assert.equal(lmOpen(), 'lf-world', 'an earlier span still open');
  lmEnd('lf-world'); assert.notEqual(lmOpen(), 'lf-world');
  const r = io({ probe: { device: 'desktop', gpu: 'amd' } });
  fail({ stage: 'start:pipelines', kind: 'error', err: new TypeError("Cannot read properties of undefined (reading 'audio')"), save: r.save }, r.io);
  assert.deepEqual(r.sent, [['load_fail', { stage: 'start:pipelines', why: 'error', ms: 1308, backend: 'webgpu',
    err: "TypeError: Cannot read properties of undefined (reading 'audio')", device: 'desktop', gpu: 'amd' }]]);
  assert.deepEqual(r.gate, [['failed', "Cannot read properties of undefined (reading 'audio')"]], 'the small print is the message');
  assert.equal(r.saved, 0, 'a start that never ran has no voyage to save');
  const l = io(); fail({ stage: 'start:device', kind: 'error', err: 'requestDevice threw: x', line: 'shown' }, l.io);
  assert.deepEqual(l.gate, [['failed', 'shown']], 'the device after the gate passed: the failed card (it was "nogpu")');
  // the page's own io: the probe from the gate's fact, the stage from the open span
  lmFact('probe', { device: 'phone', gpu: 'apple' }); lmStart('lf-boat');
  assert.equal(startStage(), 'start:lf-boat');
  lmEnd('lf-boat');
});

test('the counts never break the card: a send that throws still shows it', () => {
  const r = io({ send: () => { throw new Error('no'); } });
  assert.deepEqual(fail({ stage: 'frame', kind: 'frame', err: 'x', save: r.save }, r.io), { card: 'failed', why: 'error', reload: false });
  assert.equal(r.gate.length, 1); assert.equal(r.saved, 1);
});

test('a chunk: one reload (counted reload, no card), else the menu card\'s Reload line (counted error), never the gate page', () => {
  const err = new TypeError('Failed to fetch dynamically imported module: https://velia.lucidlakelabs.com/assets/main-x.js?_r=1');
  const a = io({ recover: true, probe: { device: 'desktop' } });
  assert.deepEqual(fail({ stage: 'main', kind: 'chunk', err }, a.io), { card: null, why: 'reload', reload: true });
  assert.deepEqual(a.sent[0][1], { stage: 'main', why: 'reload', ms: 1308, backend: 'webgpu', err: 'TypeError: Failed to fetch dynamically imported module: /assets/main-x.js', device: 'desktop' });
  assert.deepEqual([a.gate.length, a.load, a.disposed, a.marks], [0, 0, 0, 0], 'the page is reloading: nothing drawn');
  const b = io({ recover: false });
  assert.deepEqual(fail({ stage: 'ui:m4', kind: 'chunk', err }, b.io), { card: 'load', why: 'error', reload: false });
  assert.deepEqual([b.sent[0][1].why, b.load, b.gate.length, b.disposed], ['error', 1, 0, 0], 'the menu card stands with its line');
});

test('the frame loop: FRAME_FAIL_LIMIT throws end on the failed card, one load_fail with stage frame, the voyage saved; a lost device saves it, sends no load_fail', () => {
  const run = (stopWith) => {
    const q = [], r = io(), errors = [];
    const g = guardFrames({ frame: () => { throw new Error('nan'); }, schedule: (f) => q.push(f), errors, onFail: (why, kind) => fail({ stage: 'frame', kind, err: why, save: r.save }, r.io) });
    if (stopWith) g.stop(stopWith); else { q.push(g.tick); let n = 0; while (q.length && n++ < 100) q.shift()(0); }
    return r;
  };
  const t = run(null);
  assert.deepEqual(t.sent, [['load_fail', { stage: 'frame', why: 'error', ms: 1308, backend: 'webgpu', err: 'frame error: nan', device: 'desktop', gpu: 'apple' }]],
    `after ${FRAME_FAIL_LIMIT} throwing frames`);
  assert.deepEqual([t.gate[0][0], t.saved], ['failed', 1]);
  const l = run('device lost: GPU process crashed');
  assert.deepEqual(l.sent, [['gpu_lost', { reason: 'device lost: GPU process crashed', backend: 'webgpu' }]], 'a loss is gpu_lost, never load_fail');
  assert.deepEqual([l.gate[0][0], l.saved], ['failed', 1], 'no reload left: the failed card, the voyage saved');
});

test('the server keeps every field load_fail sends (functions/api/e.js pointOf)', () => {
  assert.deepEqual(Object.keys(failProps({ stage: 'frame', err: 'x', probe: { device: 'phone', gpu: 'apple' } })).every((k) => EVENTS.load_fail.includes(k)), true);
  const r = io({ probe: { device: 'phone', gpu: 'apple' } });
  fail({ stage: 'gpu:timeout', kind: 'timeout', err: 'requestAdapter did not answer in 30 s' }, r.io);
  fail({ stage: 'frame', kind: 'frame', err: 'frame error: nan' }, r.io);
  for (const [n, p] of r.sent) {
    const pt = pointOf({ n, p });
    assert.deepEqual([pt.detail, pt.why, pt.err, pt.device, pt.gpu], [p.stage, p.why, p.err, p.device, p.gpu], p.stage);
  }
});

test('the gate page: the failed card shows Reload, the nogpu card hides it; never a black screen', () => {
  const page = () => {
    const at = {}, mk = () => ({ textContent: '', hidden: true, setAttribute: (k, v) => { at[k] = v; } });
    const parts = { '[data-why]': mk(), '[data-head]': mk(), '[data-msg]': mk(), '[data-classic]': mk(), '[data-reload]': mk() };
    const el = { hidden: true, dataset: {}, querySelector: (s) => parts[s] ?? null };
    const reloads = [];
    return { el, parts, at, reloads, env: { document: { getElementById: (id) => (id === 'nogpu' ? el : null), title: '' }, location: { reload: () => reloads.push(1) } } };
  };
  const f = page(); showGate('failed', 'frame error: nan\nstack', f.env);
  assert.deepEqual([f.el.hidden, f.el.dataset.kind, f.parts['[data-reload]'].hidden, f.parts['[data-why]'].textContent, f.at.href], [false, 'failed', false, 'frame error: nan', '/classic/']);
  f.parts['[data-reload]'].onclick(); assert.equal(f.reloads.length, 1);
  const n = page(); showGate('nogpu', 'no api', n.env);
  assert.deepEqual([n.el.dataset.kind, n.parts['[data-reload]'].hidden, n.parts['[data-head]'].textContent], ['nogpu', true, GATE_TEXT.nogpu.head]);
  assert.match(n.env.document.title, /needs a WebGPU browser/);
});

test('the probe: the adapter\'s coarse GPU class, never its strings; nothing (never a throw) from an old or odd adapter', () => {
  assert.equal(adapterGpu({ info: { vendor: 'apple', architecture: 'metal-3', description: '' } }), 'apple');
  assert.equal(adapterGpu({ info: { vendor: 'nvidia', architecture: 'ampere' } }), 'nvidia');
  assert.equal(adapterGpu({ info: { vendor: 'google', description: 'SwiftShader' } }), 'software');
  assert.equal(adapterGpu({ isFallbackAdapter: true, info: { vendor: 'intel' } }), 'software');
  assert.equal(adapterGpu({}), ''); assert.equal(adapterGpu(null), '');
  assert.equal(adapterGpu({ get info() { throw new Error('no'); } }), '');
});

test('the resume: Cruise or a race saves the mode and hour; Sail saves the pick with the weather and wind read now (a throw: null)', () => {
  const mem = () => { const m = new Map(); return { m, setItem: (k, v) => m.set(k, JSON.parse(v)) }; };
  const keys = { pickKey: 'P', enterKey: 'E' };
  let s = mem(); saveResume(s, { ...keys, mode: 'cruise', whole: true, hour: 9, pick: 'x' });
  assert.deepEqual([...s.m], [['E', { mode: 'cruise', hour: 9 }]]);
  s = mem(); saveResume(s, { ...keys, mode: 'sail', whole: false, hour: 7, pick: 'tahoe-city', weather: () => 'fair', wind: () => { throw new Error('no field'); } });
  assert.deepEqual([...s.m], [['P', { pick: 'tahoe-city', go: null, hour: 7, weather: 'fair', wind: null, as: null }]]);
  s = mem(); saveResume(s, { ...keys, mode: 'sail', whole: false, hour: 7, pick: null, weather: () => null, wind: () => null });
  assert.equal(s.m.size, 0, 'no pick: nothing saved');
});
