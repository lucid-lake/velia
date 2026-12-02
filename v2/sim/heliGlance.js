// The look up at a passing helicopter (a person in the cockpit hears the rotors and raises their head): the follow camera's aim
// turned toward a close, audible helicopter for a few seconds, then back. Only the aim turns (the eye stays where it is: a head,
// not a crane); the turn is a critically damped spring on the yaw and pitch offsets, so it eases in and out and trails the
// helicopter a little (no lock-on). Pure: no DOM, no GPU, no wall clock (the page passes dt and the inputs).
//   const G = createHeliGlance({ on })
//   G.step(dt, pose, { helis, input })  → the pose to draw (pose itself when idle; a reused object while it looks)
//      pose: { pos: [x, y, z], target: [x, y, z], fov, … } (the follow camera's)   helis: the sim's (pose: x, y, z, heading, v, on)
//      input: { orbit, zoom, steer, pull, trim, helm (0-1), race, played, turnRate (rad/s), reduced, quiet, off }
//   G.state   'idle' | 'look' | 'back'   G.stats

const DEG = Math.PI / 180;
export const GLANCE = Object.freeze({
  hearM: 600,              // m (slant): the rotor sound noticeable (living/helicopter-sound.js heliGain ≈ 0.1 there)
  nearM: 450,              // the pass comes this close (horizontally) within aheadS
  aheadS: 14,              // s: the look-ahead for the pass's closest point (straight line at its speed)
  minClosing: 4,           // m/s: it is coming nearer
  byM: 320,                // m: or it is this near (just gone over)
  leadS: 5,                // s: the look starts this long before its closest point (the sound loud by then): it covers the crossing
  minElevDeg: 1,           // above the horizon (seen from the eye)
  maxYawDeg: 75,           // the head turned at most this far off the boat's view (each way)
  maxPitchDeg: 36,         // and raised at most this far (from the cockpit, not straight up)
  minPitchDeg: -3,
  turnW: 3.7,              // rad/s: the turn's spring (≈ 1.1 s to 90 %)
  backW: 3.9,              // rad/s: the drift back (≈ 1.5 s to within a degree)
  cancelW: 20,             // rad/s: a player's own camera input: back within ≈ 0.25 s
  easeS: 0.28,             // s: the aim itself eased first (a head starts moving gently, never with a kick)
  followS: 3.6,            // s it follows after the turn
  turnS: 1.0,              // s: the turn's own length before the follow counts
  maxLookS: 7.5,           // s: at most this long looking (then back)
  loseYawDeg: 110,         // it has gone behind the head: back
  loseM: 1100,             // or this far
  cooldownS: 180,          // s from the end of one look to the next
  steerHard: 0.5, turnHardDeg: 6,   // the player steering hard (|steer|), the boat turning fast (a tack, a gybe)
});

const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// the reasons a look may not start (or must stop): the player is doing something, the camera is theirs, or it is off
export function glanceBlocked(i = {}, K = GLANCE) {
  if (i.off || i.reduced) return 'off';
  if (i.race) return 'race';
  if (i.played) return 'played';
  if ((i.helm ?? 0) > 0.5) return 'helm';
  if (i.orbit && (i.orbit[0] || i.orbit[1])) return 'camera';
  if (i.zoom) return 'camera';
  if (Math.abs(i.steer ?? 0) > K.steerHard) return 'steer';
  if (i.pull || (i.trim && Object.values(i.trim).some((v) => v))) return 'trim';   // a sheet pulled, a trim key held
  if (Math.abs(i.turnRate ?? 0) > K.turnHardDeg * DEG) return 'turn';
  if (i.quiet) return 'quiet';
  return null;
}

// the helicopter worth a look from this eye now: close enough to hear, coming nearer, its closest point near and soon
// viewYaw: where the follow camera looks (rad): the head turns at most maxYawDeg from it, so the helicopter must be within that
export function glanceTarget(helis, eye, K = GLANCE, viewYaw = null) {
  let best = null;
  for (const H of helis ?? []) {
    const p = H.pose; if (!p?.on) continue;
    const dx = p.x - eye[0], dz = p.z - eye[2], d = Math.hypot(dx, dz), slant = Math.hypot(d, p.y - eye[1]);
    if (slant > K.hearM) continue;
    const el = Math.atan2(p.y - eye[1], d);
    if (el < K.minElevDeg * DEG || el > (K.maxPitchDeg + 8) * DEG) continue;
    if (viewYaw != null && Math.abs(wrap(Math.atan2(dx, -dz) - viewYaw)) > (K.maxYawDeg + 5) * DEG) continue;
    const vx = Math.sin(p.heading) * p.v, vz = -Math.cos(p.heading) * p.v, closing = -(dx * vx + dz * vz) / Math.max(d, 1);
    const tc = clamp((-(dx * vx + dz * vz)) / Math.max(p.v * p.v, 1e-3), 0, K.aheadS), dmin = Math.hypot(dx + vx * tc, dz + vz * tc);
    // coming nearer to pass close by, or just gone by close (it flew over from behind and now draws away in front)
    if (!((closing >= K.minClosing && dmin <= K.nearM && tc <= K.leadS) || d <= K.byM)) continue;
    if (!best || slant < best.slant) best = { H, d, slant, dmin };
  }
  return best;
}

