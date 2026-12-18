// Sightseeing helicopters over the south lake: generic Robinson R44 Raven II tour helicopters out of Lake Tahoe
// Airport, flying the real tours' routes on a real-looking timetable. Pure: no GPU, no DOM, no Math.random, no wall clock.
//
// Real basis (fetched 2026-12-02): a South Lake Tahoe operator flies R44 Raven IIs (bubble windows) from the airport at 1901 Lisa
// Maloff Way, tours of 10-60 min: the Emerald Bay tour (Fallen Leaf Lake, Cascade Lake, Taylor Creek, Pope Beach, Emerald Bay),
// Circle the Lake (45 min), Zephyr Cove (the south shore, up the east shore into Nevada) and the sunset flight (airport, Emerald
// Bay circled, north up the west shore, back down the east shore past the Stateline casinos, 60 min). Sources:
// visitlaketahoe.com/things-to-do/tahoe-helicopters-2/, tahoe.com/south-lake-tahoe/tahoe-helicopter/things-do,
// sightseeing.com/packages/sunset-helicopter-flight. Positions: the places' latitude and longitude on the terrain's transverse
// Mercator (terrain/tahoe.json proj), the over-water legs bent toward the game's starts (reach first: cheat on where and when).
//
// Motion is never cheated: 110 kn cruise, 70 kn over the sights, ±1.2 m/s² speed changes; coordinated turns (bank =
// atan(v²κ/g), turns sized for 24°, never past 30°), nose down with speed and acceleration, climb ≤ 5 m/s, descent ≤ 4 m/s, a
// terrain-following profile (≥ 130 m over the water legs, ≥ 300 m over land), the main rotor at 408 rpm, the tail rotor at 2,550.
// Flights run on real seconds (the day clock runs 10-20 x; a tour flown on it would sprint); the day clock only gates departures.
//
//   const T = buildTracks({ groundAt })                     every route's track (sampled every TRACK_DT s)
//   const S = createHelicopters({ tracks, hour, seed, birth, sunsetHour, flyby })
//   S.post(dt, { hour, player, rate })                      the clock (rate: the day clock's game s per real s): flights, turnarounds, the day's gate; a clock cut or a move re-places
//   S.helis                                                  [{ id, flight (route id | null), tIn, pose: { x, y, z, heading, bank, pitch, v, rotor, tail, on } }]
//   S.lights(out, o, { sunElevDeg, eye })                   nav lights and the beacon as glow records (0 by day)
//   birthShift(...) / sightings(...)                        the first pass's timetable shift; the passes an observer sees (tests)
//   S.gliderPass({ x, z, y, headingDeg, facingDeg, speedMs, column, side }, groundAt) / S.glider(pose, groundAt) / S.pass   the glider's pass (GLIDER_PASS below)
//   S.encounter({ kind, distM, atS, side, aheadM }) / S.enc   an asked encounter with the glider (sim/heliEncounter.js): starts at her
//                                                            next live pose; with createHelicopters({ encounter }) it replaces her pass at Launch
// Frames: x east, z south, y up from the lake's surface (m); heading rad, 0 north, + clockwise; bank + right wing down.
import { GLOW_FLOATS, NAV_GLOW, navLevel, navSector } from './night.js';
import { createEncounter, encounterOpts } from './heliEncounter.js';

const KN = 0.514444, DEG = Math.PI / 180, G = 9.81;
export const TRACK_DT = 0.5;   // s between a track's samples

// the aircraft (Robinson R44 Raven II, public figures): metres, rpm, knots
export const R44 = Object.freeze({
  length: 11.66, rotorD: 10.06, tailRotorD: 1.47, height: 3.28, cabinW: 1.28, skidW: 2.18,
  rotorRpm: 408, tailRpm: 2550, blades: 2,
  cruiseKn: 110, sightKn: 70,
});
export const FLY = Object.freeze({
  accel: 1.2, decel: 1.2,         // m/s²
  bankDeg: 24, bankMaxDeg: 30,    // a turn's design bank, its cap
  climb: 5, descent: 4,           // m/s
  rollTau: 0.4, pitchTau: 1.4,    // s: the roll's last smoothing and the pitch's (both ways: the pilot leads)
  rollM: 45,                      // m: the roll-in's length scale (the curvature's Gaussian σ: ≈ 3 s to full bank at 70 kn)
  ds: 5,                          // m between path samples
  minV: 2,                        // m/s: the slowest the integrator steps (a hover's lift-off and set-down)
  look: 70,                       // m: the ground cleared on each side and ahead of the path
  sway: Object.freeze({ rollDeg: 0.5, pitchDeg: 0.35, yM: 0.3 }),
});

// --- places (world m from the terrain's origin, Fannette Island; the places' coordinates in the note beside each) ---
const A = [9104, 6663];   // Lake Tahoe Airport, 38.8939 N 119.9953 W (on the chart since its extent reached z 7,100)
const P = Object.freeze({
  keys: [7700, 1250],          // off the Tahoe Keys
  pope: [5400, 1150],          // off Pope Beach (38.9395 N 120.0386 W)
  baldwin: [3600, 900],        // off Baldwin Beach and Camp Richardson
  taylor: [4050, 2100],        // Taylor Creek (38.9354 N 120.0537 W)
  leafS: [4750, 5250], leafN: [4450, 3550],   // Fallen Leaf Lake's south and north ends (38.911 N 120.048 W the middle)
  cascade: [450, 1050],        // Cascade Lake (38.945 N 120.095 W)
  // round Emerald Bay (Fannette Island at 0, 0): the south side, the head under Eagle Falls and Vikingsholm, the north side
  bayS: [800, -120], baySW: [220, 330], headS: [-340, 260], headN: [-300, -140], bayN: [250, -400], bayNE: [950, -840],
  mouth: [1700, -1350],        // Emerald Bay's mouth
  rubicon: [950, -4900], westN: [150, -7500], northW: [-700, -9600], beyondW: [-1400, -13000],
  beyondE: [14600, -13500], northE: [13750, -9600], eastN: [13350, -7500],
  zephyr: [12700, -5650],      // off Zephyr Cove (39.005 N 119.948 W)
  eastS: [13050, -3000],
  stateline: [13120, -330],    // over the Stateline casinos' shore (38.960 N 119.940 W the towers)
  stateOff: [13150, -900],     // off Stateline
  lakeside: [12780, -820],     // off Lakeside Marina (its slip 12,897 E 553 N)
  skiRun: [11700, -1050],      // off Ski Run (the start pin 11,800 E 875 N)
  offSouth: [11500, -1750],    // out on the lake off Lakeside and Ski Run (a run across the view of a boat leaving the marina)
  skiRunN: [11350, -1330], skiRunS: [11950, -420], skiRunW: [11100, -380],   // the start's open-lake side and its shore side (≈ 400 m off it)
  commons: [10200, 0],         // off Lakeview Commons
  heavenly: [11400, 3600],     // over the town toward Heavenly's foot
  inland: [11000, 1500],
});
const w = (at, kn, agl, extra = {}) => Object.freeze({ at, kn, agl, ...extra });   // a waypoint: the leg FROM it flies kn at agl m over the ground
const orbit = (c, r, dir, kn, agl) => Object.freeze({ orbit: Object.freeze({ c, r, dir, turns: 1 }), kn, agl });   // dir +1 clockwise (seen from above)
const GAP = Object.freeze({ gap: true });   // the route leaves the map here (hidden) and comes back at the next point

