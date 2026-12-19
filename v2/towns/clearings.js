// The forest's clearings: ground the towns' keep-out (towns/wgsl.js twKeepOut, format.js keepOut) holds free of trees though no road
// or run marks it: the glider's hill launches (the region rows' hills), each ramp's slot from the car park on the road, down the deck
// and on past its lip (sim/hillLaunch.js clearingOf), so the run and the first seconds of flight pass no tree; and each landing course's
// target with its way in (sim/flightCourses.js: the rings and LANE.inM up its approach), so the rings lie in the open; and Lake Tahoe
// Airport's field and its gliding club's yard (sim/airfieldGround.js fieldClearings).
//   CLEARINGS   [{ a: [x, z], b: [x, z], r }]: capsules (world m)
//   inClearing(x, z) → true inside one        CLEARINGS_WGSL: the same, fn twClearing(x, z) -> bool
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { gliderSitesOf } from '../sim/regions.js';
import { clearingOf } from '../sim/hillLaunch.js';
import { COURSES } from '../sim/flightCourses.js';
import { fieldClearings } from '../sim/airfieldGround.js';

export const LANE = Object.freeze({ inM: 70, padM: 3 });
const laneOf = (t) => {
  const h = (t.approach ?? 0) * Math.PI / 180, ux = Math.sin(h), uz = -Math.cos(h), R = t.rings[t.rings.length - 1];
  return { a: [t.at[0] - ux * LANE.inM, t.at[1] - uz * LANE.inM], b: [t.at[0] + ux * R, t.at[1] + uz * R], r: R + LANE.padM };
};
// Heavenly's straight lower lift line, first to last baked crossarm
// (buildings-lake). The two ropes are six metres apart. Allow for the
// hanging cabins, lateral swing and crowns growing in from the margins.
const gondola = Object.freeze({ a: [13842, -165], b: [16326, 1971], r: 10 });
export const CLEARINGS = Object.freeze([...gliderSitesOf(CURRENT_WATERS).hills.flatMap((h) => h.ramps.map((r) => Object.freeze(clearingOf(r)))),
  ...COURSES.filter((c) => c.type === 'spot').map((c) => Object.freeze(laneOf(c.target))), ...fieldClearings().map(Object.freeze), gondola]);
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
};
export const inClearing = (x, z) => CLEARINGS.some((c) => segDist(x, z, c.a, c.b) < c.r);
const f = (v) => v.toFixed(2);
export const CLEARINGS_WGSL = `
fn twSegDist(p: vec2f, a: vec2f, b: vec2f) -> f32 { let d = b - a; let u = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * u); }
fn twClearing(x: f32, z: f32) -> bool {
  let p = vec2f(x, z);
  return ${CLEARINGS.length ? CLEARINGS.map((c) => `twSegDist(p, vec2f(${f(c.a[0])}, ${f(c.a[1])}), vec2f(${f(c.b[0])}, ${f(c.b[1])})) < ${f(c.r)}`).join(' || ') : 'false'};
}`;
