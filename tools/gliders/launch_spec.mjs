// The hill launch's props for Blender (tools/gliders/build_launch.py → v2/assets/gliders/launch.glb): the figures the game places them
// by (render/launchSite.js: the deck, the windsock, the post and the beam the runtime stands under the deck) and the cars' own, which
// only Blender reads. Each car: its length, half width, wheelbase, front overhang, wheel radius and the half track's inset, the hood's,
// the belt's and the roof's heights, where the windshield starts and ends and where the roof ends (m from the nose), the greenhouse's
// tumblehome (m in from the body's side), its pillars (m from the nose: the B, C and D pillars' centres), its paint, the lower body's
// black cladding (true: a wagon's and an SUV's), and what it carries (bag: a hang glider's bag on its roof bars; pack: a paraglider's
// rucksack on the ground by its tailgate).
//   launchSpec() → { consts: { ramp, deck, sock, cars } }
import { HILL } from '../../v2/sim/hillLaunch.js';
import { DECK, SOCK, POST } from '../../v2/render/launchSite.js';

const CARS = Object.freeze([
  // an estate (a mid-size estate's published figures), silver, a hang glider's bag on its bars
  { id: 'carA', L: 4.86, halfW: 0.92, wheelbase: 2.75, front: 0.95, wheelR: 0.34, inset: 0.13, hood: 0.98, belt: 1.0, roof: 1.6,
    cowl: 1.55, wsTop: 2.35, roofEnd: 4.55, tumble: 0.2, pillars: [3.0, 3.95], paint: 'paintA', clad: true, carry: 'bag' },
  // a boxy SUV (a mid-size SUV's figures), dark navy-blue, a paraglider's rucksack by its tailgate
  { id: 'carB', L: 4.83, halfW: 0.96, wheelbase: 2.79, front: 0.88, wheelR: 0.39, inset: 0.14, hood: 1.18, belt: 1.2, roof: 1.8,
    cowl: 1.58, wsTop: 2.22, roofEnd: 4.68, tumble: 0.16, pillars: [2.95, 3.95], paint: 'paintB', clad: true, carry: 'pack' },
  // a hatchback (a compact hatchback's figures), a dusty sage
  { id: 'carC', L: 4.28, halfW: 0.9, wheelbase: 2.62, front: 0.86, wheelR: 0.32, inset: 0.12, hood: 0.92, belt: 0.96, roof: 1.47,
    cowl: 1.4, wsTop: 2.2, roofEnd: 3.85, tumble: 0.2, pillars: [2.85], paint: 'paintC', clad: false, carry: null },
].map(Object.freeze));

export function launchSpec() {
  return { consts: { ramp: { m: HILL.rampM, deg: HILL.deckDeg }, deck: DECK, sock: SOCK, post: POST, cars: CARS } };
}
