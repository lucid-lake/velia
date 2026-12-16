// The sailplane's yaw string: the red wool on the canopy ahead of the pilot streams aft in the airflow and its free end swings across
// the glass with the slip (render/sailplaneMesh.js YAW_STRING; the vertex shader bends it, render/glider.js). The flight turns
// coordinated, so the slip read here is what a pilot sees on the string: the turn's rate against the bank's (slow for the bank: the air
// from the low wing's side; fast: from the high's) and the adverse yaw while the bank changes (rolling right swings the nose left).
// It swings only as the air streams it (none at rest on the ground), and a jump in the attitude (a new start, Try again, a craft placed)
// sets it at rest again, never a flick across the glass.
//   YAW                       coord: the swing a radian per g of the turn's error; adverse: per rad/s of the roll; maxRad; lagS; flowMs:
//                             the airspeeds (m/s) from which the air starts to stream it and at which it streams it fully; jumpRad: a
//                             frame's change of heading or bank past which the attitude jumped
//   yawSwing(s, pose, dt) → rad   the free end's swing (positive: toward starboard); s ({ h, b, swing }, kept between frames) updated
//   yawRest(s) → 0                the string at rest (the sailplane not flown: s forgets its frame)
const G = 9.81;
export const YAW = Object.freeze({ coord: 0.6, adverse: 0.35, maxRad: 0.7, lagS: 0.3, flowMs: Object.freeze([3, 10]), jumpRad: 0.5 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function yawRest(s) { s.h = null; s.b = 0; s.swing = 0; return 0; }
export function yawSwing(s, pose, dt) {
  if (s.h == null || !(dt > 0)) { s.h = pose.heading; s.b = pose.bank; return s.swing; }
  const dh = wrap(pose.heading - s.h), db = pose.bank - s.b;
  if (Math.abs(dh) > YAW.jumpRad || Math.abs(db) > YAW.jumpRad) { yawRest(s); s.h = pose.heading; s.b = pose.bank; return 0; }
  const w = dh / dt, roll = db / dt, V = pose.V ?? 25;
  s.h = pose.heading; s.b = pose.bank;
  // the sideslip (positive: the air from the right of the nose), the string's free end blown downwind of it as far as the air streams it
  const beta = YAW.coord * (G * Math.tan(pose.bank) - V * w) / G + YAW.adverse * roll;
  const flow = Math.max(0, Math.min(1, (V - YAW.flowMs[0]) / (YAW.flowMs[1] - YAW.flowMs[0])));
  const target = Math.max(-YAW.maxRad, Math.min(YAW.maxRad, -beta)) * flow;
  s.swing += (target - s.swing) * (1 - Math.exp(-dt / YAW.lagS));
  return s.swing;
}
