// A proximity run's chain heard, not read (synthesised in code, on the page's effects bus): each step of the multiplier a short bell
// tone a fourth higher than the last (×2 at 523 Hz up to ×5), and a broken chain a soft falling tone.
//   chainTone(mult) → { f (Hz), to (Hz), dur (s), gain }   pure; mult 0: the break
//   const S = createGliderChainSound({ audio });   S.play(mult)   (audio: engine/audio.js's door; a capture is silent)
export const CHAIN_SOUND = Object.freeze({ gain: 0.5, baseHz: 523.25, stepK: 4 / 3, dur: 0.22, toneGain: 0.18, breakHz: Object.freeze([392, 196]), breakDur: 0.35, breakGain: 0.12 });
const C = CHAIN_SOUND;

export function chainTone(mult) {
  if (!(mult > 1)) return { f: C.breakHz[0], to: C.breakHz[1], dur: C.breakDur, gain: C.breakGain };
  const f = C.baseHz * C.stepK ** (mult - 2);
  return { f, to: f, dur: C.dur, gain: C.toneGain };
}

export function createGliderChainSound({ audio } = {}) {
  let ctx = null, out = null, n = 0;
  audio?.ready?.then(({ ctx: c, master }) => { ctx = c; out = new GainNode(c, { gain: C.gain }); out.connect(master); });
  return {
    get played() { return n; },
    play(mult) {
      if (!ctx || ctx.state === 'closed' || !out) return false;
      const v = chainTone(mult), t = ctx.currentTime + 0.005, g = new GainNode(ctx, { gain: 0 }), o = new OscillatorNode(ctx, { type: 'triangle', frequency: v.f });
      if (v.to !== v.f) o.frequency.exponentialRampToValueAtTime(v.to, t + v.dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v.gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + v.dur + 0.02);
      n++;
      return true;
    },
  };
}
