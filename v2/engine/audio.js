// The page's sound (M5e: the thunder; v1's sloop sound stays v1's). Web Audio starts only in a user gesture, so the
// context is made on the first pointer or key and resumed; `ready` resolves then with { ctx, master }. A headless page
// never makes one (captures are silent and deterministic). No file is played here: the thunder is synthesised
// (src/weather/stormAudio.js).
//   const audio = createAudio({ live: !P.headless });   audio.ready.then(({ ctx, master }) => …)   audio.gain = 0.6
//
// iPhone (fix/v2-ios-audio, v1's rule in src/audio.js): Safari on iOS lets a context run only from a touchend, a pointerup, a
// click or a key, never from the touchstart or pointerdown that makes it, so the context made on the first touch stays
// suspended until one of those (UNLOCKERS) resumes it; every one re-tries until it runs, and an 'interrupted' context (a call,
// Siri) resumes. The same taps unlock the music's media elements (v2/audio/elementPool.js: iOS lets an element play outside a
// gesture only once it has played inside one) and ask iOS for the 'playback' session, so the silent switch does not mute the
// game (playbackSession).
import { GESTURES, UNLOCKERS, playbackSession } from '../../src/audio.js';
import { setElementPool } from '../../src/audioFormat.js';
import { createElementPool } from '../audio/elementPool.js';
import { audioDoor } from './audioDoor.js';

//
// The first gesture is never lost (fix/marina-music): the page's front door (engine/audioDoor.js, opened by start.js) hears the
// gestures made while the engine loads (a key or a tap on the loading card, a mode picked before the world is in) and makes the
// context inside the first one; this adopts it and starts at once. And where the browser already lets this page play
// (navigator.userActivation.hasBeenActive: a gesture earlier in this document, or Chrome's carry-over across the page's own
// reload, the birthplace's ?birth= reload or Cruise's and Regatta's level reload), it starts at once with no gesture at all.
// Safari and Firefox keep no activation across a reload: there the first key, click or tap anywhere starts it (the browser's rule).
// target: where the gestures are heard (the window); Ctx: the AudioContext class; pool: the music's media elements (null: none);
// door: the page's front door (null: none); nav: navigator (userActivation)
export function createAudio({ live = true, gain = 0.8, target = globalThis, Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext, pool = undefined, door = audioDoor(), nav = globalThis.navigator, doc = globalThis.document } = {}) {
  const inView = () => !doc || doc.visibilityState !== 'hidden';
  let ctx = null, master = null, resolve = null;
  // The lake falls quiet as soon as Launch covers the scene. The wind bus
  // returns with the pilot's ear. Music, thunder and aircraft stay on master.
  let lake = null, wind = null, covered = false, away = false;
  const listeners = new Set();
  function setFlight(flying, covering) {
    const next = !!(flying || covering);
    if (covered !== !!covering) {
      covered = !!covering;
      if (wind) wind.gain.setTargetAtTime(covered ? 0 : 1, ctx.currentTime, 0.03);
    }
    if (away === next) return;
    away = next;
    if (lake) lake.gain.setTargetAtTime(away ? 0 : 1, ctx.currentTime, 0.03);
    for (const fn of listeners) fn(away);
  }
  const ready = new Promise((r) => { resolve = r; });
  const state = { started: false, state: 'none', early: null };
  const met = live && door ? door.adopt() : null;   // the door's context and elements (made in a gesture during the load)
  const elements = live ? (pool === undefined ? (met?.pool ?? (typeof globalThis.Audio === 'function' ? createElementPool() : null)) : pool) : null;
  if (elements) setElementPool(elements);
  const canResume = () => ctx && ctx.state !== 'running' && ctx.state !== 'closed';
  function unlock() {
    if (!live) return;
    playbackSession();
    elements?.bless?.();
    if (!ctx) { start(); return; }
    if (canResume()) ctx.resume().catch(() => {});
  }
  // refactor round 3 B6a: the context made early (prepare(), after the first frame, off any gesture: suspended) and handed over in the
  // first gesture, which only resumes it; `ctx`, `ready` and the gesture's path stay as before. new AudioContext took 101 ms of the
  // 167 ms ENTER frame in headless Chrome. No prepare(): made in the gesture as before
  let pre = live && met?.ctx && met.ctx.state !== 'closed' ? met.ctx : null;
  function prepare() {
    if (!live || ctx || pre || typeof Ctx !== 'function') return;
    try {
      if (globalThis.navigator?.audioSession) playbackSession();   // iOS: the playback session before the context exists (the silent-element fallback needs the gesture: start())
      pre = new Ctx();
    } catch { pre = null; }
  }
  function start() {
    if (!live || typeof Ctx !== 'function') return;
    if (ctx) { if (canResume()) ctx.resume().catch(() => {}); return; }
    try {
      playbackSession();   // iOS: before the context exists
      ctx = pre ?? new Ctx(); pre = null;
      master = new GainNode(ctx, { gain });
      master.connect(ctx.destination);
      lake = new GainNode(ctx, { gain: away ? 0 : 1 }); lake.connect(master);
      wind = new GainNode(ctx, { gain: covered ? 0 : 1 }); wind.connect(master);
      state.started = true; state.state = ctx.state;
      // a context the browser or the system holds while the page is in view (iOS's 'interrupted', a 'suspended' the page did not ask
      // for: an output device change) is resumed at once where the browser lets it, else by the next key, click or tap (unlock); the
      // page's own suspend comes only with the page hidden (bedsLive.js), and stays
      ctx.addEventListener?.('statechange', () => { state.state = ctx.state; if (ctx.state === 'interrupted' || (ctx.state === 'suspended' && inView())) ctx.resume().catch(() => {}); });
      const done = () => { state.state = ctx.state; resolve({ ctx, master, lake, wind }); };
      if (ctx.state === 'running') done(); else ctx.resume().then(done, done);
    } catch { ctx = null; master = null; }
  }
  if (live && typeof target?.addEventListener === 'function') {
    // the capture phase (v1's startOnFirstGesture): the home card's ENTER, which stops its event, starts the sound too
    const opts = { passive: true, capture: true };
    for (const k of GESTURES) target.addEventListener(k, start, opts);
    for (const k of UNLOCKERS) target.addEventListener(k, unlock, opts);
  }
  // the gesture came before this existed (the door heard it), or the browser lets this page play already: start now
  const allowed = () => { try { return !!nav?.userActivation?.hasBeenActive; } catch { return false; } };
  function tryStart() {
    if (!live || ctx) return !!ctx;
    const why = met?.heard > 0 ? 'door' : allowed() ? 'activation' : null;
    if (!why) return false;
    state.early = why;
    start();
    return !!ctx;
  }
  tryStart();
  return {
    ready, state, setFlight,
    get away() { return away; },
    onAway(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get ctx() { return ctx; }, get master() { return master; },
    get running() { return !!ctx && ctx.state === 'running'; },
    get pool() { return elements; },
    set gain(g) { if (master) master.gain.value = g; },
    start, unlock, prepare, tryStart,
  };
}
