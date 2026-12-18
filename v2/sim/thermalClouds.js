// The clouds that mark the glider's thermals: one cumulus over each strong live thermal whose depth reaches the sky's ceiling, its
// base flat on the ceiling (the condensation level: every base in the sky at one height), its top and width from the column's
// strength; a weaker column, or one that tops out under the ceiling, stays a blue thermal with no cloud. Pure and seeded: the
// clouds are a function of the thermals' lives (sim/thermals.js lives), the hour and the real seconds, so the same seed and hour
// give the same sky. The key's march (render/clouds.js) reads them as a coverage map over the eye in air mode.
//   pickClouds(lives, n, { ceilM, tReal }, out) → m   out[0..m): { id, x, z, w, strength, rM, topM } (w 0..1: the share shown)
//   rasterClouds(clouds, m, cx, cz, data)            the coverage map round (cx, cz): R the cloud's coverage, G its top as a share
//                                                    of the slab (a crown: highest at the centre); rg8, MAP.side² texels
//   mapCentre(x, z) → [x, z]                         the map's centre on its texel grid (so a re-centred map does not swim)
//   skyWeight(coverage) → 0..1                       the thermal clouds' share of the sky: 0 under Clear (a blue day), 1 from Fair up
// The rules (LLD-10 § 1, the C0 brief's Tahoe numbers at game scale): a cloud grows over growS from its thermal's birth, holds while
// it works and thins over decayS after its life ends. Thermal sources sit 250 m apart, so one cloud each would merge into a deck: at
// most one cloud stands in spacingM. The stronger source (its noon heating; the launch's pin first) holds the place, and a held-out
// cloud is shown only by the share its stronger neighbour leaves, so a cloud never pops when a neighbour is born or dies. The lift
// ends at the base already: thermals.js fades a column's lift over its last 150 m under the ceiling (ceilFadeM), none at and above it.
import { DEFAULT_COVER, CLEAR_COVER } from './clouds.js';
import { THERMALS } from './thermals.js';
import { smooth, clamp01 } from '../../src/sim/core/math.js';

export const THERMAL_CLOUDS = Object.freeze({
  reachM: 10000,                      // the thermals read round the eye (the map's half span)
  spacingM: 1500,                     // at most one cloud in this distance
  strength: Object.freeze([0.4, 0.58]),   // a column's working w* over wPeak: no cloud under the first, a full one from the second
  depthM: 40,                         // the column's top within this of the ceiling: a soft edge for the depth's reach (the hour moves it)
  growS: 180, decayS: 300,            // the cumulus forms over 3 min from the thermal's birth; frays over 5 min after it dies
  rM: Object.freeze([280, 600]),      // the cloud's radius from the weakest to the strongest column
  topM: Object.freeze([300, 900]),    // its top over the base, the same way
  thickM: 900,                        // the slab in air mode (the base on the ceiling, the tallest top under its top)
  cover: 0.8,                         // the coverage at a cloud's centre (the shape and detail noise erode it)
  erode: Object.freeze({ spanM: 1200, k: 0.3 }),    // the coverage's edge eroded by the detail noise at this span (× k): rounded lobes, not a smooth barrel
  max: 96,                            // clouds kept at most (the strongest)
  minW: 0.1,                          // a cloud under this share is not kept
  map: Object.freeze({ side: 256, spanM: 20000 }),
  fadeM: Object.freeze([6500, 9000]), // the deck's own clouds (the weather map's) fade in past this from the map's centre: the far sky
  refreshS: 1, hourStep: 0.05,        // the clouds re-read once a real second, and at once after the hour moves this far (a clock cut)
});

const C0 = THERMAL_CLOUDS;
// 0 under Clear's coverage, 1 at Fair's and above: Clear is a blue day (thermals, no clouds); the menu's ease between them grows the
// clouds as it grows the deck
export const skyWeight = (coverage) => clamp01((coverage - CLEAR_COVER) / (DEFAULT_COVER - CLEAR_COVER));

const texelM = C0.map.spanM / C0.map.side;
export const mapCentre = (x, z) => [Math.round(x / texelM) * texelM, Math.round(z / texelM) * texelM];

