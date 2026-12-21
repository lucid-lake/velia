// Lake Tahoe Airport's ground: the runway's frame and the cleared field, read at boot by the terrain (its mown grass) and the forest
// (towns/clearings.js), so they live outside sim/glider/ (the glider's own files load on its first pick). Pure: no DOM, no clock.
//   onRunway(along, across) → [x, z]   a place `along` m from the south threshold toward the north one, `across` m east of the centre
//                                      line, in world m (sim/runway.js: its two thresholds)
//   RUNWAY_LEN, RUNWAY_U                the runway's length (m) and its unit vector, south threshold to north
//   FIELD                               the forest's clearing over the field: the runway, the taxiway and the grass between, threshold to
//                                      threshold (clearM each side of the centre line); and the club's yard round the hangar and its
//                                      trailers (a capsule in the runway's frame)
//   fieldClearings() → [{ a, b, r }]   those clearings as world capsules
import { RUNWAY } from './runway.js';

const AX = [RUNWAY.b[0] - RUNWAY.a[0], RUNWAY.b[1] - RUNWAY.a[1]];
export const RUNWAY_LEN = Math.hypot(AX[0], AX[1]);
export const RUNWAY_U = Object.freeze([AX[0] / RUNWAY_LEN, AX[1] / RUNWAY_LEN]);
const U = RUNWAY_U, V = [-U[1], U[0]];
export const onRunway = (along, across = 0) => [RUNWAY.a[0] + U[0] * along + V[0] * across, RUNWAY.a[1] + U[1] * along + V[1] * across];

export const FIELD = Object.freeze({ clearM: 110, yard: Object.freeze({ a: Object.freeze([2336, -238]), b: Object.freeze([2400, -240]), r: 30 }) });
// Keep the gliding club connected to the taxiway. Two overlapping strips
// leave room for parked aircraft and an unobstructed helicopter departure.
export const fieldClearings = () => [
  // Keep the approach and departure axes free of canopy beyond the thresholds.
  { a: onRunway(-330), b: onRunway(0), r: 55 },
  { a: onRunway(RUNWAY_LEN), b: onRunway(RUNWAY_LEN + 330), r: 55 },
  { a: onRunway(2280, -187), b: onRunway(2420, -187), r: 65 },
  { a: onRunway(2290, -125), b: onRunway(2420, -125), r: 41 },
  { a: onRunway(0), b: onRunway(RUNWAY_LEN), r: FIELD.clearM }, { a: onRunway(...FIELD.yard.a), b: onRunway(...FIELD.yard.b), r: FIELD.yard.r }];
