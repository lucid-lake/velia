// The crash's replay: the last seconds before the contact again, at a third of their speed, from a camera on a tripod beside the
// line. Pure: no DOM, no clock; the drawn poses kept in one fixed ring, nothing allocated per frame once made.
//   const ring = createPoseRing();   ring.push(t, pose) every frame (pose: the drawing's record, render/glider.js update: its numbers
//     and swing { roll, pitch }, brake [l, r]); ring.at(t, out) → out, the pose at time t (linear between frames); ring.span → [t0, t1]
//   sideCamera(path, dir, surfaceAt) → { pos: [x, y, z], fov, tries }   path: [[x, y, z], …] the craft's points over the replay (the
//     contact's last); dir: [dx, dz] the flight's direction at the contact; surfaceAt(x, z) → the crowns, the ground or the lake (m)
//   aimAt(cam, target, out) → the camera record { pos, target, up, fov, near } for placeCamera (the same out each frame)
//   replayFov(spanM, d, fov) → the tripod's lens (degrees) on a craft of spanM at d m
// The tripod stands beside the line, a little behind the contact (REPLAY.back of its distance), at the first of REPLAY's distances and
// heights (the side the ground falls away first) from which every point of the path is in clear sight and the lens is clear of every
// surface by clearM. A line of sight is clear when it stays losM over the surface except its last losEndM, where the craft meets the
// crowns or the ground. Nothing found: behind the contact, skyM over the surface or higher until it sees the line. The camera never moves; it turns to follow the
// craft on a critically damped aim (aimTau), so nothing shakes; its lens closes on the craft by its distance (replayFov), on the same aim.
export const REPLAY = Object.freeze({ hz: 60, keepS: 3.4, preS: 1.0, postS: 1.4, cutPreS: 0.12, speed: 1 / 3, liveS: 0.6,
  dist: Object.freeze([26, 34, 46, 60]), up: Object.freeze([3, 7, 13, 22, 34]), back: 0.35, clearM: 3, losM: 0.6, losEndM: 5, losStepM: 1, skyM: 40,
  fov: 40, near: 0.3, aimTau: 0.25, frameK: 2.2, fovMin: 12 });
const FIELDS = ['x', 'y', 'z', 'heading', 'pitch', 'bank', 'n', 'shift', 'stickPitch', 'spoiler', 'V', 'vario', 'flutter', 'upright'];

export function createPoseRing(R = REPLAY) {
  const n = Math.ceil(R.hz * R.keepS) + 2, rows = Array.from({ length: n }, () => ({ t: -Infinity, swing: { roll: 0, pitch: 0 }, brake: [0, 0], craft: 'hang' }));
  let head = 0, count = 0;
  const get = (k) => rows[(head - count + k + n) % n];   // k from the oldest
  return {
    get count() { return count; },
    get span() { return count ? [get(0).t, get(count - 1).t] : [0, 0]; },
    clear() { head = 0; count = 0; },
    push(t, p) {
      const r = rows[head];
      r.t = t; r.craft = p.craft;
      for (const f of FIELDS) r[f] = p[f] ?? 0;
      r.swing.roll = p.swing?.roll ?? 0; r.swing.pitch = p.swing?.pitch ?? 0; r.brake[0] = p.brake?.[0] ?? 0; r.brake[1] = p.brake?.[1] ?? 0;
      head = (head + 1) % n; count = Math.min(n, count + 1);
    },
    at(t, out) {
      if (!count) return null;
      let lo = 0, hi = count - 1;
      if (t <= get(0).t) hi = 0; else if (t >= get(hi).t) lo = hi;
      else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (get(m).t <= t) lo = m; else hi = m; }
      const a = get(lo), b = get(hi), u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
      out.craft = b.craft; out.t = t;
      for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * u;
      out.heading = a.heading + Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) * u;
      out.swing ??= { roll: 0, pitch: 0 }; out.brake ??= [0, 0];
      out.swing.roll = a.swing.roll + (b.swing.roll - a.swing.roll) * u; out.swing.pitch = a.swing.pitch + (b.swing.pitch - a.swing.pitch) * u;
      out.brake[0] = a.brake[0] + (b.brake[0] - a.brake[0]) * u; out.brake[1] = a.brake[1] + (b.brake[1] - a.brake[1]) * u;
      return out;
    },
  };
}

