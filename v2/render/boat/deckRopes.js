// Halcyon's loose ropes (owner, 2026-12-02: "on a real boat, there are ropes everywhere hang on the floor or other places ... the
// rope materials need to be real"; the survey of real 26-30 ft sloops: ATTRIBUTION.md § Halcyon's loose ropes). The player's boat only: the rivals and the lake's
// boats keep their clean decks. Real swept tubes in the HULL frame (x starboard, y up from the waterline, z aft), laid on the
// cockpit's real surfaces (the heights probed from v1's cockpit.glb and hull.glb: the sole 0.489, the aft seats 0.983, the cabin
// top's crown, the sloped seat fronts, the cabin's aft face), so nothing floats or runs through the boat:
//   - the jib sheets: three wraps round each primary winch's drum, up through the self-tailer, out of the stripper, over the
//     coaming, across the seat and down its sloped front onto the sole, where the tail lies in a loose heap in the aft corner
//     (clear of the helmsman's feet and of the crew's steps: render/boat/crewSteps.js FLOOR, render/boat/crew.js WINCHAT);
//   - the halyards: two wraps round each cabin-top winch, through the jaws, then a coil hung on the winch over the cabin's aft face;
//   - the reef lines, the vang and the outhaul: from the deck organisers aft along the cabin top into the clutches, their tails
//     lying in small loose piles aft of the clutches between the handrail and the winch;
//   - the mainsheet's tail: off the traveller car's cam block (the car slides with the boom: that leg is refilled), onto the
//     cabin top and a loose pile on the sliding hatch;
//   - the furling line: from the drum aft along the port side deck to a cam cleat at the coaming's forward end, its tail flaked
//     on the side deck.
// Rope look (render/boat.js solidCol's rope branch): double-braid polyester, a 16-carrier 2-over-2 twill cover, colour-coded
// flecks, roughness 0.82 with a fibre sheen and fuzz at the rim, sun fade and handling dirt along the length. Each vertex
// carries mr = (−(1 + s), kind + 0.9 t): s the metres along the rope, t the turn round it, kind the fleck's colour (ROPE_KIND);
// a negative metalness is the solid shader's flag for the rope branch. Pure: no state, no randomness (a seeded hash).
//   deckRopes({ tier })              → [{ name, pts: [[x, y, z]...], d, col, kind }] (tier 'full' | 'lite')
//   deckRopesMesh({ tier })          → { position, normal, color, mr, index, triangles, lengthM, pieces, extras }
//   mainTailLive(carX, tier)         → the mainsheet's live leg (the car to the pile) as a fixed-topology mesh; refill with
//   refillMainTail(mesh, carX)       (positions and normals only)
//   ROPE_SURF.deckY(x, z)            the surface a rope lies on (null off the modelled surfaces)
import { srgb } from '../../../src/boat/spars.js';
import { COCKPIT as CK, trackY } from '../../../src/boat/cockpitPoints.js';

// --- the surfaces (HULL frame, m; probed from the GLBs on a 2 cm grid) -------------------------------------------------
const CABIN_X = [0, 0.1, 0.2, 0.25, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8];
const CABIN_Y = [1.501, 1.497, 1.483, 1.477, 1.428, 1.411, 1.399, 1.386, 1.364, 1.347, 1.304, 1.228, 1.176, 1.098];
const lerpTab = (X, Y, x) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]); return Y[Y.length - 1]; };
export const ROPE_SURF = Object.freeze({
  // sole: the GLB's teak (0.490); round 1 laid it 7 mm high to hide a 'sink' that was the tubes' winding (the back faces were drawn)
  sole: 0.4905, seat: 0.9885, stern: 0.8905, seatX: [1.10, 1.245], seatZ: [1.99, 3.31],
  soleX: (z) => (z < 2.0 ? 0.70 : 0.97),
  cabinTop: (ax) => lerpTab(CABIN_X, CABIN_Y, ax) + 0.004,   // (+4 mm: the crown rises a little aft, toward the clutches)
  // the seat's sloped front (aft seats): x at height y, from (0.99, 0.48) to (1.10, 0.98)
  seatFront: (y) => 0.99 + 0.11 * (Math.min(0.98, Math.max(0.48, y)) - 0.48) / 0.5,
  // the cabin's aft face: z at height y (a slope from the sole to the cabin top's aft edge)
  aftFace: (y) => lerpTab([0.48, 0.6, 0.8, 1.0, 1.14, 1.4], [1.40, 1.37, 1.335, 1.28, 1.25, 1.25], y),
  deckY(x, z) {
    const ax = Math.abs(x);
    if (z >= 1.40 && z <= 3.6 && ax <= this.soleX(z)) return this.sole;
    if (z >= this.seatZ[0] && z <= this.seatZ[1] && ax >= this.seatX[0] && ax <= this.seatX[1]) return this.seat;
    if (z >= -0.8 && z <= 1.22 && ax <= 0.8) return this.cabinTop(ax);
    if (z >= 3.9 && z <= 4.24 && ax >= 0.66 && ax <= 1.12) return this.stern;   // the stern corner seats (teak, 0.890)
    return null;
  },
});

// --- the ropes' looks: the base colour (linear) and the fleck's kind (render/boat.js ROPE_FLECK) ------------------------
export const ROPE_KIND = Object.freeze({ plain: 0, white: 1, red: 2, blue: 3, green: 4, black: 5, gold: 6 });
// the colours: the running rigging's codes (render/boat/mesh.js ROPE), a season of sun on them (a little greyed and lighter)
export const ROPE_COL = Object.freeze({
  jibSheet: srgb(0x26324c), mainHal: srgb(0x9a8152), jibHal: srgb(0x283550), sheet: srgb(0xe2ddd0),
  whiteLine: srgb(0xe6e2d8), dock: srgb(0xd9d4c6), furl: srgb(0xd8d6d0), whipping: srgb(0x1c1d20),
});
export const ROPE_D = Object.freeze({ fender: 0.008, dock: 0.012, sheet: 0.012, halyard: 0.009, control: 0.008, mainsheet: 0.010, furl: 0.008 });
// the mesh's density by tier: sides round the tube, the step along it (m), the curve's step on tight bends
export const ROPE_TIER = Object.freeze({ full: Object.freeze({ sides: 8, step: 0.02, bend: 0.009 }), lite: Object.freeze({ sides: 5, step: 0.035, bend: 0.02 }) });

