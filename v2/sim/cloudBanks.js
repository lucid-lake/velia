// Detached moisture at cloud base on fair days. Each drifting cell owns one
// bank. The eye only selects cells, so turning back finds the same cloud.
import { hash } from '../../src/sim/weather/stormArc.js';
import { smooth } from '../../src/sim/core/math.js';
import { THERMALS } from './thermals.js';
import { DEFAULT_COVER, V2_WEATHER } from './clouds.js';
import { skyWeight } from './thermalClouds.js';

const SPACING = 2200, JITTER = 620, RANGE = 1450;
export const BANK_LIMIT = 4; // RANGE + JITTER < SPACING, at most two centres per axis

// Pack nearest first so the composite can stop when the ray goes opaque.
export function cloudBanks(out, { eye, seed, drift, cover, storm = 0 }) {
  const weight = skyWeight(cover);
  if (!(weight > 0)) return 0;
  // The bank extends 86 m below its centre. Let scud descend with
  // increasing cover or a storm, independently of the aircraft altitude.
  const low = Math.max(smooth(DEFAULT_COVER, V2_WEATHER.cloudy, cover), storm);
  const dx = drift[0] * 0.25, dz = drift[1] * 0.25;
  const ix = Math.floor((eye[0] - dx) / SPACING), iz = Math.floor((eye[2] - dz) / SPACING);
  let n = 0;
  for (let i = ix; i <= ix + 1; i++) for (let j = iz; j <= iz + 1; j++) {
    const id = Math.imul(i, 73856093) ^ Math.imul(j, 19349663);
    const x = i * SPACING + dx + JITTER * (2 * hash(seed, id, 1) - 1);
    const z = j * SPACING + dz + JITTER * (2 * hash(seed, id, 2) - 1);
    const h = hash(seed, id, 3);
    const fair = THERMALS.ceilM + 90 + 120 * h;
    const y = fair + (520 + 280 * h - fair) * low;
    const d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
    if (d >= RANGE) continue;
    let k = 4 * n++;
    while (k && Math.hypot(out[k-4] - eye[0], out[k-3] - eye[1], out[k-2] - eye[2]) > d) {
      out.copyWithin(k, k-4, k);
      k -= 4;
    }
    out[k] = x; out[k+1] = y; out[k+2] = z;
    out[k+3] = weight * (1 - smooth(850, RANGE, d));
  }
  return n;
}
