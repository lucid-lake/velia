// fix/load-fail: what v2's load_fail says. The launch gate tells a browser with no WebGPU ('unsupported': the friendly card, not
// a failure) from a driver that hung or threw; a failed start names its stage (the open load-mark span), the error (scrubbed)
// and the GPU probe the gate took before anything could throw; a chunk that failed to load is counted (reload or error).
// No browser: the page half is v2/tests/pages/launchGate.page.mjs (part 5).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gateWhy, gateFailProps, bootFailProps, adapterGpu, trackStartFail } from '../ui/metrics.js';
import { checkGpu } from '../engine/gpuCheck.js';
import { lmStart, lmEnd, lmOpen, lmFact } from '../engine/loadMarks.js';
import { EVENTS, LOAD_WHY } from '../../src/metrics.js';

test('the gate: no API or no adapter is unsupported, with no err; a hang is timeout, a throw is error, each with its line', async () => {
  assert.deepEqual(['no-api', 'no-adapter', 'timeout', 'error', undefined].map(gateWhy), ['unsupported', 'unsupported', 'timeout', 'error', 'error']);
  const noApi = await checkGpu({ nav: {} });
  assert.deepEqual(gateFailProps(noApi, { device: 'desktop', ms: 600 }), { stage: 'gpu:no-api', why: 'unsupported', ms: 600, device: 'desktop' });
  const noAdapter = await checkGpu({ nav: { gpu: { requestAdapter: async () => null } } });
  assert.equal(gateFailProps(noAdapter).why, 'unsupported'); assert.equal('err' in gateFailProps(noAdapter), false);
  const threw = await checkGpu({ nav: { gpu: { requestAdapter: async () => { throw new Error('driver blocklisted, see https://x.test/a?id=9'); } } } });
  const t = gateFailProps(threw, { device: 'phone' });
  assert.deepEqual([t.stage, t.why, t.err], ['gpu:error', 'error', 'requestAdapter threw: driver blocklisted, see /a']);
  const hung = await checkGpu({ nav: { gpu: { requestAdapter: () => new Promise(() => {}) } }, timeoutMs: 5 });
  assert.deepEqual([gateFailProps(hung).why, gateFailProps(hung).err], ['timeout', 'requestAdapter did not answer in 0.005 s']);
  for (const k of ['no-api', 'no-adapter', 'timeout', 'error']) assert.ok(LOAD_WHY.includes(gateWhy(k)), k);
  assert.ok(EVENTS.load_fail.includes('err'));
});

test('the probe: the adapter\'s coarse GPU class, never its strings; nothing (never a throw) from an old or odd adapter', () => {
  assert.equal(adapterGpu({ info: { vendor: 'apple', architecture: 'metal-3', description: '' } }), 'apple');
  assert.equal(adapterGpu({ info: { vendor: 'nvidia', architecture: 'ampere' } }), 'nvidia');
  assert.equal(adapterGpu({ info: { vendor: 'google', description: 'SwiftShader' } }), 'software');
  assert.equal(adapterGpu({ isFallbackAdapter: true, info: { vendor: 'intel' } }), 'software');
  assert.equal(adapterGpu({}), ''); assert.equal(adapterGpu(null), '');
  assert.equal(adapterGpu({ get info() { throw new Error('no'); } }), '');
});

test('a failed start: the stage open when it threw, the error, the probe\'s device and GPU, backend webgpu', () => {
  lmStart('lf-device'); lmEnd('lf-device'); lmStart('lf-world'); lmStart('lf-pipelines');
  assert.equal(lmOpen(), 'lf-pipelines', 'the latest span not yet ended');
  lmEnd('lf-pipelines');
  assert.equal(lmOpen(), 'lf-world', 'an earlier span still open');
  lmEnd('lf-world');
  assert.notEqual(lmOpen(), 'lf-world');
  const p = bootFailProps({ stage: 'start:pipelines', err: new TypeError("Cannot read properties of undefined (reading 'audio')"), probe: { device: 'desktop', gpu: 'amd' }, ms: 1308 });
  assert.deepEqual(p, { stage: 'start:pipelines', why: 'error', backend: 'webgpu', ms: 1308, err: "TypeError: Cannot read properties of undefined (reading 'audio')", device: 'desktop', gpu: 'amd' });
  // trackStartFail: the same, from the open span and the probe fact, and never a throw
  lmFact('probe', { device: 'phone', gpu: 'apple' }); lmStart('lf-boat');
  const got = [];
  trackStartFail(new Error('boom'), { send: (n, props) => got.push([n, props]) });
  assert.deepEqual([got[0][0], got[0][1].stage, got[0][1].err, got[0][1].device, got[0][1].gpu], ['load_fail', 'start:lf-boat', 'Error: boom', 'phone', 'apple']);
  assert.equal(trackStartFail('x', { send: () => { throw new Error('no'); } }), false);
  lmEnd('lf-boat');
  const q = bootFailProps({ stage: 'main', why: 'reload', err: new TypeError('Failed to fetch dynamically imported module: https://velia.lucidlakelabs.com/assets/main-x.js?_r=1') });
  assert.deepEqual([q.why, q.err, 'device' in q, 'gpu' in q], ['reload', 'TypeError: Failed to fetch dynamically imported module: /assets/main-x.js', false, false]);
});

test('the wiring: the gate takes the probe before main.js, counts a chunk failure, and main.js counts a start with no device', () => {
  const start = readFileSync(new URL('../start.js', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const probeAt = start.indexOf("lmFact('probe'"), importAt = start.indexOf("import('./main.js')");
  assert.ok(probeAt > 0 && probeAt < importAt, 'the probe is recorded before the engine chunk is fetched');
  assert.match(start, /gateFailProps\(r,/, 'the gate counts through gateFailProps (unsupported vs error)');
  assert.match(start, /recoverFromChunkError\(e\);\s*\n\s*track\('load_fail', bootFailProps\(\{ stage: 'main', why: again \? 'reload' : 'error'/, 'a chunk failure is counted, reload or not');
  assert.match(main, /if \(!gpu\) \{ trackStartFail\(/, 'a device that failed after the gate passed is counted');
  assert.match(main, /function showError\(msg, err = msg\) \{\s*\n\s*trackStartFail\(err\);/, 'showError counts first, while the stage is still open');
  assert.match(main, /showError\(String\(e\?\.message \?\? e\), e\)/, 'the boot\'s throw passes the error itself');
});
