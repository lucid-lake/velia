// South Lake dawn sortie. World metres, elapsed seconds, local day hours.
export const DAWN = Object.freeze({ open: 5.65, lastLaunch: 7.5, returnBy: 7.9, close: 8.5 });
const DECK = { aft: 2.2, height: 3.85, tolerance: 1.1 };
const BOAT_SPEED = 5.1, CRUISE_HEIGHT = 52;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));

// Reserve two approaches in deep water, allowing time to turn and yield.
export function forecast({ x, z }, wind, depth, blocked, upper = wind) {
  const speed = Math.max(Math.hypot(wind.vx, wind.vz), Math.hypot(upper.vx, upper.vz));
  if (speed > 3.2 || !Number.isFinite(speed)) return null;
  const passes = [];
  for (let t = 0; t <= 180; t += 5) {
    if (t) {
      const altitude = clamp(Math.min(t / 28, (85 - t) / 30), 0, 1);
      x += 5 * (wind.vx + (upper.vx - wind.vx) * altitude);
      z += 5 * (wind.vz + (upper.vz - wind.vz) * altitude);
    }
    if (!(depth(x, z) > 4)) break;
    if (t < 85 || t - speed * t / BOAT_SPEED <= 23) continue;
    if (passes.length && t - passes[0].t < 40) continue;
    if (!blocked(x, z, 38)) passes.push({ x, z, t });
    if (passes.length === 2) return passes;
  }
  return null;
}

function wakeEmitter() {
  return {
    trail: [], length: 36.56, kelvinAmp: 1.25, kelvinAge: 10, noses: [[16, -2.48], [16, 2.48]], noseR: .46, noseFoam: .4,
    arms: { foam: .36, w: 1, life: 8, x0: 2.3 },
    lines: [-2.48, 2.48].map(x => ({ x, aft: 18.2, w: 1, foam: .7, life: 16 })),
  };
}

function moveBoat(boat, trail, dt) {
  const fx = Math.sin(boat.heading), fz = -Math.cos(boat.heading);
  for (const point of trail) point.age += dt;
  if (!trail.length || trail[0].age >= .5) {
    const point = trail.length === 36 ? trail.pop() : {};
    Object.assign(point, { age: 0, x: boat.x, z: boat.z, fx, fz, v: boat.v, churn: Math.min(1, boat.v * .25) });
    trail.unshift(point);
  }
  boat.x += boat.v * fx * dt;
  boat.z += boat.v * fz * dt;
}

