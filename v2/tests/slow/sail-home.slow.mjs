// The harbour pilot home, whole runs (v2/sim/sailHome.js; the slow lane): from 300 m out with no input she is Docked at her home berth,
// clean, within 6 minutes; a steer at the berth stops it; in a fresh wind she is held outside the gap; and the sweep: 12 directions at 3
// and 4 m/s all Docked clean with no hull contact and no contact at 0.5 m/s or more, and at 7 and 9 m/s all held outside, no contact.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { homeRun } from '../helpers/sail-home-run.mjs';
import { SAIL_HOME } from '../../sim/sailHome.js';

const summary = (r) => ({ state: r.P.state, why: r.P.why, docked: r.docked ? { t: r.docked.t, kind: r.docked.berth.kind, id: r.docked.berth.id, rating: r.docked.rating } : null, minGap: r.minGap, maxV: r.maxV, said: r.said, furl: r.B.state.furl, engine: r.sea.engine.on, mode: r.sea.tackle.mode, x: r.B.state.x, z: r.B.state.z });

if (!isMainThread) {
  for (const [d, m] of workerData) parentPort.postMessage({ d, m, ...summary(homeRun({ windFrom: d, windMs: m })) });
} else {
  test('home from 300 m out with no input: the sails down, in through the gap, Docked at her berth, clean, within 6 minutes; its one line', () => {
    const r = summary(homeRun());
    assert.ok(r.docked, `${r.state} ${r.why ?? ''}`);
    assert.deepEqual([r.docked.kind, r.docked.id, r.docked.rating], ['alongside', 0, 'clean']);
    assert.ok(r.docked.t < 360, `${r.docked.t.toFixed(0)} s`);
    assert.ok(r.minGap > 0.02 && r.maxV < 0.5 && !r.engine && r.mode === 'docked' && r.furl > 0.9);
    assert.deepEqual(r.said, ['pilotHome']);
  });
  test('a steer while she stops at the berth stops the pilot', () => {
    const r = homeRun({ inputAt: (P) => P.state === 'stop', until: (P) => P.state === 'taken' });
    assert.ok(r.steered); assert.equal(r.P.state, 'taken'); assert.equal(r.P.why, 'hand');
  });
  test('the sweep: 12 directions at 3 and 4 m/s Docked clean, no hull contact; at 7 and 9 m/s held outside the gap, no contact', async () => {
    const cases = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].flatMap((d) => [3, 4, 7, 9].map((m) => [d, m]));
    const n = Math.max(1, Math.min(12, availableParallelism() - 1)), chunks = Array.from({ length: n }, (_, i) => cases.filter((_, k) => k % n === i));
    const res = (await Promise.all(chunks.map((c) => new Promise((ok, no) => { const out = [], w = new Worker(new URL(import.meta.url), { workerData: c }); w.on('message', (m) => out.push(m)); w.on('error', no); w.on('exit', () => ok(out)); })))).flat();
    assert.equal(res.length, cases.length);
    for (const r of res) {
      const at = `${r.d}° ${r.m} m/s`;
      assert.ok(r.maxV < 0.5, `${at}: the hardest contact ${r.maxV.toFixed(2)} m/s`);
      if (r.m < SAIL_HOME.maxWindMs) {
        assert.ok(r.docked && r.docked.rating === 'clean', `${at}: ${r.state} ${r.why ?? ''} ${r.docked?.rating ?? ''}`);
        assert.ok(r.minGap > 0.02, `${at}: the hull's nearest gap ${r.minGap.toFixed(3)} m`);
      } else assert.equal(r.state, 'waiting', `${at}: held outside (${r.state})`);
    }
  });
}