// --- the routes (the operator's tours, trimmed to the mapped south half; dur: the tour's real length when part of it is off the map) ---
export const ROUTES = Object.freeze({
  // Emerald Bay tour (≈ 12 min): Fallen Leaf, Cascade Lake, a turn round the bay over Fannette, home along the shore past Taylor Creek and Pope Beach
  eb: Object.freeze({ name: 'Emerald Bay tour', pts: [w(A, 110, 300), w(P.leafS, 75, 220), w(P.leafN, 110, 280), w(P.cascade, 75, 200),
    w(P.headS, 65, 55), w(P.headN, 65, 50), w(P.bayN, 70, 50), w(P.bayNE, 80, 60), w(P.mouth, 90, 120), w(P.baldwin, 80, 110), w(P.pope, 80, 110), w(P.keys, 110, 300), w(A, 0, 0)] }),
  // Zephyr Cove tour: over the Stateline casinos, up the east shore into Nevada, back down it and west along the whole south shore
  zc: Object.freeze({ name: 'Zephyr Cove tour', pts: [w(A, 110, 300), w(P.heavenly, 110, 300), w(P.stateline, 85, 150), w(P.eastS, 110, 130), orbit(P.zephyr, 380, -1, 75, 110),
    w([12350, -3000], 110, 70), w(P.lakeside, 80, 50), w(P.offSouth, 75, 50), w(P.skiRunN, 80, 50), w(P.commons, 100, 70), w(P.keys, 110, 110), w(P.pope, 80, 110), w(P.baldwin, 80, 120),
    w(P.taylor, 110, 300), w(A, 0, 0)] }),
  // Circle the Lake (45 min): Pope Beach, round Emerald Bay (in by the mouth, west along the south side, round the head under the falls,
  // out along the north side), up the west shore off the map; back down the east shore past Zephyr Cove, the Stateline casinos,
  // Lakeside and Ski Run
  cl: Object.freeze({ name: 'Circle the Lake', dur: 2700, pts: [w(A, 110, 300), w(P.keys, 110, 140), w(P.pope, 100, 120), w(P.baldwin, 90, 110), w(P.mouth, 75, 70),
    w(P.bayNE, 70, 55), w(P.bayN, 65, 50), w(P.headN, 60, 55), w(P.headS, 65, 50), w(P.baySW, 70, 50), w(P.bayS, 80, 60), w(P.mouth, 110, 120),
    w(P.rubicon, 110, 70), w(P.westN, 110, 150), w(P.northW, 110, 220), w(P.beyondW, 110, 300), GAP,
    w(P.beyondE, 110, 300), w(P.northE, 110, 200), w(P.eastN, 110, 150), w(P.zephyr, 110, 110), w(P.eastS, 100, 90), w(P.stateOff, 80, 60), w(P.lakeside, 80, 50),
    w(P.skiRunS, 80, 50), w(P.skiRunW, 100, 70), w(P.inland, 110, 300), w(A, 0, 0)] }),
});
// the sunset flight flies the circle's route (the operator's own sunset route, clockwise), an hour long
export const SUNSET = Object.freeze({ route: 'ss', leadH: 0.5, durS: 3600 });
export const SS_ROUTE = Object.freeze({ ...ROUTES.cl, name: 'Sunset flight', dur: SUNSET.durS });
export const routeOf = (id) => (id === 'ss' ? SS_ROUTE : ROUTES[id]);

// the fleet: two helicopters; turnarounds compressed (the real boarding takes longer: cheat on when)
export const FLEET = Object.freeze([
  Object.freeze({ id: 'A', rotation: Object.freeze(['eb']), turnS: 300, sunset: true, livery: 0 }),
  Object.freeze({ id: 'B', rotation: Object.freeze(['zc', 'zc', 'cl']), turnS: 360, sunset: false, livery: 1 }),
]);
export const DAY = Object.freeze({ firstH: 9, sunsetH: 20.48 });   // the first departure; sunset on the map's day (4 July: 20:29 PDT)

// the helicopters' shown box: the old south half's chart (the chart now holds the whole lake, ground.js EXTENT; the circle tour's north
// stays hidden until the helicopter activity flies it)
export const MAP_BOX = Object.freeze({ x0: -2860, z0: -9600, x1: 14800, z1: 6280 });

// --- geometry ---
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len2 = (a) => Math.hypot(a[0], a[1]);
const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };

// a route's waypoints → pieces (split at the gaps), each a list of plain points { at, kn, agl } (orbits expanded to 12 points a turn)
function expand(route) {
  const pieces = [[]];
  let prev = null;
  for (const p of route.pts) {
    if (p.gap) { pieces.push([]); prev = null; continue; }
    const cur = pieces[pieces.length - 1];
    if (p.orbit) {
      const { c, r, dir, turns } = p.orbit, n = 12;
      const a0 = prev ? Math.atan2(prev[1] - c[1], prev[0] - c[0]) : 0;   // math angle from the centre toward where it comes from
      for (let i = 0; i <= n * turns; i++) { const a = a0 + dir * (i / n) * 2 * Math.PI; cur.push({ at: [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], kn: p.kn, agl: p.agl, orbitR: r }); }
      prev = cur[cur.length - 1].at;
      continue;
    }
    cur.push({ at: p.at, kn: p.kn, agl: p.agl });
    prev = p.at;
  }
  return pieces.filter((q) => q.length > 1);
}

// a piece's path: straight runs joined by circular fillets sized for the corner's speed; sampled every FLY.ds m →
// arrays of x, z, heading, curvature (+ right), the leg's target speed and clearance
function pathOf(pts) {
  const n = pts.length, segs = [];
  for (let i = 0; i < n - 1; i++) { const d = sub2(pts[i + 1].at, pts[i].at), L = len2(d); segs.push({ a: pts[i].at, d: [d[0] / L, d[1] / L], L, kn: pts[i].kn, agl: pts[i].agl }); }
  // each inner corner: its turn angle and fillet radius (the corner's speed at the design bank; shrunk to fit half of each run)
  const cut = new Array(n).fill(0), rad = new Array(n).fill(0), turn = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const s0 = segs[i - 1], s1 = segs[i];
    const th = Math.atan2(s0.d[0] * s1.d[1] - s0.d[1] * s1.d[0], s0.d[0] * s1.d[0] + s0.d[1] * s1.d[1]);   // + clockwise in x-east z-south
    turn[i] = th;
    if (Math.abs(th) < 1e-3) continue;
    const v = Math.max(1, Math.min(s0.kn || R44.sightKn, s1.kn || R44.sightKn)) * KN;
    let R = pts[i].orbitR ? pts[i].orbitR : (v * v) / (G * Math.tan(FLY.bankDeg * DEG));
    const t = Math.tan(Math.abs(th) / 2), lim = 0.5 * Math.min(s0.L, s1.L);
    if (R * t > lim) R = lim / t;
    rad[i] = R; cut[i] = R * t;
  }
  const xs = [], zs = [], hs = [], ks = [], vs = [], cs = [];
  const put = (x, z, h, k, seg) => { xs.push(x); zs.push(z); hs.push(h); ks.push(k); vs.push((seg.kn || 0) * KN); cs.push(seg.agl); };
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i], h = Math.atan2(s.d[0], -s.d[1]);
    const from = cut[i], to = s.L - cut[i + 1];
    for (let u = from; u < to; u += FLY.ds) put(s.a[0] + s.d[0] * u, s.a[1] + s.d[1] * u, h, 0, s);
    if (i + 1 < segs.length && rad[i + 1] > 0) {   // the fillet into the next run
      const R = rad[i + 1], th = turn[i + 1], sg = Math.sign(th), p0 = [s.a[0] + s.d[0] * to, s.a[1] + s.d[1] * to];
      const nrm = [-s.d[1] * sg, s.d[0] * sg];   // toward the turn's centre (right of the track for + turns)
      const c = [p0[0] + nrm[0] * R, p0[1] + nrm[1] * R], arc = R * Math.abs(th), m = Math.max(1, Math.ceil(arc / FLY.ds));
      const a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
      for (let j = 0; j < m; j++) { const a = a0 + sg * (j / m) * Math.abs(th); put(c[0] + R * Math.cos(a), c[1] + R * Math.sin(a), wrapPi(h + sg * (j / m) * Math.abs(th)), sg / R, { kn: Math.min(s.kn || R44.sightKn, segs[i + 1].kn || R44.sightKn), agl: Math.max(s.agl, segs[i + 1].agl) }); }
    }
  }
  const last = segs[segs.length - 1];
  put(last.a[0] + last.d[0] * last.L, last.a[1] + last.d[1] * last.L, Math.atan2(last.d[0], -last.d[1]), 0, { kn: pts[n - 1].kn, agl: pts[n - 1].agl });
  // the roll-in: a pilot rolls into a turn over a few seconds, so the track's curvature ramps (a clothoid's), never steps. The
  // heading (unwrapped) eased along the path (a Gaussian, σ = FLY.rollM), the track integrated again from it and its small drift
  // spread back along the piece (the ends stay where they were), the curvature read from the eased heading
  const m = xs.length, at = new Float64Array(m), hu = new Float64Array(m), sh = new Float64Array(m), sig = FLY.rollM, cut3 = 3 * sig;
  for (let i = 1; i < m; i++) at[i] = at[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  hu[0] = hs[0]; for (let i = 1; i < m; i++) hu[i] = hu[i - 1] + wrapPi(hs[i] - hs[i - 1]);
  for (let i = 0; i < m; i++) {
    let a = 0, wsum = 0;
    for (let j = i; j >= 0 && at[i] - at[j] <= cut3; j--) { const g = Math.exp(-0.5 * ((at[i] - at[j]) / sig) ** 2); a += hu[j] * g; wsum += g; }
    for (let j = i + 1; j < m && at[j] - at[i] <= cut3; j++) { const g = Math.exp(-0.5 * ((at[j] - at[i]) / sig) ** 2); a += hu[j] * g; wsum += g; }
    sh[i] = a / wsum;
  }
  const x0 = xs[0], z0 = xs.length && zs[0], xe = xs[m - 1], ze = zs[m - 1], nx = new Float64Array(m), nz = new Float64Array(m);
  nx[0] = x0; nz[0] = z0;
  for (let i = 1; i < m; i++) { const d = at[i] - at[i - 1], hm = (sh[i] + sh[i - 1]) / 2; nx[i] = nx[i - 1] + Math.sin(hm) * d; nz[i] = nz[i - 1] - Math.cos(hm) * d; }
  const ex = xe - nx[m - 1], ez = ze - nz[m - 1], L = at[m - 1] || 1;
  for (let i = 0; i < m; i++) { const u = at[i] / L; xs[i] = nx[i] + ex * u; zs[i] = nz[i] + ez * u; hs[i] = wrapPi(sh[i]); }
  for (let i = 0; i < m; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(m - 1, i + 1); ks[i] = (sh[i1] - sh[i0]) / Math.max(1e-3, at[i1] - at[i0]); }
  return { xs, zs, hs, ks, vs, cs };
}

