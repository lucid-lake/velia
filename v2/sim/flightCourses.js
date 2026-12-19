// The glider's courses (the game in air mode, sim/glider/game.js): data and their medals. Every course is open from the start; the menu card's
// Glider plate lists them with their medals (ui/chart/panelPlates.js), and the scripted pilot (sim/glider/coursePilot.js) must finish
// each one with every craft it allows (v2/tests/glider-courses.test.mjs), so no course ships that cannot be flown.
// World metres (x east, y up over the lake, z south; Fannette's summit at 0, 0); headings in compass degrees (0 north, clockwise).
//   id, name, type   'ring' (fly the gates in order, timed), 'prox' (a stretch flown low and close, scored), 'spot' (a landing on a
//                    target, scored by the distance from its centre and how soft)
//   line             the plate's one line
//   tip              the end card's one teaching line, the course's own
//   crafts           the crafts it allows (ui/crafts.js ids), in the menu's order
//   birth            the start whose detail level it flies over (src/waters regions: a page on another level reloads into it to fly it)
//   start            { p: [x, y, z], heading }: the craft placed aloft at its cruise for the countdown (a retry starts here too)
//   air              { hour, fromDeg, ms }: the course's own air, fixed like its start (sim/glider/courseAir.js): the hour of day the page
//                    turns to and the steady wind it is flown in (from fromDeg, ms m/s), whatever the lake's wind is, so the pilot's
//                    medals mean the same on every run
//   gates            ring: [{ at: [x, y, z], r, heading }] in order (r: the ring's radius; heading: the way through it)
//   banners          prox: [{ at: [x, z], halfM, heading }] × 2, the stretch's start and end (each a curtain of light halfM to each
//                    side, from the ground to GAME.bannerTopM over it)
//   target           spot: { at: [x, z], rings: [m, m, m], approach }: the three painted rings' radii (the score's reach is the outer one)
//                    and the way the pilot comes in (deg: up the slope, so the rising ground ends the float)
//   ring             the start ring a free flight flies through to begin the course where it is (living/gliderPlayer.js): { at: [x, y, z],
//                    heading, join? }, within a glide of the hill launch; none: the course's own start. join: the gate (its index) a
//                    ring run is joined at from there, the gates before it counted as flown: the first one ahead of a craft flown
//                    through the ring on its heading
//   pars             tools/v2-glider-course-pars.mjs → sim/flightCoursePars.json: the pilot's result per craft (s, or points)
//   joins            the same tool: a joined ring run's clock at its go per craft (s): the pilot's par less its time from the start
//                    ring to the finish, so the pilot's result is its par from either start and a medal means the same
//   startRingOf(course) → { id, at, heading, r, join }: the course's start ring (START_RING.r: a little larger than a gate, so it reads
//                    from the launch)
// Read by the resident side too (the menu card's plate, the forest's clearings), so it stays out of the glider's own chunk (sim/glider/).
//   medalOf(course, craft, value) → 'gold' | 'silver' | 'bronze' | null      goalOf(course, craft, best) → { medal, value } | null
//   better(course, a, b) → true when a beats b (a time lower, a score higher; any result beats none)
// Medals from the scripted pilot's result per craft (course.pars): gold at MEDAL_SHARES.gold times its time, silver, bronze; for a
// score the same shares of it (gold at its score / 1.1), except an explicit bronzePoints for a first skim.
import PARS from './flightCoursePars.json' with { type: 'json' };

const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };

