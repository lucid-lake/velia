// Halcyon's contact with the lake (src/core/features.js heroContact): the background craft's contact quad (render/boatContact.js) on the
// player's sloop, so her hull sits in the water at every speed: the dark line where she meets it, the shade her flare takes off it beside
// her and a broken ripple ring, one instanced quad drawn after the water (no texture, no pass of its own). Her record each frame: her
// waterline's centre on the drawn water (its mean over the boat's own 5 × 3 patch, render/boat/waterline.js), shifted to lee by her
// heel; her plan; a speed capped at vMax, so the contact's own bow arms and quarter wash stay near zero (her bow roll and foam strip are
// the wake map's, render/wake.js); the rest ring off on a glassy lake, rising with the wind (a dark tuck and her live waterline, never a white collar).
//   const HC = createHeroContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, heightAt })
//   HC.fill(pose)   once a frame after the boat's update (pose: the sim's: x, z, heading, heel, u, v, trueWind.speed m/s)
//   HC.draw(pass, c)   after the water
import { createBoatContact } from './boatContact.js';
import { fillPatch, PATCH_FLOATS } from './boat/waterline.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

// halfB: her waterline's half beam (m), fitted to the drawn hull's edge from a low Chase view; heelShift: m her plan moves to lee per
// unit sin(heel) (her flared topsides widen the lee waterline and narrow the windward one; measured on the hull mesh at 7° and 10°);
// endM: m her plan stops short of her published waterline at each end (the drawn hull's counter clears the water at the transom: a
// full-length plan drew the line out past it); vMax: m/s the record's speed is capped at; ring: the rest ring's gain on a glassy lake,
// rising to 1 between windM m/s of true wind, gone under way between ringV m/s (the wake map's white takes over: a rest ring under
// her counter at speed read as a soft white smear); stern: her plan's half beam at the transom as a share of halfB (the hull mesh's waterline:
// 1.35 m at its widest, 1.11-1.16 m at the transom; render/boatContact.js stern); look: her line and shade (render/boatContact.js hero):
// darker and wider than the fleet's (0.62, 0.42 over 0.7 m), so the water against her hull reads in her shade, still soft
export const HERO_CONTACT = Object.freeze({ halfB: 1.25, endM: 0.15, heelShift: 0.45, vMax: 1.0, ring: 0, windM: Object.freeze([1, 5]), ringV: Object.freeze([0.6, 1.5]), stern: 0.85,
  look: Object.freeze({ line: 0.7, ao: 0.55, aoM: 1.1, sunSide: 0.35 }) });

// out: her contact record (render/boatContact.js set) from the sim's pose, the mean height y of the drawn water under her and halfL, half
// her waterline length. Her starboard axis is (cos h, sin h) (the contact shader's), her lee for a positive heel
export function heroContactInto(out, pose, y, halfL) {
  const h = pose.heading ?? 0, sh = HERO_CONTACT.heelShift * Math.sin(pose.heel ?? 0);
  const w = pose.trueWind?.speed ?? 0, k = Math.min(1, Math.max(0, (w - HERO_CONTACT.windM[0]) / (HERO_CONTACT.windM[1] - HERO_CONTACT.windM[0])));
  out.x = pose.x + Math.cos(h) * sh; out.y = y; out.z = pose.z + Math.sin(h) * sh; out.heading = h;
  out.halfL = halfL; out.halfB = HERO_CONTACT.halfB;
  const sp = Math.hypot(pose.u ?? 0, pose.v ?? 0), g = Math.min(1, Math.max(0, (sp - HERO_CONTACT.ringV[0]) / (HERO_CONTACT.ringV[1] - HERO_CONTACT.ringV[0])));
  out.v = Math.min(sp, HERO_CONTACT.vMax);
  out.ring = (HERO_CONTACT.ring + (1 - HERO_CONTACT.ring) * k * k * (3 - 2 * k)) * (1 - g * g * (3 - 2 * g));
  return out;
}

export function createHeroContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', heightAt = null, dims = DEFAULT_DIMS }) {
  const BC = createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name: 'boat', max: 1, stern: HERO_CONTACT.stern, hero: HERO_CONTACT.look });
  const W = new Float32Array(PATCH_FLOATS), rec = {}, halfL = dims.HULL.lwl / 2 - HERO_CONTACT.endM;
  return {
    get stats() { return BC.stats; },
    fill(pose) {
      if (!pose) { BC.commit(0); return; }
      let y = pose.heave ?? 0;
      if (heightAt) { fillPatch(W, pose.x, pose.z, -Math.sin(pose.heading ?? 0), Math.cos(pose.heading ?? 0), heightAt); y = 0; for (let i = 4; i < 19; i++) y += W[i]; y /= 15; }
      BC.set(0, heroContactInto(rec, pose, y, halfL)); BC.commit(1);
    },
    draw(pass, c) { BC.draw(pass, c); },
  };
}
