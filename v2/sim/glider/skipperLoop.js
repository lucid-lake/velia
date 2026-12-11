// The boat while you fly: the skipper sails her back and forth on a beam reach between where you left her and a point up to 700 m
// along the reach, so she never runs aground and is near when you come back. Pure (no DOM); through the boat's autopilot hook.
//   const L = createSkipperLoop({ B, depthAt, windFrom });   B.drive(L.drive) … B.drive(null)   L.state { legs, target, drift }
// windFrom: the true wind's direction (rad, from) at the start. The leg runs 105° off the wind, to the side with more clear water,
// pulled back in 100 m steps until every 15 m of it has 4.5 m of water (the clear look's depth); with no clear leg she drops her
// sheets and drifts (the starts have 400 m of open water). The helm is v1's pilot (Helm.toHeading); the crew trims (ctl.sheet null).
import { Helm } from '../../../src/sim/boat.js';
import { CLEAR } from '../clearLook.js';
import { wrap } from '../../../src/sim/core/math.js';

export const SKIPPER_LOOP = Object.freeze({ legM: 700, stepM: 100, minM: 200, offDeg: 105, arriveM: 60 });
const DEG = Math.PI / 180;

// the leg from (x, z) on heading h, as long as clear water allows (m; 0 when even minM is not clear)
export function clearLeg(depthAt, x, z, h, K = SKIPPER_LOOP) {
  const sx = Math.sin(h), sz = -Math.cos(h);
  for (let L = K.legM; L >= K.minM; L -= K.stepM) {
    let ok = true;
    for (let d = 15; d <= L + 60; d += 15) if (!(depthAt(x + sx * d, z + sz * d) >= CLEAR.clearDepthM)) { ok = false; break; }
    if (ok) return L;
  }
  return 0;
}

export function createSkipperLoop({ B, depthAt, windFrom, K = SKIPPER_LOOP }) {
  const s0 = B.phys.state, helm = new Helm({ rudderMaxDeg: B.phys.P.rudder.maxDeg });
  const legs = [wrap(windFrom + K.offDeg * DEG), wrap(windFrom - K.offDeg * DEG)].map((h) => ({ h, L: clearLeg(depthAt, s0.x, s0.z, h, K) }));
  const best = legs[0].L >= legs[1].L ? legs[0] : legs[1];
  const A = { x: s0.x, z: s0.z }, Bp = { x: s0.x + Math.sin(best.h) * best.L, z: s0.z - Math.cos(best.h) * best.L };
  const st = { legs: 0, target: best.L > 0 ? Bp : null, drift: best.L === 0, legM: best.L };
  return {
    state: st,
    drive(t, dt) {
      const s = B.phys.state, ctl = B.ctl;
      if (st.drift) { ctl.rudder = 0; ctl.sheet = 80 * DEG; ctl.throttle = null; return; }   // the main eased right out (rad): she lies and drifts
      const T = st.target;
      if (Math.hypot(T.x - s.x, T.z - s.z) < K.arriveM) { st.target = T === Bp ? A : Bp; st.legs++; }
      const h = Math.atan2(st.target.x - s.x, -(st.target.z - s.z));
      ctl.rudder = helm.toHeading(s, h, dt); ctl.sheet = null; ctl.throttle = null;
    },
  };
}