export const COURSES = freeze([
  {
    // the gates step down the line at about 1 in 6 (a real wing's glide with its turns), so the last one is low over the Narrows
    id: 'narrows', name: 'The Narrows', type: 'ring', line: 'Down the bay, round the tea house, out through the Narrows.', tip: 'Dive between the gates, pull up through them.',
    birth: 'fannette', crafts: ['hang', 'para'],
    start: { p: [-640, 454, -610], heading: 140 },
    air: { hour: 12, fromDeg: 200, ms: 2 },
    ring: { at: [-275, 337, -30], heading: 160, join: 2 },
    gates: [
      { at: [-430, 407, -420], r: 15, heading: 150 },
      { at: [-330, 362, -170], r: 15, heading: 165 },
      { at: [-220, 312, 110], r: 15, heading: 135 },
      { at: [10, 271, 200], r: 15, heading: 85 },
      { at: [200, 229, 40], r: 15, heading: 10 },
      { at: [60, 185, -190], r: 15, heading: 320 },
      { at: [420, 103, -520], r: 15, heading: 45 },
      { at: [790, 16, -890], r: 10, heading: 45 },
    ],
  },
  {
    // the hang glider's: the wall falls at about 1 in 3.5, steeper than a paraglider flies straight and too tight for a sailplane's turns
    id: 'pine-skim', name: 'Pine skim', type: 'prox', line: 'The west wall\'s pines, low, down to Vikingsholm\'s beach.', tip: 'Dive toward the pines. Ease off when the points start.',
    birth: 'fannette', crafts: ['hang'],
    // A brief skim at speed earns bronze. The pilot follows crowns continuously with analog controls.
    bronzePoints: 25,
    start: { p: [-1650, 441, 115], heading: 94 },
    air: { hour: 10.5, fromDeg: 90, ms: 3 },
    banners: [
      { at: [-1400, 100], halfM: 70, heading: 95 },
      // Leave room for the hands-off pullout after a full touch dive.
      { at: [-620, 200], halfM: 135, heading: 95 },
    ],
  },
  {
    id: 'tea-time', name: 'Tea time', type: 'spot', line: 'From 400 m up, land on Fannette\'s flat rock.', tip: 'Come in up the slope, Space to steepen, S to flare.',
    birth: 'fannette', crafts: ['hang', 'para'],
    start: { p: [-200, 420, -620], heading: 160 },
    air: { hour: 9, fromDeg: 0, ms: 0 },
    ring: { at: [-485, 102, -225], heading: 164 },   // the hill launch's hero ring: ahead of its ramp in its view, a glide from its lip
    target: { at: [-42, 18], rings: [3, 7, 12], approach: 180 },
  },
  {
    // Lake Tahoe Airport: runway 18's aiming point, 300 m in from its north threshold (towns/format.js RUNWAY), on a still morning
    id: 'runway-18', name: 'Runway 18', type: 'spot', line: 'Over South Lake Tahoe, land on the airport\'s aiming point.', tip: 'Line up with the runway early, Space to steepen, then S to flare short of the rings.',
    birth: 'ski-run', crafts: ['hang', 'para'],
    start: { p: [9520, 420, 5020], heading: 195 },
    air: { hour: 10, fromDeg: 193, ms: 0 },
    target: { at: [9341, 5708], rings: [3, 7, 12], approach: 193 },
  },
].map((c) => ({ ...c, pars: PARS[c.id] ?? {}, joins: PARS.$join?.[c.id] ?? {} })));

export const START_RING = Object.freeze({ r: 20 });
export const startRingOf = (c) => { const g = c.ring ?? { at: c.start.p, heading: c.start.heading }; return { id: c.id, at: g.at, heading: g.heading, r: START_RING.r, join: g.join ?? 0 }; };

export const courseOf = (id) => COURSES.find((c) => c.id === id) ?? null;
export const coursesFor = (craft) => COURSES.filter(c => c.crafts.includes(craft));

// An explicit aircraft always wins. Only legacy saves with a course but no
// aircraft infer a wing. Browsing the menu never writes a preference.
export function flightSelection(settings) {
  const course = courseOf(settings?.get?.('gliderCourse'));
  const craft = course && settings?.chosen?.('glider') === false
    ? course.crafts[0] : settings?.get?.('glider') ?? 'sailplane';
  return { craft, course: course?.crafts.includes(craft) ? course : null };
}

export function nextCourse(id, craft) {
  const list = craft ? coursesFor(craft) : COURSES;
  const i = list.findIndex(c => c.id === id);
  return list.length ? list[(i + 1) % list.length] : null;
}

export const MEDAL_SHARES = Object.freeze({ gold: 1.1, silver: 1.3, bronze: 1.6 });
export const MEDALS = Object.freeze(['gold', 'silver', 'bronze']);
const timed = (course) => course.type === 'ring';

function targetOf(course, par, medal) {
  if (timed(course)) return par * MEDAL_SHARES[medal];
  if (medal === 'bronze' && course.bronzePoints != null) return course.bronzePoints;
  return par / MEDAL_SHARES[medal];
}

export function medalOf(course, craft, value) {
  const par = course.pars?.[craft];
  if (!(par > 0) || !Number.isFinite(value)) return null;
  for (const m of MEDALS) {
    const target = targetOf(course, par, m);
    if (timed(course) ? value <= target : value >= target) return m;
  }
  return null;
}
// the next medal to aim for over the best so far (bronze with none); past gold, the best itself
export function goalOf(course, craft, best = null) {
  const par = course.pars?.[craft];
  if (!(par > 0)) return null;
  const have = best == null ? null : medalOf(course, craft, best), i = have ? MEDALS.indexOf(have) : MEDALS.length;
  if (i === 0) return { medal: 'best', value: best };
  const m = MEDALS[i - 1];
  return { medal: m, value: targetOf(course, par, m) };
}
export const better = (course, a, b) => Number.isFinite(a) && (!Number.isFinite(b) || (timed(course) ? a < b : a > b));
