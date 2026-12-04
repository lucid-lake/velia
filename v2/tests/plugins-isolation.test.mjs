// The frame loop survives: a throwing plug-in is turned off and logged as id@anchor while the others run on (engine/plugins.js
// createPluginList), and the frame guard (guardFrames, main.js tick) always schedules the next frame, ends on the 'failed' path
// after FRAME_FAIL_LIMIT throwing frames in a row, and stops once when the device is lost after the first frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPluginList, guardFrames, FRAME_FAIL_LIMIT } from '../engine/plugins.js';

const ORDER = { 'create.a': ['ok1', 'bad', 'ok2'], step: ['ok1', 'bad', 'ok2'], lit: ['ok1', 'bad', 'ok2'], ask: ['bad', 'ok1', 'ok2'], show: ['bad', 'ok1', 'ok2'] };
function make(log) {
  const def = (id, throws) => ({
    id, createAt: 'a', on: () => true,
    create: () => ({ id, dispose: () => log.push(`dispose ${id}`) }),
    at: {
      step: (i, c, dt) => { if (throws) throw new Error('NaN in fill'); log.push(`step ${id} ${dt}`); },
      lit: (i, c, acc) => { if (throws) throw new Error('lit'); return acc + 1; },
      ask: () => { if (throws) throw new Error('ask'); return id === 'ok2'; },
      show: () => { if (throws) throw new Error('show'); return id === 'ok1' ? null : 42; },
    },
  });
  return [def('ok1', false), def('bad', true), def('ok2', false)];
}

test('run: a throwing plug-in is disabled and logged as id@anchor; the others still run, this frame and the next', () => {
  const log = [], ctx = { errors: [] };
  const list = createPluginList(make(log), ORDER, ctx);
  list.create('a');
  list.run('step', 0.5);
  assert.deepEqual(log, ['step ok1 0.5', 'dispose bad', 'step ok2 0.5']);
  assert.equal(ctx.errors.length, 1);
  assert.match(ctx.errors[0], /^bad@step: .*NaN in fill/);
  assert.equal(list.get('bad'), null);
  assert.equal(list.has('bad'), false);
  assert.deepEqual(list.on, ['ok1', 'ok2']);
  list.run('step', 0.25);
  assert.deepEqual(log.slice(3), ['step ok1 0.25', 'step ok2 0.25'], 'the disabled plug-in is skipped, not retried');
  assert.equal(ctx.errors.length, 1, 'logged once');
  list.dispose();
  assert.deepEqual(log.slice(-2), ['dispose ok2', 'dispose ok1'], 'a disabled plug-in is not disposed twice');
});

test('reduce keeps the acc past a throw; some and first skip the thrower', () => {
  const ctx = { errors: [] };
  let list = createPluginList(make([]), ORDER, ctx); list.create('a');
  assert.equal(list.reduce('lit', 10), 12);
  assert.match(ctx.errors[0], /^bad@lit: /);
  ctx.errors.length = 0;
  list = createPluginList(make([]), ORDER, ctx); list.create('a');
  assert.equal(list.some('ask'), true);
  assert.match(ctx.errors[0], /^bad@ask: /);
  ctx.errors.length = 0;
  list = createPluginList(make([]), ORDER, ctx); list.create('a');
  assert.equal(list.first('show'), 42);
  assert.match(ctx.errors[0], /^bad@show: /);
});

test('a dispose that throws is logged too; the list carries on', () => {
  const defs = make([]); const bad = defs[1];
  bad.create = () => ({ dispose: () => { throw new Error('gone'); } });
  const ctx = { errors: [] };
  const list = createPluginList(defs, ORDER, ctx); list.create('a');
  list.run('step', 1);
  assert.equal(ctx.errors.length, 2);
  assert.match(ctx.errors[1], /^bad@dispose: gone/);
});

// a fake rAF: the scheduled callbacks run one per step()
function fakeRaf() { const q = []; return { schedule: (f) => q.push(f), step: (ts = 0) => { const f = q.shift(); f?.(ts); return !!f; }, get size() { return q.length; } }; }

