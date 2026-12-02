// the chart's track breaks at a jump (a new birthplace, a move by the storm): no line across water she never sailed
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackJump, TRACK_JUMP_M } from '../ui/chart/liveChart.js';

test('a jump between track points breaks the line; a sailed step does not', () => {
  assert.equal(trackJump({ x: 0, z: 0 }, { x: 20, z: 0 }), false);                  // one thinned step
  assert.equal(trackJump({ x: 0, z: 0 }, { x: 0, z: TRACK_JUMP_M - 1 }), false);
  assert.equal(trackJump({ x: -2000, z: 300 }, { x: 9000, z: -1200 }), true);       // Off Fannette to Off Ski Run
});
