// The glider crash's voices, synthesised in code (no new file), on the page's effects bus: the wind's cut is the beds' own
// (audio/gliderMix.js cut); these are the contact. Trees: three to five branch cracks (band-passed noise, 2–5 kHz, 30 ms each) over
// 0.3 s and the sail's thump (70 Hz). The ground and rock: a thud (60 Hz) and a 0.4 s gravel scrape. The water: the splash, loud.
//   crashPlan(kind, seed) → [{ at (s), type: 'crack' | 'thump' | 'thud' | 'scrape' | 'splash', f (Hz), dur (s), gain }]   pure
//   const S = createGliderCrashSound({ audio, seed });   S.play(kind, speed = 20)   (audio: engine/audio.js's door; a capture is silent)
import { mulberry32 } from '../../src/sim/core/rng.js';

export const CRASH_SOUND = Object.freeze({ gain: 0.9, crack: Object.freeze({ n: [3, 5], over: 0.3, f: [2000, 5000], dur: 0.03, gain: 0.32 }),
  thump: Object.freeze({ f: 70, dur: 0.3, gain: 0.08 }), thud: Object.freeze({ f: 60, dur: 0.35, gain: 0.3 }), scrape: Object.freeze({ dur: 0.4, f: 1800, gain: 0.12 }),
  splash: Object.freeze({ dur: 0.9, gain: 0.6 }) });
const C = CRASH_SOUND;

export function crashPlan(kind, seed = 1) {
  const r = mulberry32((seed * 2654435761) >>> 0), out = [];
  if (kind === 'trees') {
    const n = C.crack.n[0] + Math.floor(r() * (C.crack.n[1] - C.crack.n[0] + 1));
    for (let i = 0; i < n; i++) out.push({ at: (C.crack.over * i) / Math.max(1, n - 1) * (0.8 + 0.2 * r()), type: 'crack', f: C.crack.f[0] + (C.crack.f[1] - C.crack.f[0]) * r(), dur: C.crack.dur, gain: C.crack.gain * (0.7 + 0.3 * r()) });
    out.push({ at: 0, type: 'thump', f: C.thump.f, dur: C.thump.dur, gain: C.thump.gain });
  } else if (kind === 'water') out.push({ at: 0, type: 'splash', f: 3200, dur: C.splash.dur, gain: C.splash.gain });
  else { out.push({ at: 0, type: 'thud', f: C.thud.f, dur: C.thud.dur, gain: C.thud.gain }); out.push({ at: 0.02, type: 'scrape', f: C.scrape.f, dur: C.scrape.dur, gain: C.scrape.gain }); }
  return out.sort((a, b) => a.at - b.at);
}

const noiseCache = new WeakMap();
function noise(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.round(ctx.sampleRate), ctx.sampleRate);
    const d = b.getChannelData(0), r = mulberry32(4421);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}
// one planned voice into out at when
function voice(ctx, out, v, when) {
  const g = new GainNode(ctx, { gain: 0 });
  g.connect(out);
  const t = when + v.at;
  if (v.type === 'thump' || v.type === 'thud') {
    const o = new OscillatorNode(ctx, { type: 'sine', frequency: v.f * 1.6 });
    o.frequency.setValueAtTime(v.f * 1.6, t); o.frequency.exponentialRampToValueAtTime(v.f * 0.6, t + v.dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v.gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);
    o.connect(g); o.start(t); o.stop(t + v.dur + 0.02);
    return;
  }
  const src = new AudioBufferSourceNode(ctx, { buffer: noise(ctx), loop: true });
  const f = new BiquadFilterNode(ctx, { type: v.type === 'splash' ? 'lowpass' : 'bandpass', frequency: v.f, Q: v.type === 'crack' ? 1.4 : 0.8 });
  if (v.type === 'splash') { f.frequency.setValueAtTime(v.f, t); f.frequency.exponentialRampToValueAtTime(600, t + v.dur * 0.7); }
  g.gain.setValueAtTime(0, t);
  if (v.type === 'crack') { g.gain.linearRampToValueAtTime(v.gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + v.dur); }
  else if (v.type === 'scrape') { g.gain.linearRampToValueAtTime(v.gain, t + 0.04); g.gain.linearRampToValueAtTime(v.gain * 0.5, t + v.dur * 0.6); g.gain.linearRampToValueAtTime(0, t + v.dur); }
  else { g.gain.linearRampToValueAtTime(v.gain, t + 0.012); g.gain.linearRampToValueAtTime(v.gain * 0.3, t + v.dur * 0.35); g.gain.linearRampToValueAtTime(0, t + v.dur); }
  src.connect(f).connect(g); src.start(t); src.stop(t + v.dur + 0.05);
}

export function createGliderCrashSound({ audio, seed = 1 } = {}) {
  let ctx = null, out = null, n = 0;
  audio?.ready?.then(({ ctx: c, master }) => { ctx = c; out = new GainNode(c, { gain: C.gain }); out.connect(master); });
  return {
    get played() { return n; },
    play(kind, speed = 20) {
      if (!ctx || ctx.state === 'closed' || !out) return false;
      const when = ctx.currentTime + 0.005;
      // Reserve full gain for hard strikes. Scale this hit alone so a retry cannot change the last tail.
      const level = 0.4 + 0.6 * Math.min(1, speed / 20);
      for (const v of crashPlan(kind, seed + n)) voice(ctx, out, { ...v, gain: level * v.gain }, when);
      n++;
      return true;
    },
  };
}
