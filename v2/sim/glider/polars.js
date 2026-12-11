// The glider's polar rows: one frozen row per craft, read by sim/glider/flight.js. Pure data plus a load-time check.
//   POLARS.hang   the hang glider (a T2C-class topless wing, 13.4 m², 9.9 m span, 100 kg flying mass)
//   steadyGlide(polar, cl, rhoKgM3, massKg?) → { speedMs, sinkMs, glide }   the steady straight glide at one CL (closed form)
//   speedsOf(polar) → { stallMs, smoothMs, vneMs }   its indicated speeds for an airspeed dial: the stall at clMax, the top of the
//                                                  normal range at the fast glide (clFast), the never-exceed speed
//   quadPolar(points) → { a, b, c }            the sink quadratic w(V) = aV² + bV + c (V m/s, sink m/s down) through 3 points
// The drag is a 3-term fit CD = cd[0] + cd[1]·CL + cd[2]·CL², exact through XCSoar's three class-4 hang-glider points at
// sea level (numbers only; XCSoar's code is not used). A parabola CD0 + k·CL² cannot pass through them and puts the
// minimum sink past the stall, which would teach flying at the stall edge; the fit puts it at CL 1.006, about 13 % above
// the stall speed, as real hang gliders fly. Each row is checked when this module loads and throws with its id if the
// drag is not positive, the minimum sink is not below clMax, or the source points do not make a valid sink quadratic.
export const G = 9.81;
export const RHO0 = 1.225;
const KMH = 1 / 3.6;

const HANG = Object.freeze({
  id: 'hang', massKg: 100, areaM2: 13.4, spanM: 9.9,
  points: Object.freeze([[37, 0.89], [48.3, 1.02], [76.5, 3.30]]),   // XCSoar class-4 points (km/h, sink m/s) at 100 kg, sea level
  cd: Object.freeze([0.05072, -0.06056, 0.09091]),
  clMax: 1.40, clTrim: 1.00, clFast: 0.33, clSlow: 1.512, clFlare: 1.60,
  liftSlope: 4.93,                                    // per rad, finite wing 2π·AR/(AR + 2), AR 7.3: the drawn pitch only
  nMax: 2.0, vneMs: 23.6, bankMaxRad: 0.5585,         // 85 km/h; 32°
  tauCl: 0.40, tauClFlare: 0.15, tauFlare: 0.15,
  roll: Object.freeze({ k: 0.8, kHold: 3, tau: 0.6, rateMax: 0.349 }),   // 1/s, 1/s (a let-go bank held: 2° off it against the 6°/s edge roll), s, rad/s (20°/s)
  kV: 0.20,                                           // the phugoid damper: CL target + kV·(dV/dt)/g
  stall: Object.freeze({ drop: 0.30, dCd: 0.10, tauIn: 0.25, tauOut: 0.60, latch: 0.95, ease: -0.3 }),
  dCdFlare: 1.00, kEdge: 0.5, edgeMaxRad: 0.1047,     // 6°/s
  footM: 1.0, wingUpM: 1.3, groundMu: 0.6,            // CG to the feet; CG to the wing; a running stop
});

export const POLARS = Object.freeze({ hang: HANG });

export const cdOf = (polar, cl) => polar.cd[0] + polar.cd[1] * cl + polar.cd[2] * cl * cl;

// the steady glide: tan γ = CD/CL, L = W cos γ, so V² = 2W cos γ / (ρ S CL) and sink = V sin γ
export function steadyGlide(polar, cl, rhoKgM3, massKg = polar.massKg) {
  const cd = cdOf(polar, cl), h = Math.hypot(cl, cd), cosG = cl / h, sinG = cd / h;
  const speedMs = Math.sqrt((2 * massKg * G * cosG) / (rhoKgM3 * polar.areaM2 * cl));
  return { speedMs, sinkMs: speedMs * sinG, glide: cl / cd };
}

export function speedsOf(polar) {
  return { stallMs: Math.sqrt((2 * polar.massKg * G) / (RHO0 * polar.areaM2 * polar.clMax)), smoothMs: steadyGlide(polar, polar.clFast, RHO0).speedMs, vneMs: polar.vneMs };
}

export function quadPolar(points) {
  const [[v1, w1], [v2, w2], [v3, w3]] = points.map(([kmh, w]) => [kmh * KMH, w]);
  const d = (v1 - v2) * (v1 - v3) * (v2 - v3);
  const a = (v3 * (w2 - w1) + v2 * (w1 - w3) + v1 * (w3 - w2)) / d;
  const b = (v3 * v3 * (w1 - w2) + v2 * v2 * (w3 - w1) + v1 * v1 * (w2 - w3)) / d;
  const c = (v2 * v3 * (v2 - v3) * w1 + v3 * v1 * (v3 - v1) * w2 + v1 * v2 * (v1 - v2) * w3) / d;
  return { a, b, c };
}

export function checkPolar(polar) {
  const fail = (why) => { throw new Error(`polar ${polar.id}: ${why}`); };
  let best = Infinity, bestCl = 0;
  for (let i = 0; i <= 400; i++) {
    const cl = (polar.clFlare * i) / 400;
    if (!(cdOf(polar, cl) > 0)) fail(`CD not positive at CL ${cl.toFixed(3)}`);
    if (cl < 0.05) continue;
    const s = steadyGlide(polar, cl, RHO0).sinkMs;
    if (s < best) { best = s; bestCl = cl; }
  }
  if (!(bestCl < polar.clMax)) fail(`minimum sink at CL ${bestCl.toFixed(3)}, not below clMax ${polar.clMax}`);
  const q = quadPolar(polar.points);
  if (!(q.a > 0 && q.b < 0 && q.c > 0)) fail('the source points do not make a valid sink quadratic');
}

for (const row of Object.values(POLARS)) checkPolar(row);
