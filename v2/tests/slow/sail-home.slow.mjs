// The harbour pilot home, whole runs (v2/sim/sailHome.js; the slow lane): from 300 m out with no input she is Docked at her home berth,
// clean, within 6 minutes; a steer at the berth stops it; in a fresh wind she is held outside the gap; and the sweep, as the page has it
// (the one wind field with the marina's shelter, the real bed of the south level): 12 directions at 6 and 9 m/s of lake wind all Docked
// clean, never aground, no hull contact and no contact at 0.5 m/s or more; at 12 m/s (4.8 m/s at her berth, over the line) all held
// outside, no contact.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { homeRun } from '../helpers/sail-home-run.mjs';
import { SAIL_HOME, HOME_ROUTE } from '../../sim/sailHome.js';
import { ground } from '../helpers/ground.mjs';

const DEG = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const summary = (r) => ({ state: r.P.state, why: r.P.why, docked: r.docked ? { t: r.docked.t, kind: r.docked.berth.kind, id: r.docked.berth.id, rating: r.docked.rating } : null, minGap: r.minGap, maxV: r.maxV, said: r.said, furl: r.B.state.furl, engine: r.sea.engine.on, mode: r.sea.tackle.mode, x: r.B.state.x, z: r.B.state.z });

if (!isMainThread) {
  const G = await ground('full', 'south');
  for (const [d, m] of workerData) { const r = homeRun({ windFrom: d, windMs: m, shelter: true, heightAt: G.height, from: { x: 12875, z: -660, headingDeg: 165, speed: 2 }, maxS: 480 }); parentPort.postMessage({ d, m, grounded: r.grounded, minDepth: r.minDepth, ...summary(r) }); }
} else {
  test('home from 300 m out with no input: the sails down, in through the gap, Docked at her berth, clean, within 6 minutes; its one line', () => {
    const r = summary(homeRun());
    assert.ok(r.docked, `${r.state} ${r.why ?? ''}`);
    assert.deepEqual([r.docked.kind, r.docked.id, r.docked.rating], ['alongside', 0, 'clean']);
    assert.ok(r.docked.t < 360, `${r.docked.t.toFixed(0)} s`);
    assert.ok(r.minGap > 0.02 && r.maxV < 0.5 && !r.engine && r.mode === 'docked' && r.furl > 0.9);
    assert.deepEqual(r.said, ['pilotHome']);
  });
  test('the way in on the real bed: home from outside the gap in a 6 m/s south-westerly (sheltered): Docked at her berth, clean, port side to on the start\'s heading, never aground, within 3 minutes', async () => {
    const G = await ground('full', 'south');
    const r = homeRun({ windFrom: 240, windMs: 6, shelter: true, heightAt: G.height, from: { x: 12875, z: -660, headingDeg: 165, speed: 2 }, maxS: 300 });
    assert.ok(r.docked, `${r.P.state} ${r.P.why ?? ''}`);
    assert.deepEqual([r.docked.berth.kind, r.docked.berth.id, r.docked.rating], ['alongside', 0, 'clean']);
    assert.ok(r.docked.t < 180, `${r.docked.t.toFixed(0)} s`);
    assert.ok(Math.abs(wrap(r.B.state.heading - HOME_ROUTE.berth.headingDeg * DEG)) < 10 * DEG, `heading ${(r.B.state.heading / DEG).toFixed(0)} degrees: the start's 118`);
    assert.equal(r.grounded, 0, 'never touched the bottom');
    assert.ok(r.minDepth > 3.5, `the least water under her ${r.minDepth.toFixed(2)} m`);
    assert.deepEqual(r.said, ['pilotHome']);
  });
  test('a steer while she stops at the berth stops the pilot', () => {
    const r = homeRun({ inputAt: (P) => P.state === 'stop', until: (P) => P.state === 'taken' });
    assert.ok(r.steered); assert.equal(r.P.state, 'taken'); assert.equal(r.P.why, 'hand');
  });
  test('the sweep (sheltered, the real bed): 12 directions at 6 and 9 m/s Docked clean, never aground, no hull contact; at 12 m/s held outside the gap, no contact', async () => {
    const cases = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].flatMap((d) => [6, 9, 12].map((m) => [d, m]));
    const n = Math.max(1, Math.min(12, availableParallelism() - 1)), chunks = Array.from({ length: n }, (_, i) => cases.filter((_, k) => k % n === i));
    const res = (await Promise.all(chunks.map((c) => new Promise((ok, no) => { const out = [], w = new Worker(new URL(import.meta.url), { workerData: c }); w.on('message', (m) => out.push(m)); w.on('error', no); w.on('exit', () => ok(out)); })))).flat();
    assert.equal(res.length, cases.length);
    for (const r of res) {
      const at = `${r.d}° ${r.m} m/s`;
      assert.ok(r.maxV < 0.5, `${at}: the hardest contact ${r.maxV.toFixed(2)} m/s`);
      if (r.m * 0.4 < SAIL_HOME.maxWindMs) {
        assert.ok(r.docked && r.docked.rating === 'clean', `${at}: ${r.state} ${r.why ?? ''} ${r.docked?.rating ?? ''}`);
        assert.ok(r.minGap > 0.02, `${at}: the hull's nearest gap ${r.minGap.toFixed(3)} m`);
        assert.equal(r.grounded, 0, `${at}: aground`);
      } else assert.equal(r.state, 'waiting', `${at}: held outside (${r.state})`);
    }
  });
}
