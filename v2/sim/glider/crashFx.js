// The crash's particles: a burst of needles and small twigs thrown out of a struck crown, a puff of dust off the ground, the splash off
// the water (a few soft drops thrown out in a ring, a short column thrown up and falling back, and one thin sheet of foam left on the
// water, its edge spreading out as a ring for seconds).
// Pure and closed form: the particles at time t after the contact come from a hash of their index, no state, no randomness, so a
// replay draws the very same ones. They go into the glider's motes buffer (render/glider.js 'glider-motes': x, y, z, then the alpha
// plus 2 × the kind, which picks the shader's size and colour; the foam sheet's record carries its radius in y, render/glider.js FOAM_SHEET).
//   crashFx(kind, t, at, out, offset, max, share, velocity) → count written   kind 'trees' | 'ground' | 'water'; at { x, y, z } the contact;
//     share: the part of each count drawn (1: the contact's own; less for a part striking along the slide)
//   FX[kind] { n, s (life), kind (the shader's), … }
// The crown's burst: each needle clump or twig thrown out at out m/s, slowed by the air over outS s, falling at its own terminal speed
// (a clump of needles slowly, fluttering; a twig faster, end over end); twig: every twig-th particle is a twig (the shader's kind 5).
export const FX = Object.freeze({
  trees: Object.freeze({ n: 72, s: 2.4, kind: 1, spread: 2.5, out: 4.5, outS: 0.35, up: 1.5, fall: 1.0, twigFall: 3.2, twig: 4, twigKind: 5, delay: 0.25 }),
  ground: Object.freeze({ n: 30, s: 1.2, kind: 2, spread: 1.6, up: 1.6, fall: 0.25, delay: 0.1, alpha: 0.09 }),   // a tan dust puff, 30 soft wide motes overlapping, 1.2 s
  water: Object.freeze({ n: 14, s: 1.1, kind: 3, spread: 4.0, up: 3.0, fall: 9.81, delay: 0.05, alpha: 0.55,   // a few drops thrown out in a ring
    column: Object.freeze({ n: 10, s: 1.6, up: 7.5, r: 1.0 }),   // the column: thrown up 7.5 m/s from 1 m round the contact, falling back
    foam: Object.freeze({ kind: 6, s: 5, spread: 7, from: 0.2, tau: 1.2, alpha: 0.9 }) }),   // the sheet: from 0.2 s, its edge out to 7 m (τ 1.2 s), lying 5 s
});
const hash = (i, k) => { let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function crashFx(kind, t, at, out, offset = 0, max = Infinity, share = 1, velocity = null) {
  const F = FX[kind];
  if (!F || !(t >= 0)) return 0;
  // A glancing blow shears spray across the flight path. A dive drives the column higher.
  const vx = velocity?.[0] ?? 0, vz = velocity?.[2] ?? 0;
  const scale = Math.min(1, 30 / Math.max(1, Math.hypot(vx, vz)));
  const plunge = Math.min(1, Math.max(0, -(velocity?.[1] ?? 0) / 15));
  let m = 0;
  if (kind === 'water') m = splash(F, t, at, out, offset, max, share, plunge);
  for (let i = 0, N = Math.round(F.n * share); i < N && m < max; i++) {
    const t0 = F.delay * hash(i, 1), age = t - t0, life = F.s * (0.7 + 0.3 * hash(i, 2));
    if (age < 0 || age > life) continue;
    const a = hash(i, 3) * 2 * Math.PI, r = F.spread * (kind === 'water' ? 0.8 + 0.2 * hash(i, 4) : Math.sqrt(hash(i, 4)));
    let x, y, z, sk = F.kind;
    if (kind === 'trees') {
      // thrown out of the crown round the wing, slowed by the air, then falling at its own pace (a twig faster, a clump fluttering)
      const twig = i % F.twig === 0, out0 = F.out * (0.4 + 0.6 * hash(i, 9)), go = r + out0 * F.outS * (1 - Math.exp(-age / F.outS));
      const flutter = twig ? 0 : 0.35 * Math.sin(age * (5 + 3 * hash(i, 5)) + 6 * hash(i, 6));
      const vf = (twig ? F.twigFall : F.fall) * (0.6 + 0.4 * hash(i, 8)), up = F.up * hash(i, 7);
      x = at.x + Math.cos(a) * go + flutter * Math.sin(a); z = at.z + Math.sin(a) * go - flutter * Math.cos(a);
      y = at.y + up * F.outS * (1 - Math.exp(-age / F.outS)) - vf * Math.max(0, age - 0.5 * F.outS);
      if (twig) sk = F.twigKind;
    } else if (kind === 'ground') {
      // dust rises and spreads, slowing as it goes
      const g = 1 - Math.exp(-age * 2.5);
      x = at.x + Math.cos(a) * r * (0.4 + g); z = at.z + Math.sin(a) * r * (0.4 + g); y = at.y + 0.2 + F.up * hash(i, 7) * g - F.fall * age;
    } else {
      // spray thrown out and up in a ring, falling back under gravity
      const vy = F.up * (0.6 + 0.4 * hash(i, 7)), vr = r / F.s;
      x = at.x + Math.cos(a) * vr * age; z = at.z + Math.sin(a) * vr * age; y = Math.max(0, at.y + vy * age - 0.5 * F.fall * age * age);
    }
    // Closed-form drag keeps replay scrubbing identical to live. Vary the carry across fragments.
    const drift = (sk === F.twigKind ? 1.35 : 1) * scale * (1 - Math.exp(-age * 3)) * (0.08 + hash(i, 15) * 0.16);
    const shear = kind === 'water' ? drift * (i % 2 ? 0.8 : -0.8) * (1 - plunge) : 0;
    x += drift * vx - shear * vz;
    z += drift * vz + shear * vx;
    if (kind === 'ground') y += (at.dx ?? 0) * (x - at.x) + (at.dz ?? 0) * (z - at.z);
    const fade = Math.min(1, age / 0.055) * (1 - age / life) ** 0.8, o = 4 * (offset + m);
    out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = 2 * sk + Math.min(0.999, (F.alpha ?? 0.8) * fade);
    m++;
  }
  return m;
}
// the splash's column and its foam (the ring is crashFx's own loop): the column's drops up from round the contact under gravity, gone
// as they fall back in; the foam one sheet on the water (the contact's alone: a part striking along the slide throws spray, no sheet),
// its edge spreading fast then slowly, fading over its life
function splash(F, t, at, out, offset, max, share, plunge) {
  const C = F.column, W = F.foam;
  let m = 0;
  for (let i = 0, N = Math.round(C.n * share); i < N && m < max; i++) {
    const vy = (C.up + 3 * plunge) * (0.55 + 0.45 * hash(i, 11)), life = Math.min(C.s, (2 * vy) / F.fall), age = t - 0.04 * hash(i, 12);
    if (age < 0 || age > life) continue;
    const a = hash(i, 13) * 2 * Math.PI, r = C.r * Math.sqrt(hash(i, 14)) * (1 + age), o = 4 * (offset + m);
    out[o] = at.x + Math.cos(a) * r; out[o + 1] = Math.max(0, vy * age - 0.5 * F.fall * age * age); out[o + 2] = at.z + Math.sin(a) * r;
    out[o + 3] = 2 * F.kind + Math.min(0.999, 0.6 * (1 - age / life)); m++;
  }
  const age = t - W.from;
  if (share === 1 && age >= 0 && age <= W.s && m < max) {
    const R = W.spread * (0.15 + 0.85 * (1 - Math.exp(-age / W.tau))), o = 4 * (offset + m);
    out[o] = at.x; out[o + 1] = R; out[o + 2] = at.z; out[o + 3] = 2 * W.kind + Math.min(0.999, W.alpha * (1 - age / W.s) ** 1.5); m++;
  }
  return m;
}
