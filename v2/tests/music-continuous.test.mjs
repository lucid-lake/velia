// The music is continuous (fix/marina-music): in Sail on Shuffle the next piece starts 5 s before the one playing ends, inside its
// 6 s fade-out (v2/audio/shuffle.js follow), and the first piece starts when Sail begins; Cruise's playlist (v2/audio/playlist.js)
// does the same. Over 10 simulated minutes (music.pace cuts each piece at 40 s, so a dozen hand-overs) the music bus is never
// silent for more than 1 s (main, with its lake-only gaps: 44.3 s in Sail, 15.4 s in Cruise).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMusic } from '../audio/music.js';

// a stand-in Web Audio whose gains remember their envelope (set, linear ramp) and whose sources start and stop on the audio clock
function fakeAudio() {
  const sources = [];
  const timers = [];
  const param = (v = 0) => ({ value: v, ev: [[0, v]],
    at(t) { let p = this.ev[0]; for (const e of this.ev) { if (e[0] > t) { if (e[2]) return p[1] + (e[1] - p[1]) * (t - p[0]) / Math.max(1e-9, e[0] - p[0]); return p[1]; } p = e; } return p[1]; },
    setValueAtTime(x, t) { this.ev.push([t, x]); this.value = x; }, linearRampToValueAtTime(x, t) { this.ev.push([t, x, true]); }, setTargetAtTime(x, t) { this.ev.push([t, x]); this.value = x; },
    cancelScheduledValues(t) { this.ev = this.ev.filter((e) => e[0] < t); } });
  const ctx = { currentTime: 0, state: 'running', sampleRate: 48000, destination: {}, decodeAudioData: async () => ({ duration: 150, numberOfChannels: 2, length: 150 * 48000, sampleRate: 48000 }) };
  class Node { constructor(c, o = {}) { this.context = c; Object.assign(this, o); this.out = []; } connect(n) { this.out.push(n); return n; } disconnect() {} }
  globalThis.GainNode = class extends Node { constructor(c, o = {}) { super(c); this.gain = param(o.gain ?? 1); } };
  globalThis.AudioBufferSourceNode = class extends Node { constructor(c, o) { super(c, o); this.startAt = null; this.stopAt = null; sources.push(this); } start(when) { this.startAt = when ?? ctx.currentTime; } stop(when) { this.stopAt = when; } };
  globalThis.OscillatorNode = class extends Node { start() {} stop() {} };
  globalThis.BiquadFilterNode = class extends Node { constructor(c, o) { super(c, o); this.frequency = param(350); } };
  const master = new GainNode(ctx, { gain: 0.8 });
  let resolve; const ready = new Promise((r) => { resolve = r; });
  const audio = { ready, start() {}, open: () => resolve({ ctx, master }) };
  const fetchFn = async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) });
  const setTimer = (f, ms) => { const t = { f, at: ctx.currentTime + ms / 1000 }; timers.push(t); return t; };
  const advance = (t) => {
    ctx.currentTime = t;
    for (const s of sources) { const endAt = s.stopAt ?? (s.startAt != null ? s.startAt + (s.buffer?.duration ?? Infinity) : null); if (!s.ended && endAt != null && endAt <= t) { s.ended = true; s.onended?.(); } }   // a buffer ends by itself too
    for (const x of timers.filter((q) => !q.done && q.at <= t)) { x.done = true; x.f(); }
  };
  // a piece's level now: its gain node's envelope (and Cruise's own out gain), while it has started and not stopped
  const level = (t) => Math.max(0, ...sources.filter((s) => s.startAt != null && s.startAt <= t && !s.ended).map((s) => s.out.reduce((a, g) => a * (g.gain?.at(t) ?? 1), 1)));
  return { ctx, audio, fetchFn, setTimer, advance, level };
}
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };

// the longest stretch (s) with no piece above −40 dB of its level, from the first piece's start to `secs`
async function longestSilence(F, m, secs, { step = 0.1 } = {}) {
  let worst = 0, run = 0, began = false;
  for (let t = 0; t <= secs; t += step) {
    F.advance(t); m.update(t * 2, { hour: 13, windSpeed: 2 }); await settle();
    const on = F.level(t) > 0.009;
    if (on) began = true;
    if (!began) continue;
    run = on ? 0 : run + step; worst = Math.max(worst, run);
  }
  return { worst, began };
}
const memStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('Sail on Shuffle: the first piece at once, then 10 minutes with the music never silent for more than 1 s', async () => {
  const F = fakeAudio();
  const m = createMusic({ audio: F.audio, seed: 1, musicSeed: 5, base: '/audio/', stream: false, fetchFn: F.fetchFn, pickStore: memStore(), setTimer: F.setTimer });
  m.pace({ pieceS: 40 });
  F.audio.open(); await settle();
  m.update(0, { hour: 13, windSpeed: 2 }); m.arrive(); await settle();
  assert.equal(m.core.shuffle.cues.length, 1, 'Sail\'s entry: a piece at once');
  const { worst, began } = await longestSilence(F, m, 600);
  assert.ok(began, 'the music started');
  assert.ok(worst <= 1, `never silent for more than 1 s (longest ${worst.toFixed(1)} s)`);
  assert.ok(m.core.shuffle.cues.length >= 14, `pieces handed over (${m.core.shuffle.cues.length})`);
});

test('Cruise: 10 minutes of its playlist with the music never silent for more than 1 s', async () => {
  const F = fakeAudio();
  const m = createMusic({ audio: F.audio, seed: 4, musicSeed: 4, base: '/audio/', stream: false, fetchFn: F.fetchFn, pickStore: memStore(), setTimer: F.setTimer });
  F.audio.open(); await settle();
  m.update(0, { hour: 13 }); m.setMode('cruise'); await settle();
  const { worst, began } = await longestSilence(F, m, 600);
  assert.ok(began);
  assert.ok(worst <= 1, `never silent for more than 1 s (longest ${worst.toFixed(1)} s)`);
  assert.ok(m.playlist.stats().played.length >= 4, `pieces (${m.playlist.stats().played.length})`);
});
