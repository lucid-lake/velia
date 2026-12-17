// The courses' start rings in free flight (sim/flightCourses.js startRingOf): every course flown on this start's detail level that
// allows the craft hangs its first ring in the world (render/gates.js), its name under it (ui/startRings.js); the craft flown through
// one begins that course where it is (living/gliderPlayer.js). Pure: no DOM, no clock.
//   startsFor(craft, here) → [{ id, at, heading, r, join }]   the rings for the craft flown; here(course): the course is flown on the
//     level loaded (a course over another start's level has no ring here)
//   const W = createRingWatch();   W.step(rings, p) → the ring whose disc the craft { x, y, z } flew through since the last step (from
//     either side: a hoop in the sky has no wrong way), or null; W.reset() after a cut (a launch, a retry: no crossing from where it was)
import { COURSES, startRingOf } from '../flightCourses.js';

const DEG = Math.PI / 180;

export const startsFor = (craft, here = () => true) => COURSES.filter((c) => c.crafts.includes(craft) && here(c)).map(startRingOf);

export function createRingWatch() {
  let px = NaN, py = 0, pz = 0;
  return {
    reset() { px = NaN; },
    step(rings, p) {
      let hit = null;
      if (Number.isFinite(px)) for (const g of rings) {
        const h = g.heading * DEG, ux = Math.sin(h), uz = -Math.cos(h);
        const d0 = (px - g.at[0]) * ux + (pz - g.at[2]) * uz, d1 = (p.x - g.at[0]) * ux + (p.z - g.at[2]) * uz;
        if ((d0 < 0) === (d1 < 0)) continue;
        const k = d0 / (d0 - d1);
        if (Math.hypot(px + (p.x - px) * k - g.at[0], py + (p.y - py) * k - g.at[1], pz + (p.z - pz) * k - g.at[2]) <= g.r) { hit = g; break; }
      }
      px = p.x; py = p.y; pz = p.z;
      return hit;
    },
  };
}
