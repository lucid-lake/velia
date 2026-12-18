// The helicopter encounter: one R44 flies a chosen pass at the glider, by her live pose, for a film take or a player who asks for it
// (?heli=glider[,kind[,distM[,atS[,side[,aheadM]]]]], or the hook HP.encounter({ kind, distM, atS, side, aheadM })). Never in the
// default game: the glider's own pass (sim/helicopter.js GLIDER_PASS) stays the player's. Pure: no GPU, no DOM, no Math.random.
//
//   head   head-on: from ~1 km ahead of where she will be at atS, diving in from 45 m over her, closest distM to her side and 5 m
//          below at atS; then a climbing break away from her (30° of bank) and off
//   cross  across her nose: distM ahead of her at atS, 6 m below, from her left to her right (side −1: the other way); the last 60° of
//          its approach a 30° banked turn toward her (its rotor's top to her camera), on round 40° and away, climbing
//   form   formation: in from up to 700 m behind, up to her side (distM out, aheadM ahead, 3 m below) by atS, held there 10 s with a hand-
//          flown bob, then a peel away: banked hard away from her, diving and speeding off. Flown in her live frame, so it holds
//          station while she flies straight or turns gently (≤ about 8°/s); in a tight thermal circle it falls outside it
//
// Motion is never cheated: the helicopter is a point mass flown at a target (the pass, re-aimed at her live pose) by a damped
// tracker, its acceleration capped at 5.7 m/s² across (a 30° bank) and 3 m/s² up or down, its speed at 125 kn; its bank is the
// coordinated bank of its own lateral acceleration, its pitch nose-down with speed and with its own forward acceleration, both
// eased (a pilot's hands). It clears the ground by 30 m and the lake by 15 m (3 s ahead too).
//   const E = createEncounter({ kind, distM, atS, side, aheadM, groundAt })
//   E.start(g)               her live pose ({ x, y, z, vx, vy, vz, headingDeg, turnDegS }); the first target is where it spawns
//   E.step(dt, g, out)       → the pose ({ x, y, z, heading, bank, pitch, v, vx, vy, vz }); g null: she is not flown (it flies on)
//   E.done                   it is far off after the pass: the caller lands it (hidden)
//   E.closest                { slant, t } the closest it came; E.t s since start
const DEG = Math.PI / 180, G = 9.81, KN = 0.514444;

export const ENCOUNTER = Object.freeze({
  kinds: Object.freeze(['head', 'cross', 'form']),
  defaults: Object.freeze({
    head: Object.freeze({ distM: 35, atS: 18, aheadM: 0 }),
    cross: Object.freeze({ distM: 70, atS: 24, aheadM: 0 }),
    form: Object.freeze({ distM: 30, atS: 24, aheadM: 15 }),
  }),
  minDistM: 20,                      // m: never closer to her than this (the rotor's tips 5 m out)
  speed: Object.freeze({ head: 100, cross: 80, form: 90 }),   // kn on the pass
  bankDeg: 30,                       // the turns' design bank
  accelH: G * Math.tan(32 * DEG),    // m/s² across (≈ 32° of bank at most)
  accelV: 3,                         // m/s² up or down
  maxKn: 125,
  omega: 0.9, zeta: 0.85,            // the tracker's natural frequency (rad/s) and damping
  rollTau: 0.35, pitchTau: 0.8,      // s
  clearM: 30, waterM: 15, lookS: 4,  // m over the ground (over the lake: waterM), s ahead
  diveM: Object.freeze({ head: 40, cross: 30 }), diveRunM: 350,   // m over the pass's height on the approach, dived down over diveRunM
  holdS: 10, peelS: 30, joinFromM: 700, joinAccel: 3.6,   // the formation's join: from up to joinFromM behind (its smoothstep's peak acceleration joinAccel)
  doneM: 2000, maxS: 120,
});
// a kind and its numbers, from a flag or a hook (unknown kinds: head); distances floored at minDistM
export function encounterOpts(o = {}) {
  const kind = ENCOUNTER.kinds.includes(o.kind) ? o.kind : 'head', d = ENCOUNTER.defaults[kind];
  const num = (v, def) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : def);
  return Object.freeze({ kind, distM: Math.max(ENCOUNTER.minDistM, num(o.distM, d.distM)), atS: Math.max(6, num(o.atS, d.atS)),
    side: num(o.side, 1) < 0 ? -1 : 1, aheadM: num(o.aheadM, d.aheadM) });
}

