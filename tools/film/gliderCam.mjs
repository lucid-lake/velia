// The film cameras of a glider take (tools/film/glider.mjs), as plain maths: a rig takes the craft's pose each frame and answers the
// frame's { pos, target, fov }, which the page draws in the view's place (?filmcam=1, G.film(pose)). No browser here: the runner and
// tests/film-glider.test.mjs and v2/tests/film-camship.test.mjs use it. The aim follows the craft through a critically damped
// spring led by its velocity. A tripod, a fly-by, a side track and an orbit keep the world's up and one lens; a camera ship and a
// rolling chase fly, roll and lag, and any camera's lens and aim can be keyed (a push-in, a whip pan). Nothing shakes.
//
// The craft: { x, y, z, heading (rad, 0 north, clockwise), bank (rad, + right wing down), vx, vy, vz } world m (x east, y up,
// z south). An offset is [right, up, ahead] m in the craft's level frame (its heading, never its bank or pitch).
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
//   { "kind": "chase", "off": [0, 2.5, -10], "aim": [0, 0.5, 4], "lag": 0.6, "tau": 1, "roll": 0.8, "rollTau": 0.3, "fov": 55 }
//       a chase that rolls with the craft and lags behind it: the eye is towed to its offset on a spring of lag s and the aim
//       follows on one of tau s (both led by the craft's velocity, so they sit still on a steady line and fall behind in a turn,
//       a pull-up or a dive: the craft slides off the frame's centre); the horizon tilts by "roll" of the craft's bank, low-passed
//       over rollTau s.
//   { "kind": "ship", "frame": "craft" | "line" | "start" | "world", "look": "craft" | "frame", "lag": 0, "tau": 0.3, "bank": 0,
//     "rollTau": 0.3, "turn": 1.2, "keys": [ { "t": 0, "pos": [right, up, ahead] | "polar": [deg, radius, up], "look": [right, up, ahead],
//                                           "roll": deg, "fov": deg, "stop": true }, … ] }
//       a camera ship: the eye flies a keyed path. The path's frame: "craft" rides with the craft, in its heading eased over
//       "turn" s (dive in on it, orbit it, pull back from it); "line" is the ship's own steady line, from the craft's first place
//       on at its first velocity, whatever the craft does next (it banks toward the ship, crosses the frame, breaks away);
//       "start" stands at the craft's first place and heading; "world" is world m, [x, y, z]. A key's place is "pos", or "polar":
//       degrees clockwise from the nose, the radius and the height (an orbit from tail to nose is 180 to 0; "craft", "line"
//       and "start" only). The aim is the craft, or with "look": "frame" a point of the path's own frame (the ship looks down
//       its line as the craft leaves); a key's "look" is the offset from it. "roll" tilts the horizon (deg, + the right side
//       down); "bank" adds that share of the craft's bank. Between keys every value flies a smooth curve through them (a key
//       with "stop" is reached at rest; before the first and after the last it holds); a value is keyed by the keys that
//       carry it. "lag" s tows the eye behind its path on a spring.
//       A ship looking straight down (or up) takes its horizon from its frame's heading: the way ahead is the frame's top
//       (a "world" ship's: north).
// Any camera's lens and aim keyed on the take's clock (s from frame 0), as a ship's keys are:
//   "lens": [ { "t": 0, "fov": 38 }, { "t": 2.5, "fov": 16, "stop": true } ]      a push-in (or a pull-back)
//   "pan": [ { "t": 0, "yaw": -70 }, { "t": 0.35, "yaw": 0, "stop": true } ]      the aim turned off its mark about the eye, deg
//                                                                               (yaw + right, "pitch" + up): a whip pan onto the craft
// fov is the vertical field in degrees (20: about a 70 mm lens on a 16:9 frame); tau the aim spring's time (s); aim the point looked
// at, off the craft (the pilot hangs under a wing: [0, -1, 0]).
const DEG = Math.PI / 180;
// a critically damped spring's step: x and its velocity v toward target over dt, with time constant tau → [x, v]
const damp = (x, v, target, tau, dt) => { const w = 2 / tau, e = Math.exp(-w * dt), d = x - target, tmp = (v + w * d) * dt; return [target + (d + tmp) * e, (v - w * tmp) * e]; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// a level-frame offset [right, up, ahead] at a heading, as a world vector
const level = (h, o) => { const s = Math.sin(h), c = Math.cos(h); return [o[0] * c + o[2] * s, o[1], o[0] * s - o[2] * c]; };
const add = (p, v) => [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const FOV = { tripod: 20, flyby: 38, track: 30, orbit: 32, chase: 55, ship: 35 }, TAU = { tripod: 0.5, flyby: 0.4, track: 1.2, orbit: 0.6, chase: 1, ship: 0.3 };
const FRAMES = ['craft', 'line', 'start', 'world'];

// a track's offset and aim at take time t, blended toward its "to"
export function trackAt(cam, t) {
  const off = cam.off, aim = cam.aim ?? [0, 0, 0], m = cam.to;
  if (!m) return { off, aim };
  const u = Math.min(1, Math.max(0, (t - m.from) / (m.until - m.from))), s = u * u * (3 - 2 * u);
  const mix = (a, b) => a.map((v, j) => v + (b[j] - v) * s);
  return { off: mix(off, m.off ?? off), aim: mix(aim, m.aim ?? aim) };
}

// A keyed value's curve: the keys that carry `field` (a number or a vector), flown as a cubic through them on their times, at
// rest at a key with "stop", held before the first and after the last. → (t) => value, or null when no key carries it.
export function keyed(keys, field) {
  const ks = (keys ?? []).filter((k) => k[field] != null).sort((a, b) => a.t - b.t);
  if (!ks.length) return null;
  const vec = Array.isArray(ks[0][field]), val = ks.map((k) => (vec ? k[field] : [k[field]])), n = val[0].length;
  // a key's rate: the slope between its neighbours (an end key: to its one neighbour)
  const rate = (i, j) => { const a = Math.max(0, i - 1), b = Math.min(ks.length - 1, i + 1); return ks[i].stop || a === b ? 0 : (val[b][j] - val[a][j]) / (ks[b].t - ks[a].t); };
  return (t) => {
    let i = 0;
    while (i < ks.length - 2 && t > ks[i + 1].t) i++;
    const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)], h = b.t - a.t, u = h > 0 ? Math.min(1, Math.max(0, (t - a.t) / h)) : 0, u2 = u * u, u3 = u2 * u;
    const out = [];
    for (let j = 0; j < n; j++) out.push((2 * u3 - 3 * u2 + 1) * val[i][j] + (u3 - 2 * u2 + u) * h * rate(i, j) + (-2 * u3 + 3 * u2) * val[Math.min(i + 1, ks.length - 1)][j] + (u3 - u2) * h * rate(Math.min(i + 1, ks.length - 1), j));
    return vec ? out : out[0];
  };
}
// A camera's up for the view direction d, rolled r rad about it (+ the right side down: the horizon tilts as a right bank's does).
// The frame's right is the direction × the world's up; a lens within STEEP of straight down or up has no horizon of its own
// there (that product shrinks to nothing and swings with the least sway of the eye), so its right eases to the heading h's (rad):
// straight down, the frame's top is the way ahead. (No frame is smooth over every direction: this one turns over where a steep
// lens looks back down the heading, 10° off the vertical, as a camera flown over the top of its mark does.)
const STEEP = Math.sin(20 * DEG);
export function rolledUp(d, r, h = 0) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1, dx = d[0] / l, dy = d[1] / l, dz = d[2] / l, hx = Math.cos(h), hz = Math.sin(h);
  const flat = Math.hypot(dx, dz), w = Math.min(1, flat / STEEP), k = flat > 0 ? w / flat : 0;   // k · (d × up): a unit right away from the vertical, nothing on it
  let rx = -dz * k + hx * (1 - w), rz = dx * k + hz * (1 - w);
  if (Math.hypot(rx, rz) < 1e-9) { rx = hx; rz = hz; }   // the two cancel where the frame turns over: the heading's right
  const along = rx * dx + rz * dz, m = Math.hypot(rx - along * dx, along * dy, rz - along * dz);   // square to the lens axis
  const ry = -along * dy / m; rx = (rx - along * dx) / m; rz = (rz - along * dz) / m;
  const c = Math.cos(r), s = Math.sin(r);
  return [(ry * dz - rz * dy) * c + rx * s, (rz * dx - rx * dz) * c + ry * s, (rx * dy - ry * dx) * c + rz * s];
}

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
  // t0: the take's clock at the first pose (s; the runner's first pose is a little before frame 0), for the keyed values
  constructor(cam, t0 = 0) {
    if (!(cam.kind in FOV)) throw new Error(`film camera: unknown kind ${cam.kind}`);
    this.cam = cam; this.fov = cam.fov ?? FOV[cam.kind]; this.tau = cam.tau ?? TAU[cam.kind];
    this.eye = null; this.aim = null; this.aimV = [0, 0, 0]; this.h0 = null; this.head = null; this.headV = 0; this.t = 0; this.t0 = t0;
    this.lens = keyed(cam.lens ?? cam.keys, 'fov'); this.yaw = keyed(cam.pan, 'yaw'); this.pitch = keyed(cam.pan, 'pitch');
    this.bank = 0; this.eyeV = [0, 0, 0];
    if (cam.kind === 'ship') {
      const frame = cam.frame ?? 'craft', polar = keyed(cam.keys, 'polar');
      if (!FRAMES.includes(frame)) throw new Error(`camera ship: unknown frame ${frame}`);
      if (polar && (frame === 'world' || keyed(cam.keys, 'pos'))) throw new Error('camera ship: "polar" keys fly round a craft, line or start frame, and never beside "pos" keys');
      this.frame = frame; this.path = polar ? (t) => { const [a, r, up] = polar(t); return [Math.sin(a * DEG) * r, up, Math.cos(a * DEG) * r]; } : keyed(cam.keys, 'pos');
      if (!this.path) throw new Error('camera ship: no key has a "pos" or a "polar"');
      this.look = keyed(cam.keys, 'look'); this.roll = keyed(cam.keys, 'roll');
    }
  }
  // the camera ship's frame now: its origin, its heading and the velocity it rides at
  shipFrame(c) {
    if (this.frame === 'craft') return { o: [c.x, c.y, c.z], h: this.head, v: [c.vx, c.vy, c.vz] };
    if (this.frame === 'line') return { o: add(this.p0, this.v0.map((v) => v * this.t)), h: this.h0, v: this.v0 };
    return { o: this.frame === 'start' ? this.p0 : [0, 0, 0], h: this.frame === 'start' ? this.h0 : null, v: [0, 0, 0] };
  }
  // a fixed eye's height over the surface, once the runner has read it (agl); before the first pose
  stand(y) { this.standY = y; }
  // the frame's pose for the craft, called once a frame in order; dt 0 on the first
  pose(c, dt) {
    const K = this.cam, p = [c.x, c.y, c.z];
    const ship = K.kind === 'ship', chase = K.kind === 'chase', first = this.h0 == null;
    if (first) {
      this.h0 = c.heading; this.head = c.heading; this.p0 = p; this.v0 = [c.vx, c.vy, c.vz]; this.bank = c.bank ?? 0;
      const f = fixedEye(K, c);
      if (f) this.eye = f.agl != null && this.standY != null ? [f.pos[0], this.standY, f.pos[2]] : f.pos;
    } else {
      this.t += dt;
      [this.head, this.headV] = damp(this.head, this.headV, this.head + wrap(c.heading - this.head), ship ? K.turn ?? 1.2 : this.tau, dt);
      this.bank += ((c.bank ?? 0) - this.bank) * (1 - Math.exp(-dt / (K.rollTau ?? 0.3)));
    }
    const now = this.t0 + this.t, F = ship ? this.shipFrame(c) : null, at = (o) => (F.h == null ? add(F.o, o) : add(F.o, level(F.h, o)));
    const moving = K.kind === 'track' || K.kind === 'orbit' || (ship && K.look === 'frame');
    const T = K.kind === 'track' ? trackAt(K, now) : null;
    const mark = ship ? this.look?.(now) ?? [0, 0, 0] : T ? T.aim : K.aim ?? [0, 0, 0];
    const goal = ship && K.look === 'frame' ? at(mark) : add(p, level(chase ? c.heading : moving || ship ? this.head : this.h0, mark));
    // a tripod's head turns after the craft on the spring, led by the craft's velocity (the spring's lag at a steady speed is the
    // speed times tau: a fast pass would leave a long lens), so a steady craft sits still in the frame and only a change of speed
    // or course eases in; an eye that rides with the craft looks at it rigidly
    const v = [c.vx, c.vy, c.vz];
    if (!this.aim) { this.aim = [...goal]; this.aimV = [...v]; }
    else if (!moving) for (let j = 0; j < 3; j++) [this.aim[j], this.aimV[j]] = damp(this.aim[j], this.aimV[j], goal[j] + v[j] * this.tau, this.tau, dt);
    else this.aim = goal;
    let pos = this.eye;
    if (K.kind === 'track') pos = add(p, level(this.head, T.off));
    if (K.kind === 'orbit') {
      const a = this.h0 + ((K.fromDeg ?? 90) + (K.rateDeg ?? 12) * this.t) * DEG;
      pos = add(p, [Math.sin(a) * K.radius, K.up ?? 0, -Math.cos(a) * K.radius]);
    }
    // an eye that flies: a ship's place on its keyed path, a chase's offset behind the craft; towed on the lag's spring, led by the
    // velocity it rides at, so it sits on its mark on a steady line and falls behind when the craft (or the path) turns or pulls
    if (ship || chase) {
      const to = ship ? at(this.path(now)) : add(p, level(c.heading, K.off ?? [0, 2.5, -10])), lag = K.lag ?? (chase ? 0.6 : 0), ride = ship ? F.v : v;
      if (first || !(lag > 0)) this.eye = to;
      else for (let j = 0; j < 3; j++) [this.eye[j], this.eyeV[j]] = damp(this.eye[j], this.eyeV[j], to[j] + ride[j] * (lag - dt / 2), lag, dt);   // less half a step: the mark handed in is the step's end
      if (first) this.eyeV = [...ride];
      pos = this.eye;
    }
    let target = this.aim;
    if (this.yaw || this.pitch) {   // the pan: the aim turned off its mark about the eye
      const d = sub(target, pos), r = Math.hypot(d[0], d[2]), az = Math.atan2(d[0], -d[2]) + (this.yaw?.(now) ?? 0) * DEG, el = Math.atan2(d[1], r) + (this.pitch?.(now) ?? 0) * DEG, l = Math.hypot(r, d[1]);
      target = add(pos, [Math.sin(az) * Math.cos(el) * l, Math.sin(el) * l, -Math.cos(az) * Math.cos(el) * l]);
    }
    const out = { pos: [...pos], target: [...target], fov: this.lens ? this.lens(now) : this.fov };
    const roll = ship ? ((this.roll?.(now) ?? 0) * DEG + (K.bank ?? 0) * this.bank) : chase ? (K.roll ?? 0.8) * this.bank : 0;
    if (ship || chase) out.up = rolledUp(sub(target, pos), roll, ship ? F.h ?? 0 : this.head);
    return out;
  }
}