// clear sight from the lens e to the point q: the segment stays losM over the surface, but for its last losEndM (the craft's own contact)
export function clearSight(e, q, surfaceAt, R = REPLAY) {
  const dx = q[0] - e[0], dy = q[1] - e[1], dz = q[2] - e[2], d = Math.hypot(dx, dy, dz), m = Math.max(1, Math.ceil((d - R.losEndM) / R.losStepM));
  for (let i = 1; i <= m; i++) {
    const u = Math.min(1, (i * R.losStepM) / d);
    if (u * d > d - R.losEndM) break;
    if (e[1] + dy * u < surfaceAt(e[0] + dx * u, e[2] + dz * u) + R.losM) return false;
  }
  return true;
}

export function sideCamera(path, dir, surfaceAt, R = REPLAY) {
  const end = path[path.length - 1], l = Math.hypot(dir[0], dir[1]) || 1, fx = dir[0] / l, fz = dir[1] / l;
  // the action's middle: the path's points averaged, the contact counted twice (the replay ends on it)
  let mx = end[0], my = end[1], mz = end[2];
  for (const q of path) { mx += q[0]; my += q[1]; mz += q[2]; }
  mx /= path.length + 1; my /= path.length + 1; mz /= path.length + 1;
  // the side the ground falls away first (lower surface 30 m out), then the other
  const sideLow = surfaceAt(mx - fz * 30, mz + fx * 30) <= surfaceAt(mx + fz * 30, mz - fx * 30) ? 1 : -1;
  let tries = 0;
  for (const d of R.dist) for (const up of R.up) for (const side of [sideLow, -sideLow]) {
    tries++;
    const x = mx + side * -fz * d - fx * d * R.back, z = mz + side * fx * d - fz * d * R.back;
    const y = Math.max(my + up, surfaceAt(x, z) + R.clearM), e = [x, y, z];
    if (y > my + up + 8) continue;   // a lens pushed far over its height by a slope: the next height or distance frames it better
    if (path.every((q) => clearSight(e, q, surfaceAt, R))) return { pos: e, fov: R.fov, tries };
  }
  // nothing beside the line sees it all: behind the contact, high, rising until it does (or 200 m over the surface)
  const bx = end[0] - fx * 10, bz = end[2] - fz * 10, base = Math.max(end[1], surfaceAt(bx, bz));
  let e = [bx, base + R.skyM, bz];
  for (let up = R.skyM; up <= 200 && !path.every((q) => clearSight(e, q, surfaceAt, R)); up += 20) e = [bx, base + up, bz];
  return { pos: e, fov: R.fov + 10, tries };
}

// the tripod's lens on a craft of span spanM at d m: the frame's height frameK spans (so a clip, cropped tall, holds the whole craft
// across it), never wider than the tripod's own fov nor tighter than fovMin (degrees)
export function replayFov(spanM, d, fov = REPLAY.fov, R = REPLAY) {
  return Math.max(R.fovMin, Math.min(fov, 2 * Math.atan((R.frameK * spanM) / (2 * Math.max(d, 1e-3))) * 180 / Math.PI));
}
export function aimAt(cam, target, out, R = REPLAY) {
  out.pos ??= [0, 0, 0]; out.target ??= [0, 0, 0]; out.up ??= [0, 1, 0];
  out.pos[0] = cam.pos[0]; out.pos[1] = cam.pos[1]; out.pos[2] = cam.pos[2];
  out.target[0] = target[0]; out.target[1] = target[1]; out.target[2] = target[2];
  out.up[0] = 0; out.up[1] = 1; out.up[2] = 0; out.fov = cam.fov; out.near = R.near;
  return out;
}