// the pass's path in the frame of her at the closest moment (x to her right, y up, z ahead of her; metres), as arc length s from the
// closest point (s < 0 before it): straight runs and banked arcs, each with its climb (m per m); sampled every STEP m from S0 to S1
const STEP = 2, S0 = -2400, S1 = 4000;
function pathTable(kind, o) {
  const V = ENCOUNTER.speed[kind] * KN, R = (V * V) / (G * Math.tan(ENCOUNTER.bankDeg * DEG)), sd = o.side;
  // at the closest point: where (C), which way (heading in the frame: 0 along +z, + toward +x), and the pieces either side
  let C, h0, before, after;
  if (kind === 'head') {
    C = [sd * o.distM, -5, 0]; h0 = Math.PI;   // toward her
    // (walked backward: a descent forward is a climb backward): level at diveM over the pass's height, then a dive over its last diveRunM
    before = [{ len: ENCOUNTER.diveRunM, k: 0, climb: -ENCOUNTER.diveM.head / ENCOUNTER.diveRunM }, { len: Infinity, k: 0, climb: 0 }];
    after = [{ len: 60, k: 0, climb: 0.02 }, { len: R * Math.PI / 2, k: -sd / R, climb: 0.08 }, { len: Infinity, k: 0, climb: 0.05 }];   // away from her side: turn toward +sd x (heading π → π − sd·π/2)
  } else {
    C = [0, -6, o.distM]; h0 = sd * Math.PI / 2;   // across her nose, from her left (sd 1)
    // turning toward her (toward −z): heading sd·π/2 rotating toward π; before the turn a dive from diveM over it
    const k = sd / R;
    before = [{ len: R * 60 * DEG, k, climb: 0 }, { len: ENCOUNTER.diveRunM, k: 0, climb: -ENCOUNTER.diveM.cross / ENCOUNTER.diveRunM }, { len: Infinity, k: 0, climb: 0 }];
    after = [{ len: R * 40 * DEG, k, climb: 0.03 }, { len: Infinity, k: 0, climb: 0.06 }];
  }
  const n0 = Math.round(-S0 / STEP), n1 = Math.round(S1 / STEP), n = n0 + n1 + 1;
  const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  const walk = (dir, pieces) => {
    let x = C[0], y = C[1], z = C[2], h = h0, i = n0, pi = 0, used = 0;
    const m = dir > 0 ? n1 : n0;
    for (let j = 0; j < m; j++) {
      const p = pieces[Math.min(pi, pieces.length - 1)];
      h += dir * p.k * STEP;   // k + turns toward +x when moving forward (heading measured from +z toward +x)
      x += dir * Math.sin(h) * STEP; z += dir * Math.cos(h) * STEP; y += dir * p.climb * STEP;
      i += dir; X[i] = x; Y[i] = y; Z[i] = z;
      used += STEP; if (used >= p.len) { pi++; used = 0; }
    }
  };
  X[n0] = C[0]; Y[n0] = C[1]; Z[n0] = C[2];
  // the heading convention in the walk: d(heading)/ds = k; heading 0 along +z, π/2 along +x. A + k turns from +z toward +x (right)
  walk(1, after.map((p) => ({ ...p, k: p.k }))); walk(-1, before);
  return { X, Y, Z, n0, n, V };
}
function sampleTable(T, s, out) {
  const f = Math.max(0, Math.min(T.n - 1.001, s / STEP + T.n0)), i = Math.floor(f), u = f - i;
  out[0] = T.X[i] + (T.X[i + 1] - T.X[i]) * u; out[1] = T.Y[i] + (T.Y[i + 1] - T.Y[i]) * u; out[2] = T.Z[i] + (T.Z[i + 1] - T.Z[i]) * u;
  return out;
}

