// The sound's files wait for the player (feat/audio-defer): no audio file is fetched before the first key, click or tap, unless the
// browser already lets this page play (a gesture earlier in this document, or Chrome's carry-over across a reload); then, in order,
// the boat's files, the controls' and the lake's lap (the first second's sound), the music's piece once those are in, and the rain,
// the dawn chorus and the loons only on first use. A stand-in Web Audio (node has none) records the fetches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../engine/audio.js';
import { createRecorded } from '../audio/recorded.js';
import { createBedsLive } from '../audio/bedsLive.js';
import { createMusic } from '../audio/music.js';

const param = () => ({ value: 0, setTargetAtTime() {}, cancelAndHoldAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setValueCurveAtTime() {} });
const node = (x = {}) => ({ connect(n) { return n; }, disconnect() {}, ...x });
const fb = (ch, n, sr) => { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { duration: n / sr, length: n, sampleRate: sr, numberOfChannels: ch, getChannelData: (c) => d[c] }; };
let active = false;
function page({ hasBeenActive = false } = {}) {
  const win = new EventTarget();
  class Ctx {
    constructor() {
      Object.assign(this, { sampleRate: 8000, currentTime: 0, destination: node(), state: 'suspended',
        createGain: () => node({ gain: param() }), createBiquadFilter: () => node({ frequency: param(), Q: param(), gain: param() }),
        createBufferSource: () => node({ playbackRate: param(), start() {}, stop() {} }), createOscillator: () => node({ frequency: param(), start() {}, stop() {}, setPeriodicWave() {} }),
        createStereoPanner: () => node({ pan: param() }), createChannelSplitter: () => node(), createChannelMerger: () => node(),
        createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
        createWaveShaper: () => node(), createPeriodicWave: () => ({}), createBuffer: fb, decodeAudioData: async () => fb(1, 8000, 8000) });
    }
    addEventListener() {}
    resume() { if (!active && !hasBeenActive) return Promise.reject(new Error('not allowed')); this.state = 'running'; return Promise.resolve(); }
  }
  const G = globalThis;
  G.GainNode = function (c, o = {}) { const g = node({ gain: param() }); g.gain.value = o.gain ?? 1; return g; };
  G.BiquadFilterNode = function () { return node({ frequency: param(), Q: param(), gain: param() }); };
  G.AudioBufferSourceNode = function (c, o = {}) { return node({ playbackRate: param(), buffer: o.buffer, start() {}, stop() {} }); };
  G.OscillatorNode = function () { return node({ frequency: param(), start() {}, stop() {} }); };
  G.AudioBuffer = function (o) { return fb(o.numberOfChannels ?? 1, o.length, o.sampleRate); };
  const seen = [];
  const fetchFn = async (u) => { seen.push(u); return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(1000) }; };
  const tap = () => { for (const k of ['pointerdown', 'pointerup', 'click']) { active = k !== 'pointerdown'; win.dispatchEvent(new Event(k)); active = false; } };
  const audio = createAudio({ live: true, target: win, Ctx, pool: null, door: null, nav: { userActivation: { hasBeenActive } }, doc: null });
  return { audio, seen, fetchFn, tap };
}
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const FIRST = ['audio/boat/hull_chuckle.opus', 'audio/boat/hull_rush.opus', 'audio/boat/sail_flutter.opus', 'audio/sfx/winch_click.opus', 'audio/lake_lap.opus'];
const LAZY = ['audio/rain_water.opus', 'audio/birds_dawn.opus', 'audio/loon.opus'];

test('no audio file before the first gesture (prepare() included); the gesture fetches the boat\'s, the controls\' and the lap first', async () => {
  const P = page();
  const beds = createBedsLive({ audio: P.audio, fetchFn: P.fetchFn, doc: null });
  P.audio.prepare();
  await flush();
  assert.deepEqual(P.seen, [], 'nothing fetched before a gesture');
  let firstIn = false; beds.firstIn.then(() => { firstIn = true; });
  P.tap();
  await flush();
  for (const f of FIRST) assert.ok(P.seen.includes(f), `${f} after the gesture`);
  for (const f of LAZY) assert.ok(!P.seen.includes(f), `${f} waits for its first use`);
  assert.ok(firstIn, 'the beds\' first files in: the music may follow');
});

