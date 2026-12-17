// What the glider's chart shows of the air (ui/chart/flightLayer.js draws it on the full chart and the flight dials' map). Pure.
//   bestGlide(polar, rho) → { cl, glide, speedMs, sinkMs }   the craft's best glide (the CL of the least CD/CL: √(cd0/cd2), within its
//                                                           flown range) at that air density
//   reachRing({ x, z, heightM, best, wind }) → { x, z, r } | null   how far a straight glide at the best glide reaches down to the lake's
//     level from heightM above it: r = heightM × glide, the circle carried downwind by the air (wind { vx, vz } m/s) over the glide's
//     time (heightM / sink): the still-air reach shifted with the air mass, so it reaches further downwind and less upwind; null at
//     the lake. Terrain higher than the lake on the way shortens it (the ring is the lake-level reach, as a glide ring to a field's height)
//   ridgeInto(ridge, wind) → m/s of the wind blowing onto the ridge's face (its side of the path: 1 the right of the path's way, z south;
//     negative: off it), at its middle segment's facing
//   RIDGE_WORKS_MS   the wind onto the face from which the chart draws a ridge's lift band as working (sim/glider/lift.js: about
//                    the speed whose slope term holds a craft at its sink on the bay's walls)
//   beachCells({ height, beachAt, urbanAt, x, z, radiusM, stepM }) → [[x, z], …]   the beach cells (beachAt ≥ 0.5: the ground the
//     touchdown grades 'sand', sim/glider/cover.js groundKind) on a grid round (x, z); only cells 0 to BEACH_TOP_M (2.5 m) over the lake are read further
import { G } from './polars.js';
import { slopeAt, BEACH_TOP_M } from './cover.js';

export const RIDGE_WORKS_MS = 3;
const BEACH_SCAN = Object.freeze({ radiusM: 3500, stepM: 40 });

export function bestGlide(polar, rhoKgM3) {
  const [c0, c1, c2] = polar.cd, lo = polar.clFast, hi = polar.clMax;
  const cl = Math.min(hi, Math.max(lo, Math.sqrt(c0 / c2))), cd = c0 + c1 * cl + c2 * cl * cl, h = Math.hypot(cl, cd);
  const speedMs = Math.sqrt((2 * polar.massKg * G * (cl / h)) / (rhoKgM3 * polar.areaM2 * cl));
  return { cl, glide: cl / cd, speedMs, sinkMs: speedMs * (cd / h) };
}

export function reachRing({ x, z, heightM, best, wind = null }) {
  if (!(heightM > 0) || !best || !(best.sinkMs > 0)) return null;
  const t = heightM / best.sinkMs, vx = wind?.vx ?? 0, vz = wind?.vz ?? 0;
  return { x: x + vx * t, z: z + vz * t, r: heightM * best.glide };
}

export function ridgeInto(ridge, wind) {
  const p = ridge?.path; if (!p || p.length < 2 || !wind) return 0;
  const i = Math.floor((p.length - 1) / 2), a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const s = ridge.side ?? 1, nx = (-dz / l) * s, nz = (dx / l) * s;   // the face's outward normal (the right of the way for side 1)
  return -(wind.vx * nx + wind.vz * nz);
}

export function beachCells({ height, beachAt, urbanAt = () => 0, x, z, radiusM = BEACH_SCAN.radiusM, stepM = BEACH_SCAN.stepM }) {
  const out = [], n = Math.ceil(radiusM / stepM);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const px = x + i * stepM, pz = z + j * stepM;
    if (i * i + j * j > n * n) continue;
    const h = height(px, pz);
    if (!(h >= 0 && h < BEACH_TOP_M)) continue;   // beachAt's own band: the slope's four reads only where a beach can be
    if (beachAt(height, px, pz, slopeAt(height, px, pz), urbanAt(px, pz)) >= 0.5) out.push([px, pz]);
  }
  return out;
}
