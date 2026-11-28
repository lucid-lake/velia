// The harbour's shelter (owner's call, 2026-11-28): inside Lakeside Marina's breakwater the wind is about 40 % of the lake's, as a real
// walled basin is sheltered, ramped smoothly across the walls and the gap. A "where" cheat on the one wind field (src/sim/wind-modifiers.js
// harbourShelter): the boat's sails, the flags, the water's wind texture, the sound and the dials all read the same sheltered wind there;
// how she moves is unchanged. It lets the harbour pilot get out in the marina's afternoon breeze and bring her home in a normal wind.
//   windField.shelter = marinaShelter(flags)   (null with ?shelter=0: the lake's wind in the basin, the A/B)
import { MARINA_ROUTE } from './sailOut.js';

export const SHELTER = Object.freeze({
  k: 0.4,      // the wind's share deep inside the basin
  inM: 2,      // m inside the basin's outline where the shelter is full (the berth lies 2.9 m inside, behind the dock's wall)
  outM: 15,    // m outside it where the lake's wind is whole (the ramp over the walls and the gap: the walls' lee)
});

// the field's shelter state (plain data: the wind worker carries it, src/sim/wind-texture.js windState), or null when off
export function marinaShelter(flags = {}, S = SHELTER) {
  if (flags.shelter === '0') return null;
  return Object.freeze({ zones: Object.freeze([Object.freeze({ id: 'marina', poly: MARINA_ROUTE.basin, k: S.k, inM: S.inM, outM: S.outM })]) });
}
