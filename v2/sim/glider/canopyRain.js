// Water held on a sailplane's canopy. One clock and one rain field with
// the world streaks. In aircraft coordinates +z points aft and +x right.
// A camera cut changes neither the apparent wind nor the wet glass.
import { RAIN } from '../storm.js';

export function createCanopyRain() {
  const out = { wet: 0, flux: 0, side: 0, aft: 0, phase: 0 };
  let previous = null;
  function clear() {
    previous = null;
    out.wet = out.flux = out.side = out.aft = out.phase = 0;
    return out;
  }
  function step(pose, rows, weather, rainWind, cut) {
    if (pose?.craft !== 'sailplane' || !weather) return clear();
    const { x, y, z, t } = pose;
    const dt = t - previous?.t;
    if (previous && dt === 0 && previous.cut === cut) return out;
    const jump = !(dt > 0 && dt <= 0.5) || previous.cut !== cut ||
      Math.hypot(x - previous.x, y - previous.y, z - previous.z) > 120 * dt + 2;
    if (jump) clear();
    const vx = (rainWind?.vx ?? 0) - (jump ? 0 : (x - previous.x) / dt);
    const vy = -RAIN.fallMs - (jump ? 0 : (y - previous.y) / dt);
    const vz = (rainWind?.vz ?? 0) - (jump ? 0 : (z - previous.z) / dt);
    previous = { x, y, z, t, cut };
    const local = (i) => vx * rows[i] + vy * rows[i + 4] + vz * rows[i + 8];
    const aft = local(2), side = local(0), down = -local(1);
    const rain = weather.on > 0.5 ? Math.min(1, Math.max(0, weather.rain ?? 0)) : 0;
    out.flux = rain * Math.min(1, (Math.max(0, down) + 0.5 * Math.max(0, aft)) / 18);
    if (jump) return out;
    const follow = 1 - Math.exp(-dt / 0.3);
    out.side += (side - out.side) * follow;
    out.aft += (aft - out.aft) * follow;
    // Impacts fill bare glass. Faster flow strips the film after the cell passes.
    const fill = out.flux * 2.4, loss = 0.12 + Math.min(60, Math.hypot(side, aft)) * 0.014;
    out.wet += (fill / (fill + loss) - out.wet) * (1 - Math.exp(-(fill + loss) * dt));
    if (!rain && out.wet < 0.002) out.wet = 0;
    out.phase += dt * (0.45 + Math.min(60, Math.abs(out.aft)) * 0.022);
    return out;
  }
  return { step, clear, out };
}