// a seeded hash in [0, 1) (no Math.random: the scene is deterministic)
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// --- path helpers --------------------------------------------------------------------------------------------------------
// a centripetal Catmull-Rom through the control points, resampled by arc length every `step` m (shorter where it bends)
export function spline(ctrl, step = 0.016, bend = 0.008) {
  if (ctrl.length < 2) return ctrl.map((p) => p.slice());
  const P = [ctrl[0].map((v, i) => 2 * v - ctrl[1][i]), ...ctrl, ctrl[ctrl.length - 1].map((v, i) => 2 * v - ctrl[ctrl.length - 2][i])];
  const dense = [];
  for (let i = 1; i + 2 < P.length; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const d = (a, b) => Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / 0.004));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = t1 + (t2 - t1) * k / n, q = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c], A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c], A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
        const B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2, B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
        q[c] = (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2;
      }
      dense.push(q);
    }
  }
  // resample: the step shrinks toward `bend` where the direction turns fast (a tight loop keeps its round)
  const out = [dense[0]]; let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let turn = 0;
    if (i + 1 < dense.length) { const c = dense[i + 1]; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]; const lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1; turn = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (lu * lv)))) / Math.max(l, 1e-4); }
    const want = Math.max(bend, Math.min(step, 0.12 / Math.max(turn, 1e-3)));   // ≈ 7° a ring on a bend
    acc += l;
    if (acc >= want || i === dense.length - 1) { out.push(b); acc = 0; }
  }
  return out;
}

// a 2-D wandering heap (x, z) of `loops` loose loops inside the box R = { x: [a, b], z: [a, b] }, starting at p0 heading h0
// (rad in x-z: (cos, sin)); each loop a wobbly ellipse (no perfect circles), the hand mostly one way (a sheet runs off a
// clockwise winch), now and then the other (a figure-8 where it was flaked), the loops overlapping
export function heap2d(seed, p0, h0, R, loops, rMin = 0.08, rMax = 0.16) {
  const g = rnd(seed), pts = [[p0[0], p0[1]]];
  let p = [p0[0], p0[1]], h = h0, hand = 1;
  const cx = (R.x[0] + R.x[1]) / 2, cz = (R.z[0] + R.z[1]) / 2;
  for (let k = 0; k < loops; k++) {
    if (g() < 0.22) hand = -hand;
    const r0 = rMin + (rMax - rMin) * g(), squash = 0.55 + 0.4 * g(), turns = 0.85 + 0.35 * g(), f1 = g() * 6.28, f2 = g() * 6.28;
    const N = Math.ceil(turns * 40);
    // the loop's centre to the side of the heading, pulled toward the box's middle
    let c = [p[0] - Math.sin(h) * hand * r0, p[1] + Math.cos(h) * hand * r0];
    c = [c[0] + (cx - c[0]) * 0.35, c[1] + (cz - c[1]) * 0.35];
    const a0 = Math.atan2(p[1] - c[1], p[0] - c[0]), axis = g() * Math.PI;
    for (let i = 1; i <= N; i++) {
      const a = a0 + hand * turns * 2 * Math.PI * i / N;
      const rr = r0 * (1 + 0.16 * Math.sin(2 * a + f1) + 0.09 * Math.sin(3 * a + f2)) * (1 - 0.25 * i / N);
      const ex = Math.cos(a - axis) * rr, ez = Math.sin(a - axis) * rr * squash;
      let q = [c[0] + ex * Math.cos(axis) - ez * Math.sin(axis), c[1] + ex * Math.sin(axis) + ez * Math.cos(axis)];
      q = [Math.min(R.x[1], Math.max(R.x[0], q[0])), Math.min(R.z[1], Math.max(R.z[0], q[1]))];
      pts.push(q);
    }
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    p = last; h = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
  }
  // a free end: a short run out of the heap
  const end = [p[0] + Math.cos(h) * 0.14, p[1] + Math.sin(h) * 0.14];
  pts.push([Math.min(R.x[1], Math.max(R.x[0], end[0])), Math.min(R.z[1], Math.max(R.z[0], end[1]))]);
  return pts;
}

