// The glider's air: the vertical and horizontal air at a point, summed from Allen thermals (sim/thermals.js), ridge lift from
// the wind field over the slope, gentle sink over the lake, the storm's sink and gust-front lift, the gusts: a seeded von Kármán
// field drifting with the air (sim/glider/gustField.js) that the craft samples at its centre of gravity, tips, nose and tail, and on a
// wave day the lee waves and their rotor (sim/glider/wave.js).
// Pure: every input arrives as an argument or a getter, nothing reads the page.
//   const air = createAir({ windField, windT, aloft, height, thermals, sun, hour, tReal, storm, seed, wave, gusts?, L? });   L: LIFT
//                                      (a test's own row may stand in)
//   air.frame(p, craft?)               once a frame before the ticks: the nearby thermals, one wind sample, the sun, the hour, the
//                                      gusts' strength and scale here (craft: { spanM, lengthM, areaM2 }: its chord tapers them)
//   air.at(p, out) → out { wx, wy, wz } per tick, from the frame's cache; no allocation (the gust at the point included)
//   air.feel(p, heading, bank, craft, out) → out { wx, wy, wz, dw, dg, dq, gw, gx, gz }   the air the craft flies in: the point's
//                                      air with the gust averaged over the wing (the centre and both tips); dw the thermals' vertical air
//                                      at the left tip minus the right, dg the gusts' (the edge roll beside it); dq the gust's vertical air
//                                      at the nose minus the tail (its pitch); gw, gx, gz the gust over the wing (its vertical air, its
//                                      horizontal air: flight.js keeps the craft in the mean air, as the eddies carry its thermal too)
//   air.spanDiff(p, headingRad, spanM) the thermal lift at the left tip minus the right (the wing's edge roll)
//   air.cues(eye, out, max, nearM?) → n   working thermal bases within nearM of the eye (LIFT.cues.nearM; the chart asks for every
//                                      live one), launch pins first (the motes', the eagle's and the chart's data): { id, launch, x, z,
//                                      y0, strength, phase, leanX, leanZ }
//   air.lives(eye, r, out, keepS) → n  the thermals within r of the eye alive now or ended under keepS ago, at their working strength
//                                      (thermals.js lives, in this air's wind and its pins' drift: the clouds over them, sim/thermalClouds.js)
//   air.drawn(eye, out, o) → out | null   the gusts drawn on the lake and the meadows (render/gustDraw.js rows from o); null while calm
//   air.ridge                          the last at()'s ridge term (negative in a ridge's lee)
//   air.cut()                          a clock cut: at() reads zeros until the next frame()
//   air.fresh()                        a new flight (a launch, a retry): the gusts start again from the seed's first state
//   air.view() → { live, thermals, ceilM, terms, gust }
// windField.sample(x, z, t) → { vx, vz, speed } (the surface wind, crest and lee included); aloft() → { vx, vz } (the flow
// above the surface layer); height(x, z) → m above the lake (negative: the lake bed); sun() → { x, y, z, elevDeg };
// hour() the day clock; tReal() real seconds; storm (optional): { shade(x, y, z) → 0..1 (1 lit), rainAt(x, z), cellMask(x, z),
// front(x, z) → 0..1 (1 on the gust front's line) }; wave() → 0..1, the wave day's weight (sim/weatherWind.js wave: 0 on the July
// day, so its term is off and nothing is read). The wave reads the terrain along the flow aloft (sim/glider/wave.js); its rotor is
// value noise scaled to the rotor's RMS, on its own coarser lattice. gusts false: still air between the terms.
// The horizontal air blends from the surface wind to the flow aloft between 300 and 600 m above the ground. Ridge lift is
// the wind along the slope read from probes 250 and 750 m upwind of a point shifted upwind with height (so it holds over a
// crest and moves upwind as you climb), faded with height and softened in the first 40 m above the ground. A clock cut
// would move every thermal's strength at once, so each live thermal's w* and zi follow a 5 s low-pass; its lean follows a 30 s one
// (the gusts passing its source would swing a 400 m column's top by tens of metres a minute). A launch pin's column
// drifts with the horizontal air at the wing, integrated here frame by frame (thermals.js stays pure), at most 2 km from its
// source; once the wing has been over 1 km from the drifted column for 30 s, the column stands over its source again.
// The gusts' strength is set once a frame where the craft is (gustSigma): the wind's mechanical turbulence (MIL-F-8785C's low-
// altitude model: σw = 0.1 × the surface wind, the horizontal gusts larger and longer near the ground), stronger in a steep lee
// (the rotor), settling above the surface layer as the day's heating fades (the evening's glass-off), plus the convection over
// sunlit land by the day's heating; over the lake the cold water stops the convection and the smooth surface takes some of the wind's.
// A slow lognormal level (bursts, about 100 s long) makes quiet stretches and rough ones.
// The field and its bursts are a function of the seed and the time since fresh() (a launch), so the launch's look-ahead (a fresh
// air of the same seed: sim/glider/ridgeLine.js) flies the gusts the wing will meet.
// The drawn band follows FableFlight's scene (gust_globals): the field read at the water and the grass, slipped back to the surface
// wind's pace while the wing is high (so the cat's paws move as the wind at the water moves them), the slip easing out within 20 s
// once it comes down under 100 m, leaving the two the same.
import { allenW, dayCurve } from '../thermals.js';
import { createGustField } from './gustField.js';
import { mulberry32 } from '../../../src/sim/core/rng.js';
import { smooth, clamp } from '../../../src/sim/core/math.js';
import { createWave } from './wave.js';

