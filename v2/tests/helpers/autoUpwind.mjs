// AUTO (the NAV button) sailing to a mark upwind off Rubicon Point, on the whole-lake chart with no input: the boat, the wind,
// and one sail with the numbers a sailor would judge it by (v2/tests/auto-upwind.test.mjs, v2/tests/slow/auto-upwind.slow.mjs).
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { OUT } from '../../../tools/v2-plan-bake.mjs';
import { decodePlanGrid, planChart } from '../../ui/planChart.js';
import { chartInputs } from '../../cruise/chartRows.js';
import { createAutoNav } from '../../sim/autoNav.js';
import { createBoatSim, waterFor } from '../../sim/boat.js';
import { chillWorld } from '../../../src/modes/chill/sim.js';
import { CHILL } from '../../../src/sim/modes/chill/params.js';
import { WindField } from '../../../src/sim/wind.js';
import { sailWindOptions } from '../../sim/wind.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

const WORLD = JSON.parse(readFileSync(new URL('../../cruise/chartWorld.json', import.meta.url), 'utf8'));
export const chart = planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(OUT)))), chartInputs(WORLD));
const W = chillWorld({ seed: 1, hour: parseFloat(CHILL.hour) });
export const DEG = Math.PI / 180, KN = 0.514444;
export const RUBICON = { x: 680, z: -4900 };        // the Rubicon Point birthplace (v2/tests/rubicon.test.mjs)
export const SOUTH = { x: 1300, z: -1900, name: 'South' };   // 3 km south, toward D.L. Bliss and Emerald Bay's mouth

// a steady wind from `fromDeg` at `kn`; or Sail's own wind (the level's day, its gusts and shifts) at `hour` with `seed`
export function steadyWind(fromDeg, kn) {
  const f = fromDeg * DEG, S = kn * KN;
  return { sample: () => ({ vx: -Math.sin(f) * S, vz: Math.cos(f) * S, speed: S, dirDeg: fromDeg }) };
}
export function sailWind({ level, seed, hour = 14, start = RUBICON }) {
  return new WindField({ seed, bay: CURRENT_WATERS.windBay, ...sailWindOptions({ wind: String(level) }, { hour, start: { ...start, headingDeg: 180 } }), sailShifts: 'sail' });
}
// crew: createBoatSim's (true: the helmsman sits to windward in a steady breeze; { seat: false }: he stands at the wheel)
export function boatAt(start, wind, headingDeg = 180, crew = true) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: W.terrain.heightAt, wind, start: { x: start.x, z: start.z, headingDeg, speed: 2 }, crew });
  for (let i = 0; i < 120; i++) B.step(1 / 60, null, 1 / 60);
  return B;
}
// AUTO to `mark` for up to maxS with no input: the bear-away rounds (270° loops), the most net turn in any 120 s, the longest
// stretch head to wind (|TWA| under 30°), the distance made good, whether she got there
export function sailTo(B, mark, maxS) {
  const A = createAutoNav({ B, chart });
  const r = A.engage(mark);
  if (!r.ok) throw new Error(`engage refused: ${r.say}`);
  const d0 = A.distance();
  let turn = 0, prevH = B.phys.state.heading, lt = 0, arounds = 0, run = 0, nogoMax = 0, i = 0;
  const marks = [];
  for (; i < 60 * maxS && A.on; i++) {
    B.step(1 / 60, null, 1 / 60);
    const s = B.phys.state;
    turn += Math.atan2(Math.sin(s.heading - prevH), Math.cos(s.heading - prevH)); prevH = s.heading;
    if (i % 60 === 0) marks.push([i / 60, turn]);
    if (A.tacks + A.gybes !== lt) { lt = A.tacks + A.gybes; if (A.skipper?.man?.type === 'around') arounds++; }
    run = Math.abs(s.trueWind.angle) < 30 * DEG ? run + 1 / 60 : 0; nogoMax = Math.max(nogoMax, run);
  }
  let maxTurn = 0;
  for (let k = 0; k < marks.length; k++) for (let j = k + 1; j < marks.length && marks[j][0] - marks[k][0] <= 120; j++) maxTurn = Math.max(maxTurn, Math.abs(marks[j][1] - marks[k][1]));
  const s = B.phys.state, left = Math.hypot(mark.x - s.x, mark.z - s.z);
  return { arrived: !A.on, t: i / 60, made: d0 - left, left, arounds, maxTurnDeg: maxTurn / DEG, nogoMaxS: nogoMax, tacks: A.tacks, stucks: A.stucks, A };
}
