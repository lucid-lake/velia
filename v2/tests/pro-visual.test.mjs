// Pro is only a look: the PRO recess, the dials' Pro readouts and the H list's Pro rows. Pro on or off, the boat sails the same.
// One test per sailing behaviour that once read Pro (the pilot's held course, the beginner's tack carry, the let-fly hand-off,
// Sail's wind shifts, steady hands): 60 s of the same inputs on the same seed, Pro off throughout against Pro on throughout and
// Pro flipped every 10 s, through every seam the page has for Pro (the boat's own `pro`, ui/steadyHands.js steadyOn, the shift
// profile v2/sim/wind.js sailShiftProfile, re-read each frame as main.js does). The track, heel, speed, sheets, trims, rudder and
// the pilot's heading must match within float noise, frame by frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatSim, waterFor, START } from '../sim/boat.js';
import { steadyWind, KN } from '../../src/sim/boat.js';
import { steadyOn } from '../ui/steadyHands.js';
import { sailWindOptions, sailShiftProfile } from '../sim/wind.js';
import { WindField } from '../../src/sim/wind.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { chillWorld } from '../../src/modes/chill/sim.js';
import { CHILL } from '../../src/sim/modes/chill/params.js';

const DEG = Math.PI / 180, DT = 1 / 60, SPAN = 60, EPS = 1e-9;
const W = chillWorld({ seed: 1, hour: parseFloat(CHILL.hour) });
const steady = (kn, fromDeg) => ({ sample: (x, z, t) => steadyWind(kn * KN, fromDeg)(x, z, t) });
const settingsOf = (o) => ({ get: (k) => o[k] });

// Pro over the run: off throughout, on throughout, or flipped every 10 s (on first)
const PLANS = { off: () => false, on: () => true, flip: (t) => Math.floor(t / 10) % 2 === 0 };

// Pro through every seam the page has for it, as ui/sail.js (setPro, the steady-hands rule each frame) and main.js (the shift profile
// each frame) apply it; B.pro is the boat's old seam (the boat reads none now: if one comes back, these tests see it)
function applyPro(B, pro, { wind = null, settings = null } = {}) {
  B.pro = pro;
  const sh = steadyOn({ pro, race: false, url: null });
  if (!!B.assists.pilot !== sh) B.setPilot(sh);
  if (wind?.sailShifts) { const sp = sailShiftProfile({ flags: {}, mode: 'sail', settings, pro }); if (sp !== wind.sailShifts.profile) wind.sailShifts.setProfile(sp, B.t); }
}

const snap = (B) => {
  const s = B.state, c = B.ctl;
  return [s.x, s.z, s.heading, s.heel, s.sog, s.u, s.boomAngle, s.jibSheet, c.sheet, c.jibTrim, c.jibSide, c.rudder,
    c.traveller, c.twist, c.backstay, c.jibLead, B.holdHeading, B.assists.pilot, B.free.main, B.free.jib];
};
const NAMES = ['x', 'z', 'heading', 'heel', 'sog', 'u', 'boom', 'jibSheet', 'sheet', 'jibTrim', 'jibSide', 'rudder',
  'traveller', 'twist', 'backstay', 'jibLead', 'pilotHeading', 'pilot', 'freeMain', 'freeJib'];

// one 60 s run: make() → { B, wind?, settings? }; inputs(t, B) → { steer, pull, station? } each frame; returns every frame's snap
function run(make, inputs, plan) {
  const ctx = make(), { B } = ctx, out = [];
  for (let i = 0; i < SPAN / DT; i++) {
    const t = i * DT;
    applyPro(B, PLANS[plan](t), ctx);
    const inp = inputs(t, B);
    if (inp.station) B.station(inp.station);
    B.step(DT, { steer: inp.steer ?? 0, pull: inp.pull ?? 0 }, DT);
    out.push(snap(B));
  }
  return out;
}

function sameBoat(a, b, label) {
  for (let i = 0; i < a.length; i++) for (let k = 0; k < NAMES.length; k++) {
    const x = a[i][k], y = b[i][k];
    const same = typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= EPS * Math.max(1, Math.abs(x)) : x === y;
    if (!same) assert.fail(`${label}: ${NAMES[k]} differs at ${(i * DT).toFixed(2)} s (${x} vs ${y})`);
  }
}

function proChangesNothing(make, inputs, why) {
  const off = run(make, inputs, 'off');
  sameBoat(off, run(make, inputs, 'on'), `${why}, Pro on`);
  sameBoat(off, run(make, inputs, 'flip'), `${why}, Pro flipped every 10 s`);
  return off;
}

test('the pilot\'s held course: let go close to head to wind, Pro on or off she is held at the same heading (bearing away to 40°)', () => {
  const make = () => ({ B: createBoatSim({ water: waterFor(() => 0), wind: steady(12, 0), start: { x: 0, z: 0, headingDeg: 15, speed: 2 } }) });
  const off = proChangesNothing(make, (t) => ({ steer: t < 0.5 ? -1 : 0 }), 'held course');
  const held = off[Math.round(1 / DT)][16];
  assert.ok(held != null && Math.abs(held) > 30 * DEG, `the course held is off the wind (${(held / DEG).toFixed(1)}°)`);
});

