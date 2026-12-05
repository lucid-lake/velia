// The snapshot gate (refactor round 2, Phase C step 5): the Simulation's
// snapshot text, byte for byte, over the recorded voyages. Each mode × seed runs its live path once (keepInputs), replays
// the inputs on the pure Simulation and takes encodeState(sim.snapshot()) at ticks 600 (10 s) and 7200 (120 s); Sail
// also takes the live controls' own Simulation at the end. tests/fixtures/sim-snapshots.json holds each text's sha-256
// and byte length, recorded on the reference commit, and each text itself (tools/sim-snapshots.mjs --texts, which keeps a
// text only when it has the pinned digest): byte for byte on a runtime with the recording Mac's Math bits, every number
// within NEAR_REL elsewhere (math-bits.mjs). The modes are passed in (run, replay): Sail runs on the small test lake
// and Cruise on the real one, so one process holds one mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { encodeState, decodeState } from '../../src/sim/sail/simulation.js';
import { nearDiff } from '../../tools/near.mjs';
import { SAME_BITS, NEAR_REL, nearNote } from './math-bits.mjs';
import { TIERS } from './cases-sim.mjs';

export const SNAP_TICKS = [600, 7200];
export const TEXT_KEY = 'sail/1/600';   // the one snapshot kept as text
export const FIXTURE_URL = new URL('../fixtures/sim-snapshots.json', import.meta.url);
export const digest = (text) => ({ sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) });

// the run with its inputs (and, for Sail, the live controls' snapshot)
export function recordRun(mode, seed, run) {
  return run({ seed, keepInputs: true, ...(mode === 'regatta' ? { tier: TIERS[seed] } : {}), ...(mode === 'sail' ? { liveSnap: true } : {}) });
}

// { 600: text, 7200: text, live?: text } for one recorded run; opts go to the replay (Sail's vessel)
export function snapshotTexts(mode, r, replay, opts = {}) {
  const out = {};
  for (const at of SNAP_TICKS) out[at] = encodeState(replay(r, { ...opts, at }).sim.snapshot());
  if (r.liveSnap) out.live = r.liveSnap;
  return out;
}

// a snapshot text against a recorded one (the fixture keeps each text whose digest it pins: tools/sim-snapshots.mjs
// --texts), every number within NEAR_REL: the compare on a machine with other Math bits (math-bits.mjs)
export const snapshotNear = (text, recorded) =>
  (recorded === undefined ? 'no recorded text' : nearDiff(decodeState(text), decodeState(recorded), { rel: NEAR_REL }));

export const readFixture = () => JSON.parse(readFileSync(FIXTURE_URL, 'utf8'));

// the gate: every snapshot of mode × seed has the fixture's hash and length
export function snapshotCase(mode, seed, run, replay) {
  const which = `${SNAP_TICKS.join(' and ')}${mode === 'sail' ? ' and the live controls\' at 120 s' : ''}`;
  const how = SAME_BITS ? 'byte for byte' : `within ${NEAR_REL}`;
  test(`${mode} seed ${seed}: the Simulation's snapshots at ticks ${which}, ${how} as recorded`, (t) => {
    const fx = readFixture(), want = fx.snapshots[mode][seed];
    const texts = snapshotTexts(mode, recordRun(mode, seed, run), replay);
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(want).sort(), 'the same snapshots taken');
    for (const [k, text] of Object.entries(texts)) {
      if (SAME_BITS) {
        if (`${mode}/${seed}/${k}` === TEXT_KEY) assert.equal(text, fx.text[TEXT_KEY], `${mode} ${seed} tick ${k}: the text`);
        assert.deepEqual(digest(text), want[k], `${mode} seed ${seed} at ${k}`);
      } else assert.equal(snapshotNear(text, fx.text[`${mode}/${seed}/${k}`]), null, `${mode} seed ${seed} at ${k}`);
    }
    if (!SAME_BITS) t.diagnostic(nearNote(`${mode} seed ${seed}'s snapshots`));
  });
}