test('a page the browser already lets play (a gesture earlier, a reload\'s carry-over) loads at once, with no gesture', async () => {
  const P = page({ hasBeenActive: true });
  createBedsLive({ audio: P.audio, fetchFn: P.fetchFn, doc: null });
  await flush();
  assert.equal(P.audio.state.early, 'activation');
  for (const f of FIRST) assert.ok(P.seen.includes(f), `${f} at once`);
});

test('the music\'s piece waits for after() (the beds\' first files), then fetches', async () => {
  const P = page({ hasBeenActive: true });
  let open; const gate = new Promise((r) => { open = r; });
  const m = createMusic({ audio: P.audio, base: '/audio/', stream: false, fetchFn: P.fetchFn, pick: 'time', after: () => gate });
  await flush();
  m.update(0, { hour: 10, windSpeed: 3 }); m.arrive();
  await flush();
  assert.ok(!P.seen.some((u) => u.includes('/music/')), `no piece before the beds are in (${P.seen.join(', ')})`);
  open();
  await flush();
  assert.ok(P.seen.some((u) => u.includes('/music/')), 'the piece fetched once they are');
});

test('flight cover mutes the lake immediately, even before audio unlock, keeping the shared wind for flight', async () => {
  const { audio, tap, fetchFn } = page();
  const events = [];
  const off = audio.onAway(away => events.push(away));
  const beds = createBedsLive({ audio, fetchFn, doc: null });
  let deck;
  beds.attach(({ effects }) => { deck = effects; });
  audio.setFlight(false, true);
  tap();
  const { master, lake, wind } = await audio.ready;
  assert.deepEqual([lake.gain.value, wind.gain.value, deck.gain.value], [0, 0, 0]);
  const changes = [];
  for (const [key, g] of Object.entries({ lake, wind, deck, master })) {
    g.gain.setTargetAtTime = value => changes.push([key, value]);
  }
  audio.setFlight(true, true);
  audio.setFlight(true, false);
  audio.setFlight(true, false);
  assert.deepEqual(changes, [['wind', 1]], 'only the wind returns in flight');
  audio.setFlight(false, false);
  assert.deepEqual(changes.slice(1), [['lake', 1], ['deck', 1]]);
  changes.length = 0;
  audio.setFlight(false, true);
  audio.setFlight(false, false);
  assert.deepEqual(changes, [['wind', 0], ['lake', 0], ['deck', 0], ['wind', 1], ['lake', 1], ['deck', 1]], 'cancel restores sailing');
  assert.deepEqual(events, [true, false, true, false]);
  off();
  audio.setFlight(false, true);
  assert.equal(events.length, 4);
});

test('the shore fades during a paused load and flight no longer mixes deck recordings', async () => {
  const { audio, tap, fetchFn } = page();
  tap();
  const { ctx, master } = await audio.ready;
  const rec = createRecorded(ctx, { effects: master, ambience: master, fetchFn });
  await rec.ready;
  const lap = await rec.loop('lake_lap'), targets = [];
  lap.gain.gain.setTargetAtTime = (level, at, tau) => targets.push([level, tau]);
  const mix = { gains: { lap: 0.5 }, hz: { lap: 800 } };
  rec.update({}, mix);
  rec.fadeShore();
  assert.deepEqual(targets, [[0.5, 0.4], [0, 0.03]]);
  mix.gains.lap = 0;
  const noDeck = { get pull() { throw Error('sampled the sail controls in flight'); } };
  assert.equal(rec.update(noDeck, mix, ctx.currentTime, false), null);
  assert.ok(rec.update({}, mix), 'the deck returns when sailing resumes');
});
