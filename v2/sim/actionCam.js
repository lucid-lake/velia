// The Action camera: a sports camera on a pole off her leeward stern quarter, low over the wake, looking forward along the hull
// so the sail towers over the frame and the crew and the wake show. The pole is rigid: the eye rides her heel, pitch and heave
// (smoothed over ACTION_CAM.tau, as the helm camera's, so a frame's jitter never reaches it; no shake added) and the horizon tilts
// with her. It sits on the leeward side (the wind's far side, read from the true wind's angle off her bow); when she tacks or
// gybes and the wind has crossed to the other side by ACTION_CAM.sideDeg, the pole swings round her transom to the new leeward
// quarter in ACTION_CAM.sideS (a smootherstep: no cut). The eye never goes nearer the water than floorM over her heave.
// A drag looks round (yaw up to yawMax, pitch within pitchMin / pitchMax) and drifts back after returnAfter s; the wheel zooms.
// The lens: a mild fisheye in the composite (render/shaders.js TONEMAP, PO.c.x), ACTION_CAM.lens at full share; mild, as a strong
// fisheye moving with the boat makes people sick. Pure (no DOM, no GPU): v2/tests/action-cam.test.mjs drives it.
//   const A = createActionCam({ vessel? })
//   A.update(dt, boatPose, { look, zoom, twa }) → { pos, target, up, fov, near }   boatPose: { x, z, heading, heel, pitch, heave }; twa:
//     the true wind's angle off her bow, rad (+ from starboard; else boatPose.trueWind.angle)
//   A.side → +1 starboard, −1 port (where the pole is now); A.sideMoving; A.reset()
import { toWorld, toWorldDir } from '../../src/sim/boat/helmCamera.js';
import { vesselDims } from '../../src/sim/boat/dims.js';