// a rope dropped in a pile (round 2: "heaps that look dropped"): a path that never bends tighter than minR (rope has bending
// stiffness: about 4 diameters), its curvature wandering smoothly between wide and tight loops, the hand flipping now and then (a
// figure-8), steered softly back into the ellipse C ± R (no hard walls: a clamped path made kinks), then a loose end run out of
// it toward `trail` (or straight on). ds 1 cm. → [[x, z]...]
export function dropPath(seed, p0, h0, C, R, L, minR, { trail = null, trailL = 0.25, flip = 0.9, wide = 4 } = {}) {
  const g = rnd(seed), ds = 0.01, kMax = 1 / minR, pts = [[p0[0], p0[1]]];
  let x = p0[0], z = p0[1], h = h0, k = 0, hand = g() < 0.5 ? 1 : -1, kt = 0, next = 0;
  for (let s = 0; s < L; s += ds) {
    if (s >= next) {   // a new stretch: its loop radius and maybe the other hand (flip a metre: the share of stretches that change hands)
      if (g() < flip * 0.35) hand = -hand;
      const rr = minR * (1.3 + (wide - 1.3) * g());
      kt = hand / rr; next = s + 0.25 + 0.55 * g();
    }
    // steer home: past 0.65 of the ellipse, turn toward its middle (the stronger the further out), within the stiffness
    const ex = (x - C[0]) / R[0], ez = (z - C[1]) / R[1], d = Math.hypot(ex, ez);
    let want = kt;
    if (d > 0.5) {
      const toC = Math.atan2(C[1] - z, C[0] - x); let da = toC - h; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      want = kt + Math.sign(da) * Math.min(1, Math.abs(da)) * (d - 0.5) * 8 * kMax;
    }
    want = Math.max(-kMax, Math.min(kMax, want));
    k += (want - k) * Math.min(1, ds / 0.04);   // the curvature changes over about 4 cm: no kinks
    h += k * ds; x += Math.cos(h) * ds; z += Math.sin(h) * ds;
    if (Math.hypot((x - C[0]) / R[0], (z - C[1]) / R[1]) > 1.25) { const f = 1.25 / Math.hypot((x - C[0]) / R[0], (z - C[1]) / R[1]); x = C[0] + (x - C[0]) * f; z = C[1] + (z - C[1]) * f; }   // (a last guard: never off the surface)
    if (Math.round(s / ds) % 2 === 0) pts.push([x, z]);
  }
  // the loose end: out of the pile, turning gently toward the trail point
  for (let s = 0; s < trailL; s += 0.02) {
    if (trail) { const toT = Math.atan2(trail[1] - z, trail[0] - x); let da = toT - h; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; h += Math.max(-kMax * 0.02, Math.min(kMax * 0.02, da * 0.3)); }
    x += Math.cos(h) * 0.02; z += Math.sin(h) * 0.02; pts.push([x, z]);
  }
  return pts;
}
// round 3: a tail paid out from above and left to fall ("an irregular pile biased to one side ... no radial symmetry"). The rope
// lands where it falls: a walk whose curvature drifts at random (an Ornstein-Uhlenbeck wander, never tighter than minR: the
// rope's stiffness), now and then lying straight for a stretch, now and then half-coiling as it falls on itself. Nothing pulls it
// to a centre: when it would leave the ellipse C ± R it turns (as tight as it may) toward a fresh random point inside, picked
// toward the `bias` side (where the fall from the winch lands), and goes on from there. layPath then stacks it where it crosses
// itself. → [[x, z]...]
export function fallPile(seed, p0, h0, C, R, L, minR, { bias = [0, 0], trail = null, trailL = 0.3 } = {}) {
  // round 3, take 2: a rope paid out from above falls in loops round a landing point that drifts slowly as the pile grows (a
  // random walk, nudged back when it strays and leaning to the `bias` side); each loop's size wanders on its own (log-radius
  // noise, never tighter than minR), the hand flips now and then (a figure-8), and a stretch now and then falls straight.
  // The drift is a translation under the loops, not a pull on the heading, so the loops fall at random places over each
  // other rather than radiating from a centre.
  const g = rnd(seed), ds = 0.01, pts = [[p0[0], p0[1]]];
  const gauss = () => { let a = 0; for (let i = 0; i < 4; i++) a += g(); return (a - 2) * 1.732; };
  let x = p0[0], z = p0[1], h = h0, k = 0, hand = g() < 0.5 ? 1 : -1, lr = Math.log(minR * 2.2), straight = 0;
  let dx = bias[0] * 0.04, dz = bias[1] * 0.04;   // the landing point's drift (m per m of rope)
  const lrMin = Math.log(minR * 1.05), lrMax = Math.log(Math.min(R[0], R[1]) * 0.5); let guardHits = 0;
  for (let s = 0; s < L; s += ds) {
    lr += (-(lr - Math.log(minR * 2.4)) * 1.5 + gauss() * 1.6) * ds; lr = Math.max(lrMin, Math.min(lrMax, lr));
    if (g() < ds * 0.55) hand = -hand;                       // about one flip in 1.8 m: figure-8s
    if (straight <= 0 && g() < ds * 0.4) straight = 0.08 + 0.18 * g();
    const kWant = straight > 0 ? 0 : hand / Math.exp(lr); straight -= ds;
    k += (kWant - k) * Math.min(1, ds / 0.05);
    // the drift: a slow random walk, pulled back in proportion to how far the landing point has strayed
    const ex = (x - C[0]) / R[0], ez = (z - C[1]) / R[1];
    const pull = 0.5 + 2.5 * Math.max(0, Math.hypot(ex, ez) - 0.6);   // (harder the further out: the guard below should almost never bite, it made a straight edge)
    dx += (gauss() * 0.06 - ex * pull + bias[0] * 0.02 - dx * 0.8) * ds * 3; dz += (gauss() * 0.06 - ez * pull + bias[1] * 0.02 - dz * 0.8) * ds * 3;
    h += k * ds; x += (Math.cos(h) + dx) * ds; z += (Math.sin(h) + dz) * ds;
    const d = Math.hypot((x - C[0]) / R[0], (z - C[1]) / R[1]);
    if (d > 1.3) { x = C[0] + (x - C[0]) * 1.3 / d; z = C[1] + (z - C[1]) * 1.3 / d; guardHits++; }   // (a last guard: never off the surface)
    if (Math.round(s / ds) % 2 === 0) pts.push([x, z]);
  }
  pts.guardHits = guardHits;
  let ou = 0;
  const kMax = 1 / minR;
  for (let s = 0; s < trailL; s += 0.02) {   // the loose end, kicked out of the pile
    ou += (-ou * 4 + gauss() * kMax * 1.6) * 0.02;
    let kk = ou * 0.6;
    if (trail) { let da = Math.atan2(trail[1] - z, trail[0] - x) - h; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; kk += da * 4; }
    k += (Math.max(-kMax * 0.5, Math.min(kMax * 0.5, kk)) - k) * 0.4;
    h += k * 0.02; x += Math.cos(h) * 0.02; z += Math.sin(h) * 0.02; pts.push([x, z]);
  }
  return pts;
}

// a coil laid flat (a dockline coiled down on deck): over-under loops of about the same size stacked a little offset, each a little
// out of round, the bitter end tucked under, the working end trailing out. → [[x, z]...]
export function flatCoil2d(seed, c, r0, loops, { trailDir = 0, trailL = 0.3 } = {}) {
  const g = rnd(seed), pts = [];
  let a = g() * 6.28;
  for (let k = 0; k < loops; k++) {
    const rr = r0 * (0.9 + 0.2 * g()), ox = (g() - 0.5) * 0.03, oz = (g() - 0.5) * 0.03, sq = 0.85 + 0.15 * g(), f1 = g() * 6.28;
    for (let i = 0; i < 36; i++) { a += 2 * Math.PI / 36; const w = rr * (1 + 0.06 * Math.sin(2 * a + f1)); pts.push([c[0] + ox + Math.cos(a) * w, c[1] + oz + Math.sin(a) * w * sq]); }
  }
  const last = pts[pts.length - 1];
  for (let s = 0.03; s <= trailL; s += 0.03) { const t = s / trailL; pts.push([last[0] + Math.cos(trailDir) * s + Math.sin(t * 3) * 0.02, last[1] + Math.sin(trailDir) * s]); }
  return pts;
}

