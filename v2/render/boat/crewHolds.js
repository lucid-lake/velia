// The crew's handholds as she crosses a heeled or fast-moving cockpit (render/boat/crew.js walks her; this says where her hands go).
// A sailor on her feet in a cockpit keeps a hand on the boat: the coaming's top, the primary winch, the pedestal guard's rail or its
// uprights, the binnacle's dome (its top at y 1.36, 0.2 m across), the seats' inboard edges (models/boat/cockpit.glb: the guard's
// bar at z 2.33 between its uprights at x ±0.222; the wind pod and the VHF set sit on the bar's middle and its starboard end, so the
// bar is gripped port of the pod, a hand's half-width clear of it: render/boat/instruments.js). The hands look ahead along her
// steps' route: each takes the hold it will keep the furthest along her way; the hand that would lose its hold first moves on to the
// next while the other holds on (hand over hand); a hand reaches out for a hold she is coming up to, and lets go of one out of reach.
// Only holds an arm can take: within her arm's reach (no stretch), not across her body or behind her back past what a shoulder
// allows, the arm clear of the wheel's rim. Pure: no state but the hands' own (created per crew), no randomness; allocation only for
// small per-step vectors.
//   HOLDS: [{ id, k, side, a, b, tube }] the holds (HULL frame, m: x starboard, y up, z aft): a segment a–b; tube: its radius (a rail,
//     gripped round), else 0 (a top gripped from above: the palm on it)
//   nearestOn(hold, p, out?) → the point of the hold nearest p
//   wristOn(hold, g, shoulder, out?) → the wrist's place for a grip at g (the palm on the hold, the forearm toward the shoulder)
//   createHands() → H: H.step(t, ctx) once a frame while she crosses; ctx { shoulders [[x, y, z] ×2] (0 left, 1 right), hip, fwd, across
//     (her facing's ways), way (her travel's way, unit, x-z), route [[x, z], ...] (her steps' route on to her new seat), late (sitting
//     down: the hands keep their holds, a free one takes a hold in reach), base [[x, y, z] ×2] (the hands the moves' keys ask for) }; then
//   holdAt(p) → the id of the hold a wrist at p is on, or null (the tests' measure)
//     H.hand(h) → { x, y, z, on (1: on a hold), held (1: on one or reaching for it), palm [x, y, z] }; H.reset()
export const HOLD = Object.freeze({
  wristM: 0.065,     // m: the wrist from the middle of the palm's grip (the figure's hand)
  reach: 0.49,       // m: the most from the shoulder to the wrist to take a hold (her arm 0.458 m; the shoulder's own roll beyond)
  keep: 0.51,        // m: the most to keep one (the clavicle rolled, the arm straight: past it the hand lets go)
  close: 0.26,       // m: the least from the shoulder to the wrist on a hold (nearer, the arm folds double)
  closeMove: 0.34,   // m: a moving hand's least distance from its shoulder on the way
  near: 0.26,        // m: the least for a hold behind the shoulder (she lets go as she passes over it)
  across: 0.06,      // m: how far past her middle a hand reaches across her body to take a hold
  acrossKeep: 0.2,   // m: and keeps one (the body has gone on past it)
  acrossBack: 0.24,  // m: behind her, how far a hand goes across from its own shoulder toward her middle
  backDeg: 48,       // the most a hand goes behind the shoulder (from straight down, toward her back)
  rimM: 0.23,        // m: an arm (its line, its elbow out to her side) at least this far from the wheel's rim
  rimHand: 0.23,     // m: the wrist itself
  elbowOut: 0.1,     // m: the elbow out to her side of the middle of a holding arm (crew.js GRIP.pole)
  moveS: Object.freeze([0.08, 0.2]),   // s: a hand's move from one hold to the next, short to long
  movePerM: 0.25,    // s per m of the hand's way added to the shortest move
  lift: Object.freeze([0.06, 0.16]),   // m: the hand's arc over a move, short to long
  liftPerM: 0.45,    // m of arc per m of the hand's way
  bulge: 0.1,        // m: how far in toward her a moving hand comes, at most (clear of what is by the holds: the pod, the VHF set)
  backS: 0.3,        // s: a hand let go goes back to the keys' place over this
  gap: 0.07,         // m: two hands on one rail at least this far apart
  edge: 0.01,        // m: a grip this far in from a rail's ends
  there: 0.06,       // m: a hand this near a hold's grip takes it without a move
  ahead: 0.2,        // m: a free hand reaches out for a hold that comes into reach within this far along her way
  aheadOn: 0.5,      // m: the hand that would lose its hold first looks this far along her way for the next, while the other holds on
  overlapM: 0.25,    // m: and only while the other keeps its hold this much past where the next comes into reach
  gainM: 0.12,       // m: and only to a hold it keeps this much further along her way than its own
  lookM: 0.04,       // m: the step along her route the hands look ahead in
  homeM: 0.5,        // m: what a hold kept all the way to her new place counts for beyond the route's end
});
const C = HOLD.wristM;
// (the coaming's top: x 1.27–1.40, y 1.20; the winch's top at (± 1.33, 1.40, 2.65), its drum r ≈ 0.09; the guard's rail centre y 1.245)
export const HOLDS = Object.freeze([-1, 1].flatMap((s) => [
  { id: `coaming${s > 0 ? 'S' : 'P'}`, k: 'coaming', side: s, a: [s * 1.285, 1.21, 1.52], b: [s * 1.285, 1.21, 2.5], tube: 0 },
  { id: `coamingAft${s > 0 ? 'S' : 'P'}`, k: 'coaming', side: s, a: [s * 1.31, 1.21, 2.8], b: [s * 1.31, 1.21, 3.25], tube: 0 },
  { id: `winch${s > 0 ? 'S' : 'P'}`, k: 'winch', side: s, a: [s * 1.31, 1.405, 2.62], b: [s * 1.31, 1.405, 2.62], tube: 0 },
  { id: `seatFwd${s > 0 ? 'S' : 'P'}`, k: 'seat', side: s, a: [s * 0.82, 1.06, 1.52], b: [s * 0.82, 1.06, 1.89], tube: 0 },
  { id: `seatAft${s > 0 ? 'S' : 'P'}`, k: 'seat', side: s, a: [s * 1.13, 1.06, 2.04], b: [s * 1.13, 1.06, 2.5], tube: 0 },
  { id: `upright${s > 0 ? 'S' : 'P'}`, k: 'guard', side: s, a: [s * 0.222, 0.98, 2.33], b: [s * 0.212, 1.18, 2.33], tube: 0.012 },   // (up into the bend, under the VHF set's outboard end)
]).concat([{ id: 'guardBar', k: 'guard', side: 0, a: [-0.21, 1.245, 2.33], b: [-0.115, 1.245, 2.33], tube: 0.013 },
  { id: 'binnacle', k: 'binnacle', side: 0, a: [-0.05, 1.36, 2.46], b: [0.05, 1.36, 2.46], tube: 0 }]).map((h) => Object.freeze(h)));

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// the wheel (render/boat/crew.js HALCYON.wheel: the rim's centre line, its axle along z): a point's distance from the rim
export const WHEEL = Object.freeze({ at: Object.freeze([0, 1.2, 2.59]), r: 0.39 });
const rimDist = (x, y, z) => { const dx = x - WHEEL.at[0], dy = y - WHEEL.at[1], rr = Math.hypot(dx, dy) || 1e-9; return Math.hypot(dx - dx / rr * WHEEL.r, dy - dy / rr * WHEEL.r, z - WHEEL.at[2]); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function nearestOn(H, p, out = [0, 0, 0], e = 0) {
  const ab = sub(H.b, H.a), l2 = dot(ab, ab), L = Math.sqrt(l2), m = L > 2 * e ? e / L : 0.5;
  const k = l2 > 0 ? clamp(dot(sub(p, H.a), ab) / l2, m, 1 - m) : 0;
  for (let i = 0; i < 3; i++) out[i] = H.a[i] + ab[i] * k;
  return out;
}
// a rail is gripped round: the wrist off its centre square to its axis toward the shoulder (a level rail mostly from above, the fingers
// over it; an upright from the side); a top from above: the wrist over the palm, tilted toward the shoulder (the forearm's way)
export function wristOn(H, g, sh, out = [0, 0, 0]) {
  const d = sub(sh, g), l = Math.hypot(d[0], d[1], d[2]) || 1;
  if (H.tube > 0) {   // (round the rail, never along it: the shoulder's way square to the rail's axis; on a level rail, mostly from above)
    const ab = sub(H.b, H.a), al = Math.hypot(ab[0], ab[1], ab[2]) || 1, a0 = ab[0] / al, a1 = ab[1] / al, a2 = ab[2] / al, k = d[0] * a0 + d[1] * a1 + d[2] * a2;
    const up = Math.abs(a1) < 0.5 ? 1.5 * l : 0, u = [d[0] - k * a0, d[1] - k * a1 + up, d[2] - k * a2], uk = u[0] * a0 + u[1] * a1 + u[2] * a2;
    u[0] -= uk * a0; u[1] -= uk * a1; u[2] -= uk * a2; const n = Math.hypot(u[0], u[1], u[2]) || 1;
    for (let i = 0; i < 3; i++) out[i] = g[i] + u[i] / n * (C + H.tube);
    return out;
  }
  const u = [d[0] / l * 0.5, 1, d[2] / l * 0.5], n = Math.hypot(u[0], u[1], u[2]);
  for (let i = 0; i < 3; i++) out[i] = g[i] + u[i] / n * C;
  return out;
}

export function createHands(K = HOLD, L = HOLDS) {
  const mk = () => ({ hold: -1, g: [0, 0, 0], w: [0, 0, 0], from: [0, 0, 0], t0: -1, rt: -1, dur: 0.2, moving: false, out: { x: 0, y: 0, z: 0, on: 0, held: 0, palm: [0, -1, 0] } });
  const S = [mk(), mk()], G = [0, 0, 0], W = [0, 0, 0], SH = [0, 0, 0], HP = [0, 0, 0], RP = [0, 0], R0 = [0, 0];
  const RT = { n: 0, len: new Float64Array(16), s: 0, total: 0 };   // her route (crew.js: the footsteps' route), its lengths, how far along it she is
  let init = false, route = null;
  // can hand h (side: -1 left, 1 right) hold at g (on hold i) from its shoulder? within reach r, not across her body (ax past her
  // middle), not behind her back past backDeg, not folded back behind the shoulder, the arm clear of the wheel's rim
  function fits(h, i, g, sh, hip, fwd, across, r, ax = K.across) {
    const w = wristOn(L[i], g, sh, W), d = dist(w, sh);
    if (d > r || d < K.close) return false;   // (nor a hold at the shoulder itself: the arm would fold double)
    const sd = h === 1 ? 1 : -1, lat = (g[0] - hip[0]) * across[0] + (g[2] - hip[2]) * across[2];
    if (lat * sd < -ax) return false;
    const back = -((g[0] - sh[0]) * fwd[0] + (g[2] - sh[2]) * fwd[2]), down = sh[1] - g[1];
    if (back > 0 && Math.atan2(back, Math.max(1e-3, down)) > K.backDeg * Math.PI / 180) return false;
    if (back > 0 && d < K.near) return false;
    if (back > 0 && ((g[0] - sh[0]) * across[0] + (g[2] - sh[2]) * across[2]) * sd < -K.acrossBack) return false;   // (behind her, a hand reaches no further across than a shoulder lets it)
    return rimClear(h, sh, w, across);
  }
  // the arm from the shoulder toward a wrist at w clear of the wheel's rim: its line, the wrist, and the elbow out to her side of the
  // arm's middle (crew.js turns a holding arm's elbow out); a wrist further than the arm reaches is taken where the arm ends
  function rimClear(h, sh, w, across) {
    const sd = h === 1 ? 1 : -1, l = dist(w, sh), c = l > K.keep ? K.keep / l : 1, wx = sh[0] + (w[0] - sh[0]) * c, wy = sh[1] + (w[1] - sh[1]) * c, wz = sh[2] + (w[2] - sh[2]) * c;
    for (let j = 0; j <= 4; j++) { const q = j / 4; if (rimDist(sh[0] + (wx - sh[0]) * q, sh[1] + (wy - sh[1]) * q, sh[2] + (wz - sh[2]) * q) < (j === 4 ? K.rimHand : K.rimM)) return false; }
    const ex = (sh[0] + wx) / 2 + across[0] * sd * K.elbowOut, ez = (sh[2] + wz) / 2 + across[2] * sd * K.elbowOut;
    return rimDist(ex, (sh[1] + wy) / 2, ez) >= K.rimM;
  }
  // where hand h grips hold i: the point nearest its shoulder, slid along a rail clear of the other hand (the right hand to starboard
  // of the left on a rail across; above or below on an upright); false if there is no room
  function gripAt(h, i, sh, out) {
    const H = L[i], o = S[1 - h]; nearestOn(H, sh, out, K.edge);
    { // (on a rail across her, room left for the other hand on its own side: the right hand to starboard of where the left would go)
      const ab = sub(H.b, H.a), l = Math.hypot(ab[0], ab[1], ab[2]) || 1;
      if (Math.abs(ab[0]) > 0.5 * l && l > 2 * K.edge + K.gap) {
        const sd = (h === 1 ? 1 : -1) * Math.sign(ab[0]), k = dot(sub(out, H.a), ab) / (l * l), lo = (K.edge + (sd > 0 ? K.gap : 0)) / l, hi = 1 - (K.edge + (sd < 0 ? K.gap : 0)) / l, kk = clamp(k, lo, hi);
        for (let c = 0; c < 3; c++) out[c] = H.a[c] + ab[c] * kk;
      }
    }
    if (o.hold === i && dist(out, o.g) < K.gap) {
      const ab = sub(H.b, H.a), l = Math.hypot(ab[0], ab[1], ab[2]) || 1, sd = h === 1 ? 1 : -1;
      const m = l > 2 * K.edge ? K.edge / l : 0.5, across = Math.abs(ab[0]) > 0.5 * l;
      const w0 = across ? Math.sign(ab[0]) * sd : (dot(sub(out, o.g), ab) >= 0 ? 1 : -1);
      let ok = false;
      for (const way of across ? [w0] : [w0, -w0]) {
        for (let c = 0; c < 3; c++) out[c] = o.g[c] + ab[c] / l * K.gap * way;
        const k = dot(sub(out, H.a), ab) / (l * l);
        if (k >= m - 1e-6 && k <= 1 - m + 1e-6) { ok = true; break; }
      }
      if (!ok) return false;
    }
    return true;
  }
  // the route's point s along it (x, z)
  function routeAt(s, out) {
    if (!RT.n) { out[0] = out[1] = 0; return out; }
    let k = 0; while (k < RT.n - 2 && s > RT.len[k + 1]) k++;
    const a = route[k], b = route[Math.min(RT.n - 1, k + 1)], L0 = RT.len[k], L1 = RT.len[Math.min(RT.n - 1, k + 1)], q = L1 > L0 ? clamp((s - L0) / (L1 - L0), 0, 1) : 0;
    out[0] = a[0] + (b[0] - a[0]) * q; out[1] = a[1] + (b[1] - a[1]) * q; return out;
  }
  // how far along her route (m from where she is) hand h keeps hold i at g: her shoulders and hips carried along the route
  // (the body as it stands now, moved with the route's point); from (m) the first place tried; r the reach
  function lifeOf(h, i, g, ctx, from = 0, r = K.keep) {
    routeAt(RT.s, R0);
    let s = from;
    for (; RT.s + s <= RT.total + 1e-9; s += K.lookM) {
      routeAt(RT.s + s, RP); const dx = RP[0] - R0[0], dz = RP[1] - R0[1], sh = ctx.shoulders[h];
      SH[0] = sh[0] + dx; SH[1] = sh[1]; SH[2] = sh[2] + dz; HP[0] = ctx.hip[0] + dx; HP[1] = ctx.hip[1]; HP[2] = ctx.hip[2] + dz;
      if (!fits(h, i, g, SH, HP, ctx.fwd, ctx.across, r, K.acrossKeep)) return s;
    }
    return s + K.homeM;   // (held to her new place: as good as it gets)
  }
  // does hold i at g come into hand h's reach within ahead m along her route?
  function soon(h, i, g, ctx, ahead) {
    const sh = ctx.shoulders[h]; routeAt(RT.s, R0);
    if (!rimClear(h, sh, wristOn(L[i], g, sh, W), ctx.across)) return 0;   // (reaching for it from here: the arm clear of the rim now too)
    for (let s = K.lookM; s <= ahead && RT.s + s <= RT.total + 1e-9; s += K.lookM) {
      routeAt(RT.s + s, RP); SH[0] = sh[0] + RP[0] - R0[0]; SH[1] = sh[1]; SH[2] = sh[2] + RP[1] - R0[1]; HP[0] = ctx.hip[0] + RP[0] - R0[0]; HP[1] = ctx.hip[1]; HP[2] = ctx.hip[2] + RP[1] - R0[1];
      if (fits(h, i, g, SH, HP, ctx.fwd, ctx.across, K.reach)) return s;
    }
    return 0;
  }
  // the best hold for hand h: in reach now (or, reaching out, coming into reach within ahead m of her way), the one it keeps the
  // furthest along her way; { i, life } or null
  function pick(h, ctx, ahead = 0) {
    const sh = ctx.shoulders[h];
    let best = -1, bl = -1, bf = 0;
    for (let i = 0; i < L.length; i++) {
      if (i === S[h].hold || !gripAt(h, i, sh, G)) continue;
      let from = -1;
      if (fits(h, i, G, sh, ctx.hip, ctx.fwd, ctx.across, K.reach)) from = 0;
      else if (ahead > 0) { const q = soon(h, i, G, ctx, ahead); if (q > 0) from = q; }
      if (from < 0) continue;
      const life = lifeOf(h, i, G, ctx, from);
      if (life > bl) { bl = life; best = i; bf = from; }
    }
    return best < 0 ? null : { i: best, life: bl, from: bf };
  }
  function moveTo(h, i, t, ctx) {
    const s = S[h]; s.from[0] = s.out.x; s.from[1] = s.out.y; s.from[2] = s.out.z;
    s.hold = -1; if (!gripAt(h, i, ctx.shoulders[h], s.g)) return; s.hold = i;
    const d = dist(wristOn(L[i], s.g, ctx.shoulders[h], W), s.from);
    s.dur = Math.min(K.moveS[1], K.moveS[0] + K.movePerM * d); s.t0 = t; s.moving = d > K.there;   // (a hand already there takes hold at once)
  }
  function step(t, ctx) {
    if (!init) {
      init = true; RT.s = 0;
      for (let h = 0; h < 2; h++) {
        const s = S[h], b = ctx.base[h], id = holdAt(b, L); s.hold = -1; s.moving = false; s.out.x = b[0]; s.out.y = b[1]; s.out.z = b[2];
        if (id) { s.hold = L.findIndex((q) => q.id === id); nearestOn(L[s.hold], b, s.g, K.edge); }   // (a hand already on a hold as she gets up keeps it: the winch she has just worked, the coaming)
      }
    }
    // her place along the route: the hips projected on it (never back)
    route = ctx.route; RT.n = route ? Math.min(route.length, RT.len.length) : 0; RT.total = 0;
    if (RT.n) { RT.len[0] = 0; for (let k = 1; k < RT.n; k++) RT.len[k] = RT.len[k - 1] + Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]); RT.total = RT.len[RT.n - 1]; }
    { let bs = RT.s, bd = Infinity; for (let k = 0; k + 1 < RT.n; k++) { const a = route[k], b = route[k + 1], vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz, q = l2 > 0 ? clamp(((ctx.hip[0] - a[0]) * vx + (ctx.hip[2] - a[1]) * vz) / l2, 0, 1) : 0, d = Math.hypot(ctx.hip[0] - a[0] - vx * q, ctx.hip[2] - a[1] - vz * q); if (d < bd) { bd = d; bs = RT.len[k] + q * Math.sqrt(l2); } } RT.s = Math.max(RT.s, bs); }
    const sh = ctx.shoulders, on = (h) => S[h].hold >= 0 && !S[h].moving;
    // a held hand lets go of a hold out of its reach; a reaching one keeps on while the hold comes nearer (else it lets go too)
    for (let h = 0; h < 2; h++) {
      const s = S[h]; if (s.hold < 0) continue;
      if (fits(h, s.hold, s.g, sh[h], ctx.hip, ctx.fwd, ctx.across, s.moving ? K.reach : K.keep, K.acrossKeep)) continue;
      if (s.moving && soon(h, s.hold, s.g, ctx, K.aheadOn)) continue;   // (reaching for one she is coming up to)
      if (!s.moving && !ctx.late && lifeOf(h, s.hold, s.g, ctx, K.lookM, K.reach) > K.lookM) { s.moving = true; s.t0 = t - s.dur; continue; }   // (she will come up to it)
      s.hold = -1; s.moving = false; s.rt = t; s.from[0] = s.out.x; s.from[1] = s.out.y; s.from[2] = s.out.z;   // (let go: back to the keys' hand over backS, not a snap)
    }
    const lifeNow = (h) => (on(h) ? lifeOf(h, S[h].hold, S[h].g, ctx) : -1);
    // a free hand takes the hold it keeps the longest (in reach, or reaching out for one coming into reach)
    for (let h = 0; h < 2; h++) if (S[h].hold < 0) { const p = pick(h, ctx, ctx.late ? 0 : K.ahead); if (p) moveTo(h, p.i, t, ctx); }
    if (!ctx.late) {
      const l0 = lifeNow(0), l1 = lifeNow(1);
      if (on(0) && on(1)) {   // hand over hand: the hand that will lose its hold first moves on to one it keeps well beyond the other's
        const h = l0 <= l1 ? 0 : 1, lo = h ? l0 : l1, p = pick(h, ctx, K.aheadOn);
        if (p && p.life > Math.max(h ? l1 : l0, 0) + K.gainM && lo > p.from + K.overlapM) moveTo(h, p.i, t, ctx);   // (only while the other keeps its hold until this one is on the next)
      } else for (let h = 0; h < 2; h++) {   // alone and about to lose it, with nothing for the other hand: a regrip further on
        if (!on(h) || S[1 - h].moving) continue;
        if ((h ? l1 : l0) > K.lookM) continue;
        const p = pick(h, ctx, K.ahead); if (p && p.life > K.lookM * 2 && gripAt(h, p.i, sh[h], G) && (G[0] - S[h].g[0]) * ctx.way[0] + (G[2] - S[h].g[2]) * ctx.way[2] > 0) moveTo(h, p.i, t, ctx);   // (on along her way, never back)
      }
    }
    for (let h = 0; h < 2; h++) {
      const s = S[h], o = s.out;
      o.held = s.hold >= 0 ? 1 : 0;
      if (s.hold < 0) {   // free: the keys' hand, eased over from where it was
        const q = s.rt >= 0 ? (t - s.rt) / K.backS : 1, b = ctx.base[h];
        if (q < 1) { const u = smooth(0, 1, q); o.x = s.from[0] + (b[0] - s.from[0]) * u; o.y = s.from[1] + (b[1] - s.from[1]) * u; o.z = s.from[2] + (b[2] - s.from[2]) * u; }
        else { o.x += (b[0] - o.x) * 0.25; o.y += (b[1] - o.y) * 0.25; o.z += (b[2] - o.z) * 0.25; }
        o.on = 0;
        o.palm[0] = 0; o.palm[1] = -0.85; o.palm[2] = -0.5; continue;
      }
      wristOn(L[s.hold], s.g, sh[h], s.w);
      if (s.moving) {
        const q = (t - s.t0) / s.dur, u = smooth(0, 1, q), up = Math.min(K.lift[1], K.lift[0] + K.liftPerM * dist(s.from, s.w)) * Math.sin(Math.PI * Math.min(1, q));   // (over what lies between: the pod, a seat's edge)
        // (and in toward her: a hand moving between holds comes back past the body, clear of what is by the holds)
        const mx = (s.from[0] + s.w[0]) / 2 - sh[h][0], mz = (s.from[2] + s.w[2]) / 2 - sh[h][2], ml = Math.hypot(mx, mz) || 1, bk = Math.min(K.bulge, 0.5 * ml) * Math.sin(Math.PI * Math.min(1, q));
        o.x = s.from[0] + (s.w[0] - s.from[0]) * u - mx / ml * bk; o.y = s.from[1] + (s.w[1] - s.from[1]) * u + up; o.z = s.from[2] + (s.w[2] - s.from[2]) * u - mz / ml * bk; o.on = 0;
        { const dx = o.x - sh[h][0], dy = o.y - sh[h][1], dz = o.z - sh[h][2], l = Math.hypot(dx, dy, dz) || 1; if (l < K.closeMove) { const c = K.closeMove / l; o.x = sh[h][0] + dx * c; o.y = sh[h][1] + dy * c; o.z = sh[h][2] + dz * c; } }   // (never folded in to the shoulder on the way)
        if (q >= 1 && fits(h, s.hold, s.g, sh[h], ctx.hip, ctx.fwd, ctx.across, K.keep, K.acrossKeep)) s.moving = false;
      } else { o.x = s.w[0]; o.y = s.w[1]; o.z = s.w[2]; o.on = 1; }
      // the palm on the hold: down on a top, toward a rail's centre round it
      if (L[s.hold].tube > 0) { const dx = s.g[0] - s.w[0], dy = s.g[1] - s.w[1], dz = s.g[2] - s.w[2], l = Math.hypot(dx, dy, dz) || 1; o.palm[0] = dx / l; o.palm[1] = dy / l; o.palm[2] = dz / l; }
      else { o.palm[0] = 0; o.palm[1] = -1; o.palm[2] = 0; }
    }
  }
  return { step, hand: (h) => S[h].out, holdOf: (h) => (S[h].hold >= 0 && !S[h].moving ? L[S[h].hold].id : null), reset() { init = false; for (const s of S) { s.hold = -1; s.moving = false; } } };
}
// the hold a wrist at p is on (its id), or null: within a hand's length of a rail or a top; on a winch anywhere on its drum's top or
// its handle's circle (r 0.19 m, the handle a sailor cranks)
export function holdAt(p, L = HOLDS, tol = 0.1) {
  let best = null, bd = tol;
  for (const H of L) {
    if (H.k === 'winch') { const r = Math.hypot(p[0] - H.a[0], p[2] - H.a[2]); if (r <= 0.24 && p[1] > 1.28 && p[1] < 1.62) return H.id; continue; }
    const d = dist(nearestOn(H, p), p); if (d <= bd) { bd = d; best = H.id; }
  }
  return best;
}