test('the guard: a throwing frame still schedules the next; a good frame resets the count; each message logged once', () => {
  const raf = fakeRaf(), errors = [], fails = [];
  let throwing = true, ran = 0;
  const g = guardFrames({ frame: () => { ran++; if (throwing) throw new Error('boom'); }, schedule: raf.schedule, errors, onFail: (w) => fails.push(w) });
  raf.schedule(g.tick);
  for (let k = 0; k < FRAME_FAIL_LIMIT - 1; k++) raf.step();
  assert.equal(raf.size, 1, 'the next frame is scheduled after each throw');
  assert.equal(g.bad, FRAME_FAIL_LIMIT - 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^frame: .*boom/);
  throwing = false; raf.step();
  assert.equal(g.bad, 0);
  assert.deepEqual(fails, []);
  assert.equal(ran, FRAME_FAIL_LIMIT);
});

test('the guard: FRAME_FAIL_LIMIT throwing frames in a row end the loop on onFail, once', () => {
  const raf = fakeRaf(), errors = [], fails = [];
  const g = guardFrames({ frame: () => { throw new Error('nan'); }, schedule: raf.schedule, errors, onFail: (w, kind) => fails.push([w, kind]) });
  raf.schedule(g.tick);
  let n = 0; while (raf.step()) n++;
  assert.equal(n, FRAME_FAIL_LIMIT);
  assert.deepEqual(fails, [['frame error: nan', 'frame']], 'the throws end as kind frame (engine/bootFail.js)');
  assert.equal(g.stopped, true);
  assert.equal(raf.size, 0, 'no frame after the end');
});

test('the guard: skipped callbacks (frame returns false, the 30 fps pacer) between throwing frames do not reset the count', () => {
  const raf = fakeRaf(), errors = [], fails = [];
  let k = 0, drawn = 0;
  const g = guardFrames({ frame: () => { if (k++ % 2 === 0) return false; drawn++; throw new Error('odd'); }, schedule: raf.schedule, errors, onFail: (w) => fails.push(w) });
  raf.schedule(g.tick);
  let n = 0; while (n < 4 * FRAME_FAIL_LIMIT && raf.step()) n++;   // bounded: a guard that resets on a skip would never stop
  assert.equal(drawn, FRAME_FAIL_LIMIT, 'every drawn frame threw: the limit counts drawn frames only');
  assert.equal(n, 2 * FRAME_FAIL_LIMIT);
  assert.deepEqual(fails, ['frame error: odd']);
  assert.equal(raf.size, 0);
});

test('the guard: a device lost after the first frame stops the loop on the failed path; destroyed does not', async () => {
  // main.js's onLost after ready: reason 'destroyed' (the page's own destroy) leaves the loop; any other loss stops it
  const wire = (reason) => {
    let resolve; const device = { lost: new Promise((r) => { resolve = r; }) };
    const raf = fakeRaf(), fails = [], errors = [];
    const g = guardFrames({ frame: () => {}, schedule: raf.schedule, errors, onFail: (w, kind) => fails.push(`${kind}: ${w}`) });
    device.lost.then((info) => { errors.push(`device lost: ${info.reason}: ${info.message}`); if (info?.reason !== 'destroyed') g.stop(`device lost: ${info?.message || info?.reason || ''}`); });
    raf.schedule(g.tick); raf.step(); raf.step();
    resolve({ reason, message: reason === 'unknown' ? 'GPU process crashed' : '' });
    return { g, raf, fails, errors };
  };
  const lost = wire('unknown'); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(lost.fails, ['lost: device lost: GPU process crashed'], 'a stop() ends as kind lost (engine/bootFail.js)');
  lost.raf.step();
  assert.equal(lost.raf.size, 0, 'the loop schedules nothing after the loss');
  assert.equal(lost.g.stop('again'), false, 'onFail runs once');
  const gone = wire('destroyed'); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(gone.fails, []);
  assert.equal(gone.raf.size, 1);
});

test('the guard: an onFail that throws is logged, not raised', () => {
  const raf = fakeRaf(), errors = [];
  const g = guardFrames({ frame: () => {}, schedule: raf.schedule, errors, onFail: () => { throw new Error('no card'); } });
  assert.equal(g.stop('x'), true);
  assert.match(errors[0], /^frame stop: no card/);
});