// one piece's track: the speed profile (the turns' bank cap, the accel limits, from v0 to v1 at its ends), the altitude profile
// (terrain-following, climb- and descent-limited, from the ground at an airport end), then sampled in time every TRACK_DT
function pieceTrack(pts, { groundAt, startGround, endGround }) {
  const path = pathOf(pts), n = path.xs.length, ds = FLY.ds;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(path.ks[i]), vk = k > 0 ? Math.sqrt((G * Math.tan(FLY.bankMaxDeg * DEG)) / k) : Infinity;
    v[i] = Math.min(path.vs[i] || R44.cruiseKn * KN, vk);
  }
  if (startGround) v[0] = 0;
  if (endGround) v[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * FLY.decel * ds));
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * FLY.accel * ds));
  // time at each path sample
  const t = new Float64Array(n);
  for (let i = 1; i < n; i++) t[i] = t[i - 1] + ds / Math.max(FLY.minV, (v[i] + v[i - 1]) / 2);
  // the ground under and beside the path (the lake's surface: 0)
  const g = new Float64Array(n), y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const h = path.hs[i], fx = Math.sin(h), fz = -Math.cos(h), L = FLY.look;
    let m = 0;
    for (const [a, b] of [[0, 0], [L, 0], [-L, 0], [0, L], [0, 2 * L]]) { const q = groundAt(path.xs[i] + fx * b - fz * a, path.zs[i] + fz * b + fx * a); if (q > m) m = q; }
    g[i] = m; y[i] = m + path.cs[i];
  }
  // never below the clearance; climb ahead of rising ground (≤ climb), let down gently after it (≤ descent)
  for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - FLY.climb * (t[i + 1] - t[i]));
  for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - FLY.descent * (t[i] - t[i - 1]));
  // the airport's ends: lift-off and set-down on the pad, the climb and the let-down rate-limited from it
  const g0 = Math.max(0, groundAt(path.xs[0], path.zs[0])), g1 = Math.max(0, groundAt(path.xs[n - 1], path.zs[n - 1]));
  const T = t[n - 1];
  for (let i = 0; i < n; i++) {
    let cap = Infinity;
    if (startGround) cap = Math.min(cap, g0 + FLY.climb * t[i]);
    if (endGround) cap = Math.min(cap, g1 + FLY.descent * (T - t[i]));
    y[i] = Math.min(y[i], cap);
  }
  // a gentle smoothing (≈ 8 s), kept over the ground where it was before, and on the pad at the airport's ends
  const ys = Float64Array.from(y), win = Math.round(40 / ds);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0; for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) { s += y[j]; c++; }
    ys[i] = Math.max(s / c, Math.min(y[i], g[i] + 60));
    if (startGround) ys[i] = Math.min(ys[i], g0 + FLY.climb * t[i]);
    if (endGround) ys[i] = Math.min(ys[i], g1 + FLY.descent * (T - t[i]));
  }
  // resample in time
  const m = Math.floor(T / TRACK_DT) + 1, S = new Float32Array(m * TRACK_STRIDE);
  let j = 0;
  for (let k = 0; k < m; k++) {
    const tk = k * TRACK_DT;
    while (j < n - 2 && t[j + 1] < tk) j++;
    const u = Math.max(0, Math.min(1, (tk - t[j]) / Math.max(1e-6, t[j + 1] - t[j])));
    const o = k * TRACK_STRIDE, vv = v[j] + (v[j + 1] - v[j]) * u, kk = path.ks[j] + (path.ks[j + 1] - path.ks[j]) * u;
    S[o] = path.xs[j] + (path.xs[j + 1] - path.xs[j]) * u;
    S[o + 1] = ys[j] + (ys[j + 1] - ys[j]) * u;
    S[o + 2] = path.zs[j] + (path.zs[j + 1] - path.zs[j]) * u;
    S[o + 3] = path.hs[j] + wrapPi(path.hs[j + 1] - path.hs[j]) * u;
    S[o + 4] = Math.atan((vv * vv * kk) / G);   // the coordinated bank (eased below)
    S[o + 5] = vv;
    S[o + 6] = 1;                               // on the map (0: beyond it, hidden)
  }
  ease(S, m, 4, FLY.rollTau, FLY.bankMaxDeg * DEG);
  // the pitch: nose down with speed (≈ −1° slow, −5° at cruise) and with acceleration (the disc tilted to speed up)
  for (let k = 0; k < m; k++) {
    const o = k * TRACK_STRIDE, vv = S[o + 5], a = (S[Math.min(m - 1, k + 1) * TRACK_STRIDE + 5] - S[Math.max(0, k - 1) * TRACK_STRIDE + 5]) / (2 * TRACK_DT);
    S[o + 7] = -(1 + 4 * (vv / (R44.cruiseKn * KN)) ** 2) * DEG - Math.atan(a / G) * 0.5;
  }
  ease(S, m, 7, FLY.pitchTau, 12 * DEG);
  return { S, m, T: (m - 1) * TRACK_DT };
}
export const TRACK_STRIDE = 8;   // x, y, z, heading, bank, v, on, pitch
// a forward-and-back exponential ease of one channel (a turn's roll starts before the turn: the pilot leads it), clamped
function ease(S, m, ch, tau, cap) {
  const a = 1 - Math.exp(-TRACK_DT / tau);
  for (let k = 1; k < m; k++) { const o = k * TRACK_STRIDE + ch; S[o] = S[o - TRACK_STRIDE] + (S[o] - S[o - TRACK_STRIDE]) * a; }
  for (let k = m - 2; k >= 0; k--) { const o = k * TRACK_STRIDE + ch; S[o] = S[o + TRACK_STRIDE] + (S[o] - S[o + TRACK_STRIDE]) * a; }
  for (let k = 0; k < m; k++) { const o = k * TRACK_STRIDE + ch; S[o] = Math.max(-cap, Math.min(cap, S[o])); }
}

// a route's track: its pieces joined by the off-map gap (its length: the tour's real duration less the time on the map)
export function buildTrack(route, { groundAt = () => 0 } = {}) {
  const pieces = expand(route), parts = [];
  for (let i = 0; i < pieces.length; i++) {
    const q = pieces[i];
    parts.push(pieceTrack(q, { groundAt, startGround: i === 0 && q[0].at === A, endGround: i === pieces.length - 1 && q[q.length - 1].at === A }));
  }
  const onMap = parts.reduce((s, p) => s + p.T, 0);
  const gapS = parts.length > 1 ? Math.max(60, (route.dur ?? onMap) - onMap) / (parts.length - 1) : 0;
  const gN = Math.round(gapS / TRACK_DT), m = parts.reduce((s, p) => s + p.m, 0) + gN * (parts.length - 1), S = new Float32Array(m * TRACK_STRIDE);
  let k = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    S.set(p.S, k * TRACK_STRIDE); k += p.m;
    if (i < parts.length - 1) { for (let j = 0; j < gN && k < m; j++, k++) { S.set(p.S.subarray((p.m - 1) * TRACK_STRIDE, p.m * TRACK_STRIDE), k * TRACK_STRIDE); S[k * TRACK_STRIDE + 6] = 0; } }
  }
  const n = Math.min(m, k);
  return Object.freeze({ id: route.id ?? null, name: route.name, S: S.subarray(0, n * TRACK_STRIDE), n, dur: (n - 1) * TRACK_DT, onMapS: onMap, gapS });
}
export function buildTracks({ groundAt = () => 0 } = {}) {
  const out = {};
  for (const id of ['eb', 'zc', 'cl', 'ss']) out[id] = buildTrack({ ...routeOf(id), id }, { groundAt });
  return Object.freeze(out);
}

// a track's pose at t s into it (linear between samples, the heading the short way round); out reused
export function trackAt(tr, t, out = {}) {
  const f = Math.max(0, Math.min(tr.n - 1, t / TRACK_DT)), k = Math.min(tr.n - 2, Math.floor(f)), u = f - k, S = tr.S, o = k * TRACK_STRIDE, q = o + TRACK_STRIDE;
  out.x = S[o] + (S[q] - S[o]) * u; out.y = S[o + 1] + (S[q + 1] - S[o + 1]) * u; out.z = S[o + 2] + (S[q + 2] - S[o + 2]) * u;
  out.heading = wrapPi(S[o + 3] + wrapPi(S[q + 3] - S[o + 3]) * u);
  out.bank = S[o + 4] + (S[q + 4] - S[o + 4]) * u; out.v = S[o + 5] + (S[q + 5] - S[o + 5]) * u; out.pitch = S[o + 7] + (S[q + 7] - S[o + 7]) * u;
  out.on = S[o + 6] > 0.5 && S[q + 6] > 0.5;
  return out;
}