// the craft one frame on at its velocity: the pose a take's camera is asked for before the page steps that frame
export const ahead = (c, dt) => ({ ...c, x: c.x + c.vx * dt, y: c.y + c.vy * dt, z: c.z + c.vz * dt });

// A pilot's head on the game's own eye (the cockpit's view; a shot's "head", with no "camera"): the pose { head: { yaw, pitch, roll
// (deg), right, up, fwd (m) } } the page lays on its eye (v2/living/gliderPlayer.js filmHead). Never shaky: every part is slow.
//   "lead": [ { "t": 6, "yaw": 0, "stop": true }, { "t": 6.6, "yaw": -4, "stop": true }, … ]   keyed looks on the take's clock (s, as
//       a ship's keys; yaw + right, pitch + up): the head turns into a turn before the wing rolls, and back after
//   "follow": 0.2    the share of the bank the head holds back toward the horizon, on an under-damped spring (about 0.7 Hz): it
//       lags the roll in, then settles a little past it on the roll out
//   "sway": 1        the scale of a slow drift of the head (about 0.5 deg and 1.5 cm, 0.05 to 0.3 Hz)
//   "bob": 1         the scale of the head's heave: its lag behind a change in the craft's climb (a gust's lift or sink; up to 3 cm) and a
//       light bob (0.6 cm); a steady climb or sink moves it not at all
const wave = (t, parts) => parts.reduce((s, [a, hz, ph]) => s + a * Math.sin(2 * Math.PI * hz * t + ph), 0);
export class HeadRig {
  constructor(h = {}, t0 = 0) {
    this.h = h; this.t0 = t0; this.t = 0; this.first = true;
    this.yaw = keyed(h.lead, 'yaw'); this.pitch = keyed(h.lead, 'pitch');
    this.roll = 0; this.rollV = 0; this.vy = 0; this.vyV = 0;
  }
  pose(c, dt) {
    const h = this.h, follow = h.follow ?? 0.2, sway = h.sway ?? 1, bob = h.bob ?? 1, aim = -follow * (c.bank ?? 0) / DEG;
    if (this.first) { this.first = false; this.roll = aim; this.vy = c.vy ?? 0; }
    else {
      this.t += dt;
      const w = 2 * Math.PI * 0.7, zeta = 0.55, a = w * w * (aim - this.roll) - 2 * zeta * w * this.rollV;
      this.rollV += a * dt; this.roll += this.rollV * dt;
      [this.vy, this.vyV] = damp(this.vy, this.vyV, c.vy ?? 0, 0.4, dt);
    }
    const t = this.t0 + this.t, lag = Math.max(-0.03, Math.min(0.03, 0.02 * (this.vy - (c.vy ?? 0))));
    const head = {
      yaw: (this.yaw?.(t) ?? 0) + sway * wave(t, [[0.32, 0.11, 1.3], [0.18, 0.23, 0.4], [0.08, 0.31, 2.7]]),
      pitch: (this.pitch?.(t) ?? 0) + sway * wave(t, [[0.22, 0.13, 2.1], [0.1, 0.29, 0.9]]) + bob * wave(t, [[0.08, 0.9, 0.2], [0.05, 1.4, 1.9]]),
      roll: this.roll + sway * wave(t, [[0.25, 0.09, 0.7], [0.1, 0.21, 2.2]]),
      right: sway * wave(t, [[0.012, 0.07, 0.3], [0.004, 0.19, 1.6]]),
      up: bob * (lag + wave(t, [[0.004, 0.9, 0.5], [0.002, 1.4, 2.4]])) + sway * wave(t, [[0.006, 0.17, 1.1]]),
      fwd: sway * wave(t, [[0.01, 0.05, 2.0]]),
    };
    for (const k in head) head[k] = +head[k].toFixed(5);
    return { head };
  }
}