// her place tau s on: round her circle at her live turn rate (her airspeed: her ground velocity less the wind), or straight on;
// and her heading then (rad). out: [x, y, z, heading]
export function herAhead(g, tau, out = [0, 0, 0, 0]) {
  const h = (g.headingDeg ?? 0) * DEG, turn = (g.turnDegS ?? 0) * DEG, wx = g.wx ?? 0, wz = g.wz ?? 0;
  const vx = g.vx ?? Math.sin(h) * 12, vz = g.vz ?? -Math.cos(h) * 12, Va = Math.hypot(vx - wx, vz - wz);
  out[1] = g.y + (g.vy ?? 0) * tau; out[3] = h + turn * tau;
  if (Math.abs(turn) < 0.02 || Va < 1) { out[0] = g.x + vx * tau; out[2] = g.z + vz * tau; return out; }
  const R = Va / Math.abs(turn), sg = Math.sign(turn), b = h + turn * tau - sg * Math.PI / 2;
  out[0] = g.x + Math.sin(h + sg * Math.PI / 2) * R + wx * tau + Math.sin(b) * R;
  out[2] = g.z - Math.cos(h + sg * Math.PI / 2) * R + wz * tau - Math.cos(b) * R;
  return out;
}
// a point in her frame (x right, y up, z ahead) at heading h (rad, 0 north, + clockwise) from origin o → world [x, y, z]
const toWorld = (o, h, p, out) => { const fx = Math.sin(h), fz = -Math.cos(h); out[0] = o[0] + fx * p[2] - fz * p[0]; out[1] = o[1] + p[1]; out[2] = o[2] + fz * p[2] + fx * p[0]; return out; };
const smooth = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };

