// The sloops' contact with the lake on the boat's rival slots (src/core/features.js craftContact): Regatta's near rivals, the busy
// lake's cruising boats and the boats at anchor draw on those slots (render/boat.js eachRival) and share the contact quad
// (render/boatContact.js, the sloop look): her line, her shade, her lace in a breeze, and under way her own bow wave and quarter wash
// (they have no wake map), one instanced draw for all of them. Each record: her waterline's centre on the drawn water (the mean of her
// own 5 × 3 patch, render/boat/waterline.js), shifted to lee by her heel; the player's plan (the same hull); her speed from her moves
// (her slot keeps its boat while she is near).
//   const RC = createRivalContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat })
//   RC.fill(boatR, t)   once a frame after the boat's update (t: the sim's clock, s);   RC.draw(pass, c)   after the water
import { createBoatContact, CONTACT_LOOKS } from './boatContact.js';
import { MAX_NEAR_RIVALS } from './boat.js';
import { HERO_PLAN, heroCentre, heroHalfL } from './boat/hullRim.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

// tauS: s over which her speed from her moves settles; jumpM: m in a frame past which a move is a new placement (no speed from it)
export const RIVAL_SPEED = Object.freeze({ tauS: 0.6, jumpM: 8 });
// her speed (m/s) from a move: s the slot's state { x, z, t, v } (x null: none yet), the pose x, z at t
export function speedStep(s, x, z, t, R = RIVAL_SPEED) {
  const d = s.x == null ? Infinity : Math.hypot(x - s.x, z - s.z), dt = t - s.t;
  if (!(d <= R.jumpM) || !(dt >= 0)) s.v = 0;
  else if (dt > 0) s.v += (d / dt - s.v) * (1 - Math.exp(-dt / R.tauS));
  s.x = x; s.z = z; s.t = t;
  return s.v;
}
// her record from a rival's pose (x, heave, z, heading, heel) and the water patch under her (15 heights at w[4..18])
export function rivalRecordInto(out, pose, w, halfL, v) {
  heroCentre(out, pose);
  let y = 0; for (let i = 4; i < 19; i++) y += w[i];
  out.y = y / 15; out.halfL = halfL; out.halfB = HERO_PLAN.halfB; out.v = v;
  return out;
}

export function createRivalContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', dims = DEFAULT_DIMS }) {
  const BC = createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name: 'rival', max: MAX_NEAR_RIVALS, stern: HERO_PLAN.stern, look: CONTACT_LOOKS.sloop });
  const halfL = heroHalfL(dims), rec = {}, sp = Array.from({ length: MAX_NEAR_RIVALS }, () => ({ x: null, z: 0, t: 0, v: 0 }));
  let n = 0, tNow = 0;
  const each = (pose, w, slot) => { BC.set(n++, rivalRecordInto(rec, pose, w, halfL, speedStep(sp[slot], pose.x, pose.z, tNow))); };
  return {
    get stats() { return BC.stats; },
    fill(boatR, t = 0) {
      n = 0; tNow = t;
      if (boatR) boatR.eachRival(each);
      BC.commit(n);
    },
    draw(pass, c) { BC.draw(pass, c); },
  };
}
