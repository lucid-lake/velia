// The pipeline registry (v2/engine/pipelines.js) on a fake device: everything builds async before the first frame; a
// declaration, build or unknown get after seal() is a loud, counted error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { budget } from '../../tests/helpers/budget.mjs';
import { createPipelineRegistry, phoneLoadOptions } from '../engine/pipelines.js';

const fakeDevice = ({ failOn = null } = {}) => {
  const calls = { async: 0, sync: 0 };
  return {
    calls,
    createShaderModule: ({ label, code }) => ({ label, code, getCompilationInfo: async () => ({ messages: label === 'bad' ? [{ type: 'error', lineNum: 2, linePos: 3, message: 'unknown identifier' }] : [] }) }),
    createRenderPipeline: () => { calls.sync++; throw new Error('sync build: not allowed'); },
    createRenderPipelineAsync: async (d) => { calls.async++; if (d.label === failOn) throw new Error(`compile failed: ${d.label}`); return { label: d.label }; },
    createComputePipelineAsync: async (d) => { calls.async++; return { label: d.label }; },
    pushErrorScope() {}, popErrorScope: async () => null,
  };
};

test('declare, build all async, get', async () => {
  const errors = [], dev = fakeDevice();
  const reg = createPipelineRegistry(dev, { errors });
  reg.add('sky', { vertex: {} }); reg.add('plane', { vertex: {} });
  assert.throws(() => reg.get('sky'), /not built/);
  assert.equal(await reg.buildAll(), 2);
  assert.equal(reg.get('sky').label, 'sky'); assert.equal(dev.calls.async, 2); assert.equal(dev.calls.sync, 0);
  assert.ok(reg.buildMs >= 0);
  assert.deepEqual(reg.names(), ['sky', 'plane']);
  assert.equal(errors.length, 1, 'the early get was recorded');
});

test('after seal(): a new add, a buildAll or an unknown get is an error and counted in late', async () => {
  const errors = [];
  const reg = createPipelineRegistry(fakeDevice(), { errors });
  reg.add('sky', {});
  await reg.buildAll(); reg.seal();
  assert.throws(() => reg.add('late', {}), /after the first frame/);
  await assert.rejects(() => reg.buildAll(), /after the first frame/);
  assert.throws(() => reg.get('ghost'), /never declared/);
  assert.equal(reg.late, 3);
  assert.equal(errors.length, 3);
  assert.equal(reg.get('sky').label, 'sky', 'built ones still serve');
});

test('a failed build names the pipeline and the compiler message with its line', async () => {
  const errors = [], dev = fakeDevice({ failOn: 'plane' });
  const reg = createPipelineRegistry(dev, { errors });
  reg.shader('bad', 'line one\n  let x = nope;\n');
  reg.add('sky', {}); reg.add('plane', {});
  await assert.rejects(() => reg.buildAll(), /pipeline "plane" failed: compile failed: plane[\s\S]*bad:2:3 unknown identifier[\s\S]*let x = nope;/);
  assert.equal(errors.length, 1);
});

test('a name declared twice is refused', () => {
  const reg = createPipelineRegistry(fakeDevice());
  reg.add('sky', {});
  assert.throws(() => reg.add('sky', {}), /twice/);
});

// BACKLOG-v2 #31: MSAA live. A scene pipeline (its multisample count is the start count, or a function of the count) is
// declared at every count; buildAll() builds the start count; buildCount(n) builds another set async after seal(); use(n)
// moves get() there only once that set is whole; a get of an unbuilt set still throws and counts as late.
test('#31: the start count at load, the other count async after the first frame, then use()', async () => {
  const errors = [], dev = fakeDevice();
  const made = [];
  const reg = createPipelineRegistry(dev, { errors, msaa: 1, counts: [1, 4] });
  reg.add('sky', { vertex: {}, multisample: { count: 1 } });
  reg.add('trees', (n) => { made.push(n); return { vertex: { n }, multisample: { count: n, alphaToCoverageEnabled: n > 1 } }; });
  reg.add('sim', { compute: {} });
  assert.deepEqual(made, [1, 4], 'a function is called for each count at add(): every module made at load');
  assert.equal(reg.perCount, 2);
  await reg.buildAll(); reg.seal();
  assert.equal(dev.calls.async, 3, 'the load built the start count only (2 scene + 1 compute)');
  assert.equal(reg.ready(1), true); assert.equal(reg.ready(4), false);
  assert.equal(reg.get('sky').label, 'sky');
  assert.throws(() => reg.use(4), /not built/, 'a switch before the set is built is refused');
  const p = reg.buildCount(4);
  assert.equal(reg.buildCount(4), p, 'a second call shares the build');
  const r = await p;
  assert.equal(r.n, 2); assert.equal(dev.calls.async, 5); assert.equal(dev.calls.sync, 0);
  assert.equal(reg.ready(4), true);
  reg.use(4);
  assert.equal(reg.sampleCount, 4);
  assert.equal(reg.get('sky').label, 'sky@4x'); assert.equal(reg.get('trees').label, 'trees@4x');
  assert.equal(reg.get('sim').label, 'sim', 'compute pipelines are shared');
  reg.use(1); assert.equal(reg.get('sky').label, 'sky');
  assert.equal(reg.built, 5);
  assert.equal(reg.background()[4].n, 2);
});