const DEG = Math.PI / 180;
// eye: [x off the centreline on the leeward side, y over the waterline, z aft of her middle] in the hull frame (x starboard, y up,
// z aft), about 2.7 m off the quarter of a 28 ft hull (its transom at z ≈ 4.3); aim: the point it looks at, over the cabin top
// toward the mast, so the main and the jib fill the upper frame. behindZ, behindY: the extra aft and up while the pole swings
// past her transom (clear of the stern pulpit and the backstay's legs)
export const ACTION_CAM = Object.freeze({
  eye: Object.freeze([3.3, 1.2, 6.2]), aim: Object.freeze([0, 3.6, -3.0]), behindZ: 1.6, behindY: 0.7,
  fov: 80, fovMin: 50, fovMax: 92, near: 0.12, tau: 0.12, floorM: 0.6,
  sideDeg: 12, sideS: 1.6,
  yawMax: 60 * DEG, pitchMin: -25 * DEG, pitchMax: 35 * DEG, lookTau: 0.12, returnAfter: 3, returnTau: 1.2,
  lens: 0.13,
});

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (k) => { const x = clamp(k, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const damp = (x, v, target, tau, dt) => {   // the helm camera's critically damped follow (src/sim/boat/helmCamera.js)
  const w = 2 / tau, e = Math.exp(-w * dt), d = x - target, tmp = (v + w * d) * dt;
  return [target + (d + tmp) * e, (v - w * tmp) * e];
};
// the leeward side for a true wind angle off her bow (rad, + from starboard: the wind from starboard puts the leeward to port)
export const leewardOf = (twa) => (Math.sin(twa ?? 0) > 0 ? -1 : 1);

export function createActionCam({ vessel = null, C = ACTION_CAM } = {}) {
  // a longer hull: the eye's aft offset scaled by her length against the 28 ft sloop's (8.64 m)
  let scale = 1;
  try { if (vessel) scale = clamp(vesselDims(vessel).HULL.loa / 8.64, 0.6, 2); } catch { scale = 1; }
  let s = null; const v = { heel: 0, pitch: 0, heave: 0 };
  let side = 1, from = 1, moveT = 1, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, idle = 1e9, zoom = 1, seen = false;
  const A = {
    get side() { return side; }, get sideMoving() { return moveT < 1; },
    // where the pole is across her: −1 port … +1 starboard, eased through a side change
    get sideNow() { return from + (side - from) * ease(moveT); },
    reset() { s = null; seen = false; moveT = 1; yaw = pitch = yawT = pitchT = 0; idle = 1e9; zoom = 1; },
    update(dt, pose, { look = null, zoom: z = 1, twa: twaIn = null } = {}) {
      dt = Math.max(0, dt || 0);
      const twa = twaIn ?? pose.trueWind?.angle ?? pose.twa ?? null;
      // the side: the first frame takes the leeward at once; later a change waits for the wind to be sideDeg across
      if (twa != null) {
        const want = leewardOf(twa);
        if (!seen) { side = from = want; moveT = 1; seen = true; }
        else if (want !== side && Math.abs(Math.sin(twa)) > Math.sin(C.sideDeg * DEG)) { from = A.sideNow; side = want; moveT = 0; }
      }
      if (moveT < 1) moveT = Math.min(1, moveT + dt / C.sideS);
      if (!s) s = { heel: pose.heel ?? 0, pitch: pose.pitch ?? 0, heave: pose.heave ?? 0 };
      else for (const k of ['heel', 'pitch', 'heave']) [s[k], v[k]] = damp(s[k], v[k], pose[k] ?? 0, C.tau, dt);
      if (look) { yawT = clamp(yawT + look[0], -C.yawMax, C.yawMax); pitchT = clamp(pitchT - look[1], C.pitchMin, C.pitchMax); idle = 0; } else idle += dt;
      if (idle > C.returnAfter) { const k = 1 - Math.exp(-dt / C.returnTau); yawT -= yawT * k; pitchT -= pitchT * k; }
      const kl = dt > 0 ? 1 - Math.exp(-dt / C.lookTau) : 0; yaw += (yawT - yaw) * kl; pitch += (pitchT - pitch) * kl;
      if (z && z !== 1) zoom = clamp(zoom * z, C.fovMin / C.fov, C.fovMax / C.fov);
      const p = { x: pose.x, z: pose.z, heading: pose.heading ?? 0, heel: s.heel, pitch: s.pitch, heave: s.heave };
      // the pole: across her by the eased side; past her transom it reaches further aft and a little higher
      const sn = A.sideNow, behind = 1 - Math.abs(sn);
      const eyeL = [C.eye[0] * sn, C.eye[1] + C.behindY * behind, (C.eye[2] + C.behindZ * behind) * scale];
      let pos = toWorld(eyeL, p);
      const floor = (p.heave ?? 0) + C.floorM;
      if (pos[1] < floor) pos = [pos[0], floor, pos[2]];   // never under the floor (a big heel to leeward dips the pole)
      const aimW = toWorld([C.aim[0], C.aim[1], C.aim[2] * scale], p);
      let d = [aimW[0] - pos[0], aimW[1] - pos[1], aimW[2] - pos[2]];
      const up = toWorldDir([0, 1, 0], p);
      if (yaw || pitch) {   // the drag's look: about her up for yaw, then about the view's right for pitch
        const n = Math.hypot(d[0], d[1], d[2]) || 1; d = d.map((x) => x / n);
        const rot = (vec, ax, a) => { const c = Math.cos(a), si = Math.sin(a), dt_ = vec[0] * ax[0] + vec[1] * ax[1] + vec[2] * ax[2];
          const cr = [ax[1] * vec[2] - ax[2] * vec[1], ax[2] * vec[0] - ax[0] * vec[2], ax[0] * vec[1] - ax[1] * vec[0]];
          return [0, 1, 2].map((i) => vec[i] * c + cr[i] * si + ax[i] * dt_ * (1 - c)); };
        d = rot(d, up, -yaw);
        const r = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], rl = Math.hypot(...r) || 1;
        d = rot(d, r.map((x) => x / rl), pitch);
      }
      const n = Math.hypot(d[0], d[1], d[2]) || 1;
      return { pos, target: [pos[0] + d[0] / n * 10, pos[1] + d[1] / n * 10, pos[2] + d[2] / n * 10], up, fov: C.fov * zoom, near: C.near };
    },
  };
  return A;
}

// the Action camera's fisheye this frame (the composite's PO.c.x): its share of the picture, Cruise's Auto shot while Cruise sails,
// else Sail's views; none under the binoculars. m4: the page's (views, captain); cruise: Cruise's ({ on, actionK })
export function actionLens(m4, cruise, C = ACTION_CAM) {
  if (m4?.captain?.binoUp) return 0;
  const k = cruise?.on ? cruise.actionK ?? 0 : m4?.views?.actionK ?? 0;
  return k > 0 ? C.lens * k : 0;
}
