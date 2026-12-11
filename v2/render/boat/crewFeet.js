// The crew's feet on the cockpit sole (or a seat): planted while they bear weight, stepped when the body has gone on without them. The
// choreography (render/boat/crew.js) says where each foot would be for the pose it wants this frame (a station's stance, or a
// stance under the hips as she walks); this keeps each foot exactly where it was set down (no slide, no moonwalk: a planted foot's
// speed on the deck is 0) until it is too far from where it is wanted (in place or in its turn), then lifts it and sets it down
// where it is wanted next, one foot at a time, the steps as long as the ground covered. Pure: no DOM, no GPU, no randomness, no
// allocation per step after creation; keyed on the caller's clock (a second read in one frame gives the same feet).
//   const F = createFeet()
//   F.update(t, want, wantYaw, hip?)  want [[x, z, y?], [x, z, y?]] (HULL frame: x starboard, z aft; y the height the foot stands
//                                     at, m, if it ever leaves the sole: a foot wanted higher or lower steps there), wantYaw [a, a] (the toes' way, rad:
//                                     (cos a, sin a) in x-z); t the clock (s); hip [x, z, reach?]: the foot left furthest behind it steps first;
//                                     reach (m, across the deck): a planted foot further from the hips than the leg reaches steps
//   F.foot(i) → { x, z, y (the height it stands at, or between take-off and landing in a swing), from (the take-off's height), to (the
//                landing's height), lift (m above y), yaw, planted, q (the swing's progress 0-1, -1 planted) }      F.reset()
//   F.next → the foot swinging now, else the one that steps next (out of place, most behind), else -1: the other one is the
//            stance foot the hips carry the weight over (render/boat/crew.js), before the lift as well as during the swing
//   F.ready → the feet have been set down (false before the first update: foot() has no place yet)
//   F.t → the clock of the last update (−1 before the first)
export const FEET = Object.freeze({
  tol: 0.045,       // m: a foot further than this from where it is wanted steps
  yawTol: 0.5,      // rad: a foot turned further than this from its wanted way steps (a pivot step as the body turns round)
  stance: 0.04,     // s: the least time both feet are down between two steps (a walk, not a hop)
  stepS: Object.freeze([0.2, 0.3]),   // s: a step's swing, short to long (by its length)
  stepPerM: 0.25,   // s per m of step length added to the shortest swing
  lead: 0.3,       // the share of a swing's time the landing spot leads the wanted place (where the body is going)
  leadMax: 0.12,    // m
  lift: Object.freeze([0.035, 0.11]),   // m: the toe's clearance, a shuffle to a full step
  fix: 0.7,         // the swing's share after which its landing spot is fixed (the foot comes down where it was aimed)
  farShare: 0.5,    // the share of the double support kept when a foot is out of the leg's reach
  pickShare: 1,     // the share of the double support kept after the foot to go is picked (the weight moves over the other one first)
  forceM: 0.38,     // m: a foot this far from where it is wanted steps at once, whatever the other is doing (a stumble's catch)
  yTol: 0.1,        // m: a foot this far above or below the height it is wanted at steps
  riseS: 0.7,       // s per m of height between take-off and landing added to the swing (a step up onto a seat or down off it is calm)
  // a step up lifts the foot first and then carries it over (up[0..1]: the rise's share of the swing, over[0..1]: the way's), so
  // the toes clear the edge it climbs; a step down carries it off the edge first, then lowers it (down: the same two)
  up: Object.freeze([0, 0.55]), over: Object.freeze([0.35, 0.95]), downOver: Object.freeze([0.05, 0.6]), down: Object.freeze([0.4, 1]),
});
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

