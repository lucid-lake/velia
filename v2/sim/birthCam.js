// A start's opening camera. The hero further than 35° off the bow (the row's camYawDeg), or a row's own framed shot (camShot):
// the camera starts turned to it, holds for the row's camHoldS of sim (else holdS), then the chase brings it back. The hold
// counts from the first frame the lake is on screen (the card gone; a capture has no card), not from the pose: the sim runs
// behind the card and the shell, and a hold counted from the pose was over before the player saw the lake.
import { blendShot } from '../../src/sim/boat/followCamera.js';

const DEG = Math.PI / 180;

export function createBirthCam({ B, holdS, off = () => false, headless = false }) {
  let until = null, arm = false, hold = holdS, shot = null;
  return {
    get active() { return until != null; },
    set(pose) {
      if (!B || !(pose?.camYawDeg || pose?.camShot) || off()) return;
      B.follow.yaw = (pose.headingDeg + (pose.camYawDeg || 0)) * DEG;   // (a row's camShot frames its hero whatever the glance)
      B.follow.chase = false; hold = pose.camHoldS ?? holdS; shot = pose.camShot ?? null;
      until = B.t + hold; arm = !headless;   // a capture counts from the pose
    },
    // each sim step, with the card's state (null or 'gone': the lake is on screen)
    step(card) {
      if (until == null) return;
      if (arm) { if (card == null || card === 'gone') { arm = false; until = B.t + hold; } }
      else if (B.t >= until) { until = null; B.follow.chase = true; }   // the hero shown: the camera's chase on again
    },
    // the arrival is the start's camera move: the hold gives way to it, the view behind her
    cancel() { until = null; arm = false; B.follow.yaw = B.phys.state.heading; B.follow.chase = true; },
    // the row's own opening shot over the follow pose c: the hero framed with her to one side, the camera behind her and to the
    // left of her line to it; eased back into the follow view over the hold's last 3 s
    frame(c) {
      if (!B || !shot || until == null) return c;
      const s = B.state, P = shot.at, ux = P[0] - s.x, uz = P[2] - s.z, L = Math.hypot(ux, uz) || 1, fx = ux / L, fz = uz / L;
      const pos = [s.x - fx * shot.back + fz * shot.side, shot.up, s.z - fz * shot.back - fx * shot.side];
      const w = Math.max(0, Math.min(1, (until - B.t) / 3));
      return { ...c, ...blendShot(c, { pos, target: [P[0], P[1], P[2]], fov: shot.fov, w }, [s.x, 0, s.z]) };
    },
  };
}