// lays a path on the surfaces: each point's y = the surface + r (flagged lay), lifted over the rope already there (a later
// crossing rests on the earlier one: two tubes touching), the lifts eased into ramps so the rope drapes over, never steps;
// `prior` (points of other ropes already laid, [x, y, z, r]) adds the crossings with them. Free points keep their y.
export function layPath(pts, r, prior = [], { slope = 0.55, skip = null, maxLift = 5 * r } = {}) {   // maxLift: a pile settles to about 2–3 layers; it never stands as a tower
  const n = pts.length, y = new Float64Array(n), lay = pts.map((p) => p.lay !== false && p.length < 4);
  for (let i = 0; i < n; i++) y[i] = pts[i][1];
  const own = [], near = Math.ceil((5 * r) / 0.01);
  for (let i = 0; i < n; i++) {
    if (!lay[i]) { own.push([pts[i][0], y[i], pts[i][2], r]); continue; }
    let top = y[i];
    const test = (q, rq) => { const dx = q[0] - pts[i][0], dz = q[2] - pts[i][2], dd = Math.hypot(dx, dz), R2 = r + rq; if (dd < R2) top = Math.max(top, q[1] + Math.sqrt(R2 * R2 - dd * dd) * 0.96); };
    for (let j = 0; j < own.length - (skip ?? near); j++) test(own[j], r);
    for (const q of prior) test(q, q[3]);
    y[i] = Math.min(top, y[i] + maxLift); own.push([pts[i][0], y[i], pts[i][2], r]);
  }
  // ramps: a lifted point lifts its neighbours along the slope (forward, then back)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) if (lay[i]) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); y[i] = Math.max(y[i], y[i - 1] - slope * l); }
    for (let i = n - 2; i >= 0; i--) if (lay[i]) { const l = Math.hypot(pts[i][0] - pts[i + 1][0], pts[i][2] - pts[i + 1][2]); y[i] = Math.max(y[i], y[i + 1] - slope * l); }
  }
  return pts.map((p, i) => [p[0], y[i], p[2]]);
}

// a point on the given surface height (+ r), flagged to be laid
const on = (x, z, r, S = ROPE_SURF) => { const h = S.deckY(x, z); if (h == null) throw new Error(`deck ropes: no surface at ${x.toFixed(3)}, ${z.toFixed(3)}`); const p = [x, h + r, z]; p.lay = true; return p; };
const free = (x, y, z) => { const p = [x, y, z]; p.lay = false; return p; };

// the turns round a winch's drum (clockwise from above: the angle grows from +x toward +z), rising, then up into the jaws;
// the line comes in tangent at angle 0 (heading aft) and leaves the stripper heading `outDir` (rad in x-z)
function winchWraps(c, { R, y0, y1, jawY, jawR, outR, turns, outDir }) {
  const pts = [], aOut = outDir - Math.PI / 2;   // the tangent (−sin a, cos a) points along outDir at a = outDir − 90°
  let aEnd = aOut; while (aEnd < turns * 2 * Math.PI + 0.6 * Math.PI) aEnd += 2 * Math.PI;
  const aWrap = turns * 2 * Math.PI, N = Math.ceil(aEnd / (Math.PI / 10));
  // the lead in: 0.18 m ahead of the drum along the tangent's back side (the sheet's standing part)
  pts.push(free(c[0] + R, (y0 + y1) / 2 - 0.004, c[2] - 0.18), free(c[0] + R, y0 + 0.002, c[2] - 0.06));
  for (let i = 0; i <= N; i++) {
    const a = aEnd * i / N, k = Math.min(1, a / aWrap), j = a > aWrap ? (a - aWrap) / (aEnd - aWrap) : 0;
    const rr = a <= aWrap ? R : R + (jawR - R) * Math.min(1, j * 2.5), yy = a <= aWrap ? y0 + (y1 - y0) * k : y1 + (jawY - y1) * Math.min(1, j * 2.5);
    pts.push(free(c[0] + Math.cos(a) * rr, yy, c[2] + Math.sin(a) * rr));
  }
  // out of the stripper arm
  const ox = c[0] + Math.cos(aEnd) * outR, oz = c[2] + Math.sin(aEnd) * outR;
  pts.push(free(ox + Math.cos(outDir) * 0.03, jawY + 0.004, oz + Math.sin(outDir) * 0.03));
  return pts;
}

