// The sound starts on the earliest gesture the browser allows (fix/marina-music): a key or tap made while the engine loads (the
// loading card, a mode picked before the world is in) is heard by the front door (engine/audioDoor.js, opened in start.js) and the
// page's context is made and resumed inside it; createAudio adopts it and starts at once, with no second click. Where the browser
// already lets the page play (navigator.userActivation.hasBeenActive: Chrome keeps it across the page's own reload, the
// birthplace's and Cruise's level reloads), createAudio starts with no gesture at all. With neither, nothing starts before a
// gesture (the browser's rule), and every later key, click or tap resumes a suspended context.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../engine/audio.js';
import { openAudioDoor, audioDoor, resetAudioDoor, DOOR_GESTURES, DOOR_UNLOCKERS } from '../engine/audioDoor.js';
import { GESTURES, UNLOCKERS } from '../../src/audio.js';
import { createFeatures } from '../../src/core/features.js';

// a browser's autoplay rule: a context runs only when made or resumed inside a gesture (transient activation), or once the page
// has sticky activation (Chrome); iosLike: only touchend, pointerup, click or a key activate (Safari on iOS)
function browser({ sticky = false, iosLike = false } = {}) {
  const win = new EventTarget();
  const nav = { userActivation: { hasBeenActive: sticky, isActive: false } };
  const made = [];
  let active = false;
  const ACT = iosLike ? new Set(['touchend', 'pointerup', 'click', 'keydown']) : new Set(['keydown', 'pointerdown', 'mousedown', 'touchend', 'pointerup', 'click']);
  const allowed = () => active || nav.userActivation.hasBeenActive;
  class Ctx {
    constructor() { this.state = allowed() && !iosLike ? 'running' : 'suspended'; this.destination = {}; this.listeners = []; made.push(this); this.madeIn = active ? 'gesture' : 'idle'; }
    addEventListener(k, f) { this.listeners.push([k, f]); }
    resume() {
      if (!allowed()) return new Promise(() => {});   // Chrome: pending until a gesture
      this.state = 'running'; return Promise.resolve();
    }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
  }
  const fire = (k) => { active = ACT.has(k); if (active) { nav.userActivation.hasBeenActive = true; nav.userActivation.isActive = true; } win.dispatchEvent(new Event(k)); active = false; nav.userActivation.isActive = false; };
  const tap = (kinds = ['pointerdown', 'mousedown', 'pointerup', 'click']) => { for (const k of kinds) fire(k); };
  return { win, nav, made, Ctx, tap, fire };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const G = globalThis.GainNode;
globalThis.GainNode = class { constructor(ctx, o) { this.gain = { value: o?.gain ?? 1 }; } connect() {} };
afterEach(() => resetAudioDoor());
process.on('exit', () => { globalThis.GainNode = G; });

test('the door listens to the same gestures as the page sound', () => {
  assert.deepEqual([...DOOR_GESTURES], [...GESTURES]);
  assert.deepEqual([...DOOR_UNLOCKERS], [...UNLOCKERS]);
});

test('a tap on the loading card, long before the engine\'s sound exists: the music starts with no second click', async () => {
  const b = browser();
  const pool = { blessed: 0, bless() { this.blessed++; return 4; }, take: () => null, give() {} };
  openAudioDoor({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav, makePool: () => pool });
  b.tap();                                   // the loading card's Sail, while the world loads
  assert.equal(b.made.length, 1, 'the context is made inside that tap');
  assert.equal(b.made[0].madeIn, 'gesture');
  assert.ok(pool.blessed > 0, 'the music\'s media elements unlocked in the same tap');
  // seconds later the engine reaches its sound; the queued entry follows with no gesture
  const audio = createAudio({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav });
  let ready = null; audio.ready.then((r) => { ready = r; });
  await flush();
  assert.equal(audio.ctx, b.made[0], 'the door\'s context adopted, none made twice');
  assert.equal(b.made.length, 1);
  assert.equal(audio.running, true);
  assert.ok(ready && ready.ctx === b.made[0], 'ready resolves with no further gesture (the music and the beds start)');
  assert.equal(audio.pool, pool, 'the door\'s elements are the music\'s');
  assert.equal(audio.state.early, 'door');
  assert.equal(audioDoor().open, false, 'the door closes once adopted');
});

test('the page\'s own reload (a far birthplace, Cruise\'s level): Chrome keeps the activation, the sound starts with no gesture', async () => {
  const b = browser({ sticky: true });       // the new document: hasBeenActive carried from the page that reloaded it
  openAudioDoor({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav, makePool: () => null });
  const audio = createAudio({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav });
  let ready = null; audio.ready.then((r) => { ready = r; });
  await flush();
  assert.equal(b.made.length, 1);
  assert.equal(audio.running, true, 'running with no gesture in this document');
  assert.ok(ready, 'ready resolved: the entry\'s piece plays at once');
  assert.equal(audio.state.early, 'activation');
});

test('no gesture yet and no activation (Safari or Firefox after a reload): nothing starts until the first key, click or tap', async () => {
  const b = browser();
  openAudioDoor({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav, makePool: () => null });
  const audio = createAudio({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav });
  let ready = false; audio.ready.then(() => { ready = true; });
  await flush();
  assert.equal(b.made.length, 0, 'no context before a gesture');
  assert.equal(ready, false);
  b.fire('keydown');                         // a steering key, the first input anywhere
  await flush();
  assert.equal(audio.running, true, 'a key starts it');
  assert.equal(ready, true);
});

test('iOS: the door\'s context made in a touchstart runs from the touchend; a suspended context resumes on any later tap', async () => {
  const b = browser({ iosLike: true });
  openAudioDoor({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav, makePool: () => null });
  b.fire('touchstart');
  assert.equal(b.made.length, 1); assert.equal(b.made[0].state, 'suspended');
  b.fire('touchend');
  assert.equal(b.made[0].state, 'running');
  const audio = createAudio({ live: true, target: b.win, Ctx: b.Ctx, nav: b.nav });
  await flush();
  assert.equal(audio.ctx, b.made[0]); assert.equal(audio.running, true);
  b.made[0].state = 'suspended';             // the system took it (a call, Siri)
  b.fire('touchstart'); b.fire('touchend');
  assert.equal(audio.running, true, 'the next tap resumes it');
});

test('a capture (live: false): the door hears nothing and makes nothing', async () => {
  const b = browser({ sticky: true });
  openAudioDoor({ live: false, target: b.win, Ctx: b.Ctx, nav: b.nav, makePool: () => { throw new Error('no elements in a capture'); } });
  b.tap();
  const audio = createAudio({ live: false, target: b.win, Ctx: b.Ctx, nav: b.nav });
  await flush();
  assert.equal(b.made.length, 0);
  assert.equal(audio.ctx, null);
});

test('the door\'s device row: on, the playback session on iOS, off in a capture', () => {
  const at = (quirks, headless = false) => {
    const f = createFeatures({ profile: { get: () => ({ input: 'touch', form: 'phone', screen: 'compact', tokens: ['compact'], gpu: 1, quirks }), on() {} }, doc: null });
    f.configure({ headless, flags: {} });
    return f.feature('audioDoor').tier;
  };
  assert.equal(at([]), 'on');
  assert.equal(at(['ios-webkit']), 'playback');
  assert.equal(at([], true), 'off');
});
