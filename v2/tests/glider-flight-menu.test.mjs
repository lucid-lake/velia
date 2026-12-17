// The top bar's craft menu's flight rows (v2/ui/crafts.js flightMenu, wired in ui/sail.js): lit by the flight the glider will fly
// (ui/modeSwitch.js proWanted: ?pro wins over Setup's proMode), and none to pick where ?pro pins it or Pro is off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flightMenu, FLIGHT_MODES } from '../ui/crafts.js';
import { proWanted } from '../ui/modeSwitch.js';

const menu = (flags, proOk = true) => {
  const store = new Map([['proMode', false]]), settings = { get: (k) => store.get(k), set: (k, v) => store.set(k, v) };
  return { store, m: flightMenu({ proOk, pinned: flags.pro != null, wanted: () => proWanted(flags, settings), set: (on) => settings.set('proMode', on) }) };
};

test('the craft menu lights the flight the glider flies: ?pro=1 Sim and ?pro=0 Arcade whatever the setting, with no rows to pick', () => {
  for (const [pro, want] of [['1', 'pro'], ['0', 'arcade']]) {
    const { store, m } = menu({ pro });
    for (const set of [false, true]) { store.set('proMode', set); assert.equal(m.flight(), want, `?pro=${pro}, proMode ${set}`); }
    assert.deepEqual(m.flights(), [], `?pro=${pro}: the flight is pinned`);
  }
});

test('with no ?pro the setting is the pick: the rows listed, a pick lit and saved; a phone (no Pro) flies Arcade with no rows', () => {
  const { store, m } = menu({});
  assert.deepEqual(m.flights(), FLIGHT_MODES);
  assert.equal(m.flight(), 'arcade');
  m.fly('pro'); assert.equal(store.get('proMode'), true); assert.equal(m.flight(), 'pro');
  m.fly('arcade'); assert.equal(m.flight(), 'arcade');
  const phone = menu({}, false);
  phone.store.set('proMode', true);
  assert.equal(phone.m.flight(), 'arcade'); assert.deepEqual(phone.m.flights(), []);
});