test('#31: a get at a count whose set is not built throws and counts as late (no build in play)', async () => {
  const errors = [], dev = fakeDevice();
  const reg = createPipelineRegistry(dev, { errors, msaa: 4, counts: [1, 4] });
  reg.add('sky', { multisample: { count: 4 } });
  await reg.buildAll(); reg.seal();
  // force the active count without the guard (as a bug would): the frame's get must fail, never build
  assert.throws(() => reg.use(1), /not built/);
  assert.equal(reg.sampleCount, 4, 'the refused switch left the active count');
  assert.equal(dev.calls.async, 1); assert.equal(dev.calls.sync, 0);
  assert.equal(reg.late, 1);
});

test('#31: the derived descriptor moves the sample count (and alpha to coverage with it)', async () => {
  const seen = [];
  const dev = { ...fakeDevice(), createRenderPipelineAsync: async (d) => { seen.push(d); return { label: d.label }; } };
  const reg = createPipelineRegistry(dev, { msaa: 4, counts: [1, 4] });
  reg.add('cards', { vertex: {}, multisample: { count: 4, alphaToCoverageEnabled: true } });
  reg.add('swap', { vertex: {} });   // no multisample state: not a scene pipeline, one build
  await reg.buildAll(); reg.seal();
  await reg.buildCount(1);
  const one = seen.find((d) => d.label === 'cards@1x');
  assert.deepEqual(one.multisample, { count: 1, alphaToCoverageEnabled: false });
  assert.equal(seen.filter((d) => d.label.startsWith('swap')).length, 1);
});

test('#31: without counts the registry is as before; an undeclared count is refused', async () => {
  const reg = createPipelineRegistry(fakeDevice(), { msaa: 4, counts: [4] });
  reg.add('sky', { multisample: { count: 4 } });
  await reg.buildAll(); reg.seal();
  await assert.rejects(() => reg.buildCount(1), /not declared/);
  assert.equal(reg.ready(1), false);
  const plain = createPipelineRegistry(fakeDevice());
  plain.add('sky', { multisample: { count: 4 } });
  plain.add('fn', (n) => ({ multisample: { count: n } }));
  assert.equal(await plain.buildAll(), 2);
  assert.equal(plain.perCount, 0);
});

test('#31: a failed background build is loud and leaves the active set serving', async () => {
  const errors = [];
  const dev = fakeDevice({ failOn: 'sky@4x' });
  const reg = createPipelineRegistry(dev, { errors, msaa: 1, counts: [1, 4] });
  reg.add('sky', { multisample: { count: 1 } });
  await reg.buildAll(); reg.seal();
  await assert.rejects(() => reg.buildCount(4), /pipeline "sky" failed/);
  assert.equal(errors.length, 1); assert.equal(reg.ready(4), false);
  assert.equal(reg.get('sky').label, 'sky');
  assert.ok(reg.background()[4].error);
});

test('ultra M2: fixedSamples keeps an own-target pipeline at its own count when the scene moves (the caustics\' 4× splat)', async () => {
  let made = null;
  const dev = { ...fakeDevice(), createRenderPipelineAsync: async (d) => { made = d; return { label: d.label, count: d.multisample?.count }; } };
  const reg = createPipelineRegistry(dev, { msaa: 4, counts: [1, 4] });
  reg.add('splat', { vertex: {}, multisample: { count: 4 }, fixedSamples: true });
  assert.equal(reg.perCount, 0, 'not a scene pipeline');
  await reg.buildAll(); await reg.buildCount(1); reg.use(1);
  assert.equal(reg.get('splat').count, 4, 'still 4× after the scene moved to 1×');
  assert.equal('fixedSamples' in made, false, 'the flag never reaches WebGPU');
});

