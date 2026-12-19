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

function avoidTraffic(b, player, peers, fleet, running) {
  b.closest = Infinity;
  // During a launch run the physics body waits at the lip. Its stored
  // release velocity would predict a crossing before it has taken off.
  const p = b.c.p;
  if (b.close && Math.hypot(p.x - player.p.x, p.y - player.p.y, p.z - player.p.z) > 65) b.close = false;
  if (running) consider(b, player.p, 23, 0, 0, 0);
  else consider(b, player.p, b.close ? 23 : 55, player.v.x + player.w.x, player.v.y + player.w.y, player.v.z + player.w.z);
  for (const other of peers) {
    if (other === b || !other.on) continue;
    const { p, v, w } = other.c;
    consider(b, p, 30, v.x + w.x, v.y + w.y, v.z + w.z);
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

function decide(b, fleet, peers, player, surface, side, running) {
  const { c, profile } = b;
  const conflict = avoidTraffic(b, player, peers, fleet, running);
  if (conflict || clearance(b, c.heading, surface) < (c.t < b.leg ? 12 : 32)) {
    if (b.state !== 'yield') {
      const right = clearance(b, c.heading + 1.2, surface), left = clearance(b, c.heading - 1.2, surface);
      b.escape = conflict && Math.min(left, right) > 32 ? b.away : right >= left ? 1 : -1;
    }
    transition(b, 'yield'); // hold for two seconds after the last threat
  }
  const elapsed = c.t - b.since;
  switch (b.state) {
    case 'yield':
      if (elapsed > 2) transition(b, c.t < b.leg + profile.search ? 'search' : 'depart');
      break;
    case 'pass':
      if (c.t >= b.leg) transition(b, 'search');
      break;
    case 'search':
      if (b.climb > profile.lift) transition(b, 'probe');
      else if (c.t - b.leg > profile.search || (Math.hypot(b.target.x - c.p.x, b.target.z - c.p.z) < 14 && b.climb < -.25)) transition(b, 'depart');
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
  } else if (b.state === 'pass') {
    // Roll across the valley, then turn out toward lift. No pursuit steering.
    const bend = b.index ? 0 : b.shore * (c.t < b.leg - 3 ? -.16 : .62);
    b.bank = limit(1.3 * wrap(b.track + bend - c.heading), .49);
  } else {
    const turn = b.state === 'search' ? aim(c, b.target) : wrap(b.course + profile.departure - c.heading);
    b.bank = limit(.76 * turn, .44);
  }
  b.ctl.pitch = b.state === 'depart' ? .14 : -.035;
}

export function companions({ player, polar, cue, side, seed, lite, makeAir, ground, surface, speed, hill = false }) {
  const h = player.heading, dx = Math.sin(h), dz = -Math.cos(h), peers = [];
  // An outbound pilot beside the launch and a later diagonal crossing.
  // Solve the latter in the moving air mass, so common drift cancels out.
  const shore = ground(player.p.x - 80 * dz, player.p.z + 80 * dx) <
    ground(player.p.x + 80 * dz, player.p.z - 80 * dx) ? 1 : -1;
  const crossing = 21 + seed % 5;
  const travel = speed(player.p.y) * crossing;
  const lead = hill ? (polar.id === 'para' ? 16 : 11) : 32;
  for (let index = 0; index < (lite ? 1 : PILOTS.length); index++) {
    const along = index ? 76 + travel * (1 - Math.cos(.84)) : lead;
    const lateral = shore * (index ? -travel * Math.sin(.84) : hill ? 22 : 13);
    const x = player.p.x + dx * along - dz * lateral, z = player.p.z + dz * along + dx * lateral;
    const y = Math.max(player.p.y + (index ? 12 : hill ? 4 : 5), surface(x, z) + 13);
    const heading = h + shore * (index ? .84 : -.16);
    const air = makeAir(), a = {}, p = { x, y, z };
    air.frame(p, polar);
    air.feel(p, heading, 0, polar, a);
    const c = FM.createCraft(polar, { p, heading, speedMs: speed(y), w: { x: a.wx, y: a.wy, z: a.wz } });
    peers.push({
      index, close: !index, profile: PILOTS[index], c, air, a, pose: FM.poseOf(c, {}), on: true, state: 'pass', next: 0,
      leg: index ? crossing + 3 : hill ? 10 : 7, track: index ? heading : h, shore,
      target: { x: cue.x - dz * (index ? 175 : 0), z: cue.z + dx * (index ? 175 : 0) }, course: h,
      since: 0, bank: 0, climb: 0, best: -10, core: { x, y, z }, ctl: { pitch: 0, roll: 0 },
    });
  }

  function tick(b, fleet, running) {
    const { c, a, air, pose } = b;
    if (c.t >= b.next) {
      b.next = c.t + b.profile.reaction;
      air.frame(c.p, polar);
      decide(b, fleet, peers, player, surface, side, running);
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
    step(dt, fleet, running = false) {
      accumulated += dt;
      while (accumulated >= TICK) {
        for (const b of peers) if (b.on) tick(b, fleet, running);
        accumulated -= TICK;
      }
    },
  };
}
