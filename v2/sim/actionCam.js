// The Action camera: ONE sports camera on a short rigid arm off her port stern quarter (1.35 m outboard of the pulpit, 1 m above the deck), looking forward along the hull. It is part of the
// boat: it has exactly her pose (heel, pitch, heave, heading), with no smoothing, no steadying, no added shake, and it never changes
// side, so on a tack it simply rides the turn. On starboard tack (heeling to port, the camera's side leeward) it shows the low side with
// the water close below; on port tack (heeling to starboard) the high side, looking across the tilted deck.
// The mount: the pulpit's foot (hull.json fit_stern_pulpit_P: x -1.318, y 0.88, z 4.03 in the hull frame: x starboard, y up, z aft)
// plus ACTION_CAM.out outboard and ACTION_CAM.up above the deck, on a rigid arm: clear of the hull, the rail, the crew, the boom's sweep
// (its end is 1.4 m or more forward of it) and the mainsheet (v2/tests/action-cam.test.mjs samples every one).
// The lens (render/shaders.js TONEMAP, PO.c): a GoPro-style fisheye (ACTION_CAM.lens), a slight corner vignette, a faint chromatic
// fringe at the edges, a punchier lifted grade (ACTION_CAM.fx), all mild, as a strong lens moving with the boat makes people sick;
// and drops on the glass only when spray reaches it (lensSpray below; render/weatherLook.js lensRain; src/core/features.js lensSpray).
// A drag does nothing in Action (a fixed camera) and the wheel does not zoom it. Pure (no DOM, no GPU).
//   const A = createActionCam({ vessel? });  A.update(dt, boatPose, opts?) → { pos, target, up, fov, near }
//     boatPose: { x, z, heading, heel, pitch, heave }; opts (look, zoom, twa) are ignored: a fixed mount
//   A.side → -1 always (port); A.mount → the hull-frame eye and aim; A.reset()
import { toWorld, toWorldDir } from '../../src/sim/boat/helmCamera.js';
import { vesselDims } from '../../src/sim/boat/dims.js';
import { createLensWater, LENS as LENS_WATER } from './weatherLook.js';

const DEG = Math.PI / 180;
export const PULPIT_PORT = Object.freeze([-1.318, 0.88, 4.03]);   // models/boat/hull.json fit_stern_pulpit_P (hull frame)
export const ACTION_CAM = Object.freeze({
  pulpit: PULPIT_PORT, out: 1.35, up: 1.0,           // m outboard of the rail (to port) on a short rigid arm, m above the deck at the pulpit's foot
  yawDeg: 14, pitchDeg: 6,                           // the fixed look: forward along the hull, 14 deg toward the centreline, 6 deg up (the port side, the sails and the crew in frame)
  fov: 98, near: 0.12,         // the render is 98 deg tall
  lens: 0.75,                                        // the fisheye (render/shaders.js: r (1 + k r^2) / (1 + k)): a moderate barrel, lines curve gently near the edges
  fx: Object.freeze({ vignette: 0.3, fringe: 0.0014, contrast: 0.26, sat: 0.2, lift: 0.012 }),   // corner darkening at the very corner; edge colour offset (share of the radius, at r^2 = 1); the S-curve; the saturation; the shadows' lift
  spray: Object.freeze({ reachM: 1.3, fullN: 5, wetS: 0.25, dryS: 2.2, minAlpha: 0.05 }),   // a droplet within reachM ahead of the lens counts; fullN of them wet it fully
});

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createActionCam({ vessel = null, C = ACTION_CAM } = {}) {
  // a longer hull: the mount's aft offset scaled by her length against the 28 ft sloop's (8.64 m)
  let scale = 1;
  try { if (vessel) scale = clamp(vesselDims(vessel).HULL.loa / 8.64, 0.6, 2); } catch { scale = 1; }
  const eyeL = [C.pulpit[0] - C.out, C.pulpit[1] + C.up, C.pulpit[2] * scale];
  const y = C.yawDeg * DEG, p = C.pitchDeg * DEG;
  const dirL = [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];   // forward is -z; toward the centreline is +x (she is to port)
  const A = {
    get side() { return -1; },   // port, always
    get mount() { return { eye: eyeL.slice(), dir: dirL.slice() }; },
    reset() {},
    update(dt, pose) {
      const q = { x: pose.x, z: pose.z, heading: pose.heading ?? 0, heel: pose.heel ?? 0, pitch: pose.pitch ?? 0, heave: pose.heave ?? 0 };   // exactly hers
      const pos = toWorld(eyeL, q), d = toWorldDir(dirL, q), up = toWorldDir([0, 1, 0], q);
      return { pos, target: [pos[0] + d[0] * 10, pos[1] + d[1] * 10, pos[2] + d[2] * 10], up, fov: C.fov, near: C.near };
    },
  };
  return A;
}

