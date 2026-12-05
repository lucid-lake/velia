// The determinism cases (refactor Phase 2 step 5): each mode's 120 s scripted run, tick by tick, against the fixture main
// recorded before the shared stepper and the Simulation (tools/sim-record.mjs). The fast suite runs seed 1 of each
// (tests/sim-*.test.mjs), the slow lane the others (tests/slow/sim-*.slow.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstDiff, marksDiff } from './sim-record.mjs';
import { SAME_BITS, NEAR_REL, nearNote } from './math-bits.mjs';

// bit for bit on a runtime with the recording Mac's Math bits; elsewhere the 10 s marks within NEAR_REL (math-bits.mjs)
function check(t, got, want, what) {
  if (SAME_BITS) return assert.equal(firstDiff(got, want), null, what);
  assert.equal(marksDiff(got, want), null, what);
  t.diagnostic(nearNote(what ?? 'the run'));
}
const AS_MAIN = SAME_BITS ? 'every tick bit for bit as main\'s' : `its 10 s marks within ${NEAR_REL} of main's`;

export const fixture = (mode) => JSON.parse(readFileSync(new URL(`../fixtures/sim-${mode}.json`, import.meta.url), 'utf8'));
export const TIERS = { 1: 'medium', 2: 'hard', 3: 'easy' };

// the pure Simulation: the live run's inputs (and world events) replayed with no DOM and no helm code; every tick bit for bit
// (on a runtime with other Math bits, the marks within NEAR_REL: check above)
export function pureCase(mode, seed, run, replay) {
  test(`${mode} seed ${seed}: the pure Simulation on the run's inputs, ${AS_MAIN}`, (t) => {
    const want = fixture(mode)[seed], got = replay(run({ seed, keepInputs: true, ...(mode === 'regatta' ? { tier: TIERS[seed] } : {}) }));
    if (mode === 'regatta') {
      check(t, got.me, want.me, 'our boat');
      check(t, got.wren, want.wren, 'the rival');
    } else check(t, got, want);
  });
}

// the live path: the mode's own code, the frames at the jittery clock; every tick's state bit for bit
export function liveCase(mode, seed, run) {
  test(`${mode} seed ${seed}: the live path's 120 s, ${AS_MAIN}`, (t) => {
    const want = fixture(mode)[seed], got = run({ seed, ...(mode === 'regatta' ? { tier: TIERS[seed] } : {}) });
    if (mode === 'regatta') {
      check(t, got.me, want.me, 'our boat');
      check(t, got.wren, want.wren, 'the rival');
    } else check(t, got, want);
  });
}