export function createHeliGlance({ on = true, K = GLANCE } = {}) {
  let state = 'idle', t = 0, sinceEnd = Infinity, lookT = 0, who = null, cancelled = false;
  const off = { yaw: 0, pitch: 0, vy: 0, vp: 0 }, want = { yaw: 0, pitch: 0 }, aim = { yaw: 0, pitch: 0 };
  const out = { pos: [0, 0, 0], target: [0, 0, 0] };
  const stats = { looks: 0, cancels: 0, state: 'idle', why: null, yawDeg: 0, pitchDeg: 0 };
  const spring = (w, dt) => {   // critically damped, stepped in small parts (a long frame stays stable)
    for (let r = dt; r > 1e-6; r -= 1 / 120) {
      const h = Math.min(r, 1 / 120);
      const a = cancelled ? 1 : 1 - Math.exp(-h / K.easeS);
      aim.yaw += (want.yaw - aim.yaw) * a; aim.pitch += (want.pitch - aim.pitch) * a;
      off.vy += (w * w * (aim.yaw - off.yaw) - 2 * w * off.vy) * h; off.vp += (w * w * (aim.pitch - off.pitch) - 2 * w * off.vp) * h;
      off.yaw += off.vy * h; off.pitch += off.vp * h;
    }
  };
  function step(dt, pose, { helis = [], input = {} } = {}) {
    if (!(dt > 0) || !pose?.pos || !pose?.target) return pose;
    t += dt;
    if (state === 'idle') sinceEnd += dt;
    const why = !on ? 'off' : glanceBlocked(input, K);
    stats.why = why;
    const eye = pose.pos, fx = pose.target[0] - eye[0], fy = pose.target[1] - eye[1], fz = pose.target[2] - eye[2], L = Math.hypot(fx, fy, fz) || 1;
    const yaw0 = Math.atan2(fx, -fz), pitch0 = Math.asin(clamp(fy / L, -1, 1));
    // start: a helicopter you can hear, coming close; the head is free; the last look a while ago
    if (state === 'idle') {
      if (why || sinceEnd < K.cooldownS) return pose;
      const g = glanceTarget(helis, eye, K, yaw0);
      if (!g) return pose;
      state = 'look'; who = g.H; lookT = 0; cancelled = false; stats.looks++;
    }
    if (state === 'look') {
      lookT += dt;
      const p = who?.pose;
      if (why) { state = 'back'; cancelled = why !== 'quiet'; if (cancelled) stats.cancels++; }
      else if (!p?.on) state = 'back';
      else {
        const dx = p.x - eye[0], dz = p.z - eye[2], d = Math.hypot(dx, dz);
        const yawH = wrap(Math.atan2(dx, -dz) - yaw0), pitchH = Math.atan2(p.y - eye[1], d) - pitch0;
        // it follows the crossing: at least turnS + followS, on while the helicopter still draws nearer, at most maxLookS
        const vx = Math.sin(p.heading) * p.v, vz = -Math.cos(p.heading) * p.v, nearing = dx * vx + dz * vz < 0;
        if (Math.abs(yawH) > K.loseYawDeg * DEG || d > K.loseM || lookT > K.maxLookS || (lookT > K.turnS + K.followS && !nearing)) state = 'back';
        else { want.yaw = clamp(yawH, -K.maxYawDeg * DEG, K.maxYawDeg * DEG); want.pitch = clamp(pitchH, K.minPitchDeg * DEG, K.maxPitchDeg * DEG); }
      }
    }
    if (state === 'back') { want.yaw = 0; want.pitch = 0; }
    spring(state === 'look' ? K.turnW : cancelled ? K.cancelW : K.backW, dt);
    if (state === 'back' && Math.abs(off.yaw) < 0.2 * DEG && Math.abs(off.pitch) < 0.2 * DEG && Math.abs(off.vy) < 0.5 * DEG && Math.abs(off.vp) < 0.5 * DEG) {
      state = 'idle'; sinceEnd = 0; who = null; off.yaw = off.pitch = off.vy = off.vp = 0; aim.yaw = aim.pitch = 0;
    }
    stats.state = state; stats.yawDeg = +(off.yaw / DEG).toFixed(2); stats.pitchDeg = +(off.pitch / DEG).toFixed(2);
    if (state === 'idle') return pose;
    // the aim turned by the offsets about the eye (the distance to the target kept)
    const yaw = yaw0 + off.yaw, pitch = clamp(pitch0 + off.pitch, -80 * DEG, 80 * DEG), cp = Math.cos(pitch);
    Object.assign(out, pose);
    out.pos = eye;
    out.target = [eye[0] + Math.sin(yaw) * cp * L, eye[1] + Math.sin(pitch) * L, eye[2] - Math.cos(yaw) * cp * L];
    return out;
  }
  return {
    step, stats, offsets: off,
    get state() { return state; }, get sinceEnd() { return sinceEnd; },
    set on(v) { on = !!v; }, get on() { return on; },
  };
}
