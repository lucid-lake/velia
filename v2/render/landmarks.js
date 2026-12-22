// The landmarks and the shore flag on v2's frame.
//   The landmarks: the tea-house ruin on Fannette's summit and the waterfall's white ribbon streaming down the creek's bed and its
//     plunge foam (v1's src/landmarks.js geometry), and Vikingsholm at the bay's head (tools/vikingsholm.mjs), baked by
//     tools/v2-landmarks-bake.mjs → v2/assets/towns/landmarks.json; the materials in the shader: stoneMaterial (the stones'
//     MaterialX noise and the mortar's lines), the turf's grass and straw, the hewn logs' courses, the path's sand,
//     Vikingsholm's granite and shakes weathered far off (weathered), the waterfall's streaks scrolled by the
//     scene's time (uTime × 1.8) and its edge fade. The boulders are render/rocks.js's.
//   The shore flag (v1's src/shoreFlags.js): the pole on Vikingsholm's lawn and its cloth, flown from the local wind
//     (v2/sim/shoreFlags.js), the cloth written on the CPU each frame (27 vertices a flag).
// Lit as the shore is (render/towns.js SHORE_LIGHT_WGSL: v1's MeshStandardMaterial on v2's sky: the sun through the
// transmittance, the terrain's shadow, the sky's diffuse and reflection, the night's land light, the aerial perspective, the
// clouds in front). Two pipelines declared at load: the opaque set (the ruin, the house, the poles, the cloth: one draw for
// the landmarks, one for the poles, one for the cloth) and the blended waterfall (one draw, after the sky). Data after the
// first frame (a capture: before it); nothing is allocated a frame.
//   const LM = createLandmarks({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, errors, lite, onTrees })
//     lite (src/core/features.js landmarkDetail): a phone's parts, the fine ones left out (landmarkParts); onTrees(cell) hands the
//     forest the trees round Vikingsholm (render/forest.js setYard) once the file is in
//   landmarkParts(J, { lite }) → the file's parts a device draws (pure)
//   LM.load() after the first frame; await LM.prime() in a capture; LM.update({ wind, windT, waveT }) in fill();
//   LM.addParts(parts, { hide, key, live, cast }) a set drawn with the landmarks (the tea house, v1's ruin hidden; the hill launches;
//     the airfield's gliding club, render/airfieldParts.js, which casts); a key's set again replaces it; its CONTACT parts are drawn
//     blended after the sky (a soft shadow on the ground under a prop);
//   LM.draw(pass, c, { flags }) after the towns; LM.drawBlend(pass, c) after the sky
import { ATMO_WGSL, SKY_READ, AP_READ } from './sky.js';
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';
import { SHORE_LIGHT_WGSL } from './towns.js';
import { MX_NOISE_WGSL } from './wake.js';
import { createShoreFlagsSim, SHORE_FLAGS } from '../sim/shoreFlags.js';

export const LANDMARKS_FILE = new URL('../assets/towns/landmarks.json', import.meta.url);
import { MINDEN_GROUND } from './mindenGround.js';
const FLOATS = 16, STRIDE = FLOATS * 4;   // pos 3, normal 3, a (rgb, kind), b (rgb, roughness), uv 2
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

// MaterialX's 3-D Perlin noise (mx_perlin_noise_float: lookup3 on three ints, the 12-edge gradients, the quintic fade, the
// 0.982 scale), which v1's TSL mx_noise_float(vec3) is: about −1..1 (the 2-D one is wake.js's MX_NOISE_WGSL)
export const MX_NOISE3_WGSL = `
fn mxHash3(x: i32, y: i32, z: i32) -> u32 {
  var a = 0xdeadbeefu + (3u << 2u) + 13u; var b = a; var c = a;
  a += bitcast<u32>(x); b += bitcast<u32>(y); c += bitcast<u32>(z);
  c ^= b; c -= mxRot(b, 14u); a ^= c; a -= mxRot(c, 11u); b ^= a; b -= mxRot(a, 25u);
  c ^= b; c -= mxRot(b, 16u); a ^= c; a -= mxRot(c, 4u); b ^= a; b -= mxRot(a, 14u); c ^= b; c -= mxRot(b, 24u);
  return c;
}
fn mxGrad3(h0: u32, x: f32, y: f32, z: f32) -> f32 {
  let h = h0 & 15u; let u = select(y, x, h < 8u); let v = select(select(z, x, h == 12u || h == 14u), y, h < 4u);
  return select(u, -u, (h & 1u) != 0u) + select(v, -v, (h & 2u) != 0u);
}
fn mxNoise3(p: vec3f) -> f32 {
  let fl = floor(p); let X = i32(fl.x); let Y = i32(fl.y); let Z = i32(fl.z); let f = p - fl;
  let u = mxFade(f.x); let v = mxFade(f.y); let w = mxFade(f.z);
  let a = mix(mix(mxGrad3(mxHash3(X, Y, Z), f.x, f.y, f.z), mxGrad3(mxHash3(X + 1, Y, Z), f.x - 1.0, f.y, f.z), u),
              mix(mxGrad3(mxHash3(X, Y + 1, Z), f.x, f.y - 1.0, f.z), mxGrad3(mxHash3(X + 1, Y + 1, Z), f.x - 1.0, f.y - 1.0, f.z), u), v);
  let b = mix(mix(mxGrad3(mxHash3(X, Y, Z + 1), f.x, f.y, f.z - 1.0), mxGrad3(mxHash3(X + 1, Y, Z + 1), f.x - 1.0, f.y, f.z - 1.0), u),
              mix(mxGrad3(mxHash3(X, Y + 1, Z + 1), f.x, f.y - 1.0, f.z - 1.0), mxGrad3(mxHash3(X + 1, Y + 1, Z + 1), f.x - 1.0, f.y - 1.0, f.z - 1.0), u), v);
  return 0.982 * mix(a, b, w);
}`;

