import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLaunchCam } from '../sim/glider/launchCam.js';

const drawn = { x: 0, y: 8, z: 0, heading: 0 };
const chase = () => ({ pos: [0, 2, 14], target: [0, 3, 4], fov: 50 });

test('only crossing the ramp lip starts a handover, cancelled by a cut or a change of view', () => {
  const cam = createLaunchCam({ crownsAt: () => 0 });
  const eye = () => {
    const out = chase();
    cam.follow(out, 'chase', drawn, false, 0);
    return out;
  };
  cam.release(0.7);
  assert.deepEqual(eye(), chase());
  cam.release(1);
  assert.deepEqual(eye().pos, cam.ramp(drawn, false, 1).pos);
  cam.reset();
  assert.deepEqual(eye(), chase());
  cam.release(1);
  cam.follow(chase(), 'eye', drawn, false, 0);
  assert.deepEqual(eye(), chase());
});

test('tow offsets preserve runway clearance and stop querying terrain when inactive', () => {
  let probes = 0;
  const env = { crownsAt: () => { probes++; return 0; } };
  const cam = createLaunchCam(env);
  const tow = (aglM) => {
    const out = chase();
    cam.follow(out, 'chase', drawn, false, 0, { aglM, V: 40 });
    return out;
  };
  assert.equal(tow(0).pos[1], 1.5);
  assert.deepEqual(tow(25), chase());
  env.reduced = true;
  assert.deepEqual(tow(0), chase());
  assert.equal(probes, 1);
});
