// The test clock on the real v2 page (?testclock=1, v2/engine/frameDriver.js; the harness, lib/harness.mjs):
//   still     no frame of its own: two wall seconds pass and the boat's sim time does not move
//   advance   with every frame made slow (200 ms of busy work before each GPU submit: under 5 fps, a loaded machine),
//             advance(10) moves the boat's sim time by 10 s × the game speed, to two steps, in 300 frames (the live loop would
//             cap each frame at 0.25 s; v2/tests/frame-driver.test.mjs runs advance(60) at 5 fps on a fake clock)
//   until     a predicate that never holds fails within its test-time budget and names the step
// The frame's CPU time is reported (budget), not gated.
// Run by `npm run test:pages:v2 -- testClock`, or node v2/tests/pages/testClock.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
try {
  const t = await h.boot({ viewport: [1280, 720], query: 'mode=sail&hour=13&seed=1&once=0&noload=1&kayaks=0', ready: () => window.__velia.boat?.sim?.t > 0 });
  const simT = () => t.eval(() => window.__velia.boat.sim.t, null, 'the boat\'s sim time');
  const a = await simT();
  await new Promise((r) => setTimeout(r, 2000));
  const b = await simT();
  h.check(a === b, `still: no frame of its own in 2 s of wall time (sim t ${a.toFixed(3)} → ${b.toFixed(3)} s)`);

  const fs = await t.frameStats();
  h.budget(fs.cpuP95, 1000 / 30, `the frame's CPU p95 over ${fs.frames} frames (one test-clock step is 33.3 ms)`);
  await t.eval(() => {
    const submit = GPUQueue.prototype.submit;
    GPUQueue.prototype.submit = function slow(...x) { const end = performance.now() + 200; while (performance.now() < end) { /* a loaded machine */ } return submit.apply(this, x); };
  }, null, 'slow every submit');
  const speed = await t.eval(() => window.__velia.mode.speed(), null, 'the game speed');
  const w0 = Date.now();
  const r = await t.sailFor(10);
  const wall = (Date.now() - w0) / 1000, c = await simT();
  // within two sim steps: the sim clock and the boat's own stepper each carry less than a step of 1/120 s across the advance
  h.check(r.frames === 300 && Math.abs(c - b - 10 * speed) <= 2 / 120 + 1e-6,
    `advance: 10 s at ${(r.frames / wall).toFixed(1)} frames per wall second moves the sim by ${(c - b).toFixed(3)} s `
    + `(want ${10 * speed} s, game speed ${speed}; ${r.frames} frames, ${wall.toFixed(0)} s wall)`);

  const err = await t.until(() => false, null, { what: 'a predicate that never holds', within: 1, step: 0.25 }).then(() => null, (e) => e.message);
  h.check(/^until a predicate that never holds: not within 1 s of test time/.test(err ?? ''), `until: a false predicate fails by name within its budget (${err})`);
  h.check(t.errors.length === 0, `no page error (${t.errors.join('; ')})`);
  await t.close();
} catch (e) {
  h.check(false, `run: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