// the parts a device draws: every part, or on a phone (lite) all but the fine ones (the window frames, the carvings, the turf's
// fringe, the fence: tools/vikingsholm.mjs marks them)
export const landmarkParts = (J, { lite = false } = {}) => (lite ? J.parts.filter((p) => !p.fine) : J.parts);

const MORTAR = lin(0x8a867d);
export const WEATHER_FAR = 0.38;   // Vikingsholm's granite and shakes far off: their mean share of the albedo (weathered, below)
export const TEA_NIGHT = 0.15;   // the tea house's night trim (the fragment's tea kinds, below)
// an added set's contact shadow (kind CONTACT, blended): a dark patch laid on the ground, its uv −1..1 across its ellipse, its
// alpha the part's darkness (its rough slot) at the middle, fading from fall[0] to nothing at fall[1] of the radius
export const CONTACT = Object.freeze({ kind: 12, fall: Object.freeze([0.25, 1]) });
export const TEA_SKY = Object.freeze({ neutral: 0.85, tint: [1.0, 1.0, 0.98] });   // the tea house's sky light toward neutral (litTea, below)
// land() packs only the waterfall and foam into the blended range. addParts()
// contributes only black contact shadows. Share their materials and premultiplied
// output so the phone can skip compiling the opaque buildings a second time.
const BLEND_MATERIAL = `if (kind == 3u) {   // the waterfall: streaks falling downhill (v runs from the foot to the top), scrolled by the scene's time
    let streak = mxNoise(vec2f(v.uv.x * 9.0, v.uv.y * 5.0 + LMU.x * 1.8));
    let edge = smoothstep(0.0, 0.25, v.uv.x) * (1.0 - smoothstep(0.75, 1.0, v.uv.x));   // Safari: no reversed edges
    A = mix(v.b.rgb, v.a.rgb, streak * 0.5 + 0.5);
    alpha = edge * (0.55 + 0.35 * streak);
  } else if (kind == 4u) {   // the plunge foam
    alpha = 0.6;
  } else if (kind == ${CONTACT.kind}u) {   // a prop's contact shadow (CONTACT): dark, soft to its rim
    alpha = v.b.w * (1.0 - smoothstep(${CONTACT.fall[0].toFixed(2)}, ${CONTACT.fall[1].toFixed(2)}, length(v.uv)));
  }`;
const BLEND_RETURN = `let a = clamp(alpha, 0.0, 1.0); return vec4f(col * a, a);`;

const commonSource = (fs, phoneBlend) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
@group(2) @binding(0) var tShadowT: texture_depth_2d;
@group(2) @binding(1) var sShadowT: sampler_comparison;
${SHADOW_STRUCT}
@group(2) @binding(2) var<uniform> SH: Shadow;
@group(2) @binding(3) var<uniform> LMU: vec4f;   // x: the scene's time (s, v1's uTime)
${SHADOW_READ('tShadowT', 'sShadowT')}
${MX_NOISE_WGSL}
${phoneBlend ? '' : `${MX_NOISE3_WGSL}
const WEATHER_FAR = ${WEATHER_FAR.toFixed(3)};
const TEA_NIGHT = ${TEA_NIGHT.toFixed(3)}; const TEA_SKY_NEUTRAL = ${TEA_SKY.neutral.toFixed(3)}; const TEA_SKY_TINT = vec3f(${TEA_SKY.tint.map((x) => x.toFixed(3)).join(', ')});`}
struct VI { @location(0) p: vec3f, @location(1) n: vec3f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) uv: vec2f }
struct VO { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) uv: vec2f }
@vertex fn vs(v: VI) -> VO {
  var o: VO; o.pos = F.viewProj * vec4f(v.p, 1.0); o.world = v.p; o.n = v.n; o.a = v.a; o.b = v.b; o.uv = v.uv; return o;
}
${SHORE_LIGHT_WGSL}
// v1's MeshStandardMaterial under v2's light (render/towns.js's shore, above the water), then the air and the clouds in front
fn lit(p: vec3f, nIn: vec3f, A: vec3f, rough: f32, px: vec2f) -> vec3f {
  let s = normalize(F.sun.xyz); let V = normalize(F.cam.xyz - p);
  let n = nIn;
  let nl = max(dot(n, s), 0.0);
  var shadow = 0.0; if (nl > 0.001) { shadow = shadowAt(p, nl); }
  let eSky = LIGHT.sky.rgb + nightLand();
  let eSun = sunLand(p, s) * nl * shadow;
  let E = eSun + (skyIrr(n) + eSky * (0.5 + 0.5 * n.y)) * SKY_K;
  var out = aerial(A * E / PI + shoreSpec(n, V, s, A, rough, 0.0, eSun), px, p);
  let toP = p - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }
  return out;
}
`;

const PHONE_BLEND = `@fragment fn fs(v: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let p = v.world; let kind = u32(round(v.a.w));
  var n = normalize(v.n); if (!ff) { n = -n; }
  var A = v.a.rgb; var alpha = 1.0;
  ${BLEND_MATERIAL}
  var col = lit(p, n, A, v.b.w, v.pos.xy);
  if (kind == ${CONTACT.kind}u) { col = vec3f(0.0); }
  ${BLEND_RETURN}
}`;

export const LANDMARKS_WGSL = (fs, blend, lite = false) => {
  if (blend && lite) return commonSource(fs, true) + PHONE_BLEND;
  return commonSource(fs, false) + `// the tea house's light (its kinds 5, 6): lit()'s, with the sky's share and its reflection turned toward neutral. In shade this
