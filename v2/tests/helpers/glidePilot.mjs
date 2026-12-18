// A scripted pilot for the one flight model's fun bars (sim/glider/glide.js) in still air at 1/60 s. Each flight returns its numbers;
// nothing here asserts.
//   fly(craft, ctl, s) → { sinkMs, glide, vEndKmh, vMaxKmh, bankDeg, clShare }   a fixed input held s seconds from 1500 m (clShare: the
//                                     highest CL flown over the craft's clMax)
//   drop(craft, ctl) → { s, vEndKmh }       the time to lose 300 m from 1000 m with ctl held
//   turn180(craft) → s                      a full bank from level until the heading has turned 180°
//   dip(craft) → { back, topKmh }           6 s of full dive, then a full pull until the speed is back: the height won back over the
//                                           height lost
//   reach(craft, distM) → { s, landed }     from 300 m over the water to a mark distM away at the surface: the path pointed at it, the
//                                           descent tool where the line is steeper than the path flown and the wing is already at its
//                                           steepest (a full dive, or the paraglider on its bar) (s null: not within 50 m in 300 s)
//   handsOffLand(craft) → { s, vDownMs, kmh }   from 60 m, hands off, until the touchdown
import * as M from '../../sim/glider/glide.js';
import { POLARS } from '../../sim/glider/polars.js';

const DT = 1 / 60, DEG = Math.PI / 180;
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, dq: 0, gw: 0, gx: 0, gz: 0 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NONE = () => -1e9;
export function make(craft, y = 1500) {
  const P = POLARS[craft], at = (v) => ({ p: { x: 0, y, z: 0 }, heading: 0, speedMs: v, w: { x: 0, y: 0, z: 0 } });
  return M.createCraft(P, at(M.createCraft(P, at(12)).trimMs * Math.sqrt(1.225 / 1.0)));
}

export function fly(craft, ctl, s) {
  const c = make(craft);
  let t = 0, d = 0, px = 0, pz = 0, vMax = 0, clShare = 0;
  while (t < s) {
    M.stepFrame(c, ctl, STILL, NONE, DT); t += DT;
    d += Math.hypot(c.p.x - px, c.p.z - pz); px = c.p.x; pz = c.p.z;
    vMax = Math.max(vMax, M.airspeed(c)); clShare = Math.max(clShare, c.clEff / c.polar.clMax);
  }
  const lost = 1500 - c.p.y;
  return { sinkMs: lost / s, glide: d / Math.max(lost, 0.01), vEndKmh: M.airspeed(c) * 3.6, vMaxKmh: vMax * 3.6, bankDeg: c.bank / DEG, clShare };
}

export function drop(craft, ctl) {
  const c = make(craft, 1000);
  let t = 0;
  while (c.p.y > 700 && t < 120) { M.stepFrame(c, ctl, STILL, NONE, DT); t += DT; }
  return { s: t, vEndKmh: M.airspeed(c) * 3.6 };
}

export function turn180(craft) {
  const c = make(craft, 1000);
  let t = 0, turned = 0, h = c.heading;
  while (turned < Math.PI && t < 60) { M.stepFrame(c, { roll: 1 }, STILL, NONE, DT); t += DT; turned += wrap(c.heading - h); h = c.heading; }
  return t;
}

export function dip(craft) {
  const c = make(craft, 1000), V0 = M.airspeed(c);
  let t = 0;
  while (t < 6) { M.stepFrame(c, { pitch: 1 }, STILL, NONE, DT); t += DT; }
  const top = M.airspeed(c);
  let low = c.p.y;
  while (M.airspeed(c) > V0 && t < 60) { M.stepFrame(c, { pitch: -1 }, STILL, NONE, DT); t += DT; low = Math.min(low, c.p.y); }
  return { back: (c.p.y - low) / (1000 - low), topKmh: top * 3.6 };
}

export function reach(craft, distM) {
  const P = POLARS[craft], A = M.GLIDE[craft], c = make(craft, 300 + P.footM), T = { x: 0, y: P.footM, z: -distM }, mid = -Math.atan(1 / 8);
  let t = 0;
  while (t < 300) {
    const dx = T.x - c.p.x, dz = T.z - c.p.z, d = Math.hypot(dx, dz), e = c.p.y - T.y;
    if (Math.hypot(d, e) <= 50) return { s: t, landed: false };
    const g = -Math.atan2(e, Math.max(d, 1)), err = wrap(Math.atan2(dx, -dz) - c.heading);
    const pitch = g < mid ? Math.min(1, (g - mid) / (-A.diveDeg * DEG - mid)) : 0;
    M.stepFrame(c, { pitch, roll: Math.max(-1, Math.min(1, err * 2.5)), brake: g < Math.asin(c.v.y / M.airspeed(c)) - 2 * DEG && (pitch >= 1 || c.cl <= A.clMin * 1.05) ? 1 : 0 }, STILL, () => 0, DT);
    t += DT;
    if (c.contact.touched) return { s: null, landed: true };
  }
  return { s: null, landed: false };
}

export function handsOffLand(craft) {
  const c = make(craft, 60);
  let t = 0;
  while (!c.contact.touched && t < 200) { M.stepFrame(c, {}, STILL, () => 0, DT); t += DT; }
  return { s: t, vDownMs: c.contact.hit, kmh: M.airspeed(c) * 3.6 };
}
