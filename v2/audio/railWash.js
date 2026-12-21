// Water along the lowered side of the hull. The moving water follows the
// drawn roll. As that rail dips into chop there is a quick surge, followed
// by a slower drain. The bow slap remains a separate sound.
import { clamp, smooth } from '../../src/sim/core/math.js';

const DEG = Math.PI / 180;

// Project the starboard axis onto the listener's right. Looking astern
// reverses the stereo image. Looking straight across the boat centres it.
export function starboardPan(heading, fwd) {
  const d = Math.hypot(fwd[0], fwd[2]);
  return d < 1e-4 ? 0 : clamp((Math.sin(heading) * fwd[0] - Math.cos(heading) * fwd[2]) / d, -1, 1);
}

export function createWashMix() {
  let lastT = null, lastRoll = 0, surge = 0;
  const out = { gain: 0, pan: 0, cutoff: 0, rate: 1 };
  return (input) => {
    const s = input.state ?? {}, t = input.t ?? 0;
    const roll = input.heelDrawn ?? s.heel ?? 0, angle = Math.abs(roll);
    const speed = smooth(0.65, 3.95, s.sog ?? 0);
    const close = 1 - smooth(5, 80, input.camDist ?? 20);
    const heel = smooth(3 * DEG, 24 * DEG, angle);
    const dt = lastT === null ? 0 : t - lastT;
    if (lastT === null || dt < 0 || dt > 0.25) surge = 0;
    else if (dt > 0) {
      const dip = smooth(0.012, 0.21, (angle - lastRoll) / dt);
      surge += (dip - surge) * (1 - Math.exp(-dt / (dip > surge ? 0.065 : 0.33)));
    }
    lastRoll = angle;
    lastT = t;
    const chop = smooth(0.2, 1.65, Math.abs(input.bowRelVel ?? 0));
    // The main hull bus already applies distance, the knockdown has its own mix.
    const detail = close * speed * (1 - smooth(34 * DEG, 51 * DEG, angle));
    out.gain = detail * (0.045 + 0.23 * heel + 0.24 * surge + 0.12 * chop);
    out.pan = 0.63 * Math.tanh(roll / (10 * DEG)) * (input.starboardPan ?? (input.listener ? starboardPan(s.heading ?? 0, input.listener) : 0)) * close;
    out.cutoff = 890 + 2400 * speed + 1950 * surge + 900 * chop;
    out.rate = 0.85 + 0.27 * speed + 0.06 * surge;
    return out;
  };
}

// Reuse an offset of the existing hull recording. No new fetch, decode or
// per-frame node. StereoPannerNode is optional on older Web Audio engines.
export function createRailWash(ctx, buffer, destination) {
  const mix = createWashMix();
  const source = ctx.createBufferSource(), lp = ctx.createBiquadFilter();
  const gain = ctx.createGain(), pan = ctx.createStereoPanner?.();
  source.buffer = buffer;
  source.loop = true;
  lp.type = 'lowpass';
  lp.Q.value = 0.58;
  gain.gain.value = 0;
  source.connect(lp);
  lp.connect(gain);
  gain.connect(pan ?? destination);
  pan?.connect(destination);
  source.start(0, buffer.duration * 0.571);
  let silent = true;
  return (input, at) => {
    const m = mix(input);
    if (silent && m.gain === 0) return;
    silent = m.gain === 0;
    gain.gain.setTargetAtTime(m.gain, at, 0.075);
    pan?.pan.setTargetAtTime(m.pan, at, 0.14);
    lp.frequency.setTargetAtTime(m.cutoff, at, 0.10);
    source.playbackRate.setTargetAtTime(m.rate, at, 0.28);
  };
}