export const LIFT = Object.freeze({
  nearM: 1000, maxLive: 8,
  blend: [300, 600],
  ridge: { probes: [250, 750], wts: [0.6, 0.4], shift: 0.4, lr: 300, rampM: 40, lee: 0.6, min: -2.5, max: 3.0, gain: 1 },
  lake: { base: 0.10, day: 0.20, depth: [-5, -60] },
  storm: { core: -2.0, front: 1.0 },
  // the gusts (gustSigma): σw per m/s of surface wind (MIL-F-8785C's 0.1, calmed); × (1 + lee) in a ridge's lee over leeWindMs, where the
  // lee slope (the ground's fall along the wind) is steep enough to part the flow into a rotor (leeSlope: none under 1 in 10, full at
  // 0.3); σw per m/s of the day's thermal strength over sunlit land; the lake's share of the wind's; σw at most maxW m/s, σu at most
  // hMax × maxW; cutM: vertical eddies over about this size are the thermals' and the ridge's air, so the wing's vertical gusts taper
  // above it; the burst level's time (s) and its scale; glassM: as the day's heating fades the air settles (the evening's glass-off, the
  // morning's still air) and the wind's eddies die above the surface layer, from glassM[0] to glassM[1] m above the ground
  turb: Object.freeze({
    mech: 0.03, lee: 1.5, leeWindMs: 5, leeSlope: Object.freeze([0.1, 0.3]), conv: 0.04, lake: 0.5, maxW: 0.4, hMax: 1.5, cutM: 150,
    burstS: 100, burst: 0.3, glassM: Object.freeze([30, 150]),
  }),
  // the drawn band (air.drawn): the slip eases in over [100, 400] m above the ground, out over slipS; the bands' scale within lenM
  draw: Object.freeze({ highM: Object.freeze([100, 400]), slipS: 20, lenM: Object.freeze([80, 500]) }),
  rotor: { rms: 2.7, cellM: 150, cellS: 4 },   // rms: the noise's gain to unit RMS (the lattice's value noise has an RMS of 0.37)
  cues: { nearM: 600, minStrength: 0.25 },
  // thermalK: the thermals' vertical air × this: a strong high-desert day's (sim/thermals.js Allen profiles scaled), so a thermal's
  // core gives the hang glider about 3 to 4 m/s of climb circling at 40° low in it
  smoothS: 5, leanS: 30, wyMin: -4, wyMax: 8, thermalK: 1.2,
  pinDrift: { awayM: 1000, awayS: 30, capM: 2000 },
});