// --- the ropes ---------------------------------------------------------------------------------------------------------
export function deckRopes({ tier = 'full', fenders = [] } = {}) {
  const S = ROPE_SURF, out = [], prior = [];
  const T = ROPE_TIER[tier] ?? ROPE_TIER.full;
  const add = (name, ctrl, d, col, kind, opts = {}) => {
    const r = d / 2, lifted = layPath(ctrl, r, prior, opts);
    const pts = spline(lifted, T.step, T.bend);
    // the spline may dip a lying stretch under its surface between the control points: hold it at the surface + r
    for (const p of pts) { const h = S.deckY(p[0], p[2]); if (h != null && p[1] < h + r && p[1] > h - 0.05) p[1] = h + r; }
    out.push({ name, pts, d, col, kind });
    for (const p of pts) prior.push([p[0], p[1], p[2], r]);
  };
  for (const sx of [1, -1]) {
    const side = sx > 0 ? 'S' : 'P';
    // 1. the jib sheet's tail: the drum (CK.winch, r 0.055 at y 1.26-1.33), the self-tailer's jaws (1.35, r 0.07), the stripper (r 0.105)
    {
      const W = CK.winch(sx), r = ROPE_D.sheet / 2;
      const wraps = winchWraps(W, { R: 0.055 + r, y0: 1.262, y1: 1.322, jawY: 1.352, jawR: 0.066, outR: 0.104, turns: 3, outDir: Math.atan2(0.75, -sx * 0.66) });
      const zx = 2.785 + 0.015 * sx;   // where it crosses the seat (each side a little different)
      const drop = [
        free(sx * 1.272, 1.205 + r + 0.008, zx - 0.02),                      // over the coaming's inner edge (top 1.20 at x 1.27-1.40)
        free(sx * (1.262 - r), 1.10, zx),                                     // down its inner face
        on(sx * 1.215, zx + 0.01, r), on(sx * 1.15, zx + 0.02, r),           // across the seat
        free(sx * (S.seatFront(0.93) - r * 1.4), 0.93, zx + 0.025),          // over its front edge and down the sloped front
        free(sx * (S.seatFront(0.75) - r * 1.2), 0.75, zx + 0.03),
        free(sx * (S.seatFront(0.56) - r * 1.2), 0.56, zx + 0.04),
        on(sx * 0.955, zx + 0.095, r),
      ];
      // the starboard tail's end kicked aft across the sole behind the helmsman (seen over the transom from the chase camera)
      const h2 = fallPile(sx > 0 ? 11 : 23, [sx * 0.93, zx + 0.12], Math.atan2(0.6, -sx * 0.8), [sx * 0.72, 3.2], [0.19, 0.27], tier === 'lite' ? 3.4 : 5.6, 4 * ROPE_D.sheet, { bias: [sx * 0.6, -0.5], trail: sx > 0 ? [-0.05, 3.5] : [sx * 0.5, 3.52], trailL: sx > 0 ? 0.62 : 0.3 });
      const heap = h2.slice(1).map(([x, z]) => on(Math.max(-0.955, Math.min(0.955, x)), Math.max(2.86, Math.min(3.58, z)), r));   // (the pile's guard and its loose end kept on the sole)
      add(`jibsheet-tail-${side}`, [...wraps, ...drop, ...heap], ROPE_D.sheet, ROPE_COL.jibSheet, ROPE_KIND.white);
    }
    // 2. the halyard on the cabin-top winch (CK.halyardWinch: drum r 0.047 at y 1.41-1.44, jaws 1.485 r 0.062), its coil hung
    //    from the winch over the cabin's aft face (the coil hangs in front of it, clear of the face and the companionway)
    {
      const W = CK.halyardWinch(sx), r = ROPE_D.halyard / 2;
      const wraps = winchWraps(W, { R: 0.047 + r, y0: 1.413, y1: 1.44, jawY: 1.487, jawR: 0.062, outR: 0.088, turns: 2, outDir: Math.atan2(1, sx * 0.25) });
      const hang = hangingCoil(sx > 0 ? 5 : 9, [W[0] + sx * 0.03, 1.49, W[2] + 0.07], sx, tier === 'lite' ? 4 : 6, r, S);
      add(`${sx > 0 ? 'main' : 'jib'}-halyard-coil`, [...wraps, ...hang], ROPE_D.halyard, sx > 0 ? ROPE_COL.mainHal : ROPE_COL.jibHal, sx > 0 ? ROPE_KIND.white : ROPE_KIND.white);
    }
    // 3. the control lines in clutches 2 and 3 (the halyard is in the first: render/boat/mesh.js lineSet): from the organiser at
    //    the mast's foot aft over the cabin top into the clutch (taut), out of its back and into a small loose pile aft of it
    //    (between the handrail at x 0.30 and the winch's base at x 0.50: the cabin top's flat there)
    for (const k of [1, 2]) {
      const org = CK.organiser(sx)[k], cl = CK.clutches(sx)[k], r = ROPE_D.control / 2;
      const kind = sx > 0 ? (k === 1 ? ROPE_KIND.red : ROPE_KIND.green) : (k === 1 ? ROPE_KIND.blue : ROPE_KIND.black);
      const run = [];
      if (tier !== 'lite') for (let i = 0; i <= 6; i++) { const f = i / 6, x = org[0] + (cl[0] - org[0]) * f, z = org[2] + 0.05 + (cl[2] - 0.07 - org[2] - 0.05) * f; run.push(free(x, S.cabinTop(Math.abs(x)) + r + 0.012 + 0.008 * Math.sin(Math.PI * f), z)); }
      run.push(free(cl[0], S.cabinTop(Math.abs(cl[0])) + 0.032, cl[2] - 0.04), free(cl[0], S.cabinTop(Math.abs(cl[0])) + 0.030, cl[2] + 0.06));   // through the clutch
      const exit = [free(cl[0] - sx * 0.01, S.cabinTop(Math.abs(cl[0]) - 0.01) + r + 0.01, cl[2] + 0.10)];
      const box = { x: sx > 0 ? [0.345, 0.47] : [-0.47, -0.345], z: [1.03, 1.19] };
      const h2 = dropPath((sx > 0 ? 31 : 37) + k * 7, [cl[0] - sx * 0.04, cl[2] + 0.14], Math.atan2(1, -sx * 0.4), [(box.x[0] + box.x[1]) / 2, (box.z[0] + box.z[1]) / 2], [(box.x[1] - box.x[0]) / 2 * 0.85, (box.z[1] - box.z[0]) / 2 * 0.85], tier === 'lite' ? 0.6 : 0.95, 4 * ROPE_D.control, { wide: 1.8, trailL: 0.04 });
      add(`clutch-tail-${side}${k}`, [...run, ...exit, ...h2.slice(1).map(([x, z]) => on(x, z, r))], ROPE_D.control, ROPE_COL.whiteLine, kind);
    }
  }
  // 5. the docklines (round 2: seen from the close chase camera): one coiled down on each stern corner seat, its end trailing
  //    toward the stern cleat; and a spare line hung in a coil on the port pushpit's top rail (y 1.49 at z 4.30, probed)
  if (tier !== 'lite') {
    const r = ROPE_D.dock / 2;
    for (const sx of [1, -1]) {
      const c2 = flatCoil2d(sx > 0 ? 81 : 83, [sx * 0.9, 4.06], 0.11, 6, { trailDir: sx > 0 ? -0.4 : Math.PI + 0.4, trailL: 0.14 });
      add(`dockline-coil-${sx > 0 ? 'S' : 'P'}`, c2.map(([x, z]) => on(x, z, r)), ROPE_D.dock, ROPE_COL.dock, ROPE_KIND.blue, { skip: 12 });
    }
    const H = [-0.95, 1.497 + r, 4.285];
    const hang = hangingCoil(87, H, -1, 5, r, S, () => 4.262, 0.68);   // (shorter: the loops hang clear of the pushpit's mid rail at y 1.20)
    add('pushpit-coil', [free(H[0] + 0.06, H[1] + 0.004, H[2] - 0.004), ...hang], ROPE_D.dock, ROPE_COL.dock, ROPE_KIND.blue);
    // round 3: a dockline coiled and hung on the backstay over the transom (two turns round the wire, the coil below them, clear of the
    // wire's slope aft), and two fenders tied to the starboard pushpit's top rail, hanging inboard over the stern seat
    const B = BACKSTAY, hy = 1.78, t = (hy - B.a[1]) / (B.b[1] - B.a[1]), bz = B.a[2] + (B.b[2] - B.a[2]) * t, wr = B.r + r;
    const wraps = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * 4 * Math.PI; wraps.push(free(Math.cos(a) * wr, hy + 0.012 - i * 0.0009, bz + Math.sin(a) * wr)); }
    const bc = hangingCoil(89, [0.0, hy - 0.03, bz - 0.006], 1, 5, r, S, () => bz - 0.012, 0.95);
    add('backstay-coil', [...wraps, ...bc], ROPE_D.dock, ROPE_COL.dock, ROPE_KIND.red);
    for (const [i, fx] of [[0, 0.80], [1, 1.02]]) {
      const top = 1.497, rz = 4.30, hitch = [];
      for (let j = 0; j <= 20; j++) { const a = j / 20 * 4 * Math.PI; hitch.push(free(fx + (j / 20 - 0.5) * 0.03, top - 0.0125 + Math.cos(a) * (0.0125 + 0.004), rz + Math.sin(a) * (0.0125 + 0.004))); }
      const eyeY = top - 0.0125 - 0.10 - 0.03 * i;
      add(`fender-line-${i}`, [...hitch, free(fx, top - 0.05, rz - 0.04), free(fx, eyeY, FENDER.z), free(fx + 0.01, eyeY - 0.01, FENDER.z + 0.005)], ROPE_D.fender, ROPE_COL.whiteLine, ROPE_KIND.blue);
      fenders.push([fx, eyeY - 0.02, FENDER.z]);
    }
  }
  // 4. the furling line (port): from the drum at the stem aft along the side deck, 0.15 m inboard of the toe rail (the stanchions'
  //    fairleads), to a cam cleat at the coaming's forward end; its tail flaked on the side deck forward of the coaming.
  //    The side deck's heights along the way probed from hull.glb (a table: the line's own path)
  if (tier !== 'lite') {
    const r = ROPE_D.furl / 2;
    const run = FURL_PATH.map(([x, y, z]) => free(x, y + r + 0.007, z));
    const flake = dropPath(53, [-1.22, 1.30], Math.PI * 1.1, [-1.12, 1.16], [0.12, 0.15], 1.4, 4 * ROPE_D.furl, { wide: 2.6, trailL: 0.06 }).slice(1).map(([x, z]) => { const p = free(x, sideDeckY(x, z) + r, z); p.lay = true; return p; });
    // laid on the side deck: layPath's surface is the point's own y (the side deck is not in ROPE_SURF)
    const lifted = layPath([...run, free(FURL_CLEAT[0], FURL_CLEAT[1] + 0.012, FURL_CLEAT[2] - 0.01), free(FURL_CLEAT[0] + 0.05, FURL_CLEAT[1] + 0.006, FURL_CLEAT[2] - 0.07), ...flake], r, prior);
    const pts = spline(lifted, T.step, T.bend);
    out.push({ name: 'furling-line', pts, d: ROPE_D.furl, col: ROPE_COL.furl, kind: ROPE_KIND.red });
  }
  return out;
}
// the backstay (render/boat/mesh.js buildRigParts' wire 'backstay', HULL frame): from its plate on the transom to the masthead
export const BACKSTAY = Object.freeze({ a: Object.freeze([0, 1.103, 3.990]), b: Object.freeze([0, 12.291, -0.519]), r: 0.0035 });
// the fenders hung on the starboard pushpit: a soft PVC cylinder with domed ends, length L, radius R, its line's eye at the top
export const FENDER = Object.freeze({ L: 0.36, R: 0.055, z: 4.215, col: Object.freeze(srgb(0x1f2a48)), mr: Object.freeze([0, 0.45]) });
// the side deck's height inboard of the port toe rail (hull.glb, probed): a function of z only there (it is near flat across)
const sideDeckY = (x, z) => 0.005 + lerpTab([-0.5, 0, 0.5, 1.0, 1.4], [0.952, 0.952, 0.955, 0.958, 0.960], z) + (Math.abs(x) - 1.2) * -0.07;
// the furling line's run (HULL frame): the drum (the tack, z −3.30), the bow fairlead, along the side deck to the cleat's lead
export const FURL_CLEAT = Object.freeze([-1.30, 1.195, 1.50]);
const FURL_PATH = Object.freeze([
  [-0.02, 1.13, -3.24], [-0.12, 1.075, -3.14], [-0.34, 1.040, -2.95], [-0.52, 1.016, -2.70], [-0.70, 0.996, -2.35],
  [-0.82, 0.978, -2.00], [-0.95, 0.972, -1.55], [-1.07, 0.962, -1.10], [-1.17, 0.957, -0.60], [-1.24, 0.954, -0.10],
  [-1.27, 0.957, 0.40], [-1.28, 0.959, 0.90], [-1.285, 0.962, 1.25], [-1.29, 1.08, 1.43],
]);