// --- the flyby (?heli=near): one pass by a point (the boat), the closest at passS, distM abeam, a gentle turn away after ---
export function flybyTrack({ x, z, headingDeg = 0, distM = 160, agl = 120, passS = 60, groundAt = () => 0 } = {}) {
  const h = headingDeg * DEG, fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;   // the boat's forward and starboard
  const v = R44.cruiseKn * 0.85 * KN, run = v * passS;
  // in from ahead and to starboard of the bow (the follow camera's view), the closest point ahead-left of the boat, then on and a turn away
  const dir = [-(rx * 0.8 + fx * 0.6), -(rz * 0.8 + fz * 0.6)], nrm = [-rx * 0.6 + fx * 0.8, -rz * 0.6 + fz * 0.8];
  const C = [x + nrm[0] * distM, z + nrm[1] * distM];
  const p0 = [C[0] - dir[0] * run, C[1] - dir[1] * run];
  const p2 = [C[0] + dir[0] * 1500, C[1] + dir[1] * 1500];
  const p3 = [p2[0] + dir[1] * 1200 + dir[0] * 900, p2[1] - dir[0] * 1200 + dir[1] * 900];
  const kn = v / KN;
  const route = { id: 'flyby', name: 'Flyby', pts: [w(p0, kn, agl), w(C, kn, agl), w(p2, kn, agl + 60), w(p3, kn, agl + 120), w([p3[0] + dir[1] * 3000, p3[1] - dir[0] * 3000], kn, agl + 150)] };
  return buildTrack(route, { groundAt });
}

// --- the glider's pass: one helicopter crosses the glider's chase view below her in her first half minute (cheat on when and where) ---
// At Launch (under the veil) the farthest helicopter 3 km or more away is put on a leg aimed at her predicted flight: on the launch
// column's circle (she starts on it), circling it the way the eagle there circles at the lake's 30° turn (26°/s), climbing 2 m/s.
// The leg is a slow orbit round that column the same way, 150 m out at 46 kn (a 20° bank), flown level, entered along its tangent,
// 80° of it flown before its key point and 60° after, then 1,500 m out along its tangent and home to the airport; it comes in from as far as
// it flies at 46 kn by then. The key point is 40° on round the column from her the first time her view toward it faces 25° on from
// the slope's facing (the lake) the way she turns, 18–32 s after Launch, so the crossing that follows spans the open water; 53 m
// below her height at Launch (110 m or more over the ground there). She turns 25°/s and the orbit 8°/s, so
// it crosses her chase view side-on from the inside of her turn to the outside, 170–190 m of slant from her camera: its 9 m body
// about 35 px on the 50° lens for 5–8 s, low in the frame with the lake behind it. The slant floor bounds the size: 150 m from her is
// 167 m or more from her camera, 42 px at most. The orbit is flown in the air, so it drifts with the wind at her as her circle and
// the column do. Until 2 s before the key point its pace is trimmed (34–60 kn) from her live circle so it is 40° on from her there,
// and its track eases sideways (at most 8 m/s) by as far as her live circle's centre lies off the predicted one. On the leg its height
// follows hers less 53 m (it climbs at most 5 m/s, only while the gap is over 53 m, and descends at most 4 m/s). The guard: when her
// closest approach in the next 6 s (her on her circle at her turn of the last 3 s, it on its own track, both carried by the air)
// would be under 150 m of slant, or it is within 160 m of her now, it turns away across its track, and descends too if the gap is
// under 53 m; within 300 m with a gap under 50 m it descends (never under 70 m over the
// ground); within 150 m with a gap under 50 m it turns away. A glider flying straight gets a straight leg crossing 160 m ahead of her.
// No pass north of the tours' shown box (no route is mapped there), out of the regular tour hours, or within 10 min of the last one.
export const GLIDER_PASS = Object.freeze({ keepM: 3000, closeS: [18, 32], arcM: 150, outM: 160, belowM: 53, groundM: 110, onM: 1500, kn: 46, phaseDeg: 40,
  arcDeg: Object.freeze([80, 60]), flatM: 400, viewDeg: 25, againS: 600,
  trim: Object.freeze([0.75, 1.3]), trimEndS: 2, trimAccel: 2.0, reaimMs: 8, predict: Object.freeze({ joinS: 1, turnDegS: 26, climbMs: 2, speedMs: 12 }),
  hold: Object.freeze({ guardM: 300, gapM: 50, turnM: 150, floorM: 50, slantM: 150, marginM: 10, lookS: 6, lookM: 70, awayMs: 14 }) });
// the leg through its key point c ([x, z], at y m over the lake), inM of flight before it: with centre ([x, z]) an orbit round it
// through c the way side turns (1 clockwise from above), entered along its tangent; without, a straight leg on course courseDeg;
// then on 1,500 m and home. groundAt(x, z) the ground's height
export function gliderPassTrack({ c, y, courseDeg, inM, centre = null, side = 1, groundAt = () => 0, K = GLIDER_PASS }) {
  const agl = Math.max(30, y - Math.max(0, groundAt(c[0], c[1]))), home = w(A, R44.cruiseKn, 300);
  const ahead = (q, b, d) => [q[0] + Math.sin(b) * d, q[1] - Math.cos(b) * d];   // d m from q on bearing b (rad)
  if (!centre) {
    const h = courseDeg * DEG;
    return buildTrack({ id: 'glider', name: 'Glider pass', pts: [w(ahead(c, h, -inM), K.kn, agl), w(c, K.kn, agl), w(ahead(c, h, K.onM), K.kn, agl), home] }, { groundAt });
  }
  const r = Math.hypot(c[0] - centre[0], c[1] - centre[1]), th = Math.atan2(c[0] - centre[0], -(c[1] - centre[1]));
  const [inDeg, onDeg] = K.arcDeg, n = Math.ceil((inDeg + onDeg) / 15), a0 = th - side * inDeg * DEG, span = (inDeg + onDeg) * DEG;
  const arc = Array.from({ length: n + 1 }, (_, i) => w(ahead(centre, a0 + side * (i / n) * span, r), K.kn, agl, { orbitR: r }));
  const t0 = a0 + side * Math.PI / 2, t1 = a0 + side * (span + Math.PI / 2);   // the orbit's course where it is entered and left
  const p0 = ahead(arc[0].at, t0, -Math.max(50, inM - r * inDeg * DEG)), p2 = ahead(arc[n].at, t1, K.onM);
  // the orbit is flown level at y (over the lake), as she circles in the air: a track that followed the ground under it would climb
  // and sink with every ridge on top of her climb; the legs in and out and the way home follow the ground
  const flatM = r + K.flatM, flat = (x, z) => (Math.hypot(x - centre[0], z - centre[1]) < flatM ? 0 : groundAt(x, z));
  const over = (q) => Math.max(30, y - Math.max(0, flat(q[0], q[1])));
  return buildTrack({ id: 'glider', name: 'Glider pass', pts: [w(p0, K.kn, over(p0)), ...arc.map((q) => ({ ...q, agl: y })), w(p2, K.kn, over(p2)), home] }, { groundAt: flat });
}

