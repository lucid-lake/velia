// The crew's footsteps across the cockpit, planned before she moves (render/boat/crew.js walks her through them: the feet first,
// the pelvis carried between them). The sole she can stand on (FLOOR: the footwell between the seats' fronts, wider aft of them,
// aft of the companionway's sill; not the wheel's pedestal, the wheel or the helmsman behind it: render/boat/crew.js HALCYON
// and its stances), a route for the middle of her
// feet from one stance to the next (straight, or round forward of the wheel), and the steps along it: one foot at a time, each
// set down as far along the route as a person steps (STEPS: no further from the other foot than sepMax to her side or sepFwd ahead
// or behind (an ellipse: a side step is wider than a stride on a moving deck is long), no longer than stepMax,
// never crossing the legs across her facing, on clear sole), the last two onto the new stance. Pure: no state, no randomness.
//   footClear(x, z, margin?) → true when an ankle can stand at (x, z) (HULL frame, m: x starboard, z aft)
//   routeOf([x, z], [x, z], K?, zNear?) → [[x, z], ...] from the first stance's middle to the second's (across the centreline at zNear
//     or aft of it, up to nearZ: a crew holding the wheel's guard as she passes)
//   planSteps({ A, B, yawW, yawB, route, lead }) → [{ f, x, z, yaw, last? (onto the new stance) }]: A, B the two ankles [[x, z], [x, z]] (0 left, 1 right) at
//     the start and the end, yawW her facing as she walks (rad: (cos, sin) in x-z), yawB the new stance's, lead the foot that goes first
export const FLOOR = Object.freeze({ fwdZ: 1.5, narrowX: 0.7, wideX: 0.97, wideZ: 2.3, box: Object.freeze({ x: 0.45, z: 2.2 }), roundZ: 2.04, roundX: 0.62, cornerZ: 2.22, nearZ: 2.14, nearX: 0.4 });
export const STEPS = Object.freeze({ gap: 0.13, sepMax: 0.72, sepFwd: 0.55, stepMax: 0.9, minGap: 0.12, ds: 0.02, maxN: 12, lastM: 0.8, lastK: 1.04 });

export const footClear = (x, z, m = 0, K = FLOOR) => z >= K.fwdZ - m && Math.abs(x) <= (z >= K.wideZ ? K.wideX : K.narrowX) + m && !(Math.abs(x) < K.box.x - m && z > K.box.z + m);

export function routeOf(a, b, K = FLOOR, zNear = 0) {
  const R = [[a[0], a[1]]], across = a[0] * b[0] < 0, zc = Math.max(Math.min(a[1], b[1], K.roundZ), Math.min(zNear, K.nearZ));
  if (across) {   // across the centreline: forward of the wheel (from or to an end aft of it: past its box's corner, then forward; from or to one forward of zNear: aft to it, near the wheel's guard)
    const via = (p) => { const x = Math.sign(p[0]) * Math.min(Math.abs(p[0]), p[1] < zc ? K.nearX : K.roundX), v = [[x, zc]]; if (p[1] > K.cornerZ + 0.2) v.unshift([x, K.cornerZ]); return v; };
    if (Math.abs(a[1] - zc) > 0.03) R.push(...via(a));
    if (Math.abs(b[1] - zc) > 0.03) R.push(...via(b).reverse());
  }
  R.push([b[0], b[1]]);
  return R;
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

export function planSteps({ A, B, yawW, yawB, route, lead = 1, K = STEPS, F = FLOOR }) {
  const seg = [], rx = -Math.sin(yawW), rz = Math.cos(yawW); let S = 0;   // (rx, rz): her right as she walks
  for (let i = 1; i < route.length; i++) { const l = dist(route[i], route[i - 1]); seg.push([S, l]); S += l; }
  const at = (s, f) => {   // foot f's place when the stance's middle is s along the route
    let i = 0; while (i < seg.length - 1 && s > seg[i][0] + seg[i][1]) i++;
    const k = seg[i][1] > 0 ? Math.min(1, Math.max(0, (s - seg[i][0]) / seg[i][1])) : 0, a = route[i], b = route[i + 1], h = (f === 1 ? 1 : -1) * K.gap / 2;
    return [a[0] + (b[0] - a[0]) * k + rx * h, a[1] + (b[1] - a[1]) * k + rz * h];
  };
  const fx = Math.cos(yawW), fz = Math.sin(yawW), sep = (p, q) => Math.hypot(((p[0] - q[0]) * rx + (p[1] - q[1]) * rz) / K.sepMax, ((p[0] - q[0]) * fx + (p[1] - q[1]) * fz) / K.sepFwd);   // 1: as far apart as she steps
  const pos = [[...A[0]], [...A[1]]], sf = [0, 0], done = [false, false], out = [];
  let f = lead, stuck = 0;
  while (out.length < K.maxN && !(done[0] && done[1])) {
    if (done[f]) { f = 1 - f; continue; }
    const o = pos[1 - f], E = B[f];
    // onto the new stance when it is within a step (the second foot closes up to the first)
    if (dist(E, pos[f]) <= (done[1 - f] ? K.lastM : K.stepMax) && sep(E, o) <= K.lastK && (done[1 - f] || S - Math.max(sf[0], sf[1]) < K.sepMax)) {
      pos[f] = [E[0], E[1]]; done[f] = true; out.push({ f, x: E[0], z: E[1], yaw: yawB, last: true }); f = 1 - f; stuck = 0; continue;
    }
    let best = -1, bp = null;
    for (let s = sf[f] + K.ds; s <= S + 1e-9; s += K.ds) {
      const p = at(s, f);
      if (dist(p, pos[f]) > K.stepMax || sep(p, o) > 1) continue;
      if (((p[0] - o[0]) * rx + (p[1] - o[1]) * rz) * (f === 1 ? 1 : -1) < K.minGap) continue;   // never crossing the legs
      if (!footClear(p[0], p[1], 0, F)) continue;
      best = s; bp = p;
    }
    if (best < 0 || dist(bp, pos[f]) < 0.05) { if (++stuck >= 2) break; f = 1 - f; continue; }
    stuck = 0; sf[f] = best; pos[f] = bp; out.push({ f, x: bp[0], z: bp[1], yaw: yawW }); f = 1 - f;
  }
  for (const g of [f, 1 - f]) if (!done[g]) out.push({ f: g, x: B[g][0], z: B[g][1], yaw: yawB, last: true });   // (out of room or steps: straight onto the stance)
  return out;
}