// perf(v2) iOS pipelines: groups, the deferred build after the first frame, paced one at a time, and the release queue
import { createReleaseQueue, costs } from '../engine/pipelines.js';
const slowDevice = () => {
  let inFlight = 0, most = 0;
  const dev = fakeDevice();
  const slow = async (d) => { inFlight++; most = Math.max(most, inFlight); await new Promise((r) => setTimeout(r, 2)); inFlight--; dev.calls.async++; return { label: d.label }; };
  return { ...dev, createRenderPipelineAsync: slow, createComputePipelineAsync: slow, get most() { return most; } };
};

test('iOS pipelines: with defer, buildAll() builds core and the groups released before it; the rest after seal(), one at a time', async () => {
  const errors = [], dev = slowDevice();
  const reg = createPipelineRegistry(dev, { errors, defer: true, msaa: 4, counts: [1, 4] });
  reg.add('sky', { multisample: { count: 4 } });
  let prev = reg.group('forest');
  reg.add('trees', { multisample: { count: 4 } }); reg.add('cull', { compute: {} }); reg.add('bake', { compute: {} });
  reg.group(prev);
  prev = reg.group('night'); reg.add('stars', { multisample: { count: 4 } }); reg.group(prev);
  assert.equal(prev, 'core');
  reg.release('night');   // an evening page: with the load
  await reg.buildAll(); reg.seal();
  assert.equal(reg.built, 2, 'core + night at load');
  assert.equal(reg.ready('core'), true); assert.equal(reg.ready('night'), true); assert.equal(reg.ready('forest'), false);
  assert.throws(() => reg.get('trees'), /not built/, 'an ungated draw stays loud');
  const r = await reg.release('forest');
  assert.equal(r.n, 3); assert.equal(reg.ready('forest'), true); assert.equal(reg.get('trees').label, 'trees');
  assert.equal(dev.most, 2, 'after seal: never more than one compile in flight (the load ran two at once)');
  assert.equal(reg.late, 1, 'only the early get counted');
  assert.equal(reg.groups().forest.ready, true); assert.equal(reg.groups().forest.n, 3);
  assert.equal(errors.length, 1);
});

test('iOS pipelines: a group released after a count switch is built at every count wanted; use() waits for released groups only', async () => {
  const reg = createPipelineRegistry(fakeDevice(), { defer: true, msaa: 4, counts: [1, 4] });
  reg.add('sky', { multisample: { count: 4 } });
  const prev = reg.group('forest'); reg.add('trees', { multisample: { count: 4 } }); reg.group(prev);
  await reg.buildAll(); reg.seal();
  await reg.buildCount(1);
  assert.equal(reg.ready(1), true, 'the 1x set is whole without the unreleased forest');
  reg.use(1);
  await reg.release('forest');
  assert.equal(reg.get('trees').label, 'trees@1x');
  reg.use(4);
  assert.equal(reg.get('trees').label, 'trees', 'built at the count already built too');
});

test('iOS pipelines: without defer every group builds with the load (captures, the goldens)', async () => {
  const reg = createPipelineRegistry(fakeDevice(), { defer: false });
  reg.add('sky', {}); const prev = reg.group('storm'); reg.add('rain', {}); reg.group(prev);
  await reg.buildAll(); reg.seal();
  assert.equal(reg.built, 2); assert.equal(reg.ready('storm'), true);
  assert.deepEqual(await reg.release('storm'), { group: 'storm', n: 0, ms: 0 });
});

test('iOS pipelines: costs() charges each pipeline the time after the later of its issue and the previous resolve', () => {
  const c = Object.fromEntries(costs([['a', 0, 100], ['b', 0, 250], ['c', 300, 320]]));
  assert.deepEqual(c, { a: 100, b: 150, c: 20 });
});

