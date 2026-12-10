// The played Tessie's life in the vertex stage: her breath and the tail's flick at a drift (render/tessie.js LIFE, lifeCalm).
// The shader's text passes the Safari WGSL lint here (the GPU compiles it in v2/tests/pages/tessie.page.mjs); a sighting skips
// the life term; the calm that gates the flick is checked against her real paces, and the motion's reach against her body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_WGSL, BODY_UNDER_WGSL, LIFE, lifeCalm, POSE } from '../render/tessie.js';
import { lintWgsl } from '../engine/wgsl-lint.js';
import { TESSIE, radiusAt, heightAt } from '../sim/tessie.js';
import { CLEAR } from '../sim/tessieClear.js';
import { PLAY } from '../sim/tessiePlay.js';

test('the body\'s module, with the life term, passes the Safari WGSL lint', () => {
  assert.deepEqual(lintWgsl(BODY_WGSL('') + BODY_UNDER_WGSL(), 'tessie-body'), []);
});

test('a sighting draws without the life term: pose() ends in life(), which returns the pose untouched unless she is played', () => {
  const src = BODY_WGSL('');
  const pose = src.slice(src.indexOf('fn pose('), src.indexOf('\n}\n', src.indexOf('fn pose(')));
  assert.match(pose, /return life\(o, m\);$/);
  const life = src.slice(src.indexOf('fn life('), src.indexOf('\n}\n', src.indexOf('fn life(')));
  assert.match(life.split('\n')[1], /^\s*if \(TU\.q\.y < 0\.5\) \{ return o; \}/, 'the played flag (TU.q.y) gates it before any change');
});

test('her calm: whole at the played drift, none at her cruise or faster, falling smoothly between', () => {
  assert.equal(lifeCalm(PLAY.drift), 1);
  assert.equal(lifeCalm(0), 1);
  assert.equal(lifeCalm(TESSIE.U), 0, 'at her cruise the flick is gone');
  assert.equal(lifeCalm(PLAY.surface.cruise), 0);
  assert.equal(lifeCalm(undefined), 1);
  let prev = 1;
  for (let v = 0; v <= 3; v += 0.05) {
    const c = lifeCalm(v);
    assert.ok(c <= prev + 1e-12 && c >= 0 && c <= 1, `monotone at ${v}`);
    assert.ok(prev - c < 0.08, `no step at ${v.toFixed(2)} m/s`);
    prev = c;
  }
});

test('the breath swells only her trunk, by at most a few centimetres; the flick stays on the tail', () => {
  const L = TESSIE.L;
  const worst = Math.max(...Array.from({ length: 200 }, (_, i) => radiusAt(LIFE.chest[0] - 1 + (LIFE.chest[1] - LIFE.chest[0] + 2.5) * i / 199, L)));
  assert.ok(LIFE.swell * worst <= 0.035, `the breath at most 3.5 cm at her widest (${(LIFE.swell * worst * 100).toFixed(1)} cm)`);
  const top = Math.max(...Array.from({ length: 200 }, (_, i) => heightAt(LIFE.chest[0] - 1 + (LIFE.chest[1] - LIFE.chest[0] + 2.5) * i / 199, L)));
  assert.ok(LIFE.swell * top < CLEAR.margin / 3, `her back rises at most a third of the hold-off margin (${(LIFE.swell * top * 100).toFixed(1)} cm)`);
  assert.ok(LIFE.swellSwim < LIFE.swell, 'a quieter breath while she swims');
  assert.ok(LIFE.chest[0] - 1 > 1.5, 'no breath on the head (the jaw and the eyes)');
  assert.ok(LIFE.chest[0] - 1 < POSE.fore[0] && LIFE.chest[1] + 1.5 > POSE.hind[0], 'both flipper roots inside the swell\'s span (they ride it)');
  assert.ok(L - LIFE.tailM > LIFE.chest[1] + 1.5, 'the tail\'s flick starts behind the ribs');
  assert.ok(LIFE.flickEvery >= LIFE.flickJit + LIFE.flickS, 'one flick per window, never two overlapping');
  assert.ok(LIFE.inhale > 0 && LIFE.inhale < 0.5, 'a shorter inhale, a longer exhale');
});
