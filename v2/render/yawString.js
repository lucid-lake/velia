// The sailplane's yaw string: the red wool on the canopy ahead of the pilot streams aft in the airflow and its free end swings across
// the glass with the slip (render/sailplaneMesh.js YAW_STRING; the vertex shader bends it, render/glider.js). The flight turns
// coordinated, so the slip read here is what a pilot sees on the string: the turn's rate against the bank's (slow for the bank: the air
// from the low wing's side; fast: from the high's) and the adverse yaw while the bank changes (rolling right swings the nose left).
//   YAW                       coord: the swing a radian per g of the turn's error; adverse: per rad/s of the roll; maxRad; lagS
//   yawSwing(s, pose, dt) → rad   the free end's swing (positive: toward starboard); s ({ h, b, swing }, kept between frames) updated
const G = 9.81;
export const YAW = Object.freeze({ coord: 0.6, adverse: 0.35, maxRad: 0.7, lagS: 0.3 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function yawSwing(s, pose, dt) {
  if (s.h == null || !(dt > 0)) { s.h = pose.heading; s.b = pose.bank; return s.swing; }
  const w = wrap(pose.heading - s.h) / dt, roll = (pose.bank - s.b) / dt, V = pose.V ?? 25;
  s.h = pose.heading; s.b = pose.bank;
  // the sideslip (positive: the air from the right of the nose), the string's free end blown downwind of it
  const beta = YAW.coord * (G * Math.tan(pose.bank) - V * w) / G + YAW.adverse * roll;
  const target = Math.max(-YAW.maxRad, Math.min(YAW.maxRad, -beta));
  s.swing += (target - s.swing) * (1 - Math.exp(-dt / YAW.lagS));
  return s.swing;
}
