// The crash's particles: needles and bits of leaf falling from a crown, a puff of dust off the ground, a ring of spray off the water.
// Pure and closed form: the particles at time t after the contact come from a hash of their index, no state, no randomness, so a
// replay draws the very same ones. They go into the glider's motes buffer (render/glider.js 'glider-motes': x, y, z, then the alpha
// plus 2 × the kind, which picks the shader's size and colour).
//   crashFx(kind, t, at, out, offset, max) → count written   kind 'trees' | 'ground' | 'water'; at { x, y, z } the contact
//   FX[kind] { n, s (life), kind (the shader's), … }
export const FX = Object.freeze({
  trees: Object.freeze({ n: 64, s: 1.5, kind: 1, spread: 3.5, up: 1.2, fall: 1.1, from: 0.0, delay: 0.2 }),   // 40–80 needles, green-brown, 1.5 s
  ground: Object.freeze({ n: 30, s: 1.2, kind: 2, spread: 1.6, up: 1.6, fall: 0.25, from: 0.0, delay: 0.1 }),   // a tan dust puff, 30 motes, 1.2 s
  water: Object.freeze({ n: 48, s: 1.1, kind: 3, spread: 4.5, up: 3.2, fall: 9.81, from: 0.0, delay: 0.05 }),   // a ring of spray
});
const hash = (i, k) => { let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 13), 0x297a2d39); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function crashFx(kind, t, at, out, offset = 0, max = Infinity) {
  const F = FX[kind];
  if (!F || !(t >= 0)) return 0;
  let m = 0;
  for (let i = 0; i < F.n && m < max; i++) {
    const t0 = F.delay * hash(i, 1), age = t - t0, life = F.s * (0.7 + 0.3 * hash(i, 2));
    if (age < 0 || age > life) continue;
    const a = hash(i, 3) * 2 * Math.PI, r = F.spread * (kind === 'water' ? 0.8 + 0.2 * hash(i, 4) : Math.sqrt(hash(i, 4)));
    let x, y, z;
    if (kind === 'trees') {
      // a needle drifts down at its own slow fall, fluttering side to side, out of the crown round the wing
      const flutter = 0.4 * Math.sin(age * (5 + 3 * hash(i, 5)) + 6 * hash(i, 6));
      x = at.x + Math.cos(a) * r + flutter * Math.sin(a); z = at.z + Math.sin(a) * r - flutter * Math.cos(a);
      y = at.y + F.up * hash(i, 7) - F.fall * (0.6 + 0.4 * hash(i, 8)) * age;
    } else if (kind === 'ground') {
      // dust rises and spreads, slowing as it goes
      const g = 1 - Math.exp(-age * 2.5);
      x = at.x + Math.cos(a) * r * (0.4 + g); z = at.z + Math.sin(a) * r * (0.4 + g); y = at.y + 0.2 + F.up * hash(i, 7) * g - F.fall * age;
    } else {
      // spray thrown out and up in a ring, falling back under gravity
      const vy = F.up * (0.6 + 0.4 * hash(i, 7)), vr = r / F.s;
      x = at.x + Math.cos(a) * vr * age; z = at.z + Math.sin(a) * vr * age; y = Math.max(0, at.y + vy * age - 0.5 * F.fall * age * age);
    }
    const fade = Math.sin((Math.PI * age) / life), o = 4 * (offset + m);
    out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = 2 * F.kind + Math.min(0.999, 0.8 * fade);
    m++;
  }
  return m;
}
