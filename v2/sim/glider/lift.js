// The glider's air: the vertical and horizontal air at a point, summed from Allen thermals (sim/thermals.js), ridge lift from
// the wind field over the slope, gentle sink over the lake, the storm's sink and gust-front lift, seeded lee turbulence, and on a
// wave day the lee waves and their rotor (sim/glider/wave.js).
// Pure: every input arrives as an argument or a getter, nothing reads the page.
//   const air = createAir({ windField, windT, aloft, height, thermals, sun, hour, tReal, storm, seed, wave });
//   air.frame(p)                       once a frame before the ticks: the nearby thermals, one wind sample, the sun, the hour
//   air.at(p, out) → out { wx, wy, wz } per tick, from the frame's cache; no allocation
//   air.spanDiff(p, headingRad, spanM) the thermal lift at the left tip minus the right (the wing's edge roll)
//   air.cues(eye, out, max, nearM?) → n   working thermal bases within nearM of the eye (LIFT.cues.nearM; the chart asks for every
//                                      live one), launch pins first (the motes', the eagle's and the chart's data): { id, launch, x, z,
//                                      y0, strength, phase, leanX, leanZ }
//   air.ridge                          the last at()'s ridge term (negative in a ridge's lee)
//   air.cut()                          a clock cut: at() reads zeros until the next frame()
//   air.view() → { live, thermals, ceilM, terms }
// windField.sample(x, z, t) → { vx, vz, speed } (the surface wind, crest and lee included); aloft() → { vx, vz } (the flow
// above the surface layer); height(x, z) → m above the lake (negative: the lake bed); sun() → { x, y, z, elevDeg };
// hour() the day clock; tReal() real seconds; storm (optional): { shade(x, y, z) → 0..1 (1 lit), rainAt(x, z), cellMask(x, z),
// front(x, z) → 0..1 (1 on the gust front's line) }; wave() → 0..1, the wave day's weight (sim/weatherWind.js wave: 0 on the July
// day, so its term is off and nothing is read). The wave reads the terrain along the flow aloft (sim/glider/wave.js); its rotor is
// value noise scaled to the rotor's RMS, on its own coarser lattice.
// The horizontal air blends from the surface wind to the flow aloft between 300 and 600 m above the ground. Ridge lift is
// the wind along the slope read from probes 250 and 750 m upwind of a point shifted upwind with height (so it holds over a
// crest and moves upwind as you climb), faded with height and softened in the first 40 m above the ground. A clock cut
// would move every thermal's strength at once, so each live thermal's w* and zi follow a 5 s low-pass; its lean follows a 30 s one
// (the gusts passing its source would swing a 400 m column's top by tens of metres a minute). A launch pin's column
// drifts with the horizontal air at the wing, integrated here frame by frame (thermals.js stays pure), at most 2 km from its
// source; once the wing has been over 1 km from the drifted column for 30 s, the column stands over its source again.
import { allenW, dayCurve } from '../thermals.js';
import { smooth, clamp } from '../../../src/sim/core/math.js';
import { createWave } from './wave.js';

export const LIFT = Object.freeze({
  nearM: 1000, maxLive: 8,
  blend: [300, 600],
  ridge: { probes: [250, 750], wts: [0.6, 0.4], shift: 0.4, lr: 300, rampM: 40, lee: 0.6, min: -2.5, max: 3.0 },
  lake: { base: 0.10, day: 0.20, depth: [-5, -60] },
  storm: { core: -2.0, front: 1.0 },
  turb: { lee: 0.4, leeWindMs: 5, cellM: 40, cellS: 3 },
  rotor: { rms: 2.7, cellM: 150, cellS: 4 },   // rms: the noise's gain to unit RMS (the lattice's value noise has an RMS of 0.37)
  cues: { nearM: 600, minStrength: 0.25 },
  smoothS: 5, leanS: 30, wyMin: -4, wyMax: 5,
  pinDrift: { awayM: 1000, awayS: 30, capM: 2000 },
});

const hash3 = (i, j, k, seed) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1;
};
const fade = (t) => t * t * (3 - 2 * t);
// value noise in −1..1 over x, z (m) and t (s): a 40 m, 3 s lattice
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

export function createAir({ windField, windT = () => 0, aloft = () => null, height, thermals, sun, hour, tReal, storm = null, seed = 1, ceilM = null, wave = () => 0, L = LIFT }) {
  const live = Array.from({ length: L.maxLive }, () => ({}));
  const smoothed = new Map(), drifts = new Map();   // per live thermal: the low-passed w* and zi; per pin: its drift (m)
  const F = { ok: false, n: 0, ux: 0, uz: 0, U: 0, sx: 0, sz: 0, ax: 0, az: 0, hour: 12, t: 0, D: 0, wave: 0 };
  const terms = { thermal: 0, ridge: 0, lake: 0, storm: 0, turb: 0, wave: 0, rotor: 0 };
  const lee = createWave({ height }), wv = { w: 0, rotor: 0 }, aloftAt = { vx: 0, vz: 0 };
  const hg = (x, z) => Math.max(0, height(x, z));
  const env = {
    windAt: (x, z) => windField.sample(x, z, windT()), ceilM: ceilM ?? thermals.T.ceilM,
    shade: storm ? (x, y, z) => storm.shade(x, y, z) : null,
    rainAt: storm ? (x, z) => storm.rainAt(x, z) : null,
    drift: (id) => drifts.get(id) ?? null,
  };

  function frame(p) {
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
    return { w: clamp((w0 >= 0 ? 1 : R.lee) * w0 * f, R.min, R.max), w0 };
  }

  function thermalSum(x, y, z) {
    let w = 0;
    for (let i = 0; i < F.n; i++) w += allenW(live[i], x, y, z);
    return w;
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
    terms.turb = r && r.w0 < 0 && F.U > L.turb.leeWindMs ? L.turb.lee * noise(x, z, F.t, seed, L.turb) : 0;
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

  return {
    frame, at, spanDiff, cues,
    get ridge() { return terms.ridge; },   // the last at()'s ridge term (m/s; negative in a ridge's lee: the crash's lee cause)
    cut() { F.ok = false; },
    view() { return { live: F.n, thermals: live.slice(0, F.n).map((t) => t.id), ceilM: env.ceilM, terms: { ...terms }, wave: F.wave > 0 ? { weight: +F.wave.toFixed(2), ...lee.view() } : null }; },
  };
}
