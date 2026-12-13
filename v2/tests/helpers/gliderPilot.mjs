// A scripted pilot for the glider's fun bars, flying either model through its own calls (sim/glider/flight.js: PRO; sim/glider/arcade.js:
// arcade) in still air at 1/60 s. Each flight returns its numbers; nothing here asserts.
//   drop(model, craft, { brake }) → { s, m, vEndKmh }   from a level cruise 1000 m up, the nose full down (and the brake held): the time and
//                                     the distance flown until 300 m are lost
//   turn180(model, craft) → s            a full bank from level flight until the heading has turned 180°
//   reach(model, craft, { start, target, groundY, nearAt, maxS }) → { s, miss, overM, landed }   flies at the target point: s the time to
//                                     come within 50 m of it (null: never within maxS), miss the closest it came (m), overM the farthest
//                                     past it along the line from the start before it got there (m), landed a touch of the ground
//   dipReturn(model, craft) → share      a full dive from cruise until 80 % of the way to the top speed, then a full pull until the speed is back: the height
//                                     won back from the lowest point over the height lost to it (arcade)
// model: { kind: 'pro' | 'arcade', createCraft, stepFrame, airspeed } (the module's namespace with its kind)
import { POLARS, steadyGlide } from '../../sim/glider/polars.js';
import { rho } from '../../sim/glider/flight.js';
import { arcadeSpeeds, ARC } from '../../sim/glider/arcade.js';

const DT = 1 / 60, DEG = Math.PI / 180;
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, dq: 0, gw: 0, gx: 0, gz: 0 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const cruiseOf = (model, craft, y = 0) => (model.kind === 'arcade' ? arcadeSpeeds(craft).cruiseMs : steadyGlide(POLARS[craft], POLARS[craft].clTrim, rho(y)).speedMs);
export const make = (model, craft, p, heading = 0, speedMs = cruiseOf(model, craft, p.y)) =>
  model.createCraft(model.kind === 'arcade' ? craft : POLARS[craft], { p: { ...p }, heading, speedMs, w: { x: 0, y: 0, z: 0 } });

export function drop(model, craft, { brake = 0 } = {}) {
  const c = make(model, craft, { x: 0, y: 1000, z: 0 }), ctl = { pitch: 1, roll: 0, brake };
  let t = 0;
  while (c.p.y > 700 && t < 120) { model.stepFrame(c, ctl, STILL, () => -1e9, DT); t += DT; }
  return { s: t, m: Math.hypot(c.p.x, c.p.z), vEndKmh: model.airspeed(c) * 3.6 };
}

export function turn180(model, craft) {
  const c = make(model, craft, { x: 0, y: 1000, z: 0 }), ctl = { pitch: 0, roll: 1, brake: 0 };
  let t = 0, turned = 0, h = c.heading;
  while (turned < Math.PI && t < 60) { model.stepFrame(c, ctl, STILL, () => -1e9, DT); t += DT; turned += wrap(c.heading - h); h = c.heading; }
  return t;
}

export function dipReturn(model, craft) {
  const c = make(model, craft, { x: 0, y: 1000, z: 0 }), V0 = model.airspeed(c), top = arcadeSpeeds(craft).topMs, ctl = { pitch: 1, roll: 0, brake: 0 };
  let t = 0;
  while (model.airspeed(c) < V0 + 0.8 * (top - V0) && t < 60) { model.stepFrame(c, ctl, STILL, () => -1e9, DT); t += DT; }
  let low = c.p.y; ctl.pitch = -1;
  while (model.airspeed(c) > V0 && t < 120) { model.stepFrame(c, ctl, STILL, () => -1e9, DT); t += DT; low = Math.min(low, c.p.y); }
  return (c.p.y - low) / (1000 - low);
}

// the pilot: heads for the target; in arcade it points the path at a line 10 m over the surface (a 24° dive at most, so the
// height becomes speed) until the last 300 m (low for the flow), then at the target; a target under a 31° line it flies straight at;
// on that last leg it holds the brake where the line is steeper than the dive or it comes in fast and high. In PRO it dives while
// above the glide it can fly and spirals down when it arrives too high
export function reach(model, craft, { start, heading = null, target, groundY, nearAt = () => Infinity, maxS = 300 }) {
  const dx0 = target.x - start.x, dz0 = target.z - start.z, d0 = Math.hypot(dx0, dz0), ux = dx0 / d0, uz = dz0 / d0;
  const c = make(model, craft, start, heading ?? Math.atan2(dx0, -dz0)), ctl = { pitch: 0, roll: 0, brake: 0 }, air = { ...STILL, near: Infinity };
  const foot = c.polar.footM;
  let t = 0, miss = Infinity, overM = 0, landed = false, spiral = false;
  while (t < maxS) {
    const dx = target.x - c.p.x, dz = target.z - c.p.z, d = Math.hypot(dx, dz), e = c.p.y - target.y, D = Math.hypot(d, e);
    miss = Math.min(miss, D);
    if (D <= 50) return { s: t, miss, overM, landed };
    overM = Math.max(overM, (c.p.x - target.x) * ux + (c.p.z - target.z) * uz);
    const bearing = Math.atan2(dx, -dz), err = wrap(bearing - c.heading);
    if (model.kind === 'arcade') {
      const S = arcadeSpeeds(craft), V = model.airspeed(c);
      const surf = Math.max(0, groundY(c.p.x, c.p.z)), lowY = surf + 10 + foot;
      const steep = e > 0.6 * d, run = d > 300 && !steep;   // steep: the target under a 31° line, straight at it with the brake
      const aimY = run ? lowY : target.y, look = Math.max(V * 2.5, 60, (c.p.y - aimY) * 2.2);
      const gWant = run ? Math.atan2(aimY - c.p.y, look) : Math.atan2(aimY - c.p.y, Math.max(d, 1));
      const gl = -ARC.glideDeg * DEG;
      ctl.pitch = gWant <= gl ? Math.min(1, (gWant - gl) / (-ARC.downDeg * DEG - gl)) : -Math.min(1, (gWant - gl) / (ARC.upDeg * DEG - gl));
      ctl.brake = !run && (gWant < -ARC.downDeg * DEG + 2 * DEG || (V > S.cruiseMs * 1.6 && e > 0)) ? 1 : 0;
      ctl.roll = Math.max(-1, Math.min(1, err * 2.5));
      air.near = nearAt(c.p.x, c.p.y - foot, c.p.z);
    } else {
      const glide = 6;   // the PRO pilot's working glide at full speed (the hang glider's about 6.4; the others flatter)
      if (!spiral && d < 250 && e > 60 && e / Math.max(d, 1) > 1 / glide) spiral = true;
      if (spiral && e < 40) spiral = false;
      ctl.roll = spiral ? 1 : Math.max(-1, Math.min(1, err * 2.5));
      ctl.pitch = e / Math.max(d, 1) > 1 / glide * 0.6 || spiral ? 1 : 0;
    }
    model.stepFrame(c, ctl, air, groundY, DT);
    t += DT;
    if (c.contact.touched || c.ground) { landed = true; break; }
  }
  return { s: null, miss, overM, landed };
}