export function createFeet(K = FEET) {
  const mk = () => ({ x: 0, z: 0, y: 0, yaw: 0, q: -1, dur: 0.3, fx: 0, fz: 0, fy: 0, fyaw: 0, tx: 0, tz: 0, ty: 0, tyaw: 0, len: 0, out: { x: 0, z: 0, y: 0, from: 0, to: 0, lift: 0, yaw: 0, planted: true } });
  const hOf = (w) => w[2] ?? 0;
  const F = [mk(), mk()];
  const prevWant = [[0, 0], [0, 0]], vel = [[0, 0], [0, 0]];
  const st = { t: -1, init: false, down: 0, steps: 0, next: -1, pick: -1, pickT: 0 };
  function aimOf(f, i, want, wantYaw) {
    const lx = clamp(vel[i][0] * f.dur * K.lead, -K.leadMax, K.leadMax), lz = clamp(vel[i][1] * f.dur * K.lead, -K.leadMax, K.leadMax);
    f.tx = want[i][0] + lx; f.tz = want[i][1] + lz; f.ty = hOf(want[i]); f.tyaw = wantYaw[i];
  }
  function start(f, i, want, wantYaw) {
    const d = Math.hypot(want[i][0] - f.x, want[i][1] - f.z);
    f.q = 0; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fyaw = f.yaw;
    f.dur = clamp(K.stepS[0] + K.stepPerM * d, K.stepS[0], K.stepS[1]) + K.riseS * Math.abs(hOf(want[i]) - f.y);
    aimOf(f, i, want, wantYaw); st.steps++;
  }
  function update(t, want, wantYaw, hip = null) {
    if (!st.init) {
      st.init = true; st.t = t;
      for (let i = 0; i < 2; i++) { const f = F[i]; f.x = want[i][0]; f.z = want[i][1]; f.y = hOf(want[i]); f.yaw = wantYaw[i]; f.q = -1; prevWant[i][0] = want[i][0]; prevWant[i][1] = want[i][1]; vel[i][0] = vel[i][1] = 0; }
      return;
    }
    const dt = t - st.t;
    if (!(dt > 0)) return;
    st.t = t;
    for (let i = 0; i < 2; i++) {   // where the wanted place is going (smoothed): a step lands ahead of the body, not behind it
      const vx = (want[i][0] - prevWant[i][0]) / dt, vz = (want[i][1] - prevWant[i][1]) / dt, k = Math.min(1, dt / 0.12);
      vel[i][0] += (clamp(vx, -3, 3) - vel[i][0]) * k; vel[i][1] += (clamp(vz, -3, 3) - vel[i][1]) * k;
      prevWant[i][0] = want[i][0]; prevWant[i][1] = want[i][1];
    }
    // the swinging foot: on toward its aim (the aim follows the wanted place until the swing's last part), down at the end
    let swinging = -1;
    for (let i = 0; i < 2; i++) {
      const f = F[i];
      if (f.q < 0) continue;
      if (f.q < K.fix) aimOf(f, i, want, wantYaw);
      f.q += dt / f.dur;
      if (f.q >= 1) { f.q = -1; f.x = f.tx; f.z = f.tz; f.y = f.ty; f.yaw = f.tyaw; st.down = 0; f.len = 0; }
      else swinging = i;
    }
    if (swinging < 0) st.down += dt;
    // which foot is most out of place: it steps when the other is down (and has been for a moment), or at once when far out
    const err = (i) => { const f = F[i]; return Math.hypot(want[i][0] - f.x, want[i][1] - f.z) + Math.abs(hOf(want[i]) - f.y) + 0.12 * Math.max(0, Math.abs(wrap(wantYaw[i] - f.yaw)) - K.yawTol * 0.5) + (hip ? 0.8 * Math.max(0, Math.hypot(hip[0] - f.x, hip[1] - f.z) - 0.3) : 0); };
    const far = (i) => { if (!hip || !(hip[2] > 0)) return false; const d = Math.hypot(hip[0] - F[i].x, hip[1] - F[i].z); return d > hip[2] && Math.hypot(hip[0] - want[i][0], hip[1] - want[i][1]) < d - 0.03; };   // out of reach, and its wanted place nearer
    const out = (i) => { const f = F[i]; return Math.hypot(want[i][0] - f.x, want[i][1] - f.z) > K.tol || Math.abs(hOf(want[i]) - f.y) > K.yTol || Math.abs(wrap(wantYaw[i] - f.yaw)) > K.yawTol || far(i); };
    // (the foot to go is picked as the double support begins and kept through it: the weight goes over the other one first, so
    // the pick does not change under it; re-picked only if the picked foot is no longer out of place)
    if (swinging < 0 && (st.pick < 0 || !out(st.pick))) { const e0 = out(0) ? err(0) : -1, e1 = out(1) ? err(1) : -1, p0 = st.pick; st.pick = e0 < 0 && e1 < 0 ? -1 : e0 >= e1 ? 0 : 1; if (st.pick !== p0) st.pickT = 0; }
    if (st.pick >= 0) st.pickT += dt;
    if (swinging < 0 && st.pick >= 0 && st.pickT >= K.stance * K.pickShare && (st.down >= K.stance || ((far(0) || far(1)) && st.down >= K.stance * K.farShare))) {   // (out of reach: a shorter double support, never none: the weight goes over first)
      const i = st.pick; st.pick = -1; start(F[i], i, want, wantYaw);
    } else if (swinging >= 0) {
      const o = 1 - swinging, f = F[o];
      if (Math.hypot(want[o][0] - f.x, want[o][1] - f.z) > K.forceM && F[swinging].q > 0.6) start(f, o, want, wantYaw);
    }
    // the foot in the air, or the one due to go next (the other bears the weight)
    st.next = F[0].q >= 0 ? 0 : F[1].q >= 0 ? 1 : st.pick;
  }
  function foot(i) {
    const f = F[i], o = f.out;
    if (f.q < 0) { o.x = f.x; o.z = f.z; o.y = o.from = o.to = f.y; o.lift = 0; o.yaw = f.yaw; o.planted = true; o.q = -1; return o; }
    const dy = f.ty - f.fy, climb = Math.abs(dy) > 0.05 ? Math.sign(dy) : 0, len = Math.hypot(f.tx - f.fx, f.tz - f.fz);
    const e = climb > 0 ? smooth(K.over[0], K.over[1], f.q) : climb < 0 ? smooth(K.downOver[0], K.downOver[1], f.q) : smooth(0.1, 0.9, f.q);
    const ey = climb > 0 ? smooth(K.up[0], K.up[1], f.q) : climb < 0 ? smooth(K.down[0], K.down[1], f.q) : e;
    o.x = f.fx + (f.tx - f.fx) * e; o.z = f.fz + (f.tz - f.fz) * e; o.y = f.fy + dy * ey; o.from = f.fy; o.to = f.ty;
    o.yaw = f.fyaw + wrap(f.tyaw - f.fyaw) * e;
    o.lift = (K.lift[0] + (K.lift[1] - K.lift[0]) * smooth(0.05, 0.4, len)) * Math.sin(Math.PI * f.q) ** 0.7;
    o.planted = false; o.q = f.q;
    return o;
  }
  return {
    update, foot,
    get stats() { return { steps: st.steps }; },
    get next() { return st.next; },
    get ready() { return st.init; },   // false until the first update has set the feet down
    get t() { return st.t; },
    reset() { st.init = false; st.t = -1; st.pick = -1; st.next = -1; for (const f of F) f.q = -1; },
  };
}
