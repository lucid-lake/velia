// The moored fleet as bodies (v2/sim/mooredFleet.js rows): the player's hull bumps a boat in her slip or on her buoy and an empty
// ball, as it bumps the channel's buoys and the boats at anchor (v2/sim/channelMarks.js createMarkBodies: the same contact, an impulse
// with both masses, a little friction, the overlap shared by the masses), and never passes through one. Each boat is a few circles
// along her hull (her kind's length and beam × her scale); her body gives on her lines (a slip's short dock lines, a buoy's pennant: a
// damped spring back to her station, the shove capped), turns a little about her middle from the blow's lever, and rocks (a roll
// kicked by the blow, damped). A grid of the stations is the broadphase: a tick looks only at the cells round the player's hull, and
// steps only the bodies a bump set moving (they settle and drop out).
// Pure: no DOM, no GPU; deterministic.
//   const MB = createMooredBodies(fleet, { onBump })   fleet: createMooredFleet(rows) (its rows and its pose: a buoy boat's swing)
//   MB.post(S, dt, t)   the boat's tick (sea.addPost): the player's hull S { x, z, heading, u, v, r… } against the bodies near it
//   MB.offset(i) → { ox, oz, yaw, roll } the body's give from her station (the draw adds it; zeros at rest)
//   MB.near(x, z, r, out) → [{ x, z, r, heading, L, B, kind, i }] the moored hulls within r, never an empty ball (the traffic's
//                         keep-clear, Tessie's list, the crew's look: v2/sim/moorings.js worldHulls)
//   MB.balls → [{ id, i, fleet, x0, z0, x, z }] the empty balls as the world's ball registry holds them (v2/sim/ballRegistry.js: the
//              only index of balls): one object a ball, its x, z read live (her station plus the body's give), so the crew aims at the
//              drawn ball
//   MB.circles(i, out) → her circles now [[x, z, r] …]
import { OUTLINE_POLY, outlineDistance, toBody, invMass, push, pointVel } from '../../src/sim/race/contact.js';
import { KIND_DIMS } from './mooredFleet.js';

export const MOORED_BODY = Object.freeze({
  cellM: 64,
  // the circles along a hull: m forward of her middle as a share of her length, radius as a share of her half beam
  hull: Object.freeze([[0.33, 0.72], [0.12, 0.98], [-0.1, 1.0], [-0.32, 0.95]]),
  ballR: 0.32,
  // her mass (kg) by kind: a 21 ft bowrider about 1.8 t, a wake boat 2.4 t, a pontoon 1.7 t, a 29 ft cruiser 4.5 t, a 25 ft sloop 1.9 t
  kg: Object.freeze({ bowrider: 1800, covered: 1800, wake: 2400, pontoon: 1700, cruiser: 4500, sloop: 1900, ball: 40 }),
  // her lines: a slip's (short, stiff) and a buoy's pennant (longer, softer): the spring's period and decay (s), the most she moves (m)
  slip: Object.freeze({ period: 3.2, tau: 1.4, maxOff: 0.45, yawPeriod: 2.8, yawTau: 1.6, maxYawDeg: 5 }),
  buoy: Object.freeze({ period: 6.5, tau: 2.6, maxOff: 1.4, yawPeriod: 5, yawTau: 3, maxYawDeg: 14 }),
  ball: Object.freeze({ period: 5, tau: 2.2, maxOff: 2.4, yawPeriod: 4, yawTau: 2, maxYawDeg: 0 }),
  // the rock: the roll a blow kicks (rad per m/s of the body's speed gained), its period and decay (s), the most (rad)
  roll: Object.freeze({ k: 0.12, period: 2.4, tau: 2.8, max: 0.12 }),
  bump: Object.freeze({ e: 0.2, mu: 0.2, slop: 0.005, minJ: 120, coolS: 1.5 }),
  playerKg: 3765,      // the player's displacement (src/sim/race/contact.js's mass, as channelMarks.js)
  settle: 1e-3,        // m, m/s, rad: under this a body drops out of the stepped set
});
const DEG = Math.PI / 180;

