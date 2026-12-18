// The hands-off landing, the whole sweep (v2/tests/glider-play.test.mjs runs its sample, SAMPLE, in the fast suite): each craft (para,
// hang, sailplane) hands off in calm air from every start's launch and from 25 m over the water there on four headings at its trim
// speed comes down no harder than a clean landing (v2/tests/helpers/glideStarts.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, hard } from '../helpers/glideStarts.mjs';

test(`hands off: all ${ALL.length} runs, every craft from every start's launch and over the water on four headings, come down softly`, () => {
  assert.deepEqual(hard(ALL), []);
});