export function balloon({ x, z, depth, wind, blocked, wet, waves, rate = () => 0 }) {
  const boat = { x, y: 0, z, heading: 0, v: 0, yawRate: 0 };
  const basket = { x, y: DECK.height, z: z + DECK.aft, heading: 0 };
  const state = { on: false, boat, basket, phase: 'waiting', heat: 0, inflation: 0, folded: true };
  // Don't copy the wake history into each telemetry snapshot.
  const emitter = wakeEmitter();
  Object.defineProperty(state, 'emitter', { value: emitter });
  let age = 0, flight = 0, check = 0, flow, plan;
  let vx = 0, vy = 0, vz = 0, approach = 0, descending = false;

  function onDeck() {
    basket.x = boat.x - DECK.aft * Math.sin(boat.heading);
    basket.z = boat.z + DECK.aft * Math.cos(boat.heading);
    basket.y = boat.y + DECK.height;
    basket.heading = boat.heading;
  }

  function planFlight(hour) {
    const passes = forecast(basket, flow, depth, blocked, wind(x, z, CRUISE_HEIGHT));
    if (!passes) return null;
    const timeNeeded = passes[1].t + 40; // inflation plus gathering
    return hour + rate() * timeNeeded / 3600 <= DAWN.close ? passes : null;
  }

  function prepare(hour) {
    if (hour > DAWN.lastLaunch || !(depth(x, z) > 5)) return;
    state.on = true;
    flow = wind(x, z);
    boat.heading = Math.atan2(flow.vx, -flow.vz);
    onDeck();
    if (!planFlight(hour) || wet(x, z) || blocked(x, z, 42)) {
      state.phase = 'held';
      return;
    }
    state.phase = 'inflate';
    state.folded = false;
    age = hour < 6 ? 0 : 17;
  }

  function inflate(hour, unsafe) {
    onDeck();
    state.inflation = .09 + .91 * Math.min(1, age / 16);
    if (unsafe || blocked(boat.x, boat.z, 26)) state.phase = 'gather';
    else if (age >= 20) {
      plan = planFlight(hour);
      state.phase = plan ? 'climb' : 'gather';
    }
  }

  function gather(dt) {
    boat.yawRate *= Math.exp(-dt / 1.2);
    boat.heading += boat.yawRate * dt;
    boat.v = Math.max(0, boat.v - dt);
    if (boat.v > 0) moveBoat(boat, emitter.trail, dt);
    onDeck();
    state.inflation = Math.max(0, state.inflation - dt / 18);
    if (!state.inflation) {
      state.folded = true;
      state.phase = 'packed';
    }
  }

  // Steer the hull centre to a point ahead of the basket on its drift
  // line. Steering on the actual stern error gives positive feedback:
  // a turn to starboard swings the stern to port and demands more helm.
  function pursue(dt) {
    const drift = Math.hypot(vx, vz);
    const course = drift > .18 ? Math.atan2(vx, -vz) : boat.heading;
    const dx = basket.x + DECK.aft * Math.sin(course) - boat.x;
    const dz = basket.z - DECK.aft * Math.cos(course) - boat.z;
    const ax = vx + .24 * dx, az = vz + .24 * dz;
    const turn = wrap(Math.atan2(ax, -az) - boat.heading);
    // No helm authority at rest. Limit both rudder response and yaw
    // acceleration, including a gust reversal just after liftoff.
    // Counter-rotate the twin drives only if the drift has reversed.
    // Otherwise a stopped hull with a target behind could never restart.
    const pivot = drift > .35 && Math.abs(turn) > 1.35 && state.phase !== 'divert';
    const limit = Math.min(.115, Math.max(pivot ? .09 : 0, boat.v / 18));
    const demand = clamp(turn * .65, -limit, limit);
    const response = (demand - boat.yawRate) * (1 - Math.exp(-dt / 1.2));
    boat.yawRate += clamp(response, -.042 * dt, .042 * dt);
    boat.heading += boat.yawRate * dt;
    const aheadX = boat.x + Math.sin(boat.heading) * 24, aheadZ = boat.z - Math.cos(boat.heading) * 24;
    const stop = blocked(aheadX, aheadZ, 19) || depth(aheadX, aheadZ) < 3;
    const speed = stop || state.phase === 'divert' ? 0 : clamp(ax * Math.sin(boat.heading) - az * Math.cos(boat.heading), 0, BOAT_SPEED);
    boat.v += clamp(speed - boat.v, -1.4 * dt, .86 * dt);
    moveBoat(boat, emitter.trail, dt);
    return stop;
  }

  function divert(dt) {
    const ground = -depth(basket.x, basket.z);
    const slope = Math.abs(ground + depth(basket.x + vx * 8, basket.z + vz * 8));
    const landing = ground >= 0 && slope < 2 && !blocked(basket.x, basket.z, 18);
    const target = landing ? ground : Math.max(15, ground + 25);
    basket.y = Math.max(ground, basket.y + clamp(target - basket.y, -1.55, 2.4) * dt);
    state.phase = 'divert';
    if (landing && basket.y <= ground + .05) {
      basket.y = ground;
      state.phase = 'landed';
    }
  }

  function fly(dt, unsafe) {
    flight += dt;
    const k = 1 - Math.exp(-dt / 4);
    vx += (flow.vx - vx) * k;
    vz += (flow.vz - vz) * k;
    basket.x += vx * dt;
    basket.z += vz * dt;
    const stop = pursue(dt);
    // Measure contact after both bodies move, in the current deck frame.
    const gap = Math.hypot(basket.x - boat.x + DECK.aft * Math.sin(boat.heading),
      basket.z - boat.z - DECK.aft * Math.cos(boat.heading));
    const denied = stop || gap > 6 || blocked(basket.x, basket.z, 16);
    if (state.phase === 'divert' || (approach === 1 && flight >= plan[1].t && denied &&
        depth(basket.x + vx * 32, basket.z + vz * 32) < 3)) {
      divert(dt);
      return;
    }
    const remaining = plan[approach].t - flight;
    if (unsafe || remaining < 36 || depth(basket.x + vx * 40, basket.z + vz * 40) < 5) descending = true;
    if (descending && !approach && remaining < 14 && denied) {
      approach = 1;
      descending = false;
    }
    const clear = !denied && gap < DECK.tolerance;
    const deckY = boat.y + DECK.height;
    let target = approach ? 26 : CRUISE_HEIGHT;
    if (descending) target = clear ? deckY - .85 : 16;
    vy += (clamp((target - basket.y) * .38, -1.72, 1.95) - vy) * (1 - Math.exp(-dt / 1.4));
    basket.y = Math.max(deckY, basket.y + vy * dt);
    if (!descending) state.phase = approach ? 'retry' : basket.y > 49 ? 'drift' : 'climb';
    else if (clear && basket.y <= deckY + .03) {
      onDeck();
      state.phase = 'gather';
    } else state.phase = clear ? 'recover' : 'hold';
  }

  function tick(dt, hour) {
    if (hour < DAWN.open || hour >= DAWN.close) { state.on = false; return; }
    if (state.phase === 'waiting') prepare(hour);
    if (!state.on) return;
    boat.y = waves(boat.x, boat.z);
    age += dt;
    state.elapsed = age;
    check -= dt;
    if (state.phase === 'landed') return;
    if (state.phase === 'held' || state.phase === 'packed') { onDeck(); return; }
    if (check <= 0) { check = .5; flow = wind(basket.x, basket.z, basket.y); }
    const unsafe = wet(basket.x, basket.z) || Math.hypot(flow.vx, flow.vz) > 3.6 || hour > DAWN.returnBy;
    if (state.phase === 'inflate') inflate(hour, unsafe);
    else if (state.phase === 'gather') gather(dt);
    else fly(dt, unsafe);
    const burning = state.phase === 'climb' || state.phase === 'inflate' || state.phase === 'drift';
    state.heat = burning ? Math.max(0, Math.sin(age * 1.13)) ** 5 : 0;
  }

  return {
    state,
    step(dt, hour) {
      for (let t = 0; t < dt; t += .1) tick(Math.min(.1, dt - t), hour);
    },
  };
}
