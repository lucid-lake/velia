// A played thing's track for the chart (Tessie's swim, the glider's flight; the boat's is the logbook's line): a point every
// TRAIL.everyS of its own time, kept only once it is TRAIL.minM from the last (so a circle in a thermal stays a circle, a hover adds
// nothing), the oldest dropped past TRAIL.max. Pure: no clock, no allocation once full but the kept points.
//   const tr = createTrail()   tr.step(dt, x, z) each frame it moves;  tr.clear() (a new flight or visit);  tr.points → [{ x, z }] (oldest first)
export const TRAIL = Object.freeze({ everyS: 1.5, minM: 20, max: 800 });

export function createTrail(T = TRAIL) {
  const pts = [];
  let due = 0;
  return {
    step(dt, x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      due -= dt;
      if (pts.length && due > 0) return;
      due = T.everyS;
      const last = pts[pts.length - 1];
      if (last && Math.hypot(x - last.x, z - last.z) < T.minM) return;
      pts.push({ x, z });
      if (pts.length > T.max) pts.shift();
    },
    clear() { pts.length = 0; due = 0; },
    get points() { return pts; },
  };
}
