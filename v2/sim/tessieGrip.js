// A successful bite pins one point on the struck hull, even after the lock
// moves on. Coordinates are forward, starboard, up in the upright hull.
export function gripAt(b, point, nose, time) {
  const [x, y, z, where, side] = point;
  const sin = Math.sin(b.heading ?? 0), cos = Math.cos(b.heading ?? 0);
  const dx = x - b.x, dz = z - b.z, speed = nose.speed ?? 0;
  const vx = speed * Math.sin(nose.psi) - (b.u ?? 0) * sin;
  const vz = (b.u ?? 0) * cos - speed * Math.cos(nose.psi);
  return { id: b.id, where, side, time, relativeMs: Math.hypot(vx, vz),
    along: dx * sin - dz * cos, across: dx * cos + dz * sin, up: y };
}

export function gripPoint(g, b) {
  const h = b.heading ?? 0, heel = b.heel ?? 0;
  const out = g.across * Math.cos(heel) + g.up * Math.sin(heel);
  const y = g.up * Math.cos(heel) - g.across * Math.sin(heel);
  return [b.x + Math.sin(h) * g.along + Math.cos(h) * out, y,
    b.z - Math.cos(h) * g.along + Math.sin(h) * out, g.where, g.side];
}
