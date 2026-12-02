// Cruise's look at her bow (2026-12-01): every 45–90 s (seeded) the Boat view's follow camera swings slowly round to 30–45° off
// her windward bow (her bow, the sails and the crew from the front), holds 6–10 s and swings back astern. Each swing is a
// smoothstep over SWING.moveS, never a cut: the whole follow pose turns round her centre, so her size and place on screen
// stay the Boat view's. Never in a tack or gybe (busy), in another view, under Reduce Motion or while the player drags:
// a swing under way eases back early; a drag folds what is left into the follow camera's own yaw (no jump) and ends it.
// Pure (no DOM, no wall clock, no Math.random): v2/tests/cruise-route.test.mjs drives it.
//   const sw = createFrontSwing({ seed })
//   sw.step(dt, { busy, drag, reduced, side }) → { yaw (rad, the offset to add to the follow camera's yaw), fold (rad: a drag
//                                                 ended the swing; add it to the follow yaw once), phase }
//   side: +1 or −1, which way round (the voyage passes the windward side: the sign of the true wind angle)
//   rotatePose(pose, c, yaw) → the pose turned by yaw round the vertical through c (the follow camera's sense)
import { hash01 } from '../../src/sim/modes/chill/navigator.js';

const DEG = Math.PI / 180;
export const SWING = Object.freeze({ gapS: [45, 90], moveS: 5.5, holdS: [6, 10], offBowDeg: [30, 45], waitS: 10, minBackS: 2, dollyK: 1.7 });
const ease = (u) => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t); };
const lerp = (r, u) => r[0] + (r[1] - r[0]) * u;

export function createFrontSwing({ seed = 1, S = SWING } = {}) {
  let n = 0, phase = 'wait', t = 0, gap = lerp(S.gapS, hash01(seed, 900)), hold = 0, amp = 0, yaw = 0, from = 0, backS = S.moveS;
  const back = () => { phase = 'back'; t = 0; from = yaw; backS = Math.max(S.minBackS, S.moveS * Math.abs(yaw) / Math.max(1e-6, Math.abs(amp))); };
  const rest = () => { phase = 'wait'; t = 0; yaw = 0; n++; gap = lerp(S.gapS, hash01(seed, 900 + n)); };
  return {
    get phase() { return phase; }, get yaw() { return yaw; }, get count() { return n; }, get nextS() { return phase === 'wait' ? gap - t : 0; },
    step(dt, { busy = false, drag = false, reduced = false, side = 1 } = {}) {
      t += dt;
      const blocked = busy || reduced;
      if (drag && phase !== 'wait') { const f = yaw; rest(); return { yaw: 0, fold: f, phase }; }
      if (phase === 'wait') {
        if (t >= gap) {
          if (blocked || drag) { t = gap - S.waitS; }   // not now: try again in SWING.waitS
          else {
            const off = lerp(S.offBowDeg, hash01(seed, 950 + n)) * DEG;
            amp = -(side < 0 ? -1 : 1) * (Math.PI - off); hold = lerp(S.holdS, hash01(seed, 970 + n));
            phase = 'out'; t = 0;
          }
        }
      }
      if (phase === 'out') { yaw = amp * ease(t / S.moveS); if (blocked) back(); else if (t >= S.moveS) { phase = 'hold'; t = 0; yaw = amp; } }
      else if (phase === 'hold') { if (blocked || t >= hold) back(); }
      if (phase === 'back') { yaw = from * (1 - ease(t / backS)); if (t >= backS) rest(); }
      return { yaw, fold: 0, phase };
    },
  };
}

// the pose turned by yaw round the vertical through c; on the way round the eye also backs off (up to SWING.dollyK × at a
// full swing: the close chase's distance from the bow side would crop her bow and sails) and the aim comes in to her middle
export function rotatePose(p, c, yaw, { dollyK = SWING.dollyK } = {}) {
  if (!yaw || !p) return p;
  const cs = Math.cos(yaw), sn = Math.sin(yaw), w = Math.min(1, Math.abs(yaw) / (0.75 * Math.PI)), k = 1 + (dollyK - 1) * w;
  const turn = (q, kk) => { const dx = q[0] - c[0], dz = q[2] - c[2]; return [c[0] + (dx * cs - dz * sn) * kk, c[1] + (q[1] - c[1]) * kk, c[2] + (dz * cs + dx * sn) * kk]; };
  const t = turn(p.target, 1);
  return { ...p, pos: turn(p.pos, k), target: [t[0] + (c[0] - t[0]) * w, t[1], t[2] + (c[2] - t[2]) * w] };
}
