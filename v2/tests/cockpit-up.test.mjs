// The cockpit-up rule (v2/ui/cockpitUp.js): what asks for the desktop's drawn cockpit on screen (the helm line, ui/sail.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cockpitUp } from '../ui/cockpitUp.js';

test('the cockpit up: Sail and Regatta with the drawn cockpit; not folded, Clear, Instruments, Cruise, Tessie, under a menu; the helm view keeps it', () => {
  const up = { form: 'cockpit', stationShown: true, fold: false, preset: 'full', modeDials: true, played: false };
  assert.equal(cockpitUp(up), true, 'Full');
  assert.equal(cockpitUp({ ...up, preset: 'calm' }), true, 'Calm');
  assert.equal(cockpitUp({ ...up, fold: true }), false, 'folded (the tab, H)');
  assert.equal(cockpitUp({ ...up, preset: 'clear' }), false, 'Clear');
  assert.equal(cockpitUp({ ...up, preset: 'instruments' }), false, 'Instruments');
  assert.equal(cockpitUp({ ...up, modeDials: false }), false, 'Cruise');
  assert.equal(cockpitUp({ ...up, played: true }), false, 'Tessie');
  assert.equal(cockpitUp({ ...up, stationShown: false }), false, 'a menu or a page over it');
  assert.equal(cockpitUp({ ...up, form: 'thumb' }), false, 'a phone (no drawn cockpit)');
  assert.equal(cockpitUp({ ...up, form: 'grid' }), false, 'the grid form');
});