// a coil hung from a winch (a halyard's: the over-under loops hanging in a bunch), from the hang point `H`, the loops falling
// down the cabin's aft face, each a little longer and swung a little differently (a real coil fans), the bunch's back against the face
function hangingCoil(seed, H, sx, loops, r, S, faceAt = (y) => S.aftFace(y), lenK = 1) {
  const g = rnd(seed), pts = [];
  for (let k = 0; k < loops; k++) {
    const L = (0.30 + 0.05 * g() + 0.012 * k) * lenK, w = 0.075 + 0.02 * g(), sw = (g() - 0.5) * 0.05, N = 22;
    for (let i = 0; i <= N; i++) {
      const a = 2 * Math.PI * i / N, y = H[1] - L * (1 - Math.cos(a)) / 2 * (1 + 0.05 * Math.sin(3 * a + k)), xo = sx * (w * Math.sin(a) * (0.5 + 0.5 * (1 - Math.cos(a)) / 2) + sw * (1 - Math.cos(a)) / 2);
      const face = faceAt(y);
      const z = Math.max(face + r + 0.004 + 0.011 * (k % 3), H[2] + 0.006 * k) + 0.004 * Math.sin(a * 2 + k);
      pts.push(free(H[0] + xo, y, z));
    }
  }
  // the end: tucked through the coil's top and hanging a little lower than the loops
  pts.push(free(H[0] + sx * 0.012, H[1] - 0.04, H[2] + 0.05), free(H[0] + sx * 0.02, H[1] - 0.22, faceAt(H[1] - 0.22) + r + 0.03));
  return pts;
}

