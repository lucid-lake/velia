// The station's form: the cockpit wherever the page has one (a desktop, a tablet); a phone has no station (ui/flat.js), and no
// rig or ?panel=dom is none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stationForm } from '../ui/station.js';

test('the station\'s form: the cockpit with a rig and a cockpit, else none', () => {
  assert.equal(stationForm(), 'cockpit');
  assert.equal(stationForm({ rig: false }), 'none');
  assert.equal(stationForm({ cockpit: false }), 'none', '?panel=dom');
});
