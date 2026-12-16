// The arcade's "never stuck", the whole sweep (v2/tests/glider-arcade.test.mjs runs its sample, SAMPLE, in the fast suite): each craft
// (para, hang, sailplane) hands off for 3 minutes in calm air with the arcade's lift, from every start's launch and from 25 m over the
// water there on four headings at the floor speed, never touches the ground (v2/tests/helpers/arcadeStarts.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, touched } from '../helpers/arcadeStarts.mjs';

test(`never stuck: all ${ALL.length} runs, every craft from every start's launch and over the water on four headings, still flying at 3 minutes`, () => {
  assert.deepEqual(touched(ALL), []);
});