// --- the tube mesh -----------------------------------------------------------------------------------------------------
// one rope into the arrays: rings of `sides` round the path (parallel-transported frames, so no twist), its ends whipped
// (a black band, 12 mm) and capped; the vertex colour carries the contact shade (darker underneath and where it lies on itself)
function tube(acc, rope, sides, { prior = null } = {}) {
  const { pts, d, col, kind } = rope, r = d / 2, n = pts.length;
  if (n < 2) return 0;
  const T = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; return [t[0] / l, t[1] / l, t[2] / l]; });
  let u = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nz = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  u = nz(cr(cr(T[0], u), T[0]));
  let s = 0; const base = acc.p.length / 3; let total = 0;
  for (let i = 1; i < n; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const dt = T[i][0] * u[0] + T[i][1] * u[1] + T[i][2] * u[2];
      u = nz([u[0] - T[i][0] * dt, u[1] - T[i][1] * dt, u[2] - T[i][2] * dt]);
    }
    const v = cr(T[i], u);
    const whip = s < 0.012 || total - s < 0.012;   // the whipped ends
    const taper = Math.min(1, s / 0.004, (total - s) / 0.004) * 0.25 + 0.75;
    for (let k = 0; k <= sides; k++) {
      const a = 2 * Math.PI * k / sides, ca = Math.cos(a), sa = Math.sin(a);
      const nn = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
      const p = [pts[i][0] + nn[0] * r * taper, pts[i][1] + nn[1] * r * taper, pts[i][2] + nn[2] * r * taper];
      // the contact shade: the underside of a rope lying on something (the deck, another rope) in its shadow
      let ao = 1;
      if (prior) { const below = prior(p, nn, r); ao = below; }
      const c = whip ? ROPE_COL.whipping : col;
      acc.p.push(...p); acc.n.push(...nn); acc.c.push(c[0] * ao, c[1] * ao, c[2] * ao);
      acc.m.push(-(1 + s), (whip ? ROPE_KIND.plain : kind) + 0.9 * (k / sides));
    }
    if (i > 0) {
      const b0 = base + (i - 1) * (sides + 1), b1 = base + i * (sides + 1);
      for (let k = 0; k < sides; k++) { acc.i.push(b0 + k, b1 + k + 1, b1 + k, b0 + k, b0 + k + 1, b1 + k + 1); }   // counter-clockwise seen from outside (the solid pipeline culls back faces)
    }
  }
  // the caps: a fan at each end (the heat-sealed cut)
  for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
    const c0 = acc.p.length / 3, P = pts[i];
    acc.p.push(P[0] + T[i][0] * sg * 0.0008, P[1] + T[i][1] * sg * 0.0008, P[2] + T[i][2] * sg * 0.0008); acc.n.push(T[i][0] * sg, T[i][1] * sg, T[i][2] * sg); acc.c.push(...ROPE_COL.whipping); acc.m.push(-(1 + (i ? s : 0)), 0);
    const ring = base + i * (sides + 1);
    for (let k = 0; k < sides; k++) { if (sg < 0) acc.i.push(c0, ring + k, ring + k + 1); else acc.i.push(c0, ring + k + 1, ring + k); }
  }
  return s;
}

// the contact shade for a vertex at p (normal nn): darker the more it faces down onto a surface or a rope within a few radii
function contactShade(ropes) {
  const S = ROPE_SURF, grid = new Map(), C = 0.03, key = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
  for (const rp of ropes) for (const q of rp.pts) { const k = key(q[0], q[2]); (grid.get(k) ?? grid.set(k, []).get(k)).push([q[0], q[1], q[2], rp.d / 2]); }
  return (p, nn, r) => {
    let occ = 0;
    const down = Math.max(0, -nn[1]);
    // the surface under it
    const h = S.deckY(p[0], p[2]);
    if (h != null && p[1] - h < 4 * r) occ = Math.max(occ, down * (1 - (p[1] - h) / (4 * r)) * 0.9);
    // a rope under or beside it (another strand of the heap): faces turned toward it darken
    const gx = Math.floor(p[0] / C), gz = Math.floor(p[2] / C);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of grid.get(`${gx + a},${gz + b}`) ?? []) {
      const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], dd = Math.hypot(dx, dy, dz);
      if (dd < 1e-5 || dd > r + q[3] * 2.2 || dd < q[3] * 0.6) continue;   // (its own ring: within its own radius of the centre)
      const facing = (dx * nn[0] + dy * nn[1] + dz * nn[2]) / dd;
      if (facing > 0.15) occ = Math.max(occ, facing * (1 - (dd - q[3]) / (q[3] * 2.0 + r)) * 0.95);
    }
    return 1 - Math.min(0.8, Math.max(0, occ));
  };
}

// the cam cleat for the furling line (a black nylon body with its two jaws, on the coaming top), merged into the ropes' mesh
function fenderInto(acc, [fx, topY, fz], F = FENDER) {
  const N = 14, prof = [];   // the profile from the top dome down: [y below the top, radius]
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; prof.push([F.R * (1 - Math.cos(a)) * 0.7, F.R * Math.sin(a)]); }
  prof.push([F.L * 0.5, F.R * 1.02]);
  for (let i = 4; i >= 0; i--) { const a = (i / 4) * Math.PI / 2; prof.push([F.L - F.R * (1 - Math.cos(a)) * 0.7, F.R * Math.sin(a)]); }
  const base = acc.p.length / 3;
  for (const [dy, rr] of prof) for (let k = 0; k <= N; k++) {
    const a = 2 * Math.PI * k / N, c = Math.cos(a), s2 = Math.sin(a);
    acc.p.push(fx + c * rr, topY - dy, fz + s2 * rr); const ny = rr < F.R * 0.98 ? (dy < F.L / 2 ? 0.7 : -0.7) * (1 - rr / F.R) : 0; const l = Math.hypot(c, ny, s2); acc.n.push(c / l, ny / l, s2 / l);
    acc.c.push(...F.col); acc.m.push(...F.mr);
  }
  for (let i = 0; i + 1 < prof.length; i++) for (let k = 0; k < N; k++) { const a = base + i * (N + 1) + k, b = a + N + 1; acc.i.push(a, a + 1, b, a + 1, b + 1, b); }
}
function cleatInto(acc) {
  const [cx, cy, cz] = FURL_CLEAT, col = srgb(0x202124), mr = [0, 0.55];
  const box = (x0, x1, y0, y1, z0, z1) => {
    const V = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const F = [[0, 3, 2, 1, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 4, 7, 3, [-1, 0, 0]], [1, 2, 6, 5, [1, 0, 0]], [3, 7, 6, 2, [0, 1, 0]], [0, 1, 5, 4, [0, -1, 0]]];
    for (const [a, b, c, d, nn] of F) { const b0 = acc.p.length / 3; for (const k of [a, b, c, d]) { acc.p.push(...V[k]); acc.n.push(...nn); acc.c.push(...col); acc.m.push(...mr); } acc.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); }
  };
  box(cx - 0.026, cx + 0.026, cy - 0.004, cy + 0.006, cz - 0.045, cz + 0.035);   // the base
  box(cx - 0.024, cx - 0.008, cy + 0.006, cy + 0.024, cz - 0.03, cz + 0.025);     // the jaws either side of the line
  box(cx + 0.008, cx + 0.024, cy + 0.006, cy + 0.024, cz - 0.03, cz + 0.025);
}

export function deckRopesMesh({ tier = 'full' } = {}) {
  const T = ROPE_TIER[tier] ?? ROPE_TIER.full, fenders = [], ropes = deckRopes({ tier, fenders });
  const acc = { p: [], n: [], c: [], m: [], i: [] }, shade = contactShade(ropes);
  let lengthM = 0;
  for (const rp of ropes) lengthM += tube(acc, rp, T.sides, { prior: shade });
  const extras = tier !== 'lite' ? 1 : 0;
  if (extras) { cleatInto(acc); for (const f of fenders) fenderInto(acc, f); }
  const nv = acc.p.length / 3;
  return {
    position: new Float32Array(acc.p), normal: new Float32Array(acc.n), color: new Float32Array(acc.c), mr: new Float32Array(acc.m),
    index: nv > 65535 ? new Uint32Array(acc.i) : new Uint16Array(acc.i), triangles: acc.i.length / 3, vertices: nv, lengthM, pieces: ropes.map((r) => r.name), ropes, extras, contact: contactDecalMesh(ropes),
  };
}

