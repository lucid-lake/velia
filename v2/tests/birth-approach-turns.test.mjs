// The opening's worst-case table (sim/birthApproach.js TURNS) against the physics: rows re-measured on the real boat sim
// (helpers/birthTurns.mjs) equal the table's, a row with a turning circle and one without. The whole table: node
// v2/tests/helpers/birthTurns.mjs (about a minute).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TURNS } from '../sim/birthApproach.js';
import { measureTurns } from './helpers/birthTurns.mjs';

test('TURNS: the rows at 100°, 105° and 120° off are the physics\' own (top speed, turning circle, least wind, lag)', () => {
  const offs = [100, 105, 120];
  assert.deepEqual(measureTurns({ offs }), offs.map((o) => [...TURNS.rows.find((r) => r[0] === o)]));
});
