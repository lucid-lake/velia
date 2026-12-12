// The glider's polar rows: one frozen row per craft, read by sim/glider/flight.js. Pure data plus a load-time check.
//   POLARS.hang   the hang glider (a T2C-class topless wing, 13.4 m², 9.9 m span, 100 kg flying mass)
//   POLARS.para   the paraglider (an EN-B wing, 22 m² projected, 8.8 m projected span, 100 kg all up): slower, tighter, a gentle glide
//   POLARS.sailplane   the sailplane (a single-seat glass club sailplane, 12.9 m², 15 m span, 336 kg): fast and far, glide 32.5, the energy game
//   steadyGlide(polar, cl, rhoKgM3, massKg?) → { speedMs, sinkMs, glide }   the steady straight glide at one CL (closed form)
//   speedsOf(polar) → { stallMs, smoothMs, vneMs }   its indicated speeds for an airspeed dial: the stall at clMax, the top of the
//                                                  normal range at the fast glide (clFast; a row's clSmooth wins), the never-exceed
//                                                  speed (a row's vneIasMs wins over its vneMs, which the flight reads as true airspeed)
//   quadPolar(points) → { a, b, c }            the sink quadratic w(V) = aV² + bV + c (V m/s, sink m/s down) through 3 points
// Each row's spanM, lengthM (nose to tail) and areaM2 place the gusts' probes and set their chord's taper (lift.js feel, gustField.js);
// kGust rolls the wing at the gusts' own roll rate (their tip-to-tip difference over the span), kEdge at half the thermals'.
// The drag is a 3-term fit CD = cd[0] + cd[1]·CL + cd[2]·CL², exact through XCSoar's three class-4 hang-glider points at
// sea level (numbers only; XCSoar's code is not used). A parabola CD0 + k·CL² cannot pass through them and puts the
// minimum sink past the stall, which would teach flying at the stall edge; the fit puts it at CL 1.006, about 13 % above
// the stall speed, as real hang gliders fly. Each row is checked when this module loads and throws with its id if the
// drag is not positive, the minimum sink is not below clMax, or the source points do not make a valid sink quadratic.
export const G = 9.81;
export const RHO0 = 1.225;
const KMH = 1 / 3.6;
// the stall's break (flight.js): the lift falls by up to `drop` over `s` seconds (a half sine) and the low wing drops rollRad, so the
// nose falls 20–30° and the wing flies again by about 3 s, having lost 10–14 m: a break at 10 m meets the ground mid-dive, over 5 m/s
// down (the sailplane, faster and heavier, dives longer, as a club sailplane's stall costs more height); no bank is held before flyS
// the crash lines (sim/glider/landing.js), per craft: a crown is a crash at any flying speed (over crownMs); the ground over downMs
// down, or into a slope (along its normal, the slope adding to it) over slopeMs; rock (past 31°) over rockMs; the water over
// waterDownMs down or waterMs over it, never within boatM of a boat. The cause: a stall break within stallS before the contact, or
// the lee: the last lee.s seconds held over lee.sinkMs of net sink in the ridge's sink (its term under lee.ridgeMs). A crash cuts to
// the card at the contact (no rest shown) on a craft whose row says cut, or into a crown over cutMs (80 km/h): nothing honest to show
const crash = (o) => Object.freeze({ crownMs: 6, downMs: 5.0, slopeMs: 4.0, rockMs: 2.5, waterDownMs: 3.0, waterMs: 10, boatM: 30, cutMs: 80 / 3.6, cut: false,
  stallS: 4, lee: Object.freeze({ s: 5, sinkMs: 1.5, ridgeMs: -0.3 }), ...o });
const brk = (o) => Object.freeze({ s: 2.4, drop: 0.55, rollRad: 15 * Math.PI / 180, flyS: 3.0, ...o });

