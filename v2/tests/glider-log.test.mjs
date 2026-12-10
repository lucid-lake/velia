// The glider's headless flight log (tools/glider/flightlog.mjs) as a gate: from every birthplace's Launch at 12:00 and
// 18:45, the scripted circling pilot gains 60 m or more in 2 min, and the no-lift mutant (nothing rises or sinks) does not;
// on the named scenarios the day pin carries the pilot up in every wind and the 18:45 ordinary cell does not. The run
// matches the committed reference outputs (v2/tests/fixtures/glider-ref.json), and Allen's check case is in them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLog } from '../../tools/glider/flightlog.mjs';

const ref = JSON.parse(readFileSync(new URL('./fixtures/glider-ref.json', import.meta.url), 'utf8'));
const log = runLog();

test('every start: the circling pilot gains 60 m in 2 min in the launch thermal; the no-lift mutant fails', () => {
  assert.equal(log.starts.length, 14);
  for (const s of log.starts) {
    assert.ok(s.gain >= 60, `${s.birth} at ${s.hour}: gained ${s.gain.toFixed(1)} m`);
    assert.ok(s.noLiftGain < 60, `${s.birth} at ${s.hour}: the mutant gained ${s.noLiftGain.toFixed(1)} m`);
  }
});

test('the scenarios: Allen\'s example and the pin floor (full and low sun) lift the pilot in 0, 4 and 8 m/s; the evening cell and the mutant do not', () => {
  for (const s of log.scenarios) {
    assert.ok(s.noLiftGain < 60, `${s.scenario} ${s.windMs}: mutant ${s.noLiftGain}`);
    if (s.scenario !== 'evening-cell') assert.ok(s.gain >= 60, `${s.scenario} ${s.windMs}: ${s.gain}`);
    if (s.scenario === 'evening-cell') assert.ok(s.gain < 0, `evening cell ${s.windMs}: ${s.gain}`);
  }
});

test('the run matches the committed reference outputs; Allen\'s profile and the circling climbs are in them', () => {
  const close = (a, b, path) => {
    if (typeof a === 'number') return assert.ok(Math.abs(a - b) <= 0.01, `${path}: ${a} vs ${b}`);
    if (a && typeof a === 'object') for (const k of Object.keys(b)) close(a[k], b[k], `${path}.${k}`);
    else assert.equal(a, b, path);
  };
  close(log, ref, 'log');
  [2.74, 2.59, 1.87, 0.82, 0.15].forEach((w, i) => assert.ok(Math.abs(ref.allen.T1[i] - w) <= 0.02));
  assert.ok(ref.allen.A2 < ref.allen.A1 && ref.allen.A1 > 0, 'centring pays');
});
