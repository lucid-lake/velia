// The ground's summer snow: one rule for the terrain's bake and its draw (WGSL), with a JS twin for the tests.
//
// Early July at Tahoe the winter's snow lingers only in patches above about 2,750 m, mostly in north and northeast
// facing gullies and bowls under the high crest (Freel Peak 3,317 m, Jobs Sister, Mt Tallac 2,955 m, Pyramid Peak
// 3,043 m); below that the slopes are bare granite, red fir and pine, manzanita and talus. The day's line
// (src/waters/*.json season.snowLine: 3,000 m on the July highlight, 2,850 m on mid-June's ?day=normal) is where a
// flat or south-facing slope starts to hold snow; a north face holds it SNOW.aspectM lower, a sunny south face SNOW.southM higher, a gully (the bake's cavity
// < 0) SNOW.cavityM lower, a ridge higher; two noises make it patchy. The line never drops under snowLine − aspectM
// (the floor: 2,750 m in July, 2,600 m in June), and the cover reaches full SNOW.fullM above the line (2,900 m on a
// north face in July). Slopes past 1 − n.y ≈ 0.32–0.5 shed it (the cliffs stay granite).
// Seen from far a pixel spans many gullies and noise cells (its footprint fp, m): the gully's lower line, the 30 m and the 4 m noise
// fade out over SNOW.fpM, and the line's ramp widens by the half range they and the slope's own rise across the footprint spread it
// (SNOW.spread), so a far pixel takes the snow's share of its ground, not one gully's: no 1 px white streaks breaking into dashes.
export const SNOW = Object.freeze({
  aspectM: 250,          // a north face's line under the day's line (the floor too)
  southM: 100,           // a south face's line over the day's line
  fullM: 150,            // from the line to full cover
  cavityM: 80,           // ± by the bake's cavity (−1 gully … +1 ridge): gullies and bowls hold it
  noiseM: [60, 20],      // patchiness: a 500 m and a 30 m value noise (± m)
  slope: [0.32, 0.5],    // 1 − n.y: no snow past these (the cliffs)
  fpM: [8, 30],          // the footprint (m) over which the gully and the 30 m and 4 m noise fade to their mean
  spread: 0.25,           // the share of their half range (and of the footprint's rise) the line's ramp widens by on each side
  slopeW: 0.05,          // the cliffs' cut widened by this on each side at a far footprint (the 4 m noise's half range in it)
});

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// snowCover({ elev, n: [nx, ny, nz] (unit, +y up, −z north), cavity (−1..1), noise: [big, small, fine] (−1..1), fp: the footprint (m) },
//   season { snowLine }) → 0..1
export function snowCover({ elev, n, cavity = 0, noise = [0, 0, 0], fp = 0 }, season) {
  const slope1 = 1 - n[1];
  const northness = -n[2] / Math.max(Math.hypot(n[0], n[2]), 1e-6) * smoothstep(0.02, 0.15, slope1);   // the facing (−1 south … +1 north), faded out on flat ground
  const k = smoothstep(SNOW.fpM[0], SNOW.fpM[1], fp), keep = 1 - k;
  const half = SNOW.spread * (k * (SNOW.cavityM + SNOW.noiseM[1]) + fp * Math.hypot(n[0], n[2]) / Math.max(n[1], 1e-4));
  const floor = season.snowLine - SNOW.aspectM;
  const line = Math.max(floor, season.snowLine - Math.max(northness, 0) * SNOW.aspectM + Math.max(-northness, 0) * SNOW.southM + keep * (cavity * SNOW.cavityM + noise[1] * SNOW.noiseM[1])
    + noise[0] * SNOW.noiseM[0]);
  return smoothstep(Math.max(line - half, floor), line + SNOW.fullM + half, elev)
    * (1 - smoothstep(SNOW.slope[0] - k * SNOW.slopeW, SNOW.slope[1] + k * SNOW.slopeW, slope1 + keep * noise[2] * 0.05));
}

// the same rule in WGSL (needs vnoise from NOISE_WGSL); snowLine: the day's line (TU.season.x); fp: the footprint (m)
export const SNOW_WGSL = `
fn snowCover(elev: f32, n: vec3f, cavity: f32, p: vec2f, snowLine: f32, fp: f32) -> f32 {
  let slope1 = 1.0 - n.y;
  let northness = -n.z / max(length(n.xz), 1e-6) * smoothstep(0.02, 0.15, slope1);
  let k = smoothstep(${SNOW.fpM[0].toFixed(1)}, ${SNOW.fpM[1].toFixed(1)}, fp); let keep = 1.0 - k;
  let half = ${SNOW.spread.toFixed(2)} * (k * ${(SNOW.cavityM + SNOW.noiseM[1]).toFixed(1)} + fp * length(n.xz) / max(n.y, 1e-4));
  let nBig = vnoise(p * 0.0021) * 2.0 - 1.0;
  var nSmall = 0.0; var nFine = 0.0;
  if (keep > 0.0) { nSmall = vnoise(p * 0.031) * 2.0 - 1.0; nFine = vnoise(p * 0.23) * 2.0 - 1.0; }
  let floor = snowLine - ${SNOW.aspectM.toFixed(1)};
  let line = max(floor, snowLine - max(northness, 0.0) * ${SNOW.aspectM.toFixed(1)} + max(-northness, 0.0) * ${SNOW.southM.toFixed(1)} + keep * (cavity * ${SNOW.cavityM.toFixed(1)} + nSmall * ${SNOW.noiseM[1].toFixed(1)})
    + nBig * ${SNOW.noiseM[0].toFixed(1)});
  return smoothstep(max(line - half, floor), line + ${SNOW.fullM.toFixed(1)} + half, elev)
    * (1.0 - smoothstep(${SNOW.slope[0].toFixed(2)} - k * ${SNOW.slopeW.toFixed(2)}, ${SNOW.slope[1].toFixed(2)} + k * ${SNOW.slopeW.toFixed(2)}, slope1 + keep * nFine * 0.05));
}`;
