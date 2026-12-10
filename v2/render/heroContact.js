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
import { HERO_PLAN, heroCentre, heroHalfL } from './boat/hullRim.js';

// her plan: render/boat/hullRim.js HERO_PLAN (halfB, endM, heelShift, stern: the water's rim reads the same plan); vMax: m/s the record's speed is capped at; ring: the rest ring's gain on a glassy lake,
// rising to 1 between windM m/s of true wind, gone under way between ringV m/s (the wake map's white takes over: a rest ring under
// her counter at speed read as a soft white smear); look: her line and shade (render/boatContact.js hero):
// darker and wider than the fleet's (0.62, 0.42 over 0.7 m), so the water against her hull reads in her shade, still soft
// her rings (Crest's rule: the rings come from the hull's own vertical motion, so a boat that only heaves still rings the water):
// each time her waterline's speed against the water peaks (her idle bob, sim/idleBob.js, or a wave she rides out of step), a front
// leaves her side. n: events kept; minV: m/s under which a peak sends none; vRef: m/s of a full-strength ring (strength up to 1.5);
// speed: m/s the front travels; life: s it lasts; width: its half width (m) and its growth (m/s); fallM: m over which it fades by
// distance; dark, light: its crest's darkening and the faint sky light just outside it; fadeV: m/s over which her speed drops
// them (the fronts are drawn in her frame, so under way they would ride along with her as stripes; the wake map draws the water
// off her side there)
export const RINGS = Object.freeze({ n: 4, minV: 0.004, vRef: 0.03, speed: 0.4, life: 3.5, width: Object.freeze([0.035, 0.02]), fallM: 1.4, dark: 0.35, light: 0.3, fadeV: Object.freeze([0.3, 0.9]) });
// the ring events from her motion: step(t, rel, pitch, sp) once a frame (t s, rel her heave over the mean drawn water m, pitch rad,
// sp her speed m/s) → out (Float32Array(8): (age s, strength) × 4, newest first; strength 0: none)
export function createRings(R = RINGS, halfL = 3.48) {
  const out = new Float32Array(2 * R.n), ev = [];   // ev: { t, s }
  let t1 = null, r1 = 0, p1 = 0, v1 = 0, v2 = 0;
  return {
    get events() { return ev; },
    step(t, rel, pitch, sp = 0) {
      if (t1 != null && t > t1) {
        const dt = t - t1, v = Math.abs(rel - r1) / dt + 0.5 * halfL * Math.abs(pitch - p1) / dt;
        if (v1 > v2 && v1 >= v && v1 > R.minV) { ev.unshift({ t: t1, s: Math.min(1.5, v1 / R.vRef) }); ev.length = Math.min(ev.length, R.n); }
        v2 = v1; v1 = v;
      } else if (t1 != null && t < t1) { ev.length = 0; v1 = v2 = 0; }   // the clock went back (a new start): no stale fronts
      t1 = t; r1 = rel; p1 = pitch;
      const g = 1 - Math.min(1, Math.max(0, (sp - R.fadeV[0]) / (R.fadeV[1] - R.fadeV[0])));
      out.fill(0);
      ev.forEach((e, i) => { out[2 * i] = t - e.t; out[2 * i + 1] = e.s * g * g * (3 - 2 * g); });
      return out;
    },
  };
}
export const HERO_CONTACT = Object.freeze({ ...HERO_PLAN, vMax: 1.0, ring: 0, windM: Object.freeze([1, 5]), ringV: Object.freeze([0.6, 1.5]),
  look: Object.freeze({ line: 0.7, ao: 0.55, aoM: 1.1, sunSide: 0.35, rings: RINGS }) });

// out: her contact record (render/boatContact.js set) from the sim's pose, the mean height y of the drawn water under her and halfL, half
// her waterline length. Her starboard axis is (cos h, sin h) (the contact shader's), her lee for a positive heel
export function heroContactInto(out, pose, y, halfL) {
  const w = pose.trueWind?.speed ?? 0, k = Math.min(1, Math.max(0, (w - HERO_CONTACT.windM[0]) / (HERO_CONTACT.windM[1] - HERO_CONTACT.windM[0])));
  heroCentre(out, pose); out.y = y;
  out.halfL = halfL; out.halfB = HERO_CONTACT.halfB;
  const sp = Math.hypot(pose.u ?? 0, pose.v ?? 0), g = Math.min(1, Math.max(0, (sp - HERO_CONTACT.ringV[0]) / (HERO_CONTACT.ringV[1] - HERO_CONTACT.ringV[0])));
  out.v = Math.min(sp, HERO_CONTACT.vMax);
  out.ring = (HERO_CONTACT.ring + (1 - HERO_CONTACT.ring) * k * k * (3 - 2 * k)) * (1 - g * g * (3 - 2 * g));
  return out;
}

export function createHeroContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', heightAt = null, dims = DEFAULT_DIMS }) {
  const BC = createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name: 'boat', max: 1, stern: HERO_CONTACT.stern, hero: HERO_CONTACT.look });
  const W = new Float32Array(PATCH_FLOATS), rec = {}, halfL = heroHalfL(dims);
  const frame = { x: 0, z: 0, heading: 0, on: 0 };   // her plan in the frame (F.hero: render/boat/hullRim.js), for the water and the hull
  const f4 = [0, 0, 0, 0];   // the same as F.hero's four floats (main.js writes them with the frame)
  const rings = createRings(RINGS, halfL);   // her rings from her motion against the water
  return {
    get stats() { return BC.stats; },
    get frame() { return frame; },
    get f4() { f4[0] = frame.x; f4[1] = frame.z; f4[2] = frame.heading; f4[3] = frame.on; return f4; },
    // t: the frame's clock (s; the rings' ages)
    fill(pose, t = 0) {
      if (!pose) { BC.commit(0); frame.on = 0; return; }
      let y = pose.heave ?? 0;
      if (heightAt) { fillPatch(W, pose.x, pose.z, -Math.sin(pose.heading ?? 0), Math.cos(pose.heading ?? 0), heightAt); y = 0; for (let i = 4; i < 19; i++) y += W[i]; y /= 15; }
      heroContactInto(rec, pose, y, halfL);
      rec.rings = rings.step(t, (pose.heave ?? 0) - y, pose.pitch ?? 0, Math.hypot(pose.u ?? 0, pose.v ?? 0));
      BC.set(0, rec); BC.commit(1);
      frame.x = rec.x; frame.z = rec.z; frame.heading = rec.heading; frame.on = 1;
    },
    draw(pass, c) { BC.draw(pass, c); },
  };
}