export function createEncounter(opts = {}, { groundAt = () => 0 } = {}) {
  const o = encounterOpts(opts), K = ENCOUNTER, kind = o.kind;
  const T = kind === 'form' ? null : pathTable(kind, o), V = (K.speed[kind] ?? 90) * KN;
  const st = { t: 0, h0: null, p: [0, 0, 0], v: [0, 0, 0], bank: 0, pitch: 0, heading: 0, done: false, frozen: null, last: null, closest: { slant: Infinity, t: 0 } };
  const her = [0, 0, 0, 0], loc = [0, 0, 0], tgt = [0, 0, 0], tg2 = [0, 0, 0];
  const joinM = Math.min(K.joinFromM, (K.joinAccel * o.atS * o.atS) / 6);   // a smoothstep over atS s: its peak acceleration 6 D / T²
  // the target at time t (s from start) for her pose g (as now); out world [x, y, z]
  function targetAt(t, g, out) {
    if (kind === 'form') {
      // the station in her live frame (distM out, aheadM ahead, 3 m below; the hold's hand-flown bob; the peel); the join's lead-in
      // (joinM behind, farther out and 12 m lower, easing to nothing by atS) in the frame of her heading when it started, so her
      // turning never swings that long lever round
      const j = smooth(t / o.atS), sd = o.side, hold = t - o.atS, peel = Math.max(0, hold - K.holdS);
      const bob = hold > 0 ? Math.min(1, hold / 3) : 0;
      herAhead(g, 0, her);
      loc[0] = sd * (o.distM + 0.5 * 5.2 * peel * peel + bob * 1.5 * Math.sin(t * 0.7));
      loc[1] = -3 - 0.5 * 1.6 * Math.min(peel, 8) ** 2 + bob * 1.8 * Math.sin(t * 0.9 + 1);
      loc[2] = o.aheadM + 0.5 * 1.8 * peel * peel + bob * 2.5 * Math.sin(t * 0.43 + 2);
      toWorld(her, her[3], loc, out);
      const h0 = st.h0 ?? her[3], fx = Math.sin(h0), fz = -Math.cos(h0), back = joinM * (1 - j), out0 = sd * o.distM * 0.8 * (1 - j);
      out[0] += -fx * back - fz * out0; out[1] += -12 * (1 - j); out[2] += -fz * back + fx * out0;
      return out;
    }
    // head and cross: the pass's path in the frame of her at the closest moment (predicted while it is ahead, frozen after)
    const s = (t - o.atS) * V;
    if (t < o.atS || !st.frozen) {
      const tau = Math.max(0, o.atS - t);
      herAhead(g, tau, her);
      if (t >= o.atS) st.frozen = [her[0], her[1], her[2], her[3]];
      sampleTable(T, s, loc);
      return toWorld(her, her[3], loc, out);
    }
    sampleTable(T, s, loc);
    return toWorld(st.frozen, st.frozen[3], loc, out);
  }
  // her as she will be 0.1 s on (the target's velocity: two targets 0.1 s apart, each for her then)
  const ahead = (g) => { herAhead(g, 0.1, her); const dh = her[3] - (g.headingDeg ?? 0) * DEG, c = Math.cos(dh), s = Math.sin(dh), vx = g.vx ?? 0, vz = g.vz ?? 0;
    return { ...g, x: her[0], y: her[1], z: her[2], headingDeg: her[3] / DEG, vx: vx * c - vz * s, vz: vx * s + vz * c }; };
  function clearGround(p) {
    const fx = st.v[0] * K.lookS, fz = st.v[2] * K.lookS;
    const gmax = Math.max(0, groundAt(p[0], p[2]), groundAt(p[0] + fx, p[2] + fz), groundAt(p[0] + fx * 0.5, p[2] + fz * 0.5), groundAt(p[0] + fx * 0.25, p[2] + fz * 0.25));
    const clear = gmax > 0.5 ? K.clearM : K.waterM;
    if (p[1] < gmax + clear) p[1] = gmax + clear;
  }
  const self = {
    opts: o, get t() { return st.t; }, get done() { return st.done; }, get closest() { return st.closest; },
    start(g) {
      st.t = 0; st.last = { ...g }; st.h0 = (g.headingDeg ?? 0) * DEG;
      targetAt(0, g, st.p); targetAt(0.1, ahead(g), tg2); clearGround(st.p);
      for (let k = 0; k < 3; k++) st.v[k] = (tg2[k] - st.p[k]) / 0.1;
      const vh = Math.hypot(st.v[0], st.v[2]); st.heading = Math.atan2(st.v[0], -st.v[2]);
      if (vh > 1e-3) { const cap = K.maxKn * KN / vh; if (cap < 1) { st.v[0] *= cap; st.v[2] *= cap; } }
      return self;
    },
    step(dt, g0, out = {}) {
      const g = g0 ?? st.last; if (g0) st.last = { ...g0 };
      st.t += dt;
      // the target and its velocity (her as now, carried on 0.1 s)
      targetAt(st.t, g, tgt);
      targetAt(st.t + 0.1, ahead(g), tg2);
      clearGround(tgt); clearGround(tg2);
      const w = K.omega, kp = w * w, kd = 2 * K.zeta * w, a = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const vt = (tg2[k] - tgt[k]) / 0.1; a[k] = kp * (tgt[k] - st.p[k]) + kd * (vt - st.v[k]); }
      // the caps: across and along (horizontal) together, up and down apart
      const ah = Math.hypot(a[0], a[2]); if (ah > K.accelH) { a[0] *= K.accelH / ah; a[2] *= K.accelH / ah; }
      a[1] = Math.max(-K.accelV, Math.min(K.accelV, a[1]));
      for (let k = 0; k < 3; k++) st.v[k] += a[k] * dt;
      const vh = Math.hypot(st.v[0], st.v[2]), vmax = K.maxKn * KN; if (vh > vmax) { st.v[0] *= vmax / vh; st.v[2] *= vmax / vh; }
      st.v[1] = Math.max(-6, Math.min(6, st.v[1]));
      for (let k = 0; k < 3; k++) st.p[k] += st.v[k] * dt;
      const gr = Math.max(0, groundAt(st.p[0], st.p[2])) + 10; if (st.p[1] < gr) { st.p[1] = gr; st.v[1] = Math.max(0, st.v[1]); }
      // its attitude: heading along its track, the coordinated bank of its lateral acceleration, nose down with speed and acceleration
      const vH = Math.max(1e-3, Math.hypot(st.v[0], st.v[2])), fx = st.v[0] / vH, fz = st.v[2] / vH;
      if (vH > 3) st.heading = Math.atan2(fx, -fz);
      const aLat = a[0] * -fz + a[2] * fx, aLong = a[0] * fx + a[2] * fz;   // + to its right; + forward
      const bankT = Math.max(-35 * DEG, Math.min(35 * DEG, Math.atan(aLat / G)));
      const pitchT = Math.max(-15 * DEG, Math.min(12 * DEG, -(1 + 4 * (vH / (110 * KN)) ** 2) * DEG - 0.5 * Math.atan(aLong / G)));
      st.bank += (bankT - st.bank) * (1 - Math.exp(-dt / K.rollTau));
      st.pitch += (pitchT - st.pitch) * (1 - Math.exp(-dt / K.pitchTau));
      out.x = st.p[0]; out.y = st.p[1]; out.z = st.p[2]; out.heading = st.heading; out.bank = st.bank; out.pitch = st.pitch; out.v = vH;
      out.vx = st.v[0]; out.vy = st.v[1]; out.vz = st.v[2];
      const slant = Math.hypot(st.p[0] - g.x, st.p[1] - g.y, st.p[2] - g.z);
      if (slant < st.closest.slant) st.closest = { slant, t: st.t };
      const past = kind === 'form' ? st.t > o.atS + K.holdS + K.peelS : st.t > o.atS + 10;
      if ((past && slant > K.doneM) || st.t > K.maxS) st.done = true;
      return out;
    },
  };
  return self;
}