const cand = [];
export function pickClouds(lives, n, { ceilM = THERMALS.ceilM, tReal }, out, C = C0) {
  cand.length = 0;
  for (let k = 0; k < n; k++) {
    const t = lives[k], s = t.wStar / THERMALS.wPeak;
    const q = smooth(C.strength[0], C.strength[1], s) * smooth(-C.depthM, C.depthM, t.sy + t.zi - ceilM);
    if (!(q > 0)) continue;
    const grow = t.kind === 'house' ? smooth(t.born - THERMALS.fadeS, t.born + C.growS, tReal) : 1;   // an anchor or the launch's pin: born full
    const w = q * grow * (1 - smooth(0, C.decayS, t.ended));
    if (!(w > 0)) continue;
    const up = ceilM - t.sy;   // the column leans downwind as it rises: the cloud stands over its top
    cand.push({ id: t.id, x: t.cx + t.leanX * up, z: t.cz + t.leanZ * up, w, s: Math.min(1, s), rank: t.kind === 'launch' ? Infinity : t.hmax });
  }
  cand.sort((a, b) => b.rank - a.rank || a.id - b.id);
  let m = 0;
  for (let k = 0; k < cand.length && m < C.max; k++) {
    const c = cand[k];
    let w = c.w;
    for (let i = 0; i < m && w > 0; i++) {
      const o = out[i], d = Math.hypot(o.x - c.x, o.z - c.z);
      w *= 1 - o.w * (1 - smooth(0.85 * C.spacingM, C.spacingM, d));
    }
    if (w < C.minW) continue;
    const o = out[m] ?? (out[m] = {});
    const f = smooth(C.strength[0], 1, c.s);
    o.id = c.id; o.x = c.x; o.z = c.z; o.w = w; o.strength = c.s;
    o.rM = C.rM[0] + (C.rM[1] - C.rM[0]) * f; o.topM = C.topM[0] + (C.topM[1] - C.topM[0]) * f;
    m++;
  }
  return m;
}

// the coverage map: each cloud a disc of coverage (full to 0.3 of its radius, then easing out) and a dome (its top highest at the
// centre, falling as a paraboloid to a seventh of that at its rim: a cumulus's crown, not a drum); where two meet the denser one holds the texel
export function rasterClouds(clouds, m, cx, cz, data, C = C0) {
  const N = C.map.side, half = C.map.spanM / 2, tm = C.map.spanM / N;
  data.fill(0);
  for (let k = 0; k < m; k++) {
    const c = clouds[k];
    // Rotate three overlapping updrafts with the thermal's identity.
    // Both marches and the shadow bake read the same profile, even when
    // the map snaps to another texel or the list changes order.
    const seed = Math.imul(c.id ?? 0, 0x9e3779b1) >>> 0;
    const angle = (seed >>> 16) * (2 * Math.PI / 65536);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const shoulder = 0.65 + 0.25 * (seed & 255) / 255;
    const i0 = Math.max(1, Math.floor((c.x - c.rM - cx + half) / tm)), i1 = Math.min(N - 2, Math.ceil((c.x + c.rM - cx + half) / tm));
    const j0 = Math.max(1, Math.floor((c.z - c.rM - cz + half) / tm)), j1 = Math.min(N - 2, Math.ceil((c.z + c.rM - cz + half) / tm));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (cx - half + (i + 0.5) * tm - c.x) / c.rM;
      const z = (cz - half + (j + 0.5) * tm - c.z) / c.rM;
      const d = Math.hypot(x, z);
      if (d >= 1) continue;
      const cov = c.w * C.cover * (1 - smooth(0.3, 1, d)), o = 2 * (j * N + i);
      if (cov * 255 <= data[o]) continue;
      data[o] = Math.round(cov * 255);
      const u = cos * x + sin * z, v = cos * z - sin * x;
      const crown = Math.max(0.28,
        1 - 2.8 * d * d,
        shoulder - 3.6 * ((u - 0.5) ** 2 + (v + 0.12) ** 2),
        0.64 - 3 * ((u + 0.29) ** 2 + (v - 0.41) ** 2));
      data[o + 1] = Math.round(255 * Math.min(1, (c.topM / C.thickM) * crown));
    }
  }
  return data;
}
