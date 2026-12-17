// The film cameras of a glider take (tools/film/glider.mjs), as plain maths: a rig takes the craft's pose each frame and answers the
// frame's { pos, target, fov }, which the page draws in the view's place (?filmcam=1, G.film(pose)). No browser here: the runner and
// tests/film-glider.test.mjs use it. The aim follows the craft through a critically damped
// spring led by its velocity, the up is the world's and there is one lens a take: nothing shakes, rolls or zooms.
//
// The craft: { x, y, z, heading (rad, 0 north, clockwise), vx, vy, vz } world m (x east, y up, z south). An offset is
// [right, up, ahead] m in the craft's level frame (its heading, never its bank or pitch).
// A take's "camera":
//   { "kind": "tripod", "at": [x, y, z] | "off": [right, up, ahead], "agl": m, "fov": 20, "tau": 0.5, "aim": [right, up, ahead] }
//       a fixed eye with a long lens that turns with the craft. "off" is from the craft at the take's first frame; "agl" stands the
//       eye that high over the surface under it in place of off's up (the runner reads the surface: fixedEye, then rig.stand(y)).
//       The ramp run's front quarter is a tripod ahead of the pilot and off to one side, at the height of a head.
//   { "kind": "flyby", "ahead": 120, "side": 14, "up": -3 | "agl": 2, "fov": 38, "tau": 0.4 }
//       a tripod on the craft's own path: that far along its velocity at the first frame, off to one side; the craft comes past it.
//   { "kind": "track", "off": [right, up, ahead], "fov": 30, "tau": 1.2, "aim": [...] }
//       a low side tracking shot: the eye rides beside the craft at the offset, in the craft's heading eased over tau s, so a bank
//       and a turn show against the world and the eye never swings with them.
//   { "kind": "orbit", "radius": 30, "up": 6, "fromDeg": 90, "rateDeg": 12, "fov": 32, "aim": [...] }
//       the eye circles the craft: fromDeg clockwise from its nose at the first frame, turning rateDeg a second.
// fov is the vertical field in degrees (20: about a 70 mm lens on a 16:9 frame); tau the aim spring's time (s); aim the point looked
// at, off the craft (the pilot hangs under a wing: [0, -1, 0]).
const DEG = Math.PI / 180;
// a critically damped spring's step: x and its velocity v toward target over dt, with time constant tau → [x, v]
const damp = (x, v, target, tau, dt) => { const w = 2 / tau, e = Math.exp(-w * dt), d = x - target, tmp = (v + w * d) * dt; return [target + (d + tmp) * e, (v - w * tmp) * e]; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// a level-frame offset [right, up, ahead] at a heading, as a world vector
const level = (h, o) => { const s = Math.sin(h), c = Math.cos(h); return [o[0] * c + o[2] * s, o[1], o[0] * s - o[2] * c]; };
const add = (p, v) => [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
const FOV = { tripod: 20, flyby: 38, track: 30, orbit: 32 }, TAU = { tripod: 0.5, flyby: 0.4, track: 1.2, orbit: 0.6 };

// a tripod's or a fly-by's eye for a craft at the take's first frame: { pos: [x, y, z], agl: m | null }; null for an eye that moves.
// With agl the runner replaces pos[1] by the surface there plus agl.
export function fixedEye(cam, c0) {
  const p0 = [c0.x, c0.y, c0.z];
  if (cam.kind === 'tripod') return { pos: cam.at ? [...cam.at] : add(p0, level(c0.heading, cam.off)), agl: cam.agl ?? null };
  if (cam.kind === 'flyby') {
    const v = Math.hypot(c0.vx, c0.vy, c0.vz) || 1, u = [c0.vx / v, c0.vy / v, c0.vz / v], track = Math.atan2(c0.vx, -c0.vz);
    const on = add(p0, [u[0] * cam.ahead, u[1] * cam.ahead, u[2] * cam.ahead]);
    return { pos: add(on, level(track, [cam.side ?? 0, cam.up ?? 0, 0])), agl: cam.agl ?? null };
  }
  return null;
}

export class GliderRig {
  constructor(cam) {
    if (!(cam.kind in FOV)) throw new Error(`film camera: unknown kind ${cam.kind}`);
    this.cam = cam; this.fov = cam.fov ?? FOV[cam.kind]; this.tau = cam.tau ?? TAU[cam.kind];
    this.eye = null; this.aim = null; this.aimV = [0, 0, 0]; this.h0 = null; this.head = null; this.headV = 0; this.t = 0;
  }
  // a fixed eye's height over the surface, once the runner has read it (agl); before the first pose
  stand(y) { this.standY = y; }
  // the frame's pose for the craft, called once a frame in order; dt 0 on the first
  pose(c, dt) {
    const K = this.cam, p = [c.x, c.y, c.z];
    if (this.h0 == null) {
      this.h0 = c.heading; this.head = c.heading;
      const f = fixedEye(K, c);
      if (f) this.eye = f.agl != null && this.standY != null ? [f.pos[0], this.standY, f.pos[2]] : f.pos;
    } else {
      this.t += dt;
      [this.head, this.headV] = damp(this.head, this.headV, this.head + wrap(c.heading - this.head), this.tau, dt);
    }
    const moving = K.kind === 'track' || K.kind === 'orbit';
    const goal = add(p, level(moving ? this.head : this.h0, K.aim ?? [0, 0, 0]));
    // a tripod's head turns after the craft on the spring, led by the craft's velocity (the spring's lag at a steady speed is the
    // speed times tau: a fast pass would leave a long lens), so a steady craft sits still in the frame and only a change of speed
    // or course eases in; an eye that rides with the craft looks at it rigidly
    const v = [c.vx, c.vy, c.vz];
    if (!this.aim) { this.aim = [...goal]; this.aimV = [...v]; }
    else if (!moving) for (let j = 0; j < 3; j++) [this.aim[j], this.aimV[j]] = damp(this.aim[j], this.aimV[j], goal[j] + v[j] * this.tau, this.tau, dt);
    else this.aim = goal;
    let pos = this.eye;
    if (K.kind === 'track') pos = add(p, level(this.head, K.off));
    if (K.kind === 'orbit') {
      const a = this.h0 + ((K.fromDeg ?? 90) + (K.rateDeg ?? 12) * this.t) * DEG;
      pos = add(p, [Math.sin(a) * K.radius, K.up ?? 0, -Math.cos(a) * K.radius]);
    }
    return { pos: [...pos], target: [...this.aim], fov: this.fov };
  }
}

// the craft one frame on at its velocity: the pose a take's camera is asked for before the page steps that frame
export const ahead = (c, dt) => ({ ...c, x: c.x + c.vx * dt, y: c.y + c.vy * dt, z: c.z + c.vz * dt });
