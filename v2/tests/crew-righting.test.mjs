// The crew's weight is real physics (v2/sim/crewWeight.js, wired into v2/sim/boat.js): the helmsman (80 kg) and the crew (60 kg)
// add m · g · x · cos φ to the roll. Sitting to windward, she takes heel off: the steady heel on a 12 kn beam reach drops by about
// what the righting curve says her moment is worth (measured within 0.6-1.1 of it: the sails' moment changes a little with the heel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { CREW_WEIGHT, CREW_ENGINE_SEAT, crewRestX, crewMoment, createCrewWeight } from '../sim/crewWeight.js';
import { rightingArm } from '../../src/sim/boat.js';
import { WindField } from '../../src/sim/wind.js';

const DEG = Math.PI / 180, G = 9.81;
function sail({ crew, kn = 12, headingDeg = 90, T = 60 }) {
  const w = new WindField({ seed: 1, base: { dirDeg: 0, speedMs: kn * 0.514444 }, gust: { strength: 0 }, shift: { deg: 0 } });
  const B = createBoatSim({ water: waterFor(() => 0), wind: w, start: { x: 0, z: 0, headingDeg, speed: 3 }, crew });
  let h = 0, n = 0, M = 0;
  for (let t = 0; t < T; t += 1 / 60) { const s = B.step(1 / 60); if (t > T - 20) { h += s.heel; M += B.crewWeight?.M ?? 0; n++; } }
  return { heel: h / n, M: M / n, B };
}

test('the moment: 60 kg on the windward seat at 15° of heel is about 590-650 N·m; the helmsman\'s low hip a little the other way', () => {
  const x = crewRestX(-1, 15 * DEG), M = crewMoment(15 * DEG, [[CREW_WEIGHT.crew.kg, x]]);
  console.log(`crew at x ${x.toFixed(2)} m: ${M.toFixed(0)} N·m at 15°`);
  assert.ok(M < -590 && M > -650, `${M.toFixed(0)} N·m`);
  const W = createCrewWeight(); for (let i = 0; i < 600; i++) W.step(1 / 60, { heel: 15 * DEG, boomAngle: 0.4, apparentWind: { angle: -60 * DEG } });
  assert.ok(W.state.x.helm > 0.05, 'his hips to leeward (the low, starboard side)');
  assert.ok(W.state.M < 0 && W.state.M > -650, `both: ${W.state.M.toFixed(0)} N·m, against the heel`);
});

test('crew to windward reduces the steady heel on a 12 kn beam reach by about what the righting curve says', () => {
  const off = sail({ crew: false }), on = sail({ crew: true }), P = on.B.phys.P, disp = P.mass * G * P.gm;
  // the heel that balances the same sail moment less the crew's: arm(φ_on) = arm(φ_off) − |M| / (Δ · GM)
  const want = rightingArm(Math.abs(off.heel), P) - Math.abs(on.M) / disp;
  let lo = 0, hi = Math.abs(off.heel); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (rightingArm(m, P) < want) lo = m; else hi = m; }
  const pred = (Math.abs(off.heel) - lo) / DEG, got = (Math.abs(off.heel) - Math.abs(on.heel)) / DEG;
  console.log(`12 kn beam reach: heel ${(Math.abs(off.heel) / DEG).toFixed(2)}° empty → ${(Math.abs(on.heel) / DEG).toFixed(2)}° crewed (crew ${on.M.toFixed(0)} N·m); predicted −${pred.toFixed(2)}°, got −${got.toFixed(2)}°`);
  assert.ok(Math.sign(on.M) === -Math.sign(off.heel), 'the crew\'s moment is against the heel');
  assert.ok(got > 0.6 * pred && got < 1.1 * pred, `the heel dropped ${got.toFixed(2)}° (the curve says ${pred.toFixed(2)}°)`);
});

test('a tack moves her weight across: the moment changes sign within the crossing', () => {
  const W = createCrewWeight(), st = (heel, aw) => ({ heel: heel * DEG, boomAngle: -Math.sign(aw) * 0.4, apparentWind: { angle: aw * DEG } });
  for (let i = 0; i < 300; i++) W.step(1 / 60, st(10, -45));
  const before = W.state.M; for (let i = 0; i < 300; i++) W.step(1 / 60, st(-10, 45));
  assert.ok(before < 0 && W.state.M > 0, `${before.toFixed(0)} → ${W.state.M.toFixed(0)} N·m`);
  // under engine with the jib furled the bow through the wind moves no one
  const E = createCrewWeight(); for (let i = 0; i < 300; i++) E.step(1 / 60, { ...st(1, -45), furl: 1 });
  const s0 = E.state.side; for (let i = 0; i < 300; i++) E.step(1 / 60, { ...st(-1, 45), furl: 1 });
  assert.equal(E.state.side, s0, 'under engine she stays on her side');
  const seatM = CREW_WEIGHT.crew.kg * CREW_WEIGHT.g * CREW_ENGINE_SEAT.x;
  assert.ok(Math.abs(E.state.M - seatM) < 5, `under engine, the jib furled: her weight on the engine seat (${E.state.M.toFixed(1)} N·m, the seat's ${seatM.toFixed(1)})`);
});