const HANG = Object.freeze({
  id: 'hang', massKg: 100, areaM2: 13.4, spanM: 9.9, lengthM: 2.45,   // lengthM: the keel (render/gliderMesh.js HANG.keelM)
  points: Object.freeze([[37, 0.89], [48.3, 1.02], [76.5, 3.30]]),   // XCSoar class-4 points (km/h, sink m/s) at 100 kg, sea level
  cd: Object.freeze([0.05072, -0.06056, 0.09091]),
  clMax: 1.40, clTrim: 1.00, clFast: 0.33, clSlow: 1.512, clFlare: 1.60,
  liftSlope: 4.93,                                    // per rad, finite wing 2π·AR/(AR + 2), AR 7.3: the drawn pitch only
  nMax: 2.0, vneMs: 23.6, bankMaxRad: 0.5585,         // 85 km/h; 32°
  tauCl: 0.40, tauClFlare: 0.15, tauFlare: 0.15,
  roll: Object.freeze({ k: 0.8, kHold: 3, tau: 0.6, rateMax: 0.349 }),   // 1/s, 1/s (a let-go bank held: 2° off it against the 6°/s edge roll), s, rad/s (20°/s)
  kV: 0.20,                                           // the phugoid damper: CL target + kV·(dV/dt)/g
  stall: Object.freeze({ drop: 0.30, dCd: 0.10, tauIn: 0.25, tauOut: 0.60, latch: 0.95, ease: -0.3, brk: brk() }),
  dCdFlare: 1.00, kEdge: 0.5, kGust: 1.0, edgeMaxRad: 0.1047,     // 6°/s
  footM: 1.0, wingUpM: 1.3, groundMu: 0.6,            // CG to the feet; CG to the wing; a running stop
  crash: crash(),
});

// The paraglider: XCSoar's "Para EN B/DHV12" points at 100 kg (numbers only), fitted the same way. Wikipedia's ranges (trim
// 32–40 km/h, 22–55 km/h, glide 9.3) and the makers' EN-B sheets (trim 37–39, min sink 1.05–1.2 m/s) bracket it. At the lake: trim
// 40.6 km/h, best glide 8.5 at 39.6 km/h, minimum sink 1.20 m/s at 34.3 km/h, 26.4 km/h on full brakes to 54.9 on the full bar.
// Its controls are the brakes and the speed bar on the same record: A/D one brake (the roll, slower than a hang glider's: τ 0.9 s),
// S both brakes (the slow end is the brakes' stall at CL 1.6), W the bar (clFast). The flare is the brakes, so clFlare is clMax.
// vneMs is true airspeed (the flight's drag past it); the full bar is 15.3 m/s true at the lake, so the bar never meets it. Its
// dial reads indicated: normal up to trim (clSmooth, hands up), caution on the bar, Vne the bar's end at sea level (vneIasMs).
// footM: the pilot stands for the landing; wingUpM: the canopy 7.6 m over the pilot (risers 0.5 m, lines about 7 m).
const PARA = Object.freeze({
  id: 'para', massKg: 100, areaM2: 22, spanM: 8.8, lengthM: 2.5,   // lengthM: the canopy's root chord (render/paraMesh.js ROOT_CHORD)
  points: Object.freeze([[29.5, 1.1], [37, 1.2], [50, 2.3]]),     // XCSoar EN-B points (km/h, sink m/s) at 100 kg, sea level
  cd: Object.freeze([0.08075, -0.10701, 0.15573]),
  clMax: 1.60, clTrim: 0.684, clFast: 0.372, clSlow: 1.728, clFlare: 1.60, clSmooth: 0.684,
  liftSlope: 4.1,                                     // per rad, projected AR 3.6
  nMax: 2.0, vneMs: 17.0, vneIasMs: 13.9, bankMaxRad: 0.6109,   // 61 km/h true; the dial's 50 km/h; 35°
  tauCl: 0.6, tauClFlare: 0.3, tauFlare: 0.3,
  roll: Object.freeze({ k: 0.8, kHold: 3, tau: 0.9, rateMax: 0.436 }),   // 25°/s
  kV: 0.20,
  stall: Object.freeze({ drop: 0.30, dCd: 0.10, tauIn: 0.40, tauOut: 0.90, latch: 0.95, ease: -0.3, brk: brk({ s: 2.6, drop: 0.65 }) }),
  dCdFlare: 0.6, kEdge: 0.5, kGust: 1.0, edgeMaxRad: 0.1047,
  footM: 1.0, wingUpM: 7.6, groundMu: 0.8,
  crash: crash(),
});

