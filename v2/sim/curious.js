// The `curious` kind (pure): a boat drawn toward a point on the water (play as Tessie's Lure, v2/sim/tessieLure.js), the opposite sign of
// an evade. Its own module so the busy lake, the kayakers and the glass boat (loaded on every device) never pull her code onto a phone.
//   curiousHeading(s { x, z, heading }, at { x, z }, windFrom, noGoDeg) → the heading toward the point, never inside the no-go cone
//   lookCourse(s { x, z, heading }, cu { x, z, lookM, side, tack, tacked }, windFrom, noGoDeg) → { heading | null, look, upwind, tack }
//     (skills v2's Lure: curiosity, never a pull) a course that passes the point at the look distance on cu.side (+1: the point to her
//     starboard): far off, the tangent to the look circle; inside 1.6 × it, round it at that distance (a slow pass, then round for
//     another while the look lasts). Upwind of her (the course in the no-go cone): cu.tack false, she holds her own course and slows to
//     watch (heading null, upwind); cu.tack true and the point across the wind, one tack toward it (tack: the side to come about to);
//     else the cone's edge on the board she is on. look: she is close enough to slow and look
//   lookSide(s, at) → +1 when the point lies to her starboard (she passes it on that side), −1 to port
import { wrap } from '../../src/sim/core/math.js';

const DEG = Math.PI / 180;
export const CURIOUS = Object.freeze({
  arriveM: 25,        // m: a curious sailboat or the glass boat this near the point stops closing (luffs and drifts)
  kayakArriveM: 10,   // m: a curious kayaker stops paddling this near
  slowM: 60,          // m: inside this a curious sailboat eases her sheets (she slows to look)
  easeDeg: 70,        // the sheets never eased past this (a boom this far out still draws: no flogging)
  noGoDeg: 50,        // the no-go cone either side of the wind (the busy lake's)
  // skills v2: curiosity, never a pull
  turnDegS: 6,        // °/s: she bears off toward it at most this fast
  approachS: 60,      // s: the most she sails to get there (the look time runs from her first pass)
  minMs: 1.5,         // m/s: a curious sailboat never slows under this (she keeps way and steers)
  easeMaxDeg: 50,     // the most her sheets are eased past her trim (to about half her speed)
  easeRateDeg: 12,    // °/s: how fast the ease moves
  glassKn: 2, glassOffM: 100,   // the glass boat slows to 2 kn as she passes it and leaves her route by at most 100 m
});

export function curiousHeading(s, at, windFrom, noGoDeg = CURIOUS.noGoDeg) {
  const h = Math.atan2(at.x - s.x, -(at.z - s.z)), off = wrap(h - windFrom), lim = noGoDeg * DEG;
  return Math.abs(off) >= lim ? h : wrap(windFrom + (off >= 0 ? lim : -lim));   // inside the cone: its nearer edge (a close reach toward it)
}

export const LOOK = Object.freeze({ zoneK: 1.6, inK: 0.7, gain: 1.8 });   // the look zone (× the look distance); the turn in toward the circle: its gain on the error's share, at most inK rad

export function lookSide(s, at) {
  const fx = Math.sin(s.heading ?? 0), fz = -Math.cos(s.heading ?? 0);
  return (at.x - s.x) * -fz + (at.z - s.z) * fx >= 0 ? 1 : -1;
}

export function lookCourse(s, cu, windFrom, noGoDeg = CURIOUS.noGoDeg, K = LOOK) {
  const dx = cu.x - s.x, dz = cu.z - s.z, d = Math.hypot(dx, dz), b0 = Math.atan2(dx, -dz), R = cu.lookM ?? 60, side = cu.side ?? 1, lim = noGoDeg * DEG;
  const look = d < R * K.zoneK;
  // far: the tangent to the look circle (the point passes R m off her side); near: round the circle, turned in or out by the error
  let h = d > R * K.zoneK ? b0 - side * Math.asin(Math.min(1, R / Math.max(d, 1e-6))) : b0 - side * (Math.PI / 2 - Math.max(-K.inK, Math.min(K.inK, K.gain * (d - R) / R)));
  h = wrap(h);
  const off = wrap(h - windFrom);
  if (Math.abs(off) >= lim) return { heading: h, look, upwind: false, tack: 0 };
  // the course lies in the no-go cone (the point upwind of her)
  const boardNow = wrap(windFrom - (s.heading ?? 0)) > 0 ? -1 : 1;   // −1: the wind on her starboard bow side (her heading left of the wind)
  const edgeOf = (sg) => wrap(windFrom + sg * lim);
  const want = off >= 0 ? 1 : -1;   // the edge on the point's side
  if (!cu.tack) return { heading: null, look, upwind: true, tack: 0 };   // ranks 1–2: she watches from her own course, slowing
  if (want !== boardNow && !cu.tacked) return { heading: edgeOf(want), look, upwind: true, tack: want };   // ranks 3–4: one tack toward it
  return { heading: edgeOf(boardNow), look, upwind: true, tack: 0 };
}