test('iOS pipelines: timings() sums the load by family, slowest first', async () => {
  const reg = createPipelineRegistry(slowDevice());
  reg.add('water', {}); reg.add('water-fft', { compute: {} }); reg.add('sky', {});
  await reg.buildAll();
  const t = reg.timings();
  assert.equal(t.n, 3);
  assert.deepEqual(t.families.map(([f, , n]) => [f, n]).sort(), [['sky', 1], ['water', 2]]);
  assert.ok(t.total >= 0 && t.top.length === 3);
});

test('iOS pipelines: the release queue builds groups in order, one at a time; now() jumps the queue; ready() never starts one', async () => {
  const order = [];
  const reg = createPipelineRegistry(fakeDevice(), { defer: true });
  for (const g of ['a', 'b', 'c']) { const p = reg.group(g); reg.add(`${g}-1`, {}); reg.group(p); }
  await reg.buildAll(); reg.seal();
  const q = createReleaseQueue({ ready: (g) => reg.ready(g), release: (g) => { order.push(g); return reg.release(g); } }, ['a', 'b', 'c']);
  const cReady = q.ready('c');
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(order, [], 'nothing before start()');
  q.start(); q.now('c');
  await cReady; await q.ready('b');
  assert.deepEqual(order, ['a', 'c', 'b'], 'a was building; c jumped ahead of b');
  assert.equal(q.has('b'), true); assert.deepEqual(q.pending, []);
});

test('lanes: after seal() a desktop keeps up to that many compiles in flight, first come first built; every pipeline lands', async () => {
  const dev = slowDevice();
  const reg = createPipelineRegistry(dev, { defer: true, lanes: 4 });
  reg.add('sky', {});
  const p = reg.group('forest'); for (let i = 0; i < 10; i++) reg.add(`tree-${i}`, {}); reg.group(p);
  await reg.buildAll(); reg.seal();
  const r = await reg.release('forest');
  assert.equal(r.n, 10); assert.equal(reg.ready('forest'), true);
  assert.equal(dev.most, 4, 'four at once, never more');
  const one = slowDevice(), reg1 = createPipelineRegistry(one, { defer: true });
  const q = reg1.group('forest'); for (let i = 0; i < 4; i++) reg1.add(`t-${i}`, {}); reg1.group(q);
  await reg1.buildAll(); reg1.seal(); await reg1.release('forest');
  assert.equal(one.most, 1, 'the default: one at a time (a phone, iOS WebKit)');
});

test('lanes: the release queue releases that many groups at once, in order; now() still jumps the ones not started', async () => {
  const started = [], finish = new Map();
  const fake = { ready: () => false, release: (g) => { started.push(g); return new Promise((r) => finish.set(g, r)); } };
  const q = createReleaseQueue(fake, ['a', 'b', 'c', 'd'], { lanes: 2 });
  q.start(); q.now('d');
  await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(started, ['a', 'b'], 'two at once, in order (d asked for after a and b had started)');
  finish.get('a')(); await q.ready('a'); await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(started, ['a', 'b', 'd'], 'd jumped c');
  finish.get('b')(); finish.get('d')(); await q.ready('d'); await new Promise((r) => setTimeout(r, 1));
  finish.get('c')(); await q.ready('c');
  assert.deepEqual(started, ['a', 'b', 'd', 'c']);
});

test('lanes: the policy (src/core/features.js pipelineLanes): four where the browser compiles off the page\'s thread, two on a gated iPhone and one on iPad', async () => {
  const { createFeatures } = await import('../../src/core/features.js');
  const { profileOf, readFacts, forcedOf } = await import('../../src/core/profile.js');
  const { DEVICES } = await import('../../tests/helpers/devices.mjs');
  const tier = (dev) => {
    const win = { ...DEVICES[dev], location: { search: '' } };
    const pr = { get: () => profileOf(readFacts(win), forcedOf(''), { gpu: 0 }), on: () => () => {} };
    return createFeatures({ profile: pr, doc: null }).configure({ headless: false, flags: {} }).feature('pipelineLanes').tier;
  };
  assert.equal(tier('desktop'), 'four'); assert.equal(tier('smallDesktop'), 'four'); assert.equal(tier('androidSideways'), 'four');
  assert.equal(tier('iphoneTurned'), 'two'); assert.equal(tier('ipadTrackpad'), 'one');
});

