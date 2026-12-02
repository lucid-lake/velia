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
export const SNOW = Object.freeze({
  aspectM: 250,          // a north face's line under the day's line (the floor too)
  southM: 100,           // a south face's line over the day's line
  fullM: 150,            // from the line to full cover
  cavityM: 80,           // ± by the bake's cavity (−1 gully … +1 ridge): gullies and bowls hold it
  noiseM: [60, 20],      // patchiness: a 500 m and a 30 m value noise (± m)
  slope: [0.32, 0.5],    // 1 − n.y: no snow past these (the cliffs)
});

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// snowCover({ elev, n: [nx, ny, nz] (unit, +y up, −z north), cavity (−1..1), noise: [big, small, fine] (−1..1) },
//   season { snowLine }) → 0..1
export function snowCover({ elev, n, cavity = 0, noise = [0, 0, 0] }, season) {
  const slope1 = 1 - n[1];
  const northness = -n[2] / Math.max(Math.hypot(n[0], n[2]), 1e-6) * smoothstep(0.02, 0.15, slope1);   // the facing (−1 south … +1 north), faded out on flat ground
  const floor = season.snowLine - SNOW.aspectM;
  const line = Math.max(floor, season.snowLine - Math.max(northness, 0) * SNOW.aspectM + Math.max(-northness, 0) * SNOW.southM + cavity * SNOW.cavityM
    + noise[0] * SNOW.noiseM[0] + noise[1] * SNOW.noiseM[1]);
  return smoothstep(line, line + SNOW.fullM, elev) * (1 - smoothstep(SNOW.slope[0], SNOW.slope[1], slope1 + noise[2] * 0.05));
}

// the same rule in WGSL (needs vnoise from NOISE_WGSL); snowLine: the day's line (TU.season.x)
export const SNOW_WGSL = `
fn snowCover(elev: f32, n: vec3f, cavity: f32, p: vec2f, snowLine: f32) -> f32 {
  let slope1 = 1.0 - n.y;
  let northness = -n.z / max(length(n.xz), 1e-6) * smoothstep(0.02, 0.15, slope1);
  let nBig = vnoise(p * 0.0021) * 2.0 - 1.0; let nSmall = vnoise(p * 0.031) * 2.0 - 1.0; let nFine = vnoise(p * 0.23) * 2.0 - 1.0;
  let line = max(snowLine - ${SNOW.aspectM.toFixed(1)}, snowLine - max(northness, 0.0) * ${SNOW.aspectM.toFixed(1)} + max(-northness, 0.0) * ${SNOW.southM.toFixed(1)} + cavity * ${SNOW.cavityM.toFixed(1)}
    + nBig * ${SNOW.noiseM[0].toFixed(1)} + nSmall * ${SNOW.noiseM[1].toFixed(1)});
  return smoothstep(line, line + ${SNOW.fullM.toFixed(1)}, elev) * (1.0 - smoothstep(${SNOW.slope[0].toFixed(2)}, ${SNOW.slope[1].toFixed(2)}, slope1 + nFine * 0.05));
}`;
