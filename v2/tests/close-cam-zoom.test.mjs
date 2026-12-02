// The close chase camera's zoom (owner, 2026-12-01: "I want the camera to be able to further zoom in little bit"): the wheel brings
// her closer than the default 1.15 hull lengths, down to the pose's own distMin, never past it; a wheel-in never pushes the eye out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FollowCamera, FOLLOW } from '../../src/sim/boat/followCamera.js';
import { BOAT_VIEW_CLOSE } from '../sim/camTilt.js';

const state = { x: 0, z: 0, heading: 0, speed: 0, heel: 0, pitch: 0 };
test('close chase: a wheel-in goes closer than the default, stops at distMin; the far pose keeps the old range', () => {
  const c = new FollowCamera({ pose: BOAT_VIEW_CLOSE });
  const d0 = c.dist;
  c.update(state, 1 / 60, { zoom: 0.9 });
  assert.ok(c.dist < d0, `a wheel-in brings her closer (${d0} → ${c.dist})`);
  for (let i = 0; i < 40; i++) c.update(state, 1 / 60, { zoom: 0.9 });
  assert.equal(+c.dist.toFixed(3), BOAT_VIEW_CLOSE.distMin, 'never past the pose\'s distMin');
  const f = new FollowCamera({});
  for (let i = 0; i < 40; i++) f.update(state, 1 / 60, { zoom: 0.9 });
  assert.equal(f.dist, FOLLOW.distMin, 'the far pose: the old 1.5');
});
