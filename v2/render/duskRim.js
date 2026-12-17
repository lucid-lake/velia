// The low sun's rim and fill on a craft, a pilot or a crew (render/boat.js ambientAt adds it to every figure and hull it lights:
// the boats, the crews, the kayaks, the gliders and their pilots). Into a low sun a figure is seen from its shaded side: the
// bright sky round the sun's bearing (up: the sine of the sky it takes) wrapped round it (rim its share: a face across the sun
// takes a quarter, one turned to it all) and the sky's light added (fill), so a wing's underside and a crew's shirts keep their
// colour. In under the sun's deg[0]°, whole from deg[1]° to deg[2]°, out by deg[3]° (the night is the moon's); none in a storm.
export const DUSK_RIM = Object.freeze({ deg: [8, 3, -3, -7], up: 0.06, rim: 2.5, fill: 1.0 });
const sinD = (deg) => Math.sin(deg * Math.PI / 180).toFixed(5);
export const DUSK_RIM_WGSL = `
fn duskRim(n: vec3f) -> vec3f {
  let s = normalize(F.sun.xyz);
  let w = (1.0 - smoothstep(${sinD(DUSK_RIM.deg[1])}, ${sinD(DUSK_RIM.deg[0])}, s.y)) * smoothstep(${sinD(DUSK_RIM.deg[3])}, ${sinD(DUSK_RIM.deg[2])}, s.y) * (1.0 - F.storm.x);
  if (w <= 0.0) { return vec3f(0.0); }
  let sh = normalize(vec3f(s.x, 0.0, s.z) + vec3f(1e-5, 0.0, 0.0)); let g = normalize(vec3f(sh.x, ${DUSK_RIM.up.toFixed(3)}, sh.z));
  let wrap = clamp(0.5 + 0.5 * dot(n, sh), 0.0, 1.0);
  return (duskGlow(g, skyRadiance(g)) * (${(Math.PI * DUSK_RIM.rim).toFixed(4)} * wrap * wrap) + LIGHT.sky.rgb * ${DUSK_RIM.fill.toFixed(3)}) * w;
}`;