// The sailplane: a single-seat glass club sailplane (Wikipedia "Schleicher ASK 23": 15 m, 12.9 m², 7.1 m long, best glide 34, stall
// 60 km/h, Vne 220 km/h, 148 km/h in rough air). Its drag is XCSoar's club two-seater points (ASK-21 at 468 kg on 17.95 m², numbers only)
// flown at the same wing loading (336 kg on 12.9 m², 26 kg/m²), so the speeds and the glide are those points': at the lake trim 80.7
// km/h, best glide 32.6 at 97 km/h (flat from 90 to 105), minimum sink 0.72 m/s at 73 km/h, 64 to 161 km/h; the stall 58 km/h indicated. Stick and rudder:
// A/D roll (heavier than the hang glider: the long wings' inertia, τ 0.8 s, 17°/s), W/S the elevator (trim at CL 1.0, a pilot's trim
// lever between thermals, not minimum sink); a 45° bank, the best circle in a thermal. nMax 3: a pull at 150 km/h zooms it about 60 m
// back to 80 km/h, the energy game. The flare is the hold-off on its wheel: a held S near the ground holds the lift at CL 1.08, so it
// floats on, settling as it slows, without the balloon a full pull would give, no drag added; a touchdown up to 25 m/s over the ground is clean (landMs). vneMs is true airspeed (the
// flight's drag past it: 220 km/h indicated at the lake); its dial reads indicated (vneIasMs, 220 km/h; normal to 148 km/h at clFast).
// footM: the wheel's foot 0.58 m under the CG; wingUpM: the wing 0.25 m over it; groundMu: the wheel brake on the roll-out.
const SAIL = Object.freeze({
  id: 'sailplane', massKg: 336, areaM2: 12.9, spanM: 15, lengthM: 7.1,
  points: Object.freeze([[74.1, 0.67], [101.9, 0.90], [166.7, 2.68]]),   // XCSoar ASK-21 points (km/h, sink m/s) at 468 kg on 17.95 m², sea level
  cd: Object.freeze([0.01032, 0.00069, 0.02173]),
  clMax: 1.60, clTrim: 1.00, clFast: 0.25, clSlow: 1.728, clFlare: 1.08,
  liftSlope: 5.6,                                     // per rad, AR 17.4: the drawn pitch only
  nMax: 3.0, vneMs: 67.1, vneIasMs: 61.1, bankMaxRad: 0.7854,   // 220 km/h indicated (true at the lake); 45°
  tauCl: 0.30, tauClFlare: 0.3, tauFlare: 0.3,
  roll: Object.freeze({ k: 1.0, kHold: 3, tau: 0.8, rateMax: 0.297 }),   // 17°/s
  kV: 0.35,
  stall: Object.freeze({ drop: 0.30, dCd: 0.06, tauIn: 0.40, tauOut: 0.80, latch: 0.95, ease: -0.3, brk: brk({ s: 1.6, drop: 0.8, flyS: 4.5 }) }),
  dCdFlare: 0, kEdge: 0.5, kGust: 1.0, edgeMaxRad: 0.1047,
  footM: 0.58, wingUpM: 0.25, groundMu: 0.25, landMs: 25,
  crash: crash({ cut: true }),   // its pilot sits in a closed cockpit at 80 km/h and more: every crash cuts to the card at the contact
});

export const POLARS = Object.freeze({ hang: HANG, para: PARA, sailplane: SAIL });

export const cdOf = (polar, cl) => polar.cd[0] + polar.cd[1] * cl + polar.cd[2] * cl * cl;

// the steady glide: tan γ = CD/CL, L = W cos γ, so V² = 2W cos γ / (ρ S CL) and sink = V sin γ
export function steadyGlide(polar, cl, rhoKgM3, massKg = polar.massKg) {
  const cd = cdOf(polar, cl), h = Math.hypot(cl, cd), cosG = cl / h, sinG = cd / h;
  const speedMs = Math.sqrt((2 * massKg * G * cosG) / (rhoKgM3 * polar.areaM2 * cl));
  return { speedMs, sinkMs: speedMs * sinG, glide: cl / cd };
}

export function speedsOf(polar) {
  return { stallMs: Math.sqrt((2 * polar.massKg * G) / (RHO0 * polar.areaM2 * polar.clMax)), smoothMs: steadyGlide(polar, polar.clSmooth ?? polar.clFast, RHO0).speedMs,
    vneMs: polar.vneIasMs ?? polar.vneMs };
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
