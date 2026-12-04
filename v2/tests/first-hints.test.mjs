// The first sail's new lines (v2/ui/firstHints.js): H1 the keyboard's steer and trim line, H2 NAV after 90 s of steering, H3 the way
// out of irons, each said once ever by the lean skipper; and Tessie's story line at her first entry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { h1Line, h2Line, h3Line, headToWind, createFirstHints, FIRST, KIND } from '../ui/firstHints.js';
import { assistState } from '../ui/assist.js';
import { createLeanSkipper, classOf, TIP } from '../ui/leanSkipper.js';
import { LINES } from '../sim/tessiePlay.js';
import { KEY_ROWS } from '../ui/keyMap.js';

test('the words: the caps come from the key map, a finger reads Tap', () => {
  assert.equal(h1Line(), 'Steer with A and D. W and S trim the main; the crew trims for you.');
  assert.equal(h2Line(), 'Tired of steering? Click NAV on the wheel and she holds her course.');
  assert.equal(h2Line({ touch: true }), 'Tap NAV and she holds her course.');
  // in irons long enough for this line, the round key says FREE (ui/assist.js): Space runs FREE, so the line says so
  const word = assistState({ trueWind: { angle: 0, speed: 6 }, sog: 0, furl: 0 }, { stuckS: FIRST.ironsS }).word;
  assert.equal(word, 'FREE');
  assert.equal(h3Line({ word }), 'In irons. Press Space (FREE), or bear away.');
  assert.doesNotMatch(h3Line({ word }), /tack/i, 'never "tack" while Space frees her');
  assert.equal(h3Line({ touch: true, word }), 'In irons. Tap FREE, or steer away.');
  const row = (id) => KEY_ROWS.find((r) => r.id === id).k;
  assert.deepEqual(row('steer'), ['A', 'D']); assert.deepEqual(row('main'), ['W', 'S']); assert.deepEqual(row('tack'), ['Space']);
  assert.equal(LINES.story, 'Locals call her Tessie. Nobody has proved she’s real. Stay out of sight.');
});

const wind = (deg, o = {}) => ({ trueWind: { angle: deg * Math.PI / 180 }, furl: 0, ...o });
const ctx = (o = {}) => ({ sailing: true, steering: true, open: true, mark: false, pilot: false, race: false, wind: { s: wind(90) }, ...o });

test('H2: 90 s of the player\'s own steering in open water with no mark, no race, no pilot', () => {
  const h = createFirstHints();
  let r;
  for (let i = 0; i < 89; i++) r = h.step(1, ctx());
  assert.equal(r.nav, false, 'not at 89 s');
  assert.equal(h.step(1, ctx()).nav, true, 'at 90 s');
  assert.equal(FIRST.steerS, 90);
  // steering that is not the player's, a mark, a race, the basin, a hand off the helm: the clock does not run
  for (const [name, c] of [['pilot', { pilot: true }], ['race', { race: true }], ['mark', { mark: true }], ['basin', { open: false }], ['hands off', { steering: false }], ['not Sail', { sailing: false }]]) {
    const g = createFirstHints(); let k; for (let i = 0; i < 200; i++) k = g.step(1, ctx(c));
    assert.equal(k.nav, false, name);
  }
  // a mark set after the clock ran: no line
  const m = createFirstHints(); for (let i = 0; i < 100; i++) m.step(1, ctx());
  assert.equal(m.step(1, ctx({ mark: true })).nav, false);
});

test('H3: head to wind with the sails up and the engine off for 4 s, and only then', () => {
  assert.equal(headToWind(wind(10)), true);
  assert.equal(headToWind(wind(31.9)), true);
  assert.equal(headToWind(wind(32.1)), false);
  assert.equal(headToWind(wind(-20)), true, 'either tack');
  assert.equal(headToWind(wind(10, { furl: 1 })), false, 'sails down');
  assert.equal(headToWind(wind(10), { engine: true }), false);
  assert.equal(headToWind(wind(10), { aground: true }), false);
  assert.equal(headToWind(wind(10), { held: true }), false, 'anchored or moored');
  const h = createFirstHints();
  const c = (deg, o) => ctx({ wind: { s: wind(deg) }, ...o });
  for (let i = 0; i < 3; i++) assert.equal(h.step(1, c(5)).irons, false);
  assert.equal(h.step(1, c(5)).irons, true, 'at 4 s');
  h.step(1, c(90)); assert.equal(h.clocks.ironsT, 0, 'the clock resets when she bears away');
  const p = createFirstHints(); for (let i = 0; i < 10; i++) assert.equal(p.step(1, c(5, { pilot: true })).irons, false, 'never under a pilot');
  const r = createFirstHints(); for (let i = 0; i < 10; i++) assert.equal(r.step(1, c(5, { race: true })).irons, false, 'never in a race');
});

test('each line is a TIP: said once ever, never mid-manoeuvre, and remembered across a reload', () => {
  for (const k of [KIND.nav, KIND.irons, 'tip.tessie.story']) assert.equal(classOf(k), TIP, k);
  const mem = new Map(); const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let busy = false;
  const lean = createLeanSkipper({ storage, busy: () => busy });
  lean.update(30, {});
  busy = true;
  assert.equal(lean.gate(KIND.nav), false, 'a tack under way holds it');
  busy = false;
  assert.equal(lean.gate(KIND.nav), true, 'said');
  assert.ok(lean.state.seen.includes(KIND.nav));
  lean.update(60, {});
  assert.equal(lean.gate(KIND.nav), false, 'never twice');
  const again = createLeanSkipper({ storage }); again.update(60, {});
  assert.equal(again.gate(KIND.nav), false, 'not after a reload either');
  assert.equal(again.gate(KIND.irons), true, 'another line is still its own');
});