// the spray that reaches the lens this frame, 0 to 1: the live droplets (v2/sim/spray.js core: world pos, alpha) within C.spray.reachM
// of the eye and ahead of it, over fullN
export function lensSpray(core, eye, fwd, C = ACTION_CAM) {
  if (!core?.pos || !eye) return 0;
  const S = C.spray, r2 = S.reachM * S.reachM; let n = 0;
  for (let i = 0; i < core.count; i++) {
    if (!(core.alpha[i] > S.minAlpha)) continue;
    const dx = core.pos[3 * i] - eye[0], dy = core.pos[3 * i + 1] - eye[1], dz = core.pos[3 * i + 2] - eye[2];
    if (dx * dx + dy * dy + dz * dz > r2) continue;
    if (dx * fwd[0] + dy * fwd[1] + dz * fwd[2] > 0) n++;
  }
  return clamp(n / S.fullN, 0, 1);
}

// the Action camera's fisheye this frame (the composite's PO.c.x): its share of the picture, Cruise's Auto shot while Cruise sails,
// else Sail's views; none under the binoculars. m4: the page's (views, captain); cruise: Cruise's ({ on, actionK })
export function actionLens(m4, cruise, C = ACTION_CAM) { return C.lens * actionShare(m4, cruise); }
// the Action camera's share of the picture 0 to 1 (the lens's fx strength): none under the binoculars
export function actionShare(m4, cruise) {
  if (m4?.captain?.binoUp) return 0;
  const k = cruise?.on ? cruise.actionK ?? 0 : m4?.views?.actionK ?? 0;
  return k > 0 ? Math.min(1, k) : 0;
}

// The Action camera's spray on the lens, for the frame's lens record (main.js lensRec: amount, gx, gy, wet): spray that reaches the glass
// wets it fast (spray.wetS) and it dries in seconds (spray.dryS); the storm's rain, if it is wetter, keeps the record.
//   const R = createSprayLens(); R.update(rec, { share, off, core, eye, fwd, air, right, t, cut })
//     share: the Action camera's share 0 to 1; off: the lens is not in play (under the water, Reduced Motion); core: the spray's droplets
//     (v2/sim/spray.js); eye, fwd: the camera; air: the air's velocity past it { x, z }; right: its axis on the water; t, cut: the scene clock
export function createSprayLens(C = ACTION_CAM) {
  const W = createLensWater({ ...LENS_WATER, wetS: C.spray.wetS, dryS: C.spray.dryS });
  return {
    update(rec, { share = 0, off = false, core = null, eye, fwd, air, right, t, cut }) {
      const on = share > 0 && !off;
      const S = W.update({ rain: on ? lensSpray(core, eye, fwd, C) : 0, on, air, right, fwd, t, cut });
      if (S.amount * share > rec.amount) { rec.amount = S.amount * share; rec.gx = S.gx; rec.gy = S.gy; rec.wet = S.wet; }
      return rec;
    },
  };
}