const hash3 = (i, j, k, seed) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1;
};
const fade = (t) => t * t * (3 - 2 * t);
// value noise in −1..1 over x, z (m) and t (s) on a lattice of L.cellM m and L.cellS s (the rotor's)
function noise(x, z, t, seed, L) {
  const fx = x / L.cellM, fz = z / L.cellM, ft = t / L.cellS;
  const i = Math.floor(fx), j = Math.floor(fz), k = Math.floor(ft), u = fade(fx - i), v = fade(fz - j), w = fade(ft - k);
  let s = 0;
  for (let c = 0; c < 8; c++) {
    const a = c & 1, b = (c >> 1) & 1, d = c >> 2;
    s += hash3(i + a, j + b, k + d, seed) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
  }
  return s;
}

const FT = 0.3048;
// the gusts' RMS (m/s) and length scales (m) at zg m above the ground in a surface wind of U m/s: leeK 0..1 the ridge's lee there,
// lakeK 0..1 the lake under it, convW the convection's σw (m/s) there; MIL-F-8785C's low-altitude form (h in feet: Lw = h,
// Lu = h / (0.177 + 0.000823 h)^1.2, σu = σw / (0.177 + 0.000823 h)^0.4 to 1,000 ft), blended to its 1,750 ft scale by 2,000 ft;
// the convection's eddies isotropic, at the same scales; heat 0..1 the day's heating (dayCurve): the wind's eddies above the surface
// layer keep only its share (glassM); σw within maxW, σu within hMax × maxW → out { sh, lh, sw, lw }
export function gustSigma(zg, U, leeK, lakeK, convW, heat = 1, T = LIFT.turb, out = {}) {
  const hf = Math.max(10, zg / FT), lowLu = hf / (0.177 + 0.000823 * Math.min(hf, 1000)) ** 1.2, lowR = 1 / (0.177 + 0.000823 * Math.min(hf, 1000)) ** 0.4;
  const up = smooth(1000, 2000, hf), lw = (Math.min(hf, 1000) * (1 - up) + 1750 * up) * FT, lh = (lowLu * (1 - up) + 1750 * up) * FT;
  const mech = T.mech * Math.max(0, U) * (1 + T.lee * leeK) * (1 - (1 - T.lake) * lakeK) * (1 - 0.7 * smooth(300, 1500, zg))
    * (1 - (1 - clamp(heat, 0, 1)) * smooth(T.glassM[0], T.glassM[1], zg));
  const ratio = lowR * (1 - up) + up, conv = Math.max(0, convW) * (1 - lakeK);
  out.sw = Math.min(T.maxW, Math.hypot(mech, conv)); out.sh = Math.min(T.hMax * T.maxW, Math.hypot(mech * ratio, conv));
  out.lw = lw; out.lh = lh;
  return out;
}

