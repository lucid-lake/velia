// Steady hands (the quiet helmsman): with no hand on the helm a real boat rounds up (weather helm) and wanders in the gusts, the
// waves and the wind's shifts; nobody steers. With no steer input the helm holds the heading she had when the hand let go (v2/sim/boat.js:
// the pilot assist's heading hold, its grip easing in over STEADY.rampS). Not a target and not AUTO: any steer input takes over at once and
// the hold starts again on the new heading; a knockdown gust still lays her over (the player eases or reefs); AUTO and Cruise steer
// themselves. It is the boat's let-go pilot (B.assists.pilot). The code decides it, no row: on, except in a race (its own aids); Pro on
// or off holds the same (Pro only shows the panel and the dial). ?pilot=0|1 still pins it for a page (v1's flag). Applied each frame by ui/sail.js. v2/tests/steady-hands.test.mjs.
//   steadyOn({ race, url }) → bool
//   steadyUrl(flags) → true | false | null
export const STEADY = Object.freeze({ rampS: 1 });   // rampS: v2/sim/boat.js STEADY_RAMP_S (the test holds them equal)

export function steadyOn({ race = false, url = null } = {}) {
  if (url === true || url === false) return url;
  return !race;
}
// ?pilot= as steadyOn's url: true, false or null (absent)
export const steadyUrl = (flags = {}) => (flags.pilot == null ? null : !(flags.pilot === '0' || flags.pilot === false || flags.pilot === 0));
