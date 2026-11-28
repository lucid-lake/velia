// The crew's feet on the cockpit sole: planted while they bear weight, stepped when the body has gone on without them. The
// choreography (render/boat/crew.js) says where each foot would be for the pose it wants this frame (a station's stance, or a
// stance under the hips as she walks); this keeps each foot exactly where it was set down (no slide, no moonwalk: a planted foot's
// speed on the deck is 0) until it is too far from where it is wanted (in place or in its turn), then lifts it and sets it down
// where it is wanted next, one foot at a time, the steps as long as the ground covered. Pure: no DOM, no GPU, no randomness, no
// allocation per step after creation; keyed on the caller's clock (a second read in one frame gives the same feet).
//   const F = createFeet()
//   F.update(t, want, wantYaw, hip?)  want [[x, z], [x, z]] (HULL frame: x starboard, z aft), wantYaw [a, a] (the toes' way, rad:
//                                     (cos a, sin a) in x-z); t the clock (s); hip [x, z, reach?]: the foot left furthest behind it steps first;
//                                     reach (m, across the deck): a planted foot further from the hips than the leg reaches steps
//   F.foot(i) → { x, z, lift (m above the planted height), yaw, planted }      F.reset()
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
  forceM: 0.38,     // m: a foot this far from where it is wanted steps at once, whatever the other is doing (a stumble's catch)
});
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

export function createFeet(K = FEET) {
  const mk = () => ({ x: 0, z: 0, yaw: 0, q: -1, dur: 0.3, fx: 0, fz: 0, fyaw: 0, tx: 0, tz: 0, tyaw: 0, len: 0, out: { x: 0, z: 0, lift: 0, yaw: 0, planted: true } });
  const F = [mk(), mk()];
  const prevWant = [[0, 0], [0, 0]], vel = [[0, 0], [0, 0]];
  const st = { t: -1, init: false, down: 0, steps: 0 };
  function aimOf(f, i, want, wantYaw) {
    const lx = clamp(vel[i][0] * f.dur * K.lead, -K.leadMax, K.leadMax), lz = clamp(vel[i][1] * f.dur * K.lead, -K.leadMax, K.leadMax);
    f.tx = want[i][0] + lx; f.tz = want[i][1] + lz; f.tyaw = wantYaw[i];
  }
  function start(f, i, want, wantYaw) {
    const d = Math.hypot(want[i][0] - f.x, want[i][1] - f.z);
    f.q = 0; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw;
    f.dur = clamp(K.stepS[0] + K.stepPerM * d, K.stepS[0], K.stepS[1]);
    aimOf(f, i, want, wantYaw); st.steps++;
  }
  function update(t, want, wantYaw, hip = null) {
    if (!st.init) {
      st.init = true; st.t = t;
      for (let i = 0; i < 2; i++) { const f = F[i]; f.x = want[i][0]; f.z = want[i][1]; f.yaw = wantYaw[i]; f.q = -1; prevWant[i][0] = want[i][0]; prevWant[i][1] = want[i][1]; vel[i][0] = vel[i][1] = 0; }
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
      if (f.q >= 1) { f.q = -1; f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw; st.down = 0; f.len = 0; }
      else swinging = i;
    }
    if (swinging < 0) st.down += dt;
    // which foot is most out of place: it steps when the other is down (and has been for a moment), or at once when far out
    const err = (i) => { const f = F[i]; return Math.hypot(want[i][0] - f.x, want[i][1] - f.z) + 0.12 * Math.max(0, Math.abs(wrap(wantYaw[i] - f.yaw)) - K.yawTol * 0.5) + (hip ? 0.8 * Math.max(0, Math.hypot(hip[0] - f.x, hip[1] - f.z) - 0.3) : 0); };
    const far = (i) => { if (!hip || !(hip[2] > 0)) return false; const d = Math.hypot(hip[0] - F[i].x, hip[1] - F[i].z); return d > hip[2] && Math.hypot(hip[0] - want[i][0], hip[1] - want[i][1]) < d - 0.03; };   // out of reach, and its wanted place nearer
    const out = (i) => { const f = F[i]; return Math.hypot(want[i][0] - f.x, want[i][1] - f.z) > K.tol || Math.abs(wrap(wantYaw[i] - f.yaw)) > K.yawTol || far(i); };
    if (swinging < 0 && (st.down >= K.stance || far(0) || far(1))) {
      const e0 = out(0) ? err(0) : -1, e1 = out(1) ? err(1) : -1;
      if (e0 > 0 || e1 > 0) { const i = e0 >= e1 ? 0 : 1; start(F[i], i, want, wantYaw); }
    } else if (swinging >= 0) {
      const o = 1 - swinging, f = F[o];
      if (Math.hypot(want[o][0] - f.x, want[o][1] - f.z) > K.forceM && F[swinging].q > 0.6) start(f, o, want, wantYaw);
    }
  }
  function foot(i) {
    const f = F[i], o = f.out;
    if (f.q < 0) { o.x = f.x; o.z = f.z; o.lift = 0; o.yaw = f.yaw; o.planted = true; return o; }
    const e = smooth(0.1, 0.9, f.q), len = Math.hypot(f.tx - f.fx, f.tz - f.fz);
    o.x = f.fx + (f.tx - f.fx) * e; o.z = f.fz + (f.tz - f.fz) * e;
    o.yaw = f.fyaw + wrap(f.tyaw - f.fyaw) * e;
    o.lift = (K.lift[0] + (K.lift[1] - K.lift[0]) * smooth(0.05, 0.4, len)) * Math.sin(Math.PI * f.q) ** 0.7;
    o.planted = false;
    return o;
  }
  return {
    update, foot,
    get stats() { return { steps: st.steps }; },
    reset() { st.init = false; st.t = -1; for (const f of F) f.q = -1; },
  };
}
