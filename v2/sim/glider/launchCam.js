// Launch framing owns its ramp pose and the brief handover after running off the lip.
// The camera supplies a fresh chase pose each frame. Only the launch offsets modify it.
import { smooth } from '../../../src/sim/core/math.js';
import { HILL } from '../hillLaunch.js';
import { AIRFIELD } from './airfield.js';

const RUN_CAM = Object.freeze({ back: 9, up: 3.6, ahead: 14, down: 1, fov: 60, clearM: 3 });
const CLEARANCE = [[0, 0], [0, 4], [0, -4], [3, 0], [-3, 0]];

export function createLaunchCam(env) {
  const surface = env.crownsAt;
  let following = false;
  // on the ramp: a camera behind the pilot and over the wing, looking down the deck and out over the slope it falls to
  // back: within the ground kept clear behind the deck's top (HILL.backM: no car park there)
  const runCamRec = { pos: [0, 0, 0], target: [0, 0, 0], up: [0, 1, 0], fov: RUN_CAM.fov, near: 0.3 };
  function ramp(drawn, para, k) {
    const fx = Math.sin(drawn.heading), fz = -Math.cos(drawn.heading), C = RUN_CAM, R = runCamRec;
    // Start outside the pilot's shoulder, then line up down the slot. Give the rising canopy room.
    const side = env.reduced ? 0 : (para ? 3 : 2) * (1 - smooth(0, 0.94, k));
    const back = Math.min(HILL.backM, (para ? 13 : C.back) * Math.max(1, 1.55 / (env.aspect || 16 / 9)));
    R.pos[0] = drawn.x - fx * back - fz * side; R.pos[2] = drawn.z - fz * back + fx * side;
    let top = -Infinity;   // the slope behind and beside the lens (the drawn ground runs over the height a little): kept C.clearM under it
    for (const [a, b] of CLEARANCE) top = Math.max(top, surface(R.pos[0] - fx * a + fz * b, R.pos[2] - fz * a - fx * b));
    R.pos[1] = Math.max(drawn.y + (para ? 5 : C.up), top + C.clearM);
    R.target[0] = drawn.x + fx * C.ahead; R.target[1] = drawn.y + (para ? 1 : -C.down); R.target[2] = drawn.z + fz * C.ahead;
    return R;
  }
  // Keep the launch framing moving with the wing as the chase takes over. Blend equal-length
  // sight lines so the horizon follows the same timing as the lens and camera position.
  function follow(out, mode, drawn, para, elapsed, tow) {
    if (mode !== 'chase') { following = false; return; }
    if (tow && !env.reduced && tow.aglM < 25) {
      // Low over the centre line while the cable loads. Let the normal chase take over by 25 m.
      const weight = 1 - smooth(0, 25, tow.aglM);
      const drop = Math.min(1.1 * weight, Math.max(0, out.pos[1] - surface(out.pos[0], out.pos[2]) - 1.5));
      out.pos[1] -= drop; out.target[1] -= drop;
      out.fov += 5 * weight * smooth(0, AIRFIELD.liftMs, tow.V);
    }
    if (!following) return;
    const weight = 1 - smooth(0, para ? 1.6 : 1.15, elapsed);
    if (!weight) { following = false; return; }
    const start = ramp(drawn, para, 1);
    const dist = Math.hypot(start.target[0] - start.pos[0], start.target[1] - start.pos[1], start.target[2] - start.pos[2]);
    for (let i = 0; i < 3; i++) {
      const target = start.pos[i] + (start.target[i] - start.pos[i]) * 10 / dist;
      out.pos[i] += weight * (start.pos[i] - out.pos[i]);
      out.target[i] += weight * (target - out.target[i]);
    }
    out.fov += weight * (start.fov - out.fov);
  }
  return {
    ramp, follow,
    release(k) { following = k >= 1; },
    reset() { following = false; },
  };
}
