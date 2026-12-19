// Read the same stern samples as the surface foam. Only completed segments
// carry air, so steering the boat never drags earlier bubbles along with it.
import { POINT_FLOATS as F, WAKE, smooth } from './wake.js';

const LIFE = 10, PER_SEGMENT = 12;
export function createUnderWake() {
  let points;
  return function append(track, eye, out, first = 0) {
    if (!track?.live || track.count < 2 || !eye || eye[1] < -32) return 0;
    const size = (track.trailN + 1) * F;
    if (!points || points.length < size) points = new Float32Array(size);
    const p = points, end = track.pack(p, 0, 0) * F;
    let written = 0;
    for (let i = F; i + F < end; i += F) {
      const age = p[i + 2], go = p[i + 7];
      if (age >= LIFE) break;
      const x = p[i], z = p[i + 1], dx = p[i + F] - x, dz = p[i + F + 1] - z;
      const span = dx * dx + dz * dz;
      if (span > WAKE.maxSegM ** 2) break;
      if (!go || span < 0.001) continue;
      const range2 = (x - eye[0]) ** 2 + eye[1] ** 2 + (z - eye[2]) ** 2;
      if (range2 >= 32 ** 2) continue;
      const ink = go * (1 - smooth(16 ** 2, 32 ** 2, range2));
      // Timestamp in simulation ticks stays fixed as a stamp ages in the ring.
      let seed = Math.round((track.t - age) * 1000);
      for (let j = 0; j < PER_SEGMENT; j++) {
        if ((first + written + 1) * 8 > out.length) return written;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const u = seed / 4294967296, v = (seed & 255) / 255, w = ((seed >>> 8) & 255) / 255;
        const t = age + u * (p[i + F + 2] - age);
        // Fast hulls entrain air deeper at the turbulent core. Keep old
        // pockets rising in place even after the boat slows or changes course.
        const depth = (0.45 + v * (0.65 + 1.1 * go)) * (1 - t / LIFE);
        if (depth < 0.16) continue;
        const side = (j % 2 ? 1 : -1) * (track.beam * 0.28 + (w - 0.5) * 1.05);
        const k = (first + written++) * 8;
        out[k] = x + dx * u - side * p[i + 5];
        out[k + 1] = -depth;
        out[k + 2] = z + dz * u + side * p[i + 4];
        // Mix diffuse pockets of entrained air with individual bubbles.
        const foam = j < 6;
        out[k + 3] = foam ? 0.24 + 0.28 * v : 0.012 + w * w * 0.042;
        out[k + 4] = u;
        out[k + 5] = ink * smooth(0.16, 0.45, depth) * (1 - smooth(3, LIFE, t));
        out[k + 6] = t;
        out[k + 7] = foam ? 1 : 0;
      }
    }
    return written;
  };
}
