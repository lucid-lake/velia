import { smooth } from '../../../src/sim/core/math.js';

// A visual proxy for low pressure over a loaded wing. Rain lowers the
// threshold. A gust or shallow course correction alone should leave no trace.
export function vaporTarget(bank, load = 1, weather) {
  const wet = weather?.on > 0.5 ? Math.min(1, Math.max(0, weather.rain ?? 0)) : 0;
  const turn = smooth(28 - 9 * wet, 41 - 6 * wet, Math.abs(bank) * 180 / Math.PI);
  const pull = smooth(1.38 - 0.15 * wet, 1.85 - 0.2 * wet, load);
  return Math.max(turn * smooth(0.65, 1.05, load), pull) * (0.72 + 0.28 * wet);
}

const WIND_S = 8, GUST_SHARE = 0.3;

// One emitter per aircraft. The returned sample is borrowed for this
// frame only. The renderer attaches the tips of the interpolated wing.
export function createVapor() {
  const sample = { strength: 0, s: 0, dir: [0, 0], drift: [0, 0], tips: new Float64Array(6) };
  let wx = null, wz = 0;
  return {
    get strength() { return sample.strength; },
    reset() {
      sample.s = sample.strength = 0;
      wx = null;
    },
    step(dt, craft, speed, wind, load, weather, enabled) {
      if (wx === null) { wx = wind.wx; wz = wind.wz; }
      const k = 1 - Math.exp(-dt / WIND_S);
      wx += (wind.wx - wx) * k;
      wz += (wind.wz - wz) * k;
      if (!enabled) { sample.strength = 0; return null; }
      const target = vaporTarget(craft.bank, load, weather);
      const tau = target > sample.strength ? 0.24 : 0.38;
      sample.strength += (target - sample.strength) * (1 - Math.exp(-dt / tau));
      if (sample.strength < 0.035) return null;
      sample.s += speed * dt;
      const vh = Math.hypot(craft.v.x, craft.v.z) || 1;
      sample.dir[0] = craft.v.x / vh;
      sample.dir[1] = craft.v.z / vh;
      sample.drift[0] = wx + GUST_SHARE * (wind.wx - wx);
      sample.drift[1] = wz + GUST_SHARE * (wind.wz - wz);
      return sample;
    },
  };
}
