// The kayaks' and the paddleboards' contact with the lake (src/core/features.js craftContact): one shared quad (render/boatContact.js,
// the small look): the dark line at the hull, a hand's broken ring, and from a cruise's pace v1's bow ripple, a V of broken water off
// the bow at 38° each side (faded in with the eye's height over it: seen low across the water a flat V reads as bars), one instanced
// draw for every kayak (full, mid and far) and board. Each record: her centre on the drawn water, her heading, her plan, her speed.
//   const PC = createPaddlerContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat })
//   PC.fill(draws, boards, heightAt)   once a frame (draws: the kayak fleet's records { full, mid, far }, each { x, z, water, heading
//   or yaw, v }; boards: the paddleboards' { x, z, heading, v, out }; either may be null);   PC.draw(pass, c)   after the water
//   PC.stats   { shown, calls, kayaks, boards }: this frame's hulls in the quad (of them kayaks and boards), its draws
import { createBoatContact, CONTACT_LOOKS } from './boatContact.js';
import { MAX_FULL, MAX_MID, MAX_FAR } from './kayaks.js';
import { KAYAK } from '../../src/props/kayak/dims.js';
import { BOARD } from '../sim/supPose.js';
import { SUP_RENDER } from './sup.js';

// each hull's waterline plan (half length, half beam, its centre aft of the hull's origin; m), as its mesh meets the water: the
// kayak's 2.89 m × 0.73 m waterline at its draft runs from 1.33 m ahead of its origin to 1.56 m aft (its bow rises clear on the
// rocker: a plan to the stem laid the line and shade on the water under the raised bow, a dark tab ahead of it), the plan to 1.47 m
// aft (where the pointed stern is still as wide as the plan's blunt tail); the board's 3.16 m × 0.75 m from 1.49 m ahead to its tail
// (the nose on its rocker clear), out to its rails (a plan inside them hid the line under the round rail); stern: the plan's half
// beam at the tail as a share of its widest (both draw in aft: a full-beam tail drew the line in the water off the kayak's quarters)
export const PADDLER_PLAN = Object.freeze({ kayak: Object.freeze([KAYAK.length * 0.412, KAYAK.beam * 0.46, KAYAK.length * 0.021]),
  board: Object.freeze([BOARD.L * 0.472, BOARD.B * 0.49, BOARD.L * 0.028]), stern: 0.35 });
const PADDLER_MAX = MAX_FULL + MAX_MID + MAX_FAR + SUP_RENDER.max;

export function createPaddlerContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float' }) {
  const BC = createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name: 'paddler', max: PADDLER_MAX, stern: PADDLER_PLAN.stern, look: CONTACT_LOOKS.small });
  const rec = {}, stats = { shown: 0, calls: 0, kayaks: 0, boards: 0 };
  let n = 0;
  // her plan's centre aft of her origin along her heading (the bow ahead: sin, -cos)
  const put = (x, y, z, heading, [halfL, halfB, aft], v) => {
    rec.x = x - Math.sin(heading) * aft; rec.y = y; rec.z = z + Math.cos(heading) * aft; rec.heading = heading; rec.halfL = halfL; rec.halfB = halfB;
    rec.v = Math.abs(v ?? 0); BC.set(n++, rec);
  };
  const kayak = (r) => put(r.x, r.water, r.z, r.heading ?? -r.yaw, PADDLER_PLAN.kayak, r.v);
  return {
    get stats() { return Object.assign(stats, BC.stats); },
    fill(draws, boards, heightAt) {
      n = 0;
      if (draws) { draws.full.forEach(kayak); draws.mid.forEach(kayak); draws.far.forEach(kayak); }
      stats.kayaks = n;
      if (boards) for (const b of boards) if (b.out) put(b.x, heightAt(b.x, b.z), b.z, b.heading, PADDLER_PLAN.board, b.v);
      stats.boards = n - stats.kayaks;
      BC.commit(n);
    },
    draw(pass, c) { BC.draw(pass, c); },
  };
}