// --- the timetable ---
const h01 = (a, b) => { let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x5bd1e995, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// a helicopter's repeating day: its rotation's flights each followed by the turnaround
export function cycleOf(heli, tracks) {
  const legs = []; let t = 0;
  for (const id of heli.rotation) { legs.push({ id, t0: t, dur: tracks[id].dur }); t += tracks[id].dur + heli.turnS; }
  return { legs, period: t };
}
// where a cycle phase puts the helicopter: { k (rotation index), flying, tIn, groundLeft }
export function phaseState(heli, tracks, p) {
  const c = cycleOf(heli, tracks), q = ((p % c.period) + c.period) % c.period;
  for (let k = 0; k < c.legs.length; k++) {
    const L = c.legs[k];
    if (q < L.t0 + L.dur) return { k, flying: q >= L.t0, tIn: q - L.t0, groundLeft: q < L.t0 ? L.t0 - q : 0 };
    if (q < L.t0 + L.dur + heli.turnS) return { k: (k + 1) % c.legs.length, flying: false, tIn: 0, groundLeft: L.t0 + L.dur + heli.turnS - q };
  }
  return { k: 0, flying: false, tIn: 0, groundLeft: 0 };
}
// the day's gate: a regular departure from firstH until the sunset flight's slot; the sunset flight at or after it, once
export const regularOpen = (h, sunsetH = DAY.sunsetH) => h >= DAY.firstH && h < sunsetH - SUNSET.leadH;
// a regular tour leaves only if it lands by civil dusk on the day clock (rate: game s per real s; the live page's runs 6-20 x, so a
// long tour late in the day gives way to a short one); a frozen clock (a capture) gates on the hour alone
export const LAND_BY_H = 0.75;   // h after sunset
export const fitsDay = (h, durS, rate = 0, sunsetH = DAY.sunsetH, byH = sunsetH + LAND_BY_H) => regularOpen(h, sunsetH) && h + (durS * rate) / 3600 <= byH;
export const sunsetSlot = (h, sunsetH = DAY.sunsetH) => h >= sunsetH - SUNSET.leadH && h < sunsetH + 0.75;

// the pose at phase p of a cycle (null on the ground or off the map)
function poseAtPhase(heli, tracks, p, out) {
  const s = phaseState(heli, tracks, p);
  if (!s.flying) return null;
  const tr = tracks[heli.rotation[s.k]], q = trackAt(tr, s.tIn, out);
  return q.on && q.y > 15 ? q : null;
}

// The follow camera at a start (measured on the page, 2026-12-02): open water, the eye 2.8 m up behind the boat, pitched 4.4° down,
// a 45° vertical field on a 16:9 frame (the frame's top 18° over the horizon); a berth (the marina's slip) looks down at the dock,
// 14° down and 40° (its top 6° over the horizon). A helicopter is "in the frame" inside it less a margin; its size in pixels on a
// 720 px tall frame
export const VIEW = Object.freeze({
  open: Object.freeze({ pitchDeg: -4.4, vfovDeg: 45, aspect: 16 / 9, eyeY: 2.8, H: 720 }),
  // Surface chase at Ski Run, sampled after the menu handover.
  swim: Object.freeze({ pitchDeg: -7.2, vfovDeg: 55, aspect: 16 / 9, eyeY: 4.6, H: 720 }),
  berth: Object.freeze({ pitchDeg: -14, vfovDeg: 40, aspect: 16 / 9, eyeY: 4.1, H: 720 }),
});
// sailSide: the sails' side of the frame (+1 right of the mast: the wind over the port side; −1 left; 0 none): the mainsail and
// the jib fill the frame's middle from the mast toward that side (SAIL_DEG), so a helicopter behind them is not seen
export const SAIL_DEG = Object.freeze([-3, 19]);
// Sail's two dials (the compass and the wind dial) sit in the frame's top corners: beyond HUD_DEG from the middle and above the horizon
export const HUD_DEG = 26;
export function inFrame(p, eye, headingDeg, V = VIEW.open, marginDeg = 3, sailSide = 0) {
  const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz), dy = p.y - V.eyeY, slant = Math.hypot(d, dy);
  const azS = wrapPi(Math.atan2(dx, -dz) - headingDeg * DEG) / DEG, az = Math.abs(azS), el = Math.atan2(dy, d) / DEG;
  const behindSail = sailSide !== 0 && azS * sailSide >= SAIL_DEG[0] && azS * sailSide <= SAIL_DEG[1] && el > -1;
  const half = Math.atan(Math.tan(V.vfovDeg / 2 * DEG) * V.aspect) / DEG;
  // its size: the length seen side-on, foreshortened toward the rotor disc's width head-on or tail-on (heading: rad, when given)
  const side = p.heading == null ? 1 : Math.abs(Math.sin(p.heading - Math.atan2(dx, -dz)));
  const px = (V.H / 2) / Math.tan(V.vfovDeg / 2 * DEG) * (R44.length / slant) * (0.35 + 0.65 * side);
  const behindHud = az > HUD_DEG && el > 1.5;
  const on = !behindSail && !behindHud && az <= half - marginDeg && el <= V.pitchDeg + V.vfovDeg / 2 - marginDeg && el >= V.pitchDeg - V.vfovDeg / 2 + marginDeg;
  return { on, px, az: azS, el, d, slant, behindSail, behindHud };
}

// The first pass (cheat on when): a phase of one helicopter's cycle such that, for a player who touches nothing (the boat sailing
// her start heading at 1.4 m/s: between lying still and her first reach, the follow camera behind her), a helicopter flies into the camera's frame between minS and
// maxS from now and stays in it, big enough to read (≥ minPx), for as long as the routes allow; it starts at least farM off (it
// comes in from the distance, never pops). The seed picks among the best few. Without such a phase: the nearest pass.
// → { heli (index), phase, t (s to the first readable frame), frameS (s readable in the frame), px (the biggest), d, slant (closest) } | null
export const BIRTH_PASS = Object.freeze({ minS: 15, maxS: 100, spanS: 150, berthMinS: 55, berthMaxS: 150, hearM: 600, lookYawDeg: 75, lookPitchDeg: 36, besideM: 170, lookM: 260, farM: 1500, minPx: 16, minFrameS: 4, speeds: Object.freeze([1.4]), stepS: 4, probeS: 1, keep: 0.85, nearM: 450 });
// in play (a retry on a live page): a coarser search, a quarter of the work
export const PLAY_PASS = Object.freeze({ ...BIRTH_PASS, stepS: 8, probeS: 2 });
export function birthShift({ x, z, headingDeg = 0, swimming = false, berth = false, sailSide = 0, speed = null }, { tracks, hour = 15, seed = 1, sunsetH = DAY.sunsetH, fleet = FLEET, K = BIRTH_PASS, only = null, frameOnly = false } = {}) {
  if (!regularOpen(hour, sunsetH)) return null;
  // a berth: the harbour pilot motors her out of the basin first (≈ 50 s, the camera down at the dock); the pass is timed for the
  // open-water view after it, toward the lake (headingDeg: the open lake's bearing)
  if (berth) K = { ...K, minS: K.berthMinS, maxS: K.berthMaxS, spanS: K.berthMaxS + 40 };
  const V = swimming ? VIEW.swim : VIEW.open, h = headingDeg * DEG, sx = Math.sin(h), sz = -Math.cos(h), q = {};
  const cands = [], near = [];
  fleet.forEach((heli, hi) => {
    if (only && !only.includes(hi)) return;
    const { period } = cycleOf(heli, tracks);
    for (let p = 0; p < period; p += K.stepS) {
      const p0 = poseAtPhase(heli, tracks, p, q);
      if (!p0 || Math.hypot(p0.x - x, p0.z - z) < K.farM) continue;
      let frameS = Infinity, first = 0, px = Infinity, dmin = 0, slant = 0, ok = true;
      for (const u of (Number.isFinite(speed) && !berth ? [Math.min(6, speed)] : K.speeds)) {
        let fs = 0, f0 = -1, pk = 0, dm = Infinity, sl = 0, tm = 0, heard = 0, look = false;
        for (let t = K.probeS; t <= K.spanS; t += K.probeS) {
          const r = poseAtPhase(heli, tracks, p + t, q);
          if (!r) break;
          const eye = { x: x + sx * u * t, z: z + sz * u * t }, v = inFrame(r, eye, headingDeg, V, 3, sailSide);
          if (v.d < dm) { dm = v.d; sl = v.slant; tm = t; }
          if (v.on && v.px >= K.minPx) { fs += K.probeS; if (f0 < 0) f0 = t; pk = Math.max(pk, v.px); }
          // the look up (sim/heliGlance.js): where it is when its sound first carries; a head turns that way within its reach
          if (!look && t >= K.minS && v.slant <= K.hearM && Math.abs(v.az) <= K.lookYawDeg && v.el >= 1 && v.el <= K.lookPitchDeg) { look = true; heard = t; }
        }
        if (f0 < K.minS || f0 > K.maxS || fs < K.minFrameS) {
          ok = false;
          if (dm <= K.nearM && tm <= K.maxS + 10 && (look ? heard <= K.maxS : tm >= K.minS + 10)) near.push({ heli: hi, phase: p, t: heard, frameS: 0, px: 0, d: Math.round(dm), slant: Math.round(sl), look });
          break;
        }
        frameS = Math.min(frameS, fs); first = Math.max(first, f0); px = Math.min(px, pk); dmin = Math.max(dmin, dm); slant = Math.max(slant, sl);
      }
      if (ok) cands.push({ heli: hi, phase: p, t: first, frameS, px: Math.round(px), d: Math.round(dmin), slant: Math.round(slant), score: frameS + 0.25 * px - 0.06 * first });
    }
  });
  // none in the frame: a close pass the player hears and turns to look at (the glance), passing beside (not overhead) at ≈ 250 m
  if (!cands.length) {
    const L1 = near.filter((c) => c.look && c.d >= K.besideM), L = L1.length ? L1 : near.filter((c) => c.look);   // beside, side-on (head-on it is a dot)
    const pool0 = L.length ? L : frameOnly ? [] : near;
    if (!pool0.length) return null;
    const b = Math.min(...pool0.map((c) => Math.abs(c.d - K.lookM))); const pool = pool0.filter((c) => Math.abs(c.d - K.lookM) <= b + 60);
    return pool[Math.floor(h01(seed, 7272) * pool.length)];
  }
  // Schedule an existing tour early if the player can still read it.
  // Don't trade a long, clear view for a tiny, momentary crossing.
  const best = Math.max(...cands.map(c => c.score));
  const clear = cands.filter(c => c.score >= best * K.keep);
  const opening = clear.filter(c => c.t <= 52 && c.px >= 20);
  const pool = opening.length ? opening : clear;
  const c = pool[Math.min(pool.length - 1, Math.floor(h01(seed, 7272) * pool.length))];
  delete c.score;
  return c;
}