export function createAir({ windField, windT = () => 0, aloft = () => null, height, thermals, sun, hour, tReal, storm = null, seed = 1, ceilM = null, wave = () => 0, gusts = true, L = LIFT }) {
  const live = Array.from({ length: L.maxLive }, () => ({}));
  const smoothed = new Map(), drifts = new Map();   // per live thermal: the low-passed w* and zi; per pin: its drift (m)
  const F = { ok: false, n: 0, ux: 0, uz: 0, U: 0, sx: 0, sz: 0, ax: 0, az: 0, hour: 12, t: 0, D: 0, wave: 0 };
  const terms = { thermal: 0, ridge: 0, lake: 0, storm: 0, turb: 0, wave: 0, rotor: 0 };
  const lee = createWave({ height }), wv = { w: 0, rotor: 0 }, aloftAt = { vx: 0, vz: 0 };
  const hg = (x, z) => Math.max(0, height(x, z));
  // the gusts: the field, its strength here (sg), the burst level, the drawn band's slip (m) and the frame's craft chord
  const field = gusts ? createGustField(seed) : null, sg = { sh: 0, lh: 100, sw: 0, lw: 100 }, sea = {}, land = {};
  const gs = { t: 0, fresh: false, k: 1, chord: 0, slipX: 0, slipZ: 0, hx: 0, hz: 0, calm: true }, rng = mulberry32((Math.imul(seed | 0, 2654435761) ^ 0x6775) >>> 0);
  const gC = { x: 0, y: 0, z: 0 }, gL = { x: 0, y: 0, z: 0 }, gR = { x: 0, y: 0, z: 0 }, gN = { x: 0, y: 0, z: 0 }, gT = { x: 0, y: 0, z: 0 };
  // the burst level: three slow sines of seeded phase (unit variance), periods burstS × 1, 1.618, 2.414
  const b0 = 2 * Math.PI * rng(), b1 = 2 * Math.PI * rng(), b2 = 2 * Math.PI * rng(), bw = (2 * Math.PI) / L.turb.burstS;
  const burstAt = (t) => Math.sqrt(2 / 3) * (Math.sin(bw * t + b0) + Math.sin((bw * t) / 1.618 + b1) + Math.sin((bw * t) / 2.414 + b2));
  const env = {
    windAt: (x, z) => windField.sample(x, z, windT()), ceilM: ceilM ?? thermals.T.ceilM,
    shade: storm ? (x, y, z) => storm.shade(x, y, z) : null,
    rainAt: storm ? (x, z) => storm.rainAt(x, z) : null,
    drift: (id) => drifts.get(id) ?? null,
  };

  function frame(p, craft = null) {
    const s = windField.sample(p.x, p.z, windT());
    F.sx = s.vx; F.sz = s.vz; F.U = Math.hypot(s.vx, s.vz);
    F.ux = F.U > 1e-6 ? s.vx / F.U : 0; F.uz = F.U > 1e-6 ? s.vz / F.U : 0;
    const a = aloft();
    F.ax = a?.vx ?? s.vx; F.az = a?.vz ?? s.vz;
    const k = wave();
    F.wave = Number.isFinite(k) ? clamp(k, 0, 1) : 0;
    F.hour = hour(); F.D = dayCurve(F.hour, thermals.T);
    const t = tReal(), dt = F.ok ? t - F.t : 0;
    F.t = t;
    // the launch pins drift with the air the wing flies in, so a wing circling in the air mass stays in its thermal
    const b = smooth(L.blend[0], L.blend[1], p.y - Math.max(0, height(p.x, p.z)));
    const hx = F.sx * (1 - b) + F.ax * b, hz = F.sz * (1 - b) + F.az * b;
    if (Number.isFinite(hx) && Number.isFinite(hz)) for (const [id, d] of drifts) {
      d.x += hx * dt; d.z += hz * dt;
      const D = L.pinDrift, r = Math.hypot(d.x, d.z);
      if (r > D.capM) { d.x *= D.capM / r; d.z *= D.capM / r; }   // the column drifts at most capM from its source
      const src = thermals.pinSource?.(id);
      d.away = src && Math.hypot(src.x + d.x - p.x, src.z + d.z - p.z) > D.awayM ? (d.away ?? 0) + dt : 0;
      if (d.away >= D.awayS) { d.x = 0; d.z = 0; d.away = 0; }   // she has left it: a new bubble rises over the source
    }
    F.n = thermals.near(p.x, p.z, L.nearM, t, F.hour, sun(), env, live);
    const ks = dt > 0 ? 1 - Math.exp(-dt / L.smoothS) : 0, kl = dt > 0 ? 1 - Math.exp(-dt / L.leanS) : 0;
    for (let i = 0; i < F.n; i++) {
      const th = live[i], m = smoothed.get(th.id);
      if (!m) { smoothed.set(th.id, { w: th.wStar, zi: th.zi, lx: th.leanX, lz: th.leanZ, seen: t }); continue; }
      m.w += (th.wStar - m.w) * ks; m.zi += (th.zi - m.zi) * ks; m.lx += (th.leanX - m.lx) * kl; m.lz += (th.leanZ - m.lz) * kl; m.seen = t;
      th.wStar = m.w; th.zTop *= m.zi / th.zi; th.zi = m.zi; th.leanX = m.lx; th.leanZ = m.lz;
    }
    for (let i = 0; i < F.n; i++) {
      const th = live[i];
      if (th.kind !== 'launch') continue;
      const d = drifts.get(th.id);
      if (d) d.seen = t; else drifts.set(th.id, { x: 0, z: 0, seen: t });
    }
    for (const [id, m] of smoothed) if (t - m.seen > 60) smoothed.delete(id);
    for (const [id, d] of drifts) if (t - d.seen > 60) drifts.delete(id);
    if (F.wave > 0) { aloftAt.vx = F.ax; aloftAt.vz = F.az; lee.update(p, aloftAt, t); }
    F.ok = true;
    if (field) gustFrame(p, craft, hx, hz, dt);
  }

  // the gusts' strength where the craft is (gustSigma, the bursts), the field carried with the air at the wing, the drawn slip
  function gustFrame(p, craft, hx, hz, dt0) {
    const dt = gs.fresh ? 0 : dt0, T = L.turb;
    gs.fresh = false;
    const h = height(p.x, p.z), zg = Math.max(0, p.y - Math.max(0, h));
    const r = ridge(p.x, p.z, zg);
    const leeK = r && r.w0 < 0 ? smooth(T.leeSlope[0], T.leeSlope[1], -r.w0 / F.U) * smooth(T.leeWindMs - 1, T.leeWindMs + 1, F.U) / (1 + (zg / L.ridge.lr) ** 2) : 0;
    const lakeK = h < 0 ? smooth(-2, -20, h) : 0;
    const convW = T.conv * thermals.T.wPeak * F.D * (1 - smooth(0.8 * env.ceilM, env.ceilM, p.y));
    gustSigma(zg, F.U, leeK, lakeK, convW, F.D, T, sg);
    // Energise the existing seeded eddies along the front, preserving
    // their spatial coherence across the tips and the pilot's chord.
    const rough = storm?.roughness?.(p.x, p.z) ?? 0;
    if (rough > 0) {
      sg.sh = Math.hypot(sg.sh, rough * 0.7);
      sg.sw = Math.hypot(sg.sw, rough * 0.45);
    }
    if (dt > 0) gs.t += dt;
    gs.k = Math.min(3, Math.exp(T.burst * burstAt(gs.t) - T.burst * T.burst));
    gs.chord = craft ? craft.areaM2 / craft.spanM : 0;
    field.set(sg.sh * gs.k, sg.lh, sg.sw * gs.k, sg.lw, gs.chord, T.cutM);
    gs.calm = field.calm();
    const ok = Number.isFinite(hx) && Number.isFinite(hz);
    gs.hx = ok ? hx : F.sx; gs.hz = ok ? hz : F.sz;
    field.advance(dt, gs.hx, gs.hz, Math.max(sg.sh, sg.sw));
    // the drawn band slips back to the surface wind's pace while the wing is high, and the slip eases out once it is low
    if (dt > 0) {
      const high = smooth(L.draw.highM[0], L.draw.highM[1], zg), k = Math.exp((-dt * (1 - high)) / L.draw.slipS);
      gs.slipX = (gs.slipX + (F.sx - gs.hx) * dt * high) * k; gs.slipZ = (gs.slipZ + (F.sz - gs.hz) * dt * high) * k;
    }
  }

  // → { w, w0 } (w0: the slope term before the fades), or null in still air
  function ridge(x, z, zg) {
    const R = L.ridge;
    if (!(F.U > 0)) return null;
    const px = x + F.ux * R.shift * zg, pz = z + F.uz * R.shift * zg;   // a point above reads the slope found further downwind, so the band moves upwind as it rises
    const [d1, d2] = R.probes;
    const h0 = hg(px, pz), h1 = hg(px - F.ux * d1, pz - F.uz * d1), h2 = hg(px - F.ux * d2, pz - F.uz * d2);
    const w0 = F.U * (R.wts[0] * (h0 - h1) / d1 + R.wts[1] * (h1 - h2) / (d2 - d1));
    const ramp = R.rampM > 0 ? 0.5 + 0.5 * Math.min(1, zg / R.rampM) : 1;
    const f = (1 / (1 + (zg / R.lr) ** 2)) * ramp;
    return { w: clamp((w0 >= 0 ? R.gain : R.lee) * w0 * f, R.min, R.max), w0 };
  }

  function thermalSum(x, y, z) {
    let w = 0;
    for (let i = 0; i < F.n; i++) w += allenW(live[i], x, y, z);
    return w * L.thermalK;
  }

  function at(p, out) {
    out.wx = 0; out.wy = 0; out.wz = 0;
    const { x, y, z } = p;
    if (!F.ok || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return out;
    const h = height(x, z), zg = y - Math.max(0, h);
    const b = smooth(L.blend[0], L.blend[1], zg);
    out.wx = F.sx * (1 - b) + F.ax * b; out.wz = F.sz * (1 - b) + F.az * b;
    terms.thermal = thermalSum(x, y, z);
    const r = ridge(x, z, Math.max(0, zg));
    terms.ridge = r ? r.w : 0;
    terms.lake = h < 0 ? -(L.lake.base + L.lake.day * F.D) * smooth(L.lake.depth[0], L.lake.depth[1], h) : 0;
    terms.storm = storm ? L.storm.core * storm.cellMask(x, z) + L.storm.front * storm.front(x, z) : 0;
    if (field && !gs.calm) { field.at(x, y, z, gC); out.wx += gC.x; out.wz += gC.z; } else { gC.x = 0; gC.y = 0; gC.z = 0; }
    terms.turb = gC.y;
    if (F.wave > 0) {
      lee.at(x, y, z, wv);
      terms.wave = F.wave * wv.w;
      terms.rotor = F.wave * wv.rotor * L.rotor.rms * noise(x, z, F.t, seed + 7, L.rotor);
    } else { terms.wave = 0; terms.rotor = 0; }
    const wy = terms.thermal + terms.ridge + terms.lake + terms.storm + terms.turb + terms.wave + terms.rotor;
    out.wy = Number.isFinite(wy) ? clamp(wy, L.wyMin, L.wyMax) : 0;
    if (!Number.isFinite(out.wx) || !Number.isFinite(out.wz)) { out.wx = 0; out.wz = 0; }
    return out;
  }

  function spanDiff(p, heading, spanM) {
    if (!F.ok) return 0;
    const hx = Math.cos(heading) * spanM / 2, hz = Math.sin(heading) * spanM / 2;   // the right wing's direction
    const d = thermalSum(p.x - hx, p.y, p.z - hz) - thermalSum(p.x + hx, p.y, p.z + hz);
    return Number.isFinite(d) ? d : 0;
  }

  // the craft's air: the gust over the wing is the mean of its centre's and its tips' (a long wing averages the small eddies), the
  // tips' difference rolls it beside the thermals', the nose's against the tail's pitches it
  function feel(p, heading, bank, craft, out) {
    at(p, out);
    out.dw = spanDiff(p, heading, craft.spanM); out.dg = 0; out.dq = 0; out.gw = gC.y; out.gx = gC.x; out.gz = gC.z;
    if (!field || gs.calm || !F.ok) return out;
    const half = craft.spanM / 2, cb = Math.cos(bank) * half, sb = Math.sin(bank) * half, rx = Math.cos(heading), rz = Math.sin(heading);
    const fx = Math.sin(heading) * craft.lengthM / 2, fz = -Math.cos(heading) * craft.lengthM / 2;
    field.at(p.x - rx * cb, p.y + sb, p.z - rz * cb, gL);   // a right bank lowers the right tip
    field.at(p.x + rx * cb, p.y - sb, p.z + rz * cb, gR);
    field.at(p.x + fx, p.y, p.z + fz, gN); field.at(p.x - fx, p.y, p.z - fz, gT);
    const mx = (gC.x + gL.x + gR.x) / 3, my = (gC.y + gL.y + gR.y) / 3, mz = (gC.z + gL.z + gR.z) / 3;
    out.wx += mx - gC.x; out.wz += mz - gC.z;
    const wy = out.wy + my - gC.y;
    out.wy = Number.isFinite(wy) ? clamp(wy, L.wyMin, L.wyMax) : 0;
    out.dg = gL.y - gR.y; out.dq = gN.y - gT.y; out.gw = my; out.gx = mx; out.gz = mz;
    for (const k of ['wx', 'wz', 'dg', 'dq', 'gw', 'gx', 'gz']) if (!Number.isFinite(out[k])) out[k] = 0;
    return out;
  }

  // the drawn band at the eye (render/gustDraw.js GUST_ROWS from o): (the surface wind's unit x, z, its speed, the gusts' RMS along
  // it over the lake), (the same over land, the eye x, y, z), then the field's visible waves; null while still or calm
  function drawn(eye, out, o = 0) {
    if (!field || !F.ok || !(F.U > 0.05)) return null;
    const T = L.turb, convW = T.conv * thermals.T.wPeak * F.D;
    gustSigma(10, F.U, 0, 1, 0, F.D, T, sea); gustSigma(10, F.U, 0, 0, convW, F.D, T, land);
    if (!(sea.sh > 0) && !(land.sh > 0)) return null;
    out[o] = F.ux; out[o + 1] = F.uz; out[o + 2] = F.U; out[o + 3] = sea.sh * gs.k;
    out[o + 4] = land.sh * gs.k; out[o + 5] = eye.x; out[o + 6] = eye.y; out[o + 7] = eye.z;
    field.visible(eye.x, eye.y, eye.z, gs.slipX, gs.slipZ, F.ux, F.uz, clamp(sg.lh, L.draw.lenM[0], L.draw.lenM[1]), out, o + 8);
    return out;
  }

  function cues(eye, out, max, nearM = L.cues.nearM) {
    let m = 0;
    const W = thermals.T.wPeak, C = L.cues;
    for (const pass of [0, 1]) for (let i = 0; i < F.n && m < max; i++) {
      const th = live[i];
      if ((th.kind === 'launch') !== (pass === 0)) continue;
      const strength = (th.amp * th.wStar) / W;
      if (strength < C.minStrength || Math.hypot(th.cx - eye.x, th.cz - eye.z) > nearM) continue;
      const o = out[m] ?? (out[m] = {});
      o.id = th.id; o.launch = th.kind === 'launch'; o.x = th.cx; o.z = th.cz; o.y0 = th.sy; o.strength = strength; o.phase = (th.id % 997) / 997;
      o.leanX = th.leanX; o.leanZ = th.leanZ;
      m++;
    }
    return m;
  }

  // The cloud survey reaches far beyond the air used by the flight model.
  // A cold directional wind bin can require many terrain tiles. Keep built
  // tiles, but publish only a complete survey from one instant. A null
  // result means the caller should retain its old map and retry next frame.
  function lives(eye, r, out, keepS, over = null) {
    if (!over || !windField.sampleWithin) return thermals.lives(eye.x, eye.z, r, tReal(), hour(), sun(), env, out, keepS);
    const time = windT();
    let pending = false;
    const survey = { ...env, windAt(x, z) {
      if (pending) return null;
      const w = windField.sampleWithin(x, z, time, over);
      if (w === undefined) pending = true;
      return w;
    } };
    const n = thermals.lives(eye.x, eye.z, r, tReal(), hour(), sun(), survey, out, keepS);
    return pending ? null : n;
  }

  return {
    frame, at, feel, spanDiff, cues, drawn, lives,
    get ridge() { return terms.ridge; },   // the last at()'s ridge term (m/s; negative in a ridge's lee: the crash's lee cause)
    cut() { F.ok = false; },
    fresh() { if (field) field.reset(); gs.t = 0; gs.slipX = 0; gs.slipZ = 0; gs.fresh = true; },
    view() { return { live: F.n, thermals: live.slice(0, F.n).map((t) => t.id), ceilM: env.ceilM, terms: { ...terms }, gust: { ...sg, burst: gs.k, chord: gs.chord }, wave: F.wave > 0 ? { weight: +F.wave.toFixed(2), ...lee.view() } : null }; },
  };
}