// --- the contact shade on the deck (round 2: "a baked contact shadow under every rope that touches a surface") -------------
// A soft dark band on the surface under each rope where it lies on it: CONTACT.halfW m either side of the rope's line, darkest
// under it (k), fading to nothing at the edge and as the rope lifts off (a crossing's upper strand casts less), drawn
// multiplied over the deck (render/boat.js 'boat-rope-contact'); bands overlap and darken where a heap is dense (its occlusion).
// The vertex colour carries 1 − darkness. → { position, normal, color, mr, index, triangles }
export const CONTACT = Object.freeze({ halfW: 0.026, k: 0.62, lift: 0.0012, fadeR: 3 });
export function contactDecalMesh(ropes, S = ROPE_SURF, C = CONTACT) {
  const acc = { p: [], n: [], c: [], m: [], i: [] }, AC = [-1, -0.5, -0.28, 0, 0.28, 0.5, 1], AK = [0, 0.3, 0.75, 1, 0.75, 0.3, 0], NC = AC.length;
  for (const rp of ropes) {
    const r = rp.d / 2, pts = rp.pts, n = pts.length;
    const kOf = (p) => { const h = S.deckY(p[0], p[2]); if (h == null) return [0, 0]; const gap = p[1] - r - h; return [gap < -0.02 ? 0 : C.k * Math.max(0, 1 - Math.max(0, gap) / (C.fadeR * r)), h]; };
    let prev = -1;
    for (let i = 0; i < n; i++) {
      const [k, h] = kOf(pts[i]);
      if (k <= 0) { prev = -1; continue; }
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[2] - a[2]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const w = C.halfW + r * 0.5, b0 = acc.p.length / 3;
      for (let j = 0; j < NC; j++) {
        acc.p.push(pts[i][0] - tz * w * AC[j], h + C.lift, pts[i][2] + tx * w * AC[j]); acc.n.push(0, 1, 0);
        const d = 1 - k * AK[j]; acc.c.push(d, d, d); acc.m.push(0, 1);
      }
      if (prev >= 0) for (let j = 0; j < NC - 1; j++) acc.i.push(prev + j, b0 + j, prev + j + 1, prev + j + 1, b0 + j, b0 + j + 1);
      prev = b0;
    }
  }
  const nv = acc.p.length / 3;
  return { position: new Float32Array(acc.p), normal: new Float32Array(acc.n), color: new Float32Array(acc.c), mr: new Float32Array(acc.m), index: nv > 65535 ? new Uint32Array(acc.i) : new Uint16Array(acc.i), triangles: acc.i.length / 3, vertices: nv };
}

// --- the mainsheet's tail: the live leg off the traveller car ------------------------------------------------------------
// The car (render/boat.js: x0 + travellerCarX on the crowned track) carries the mainsheet's lower block with its cam: the tail
// leaves the cam aft and down onto the cabin top, then lies in a loose pile on the sliding hatch (fixed). The leg from the cam to
// the pile's start is refilled when the car moves (a fixed count of rings: positions and normals only)
export const MAIN_TAIL = Object.freeze({ pileStart: Object.freeze([0.04, 0.90]), legN: 14, box: Object.freeze({ x: Object.freeze([-0.2, 0.18]), z: Object.freeze([0.93, 1.17]) }) });
function mainTailRopes(carX, tier) {
  const S = ROPE_SURF, r = ROPE_D.mainsheet / 2, T = ROPE_TIER[tier] ?? ROPE_TIER.full;
  const ty = (trackY(carX) ?? 1.62) + 0.075, tz = CK.traveller[2] + 0.06;   // the cam on the car's block, aft side
  const ps = MAIN_TAIL.pileStart;
  // the leg: off the cam, a short drooping run to the cabin top aft of the track (its crown; the car's x eased toward the pile)
  const leg = [];
  for (let i = 0; i < MAIN_TAIL.legN; i++) {
    const f = i / (MAIN_TAIL.legN - 1), x = carX + (ps[0] - carX) * f, z = tz + (ps[1] - tz) * f;
    const yTop = S.cabinTop(Math.abs(x)) + r, yLine = ty + (yTop - ty) * f, sagY = yLine - 0.05 * Math.sin(Math.PI * f) * (1 - f);
    leg.push([x, Math.max(yTop, sagY), z]);
  }
  const pile = dropPath(71, ps, Math.PI / 2, [(MAIN_TAIL.box.x[0] + MAIN_TAIL.box.x[1]) / 2, (MAIN_TAIL.box.z[0] + MAIN_TAIL.box.z[1]) / 2], [0.16, 0.1], tier === 'lite' ? 1.2 : 1.9, 4 * ROPE_D.mainsheet, { trailL: 0.04 }).slice(1).map(([x, z]) => on(x, z, r));
  return { leg, pile: spline(layPath(pile, r, []), T.step, T.bend) };
}
// a fixed-topology mesh: the leg's rings first (legN), then the pile's
export function mainTailLive(carX = 0, tier = 'full') {
  const T = ROPE_TIER[tier] ?? ROPE_TIER.full, { leg, pile } = mainTailRopes(carX, tier);
  const rope = { pts: [...leg, ...pile.slice(1)], d: ROPE_D.mainsheet, col: ROPE_COL.sheet, kind: ROPE_KIND.black };
  const acc = { p: [], n: [], c: [], m: [], i: [] };
  tube(acc, rope, T.sides, { prior: contactShade([rope]) });
  const nv = acc.p.length / 3;
  return { position: new Float32Array(acc.p), normal: new Float32Array(acc.n), color: new Float32Array(acc.c), mr: new Float32Array(acc.m), index: nv > 65535 ? new Uint32Array(acc.i) : new Uint16Array(acc.i), triangles: acc.i.length / 3, vertices: nv, carX, tier };
}
// refills the live mesh for a new car position (the same count of rings: the pile is fixed, so only the leg changes length)
export function refillMainTail(mesh, carX) {
  const m = mainTailLive(carX, mesh.tier);
  if (m.position.length !== mesh.position.length) return false;
  mesh.position.set(m.position); mesh.normal.set(m.normal); mesh.mr.set(m.mr); mesh.color.set(m.color); mesh.carX = carX;
  return true;
}
