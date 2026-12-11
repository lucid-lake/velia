// The glider's headless flight log (tools/glider/flightlog.mjs) as a gate: from every birthplace's Launch at 12:00 and
// 18:45, the scripted circling pilot climbs clearly in the launch thermal (the gusts off: 1.5 m/s or more over 2 min at noon: a hang
// glider in a good thermal climbs 1–3 m/s; 100 m or more at 18:45, from the ridge line low over the trees where the column is young);
// in the gusts it still climbs at every start, 200 m or more over the no-lift mutant's run from the same start, and across the starts
// at GUSTS.keep of the calm climb or more (the gusts cost a circling pilot a little, never the thermal), and the no-lift mutant (nothing
// rises or sinks) gains under 60 m; the hands-off beginner
// never comes within 15 m of the crowns the page draws (tools/glider/drawnTrees.mjs), the ground or the lake in 2 min, and 12 or more
// of the 14 launch on the ridge line;
// on the named scenarios the day pin carries the pilot up in every wind and the 18:45 ordinary cell does not. The run
// matches the committed reference outputs (v2/tests/fixtures/glider-ref.json), and Allen's check case is in them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLog } from '../../tools/glider/flightlog.mjs';
import { RIDGE } from '../sim/glider/ridgeLine.js';

const ref = JSON.parse(readFileSync(new URL('./fixtures/glider-ref.json', import.meta.url), 'utf8'));
const log = runLog();
const EVENING = Object.freeze({ climbM: 100, overMutantM: 200 });   // the 18:45 climb: 40 m clear of the mutant's 60 m line, and 200 m over its own run
const GUSTS = Object.freeze({ keep: 0.85 });

test('every start: the circling pilot climbs 1.5 m/s or more in the launch thermal at noon, 100 m or more at 18:45, and in the gusts 200 m over the no-lift run; the mutant fails; hands off never near the trees', () => {
  assert.equal(log.starts.length, 14);
  assert.ok(log.starts.filter((s) => s.ridge).length >= 12, 'on the ridge line');
  for (const s of log.starts) {
    assert.ok(s.handsClear >= RIDGE.clearM, `${s.birth} at ${s.hour}: hands off came within ${s.handsClear.toFixed(1)} m`);
    const need = s.hour === 12 ? 1.5 * 120 : EVENING.climbM;
    assert.ok(s.calmGain >= need, `${s.birth} at ${s.hour}: gained ${s.calmGain.toFixed(1)} m in 2 min (${need} m asked)`);
    assert.ok(s.gain > 0, `${s.birth} at ${s.hour}: in the gusts ${s.gain.toFixed(1)} m`);
    assert.ok(s.noLiftGain < 60, `${s.birth} at ${s.hour}: the mutant gained ${s.noLiftGain.toFixed(1)} m`);
    assert.ok(s.gain - s.noLiftGain >= EVENING.overMutantM, `${s.birth} at ${s.hour}: ${(s.gain - s.noLiftGain).toFixed(1)} m over the mutant`);
  }
  const sum = (k) => log.starts.reduce((a, s) => a + s[k], 0);
  assert.ok(sum('gain') >= GUSTS.keep * sum('calmGain'), `the gusts kept ${(sum('gain') / sum('calmGain')).toFixed(2)} of the calm climb`);
  assert.ok(log.starts.some((s) => Math.abs(s.gain - s.calmGain) > 1), 'the gusts move the flown climbs');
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
