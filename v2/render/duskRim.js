// The low sun's rim and fill on a craft, a pilot or a crew (render/boat.js ambientAt adds it to every figure and hull it lights:
// the boats, the crews, the kayaks, the gliders and their pilots). Into a low sun a figure is seen from its shaded side: the
// bright sky round the sun's bearing (up: the sine of the sky it takes) wrapped round it (rim its share: a face across the sun
// takes half, one turned to it all; the wrap's power `wrapPow`: a wide warm rim round a pilot's suit, not a thin line) and the sky's light added (fill), so a wing's underside and a crew's shirts keep their
// colour; back: the low sun's light every face takes (its glitter on the lake and the lit haze round the figure: the side away
// from the sun keeps a warm read, not a black cut-out; only with the sun up, over backDeg). In under the sun's deg[0]°, whole from deg[1]° to deg[2]°, out by deg[3]° (the night is the moon's); none in a storm.
export const DUSK_RIM = Object.freeze({ deg: [8, 3, -3, -7], up: 0.06, rim: 2.5, wrapPow: 1.0, fill: 1.0, back: 2.0, backDeg: [-0.5, 1.5] });
const sinD = (deg) => Math.sin(deg * Math.PI / 180).toFixed(5);
// rimGlow: the share of the glow's rim and back light a surface takes (the sky's fill stays whole); a pipeline lowers it where the
// glow would light a matte or dark material as if the whole sky were the sunset's band (render/gliderLook.js CRAFT_RIM)
export const DUSK_RIM_WGSL = `
// Deck and sailing kit see only a narrow band of bright horizon. Keep the
// ordinary sky fill and direct sun, including the boat's own shadows.
const SLOOP_RIM = 0.15;
var<private> rimGlow: f32 = 1.0;
fn duskRim(n: vec3f) -> vec3f {
  let s = normalize(F.sun.xyz);
  let w = (1.0 - smoothstep(${sinD(DUSK_RIM.deg[1])}, ${sinD(DUSK_RIM.deg[0])}, s.y)) * smoothstep(${sinD(DUSK_RIM.deg[3])}, ${sinD(DUSK_RIM.deg[2])}, s.y) * (1.0 - F.storm.x);
  if (w <= 0.0) { return vec3f(0.0); }
  let sh = normalize(vec3f(s.x, 0.0, s.z) + vec3f(1e-5, 0.0, 0.0)); let g = normalize(vec3f(sh.x, ${DUSK_RIM.up.toFixed(3)}, sh.z));
  let wrap = clamp(0.5 + 0.5 * dot(n, sh), 0.0, 1.0);
  return (duskGlow(g, skyRadiance(g)) * (${(Math.PI * DUSK_RIM.rim).toFixed(4)} * pow(wrap, ${DUSK_RIM.wrapPow.toFixed(2)}) + ${(Math.PI * DUSK_RIM.back).toFixed(4)} * smoothstep(${sinD(DUSK_RIM.backDeg[0])}, ${sinD(DUSK_RIM.backDeg[1])}, s.y)) * rimGlow + LIGHT.sky.rgb * ${DUSK_RIM.fill.toFixed(3)}) * w;
}`;