export function createMooredBodies(fleet, { onBump = null, K = MOORED_BODY } = {}) {
  const rows = fleet.rows, n = rows.length;
  const st = rows.map((r) => ({ ox: 0, oz: 0, vx: 0, vz: 0, yaw: 0, w: 0, roll: 0, rv: 0, armed: true }));
  const line = (r) => (r.kind === 'ball' ? K.ball : r.heading == null ? K.buoy : K.slip);
  const mass = rows.map((r) => K.kg[r.kind] ?? 1800);
  const inertia = rows.map((r, i) => { const D = KIND_DIMS[r.kind], L = D.L * r.scale, B = D.B * r.scale; return mass[i] * (L * L + B * B) / 12; });
  // the broadphase: a grid of the stations (a buoy boat's swing circle reaches her pennant and her length past it)
  const reachOf = (r) => { const D = KIND_DIMS[r.kind]; return r.kind === 'ball' ? 3 : D.L * r.scale * (r.heading == null ? 1.0 : 0.5) + 4; };
  const grid = new Map(), key = (cx, cz) => `${cx},${cz}`;
  let maxReach = 0;
  rows.forEach((r, i) => { const k = key(Math.floor(r.x / K.cellM), Math.floor(r.z / K.cellM)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); maxReach = Math.max(maxReach, reachOf(r)); });
  const active = new Set(), cand = [], pose = {}, flat = () => 0;
  const outReach = Math.max(...OUTLINE_POLY.map(([x, y]) => Math.hypot(x, y)));
  const stats = { bodies: n, contacts: 0, bumps: 0, maxPen: 0, lastJ: 0, lastT: -1e9, candidates: 0, active: 0, postUs: 0 };
  const query = (x, z, r, out) => {
    out.length = 0; const R = r + maxReach, c0 = Math.floor((x - R) / K.cellM), c1 = Math.floor((x + R) / K.cellM), d0 = Math.floor((z - R) / K.cellM), d1 = Math.floor((z + R) / K.cellM);
    for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) { const L = grid.get(key(cx, cz)); if (L) for (const i of L) out.push(i); }
    return out;
  };
  // her pose now: her station (the fleet's: a buoy boat's swing) plus the body's give
  const at = (i) => { fleet.pose(i, flat, pose); const b = st[i]; return { x: pose.x + b.ox, z: pose.z + b.oz, hd: -pose.yaw + b.yaw }; };
  function circles(i, out = []) {
    out.length = 0; const r = rows[i];
    const p = at(i);
    if (r.kind === 'ball') { out.push([p.x, p.z, K.ballR]); return out; }
    const D = KIND_DIMS[r.kind], L = D.L * r.scale, hb = D.B * r.scale / 2, fx = Math.sin(p.hd), fz = -Math.cos(p.hd);
    for (const [a, k] of K.hull) out.push([p.x + fx * a * L, p.z + fz * a * L, hb * k, a * L * fx, a * L * fz]);
    return out;
  }
  const C = [];
  function stepBody(i, dt) {
    const b = st[i], Ln = line(rows[i]);
    const w = 2 * Math.PI / Ln.period, k = Math.exp(-dt / Ln.tau);
    b.vx = (b.vx - w * w * b.ox * dt) * k; b.vz = (b.vz - w * w * b.oz * dt) * k; b.ox += b.vx * dt; b.oz += b.vz * dt;
    const o = Math.hypot(b.ox, b.oz); if (o > Ln.maxOff) { b.ox *= Ln.maxOff / o; b.oz *= Ln.maxOff / o; const vr = (b.vx * b.ox + b.vz * b.oz) / Ln.maxOff; if (vr > 0) { b.vx -= vr * b.ox / Ln.maxOff; b.vz -= vr * b.oz / Ln.maxOff; } }
    const wy = 2 * Math.PI / Ln.yawPeriod, ky = Math.exp(-dt / Ln.yawTau), my = Ln.maxYawDeg * DEG;
    b.w = (b.w - wy * wy * b.yaw * dt) * ky; b.yaw += b.w * dt; if (Math.abs(b.yaw) > my) { b.yaw = Math.sign(b.yaw) * my; b.w = 0; }
    const R = K.roll, wr = 2 * Math.PI / R.period, kr = Math.exp(-dt / R.tau);
    b.rv = (b.rv - wr * wr * b.roll * dt) * kr; b.roll = Math.max(-R.max, Math.min(R.max, b.roll + b.rv * dt));
  }
  const settled = (b) => Math.abs(b.ox) + Math.abs(b.oz) + Math.abs(b.vx) + Math.abs(b.vz) + Math.abs(b.yaw) + Math.abs(b.w) + Math.abs(b.roll) + Math.abs(b.rv) < K.settle;
  function post(S, dt, t = 0) {
    const t0 = globalThis.performance?.now?.() ?? 0;
    for (const i of active) { stepBody(i, dt); if (settled(st[i])) { Object.assign(st[i], { ox: 0, oz: 0, vx: 0, vz: 0, yaw: 0, w: 0, roll: 0, rv: 0 }); active.delete(i); } }
    query(S.x, S.z, outReach + 2, cand); stats.candidates = cand.length;
    for (const i of cand) {
      const r0 = rows[i], b = st[i], m = mass[i];
      const dx = r0.x - S.x, dz = r0.z - S.z, reach = reachOf(r0) + outReach + 1;
      if (dx * dx + dz * dz > reach * reach) { b.armed = true; continue; }
      let J = 0, touched = false;
      for (let pass = 0; pass < 3; pass++) {
        let best = null;
        for (const c of circles(i, C)) {
          const [bx, by] = toBody(S, c[0], c[1]);
          if (Math.abs(bx) > outReach + c[2] || Math.abs(by) > outReach + c[2]) continue;
          const q = outlineDistance(bx, by), pen = c[2] - q.d;
          if (pen > 0 && (!best || pen > best.pen)) { const sh = Math.sin(S.heading), chh = Math.cos(S.heading); best = { pen, nx: q.nx * sh + q.ny * chh, nz: -q.nx * chh + q.ny * sh, c }; }
        }
        if (!best) break;
        touched = true;
        const { pen, nx, nz, c } = best, rx = c[3] ?? 0, rz = c[4] ?? 0;
        const wx = c[0] - nx * c[2], wz = c[1] - nz * c[2], [ax, ay] = toBody(S, wx, wz), [vbx, vbz] = pointVel(S, ax, ay);
        // the body's velocity at the contact: her drift plus her turn (heading rate × the lever)
        const pvx = b.vx - b.w * rz, pvz = b.vz + b.w * rx;
        const rvx = pvx - vbx, rvz = pvz - vbz, vn = rvx * nx + rvz * nz;
        const lever = -rz * nx + rx * nz, invB = 1 / m + lever * lever / inertia[i];
        if (vn < 0) {
          const j = -(1 + K.bump.e) * vn / (invMass(S, nx, nz, ax, ay) + invB);
          b.vx += nx * j / m; b.vz += nz * j / m; b.w += lever * j / inertia[i]; push(S, -nx * j, -nz * j, ax, ay);
          const tx = rvx - vn * nx, tz = rvz - vn * nz, tl = Math.hypot(tx, tz);
          if (tl > 1e-4) { const ux = tx / tl, uz = tz / tl, jt = Math.min(K.bump.mu * j, tl / (invMass(S, ux, uz, ax, ay) + 1 / m)); b.vx -= ux * jt / m; b.vz -= uz * jt / m; push(S, ux * jt, uz * jt, ax, ay); }
          // the rock: a blow on her side rolls her away from it (the side across her heading)
          const hd = at(i).hd, side = nx * Math.cos(hd) + nz * Math.sin(hd);
          b.rv += K.roll.k * side * j / m * 2 * Math.PI / K.roll.period;
          J += j;
        }
        // the overlap closed: the body takes her share by the masses (what her lines will not give, the player's hull gives)
        const share = K.playerKg / (K.playerKg + m), d = pen + K.bump.slop, Ln = line(r0);
        const ox = b.ox + nx * d * share, oz = b.oz + nz * d * share, o = Math.hypot(ox, oz), cap = o > Ln.maxOff ? Ln.maxOff / o : 1;
        const gx = ox * cap - b.ox, gz = oz * cap - b.oz; b.ox += gx; b.oz += gz;
        const left = d - (gx * nx + gz * nz); S.x -= nx * left; S.z -= nz * left;
        stats.contacts++; stats.maxPen = Math.max(stats.maxPen, pen);
      }
      if (touched) active.add(i);
      if (J > K.bump.minJ && b.armed && t - stats.lastT > K.bump.coolS) {
        stats.bumps++; stats.lastJ = J; stats.lastT = t; b.armed = false;
        const p = at(i); onBump?.({ id: i, kind: r0.kind, j: J, x: p.x, z: p.z, t, speed: J / m / (1 + K.bump.e) });
      } else if (!touched) b.armed = true;
    }
    stats.active = active.size; stats.postUs = +(((globalThis.performance?.now?.() ?? 0) - t0) * 1000).toFixed(0);
  }
  const OFF = { ox: 0, oz: 0, yaw: 0, roll: 0 };
  function offset(i, out = {}) { const b = st[i]; if (!b) return OFF; out.ox = b.ox; out.oz = b.oz; out.yaw = b.yaw; out.roll = b.roll; return out; }
  const nearPool = [];
  function near(x, z, r, out = []) {
    out.length = 0; query(x, z, r, cand);
    for (const i of cand) {
      const row = rows[i];
      if (row.kind === 'ball') continue;   // an empty ball is the ball registry's (balls below)
      const p = at(i);
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > r * r) continue;
      const D = KIND_DIMS[row.kind], e = (nearPool[out.length] ??= {});
      e.i = i; e.kind = row.kind; e.x = p.x; e.z = p.z; e.heading = p.hd; e.L = D.L * row.scale; e.B = D.B * row.scale; e.r = e.L / 2;
      out.push(e);
    }
    return out;
  }
  // the empty balls, live: a ball row's pose is its station (mooredFleet.js pose), so her place is the row's plus the body's give
  const balls = [];
  rows.forEach((r, i) => {
    if (r.kind === 'ball') balls.push({ id: `fleet-${balls.length}`, i, fleet: true, x0: r.x, z0: r.z, get x() { return r.x + st[i].ox; }, get z() { return r.z + st[i].oz; } });
  });
  return { post, offset, near, circles, stats, balls, get active() { return active.size; }, set onBump(f) { onBump = f; } };
}
