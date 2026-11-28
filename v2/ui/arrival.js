// The short arrival (owner, 2026-11-27: it replaced the cinematic intro's letterbox, lens look and staged HUD). On the first entry
// into Sail or Cruise from the home card, once a page load, the camera eases from a slightly wider view of the start (a little
// further back and higher) into the Boat view over ARRIVAL.durS with a gentle ease. Nothing else changes: the HUD and the cockpit
// are up from the first frame and the controls work at once (a first throttle touch at the marina casts off during it).
// Any key, click, touch or wheel ends it at once: the camera snaps to the Boat view, no ease out. Reduce Motion skips it; a capture,
// ?headless=1 and an automated browser skip it unless ?arrival=1 (src/core/features.js 'arrival').
//   const a = createArrival({ enabled, reduced: () => bool });
//   a.start(mode)                → true if it plays (the first Sail or Cruise only; a first Regatta spends it)
//   a.step(dt)                   each frame (wall seconds)
//   a.camera(c, centre)          the view's pose → the arrival's ({ pos, target, ... }; centre [x, y, z]: the boat)
//   a.end()                      ends it now (an input; the page's own listeners call it)
//   a.playing, a.state
const smootherstep = (x) => x * x * x * (x * (6 * x - 15) + 10);   // quintic: no speed at either end

export const ARRIVAL = Object.freeze({
  durS: 2.6,     // the ease into the Boat view (2-3 s asked)
  back: 0.6,     // the start's eye this share of its distance further back from her
  upM: 2.2,      // and this many metres higher
});

// the arrival's weight at t s: 1 at the start, eased to 0 at durS
export const arrivalK = (t, dur = ARRIVAL.durS) => 1 - smootherstep(Math.min(1, Math.max(0, t / dur)));

// the pose c with its eye moved k of the way out to the wider start: back along the line from the boat's centre (level), and up;
// the aim and the lens are the view's own. A fresh pose (c untouched)
export function arrivalPose(c, centre, k, A = ARRIVAL) {
  if (!c || !centre || !(k > 0)) return c;
  const dx = c.pos[0] - centre[0], dz = c.pos[2] - centre[2];
  return { ...c, pos: [c.pos[0] + dx * A.back * k, c.pos[1] + A.upM * k, c.pos[2] + dz * A.back * k] };
}

export function createArrival({ enabled = false, reduced = () => false, win = globalThis } = {}) {
  let phase = enabled ? 'idle' : 'off', t = 0, mode = null, endedBy = null, off = null;
  const end = (why = 'input') => {
    if (phase !== 'playing') return false;
    phase = 'done'; endedBy = why; off?.(); off = null;
    return true;
  };
  const listen = () => {
    if (!win?.addEventListener) return;
    const ac = new AbortController(), o = { capture: true, passive: true, signal: ac.signal };
    const on = () => { end('input'); };   // the input still reaches the game
    for (const k of ['keydown', 'pointerdown', 'touchstart', 'wheel']) win.addEventListener(k, on, o);
    off = () => ac.abort();
  };
  return {
    get enabled() { return phase !== 'off'; },
    get playing() { return phase === 'playing'; },
    get k() { return phase === 'playing' ? arrivalK(t) : 0; },
    get state() { return { phase, t: +t.toFixed(3), mode, k: phase === 'playing' ? +arrivalK(t).toFixed(4) : 0, endedBy }; },
    start(m) {
      if (phase !== 'idle') return false;
      if (m !== 'sail' && m !== 'cruise') { if (m) phase = 'done'; return false; }   // a first Regatta spends it: a later Sail is a mode switch
      mode = m;
      if (reduced()) { phase = 'done'; endedBy = 'reduced'; return false; }
      phase = 'playing'; t = 0; endedBy = null; listen();
      return true;
    },
    step(dt) {
      if (phase !== 'playing') return;
      t += Math.min(Math.max(dt, 0), 0.1);
      if (t >= ARRIVAL.durS) end('time');
    },
    camera(c, centre) { return phase === 'playing' ? arrivalPose(c, centre, arrivalK(t)) : c; },
    end,
    dispose() { off?.(); off = null; },
  };
}