test('iOS pipelines: a group released after buildAll() took its list but before seal() is built, not just marked', async () => {
  const reg = createPipelineRegistry(fakeDevice(), { defer: true });
  reg.add('sky', {}); const prev = reg.group('towns'); reg.add('piers', {}); reg.group(prev);
  await reg.buildAll();
  const r = await reg.release('towns');
  assert.equal(r.n, 1); assert.equal(reg.ready('towns'), true); assert.equal(reg.get('piers').label, 'piers');
});

//, 2026-11-17: Regatta's props and lines "imported only when Regatta starts"): a late group
test('a late group: after seal() a deferred registry takes add() into an unreleased group and builds it on release; core, a released group or a plain registry still refuse', async () => {
  const errors = [], dev = slowDevice();
  const reg = createPipelineRegistry(dev, { errors, defer: true, msaa: 4, counts: [1, 4] });
  reg.add('sky', { multisample: { count: 4 } });
  let prev = reg.group('night'); reg.add('stars', { multisample: { count: 4 } }); reg.group(prev);
  await reg.buildAll(); reg.seal();
  await reg.release('night');
  prev = reg.group('raceKit');
  reg.add('race-lines', { multisample: { count: 4 } }); reg.add('race-props', { multisample: { count: 4 } });
  reg.group(prev);
  assert.equal(reg.ready('raceKit'), false, 'declared, not built');
  const r = await reg.release('raceKit');
  assert.equal(r.n, 2); assert.equal(reg.ready('raceKit'), true); assert.equal(reg.get('race-props').label, 'race-props');
  assert.equal(reg.late, 0); assert.equal(errors.length, 0);
  assert.throws(() => reg.add('late-core', {}), /after the first frame/, 'core: refused');
  prev = reg.group('night'); assert.throws(() => reg.add('late-night', {}), /after the first frame/, 'a released group: refused'); reg.group(prev);
  const plain = createPipelineRegistry(fakeDevice(), { errors: [] });
  await plain.buildAll(); plain.seal();
  plain.group('raceKit'); assert.throws(() => plain.add('x', {}), /after the first frame/, 'a capture\'s registry (no defer): refused');
  assert.equal(reg.late, 2);
});

test('perf(v2) phone build: delayMs (?pipedelay=) waits before each build, one at a time (an emulated slow compiler)', async () => {
  const reg = createPipelineRegistry(fakeDevice(), { delayMs: 20 });
  for (const n of ['a', 'b', 'c', 'd']) reg.add(n, { vertex: {} });
  const t0 = performance.now();
  assert.equal(await reg.buildAll(), 4);
  assert.ok(performance.now() - t0 >= 4 * 20 - 5, 'four builds, one delay each, in a row (not side by side)');
  const fast = createPipelineRegistry(fakeDevice());
  for (const n of ['a', 'b', 'c', 'd']) fast.add(n, { vertex: {} });
  const t1 = performance.now(); await fast.buildAll();
  budget(performance.now() - t1, 40, 'no delay by default');
});

