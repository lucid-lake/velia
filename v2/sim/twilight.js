// The twilight sky's colour (look/twilight-sky): pure numbers and the JS twin of render/sky.js TWILIGHT_SKY_WGSL.
//
// Why. The sky-view LUT (Hillaire 2020) carries single scattering and an isotropic multiple-scattering term lit by the sun
// at each point. Past the sun's −6° the air over the eye stands in the planet's shadow, and the model's multiple scattering
// there goes with it, so the sky the LUT leaves is the single-scattered sunlight that skims the far limb: a deep red line
// along the whole western horizon over a sky that is nearly black. Real nautical twilight is the opposite: the light that
// is left is mostly scattered twice (from the sunlit air high up into the shadowed air), blue because the Chappuis band of
// ozone eats the orange (Hulburt 1953, confirmed by Lange et al. 2023); the zenith fades about 1.1–1.5 mag a degree from
// the sun's −5° and reaches the night's level near −15° (Patat et al. 2006, Paranal, a dry high site); the warm light is a
// low arch toward the sun's bearing only, orange to pale yellow, that narrows and thins as the sun sinks; the eastern sky
// is dark blue with the Earth's shadow. The night exposure (sim/exposure.js nightGain) then lifts that red line × 24 and the
// night dim (render/grade.js TWILIGHT.night) darkens the sky over it more than at the horizon, so the band read as a stripe.
//
// What. Over the twilight (the sun from +1° down to −18°) every sky reader passes the LUT's colour through twilightSky():
//   1. the recolour: the LUT's own luminance kept, its chromaticity replaced by a twilight map: an arch toward the sun's
//      bearing, orange low, pale yellow over it, blue everywhere else; the arch's height is warmH × a lobe in azimuth (half at
//      warmDeg off the sun's bearing), and both shrink as the sun sinks. Its share comes in from the sun's +0.5° to −6° (the day and the golden
//      hour keep the LUT's colours) and holds to the night.
//   2. the missing second-order light: a fill (fill × the airglow's zenith level) in the same chromaticity map (blue over
//      most of the sky, warm and pale low toward the sun, so it never greys the arch to mauve), brighter toward the sun's
//      bearing and low down, darker low in the east (the Earth's shadow), in from the sunset, halving every 2° of the sun's
//      fall and gone by −18° (the deep night's own look is untouched).
// Units: the sky's HDR scale (a noon zenith is about 1). Directions: x east, y up, z south.

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerpKnots = (K, x) => {   // K: [[elev, value]…] in falling elevation; clamped at both ends, linear between
  if (x >= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (x >= K[i][0]) { const t = (K[i - 1][0] - x) / (K[i - 1][0] - K[i][0]); return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * t; }
  return K[K.length - 1][1];
};

export const TWILIGHT_SKY = Object.freeze({
  on: [0.5, -6],                  // the recolour's share comes in over these sun elevations (deg): about half by the civil twilight's middle
                                  // (the LUT's own purple light and orange arch still show), whole in the nautical twilight, where the LUT fails
  recolour: 0.85,                 // its share at full
  warm: [1.0, 0.48, 0.18],        // linear sRGB chromaticities (normalised to unit luminance in use): the arch's orange,
  pale: [1.0, 0.85, 0.68],         // the pale yellow over it,
  blue: [0.26, 0.40, 1.0],        // the twilight blue (the airglow's zenith colour, NIGHT.airColour, is next to it)
  warmDeg: [[-1, 70], [-6, 50], [-12, 30]],     // the warm sector's half width (deg of azimuth at half weight) by the sun's elevation
  warmH: [[-1, 0.18], [-6, 0.1], [-12, 0.045]], // the warm band's e-folding height (sine of the view's elevation)
  stops: [0.3, 1.3, 1.6, 4.0],    // along u = the view's height / (warmH × the lobe): warm under stops[0], into pale by stops[1], pale into blue
                                  // over stops[2..3]; only neighbours mix (orange, pale yellow, blue: never orange on blue, which reads mauve)
  fill: 0.064,                    // the fill at its peak (the sun at fillOn[1]), × NIGHT.airglow (the drawn sky takes the whole of it)
  fillOn: [-2, -7],               // the fill comes in over these sun elevations (deg)
  fillTau: 2.9,                   // then falls as exp((e − fillOn[1]) / fillTau): half every 2° (the real zenith falls about 3 × a degree:
                                  // Patat et al. 2006; the game's night exposure is held, so the fall is kept gentler and ends in the night's own sky)
  fillOff: [-15, -18],            // and is gone by the end of the astronomical twilight
  fillSun: 0.35,                  // its lift toward the sun's bearing (1 ± this)
  fillLow: [0.7, 0.4, 0.3],       // its height shape: base + low × exp(−h / sine)
});

export const twilightShare = (elevDeg, T = TWILIGHT_SKY) => smooth(T.on[0], T.on[1], elevDeg) * T.recolour;
export const fillLevel = (elevDeg, T = TWILIGHT_SKY) => smooth(T.fillOn[0], T.fillOn[1], elevDeg) * Math.exp(Math.min(0, elevDeg - T.fillOn[1]) / T.fillTau)
  * (1 - smooth(T.fillOff[0], T.fillOff[1], elevDeg)) * T.fill;
export const warmHalfDeg = (elevDeg, T = TWILIGHT_SKY) => lerpKnots(T.warmDeg, elevDeg);
export const warmHeight = (elevDeg, T = TWILIGHT_SKY) => lerpKnots(T.warmH, elevDeg);
// the exponent p for which cos(a)^p = 0.5 at the sector's half width
export const warmPow = (elevDeg, T = TWILIGHT_SKY) => Math.log(0.5) / Math.log(Math.cos(warmHalfDeg(elevDeg, T) * Math.PI / 180));

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const unitLum = (c) => { const y = lum(c); return c.map((v) => v / y); };

// the JS twin of twilightSky(d, c): d the view's unit direction, sun the sun's unit direction, c the LUT's HDR colour;
// airglow: NIGHT.airglow (the fill's unit)
export function twilightSky(d, sun, c, airglow, T = TWILIGHT_SKY) {
  const e = Math.asin(Math.max(-1, Math.min(1, sun[1]))) * 180 / Math.PI;
  const k = twilightShare(e, T), fl = fillLevel(e, T);
  if (k <= 0) return c.slice();   // as the WGSL: the fill comes in under the recolour (fillOn[0] ≤ on[0])
  const h = Math.max(d[1], 0);
  const hl = Math.hypot(d[0], d[2]) || 1, sl = Math.hypot(sun[0], sun[2]) || 1;
  const ca = (d[0] * sun[0] + d[2] * sun[2]) / (hl * sl);
  const p = warmPow(e, T), hw = warmHeight(e, T);
  const lobe = Math.max(ca, 0) ** p;
  const u = h / Math.max(hw * lobe, 1e-4);
  const wW = 1 - smooth(T.stops[0], T.stops[1], u), wB = smooth(T.stops[2], T.stops[3], u), wP = Math.max(1 - wW - wB, 0);
  const W = unitLum(T.warm), P = unitLum(T.pale), B = unitLum(T.blue);
  const tint = B.map((b, i) => W[i] * wW + P[i] * wP + b * wB);
  const Y = lum(c);
  const shape = (1 + T.fillSun * ca) * (T.fillLow[0] + T.fillLow[1] * Math.exp(-h / T.fillLow[2]));
  return c.map((v, i) => v + (Y * tint[i] - v) * k + tint[i] * fl * airglow * shape);
}
