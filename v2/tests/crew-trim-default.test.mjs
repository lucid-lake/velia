// The crew trims from the start, no Setup row: with no flag the crew trims the main; the player's first W/S takes it for the
// voyage (no hand-back on idle time); a fresh start (B.place) gives it back; a stored crewTrim 'off' (v1's choice) cannot keep the crew's
// hands off; ?hand=1 keeps the sheets in the player's hands (tests, captures) and ?hand=0 gives them to the crew.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatSim, waterFor, START } from '../sim/boat.js';
import { chillWorld } from '../../src/modes/chill/sim.js';
import { CHILL } from '../../src/sim/modes/chill/params.js';
import { WindField } from '../../src/sim/wind.js';
import { sailWindOptions } from '../sim/wind.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createSettings } from '../../src/ui/settings.js';
import { v2Settings } from '../ui/retiredSettings.js';
import { applySetup } from '../ui/setup.js';

const W = chillWorld({ seed: 1, hour: parseFloat(CHILL.hour) });
function boat(flags = {}) {
  const start = { ...START };
  const wind = new WindField({ seed: 1, bay: CURRENT_WATERS.windBay, ...sailWindOptions({}, { hour: 13, start }), sailShifts: 'new' });
  return createBoatSim({ water: waterFor(() => 0), heightAt: W.terrain.heightAt, wind, start, flags });
}
const run = (B, s, inp = { steer: 0, pull: 0 }) => { for (let i = 0; i < 60 * s; i++) B.step(1 / 60, inp, 1 / 60); };

test('no flag: the crew trims the main; one W press takes it; 60 s idle does not hand it back; a fresh start does', () => {
  const B = boat();
  assert.equal(B.assists.crewTrim, true, 'on from the start');
  const taken = []; B.onTakeOver = (w) => taken.push(w);
  run(B, 5);
  assert.deepEqual(B.owned, { main: false, head: false, jib: false, traveller: false, twist: false, backstay: false, jibLead: false }); assert.equal(B.ctl.sheet, null, 'the crew\'s sheet: no hand value');
  run(B, 0.3, { steer: 0, pull: 1 });
  assert.equal(B.owned.main, true, 'the first W takes the main'); assert.deepEqual(taken, ['main'], 'the skipper hears it once');
  assert.equal(typeof B.ctl.sheet, 'number', 'from here the sheet is the player\'s');
  const sheet = B.ctl.sheet;
  run(B, 60);
  assert.equal(B.owned.main, true, '60 s idle: still the player\'s'); assert.ok(Math.abs(B.ctl.sheet - sheet) < 1e-9, 'the sheet stays where it was left');
  run(B, 0.3, { steer: 0, pull: -1 }); assert.deepEqual(taken, ['main'], 'no second take-over line');
  B.place({ x: START.x, z: START.z, headingDeg: 0, speed: 0 });
  assert.deepEqual(B.owned, { main: false, head: false, jib: false, traveller: false, twist: false, backstay: false, jibLead: false }, 'a fresh start gives it back');
  run(B, 2); assert.equal(B.ctl.sheet, null, 'the crew trims again');
});

test('a stored crewTrim off (v1\'s choice) still starts with the crew on; Setup\'s wiring leaves the boat alone', () => {
  const st = { m: new Map([['lakeshore.settings.v1', JSON.stringify({ _v: 2, crewTrim: false })]]), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const raw = createSettings({ storage: st }), settings = v2Settings(raw);
  assert.equal(raw.get('crewTrim'), false); assert.equal(settings.get('crewTrim'), true);
  const B = boat();
  applySetup({ settings: raw });
  assert.equal(B.assists.crewTrim, true);
  run(B, 3); assert.equal(B.ctl.sheet, null);
});

test('?hand=1 keeps the sheets in the hand, ?hand=0 gives them to the crew', () => {
  assert.equal(boat({ hand: '1' }).assists.crewTrim, false);
  assert.equal(boat({ hand: '0' }).assists.crewTrim, true);
  const B = boat({ hand: '1' }); run(B, 2); assert.equal(typeof B.ctl.sheet, 'number', 'by hand: the sheet is a number from the start');
});
