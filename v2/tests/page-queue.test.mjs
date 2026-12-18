import test from 'node:test';
import assert from 'node:assert/strict';
import { pagePlan, runQueue } from '../../tools/lib/pageQueue.mjs';

test('every page has exactly one shard, independent of directory order', () => {
  const names = Array.from({ length: 178 }, (_, i) => 'view-' + i);
  const slices = Array.from({ length: 4 }, (_, i) => pagePlan(names.reverse(), ['--shard=' + (i + 1) + '/4']).files);
  assert.deepEqual(slices.flat().sort(), [...names].sort());
  assert.deepEqual(slices.map(s => s.length), [45, 45, 44, 44]);
  assert.equal(pagePlan(names, []).jobs, 1);
  assert.equal(pagePlan(names, [], false, '2').jobs, 2);
  assert.equal(pagePlan(names, [], true, '2').jobs, 1);
  assert.equal(pagePlan(names, ['--jobs=1'], false, '2').jobs, 1);
});

test('bad filters, shard indexes and timing contention fail before browser launch', () => {
  assert.throws(() => pagePlan([], []));
  for (const arg of ['--jobs', '--jobs=0', '--jobs=3', '--shard=1', '--shard=0/2', '--shard=3/2', '--shard=1/4']) {
    assert.throws(() => pagePlan(['a', 'b'], [arg]));
  }
  assert.throws(() => pagePlan(['a'], ['--jobs=2'], true));
});

test('two workers drain the queue, preserve order and carry failures through', async () => {
  let live = 0, peak = 0;
  const seen = [];
  const results = await runQueue(['a', 'b', 'c', 'd'], 2, async f => {
    peak = Math.max(peak, ++live);
    seen.push(f);
    if (f === 'a') await new Promise(ok => setImmediate(ok));
    live--;
    return f === 'b' ? 'FAIL' : f;
  });
  assert.equal(peak, 2);
  assert.deepEqual(seen, ['a', 'b', 'c', 'd']);
  assert.deepEqual(results, ['a', 'FAIL', 'c', 'd']);
});

test('time-sensitive pages finish alone before shared GPU work begins', async () => {
  const order = [];
  const inputs = ['a', 'msaaLive.page.mjs', 'b', 'loadingFeel.page.mjs'];
  const out = await runQueue(inputs, 2, async name => {
    order.push(name);
    await new Promise(ok => setImmediate(ok));
    order.push('end ' + name);
    return name;
  });
  assert.deepEqual(order.slice(0, 4), ['msaaLive.page.mjs', 'end msaaLive.page.mjs', 'loadingFeel.page.mjs', 'end loadingFeel.page.mjs']);
  assert.deepEqual(out, inputs);
});

test('cost hints start slow files first without changing shards, isolation or the result order', async () => {
  const files = ['short', 'medium', 'keyHelp.page.mjs', 'slow', 'new'];
  const costs = new Map([['short', 2], ['medium', 20], ['slow', 90]]);
  const order = [];
  const result = await runQueue(files, 2, async f => { order.push(f); return f; }, costs);
  assert.deepEqual(order, ['keyHelp.page.mjs', 'slow', 'medium', 'short', 'new']);
  assert.deepEqual(result, files);
  const serial = [];
  await runQueue(files, 1, async f => serial.push(f), costs);
  assert.deepEqual(serial, files);
});
