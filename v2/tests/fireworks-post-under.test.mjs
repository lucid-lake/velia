// The fireworks' post (its stars' target, bloom and wash: an above-water look) runs at night in the show's window with the eye over
// the water only; with the eye under it, the bursts' halo would paint the lake's underside above the horizon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { postWanted, showRamp } from '../render/fireworks.js';

test('the show at night, the eye over the water: the post runs', () => {
  assert.equal(postWanted({ post: true, night: 1, ramp: showRamp(120), under: false }), true);
});

test('the eye under the water: no post, at any point of the show', () => {
  for (const t of [-30, 0, 120, 600]) assert.equal(postWanted({ post: true, night: 1, ramp: showRamp(t), under: true }), false, `show t ${t} s`);
});

test('by day, outside the show or with the post part off: no post, as before', () => {
  assert.equal(postWanted({ post: true, night: 0, ramp: 1, under: false }), false);
  assert.equal(postWanted({ post: true, night: 1, ramp: showRamp(-600), under: false }), false);
  assert.equal(postWanted({ post: false, night: 1, ramp: 1, under: false }), false);
});