test('the beginner\'s tack carry: a tack let go mid-turn is carried through, Pro on or off', () => {
  const make = () => ({ B: createBoatSim({ water: waterFor(() => 0), wind: steady(12, 0), start: { x: 0, z: 0, headingDeg: 45, speed: 3.5 } }) });
  let letGo = Infinity;
  const inputs = (t, B) => {
    if (t < 3) return {};
    if (t < letGo && Math.abs(B.state.trueWind?.angle ?? 1) > 25 * DEG) return { steer: -1 };
    if (letGo === Infinity) letGo = t;
    return {};
  };
  const runs = ['off', 'on', 'flip'].map((p) => { letGo = Infinity; return run(make, inputs, p); });
  sameBoat(runs[0], runs[1], 'tack carry, Pro on'); sameBoat(runs[0], runs[2], 'tack carry, Pro flipped every 10 s');
  const twaEnd = runs[0].at(-1)[2];   // heading: on the new tack, the bow west of the wind
  assert.ok(twaEnd < 0, `carried through onto the new tack (heading ${(twaEnd / DEG).toFixed(1)}°)`);
});

test('the let-fly hand-off: dragged past the stops, let fly, ground back and drawing again, Pro on or off the same hand-off', () => {
  const make = () => ({ B: createBoatSim({ water: waterFor(() => 0), wind: steady(12, 0), start: { x: 0, z: 0, headingDeg: 60, speed: 3 }, flags: { hand: '1' } }) });
  const fly = (side) => ({ main: side === 'main', jib: side === 'jib' });
  const at = (t, s) => Math.round(t / DT) === Math.round(s / DT);
  const inputs = (t) => {
    if (t >= 3 && t < 8) return { station: { main: -0.03 } };   // the main's winch dragged out, on past its stop
    if (t >= 8 && t < 8.3) return { pull: 1 };   // the main sheeted in off its stop: eased, a setting of the player's own
    if (at(t, 10)) return { station: { fly: fly('jib') } };   // the jib let fly with the main in: the crew keeps the main trimmed
    if (at(t, 12)) return { station: { fly: fly('main') } };
    if (at(t, 20)) return { station: { fly: fly('jib') } };   // a click on the free jib: ground back, then the crew takes it once it draws
    if (at(t, 24)) return { station: { fly: fly('main') } };   // a click on the free main: ground back
    if (t >= 30 && t < 31.5) return { station: { jib: -0.03 } };   // the jib's winch dragged out, on past its stop (the jib is the hand's now)
    if (at(t, 33)) return { station: { fly: fly('jib') } };   // let fly from its stop (the setting it flew from)
    if (at(t, 42)) return { station: { fly: fly('jib') } };   // ground back: in from the stop to the crew's match, until it draws
    if (t >= 50 && t < 52) return { pull: 1 };
    return {};
  };
  const off = proChangesNothing(make, inputs, 'let fly');
  assert.ok(off.some((r) => r[19] === true), 'the jib flew');
  assert.ok(off.some((r) => r[18] === true), 'the main flew');
  const jibAt = (s) => off[Math.round(s / DT)][9];
  assert.ok(jibAt(45) < jibAt(42.05) - 0.05, `the owned jib ground back in (${jibAt(42.05).toFixed(3)} → ${jibAt(45).toFixed(3)} rad)`);
});

test('Sail\'s wind shifts: Pro on or off the same profile blows (the player\'s experience picks it)', () => {
  const settings = settingsOf({ profile: 'sail', welcomed: true });
  const make = () => {
    const start = { ...START };
    const wind = new WindField({ seed: 1, bay: CURRENT_WATERS.windBay, ...sailWindOptions({}, { hour: 13, start }), sailShifts: sailShiftProfile({ mode: 'sail', settings }) });
    return { B: createBoatSim({ water: waterFor(() => 0), heightAt: W.terrain.heightAt, wind, start }), wind, settings };
  };
  proChangesNothing(make, (t) => ({ steer: t % 20 < 1 ? 0.5 : 0 }), 'wind shifts');
  for (const profile of ['new', 'sail', 'race']) {
    const s = settingsOf({ profile, welcomed: true });
    assert.equal(sailShiftProfile({ mode: 'sail', settings: s, pro: true }), sailShiftProfile({ mode: 'sail', settings: s, pro: false }), `${profile}: Pro picks no profile`);
  }
});

test('steady hands: let go, the quiet helmsman holds her, Pro on or off', () => {
  const make = () => {
    const start = { ...START };
    const wind = new WindField({ seed: 1, bay: CURRENT_WATERS.windBay, ...sailWindOptions({}, { hour: 13, start }), sailShifts: 'sail' });
    return { B: createBoatSim({ water: waterFor(() => 0), heightAt: W.terrain.heightAt, wind, start }) };
  };
  const off = proChangesNothing(make, (t) => ({ steer: t < 2 ? 0.4 : 0 }), 'steady hands');
  assert.ok(off.every((r) => r[17] === true), 'the let-go pilot on throughout');
  assert.equal(steadyOn({ pro: true }), steadyOn({ pro: false }), 'the rule reads no Pro');
});
