// The opening's worst case from the physics (sim/birthApproach.js TURNS): the real boat sim on deep water, for each angle off the
// wind and each wind up to 12 m/s, held on her heading for each of SETTLE_S (in a blow she surges and rounds up, and a turn started
// at the wrong moment first goes the wrong way: 26° at 11 m/s, 104° off), then turned as the shallow-water assist turns her (the
// pilot to a new heading: 100° away from the wind, and up to 100° toward it, never closer than 45°). Per angle: her top speed (m/s), and her
// turning circle (m: the farthest she gets from where the turn starts, until she is within 10° of the new heading). A heading she
// cannot hold within 10°, or a turn she does not finish in TURN_S, is null: no turning circle. The worst over the winds. And the
// least wind (of LIGHT, m/s) in which she keeps the assist's look awake: held on the angle LIGHT_S, never under 1.5 × ASSIST.minSog
// over its last 30 s (slower, the assist sees nothing and she drifts in).
//   node v2/tests/helpers/birthTurns.mjs   prints the table for TURNS (v2/tests/birth-approach.test.mjs holds the two equal)
import { createBoatSim, waterFor } from '../../sim/boat.js';
import { steadyWind } from '../../../src/sim/boat.js';
import { TURNS } from '../../sim/birthApproach.js';
import { ASSIST } from '../../../src/sim/boat/shoalAssist.js';

const DEG = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), SETTLE_S = [20, 25, 30, 35, 40], TURN_S = 30, LIGHT = [1, 1.5, 2, 2.5, 3, 4, 5], LIGHT_S = 240;
const sim = (ws, off) => createBoatSim({ water: waterFor(() => 0), heightAt: () => -60, wind: { sample: (x, z, t) => steadyWind(ws, 0)(x, z, t) }, start: { x: 0, z: 0, headingDeg: off, speed: 2.75 } });
function slowest(ws, off) {
  const B = sim(ws, off), s = B.phys.state; B.holdCourse(off * DEG);
  let v = Infinity;
  for (let i = 0; i < LIGHT_S * 60; i++) { B.step(1 / 60, { steer: 0, pull: 0 }); if (i >= (LIGHT_S - 30) * 60) v = Math.min(v, Math.hypot(s.u, s.v)); }
  return v;
}
function run(ws, off, turnDeg, settleS) {
  const B = sim(ws, off), s = B.phys.state; B.holdCourse(off * DEG);
  let v = 0, drift = 0;
  for (let i = 0; i < settleS * 60; i++) { B.step(1 / 60, { steer: 0, pull: 0 }); v = Math.max(v, Math.hypot(s.u, s.v)); if (i > 5 * 60) drift = Math.max(drift, Math.abs(wrap(s.heading - off * DEG))); }
  if (drift > 10 * DEG) return { v, turnM: null, lagS: null };
  const x0 = s.x, z0 = s.z, h0 = s.heading, to = s.heading + turnDeg * DEG; B.holdCourse(to);
  let r = 0, lagS = null;
  for (let i = 0; i < TURN_S * 60; i++) {
    B.step(1 / 60, { steer: 0, pull: 0 }); v = Math.max(v, Math.hypot(s.u, s.v)); r = Math.max(r, Math.hypot(s.x - x0, s.z - z0));
    if (lagS == null && wrap(s.heading - h0) * Math.sign(turnDeg) >= 10 * DEG) lagS = (i + 1) / 60;
    if (Math.abs(wrap(to - s.heading)) < 10 * DEG) return { v, turnM: r, lagS };
  }
  return { v, turnM: null, lagS: null };
}
// → TURNS' rows: [offDeg, top speed m/s, turning circle m or null, least wind m/s or null, the turn's lag s or null], at 0.1 (the
// least wind and the lag only where she has a turning circle; the lag: from the pilot's new heading until she is 10° on her way to
// it, the round-up included; light: false leaves the least wind null)
export function measureTurns({ winds = TURNS.winds, offs = TURNS.rows.map((r) => r[0]), settles = SETTLE_S, light = true } = {}) {
  return offs.map((off) => {
    let v = 0, turnM = 0, lagS = 0;
    for (const ws of winds) for (const t of [100, -Math.min(100, off - 45)]) for (const st of settles) {
      if (turnM == null) break;   // no turning circle at this angle: nothing more to learn
      const r = run(ws, off, t, st); v = Math.max(v, r.v);
      turnM = r.turnM == null ? null : Math.max(turnM, r.turnM); lagS = Math.max(lagS, r.lagS ?? 0);
    }
    const lag = turnM == null ? null : Math.ceil(lagS * 10) / 10;
    if (!light) return [off, Math.ceil(v * 10) / 10, turnM == null ? null : Math.ceil(turnM * 10) / 10, null, lag];
    const least = turnM == null ? null : LIGHT.find((ws) => slowest(ws, off) >= 1.5 * ASSIST.minSog) ?? null;
    return [off, Math.ceil(v * 10) / 10, turnM == null ? null : Math.ceil(turnM * 10) / 10, least, lag];
  });
}
if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(measureTurns()));   // the rows to 180°: the assist's new heading is read on them too
