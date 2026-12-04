// Steady hands (the quiet helmsman; v2/ui/steadyHands.js, the hold in v2/sim/boat.js): the code decides it, no Setup row. On, except in Pro and
// in a race; ?pilot= pins it; on, with no input in Sail's default wind she holds the heading she had within 5° for 60 s; off, she wanders;
// any steer input takes over at once and the hold restarts on the new heading.
import test from 'node:test';
import assert from 'node:assert/strict';
import { steadyOn, steadyUrl, STEADY } from '../ui/steadyHands.js';
import { createBoatSim, waterFor, START, STEADY_RAMP_S } from '../sim/boat.js';
import { chillWorld } from '../../src/modes/chill/sim.js';
import { CHILL } from '../../src/sim/modes/chill/params.js';
import { WindField } from '../../src/sim/wind.js';
import { sailWindOptions } from '../sim/wind.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const W = chillWorld({ seed: 1, hour: parseFloat(CHILL.hour) });
const DEG = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const memStore = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

// Sail's start in Sail's default wind (level 3 at 13:00, the gust cells and the profile's shifts), the crew trimming as for the new sailor
function sailBoat(profile = 'new', { crew = true } = {}) {
  const start = { ...START };
  const wind = new WindField({ seed: 1, bay: CURRENT_WATERS.windBay, ...sailWindOptions({}, { hour: 13, start }), sailShifts: profile === 'race' ? 'race' : profile });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: W.terrain.heightAt, wind, start });
  B.assists.crewTrim = crew;
  return B;
}
const run = (B, s, inp = { steer: 0, pull: 0 }, f = null) => { for (let i = 0; i < 60 * s; i++) { B.step(1 / 60, inp, 1 / 60); f?.(B.phys.state, i / 60); } };

test('the policy: on, off in Pro and in a race; ?pilot= pins it', () => {
  assert.equal(steadyOn({}), true);
  assert.equal(steadyOn({ pro: true }), false, 'Pro: off');
  assert.equal(steadyOn({ race: true }), false, 'a race: off');
  assert.equal(steadyOn({ pro: true, race: true, url: true }), true, '?pilot=1 pins it on');
  assert.equal(steadyOn({ url: false }), false, '?pilot=0 pins it off');
  assert.deepEqual([steadyUrl({}), steadyUrl({ pilot: '0' }), steadyUrl({ pilot: '1' })], [null, false, true]);
  assert.equal(STEADY.rampS, STEADY_RAMP_S, 'the grip\'s ramp is one number');
});

test('steady hands on (the default, Sail\'s default wind): let go, she holds the heading she had within 5° for 60 s', () => {
  const B = sailBoat('new');
  B.setPilot(steadyOn({}));
  run(B, 2, { steer: 0.4, pull: 0 });   // a hand on the helm, turning her
  run(B, 1);                            // let go: the grip eases in
  const h0 = B.holdHeading; assert.ok(h0 != null, 'the heading held');
  let worst = 0;
  run(B, 60, undefined, (s) => { worst = Math.max(worst, Math.abs(wrap(s.heading - h0))); });
  assert.ok(worst <= 5 * DEG, `the worst ${(worst / DEG).toFixed(1)}° off the held heading over 60 s`);
});

test('steady hands off (Pro, a race, ?pilot=0): let go, the helm eases amidships and she wanders off her heading', () => {
  for (const [profile, pro] of [['race', false], ['new', true]]) {
    const B = sailBoat(profile, { crew: profile === 'new' });
    B.pro = pro; B.setPilot(steadyOn({ pro, race: profile === 'race' }));
    assert.equal(B.assists.pilot, false, `${profile}${pro ? ' + Pro' : ''}: off`);
    run(B, 2);
    const h0 = B.phys.state.heading; let worst = 0;
    run(B, 60, undefined, (s) => { worst = Math.max(worst, Math.abs(wrap(s.heading - h0))); });
    assert.equal(B.holdHeading, null, 'nothing held');
    assert.ok(worst > 8 * DEG, `${profile}${pro ? ' + Pro' : ''}: she wanders ${(worst / DEG).toFixed(0)}° with no helmsman`);
  }
});

test('any steer input takes over at once; let go, the hold restarts on the new heading (the wheel too)', () => {
  const B = sailBoat('new'); B.setPilot(true);
  run(B, 5);
  const h0 = B.holdHeading;
  B.step(1 / 60, { steer: 1, pull: 0 }, 1 / 60);
  assert.equal(B.holdHeading, null, 'a steering key: the hold lets go that frame');
  assert.ok(B.ctl.rudder > 0, 'and the helm is the hand\'s');
  run(B, 3, { steer: 1, pull: 0 });
  run(B, 0.5);
  const h1 = B.holdHeading;
  assert.ok(h1 != null && Math.abs(wrap(h1 - h0)) > 15 * DEG, `the new heading held (${(wrap(h1 - h0) / DEG).toFixed(0)}° from the old)`);
  run(B, 30);
  assert.ok(Math.abs(wrap(B.phys.state.heading - h1)) < 6 * DEG, 'and kept');
  B.station({ helm: -0.4 }); run(B, 1);
  assert.equal(B.holdHeading, null, 'the wheel in the hand: no hold');
  B.station({ helm: null }); run(B, 0.2);
  assert.ok(B.holdHeading != null, 'let go of the wheel: held again');
});
