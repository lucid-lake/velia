// Setup over the live lake (feature setupScene, src/core/features.js): while Setup is open on a desktop or a tablet the chart leaves
// (ui/chart/mapScreen.js) and the lake shows behind the card, so a change is seen at once. The card covers the left of the screen and
// the boat sits mid-screen, so the camera turns about its own eye until her aim sits in the middle of what the card leaves. The turn
// eases in when Setup opens and out when it closes (a rate per second, compounded for the frame: sim/ease.js), so neither moves the
// view with a jump; under Reduce Motion it is a cut. The eye stays where it is: the boat, the sim and the clock are untouched. Pure.
//   setupShift(cardRight, width)        → the free area's centre in NDC x (0…1), 0 when the card leaves too little to frame her
//   const sv = createSetupView();  pose = sv.step(dt, open, pose, { shift, aspect, reduced })   (the same pose object when the turn is 0)
import { easeK } from '../sim/ease.js';

export const SETUP_VIEW = Object.freeze({ inRate: 3, minFree: 0.3, maxShift: 0.7 });   // minFree: the share of the width the card must leave

export function setupShift(cardRight, width, o = SETUP_VIEW) {
  if (!(width > 0) || !Number.isFinite(cardRight)) return 0;
  const right = Math.max(0, Math.min(width, cardRight));
  if (width - right < o.minFree * width) return 0;
  const ndc = ((right + width) / 2 / width) * 2 - 1;
  return Math.max(0, Math.min(o.maxShift, ndc));
}

// the yaw (rad) that puts a point on the old aim at NDC x = shift: tan(a) = shift · aspect · tan(fovY / 2)
export function setupYaw(shift, aspect, fovDeg) {
  if (!shift || !(aspect > 0) || !(fovDeg > 0)) return 0;
  return Math.atan(shift * aspect * Math.tan((fovDeg * Math.PI) / 360));
}

export function createSetupView(o = {}) {
  const D = { ...SETUP_VIEW, ...o };
  let w = 0, last = 0;
  return {
    get w() { return w; },
    step(dt, open, pose, { shift = 0, aspect = 16 / 9, reduced = false } = {}) {
      const want = open && shift > 0 ? 1 : 0;
      if (want) last = shift;
      w = reduced ? want : w + (want - w) * easeK(D.inRate, dt);
      if (w < 1e-3 || !pose?.pos || !pose?.target) return pose;
      const k = w * w * (3 - 2 * w), a = setupYaw(last, aspect, pose.fov ?? 50) * k, c = Math.cos(a), s = Math.sin(a);
      const [px, , pz] = pose.pos, dx = pose.target[0] - px, dz = pose.target[2] - pz;
      // turned left by a about the eye (the right vector is fwd × up = (−dz, 0, dx)): the old aim lands right of centre
      return { ...pose, target: [px + dx * c + dz * s, pose.target[1], pz + dz * c - dx * s] };
    },
  };
}
