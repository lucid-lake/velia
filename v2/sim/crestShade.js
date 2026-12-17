// The west crest's shadow at sunset: the alpenglow's line. Pure; render/sky.js writes the WGSL from these numbers (crestLit there).
//
// The shadow map covers the ground near the eye. At a July sunset the thing that shades the lake's far shore is 20 to 35 km from
// it: the Sierra crest west of the lake, 600 to 1,060 m over the water. With the sun 4° up its shadow lies on the west shore; at
// 2° it has crossed the lake; from then to the sunset its edge climbs the east shore's slopes, the peaks the last to hold the
// warm light over a blue shade. That line is the alpenglow.
//
// The crest as the sun sees it on the map's day (the sun sets between azimuth 296° and 301°): the basin cut into strips along the
// bearing `azDeg`, `stripM` wide, the first centred `b0` m across it (b = x cos az + z sin az, the world's x east and z south);
// in each strip the one point west of the lake that shades farthest at a sun 1.2° up: its height over the lake (m) and its place
// along the bearing (a = −x sin az + z cos az: m downstream of the island, away from the sun). Made from the terrain's heights
// (tests/crest-shade.test.mjs marches the terrain and holds the table to it).
//   lowDeg   the sun's heights over which the shadow comes in (none over lowDeg[1]°: the day's ground is the shadow map's alone)
//   nearDeg  the sun's bearing off azDeg (deg) within which the table stands (whole inside nearDeg[0], none past nearDeg[1]: the dawn
//            and the day have the sun elsewhere)
//   soft     the edge's half width: soft[0] m plus soft[1] × the distance from the crest (the sun's disc is half a degree wide)
export const CREST = Object.freeze({ azDeg: 299, b0: -16500, stripM: 2500, lowDeg: [6, 9], nearDeg: [10, 25], soft: [30, 0.0047], earthM: 6360e3,
  strips: Object.freeze([[467, 0], [1014, -150], [1063, -750], [1040, -600], [1042, -750], [878, -600], [886, -3750], [881, -1950], [739, -4350], [710, -13800], [710, -13800], [758, -18600],
    [637, -17100], [751, -24900], [652, -25350], [729, -28800], [652, -17550], [708, -18450], [599, -17700], [460, -15300], [549, -750], [961, -9150], [1052, -7500]].map(Object.freeze)) });
const DEG = Math.PI / 180, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the crest's bearing: the unit vector toward the sun on the ground (x east, z south) and the one across it
export const crestAxes = (C = CREST) => ({ sun: [Math.sin(C.azDeg * DEG), -Math.cos(C.azDeg * DEG)], across: [Math.cos(C.azDeg * DEG), Math.sin(C.azDeg * DEG)] });
// The height (m over the lake) under which a point at (x, z) is in the crest's shadow, with the sun at elevation sine sunY: the
// strip's crest, lowered by the sun's slope over the way from it and by the planet's curve; −Infinity before the crest
function shadowTop(k, a, tanE, C) {
  const [H, a0] = C.strips[Math.min(Math.max(k, 0), C.strips.length - 1)], d = a - a0;
  return d <= 0 ? -Infinity : H - d * tanE - d * d / (2 * C.earthM);
}
// The sun's share (0 in the crest's shadow … 1 lit) on a point p = [x, y, z] (y m over the lake) for the sun's unit direction s
// (x east, y up, z south): the JS twin of the WGSL crestLit
export function crestLit(p, s, C = CREST) {
  const { sun, across } = crestAxes(C), sl = Math.hypot(s[0], s[2]) || 1, elev = Math.asin(Math.max(-1, Math.min(1, s[1]))) / DEG;
  const off = Math.acos(Math.max(-1, Math.min(1, (s[0] * sun[0] + s[2] * sun[1]) / sl))) / DEG;
  const w = (1 - ss(C.lowDeg[0], C.lowDeg[1], elev)) * (1 - ss(C.nearDeg[0], C.nearDeg[1], off));
  if (w <= 0) return 1;
  const a = -(p[0] * sun[0] + p[2] * sun[1]), f = (p[0] * across[0] + p[2] * across[1] - C.b0) / C.stripM, k = Math.floor(f), tanE = s[1] / sl;
  const edge = (i) => { const top = shadowTop(i, a, tanE, C); if (top === -Infinity) return 1; const sw = C.soft[0] + C.soft[1] * (a - C.strips[Math.min(Math.max(i, 0), C.strips.length - 1)][1]); return ss(top - sw, top + sw, p[1]); };
  const lit = edge(k) + (edge(k + 1) - edge(k)) * (f - k);
  return 1 - w * (1 - lit);
}

// The alpenglow's light. The model's sun through the horizon's air is a deep red a hundredth of noon's: on dark needles and soil
// it reads as a dull brown, level with the shade beside it. The last light on a mountain is the sun's and the bright warm sky's
// round it together, many times scattered: a pink orange, brighter than the shade by stops. With the sun under deg[1]° (whole
// under deg[0]°) the land's sun light is drawn `soften` of the way to its own grey and × `gain`, rising to × `last` as the sun
// falls from lastDeg[0]° to lastDeg[1]° (the ground and the trees; the crest's shadow above cuts it to the lit slopes).
export const ALPENGLOW = Object.freeze({ deg: [2, 5], gain: 3.2, last: 9, lastDeg: [1.5, -0.5], soften: 0.3 });
export const alpenglowShare = (elevDeg, A = ALPENGLOW) => 1 - ss(A.deg[0], A.deg[1], elevDeg);
// the land's sun light c = [r, g, b] with the alpenglow on it, for the sun's elevation (deg): the JS twin of the WGSL lowSunLand
export function lowSunLand(c, elevDeg, A = ALPENGLOW) {
  const w = alpenglowShare(elevDeg, A), Y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], g = A.gain + (A.last - A.gain) * (1 - ss(A.lastDeg[1], A.lastDeg[0], elevDeg));
  return c.map((x) => (x + (Y - x) * A.soften * w) * (1 + (g - 1) * w));
}