// --- the fleet's clock ---
export function createHelicopters({ tracks, hour = 15, seed = 1, birth = null, sunsetH = DAY.sunsetH, fleet = FLEET, flyby = null, encounter = null } = {}) {
  const helis = fleet.map((f, i) => ({ id: f.id, def: f, i, flight: null, k: 0, tIn: 0, groundLeft: 0, sunsetDone: false,
    pose: { x: 0, y: 0, z: 0, heading: 0, bank: 0, pitch: 0, v: 0, rotor: 0, tail: 0, on: false, beacon: 0 } }));
  const stats = { shifts: 0, shift: null, departures: 0, sunset: false, cuts: 0 };
  let t = 0, lastHour = hour, lastPlayer = null;
  const q = {};
  let gp = null, lastPassT = -Infinity, gl = null, gAt = () => 0;   // the glider's pass; her live pose (null while no glider flies); the ground
  // the asked encounter: armed (its options, waiting for her next live pose), then flying ({ E, heli, opts })
  let encArm = null, enc = null;
  const encPose = {};
  // place every helicopter for the hour: the seeded phase, the first pass's shift (birth: the player's start), the sunset flight
  // keepM: a helicopter flying within keepM of the player now is left as it is (a re-place in play never moves one in sight)
  function place(h, at = null, { keepM = 0, frameOnly = false } = {}) {
    lastHour = h; if (at) lastPlayer = { x: at.x, z: at.z };
    const kept = keepM > 0 && at ? helis.filter((H) => H.flight && Math.hypot(H.pose.x - at.x, H.pose.z - at.z) < keepM).map((H) => H.i) : [];
    const pass = at ? birthShift(at, { tracks, hour: h, seed: seed + stats.shifts, sunsetH, fleet, frameOnly, K: frameOnly ? PLAY_PASS : BIRTH_PASS, only: fleet.map((_, i) => i).filter((i) => !kept.includes(i)) }) : null;
    if (frameOnly && !pass) return false;   // nothing to show in the frame from here: the timetable stands
    stats.shift = pass ? { heli: fleet[pass.heli].id, t: pass.t, frameS: pass.frameS, px: pass.px, d: pass.d, slant: pass.slant } : null;
    if (pass) stats.shifts++;
    for (const H of helis) {
      if (kept.includes(H.i) || (gp && gp.heli === H.i && gp.phase !== 'done') || H.flight === 'enc') continue;   // the glider's pass, an encounter fly on
      if (keepM > 0 && !(pass && pass.heli === H.i)) continue;   // in play only the shifted helicopter is re-timed
      H.flight = null; H.tIn = 0; H.groundLeft = 0; H.sunsetDone = false;
      if (H.def.sunset && h >= sunsetH - SUNSET.leadH) {   // the sunset flight in the air (its take-off hour on the day clock), or done
        const tin = (h - (sunsetH - SUNSET.leadH)) * 3600;
        if (tin < tracks.ss.dur) { H.flight = 'ss'; H.tIn = tin; } else H.sunsetDone = true;
        continue;
      }
      if (!regularOpen(h, sunsetH)) continue;
      const p = pass && pass.heli === H.i ? pass.phase : h01(seed, 911 + H.i * 31) * cycleOf(H.def, tracks).period;
      const s = phaseState(H.def, tracks, p);
      H.k = s.k; H.groundLeft = s.groundLeft;
      if (s.flying) { H.flight = H.def.rotation[s.k]; H.tIn = s.tIn; }
    }
    return true;
  }
  if (flyby) { helis.length = 1; Object.assign(helis[0], { flight: 'flyby', tIn: flyby.t0 ?? 0 }); }
  else place(hour, birth);
  const trackOf = (H) => (H.flight === 'flyby' ? flyby.track : H.flight === 'glider' ? gp.track : tracks[H.flight]);
  // the pass's aim at Launch from her predicted flight (GLIDER_PASS): the key point, its moment, its height, the orbit's centre (or
  // the straight leg's course)
  function aimPass(P, K = GLIDER_PASS) {
    const Pr = K.predict, turn = P.column ? P.side * Pr.turnDegS : 0, V = P.speedMs ?? Pr.speedMs, sg = Math.sign(turn) || 1;
    const R = turn ? (V / (Math.abs(turn) * DEG)) : 0;   // her predicted circle's radius
    let best = null;
    for (let s = K.closeS[0]; s <= K.closeS[1]; s += 0.5) {
      if (!turn) { best = { dtC: s, hd: P.headingDeg }; break; }
      // her place round the column (the bearing from it) and the orbit's key point phaseDeg on from it; her view toward that point
      const hd = P.headingDeg + turn * Math.max(0, s - Pr.joinS), th = (hd - sg * 90) * DEG, tc = th + sg * K.phaseDeg * DEG;
      const hx = P.column.x + Math.sin(th) * R, hz = P.column.z - Math.cos(th) * R;
      const view = Math.atan2(P.column.x + Math.sin(tc) * K.arcM - hx, -(P.column.z - Math.cos(tc) * K.arcM - hz));
      const off = Math.abs(wrapPi(view - (P.facingDeg + sg * K.viewDeg) * DEG));
      if (!best || off < best.off) best = { dtC: s, hd, off, tc };
    }
    const yHer = P.y + Pr.climbMs * best.dtC, h0 = P.headingDeg * DEG;   // her height at the key point (the leg starts under her height now)
    const base = turn ? [P.column.x, P.column.z] : [P.x + Math.sin(h0) * V * best.dtC, P.z - Math.cos(h0) * V * best.dtC];
    const line = turn ? best.tc : best.hd * DEG, out0 = turn ? K.arcM : K.outM;
    for (let out = out0; out <= out0 + 60; out += 20) {
      const c = [base[0] + Math.sin(line) * out, base[1] - Math.cos(line) * out];
      const y = Math.max(P.y - K.belowM, Math.max(0, gAt(c[0], c[1])) + K.groundM);
      if (Math.min(P.y, yHer) - y < K.hold.floorM) continue;
      return { c, y, courseDeg: line / DEG + sg * 90, dtC: best.dtC, centre: turn ? base : null, side: sg };
    }
    return null;
  }
  // at Launch: { heli, closeS } or null. at: { x, z, y, headingDeg, facingDeg, speedMs, column: { x, z } | null, side: 1 | −1 };
  // groundAt: the ground's height (the leg's clearance)
  function gliderPass(at, groundAt = null) {
    const K = GLIDER_PASS, { x, z } = at;
    if (groundAt) gAt = groundAt;
    if (encounter) { encArm = encounterOpts(encounter); return { heli: null, closeS: encArm.atS, kind: encArm.kind }; }   // the asked encounter instead, from her first flown pose
    if (flyby || z < MAP_BOX.z0 || !regularOpen(lastHour, sunsetH) || t - lastPassT < K.againS) return null;
    let pick = null, far = 0;
    for (const H of helis) {
      if (H.flight === 'ss') continue;
      const d = H.pose.on ? Math.hypot(H.pose.x - x, H.pose.z - z) : Math.hypot(A[0] - x, A[1] - z);
      if (d >= K.keepM && d > far) { far = d; pick = H; }
    }
    const aim = pick ? aimPass({ facingDeg: 0, headingDeg: 0, side: 1, ...at }) : null;
    if (!aim) return null;
    const track = gliderPassTrack({ c: aim.c, y: aim.y, courseDeg: aim.courseDeg, inM: K.kn * KN * aim.dtC, centre: aim.centre, side: aim.side, groundAt: gAt });
    let tC = 0, best = Infinity;
    for (let k = 0; k < track.n; k++) { const o = k * TRACK_STRIDE, d = Math.hypot(track.S[o] - aim.c[0], track.S[o + 2] - aim.c[1]); if (d < best) { best = d; tC = k * TRACK_DT; } }
    gp = { heli: pick.i, id: pick.id, t0: t, phase: 'leg', track, tC, rate: 1, c: aim.c, y: aim.y, closeAt: t + aim.dtC, col: at.column ? [at.column.x, at.column.z] : null,
      oy: at.y - K.belowM - track.S[1], ox: 0, oz: 0, turn: null, minSlant: Infinity, minGap: Infinity };   // on its leg at once her height less 53 m (the track follows the ground under it)
    pick.flight = 'glider'; pick.tIn = 0;
    lastPassT = t;
    return { heli: pick.id, closeS: aim.dtC };
  }
  // the live timing: while she circles, until 2 s before the key point, the leg's pace is trimmed (34–60 kn about its 46, at most
  // ±2 m/s²) so the helicopter reaches it as she is 40° behind it round her live circle (her heading turned on by her turn rate: the
  // bearing from her circle's centre to the key point her heading less 50°, the way she turns)
  function passRate(dt, K = GLIDER_PASS) {
    const g = gl, turn = g?.turnDegS ?? 0;
    if (!g || Math.abs(turn) <= 10) return gp.rate;
    const H = helis[gp.heli], left = gp.tC - H.tIn;
    if (left > K.trimEndS) {
      const V = Math.max(1, Math.hypot(g.vx - (g.wx ?? 0), g.vz - (g.wz ?? 0)));   // her airspeed: her circle is flown in the air
      const R = V / (Math.abs(turn) * DEG), inward = g.headingDeg * DEG + Math.sign(turn) * Math.PI / 2;
      const cx = g.x + Math.sin(inward) * R, cz = g.z - Math.cos(inward) * R;
      let best = gp.rate, err = Infinity;
      for (let r = K.trim[0]; r <= K.trim[1] + 1e-9; r += 0.01) {
        const tau = left / r, hd = (g.headingDeg + turn * tau - Math.sign(turn) * (90 - K.phaseDeg)) * DEG;
        const b = Math.atan2(gp.c[0] + gp.ox - cx, -(gp.c[1] + gp.oz - cz));   // (her circle and the orbit drift alike)
        const e = Math.abs(wrapPi(hd - b)) + 0.05 * Math.abs(r - 1);
        if (e < err) { err = e; best = r; }
      }
      const step = (K.trimAccel / (K.kn * KN)) * dt;
      gp.rate += Math.max(-step, Math.min(step, best - gp.rate));
    }
    return gp.rate;
  }
  // her place tau s on ([x, y, z]): round her live circle in the air (her airspeed and her turn rate over the last 3 s: a pilot
  // centring a thermal eases and tightens the bank, the circle holds; the centre carried by the wind at her), or straight on at her
  // ground velocity
  const ahead = {}, herP = [0, 0, 0];
  function herAt(g, turnDegS, tau, out) {
    const turn = turnDegS * DEG, wx = g.wx ?? 0, wz = g.wz ?? 0, Va = Math.hypot((g.vx ?? 0) - wx, (g.vz ?? 0) - wz);
    out[1] = g.y + (g.vy ?? 0) * tau;
    if (Math.abs(turn) < 0.05 || Va < 1) { out[0] = g.x + (g.vx ?? 0) * tau; out[2] = g.z + (g.vz ?? 0) * tau; return out; }
    const R = Va / Math.abs(turn), h = g.headingDeg * DEG, sg = Math.sign(turn), b = h + turn * tau - sg * Math.PI / 2;   // (b: the bearing from the centre to her)
    out[0] = g.x + Math.sin(h + sg * Math.PI / 2) * R + wx * tau + Math.sin(b) * R;
    out[2] = g.z - Math.cos(h + sg * Math.PI / 2) * R + wz * tau - Math.cos(b) * R;
    return out;
  }
  // the hold, the timing and the guard: offsets on the built track, from her live pose
  function holdPass(H, dt, K = GLIDER_PASS) {
    const P = H.pose, g = gl, Hd = K.hold;
    if (!g || !P.on) return;
    if (gp.col) { gp.ox += (g.wx ?? 0) * dt; gp.oz += (g.wz ?? 0) * dt; }   // the orbit is flown in the air, so it drifts with it as her circle and the column do
    const trackY = P.y, want = g.y - K.belowM - trackY, gap = g.y - (trackY + gp.oy);
    const dH = Math.hypot(g.x - (P.x + gp.ox), g.z - (P.z + gp.oz));
    // see and avoid, ahead: the closest approach within lookS, her on her live circle (or straight on) and it on its own track at its
    // pace, both carried by the air as they are
    gp.turn = gp.turn == null ? (g.turnDegS ?? 0) : gp.turn + ((g.turnDegS ?? 0) - gp.turn) * (1 - Math.exp(-dt / 3));
    let soonS = Infinity;
    for (let k = 1; k <= 12; k++) {
      const tau = (k / 12) * Hd.lookS, me = trackAt(gp.track, H.tIn + tau * gp.rate, ahead), her = herAt(g, gp.turn, tau, herP), drift = gp.col ? tau : 0;
      soonS = Math.min(soonS, Math.hypot(me.x + gp.ox + (g.wx ?? 0) * drift - her[0], me.y + gp.oy - her[1], me.z + gp.oz + (g.wz ?? 0) * drift - her[2]));
    }
    const now = Math.hypot(P.x + gp.ox - g.x, trackY + gp.oy - g.y, P.z + gp.oz - g.z);   // and now: within 10 m of the floor
    const soon = soonS < Hd.slantM || now < Hd.slantM + Hd.marginM;
    let rate = Math.max(-FLY.descent, Math.min(gap > K.belowM ? FLY.climb : 0, (want - gp.oy) / FLY.pitchTau));
    if ((dH < Hd.guardM && gap < Hd.gapM) || (soon && gap < K.belowM)) rate = -FLY.descent;   // down (a closing glider with the gap held: away, below)
    gp.oy += rate * dt;
    const floor = Math.max(0, gAt(P.x + gp.ox, P.z + gp.oz)) + Hd.lookM - trackY;
    if (gp.oy < floor) gp.oy = floor;
    if ((dH < Hd.turnM && g.y - (trackY + gp.oy) < Hd.floorM) || soon) {   // close, or soon: away from her across its track
      const ax = (P.x + gp.ox - g.x) / Math.max(dH, 1), az = (P.z + gp.oz - g.z) / Math.max(dH, 1);
      gp.ox += ax * Hd.awayMs * dt; gp.oz += az * Hd.awayMs * dt;
    } else if (gp.col && Math.abs(g.turnDegS ?? 0) > 10 && gp.tC - H.tIn > K.trimEndS) {
      // the re-aim: her live circle's centre off the one predicted moves the closest point as far, the track easing sideways
      const V = Math.max(1, Math.hypot(g.vx - (g.wx ?? 0), g.vz - (g.wz ?? 0))), turn = g.turnDegS, R = V / (Math.abs(turn) * DEG), inward = g.headingDeg * DEG + Math.sign(turn) * Math.PI / 2;
      const ex = g.x + Math.sin(inward) * R - gp.col[0] - gp.ox, ez = g.z - Math.cos(inward) * R - gp.col[1] - gp.oz, e = Math.hypot(ex, ez), st = K.reaimMs * dt;
      if (e > 1e-6) { const k = Math.min(1, st / e); gp.ox += ex * k; gp.oz += ez * k; }
    }
    P.x += gp.ox; P.y += gp.oy; P.z += gp.oz;
    const slant = Math.hypot(g.x - P.x, g.y - P.y, g.z - P.z);
    gp.minSlant = Math.min(gp.minSlant, slant); gp.minGap = Math.min(gp.minGap, g.y - P.y);
  }
  // the encounter: the helicopter farthest from her that is not flying a tour now (else the farthest), on its pass
  function startEncounter(o, g) {
    let pick = null, best = -Infinity;
    for (const H of helis) {
      if (H.flight === 'enc') continue;
      const d = (H.flight ? 0 : 1e6) + (H.pose.on ? Math.hypot(H.pose.x - g.x, H.pose.z - g.z) : 0);
      if (d > best) { best = d; pick = H; }
    }
    if (!pick) return null;
    if (gp && gp.heli === pick.i) gp.phase = 'done';
    enc = { E: createEncounter(o, { groundAt: (x, z) => gAt(x, z) }).start(g), heli: pick.i, opts: o };
    pick.flight = 'enc'; pick.tIn = 0;
    return enc;
  }
  function step(H, dt, h, rate) {
    if (H.flight === 'enc') {
      H.tIn += dt;
      if (!enc || enc.heli !== H.i) { H.flight = null; H.groundLeft = H.def.turnS; return; }
      enc.E.step(dt, gl, encPose);
      if (enc.E.done) { enc.done = true; H.flight = null; H.tIn = 0; H.groundLeft = H.def.turnS; }
      return;
    }
    if (H.flight) {
      H.tIn += dt * (H.flight === 'glider' ? passRate(dt) : 1);
      const tr = trackOf(H);
      if (H.tIn >= tr.dur) {
        if (H.flight === 'flyby') { H.tIn = tr.dur; return; }
        if (H.flight === 'glider') { gp.phase = 'done'; H.flight = null; H.tIn = 0; H.groundLeft = H.def.turnS; return; }
        if (H.flight === 'ss') H.sunsetDone = true; else H.k = (H.k + 1) % H.def.rotation.length;
        H.flight = null; H.tIn = 0; H.groundLeft = H.def.turnS;
      }
      return;
    }
    H.groundLeft = Math.max(0, H.groundLeft - dt);
    if (H.groundLeft > 0) return;
    if (H.def.sunset && !H.sunsetDone && sunsetSlot(h, sunsetH)) { H.flight = 'ss'; H.tIn = 0; stats.departures++; stats.sunset = true; return; }
    if (regularOpen(h, sunsetH)) {   // the rotation's next tour that lands by dusk (a long one late in the day gives way to a short one)
      const R = H.def.rotation;
      // the sunset helicopter is back on the pad, turned round, by its take-off (a few minutes' grace)
      const byH = H.def.sunset ? sunsetH - SUNSET.leadH + 0.1 - (H.def.turnS * rate) / 3600 : sunsetH + LAND_BY_H;
      for (let j = 0; j < R.length; j++) { const k = (H.k + j) % R.length; if (fitsDay(h, tracks[R[k]].dur, rate, sunsetH, byH)) { H.k = k; H.flight = R[k]; H.tIn = 0; stats.departures++; break; } }
    }
    if (h < DAY.firstH) H.sunsetDone = false;   // a new day
  }
  function pose(H) {
    const P0 = H.pose;
    if (!H.flight) { P0.on = false; return; }
    if (H.flight === 'enc') {   // flown by the encounter (its own motion: no sway on top)
      if (!enc?.E || encPose.x == null) { P0.on = false; return; }
      P0.x = encPose.x; P0.y = encPose.y; P0.z = encPose.z; P0.heading = encPose.heading; P0.bank = encPose.bank; P0.pitch = encPose.pitch; P0.v = encPose.v;
      P0.vx = encPose.vx; P0.vy = encPose.vy; P0.vz = encPose.vz; P0.on = true;
      return;
    }
    trackAt(trackOf(H), H.tIn, q);
    // the slight sway of a hand-flown helicopter (seeded, a few slow sines; nothing cheated in the path)
    const s = seed * 1.7 + H.i * 5.3, T = H.tIn, W = FLY.sway;
    P0.x = q.x; P0.z = q.z; P0.heading = q.heading; P0.v = q.v;
    P0.y = q.y + W.yM * (Math.sin(T * 0.83 + s) * 0.6 + Math.sin(T * 0.37 + 2 * s) * 0.4);
    P0.bank = q.bank + W.rollDeg * DEG * (Math.sin(T * 0.61 + s) * 0.6 + Math.sin(T * 1.37 + 3 * s) * 0.4);
    P0.pitch = q.pitch + W.pitchDeg * DEG * (Math.sin(T * 0.53 + 4 * s) * 0.7 + Math.sin(T * 1.19 + s) * 0.3);
    P0.on = q.on;
  }
  function post(dt, { hour: h = lastHour, player = null, rate = 0 } = {}) {
    if (!(dt > 0)) return;
    t += dt;
    // a clock cut (the time menu: a jump of the hour beyond the day clock's run) or a move (the boat jumps > 1 km): re-placed,
    // the first pass shifted again to the player's new start
    const cut = Math.abs(h - lastHour) > Math.max(0.25, dt * 60 / 3600);
    const moved = player && lastPlayer && Math.hypot(player.x - lastPlayer.x, player.z - lastPlayer.z) > 1000;
    if (!flyby && (cut || moved)) { stats.cuts++; place(h, player ? { x: player.x, z: player.z, headingDeg: (player.heading ?? 0) / DEG } : null); }
    lastHour = h; if (player) lastPlayer = { x: player.x, z: player.z };
    if (encArm && gl) { const o = encArm; encArm = null; if (startEncounter(o, gl)) enc.E.step(0, gl, encPose); }
    for (const H of helis) {
      step(H, dt, h, rate);
      pose(H);
      if (H.flight === 'glider') holdPass(H, dt);
      H.pose.rotor = (H.pose.rotor + R44.rotorRpm / 60 * 2 * Math.PI * dt) % (2 * Math.PI);
      H.pose.tail = (H.pose.tail + R44.tailRpm / 60 * 2 * Math.PI * dt) % (2 * Math.PI);
      H.pose.beacon = ((t + H.i * 0.43) % 1.0) < 0.12 ? 1 : 0;   // the red anti-collision beacon: a flash a second
    }
  }
  for (const H of helis) pose(H);
  // nav lights (position lights: red port, green starboard, white tail; the red beacon on the tailcone; the nose light), her frame:
  // m forward, m up from the skids, m to starboard
  const LENS = Object.freeze([
    { at: [-0.2, 0.62, -0.44], c: [1.0, 0.22, 0.16], kind: 'red' },   // on the model's lenses (render/helicopterMesh.js)
    { at: [-0.2, 0.62, 0.44], c: [0.2, 1.0, 0.45], kind: 'green' },
    { at: [-6.17, 1.97, 0], c: [1.0, 0.95, 0.85], kind: 'stern' },
    { at: [-3.6, 2.04, 0], c: [1.0, 0.12, 0.08], kind: 'beacon' },
    { at: [2.37, 0.88, 0], c: [1.0, 0.93, 0.8], kind: 'steaming' },
  ]);
  function lights(out, o, { sunElevDeg = 90, eye = [0, 0, 0] } = {}) {
    const level = navLevel(sunElevDeg);
    if (!(level > 0)) return 0;
    const cap = Math.floor((out.length - o) / GLOW_FLOATS);
    let n = 0;
    for (const H of helis) {
      const p = H.pose;
      if (!p.on) continue;
      const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
      for (const L of LENS) {
        if (n >= cap) break;
        const [f, y, s] = L.at, lx = p.x + fx * f - fz * s, lz = p.z + fz * f + fx * s, k = o + n * GLOW_FLOATS;
        const dx = eye[0] - lx, dz = eye[2] - lz, brg = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) / DEG;
        const on = L.kind === 'beacon' ? p.beacon : L.kind === 'steaming' ? navSector('steaming', brg) * 0.6 : navSector(L.kind, brg);
        out[k] = lx; out[k + 1] = p.y + y; out[k + 2] = lz; out[k + 3] = -NAV_GLOW.size;
        out[k + 4] = L.c[0]; out[k + 5] = L.c[1]; out[k + 6] = L.c[2];
        out[k + 7] = NAV_GLOW.radiance * level * on;
        n++;
      }
    }
    return n;
  }
  return { helis, post, lights, stats, lenses: LENS, get t() { return t; }, place,
    gliderPass,
    // an asked encounter (sim/heliEncounter.js): from her next live pose; → its options
    encounter(o = {}) { encArm = encounterOpts(o); return encArm; },
    get enc() { return enc ? { kind: enc.opts.kind, heli: helis[enc.heli].id, t: +enc.E.t.toFixed(2), done: !!enc.done, closestM: Math.round(enc.E.closest.slant), closestT: +enc.E.closest.t.toFixed(2), opts: enc.opts } : encArm ? { armed: true, opts: encArm } : null; },
    // her live pose once a frame ({ x, y, z, vx, vy, vz, wx, wz, climb, headingDeg, turnDegS }) or null (no glider: the pass ends);
    // groundAt: the ground's height for the leg's clearance
    glider(pose, groundAt = null) { gl = pose ?? null; if (groundAt) gAt = groundAt; },
    get pass() { return gp ? { id: gp.id, phase: gp.phase, closeAt: gp.closeAt, c: gp.c ?? null, y: gp.y ?? null, minSlant: gp.minSlant, minGap: gp.minGap, t0: gp.t0 } : null; } };
}

