// The autopilot button's one name (owner, 2026-11-17: "rename the button to NAV"; v2/ui/pilotLabel.js): every place the player reads
// it (the Keys page and the hold-H list, the phone's loading tips) takes PILOT_LABEL, and none still says AUTO or Auto for the button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PILOT_LABEL } from '../ui/pilotLabel.js';
import { KEY_ROWS, KEY_SCREEN, KEY_FLAT } from '../ui/keyMap.js';
import { TIPS } from '../ui/loadFacts.js';

test('NAV, from one constant: the Keys page row, the steer row and the loading tip; no AUTO left', () => {
  assert.equal(PILOT_LABEL, 'NAV');
  assert.equal(KEY_SCREEN.find((c) => c.id === 'pilot').name, PILOT_LABEL, 'the cockpit picture\'s callout');
  assert.equal(KEY_FLAT.find((c) => c.id === 'flat-auto').name, PILOT_LABEL, 'the phone picture\'s callout');
  assert.equal(KEY_ROWS.find((r) => r.id === 'nav').v, `${PILOT_LABEL} on, off`, 'N\'s row');
  assert.ok(![...KEY_ROWS, ...KEY_SCREEN, ...KEY_FLAT].some((r) => /\bAUTO\b/.test(`${r.v ?? r.name} ${r.g ?? ''} ${r.mouse ?? ''} ${r.touch ?? ''}`)), 'no AUTO on the Keys page');
  assert.ok(TIPS.some((t) => t.startsWith(`Tap ${PILOT_LABEL},`)), 'the phone\'s tip names it');
  assert.ok(!TIPS.some((t) => /\bAuto\b/.test(t)), 'no Auto in the tips');
});