// light is the sky's alone, about 2.5 × bluer than red, and the pale granite turned blue; the photos show it a neutral grey in
// shade as in sun (a camera's white balance; the eye's too), so TEA_SKY_NEUTRAL of the sky's colour goes to its luminance, a
// touch warm; the sun's share, the air in front and the clouds stay as lit()'s
fn litTea(p: vec3f, n: vec3f, A: vec3f, rough: f32, px: vec2f) -> vec3f {
  let s = normalize(F.sun.xyz); let V = normalize(F.cam.xyz - p);
  let nl = max(dot(n, s), 0.0);
  var shadow = 0.0; if (nl > 0.001) { shadow = shadowAt(p, nl); }
  let eSky = LIGHT.sky.rgb + nightLand();
  let eSun = sunLand(p, s) * nl * shadow;
  let sky = (skyIrr(n) + eSky * (0.5 + 0.5 * n.y)) * SKY_K;
  let neutral = vec3f(dot(sky, vec3f(0.2126, 0.7152, 0.0722))) * TEA_SKY_TINT;
  let spec = shoreSpec(n, V, s, A, rough, 0.0, eSun);
  let specN = mix(spec, vec3f(dot(spec, vec3f(0.2126, 0.7152, 0.0722))), TEA_SKY_NEUTRAL);
  var out = aerial(A * (eSun + mix(sky, neutral, TEA_SKY_NEUTRAL)) / PI + specN, px, p);
  let toP = p - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }
  return out;
}
// Vikingsholm's granite and shakes weathered (× their albedo): patches a few m across (damp, lichen, the stones' own runs) and
// streaks down from the eaves and sills, along: m across the face. Near (sharp 1) a light touch over the stones' and shakes' own
// tones; far off (sharp 0), where those average to one flat pale grey that stood out as the brightest thing on the shore, all
// of it round WEATHER_FAR of the albedo, as the photos from the water show the house: a grey under the trees' shade
fn weathered(p: vec3f, along: f32, sharp: f32) -> f32 {
  let blot = mxNoise3(p * 0.45);
  let streak = mxNoise(vec2f(along * 0.5, p.y * 0.22));
  let mottle = 0.32 * blot + 0.14 * streak;
  return mix(0.948 + 0.2 * mottle, WEATHER_FAR + mottle, 1.0 - sharp);
}
${MINDEN_GROUND}
@fragment fn fs(v: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let p = v.world; let kind0 = u32(round(v.a.w));
  // the neutral-lit kinds (litTea, trimmed by night): the tea house's (render/teaHouse.js, a desktop's) and the Rubicon light's 5
  // stone (kind 1's, no courses), 6 plain (kind 0's); Vikingsholm's (tools/vikingsholm.mjs) 6 plain, 7 hewn logs, 8 granite
  // boulders in light mortar, 9 the turf, 10 the path's sand, 11 shakes in courses
  let tea = kind0 >= 5u; let kind = select(kind0, select(select(kind0, 0u, kind0 == 6u), 1u, kind0 == 5u), tea);
  var n = normalize(v.n); if (!ff) { n = -n; }   // v1's DoubleSide: the back face's normal turned to the viewer
  var A = v.a.rgb; var alpha = 1.0;
  if (kind == 13u) { A = valley(p.xz); } else if (kind == 1u) {          // v1's stoneMaterial: ≈ 0.4 m stones, the mortar's courses
    let blocks = mxNoise3(vec3f(p.x * 2.2, p.y * 3.5, p.z * 2.2));
    let mortar = select(smoothstep(0.55, 0.7, fract(p.y * 3.2) + blocks * 0.15), 0.0, tea);   // the tea house's stones are each a stone: no painted courses across them
    A = mix(mix(v.b.rgb, v.a.rgb, smoothstep(-0.4, 0.5, blocks)), vec3f(${MORTAR.map((x) => x.toFixed(6)).join(', ')}), mortar * 0.35);
    // Broken granite at the island summit. The foot below the floor is darker and more weathered.
    if (kind0 == 5u && distance(p.xz, vec2f(2.0, 0.0)) < 5.0) {
      let fp = max(length(dpdx(p)), length(dpdy(p)));
      let chips = mxNoise3(p * 10.8) * (1.0 - smoothstep(0.04, 0.14, fp));
      let grain = mxNoise3(p * 44.0) * (1.0 - smoothstep(0.012, 0.038, fp));
      // Vertical stains and lichen on the sheltered lower courses.
      let vein = mxNoise3(p*2.35);
      let stain = mxNoise3(p*vec3f(4.9,.69,4.9));
      let lichen = smoothstep(-.24,.21, mxNoise3(p*.90)+.73*vein-.2);
      let exposure = smoothstep(26.24,29.35,p.y+.51*vein+.22*stain);
      A *= mix(vec3f(.79,.78,.72),vec3f(.42,.48,.31),lichen*(1.-.84*exposure))
         * (.35+.65*exposure) * max(.36,.99+.49*stain+.31*vein);
      A *= (0.93 + 0.24 * blocks + 0.28 * chips + 0.35 * grain);
      A = max(A, vec3f(0.002));
      n = normalize(n + vec3f(chips, grain, -chips) * 0.14);
    }
  } else if (kind == 8u) {   // granite boulders laid in light mortar: irregular stones about 0.5 m (cells on the wall's face), each its own tone
    var h = vec2f(p.x * n.z - p.z * n.x + p.x * abs(n.y), p.y + p.z * abs(n.y)) / 0.5;
    // Fieldstone fractures interrupt the long straight mortar joints.
    let chipped = vec2f(mxNoise(h*2.7), mxNoise(h.yx*3.2));
    h += 0.136 * chipped;
    let c0 = floor(h); var d1 = 9.0; var d2 = 9.0; var cid = vec2f(0.0);
    for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
      let c = c0 + vec2f(f32(i), f32(j));
      let o = fract(sin(vec2f(dot(c, vec2f(127.1, 311.7)), dot(c, vec2f(269.5, 183.3)))) * 43758.55);
      let d = length(c + 0.15 + 0.7 * o - h);
      if (d < d1) { d2 = d1; d1 = d; cid = c; } else if (d < d2) { d2 = d; }
    } }
    let fw = max(fwidth(h.x) + fwidth(h.y), 1e-4); let sharp = 1.0 - smoothstep(0.15, 0.5, fw);
    let tone = fract(sin(dot(cid, vec2f(12.9898, 78.233))) * 43758.55);
    let rust = smoothstep(0.86, 0.9, fract(tone * 7.31));   // a few rust-tan stones among the grey (the photos' iron-stained granite)
    let stone = mix(mix(v.b.rgb, v.a.rgb, tone), mix(v.b.rgb, v.a.rgb, tone) * vec3f(1.25, 1.02, 0.72), rust) * (0.9 + 0.15 * mxNoise3(p * 3.0));
    let joint = 1.0 - smoothstep(0.016, 0.1, d2 - d1);
    let edge = 1.0 - smoothstep(0.04, 0.24, d2 - d1);
    let tangent = vec3f(n.z,0.,-n.x);
    n = normalize(n + sharp * (tangent * (chipped.x*.38 + .14*(tone-.5)) + vec3f(0.,chipped.y*.45+.24*edge,0.)));
    A = mix(mix(v.b.rgb, v.a.rgb, 0.5), mix(stone, vec3f(${MORTAR.map((x) => x.toFixed(6)).join(', ')}), joint * 0.26) * (1.0 - 0.36 * edge), sharp);
    A = mix(A, vec3f(${MORTAR.map((x) => x.toFixed(6)).join(', ')}), 0.08 * (1.0 - sharp));   // far off: the joints' mean
    A *= weathered(p, p.x * n.z - p.z * n.x, sharp);
  } else if (kind == 7u) {   // hewn logs: courses about 0.26 m, each its own tone and grain, rounded to a dark groove between them
    let cy = p.y / 0.26; let row = floor(cy); let c = fract(cy);
    let fw = max(fwidth(cy), 1e-4); let sharp = 1.0 - smoothstep(0.25, 0.7, fw);
    let round = mix(0.78, sin(c * 3.14159) * 0.5 + 0.5, sharp);
    let tone = 0.82 + 0.3 * fract(sin(row * 12.9898) * 43758.55);
    let grain = mxNoise3(vec3f(p.x * 0.6, row * 7.0, p.z * 0.6)) * 0.12;
    A = mix(v.b.rgb, v.a.rgb, clamp(round * tone + grain, 0.0, 1.2));
  } else if (kind == 9u) {   // the turf: green grass (a) and dry straw (b) in patches a few m across, clumps, streaks down the slope, the blades near
    let q = vec2f(p.x + p.y * 0.7, p.z - p.y * 0.7);
    let fw = max(fwidth(q.x) + fwidth(q.y), 1e-4); let sharp = 1.0 - smoothstep(0.03, 0.2, fw); let mid = 1.0 - smoothstep(0.15, 0.8, fw);
    let lush = smoothstep(-0.75, 0.05, mxNoise(q * 0.3) + 0.4 * mxNoise(q * 1.3));
    let clump = mxNoise(q * 1.9) * 0.5 + 0.5;
    let streak = mxNoise(vec2f(dot(p.xz, n.xz) * 6.0, dot(p.xz, vec2f(-n.z, n.x)) * 0.9 + p.y * 3.0)) * 0.5 + 0.5;
    let blade = fract(sin(dot(floor(q * 14.0), vec2f(12.9898, 78.233))) * 43758.55);
    let g = 0.5 + mid * (clump - 0.5) * 0.9 + sharp * ((blade - 0.5) * 0.35 + (streak - 0.5) * 0.4);
    A = mix(v.b.rgb, v.a.rgb, lush) * (0.55 + 0.9 * g);
    A = mix(A, v.b.rgb * 0.9, (1.0 - lush) * smoothstep(0.62, 0.85, clump) * 0.6 * mid);   // the dry clumps' straw
    A *= 1.0 + 0.4 * mxNoise(q * 0.55 + 3.1);   // tussocks and hollows a metre or two across: the turf's grain from the water
  } else if (kind == 11u) {   // weathered shakes: courses about 0.3 m up the slope, each shake its own tone, a dark shadow line under each course
    let cy = p.y / 0.3; let row = floor(cy); let c = fract(cy);
    let along = (p.x * n.z - p.z * n.x) / max(length(n.xz), 0.2);   // along the course: level across the slope
    let cell = floor(along / 0.22 + row * 0.5);
    let fw = max(fwidth(cy), 1e-4); let sharp = 1.0 - smoothstep(0.25, 0.7, fw);
    let tone = fract(sin(cell * 12.9898 + row * 78.233) * 43758.55);
    let line = smoothstep(0.0, 0.18, c);
    A = mix(mix(v.b.rgb, v.a.rgb, 0.7), mix(v.b.rgb, v.a.rgb, (0.55 + 0.45 * tone) * line), sharp) * weathered(p, along, sharp);
  } else if (kind == 10u) {   // the path's packed granite sand: grain near, worn tracks along it
    let fw = max(fwidth(p.x) + fwidth(p.z), 1e-4); let sharp = 1.0 - smoothstep(0.05, 0.3, fw);
    let grain = fract(sin(dot(floor(p.xz * 30.0), vec2f(12.9898, 78.233))) * 43758.55);
    A = mix(v.b.rgb, v.a.rgb, clamp(0.6 + 0.4 * mxNoise(p.xz * 0.9) + 0.25 * (grain - 0.5) * sharp, 0.0, 1.0));
  } else ${BLEND_MATERIAL}
  // Vikingsholm. Tree-filtered skylight across the lake facade. Work in
  // metres so the silvered shakes and the stains stay fixed under a pan.
  let vikingsholm = tea && distance(p.xz, vec2f(-549.,217.)) < 54.;
  if (vikingsholm) {
    let across = dot(p.xz - vec2f(-549.,217.),vec2f(.4354,.9002));
    let wall = dot(p.xz - vec2f(-549.,217.),vec2f(.9002,-.4354));
    let q = vec2f(across, p.y + wall * .45);
    let dap = mxNoise(q*.31) + .58*mxNoise(q*.81) + .33*mxNoise(q*2.7);
    let canopyLight = smoothstep(-.22,.48,dap);
    let drip = mxNoise(q * vec2f(4.2,.24));
    let wear = mxNoise3(p*3.3);
    let base = smoothstep(3.5,6.35,p.y + .58*wear);
    let eaves = 1.-smoothstep(9.68,11.54,p.y+.28*drip);
    if (kind == 10u) {
      // The packed footpath crosses the same tree shade as the lawn.
      A *= .33 + .14 * mxNoise(p.xz*1.6);
    } else if (kind == 8u) {
      A *= mix(vec3f(.44,.49,.35),vec3f(1.23,1.18,1.09),base);
      A *= (0.59 + .41*eaves) * (1.0 + .32*drip + .32*wear);
    } else if (kind == 11u) {
      let grain = mxNoise(vec2f(across*6.,p.y*.89));
      A *= vec3f(1.56,1.50,1.39) * (1. + .46*grain + .41*wear);
      A *= .58 + .42 * smoothstep(10.9,12.6,p.y + .45*drip);
    } else if (kind == 7u || kind0 == 6u) {
      let glass = v.b.w > 0.49 && v.b.w < .51;
      if (glass) {
        A *= vec3f(.36,.45,.49) * (.76 + .6*wear);
      } else {
        let ash = dot(A,vec3f(.3,.6,.1));
        A = mix(A,vec3f(ash),.37) * (.62 + .28*drip + .22*wear);
      }
    }
    A *= (.74 + .48*canopyLight) * (1.0 + .19 * mxNoise3(p*13.));
  }
  var col: vec3f; if (tea) { col = litTea(p, n, A, v.b.w, v.pos.xy); } else { col = lit(p, n, A, v.b.w, v.pos.xy); }
  if (kind == ${CONTACT.kind}u) { col = vec3f(0.0); }   // a shadow only takes light away (the ground behind it keeps its own haze)
  // Soft pools along the facade at dusk, preserving the dark roof and glazing.
  if (vikingsholm && (kind==8u || kind==11u || kind==7u || kind0==6u)) {
    let x = dot(p.xz - vec2f(-549.,217.),vec2f(.4354,.9002));
    let wash = .58+.42*pow(.5+.5*cos(.79*x),2.);
    let window = v.b.w>.49 && v.b.w<.51 && (kind==7u || kind0==6u);
    let uplight = vec3f(1.,.71,.43)*wash*smoothstep(3.3,5.6,p.y)*(1.-smoothstep(7.6,12.2,p.y));
    let skyFill = vec3f(.46,.58,.78)*(.35+.65*max(n.y,0.));
    let dusk = 1.-smoothstep(-.08,.06,normalize(F.sun.xyz).y);
    col += A * (.078*uplight+.056*skyFill)*select(1.,.14,window)*dusk;
  }
  // the tea house by night: this shore light lifts a pale wall about ten times the terrain's own night (its sky term and the land
  // lift), so the pale granite glowed over the dark island; trimmed back to the day's ratio to the rock round it, under a sun
  // −7° to +1° (an ascending smoothstep: Safari)
  if (tea) { col *= mix(1.0, TEA_NIGHT, 1.0 - smoothstep(-0.12, 0.02, normalize(F.sun.xyz).y)); }
  ${blend ? BLEND_RETURN : 'return vec4f(col, 1.0);'}
}`;
};

export function createLandmarks({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', errors = [], seed = 1, lite = false, onTrees = null }) {
  const FR = GPUShaderStage.FRAGMENT, VX = GPUShaderStage.VERTEX;
  const bgl = device.createBindGroupLayout({ label: 'landmarks', entries: [{ binding: 0, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 1, visibility: FR, sampler: { type: 'comparison' } },
    { binding: 2, visibility: FR, buffer: { type: 'uniform' } }, { binding: 3, visibility: FR | VX, buffer: { type: 'uniform' } }] });
  const uni = new Float32Array(4), uBuf = device.createBuffer({ label: 'landmarks-u', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const bg = device.createBindGroup({ label: 'landmarks', layout: bgl, entries: [{ binding: 0, resource: shadow.view }, { binding: 1, resource: shadow.sampler }, { binding: 2, resource: { buffer: shadow.buffer } }, { binding: 3, resource: { buffer: uBuf } }] });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const buffers = [{ arrayStride: STRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x4' }, { shaderLocation: 3, offset: 40, format: 'float32x4' }, { shaderLocation: 4, offset: 56, format: 'float32x2' }] }];
  const mO = reg.shader('landmarks', LANDMARKS_WGSL(frameStruct, false)), mB = reg.shader('landmarks-blend', LANDMARKS_WGSL(frameStruct, true, lite));
  reg.add('landmarks', { layout, vertex: { module: mO, entryPoint: 'vs', buffers }, fragment: { module: mO, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const over = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('landmarks-blend', { layout, vertex: { module: mB, entryPoint: 'vs', buffers }, fragment: { module: mB, entryPoint: 'fs', targets: [{ ...hdrTarget, blend: over }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });

  // the casting sets' depth into the terrain's sun shadow (render/shadow.js addCaster): a desktop's (lite: none)
  const castBGL = lite ? null : device.createBindGroupLayout({ label: 'landmarks-cast', entries: [{ binding: 0, visibility: VX, buffer: { type: 'uniform' } }] });
  if (castBGL) {
    const mc = reg.shader('landmarks-cast', `${frameStruct}\n@group(0) @binding(0) var<uniform> F: Frame;\n${SHADOW_STRUCT}\n@group(1) @binding(0) var<uniform> SH: Shadow;\n@vertex fn vs(@location(0) p: vec3f) -> @builtin(position) vec4f { return SH.vp * vec4f(p, 1.0); }`);
    reg.add('landmarks-cast', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, castBGL] }), vertex: { module: mc, entryPoint: 'vs', buffers: [{ arrayStride: STRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } });
  }
  let castBG = null;
  const stats = { ready: false, bytes: 0, verts: 0, triangles: 0, flags: 0, samples: 0, loadMs: null, drawn: 0, parts: null, trees: 0, lite };
  let vbuf = null, ibuf = null, clothV = null, clothData = null, flags = null, flagSites = null, R = null, loadP = null, wind = null;
  const t0 = performance.now();
  // parts → one interleaved vertex array and its indices (each part's colours to linear, its kind and roughness per vertex),
  // in the order of the named groups: { V, I, nv, ranges: { name: { first, count } } }
  function pack(groups, Index = Uint16Array) {
    let nv = 0, ni = 0;
    for (const g of Object.values(groups)) for (const p of g) { nv += p.pos.length / 3; ni += p.idx.length; }
    const V = new Float32Array(nv * FLOATS), I = new Index(Math.ceil(ni / 2) * 2), ranges = {};
    let v = 0, i = 0;
    for (const [name, g] of Object.entries(groups)) {
      const first = i;
      for (const p of g) {
        const a = lin(p.a), b = lin(p.b ?? p.a), base = v;
        for (let k = 0; k < p.pos.length / 3; k++, v++) {
          const o = v * FLOATS, ao = p.ao ? p.ao[k] : 1;   // a part's baked ambient occlusion darkens its colours a vertex
          V[o] = p.pos[3 * k]; V[o + 1] = p.pos[3 * k + 1]; V[o + 2] = p.pos[3 * k + 2];
          V[o + 3] = p.nrm[3 * k]; V[o + 4] = p.nrm[3 * k + 1]; V[o + 5] = p.nrm[3 * k + 2];
          V[o + 6] = a[0] * ao; V[o + 7] = a[1] * ao; V[o + 8] = a[2] * ao; V[o + 9] = p.kind;
          V[o + 10] = b[0] * ao; V[o + 11] = b[1] * ao; V[o + 12] = b[2] * ao; V[o + 13] = p.rough;
          V[o + 14] = p.uv ? p.uv[2 * k] : 0; V[o + 15] = p.uv ? p.uv[2 * k + 1] : 0;
        }
        for (const x of p.idx) I[i++] = base + x;
      }
      ranges[name] = { first, count: i - first };
    }
    return { V, I, nv, ni, ranges };
  }
  // the parts into one interleaved array: [v1's ruin][the other opaque landmarks][poles][blended waterfall], then the cloth's own
  // (dynamic) buffer. The ruin is its own range: a desktop's tea house (addParts, below) takes its place
  function land(J) {
    const all = landmarkParts(J, { lite }), solid = all.filter((p) => p.kind !== 3 && p.kind !== 4);
    const { V, I, nv, ni, ranges } = pack({ ruin: solid.filter((p) => p.who === 'ruin'), solid: solid.filter((p) => p.who !== 'ruin'), poles: J.poles, blend: all.filter((p) => p.kind === 3 || p.kind === 4) });
    R = ranges;
    if (nv > 65535) throw new Error(`landmarks: ${nv} vertices`);
    vbuf = device.createBuffer({ label: 'landmarks-verts', size: V.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(vbuf, 0, V);
    ibuf = device.createBuffer({ label: 'landmarks-index', size: I.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(ibuf, 0, I);
    // the flags: their sites, the sim, the cloth's buffer (each flag's colour fixed; position and normal written a frame)
    flagSites = J.flags.sites;
    flags = createShoreFlagsSim({ sites: flagSites, wind: { sample: (x, z, t) => wind.sample(x, z, t) }, seed });
    clothData = new Float32Array(flags.positions.length / 3 * FLOATS);
    flagSites.forEach((s, k) => { const c = lin(s.col); for (let j = 0; j < flags.per; j++) { const o = (k * flags.per + j) * FLOATS; clothData[o + 6] = c[0]; clothData[o + 7] = c[1]; clothData[o + 8] = c[2]; clothData[o + 9] = 0; clothData[o + 10] = c[0]; clothData[o + 11] = c[1]; clothData[o + 12] = c[2]; clothData[o + 13] = 0.9; } });
    clothV = device.createBuffer({ label: 'landmarks-cloth', size: clothData.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    const ci = new Uint16Array(Math.ceil(flags.index.length / 2) * 2); ci.set(flags.index);
    R.cloth = { count: flags.index.length, ibuf: device.createBuffer({ label: 'landmarks-cloth-index', size: ci.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }) };
    device.queue.writeBuffer(R.cloth.ibuf, 0, ci);
    // The forest grounds these Fannette saplings and culls them with the shoreline trees.
    if (onTrees) {
      const trees = [...(J.trees ?? [])];
      if (!lite) for (const [x,z,h,r,layer] of [
        [8,4,7.5,1.62,2], [10,2,4.5,1.32,0], [6,8,11,1.97,1], [-4,8,5.2,1.3,2], [-6,12,10,2.1,0],
        [-7,5,3.2,1.1,4], [11,-6,8.6,2,2], [15,-10,5.2,1.55,3], [7,-9,3.7,.98,0], [-10,-7,3.1,.94,2],
      ]) trees.push({ x,z,h,r,layer,fixed: true });
      if (trees.length) {
        const xs = trees.map(t => t.x), zs = trees.map(t => t.z);
        onTrees({ x0: Math.min(...xs) - 30, z0: Math.min(...zs) - 30, x1: Math.max(...xs) + 30, z1: Math.max(...zs) + 30, recs: trees });
        stats.trees = trees.length;
      }
    }
    Object.assign(stats, { ready: true, verts: nv, triangles: ni / 3, flags: flagSites.length, parts: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, r.count / 3])), loadMs: +(performance.now() - t0).toFixed(1) });
  }
  function load() {
    return (loadP ??= (async () => {
      const r = await fetch(LANDMARKS_FILE.href); if (!r.ok) throw new Error(`landmarks: ${r.status}`);
      const text = await r.text(); stats.bytes = text.length;
      land(JSON.parse(text));
    })().catch((e) => { errors.push(`landmarks: ${e?.message ?? e}`); }));
  }
  // parts drawn by the same opaque pipeline after the landmarks (no new pipeline), each set in its own buffers under its key (a
  // desktop's tea house and the Rubicon light: render/places/placeParts.js; the glider's hill launches: render/launchSite.js; the
  // airfield's gliding club: render/airfieldParts.js); hide names the baked group a set replaces (v1's ruin on the tea house's summit);
  // live keeps the vertices on the CPU, written again by write(fn): fn(V, FLOATS) edits them (FLOATS a vertex, the parts' vertices in
  // order), then they are uploaded; a set that casts (a desktop's) draws into the terrain's sun shadow too
  const extras = new Map();
  let ruinHidden = false;
  function addParts(parts, { hide = null, key = 'tea', live = false, cast = false, visible = null } = {}) {
    const { V, I, nv, ni, ranges } = pack({ extra: parts.filter((p) => p.kind !== CONTACT.kind), blend: parts.filter((p) => p.kind === CONTACT.kind) }, Uint32Array);
    const v = device.createBuffer({ label: `landmarks-${key}-verts`, size: V.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(v, 0, V);
    const ib = device.createBuffer({ label: `landmarks-${key}-index`, size: I.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(ib, 0, I);
    const old = extras.get(key); old?.vbuf.destroy(); old?.ibuf.destroy();
    extras.set(key, { vbuf: v, ibuf: ib, count: ranges.extra.count, blend: ranges.blend, visible, cast: cast && !!castBGL });
    if (cast && castBGL && !castBG) {
      castBG = device.createBindGroup({ label: 'landmarks-cast', layout: castBGL, entries: [{ binding: 0, resource: { buffer: shadow.buffer } }] });
      shadow.addCaster({ draw(pass, c) {
        pass.setPipeline(reg.get('landmarks-cast')); pass.setBindGroup(1, castBG);
        for (const e of extras.values()) if (e.cast && (!e.visible || e.visible())) { pass.setVertexBuffer(0, e.vbuf); pass.setIndexBuffer(e.ibuf, 'uint32'); pass.drawIndexed(e.count); c.calls++; }
      } });
    }
    if (hide === 'ruin') ruinHidden = true;
    const st = { verts: nv, triangles: ni / 3, bytes: V.byteLength + I.byteLength, hides: hide };
    (stats.extras ??= {})[key] = st;
    return live ? { ...st, write: (fn) => { fn(V, FLOATS); device.queue.writeBuffer(v, 0, V); } } : st;
  }
  let flagsDue = false;
  return {
    stats, load, prime: () => load(), addParts,
    get ruinHidden() { return ruinHidden; },
    hideRuin(v = true) { ruinHidden = !!v; },   // the owner's ruling (2026-11-18): v1's ruin off where no tea house replaces it
    get flags() { return flags; }, get sites() { return flagSites; },
    // each frame (fill): the scene's time for the waterfall; the flags from the wind at windT (the wind's clock), their wave on
    // waveT (the scene's); off (a race: the towns' piers are cut, and the flags with them) the cloth stays as it was
    update({ wind: w, windT, waveT, flagsOn = true }) {
      uni[0] = waveT; device.queue.writeBuffer(uBuf, 0, uni);
      flagsDue = !!(flags && flagsOn && w);
      if (!flagsDue) return;
      wind = w;
      flags.update(windT, waveT);
      const P = flags.positions, N = flags.normals;
      for (let q = 0, n = P.length / 3; q < n; q++) { const o = q * FLOATS; clothData[o] = P[3 * q]; clothData[o + 1] = P[3 * q + 1]; clothData[o + 2] = P[3 * q + 2]; clothData[o + 3] = N[3 * q]; clothData[o + 4] = N[3 * q + 1]; clothData[o + 5] = N[3 * q + 2]; }
      device.queue.writeBuffer(clothV, 0, clothData);
      stats.samples = flags.samples;
    },
    // after the towns (opaque): the ruin and the house, the poles and the cloth (flags: not in a race)
    draw(pass, c, { flags: fOn = true } = {}) {
      if (!R) return;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.setPipeline(reg.get('landmarks')); pass.setVertexBuffer(0, vbuf); pass.setIndexBuffer(ibuf, 'uint16');
      const s0 = ruinHidden ? R.solid : R.ruin, n0 = ruinHidden ? R.solid.count : R.ruin.count + R.solid.count;   // [ruin][solid]: one draw
      pass.drawIndexed(n0, 1, s0.first); c.calls++; c.triangles += n0 / 3;
      if (fOn && flagsDue) {
        pass.drawIndexed(R.poles.count, 1, R.poles.first); c.calls++; c.triangles += R.poles.count / 3;
        pass.setVertexBuffer(0, clothV); pass.setIndexBuffer(R.cloth.ibuf, 'uint16');
        pass.drawIndexed(R.cloth.count); c.calls++; c.triangles += R.cloth.count / 3;
      }
      for (const e of extras.values()) {   // the added sets: the same pipeline and bind groups, their own buffers
        if (e.visible && !e.visible()) continue;
        pass.setVertexBuffer(0, e.vbuf); pass.setIndexBuffer(e.ibuf, 'uint32');
        pass.drawIndexed(e.count); c.calls++; c.triangles += e.count / 3;
      }
    },
    // after the sky (blended, no depth written): the waterfall's ribbon and its foam, then the added sets' contact shadows
    drawBlend(pass, c) {
      if (!R) return;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.setPipeline(reg.get('landmarks-blend'));
      if (R.blend.count) { pass.setVertexBuffer(0, vbuf); pass.setIndexBuffer(ibuf, 'uint16'); pass.drawIndexed(R.blend.count, 1, R.blend.first); c.calls++; c.triangles += R.blend.count / 3; }
      for (const e of extras.values()) {
        if (!e.blend.count) continue;
        if (e.visible && !e.visible()) continue;
        pass.setVertexBuffer(0, e.vbuf); pass.setIndexBuffer(e.ibuf, 'uint32');
        pass.drawIndexed(e.blend.count, 1, e.blend.first); c.calls++; c.triangles += e.blend.count / 3;
      }
    },
  };
}
export { SHORE_FLAGS };
