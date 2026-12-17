// A course's own air (sim/flightCourses.js air): the wind it is flown in, fixed like its start, so a medal set by the scripted pilot
// (sim/glider/coursePilot.js flyCourse, tools/v2-glider-course-pars.mjs) means the same on the page, whatever the lake's wind is.
// The glider's air (sim/glider/lift.js createAir) on a steady wind field (src/sim/wind.js with no gusts and no shifts) at the course's
// fixed hour: the ridge lift that wind makes on the slopes and the lake's sink stay; the thermals, the gusts, the wave and the storm are
// left out (none of them steady: the luck of the moment, not the flying).
//   const air = createCourseAir(course, { height, L, tReal })   L: ARCADE_LIFT (the arcade) or LIFT (PRO); tReal: the page's clock
//     (the test's: its flight time); createAir's interface (frame, feel, at, cues, drawn, ridge, cut, fresh, view)
//   courseWind(course) → the course's steady wind field: sample(x, z, t) → { vx, vz, speed, dirDeg } the same everywhere, always
//   easedAir(from, to, k) → an air with to's interface whose feel() is the two airs' mixed by k() (0: from … 1: to): a course begun
//     in free flight flies from the lake's air into its own over the countdown, and back after it, with no cut under the wing
import { createAir, ARCADE_LIFT } from './lift.js';
import { THERMALS } from '../thermals.js';
import { WindField } from '../../../src/sim/wind.js';

const NONE = Object.freeze({ T: THERMALS, near: () => 0, lives: () => 0, pinSource: () => null });   // a course's air has no thermals (nor their clouds)

export const courseWind = (course) => new WindField({ base: { dirDeg: course.air.fromDeg, speedMs: course.air.ms }, gust: { strength: 0 }, shift: { deg: 0 } });

export function createCourseAir(course, { height, L = ARCADE_LIFT, tReal = () => 0 }) {
  const hour = course.air.hour;
  return createAir({ windField: courseWind(course), height, thermals: NONE, sun: () => null, hour: () => hour, tReal, gusts: false, L });
}

export function easedAir(from, to, k) {
  const a = {}, air = Object.create(to);
  air.frame = (p, craft) => { from.frame(p, craft); to.frame(p, craft); };
  air.feel = (p, heading, bank, craft, out) => {
    const u = k();
    from.feel(p, heading, bank, craft, a); to.feel(p, heading, bank, craft, out);
    for (const key of Object.keys(a)) out[key] = a[key] + (out[key] - a[key]) * u;
    return out;
  };
  return air;
}
