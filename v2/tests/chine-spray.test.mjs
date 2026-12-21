import test from 'node:test';
import assert from 'node:assert/strict';
import { ridePose } from '../render/smallCraft.js';
import { KIT_DIMS } from '../render/smallCraftMesh.js';
import { chineSpray } from '../living/powerBoats.js';
import { mulberry32 } from '../../src/sim/core/rng.js';

const moving = { kind: 'power', row: { kit: 'wake' }, heading: 0, plane: 1, trim: .09, v: 8, x: 0, z: 0 };
test('the loaded runabout bears on the aft run, pitches into chop and rests at her waterline when stopped', () => {
  const H = KIT_DIMS.wake;
  const level = ridePose(moving, H, () => .2);
  const up = ridePose(moving, H, (x, z) => .2 - z * .04);
  const down = ridePose(moving, H, (x, z) => .2 + z * .04);
  assert.ok(up.pitch > level.pitch && down.pitch < level.pitch);
  assert.ok(level.y < level.water && level.y > level.water - .1);
  assert.ok(level.y + H.L * .4 * Math.sin(level.pitch) > level.water);
  const stopped = ridePose({ ...moving, v: 0, plane: 0, trim: 0 }, H, () => .2);
  assert.equal(stopped.y, .2);
  assert.equal(stopped.pitch, 0);
  const jet = ridePose({ ...moving, kind: 'jetski', row: {} }, { L: 3, B: 1 }, () => 0);
  assert.equal(jet.y, .1);
});

test('spray starts on both local wave heights and flies outboard, with no spray at idle or on other craft', () => {
  const drops = [], spawn = (...d) => drops.push(d), rnd = mulberry32(15);
  const water = x => x > 0 ? .08 : -.03;
  for (const diff of [{docked:true}, {v:2}, {kind:'jetski'}, {row:{kit:'pontoon'}}, {row:{kit:'classic'}}])
    chineSpray({ ...moving, ...diff }, 1/30, rnd, spawn, water);
  assert.equal(drops.length, 0);
  chineSpray(moving, 1/30, rnd, spawn, water);
  assert.ok(drops.length >= 28 && drops.length <= 29);
  assert.ok(drops.some(d => d[0] < 0) && drops.some(d => d[0] > 0));
  for (const [x, y, , vx, vy, vz, radius, life, surface] of drops) {
    assert.equal(surface, water(x));
    assert.ok(y > surface && vx*x > 0 && vy > 0 && vz < 0 && vz > -moving.v);
    assert.ok(radius < .015 && life < 1);
  }
});

test('on plane the wake hull wets its afterbody while its stern step clears the mean water', () => {
  const H = KIT_DIMS.wake;
  for (const trim of [.049, .09]) {
    const pose = ridePose({ ...moving, trim }, H, (x, z, opt) => {
      assert.ok(opt.filterM > H.L / 2 && opt.depthM > 0);
      return .2;
    });
    const stern = pose.y - Math.sin(pose.pitch) * H.L / 2;
    const outer = stern - .61 * Math.sin(pose.pitch) + .351 * Math.cos(pose.pitch);
    assert.ok(stern < pose.water - .075 && outer > pose.water + .03);
  }
});
