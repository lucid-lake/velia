// The live loop's driver: the display's requestAnimationFrame on a normal page; under ?testclock=1 no loop of its own, and a
// page test steps it with window.__velia.advance(seconds). The wall-clock loop caps a frame at 0.25 s, so a loaded machine
// (5 fps) loses sim time against the test's waits; on the test clock every frame is a fixed step of test time, the frame's
// GPU work settles before the next one, and a slow machine only takes longer in wall time, never less in sim time.
//   const d = createFrameDriver({ test: flags.testclock === true, settle: () => graph.settle() });
//   d.now()                       the frame's time, ms: performance.now(), or the test clock (which moves only in advance)
//   d.schedule(tick)              the next frame: requestAnimationFrame(tick), or held for advance()
//   await d.advance(s)            test clock only: s seconds in frames of STEP_S (the last one the rest), each one tick(NaN)
//                                 (NaN: no display time stamp, so the phone's limiter draws it), then settle(); resolves
//                                 { frames, seconds, now }. Calls queue: one advance at a time. It stops early, short of s,
//                                 when the tick schedules no next frame (the loop's end).
// STEP_S is 1/30 s: the sim clock runs at most 10 steps of 1/120 s a frame (engine/clock.js), so at Sail's game speed 2 a
// frame of 1/30 s is 8 steps and loses nothing; a longer step would drop sim time the way a slow display does.
export const STEP_S = 1 / 30;

export function createFrameDriver({ test = false, settle, raf = (f) => requestAnimationFrame(f), clock = () => performance.now() }) {
  let t = clock(), held = null, queue = Promise.resolve();
  const run = async (seconds) => {
    if (!(seconds >= 0)) throw new Error(`advance(${seconds}): seconds ≥ 0`);
    const step = STEP_S * 1000;
    let left = seconds * 1000, frames = 0;
    while (left > 1e-6 && held) {
      const dt = Math.min(step, left), tick = held;
      held = null; t += dt; left -= dt; frames++;
      tick(NaN);
      await settle();
    }
    return { frames, seconds: +(seconds - left / 1000).toFixed(6), now: t };
  };
  return {
    test,
    now: () => (test ? t : clock()),
    schedule(tick) { if (test) held = tick; else raf(tick); },
    advance(seconds) {
      if (!test) return Promise.reject(new Error('advance() needs ?testclock=1'));
      const p = queue.then(() => run(seconds));
      queue = p.catch(() => {});
      return p;
    },
  };
}
