// The eagle is visible evidence of lift. After reaching it each pilot flies by
// their own total-energy vario. Player position is used only for separation.
import * as FM from './flight.js';

const limit = (v, m) => Math.max(-m, Math.min(m, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const LOOK_AHEAD = [2, 5, 9, 14];
const TICK = 1 / 60;
const PILOTS = [
  { reaction: .21, lift: .25, probe: 2.1, orbit: .39, patience: 80, search: 32, departure: .41 },
  { reaction: .29, lift: .70, probe: 3.7, orbit: .47, patience: 58, search: 48, departure: -.64 },
];

// Closest horizontal approach within ten seconds. Compare vertical separation
// at that instant, then choose the nearest predicted conflict in three dimensions.
function consider(b, q, radius, vx, vy, vz) {
  const { c } = b;
  const x = q.x - c.p.x, z = q.z - c.p.z;
  const ux = vx - c.v.x - c.w.x, uz = vz - c.v.z - c.w.z;
  const t = Math.max(0, Math.min(10, -(x * ux + z * uz) / (ux * ux + uz * uz + .01)));
  const dy = q.y - c.p.y + t * (vy - c.v.y - c.w.y);
  if (Math.abs(dy) >= radius) return;
  const dx = x + t * ux, dz = z + t * uz;
  const horizontal = dx * dx + dz * dz, distance = horizontal + dy * dy;
  if (horizontal >= radius * radius || distance >= b.closest) return;
  b.closest = distance;
  b.away = -Math.sign(dx * Math.cos(c.heading) + dz * Math.sin(c.heading)) || 1;
}

function avoidTraffic(b, player, peers, fleet) {
  b.closest = Infinity;
  consider(b, player.p, 55, player.v.x + player.w.x, player.v.y + player.w.y, player.v.z + player.w.z);
  for (const other of peers) {
    if (other === b || !other.on) continue;
    const { p, v, w } = other.c;
    consider(b, p, 55, v.x + w.x, v.y + w.y, v.z + w.z);
  }
  for (const { pose: q } of fleet) {
    if (q.on) consider(b, q, 105, q.vx ?? q.v * Math.sin(q.heading), q.vy ?? 0, q.vz ?? -q.v * Math.cos(q.heading));
  }
  return b.closest < Infinity;
}

function clearance(b, angle, surface) {
  const { c, pose } = b;
  const vx = pose.airspeed * Math.sin(angle) + c.w.x, vz = -pose.airspeed * Math.cos(angle) + c.w.z;
  let low = Infinity;
  for (const t of LOOK_AHEAD) {
    low = Math.min(low, c.p.y - 2 * t - surface(c.p.x + t * vx, c.p.z + t * vz));
  }
  return low;
}

function transition(b, state) {
  b.state = state;
  b.since = b.c.t;
}

function aim(c, point) {
  return wrap(Math.atan2(point.x - c.p.x, c.p.z - point.z) - c.heading);
}

function decide(b, fleet, peers, player, surface, side) {
  const { c, profile } = b;
  const conflict = avoidTraffic(b, player, peers, fleet);
  if (conflict || clearance(b, c.heading, surface) < 32) {
    if (b.state !== 'yield') {
      const right = clearance(b, c.heading + 1.2, surface), left = clearance(b, c.heading - 1.2, surface);
      b.escape = conflict && Math.min(left, right) > 32 ? b.away : right >= left ? 1 : -1;
    }
    transition(b, 'yield'); // hold for two seconds after the last threat
  }
  const elapsed = c.t - b.since;
  switch (b.state) {
    case 'yield':
      if (elapsed > 2) transition(b, 'depart');
      break;
    case 'search':
      if (b.climb > profile.lift) transition(b, 'probe');
      else if (c.t > profile.search || (Math.hypot(b.target.x - c.p.x, b.target.z - c.p.z) < 14 && b.climb < -.25)) transition(b, 'depart');
      break;
    case 'probe':
      if (elapsed > profile.probe) transition(b, b.climb > .12 ? 'circle' : 'search');
      break;
    case 'circle':
      if ((elapsed > 13 && b.climb < -.35) || elapsed > profile.patience) transition(b, 'depart');
      break;
    case 'depart':
      if (elapsed > 22 && b.climb > .8) transition(b, 'probe');
      break;
  }

  if (b.state === 'yield') b.bank = .63 * b.escape;
  else if (b.state === 'circle' || b.state === 'probe') {
    // Tighten through the weak half of the orbit, relax into the strong half.
    if (b.climb > b.best) { b.best = b.climb; Object.assign(b.core, c.p); }
    b.bank = side * (profile.orbit + .11 * (1 - Math.cos(aim(c, b.core))));
  } else if (b.slope && c.t < 4.2 && b.state === 'search') {
    b.bank = limit(wrap(b.course + b.shore * .26 - c.heading), .28);
  } else {
    const turn = b.state === 'search' ? aim(c, b.target) : wrap(b.course + profile.departure - c.heading);
    b.bank = limit(.76 * turn, .44);
  }
  b.ctl.pitch = b.state === 'depart' ? .14 : -.035;
}

export function companions({ player, polar, cue, side, seed, lite, makeAir, ground, surface, speed, hill = false }) {
  const h = player.heading, dx = Math.sin(h), dz = -Math.cos(h), peers = [];
  const offset = ((seed * 37) % 23) / 23;
  for (let index = 0; index < (lite ? 1 : PILOTS.length); index++) {
    // The ramp camera looks down the slope. Enter the valley along its open
    // side first. Tow releases can see the inbound pilot higher in the column.
    const slope = hill && !index;
    const along = index ? 360 + 90 * offset : slope ? 82 + 14 * offset : 208 + 46 * offset;
    const aheadX = player.p.x + dx * along, aheadZ = player.p.z + dz * along;
    const shore = slope && ground(aheadX - 80 * dz, aheadZ + 80 * dx) < ground(aheadX + 80 * dz, aheadZ - 80 * dx) ? 1 : -1;
    const lateral = index ? -124 : slope ? shore * 34 : 76;
    const x = aheadX - dz * lateral, z = aheadZ + dx * lateral;
    const y = Math.max(player.p.y + (index ? 118 : slope ? 2 : 123), surface(x, z) + (slope ? 48 : 66));
    if (y - player.p.y > along * .62) continue;
    const inbound = Math.atan2(cue.x - x + player.w.x * 8, z - cue.z - player.w.z * 8);
    const heading = index ? h + .45 : slope ? h + shore * .16 : inbound + (offset - .5) * .65;
    const air = makeAir(), a = {}, p = { x, y, z };
    air.frame(p, polar);
    air.feel(p, heading, 0, polar, a);
    const c = FM.createCraft(polar, { p, heading, speedMs: speed(y), w: { x: a.wx, y: a.wy, z: a.wz } });
    peers.push({
      index, profile: PILOTS[index], c, air, a, pose: FM.poseOf(c, {}), on: true, state: 'search', next: 0,
      slope, shore, target: { x: cue.x - dz * (index ? 175 : 0), z: cue.z + dx * (index ? 175 : 0) }, course: h,
      since: 0, bank: 0, climb: 0, best: -10, core: { x, y, z }, ctl: { pitch: 0, roll: 0 },
    });
  }

  function tick(b, fleet) {
    const { c, a, air, pose } = b;
    if (c.t >= b.next) {
      b.next = c.t + b.profile.reaction;
      air.frame(c.p, polar);
      decide(b, fleet, peers, player, surface, side);
    }
    if (b.state === 'search') {
      b.target.x += c.w.x * TICK;
      b.target.z += c.w.z * TICK;
    }
    if (b.state === 'circle' || b.state === 'probe') {
      b.core.x += c.w.x * TICK;
      b.core.z += c.w.z * TICK;
      b.best -= TICK * .08;
    }
    air.feel(c.p, c.heading, c.bank, polar, a);
    const e = FM.energy(c);
    b.ctl.roll = limit((b.bank - c.bank) * 2.3 - c.rollRate * .55, 1);
    FM.stepFrame(c, b.ctl, a, ground, TICK, surface);
    b.climb += (FM.teVario(e, c, TICK) - b.climb) * TICK * .68;
    FM.poseOf(c, pose);
    pose.vx = c.v.x + c.w.x;
    pose.vz = c.v.z + c.w.z;
    if (polar.id !== 'hang') pose.pitch -= pose.cl / polar.liftSlope;
    if (pose.y < surface(pose.x, pose.z) + 8 || Math.hypot(pose.x - player.p.x, pose.z - player.p.z) > 2200) b.on = false;
  }

  // Ramp frames arrive at display cadence. Keep the flight integrator fixed
  // there too, including on a 120 Hz display.
  let accumulated = 0;
  return {
    peers, player,
    step(dt, fleet) {
      accumulated += dt;
      while (accumulated >= TICK) {
        for (const b of peers) if (b.on) tick(b, fleet);
        accumulated -= TICK;
      }
    },
  };
}
