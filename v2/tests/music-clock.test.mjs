// A streamed piece ends on the context's clock (fix/marina-music; src/audioFormat.js sourceFor). Chrome stops pulling a media
// element while its context is held (the page hidden: v2/audio/bedsLive.js suspends; a system suspend), so the piece holds with it;
// its stop timer ran on the wall clock and cut the piece early by the time it was held, before its fade-out, and the shuffle's gap
// began there. Now the stop waits the rest on the context's clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceFor } from '../../src/audioFormat.js';

function rig() {
  let wall = 0;
  const timers = [];
  const ctx = { currentTime: 0, state: 'running', createMediaElementSource: () => ({ connect() {}, disconnect() {} }) };
  class El { constructor() { this.paused = true; this.currentTime = 0; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } removeAttribute() {} load() {} setAttribute() {} }
  const setTimer = (f, ms) => { const t = { f, at: wall + ms, live: true }; timers.push(t); return t; };
  const clearTimer = (t) => { if (t) t.live = false; };
  // run the wall clock to `to` (s, wall ms below), the context's clock following unless held
  const run = (toMs, step = 50) => {
    while (wall < toMs) {
      wall += step;
      if (ctx.state === 'running') ctx.currentTime += step / 1000;
      for (const t of timers.filter((x) => x.live && x.at <= wall)) { t.live = false; t.f(); }
    }
  };
  return { ctx, El, setTimer, clearTimer, run, nowMs: () => wall };
}

test('a piece held 20 s with the page hidden still plays to its end on the context\'s clock, not 20 s early', () => {
  const r = rig();
  const src = sourceFor(r.ctx, { streamed: true, url: '/audio/music/a.opus', duration: 150 }, { Audio: r.El, setTimer: r.setTimer, clearTimer: r.clearTimer, pool: null, nowMs: r.nowMs });
  let endedAt = null; src.onended = () => { endedAt = r.ctx.currentTime; };
  src.start(0, 0); src.stop(120);   // music.js: 120 s on the context's clock, its fade over the last 6 s
  r.run(30000);
  r.ctx.state = 'suspended';        // the page hidden (bedsLive.js)
  r.run(50000);
  r.ctx.state = 'running';          // back in view
  r.run(125000);
  assert.equal(endedAt, null, `not cut at the wall clock's 120 s (cut at the context's ${endedAt?.toFixed(1)} s)`);
  r.run(145000);
  assert.ok(endedAt != null && Math.abs(endedAt - 120) < 0.3, `ends at the context's 120 s (${endedAt?.toFixed(2)})`);
});

test('a piece that is never held ends on time, once', () => {
  const r = rig();
  const src = sourceFor(r.ctx, { streamed: true, url: '/audio/music/a.opus', duration: 150 }, { Audio: r.El, setTimer: r.setTimer, clearTimer: r.clearTimer, pool: null, nowMs: r.nowMs });
  let n = 0, at = null; src.onended = () => { n++; at = r.ctx.currentTime; };
  src.start(0, 0); src.stop(60);
  r.run(70000);
  assert.equal(n, 1);
  assert.ok(Math.abs(at - 60) < 0.1, `at ${at}`);
});
