// The sound's front door: the page's first gestures heard from the very first module (start.js), long before the engine reaches
// its sound (v2/engine/audio.js createAudio, seconds into the load). A browser lets Web Audio run only from a user gesture; a key
// or a tap on the loading card used to go unheard, and a mode tapped while the world loaded entered with no gesture after it, so
// the music waited for one more click. The door makes the page's AudioContext inside that first gesture and resumes it there
// (iOS: again in each touchend, pointerup, click or key until it runs), and plays a short silence on the music's media elements
// in the same gesture (v2/audio/elementPool.js: iOS lets an element play later only once it has played inside one). createAudio
// adopts both (adopt()) and the door closes; from then on createAudio's own listeners do the same.
//   openAudioDoor({ live, session })   // start.js, first thing: src/core/features.js audioDoor (off under ?headless: no context, no
//                                      // element; 'playback' on iOS: session true)
//   const d = audioDoor()?.adopt()     // createAudio: { ctx | null, pool | null, heard: a gesture came through the door }
import { createElementPool } from '../audio/elementPool.js';

// the same lists as src/audio.js GESTURES and UNLOCKERS (v2/tests/audio-door.test.mjs keeps them equal; that module is too big for
// the gate's chunk)
export const DOOR_GESTURES = Object.freeze(['keydown', 'pointerdown', 'mousedown', 'touchstart']);
export const DOOR_UNLOCKERS = Object.freeze(['touchend', 'pointerup', 'click', 'keydown']);

let door = null;
export const audioDoor = () => door;

// target: where the gestures are heard; Ctx: the AudioContext class; makePool: the music's media elements (null: none)
export function openAudioDoor({ live = true, session = false, target = globalThis, Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext, nav = globalThis.navigator,
  makePool = () => (typeof globalThis.Audio === 'function' ? createElementPool() : null) } = {}) {
  if (door) return door;
  let ctx = null, pool = null, heard = 0, open = !!live && typeof target?.addEventListener === 'function';
  const kinds = [...new Set([...DOOR_GESTURES, ...DOOR_UNLOCKERS])];
  function hear() {
    if (!open) return;
    heard++;
    try {
      if (!ctx && typeof Ctx === 'function') {
        // iOS: the playback session before the context exists, so the silent switch does not mute the game (src/audio.js playbackSession)
        try { if (session && nav?.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback'; } catch { /* older iOS: createAudio's gesture path */ }
        ctx = new Ctx();
      }
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
    } catch { ctx = null; }
    try { pool ??= makePool(); pool?.bless?.(); } catch { pool = null; }
  }
  const opts = { passive: true, capture: true };
  if (open) for (const k of kinds) target.addEventListener(k, hear, opts);
  door = {
    get heard() { return heard; }, get ctx() { return ctx; }, get open() { return open; },
    // createAudio takes the context and the elements; the door stops listening
    adopt() {
      const got = { ctx, pool, heard };
      if (open) { open = false; for (const k of kinds) target.removeEventListener?.(k, hear, opts); }
      return got;
    },
  };
  return door;
}
// tests: forget the page's door
export function resetAudioDoor() { if (door?.open) door.adopt(); door = null; }