// the passes an observer sees: step the fleet for spanS s (dt), a pass while the nearest helicopter is within slantM;
// → [{ t (s, the closest), slant, d (horizontal), agl, heli, flight }] (tests and the plan's numbers)
export function sightings(S, obs, { spanS = 3600, dt = 1, slantM = 600, hourAt = () => 15 } = {}) {
  const out = [];
  let cur = null;
  for (let t = 0; t < spanS; t += dt) {
    S.post(dt, { hour: hourAt(t) });
    let best = null;
    for (const H of S.helis) {
      if (!H.pose.on) continue;
      const d = Math.hypot(H.pose.x - obs.x, H.pose.z - obs.z), sl = Math.hypot(d, H.pose.y);
      if (sl <= slantM && (!best || sl < best.slant)) best = { t: t + dt, slant: sl, d, agl: H.pose.y, heli: H.id, flight: H.flight };
    }
    if (best) { if (!cur || best.slant < cur.slant) cur = { ...best, from: cur?.from ?? t + dt }; }
    else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.map((s) => ({ ...s, slant: Math.round(s.slant), d: Math.round(s.d), agl: Math.round(s.agl) }));
}

// ?heli= : '0' off · '1' on · 'lite' · 'near[,metres[,seconds]]' one flyby past the boat (closest at 60 s; seconds pre-rolls it) ·
// 'glider[,kind[,metres[,seconds[,side[,ahead]]]]]' the encounter with the glider (sim/heliEncounter.js: head, cross or form) in
// place of her pass at Launch, closest at seconds from her first flown moment
export function parseHeli(v) {
  if (v == null || v === '') return { mode: 'auto' };
  const s = String(v);
  if (s === '0' || s === 'off' || s === 'false') return { mode: 'off' };
  if (s === 'lite') return { mode: 'lite' };
  if (s.startsWith('glider')) { const a = s.split(','); return { mode: 'glider', enc: encounterOpts({ kind: a[1], distM: a[2], atS: a[3], side: a[4], aheadM: a[5] }) }; }
  if (s.startsWith('near')) { const a = s.split(',').map((x) => parseFloat(x)); return { mode: 'near', distM: Number.isFinite(a[1]) ? Math.max(40, a[1]) : 160, t0: Number.isFinite(a[2]) ? Math.max(0, a[2]) : 0 }; }
  return { mode: 'on' };
}