// item 5 of the WebGPU scan (async pipelines, warm-up in loading): the load issues every build at once, the caption's count
// follows the completions as they land (not the issue order), a failed build still reaches n/N and rejects (the card shows
// the error, never hangs), and no v2 source calls the blocking createRenderPipeline / createComputePipeline
const gated = () => {
  const open = new Map(), calls = { issued: [] };
  const later = (d) => new Promise((ok, no) => { calls.issued.push(d.label); open.set(d.label, { ok: () => ok({ label: d.label }), no: () => no(new Error(`compile failed: ${d.label}`)) }); });
  return { calls, open, createShaderModule: ({ label }) => ({ label, getCompilationInfo: async () => ({ messages: [] }) }),
    createRenderPipelineAsync: later, createComputePipelineAsync: later, pushErrorScope() {}, popErrorScope: async () => null };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

test('item 5: buildAll issues every pipeline before any resolves; the live count follows the completions', async () => {
  const dev = gated(), reg = createPipelineRegistry(dev, {});
  for (const n of ['a', 'b', 'c']) reg.add(n, {});
  reg.add('k', { compute: {} });
  const seen = [];
  const p = reg.buildAll({ onBuilt: (k, n) => seen.push(`${k}/${n}`) });
  await tick();
  assert.deepEqual(dev.calls.issued, ['a', 'b', 'c', 'k'], 'all four in flight at once, in declaration order');
  assert.deepEqual(seen, ['0/4'], 'nothing counted before a build lands');
  dev.open.get('c').ok(); await tick(); await tick();
  assert.deepEqual(seen, ['0/4', '1/4'], 'the first completion counts, whichever it is');
  for (const n of ['k', 'a', 'b']) dev.open.get(n).ok();
  assert.equal(await p, 4);
  assert.deepEqual(seen, ['0/4', '1/4', '2/4', '3/4', '4/4']);
});

test('item 5: a failed build reaches n/N and rejects within the budget (the card shows it, never waits forever)', async () => {
  const dev = gated(), errors = [], reg = createPipelineRegistry(dev, { errors });
  reg.add('a', {}); reg.add('bad', {});
  const seen = [];
  const p = reg.buildAll({ onBuilt: (k, n) => seen.push(`${k}/${n}`) });
  await tick();
  dev.open.get('bad').no(); dev.open.get('a').ok();
  const t = Date.now();
  await assert.rejects(p, /pipeline "bad" failed: compile failed: bad/);
  assert.ok(Date.now() - t < 1000);
  assert.equal(seen.at(-1), '2/2'); assert.equal(errors.length, 1); assert.equal(reg.failure.name, 'bad');
});

test('item 5: no v2 source builds a pipeline with the blocking call', async () => {
  const { readFileSync } = await import('node:fs');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { repoFiles } = await import('../../tests/helpers/repoFiles.mjs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const hits = repoFiles([root], { skip: ['tests'], match: /\.js$/ })
    .filter((p) => /\.create(Render|Compute)Pipeline\(/.test(readFileSync(p, 'utf8'))).map((p) => p.slice(root.length + 1));
  assert.deepEqual(hits, []);
});

test('phone load keeps all entry points and transitive calls, including forward references and comments', () => {
  const src = '// padding\n'.repeat(410) + `
fn stray() { if true { unused(); } }
fn unused() {}
fn used() { nested // } stray()
  (); }
@vertex
fn vs() { used(); }
fn nested() {}
@fragment fn fs() { usedAgain(); }
fn usedAgain() {}
@compute @workgroup_size(1) fn cs() { used(); }
@must_use fn keep() -> f32 { return 1.0; }
`;
  const phone = createPipelineRegistry(fakeDevice(), { phoneLoad: true });
  const result = phone.shader('lake', src).code;
  assert.doesNotMatch(result, /fn (stray|unused)\(/);
  for (const line of src.split('\n').filter((l) => /fn (used|vs|nested|fs|cs|keep)/.test(l))) {
    assert.equal(result.split('\n').indexOf(line), src.split('\n').indexOf(line));
  }
  assert.equal(phone.modules()[0].code, result);
  assert.equal(createPipelineRegistry(fakeDevice()).shader('lake', src).code, src);
  for (const extra of ['/* nested /* } */ */', 'fn π() {}', 'fn broken() {']) {
    assert.equal(phone.shader('fallback', src + extra).code, src + extra);
  }
});

test('async compiles close their own validation scopes at issue and wait for both results', async () => {
  let depth = 0, max = 0;
  const dev = fakeDevice();
  dev.pushErrorScope = () => { max = Math.max(max, ++depth); };
  dev.popErrorScope = async () => {
    depth--;
    await Promise.resolve();
    return { message: 'scope failure' };
  };
  const reg = createPipelineRegistry(dev);
  reg.add('hull', {}); reg.add('wake', { compute: {} });
  await assert.rejects(reg.buildAll(), /hull.*scope failure/);
  assert.equal(max, 1);
  assert.equal(depth, 0);
});

test('phone report experiments leave normal builds alone and record deferred work through validation', async () => {
  const none = () => assert.fail('unexpected report');
  for (const loadreport of ['', 'false', '0', undefined]) {
    assert.deepEqual(phoneLoadOptions(true, 1, { loadreport }, none), { lanes: 1, phoneLoad: true, delayMs: 0 });
  }
  assert.equal(phoneLoadOptions(false, 1, { loadreport: 'quad' }, none).lanes, 1);
  assert.equal(phoneLoadOptions(true, 1, { loadreport: 'pair', pipedelay: 2 }, () => {}).lanes, 1);
  for (const [loadreport, lanes] of [['1', 1], ['pair', 2], ['quad', 4]]) {
    let queue;
    const opts = phoneLoadOptions(true, 1, { loadreport }, (key, data) => { assert.equal(key, 'phoneQueue'); queue = data; });
    const reg = createPipelineRegistry(fakeDevice(), { defer: true, ...opts });
    reg.add('sky', { vertex: {} });
    reg.group('forest');
    reg.add('pine', { vertex: {} });
    await reg.buildAll();
    reg.seal();
    await reg.release('forest');
    assert.equal(queue.lanes, lanes);
    assert.deepEqual(queue.jobs.map(j => [j.name, j.group, j.deferred]), [['sky', 'core', false], ['pine', 'forest', true]]);
    for (const j of queue.jobs) assert.ok(j.start <= j.issued && j.issued <= j.resolved && j.resolved <= j.end);
  }
});

test('phone shader trials have reproducible IDs and leave other loads unchanged', () => {
  const src = '@vertex fn vs() {}\n@fragment fn fs() {}\n@compute @workgroup_size(1) fn main() {}';
  function run(loadreport, phone = true) {
    const opts = phoneLoadOptions(phone, 1, { loadreport }, () => {});
    const reg = createPipelineRegistry(fakeDevice(), opts);
    return [reg.shader('sample', src).code, opts.lanes];
  }
  for (const flag of ['cold', '1', 'cold-0', 'pair-01', 'cold-1000000000', 'cold-1u', 'cold-2.1']) {
    assert.deepEqual(run(flag), [src, 1]);
  }
  assert.deepEqual(run('cold-123', false), [src, 1]);
  const [code, lanes] = run('cold-123');
  assert.equal(lanes, 1);
  assert.equal(code.match(/= 123u;/g).length, 3);
  assert.deepEqual(run('pair-123'), [code, 2]);
  assert.notEqual(run('cold-124')[0], code);
});

test('phone queue defaults to two on iOS, with the single-request cold control isolated', () => {
  for (const [loadreport, lanes] of [[undefined, 2], ['1', 2], ['cold-742', 1], ['pair-742', 2]]) {
    const opts = phoneLoadOptions(true, 2, { loadreport }, () => {});
    const reg = createPipelineRegistry(fakeDevice(), opts);
    assert.equal(reg.lanes, lanes);
    assert.equal(reg.phoneLoad, true);
    assert.equal(!!opts.trace, !!loadreport);
  }
});

test('a live phone keeps the general terrain shader and skips duplicate daylight modules', async () => {
  const { addDaylight } = await import('../render/daylight.js');
  for (const phoneLoad of [true, false]) {
    const reg = createPipelineRegistry(fakeDevice(), { phoneLoad });
    reg.add('terrain', { vertex: {}, fragment: {} });
    addDaylight(reg, 'terrain-day', { vertex: {}, fragment: {} }, 'fn sun() {}');
    await reg.buildAll();
    assert.equal(reg.has('terrain'), true);
    assert.equal(reg.has('terrain-day'), !phoneLoad);
    assert.equal(reg.modules().length, phoneLoad ? 0 : 1);
  }
});

test('phone fair-weather early returns drop only unreachable paths, retaining line numbers and mist', async () => {
  const { createStormOff } = await import('../sim/stormOff.js');
  const rows = {};
  createStormOff().fillFrame({ set4(name, ...v) { rows[name] = v; } });
  assert.deepEqual(rows.storm, [0, 1, 0, 0]);
  const code = '// padding\n'.repeat(410) + `
fn shaftDepth() -> f32 { return 1.0; }
/* water helper } { ; */
fn stormCellAt(q: vec2f) -> f32 {
  if (F.storm.x < 0.5) { return 0.0; }
  return shaftDepth();
}
fn mist() -> f32 {
  if (F.mist.x < 0.5) { return 0.0; }
  return 3.0;
}
@fragment fn fs() -> @location(0) f32 { return mist() + stormCellAt(vec2f(0.0)); }`;
  const out = createPipelineRegistry(fakeDevice(), { phoneLoad: true }).shader('water', code).code;
  assert.doesNotMatch(out, /shaftDepth/);
  assert.match(out, /fn stormCellAt\(q: vec2f\) -> f32 \{ return 0.0; \}/);
  assert.match(out, /return 3.0;/);
  assert.equal(out.split('\n').length, code.split('\n').length);
  assert.equal(createPipelineRegistry(fakeDevice()).shader('water', code).code, code);
});
