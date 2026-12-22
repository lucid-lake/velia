// Lakeside Marina, drawn in detail (docking phase 1; geometry: v2/render/harbourMesh.js from v2/assets/towns/harbour.json). One static mesh in one pipeline, one draw (two while the player's own lines are out), lit as the
// shore is (render/towns.js SHORE_LIGHT_WGSL: the sun through the transmittance, the terrain's shadow, the sky's diffuse and
// reflection, the aerial perspective, the clouds in front; under the waterline through the water column). Every surface is
// procedural in the fragment stage by its part, filtered to its mean when small (no texture, nothing new on the wire but the 20 kB
// plan): the composite deck's boards and gaps, the rub rail, the float's shadowed body, the piles' grain, wet band and growth, the
// riprap's granite with its wet line, the sheet piles' pans, the shore buildings' siding and roofs (by code), framed glass (the sky in it by
// day, warm lit panes after dusk), the head lights (green and red) and the pedestals' lamps at night. Two levels: the tier's mesh
// within RANGE (3 km; a phone's lite 12 km) and the lite one beyond it out to the far range (25 km): the only harbour drawn (the
// towns carry none since the move). The buildings cast into the terrain's sun shadow map.
//   const HB = createHarbour({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier, neighbours, errors })
//   HB.load() (once near; a capture: await HB.prime()); HB.update(eye, viewProj, { t, dyn }) in fill(); HB.draw(pass, c)
//   HB.near: drawn this frame (the towns hide their coarse harbour then); HB.shadowCaster (render/shadow.js addCaster)
import { ATMO_WGSL, SKY_READ, AP_READ } from './sky.js';
import { WATER_WGSL } from './terrain.js';
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';
import { SHORE_LIGHT_WGSL } from './towns.js';
import { frustumPlanes, boxInFrustum } from '../terrain/quadtree.js';
import { buildHarbour, dynamicHarbour, STRIDE, PART, LAMP, TAG, WALK_LIGHTS, OFFICE_LIGHTS } from './harbourMesh.js';
import { createPlaces } from './places.js';   // the other starts' places in the same pipeline (Zephyr Cove, Tahoe City, Emerald Bay's piers)
import { CRAFT } from './rentalCraft.js';
// the rental craft's colours (sRGB): sun-faded yellow, orange, red, teal, olive, an old white, near-black (shafts, handles), tan
// the beach fabrics (sRGB; the cloth part's colour index): solution-dyed acrylic and cotton as they are after a few summers, none
// saturated, none white: navy, natural canvas, brick, forest, teal, ochre, a washed blue, terracotta, charcoal, sage, tan, a pop-up's
// grey-white top, a faded royal blue, plum, light grey, burgundy
export const CLOTH_HEX = Object.freeze([0x2f4059, 0x8c836d, 0x8f4638, 0x3f5a48, 0x4c7f81, 0xa98c48, 0x6b88a4, 0xa5654f, 0x45474a, 0x84916f, 0x8a7b5f, 0x85827a, 0x4a5a78, 0x655063, 0x7b7d7a, 0x673037]);
export const CRAFT_HEX = Object.freeze([0xc29b38, 0xb35a2c, 0x8e2f26, 0x2c6669, 0x55623a, 0xc9c5b8, 0x1f2022, 0xa8916c]);

// how near the eye must be to the harbour's box to draw it (m), and to build it (a little further: the build runs ahead of the
// draw); the look's numbers (a lit window's radiance, a lamp's, when the night's lights come on: the sun's elevation as sin)
export const RANGE = Object.freeze({ full: 3000, lite: 1500, far: 25000, farPhone: 12000, buildK: 1.05 });   // far: the old towns' harbour ranges (render/towns.js RANGE)
export const LOOK = Object.freeze({ clothPass: 0.5, berthRad: 0.05, winRad: 0.065, lampRad: 0.08, headRad: 3.0, nightSin: [0.12, -0.04], litShare: 0.7, nightAmb: 0.25, skyNeutral: 0.6 });
export const HARBOUR_CENTRE = Object.freeze([12900, -590]);   // Lakeside Marina's box middle (world m): the range tests
export const DYN_CAP = Object.freeze({ verts: 1536, idx: 6144 });

const P = PART;
export const HARBOUR_WGSL = (fs, tier = 'full') => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
@group(2) @binding(0) var tShadowT: texture_depth_2d;
@group(2) @binding(1) var sShadowT: sampler_comparison;
${SHADOW_STRUCT}
@group(2) @binding(2) var<uniform> SH: Shadow;
struct HarbourU { t: vec4f, origin: vec4f }   // the sim's time (s; spare); the plan's origin (x, 0, z)
@group(2) @binding(3) var<uniform> HU: HarbourU;
struct ShadeU { n: vec4f, q: array<vec4f, ${2 * CRAFT.shadeMax}> }   // the rental craft's records (render/rentalCraft.js): their count; per craft
                                                                    // (cx, cz, ex, ez) from the origin and (hl, hw, h0, h1) m
@group(2) @binding(4) var<uniform> SHU: ShadeU;
${WATER_WGSL}
${SHADOW_READ('tShadowT', 'sShadowT')}
fn srgbToLin(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
fn hexLin(h: u32) -> vec3f { return srgbToLin(vec3f(f32((h >> 16u) & 255u), f32((h >> 8u) & 255u), f32(h & 255u)) / 255.0); }
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) uv: vec2f }
struct VO { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) ao: f32, @location(4) @interpolate(flat) part: u32, @location(5) @interpolate(flat) code: u32,
  @location(6) @interpolate(flat) tg: vec2f }
@vertex fn vs(v: VI) -> VO {
  var w = v.p + HU.origin.xyz; var n = v.n.xyz;
  let part = u32(round(v.a.x * 255.0)); let code = u32(round(v.a.z * 255.0));
  // The water pass transmits a straight view of the opaque scene. At a
  // grazing angle that shows metres of pier legs through a distant hull.
  // Project only submerged timber at its apparent depth. Snell's law gives
  // tan(air)/tan(water) = NW * cos(water)/cos(air), angles from vertical.
  // Use the direction to the waterline as the distant ray. Ease out at
  // close range and as the camera enters the water. World space stays
  // unchanged for absorption, lighting and wet grain.
  var projected = w;
  if (part == ${P.pile}u && w.y < 0.0 && F.cam.y > 0.0) {
    let rangeM = distance(F.cam.xz, w.xz);
    let apparent = F.cam.y / length(vec2f(NW * F.cam.y, sqrt(NW * NW - 1.0) * rangeM));
    let blend = smoothstep(45.0, 125.0, rangeM) * smoothstep(0.0, 0.8, F.cam.y);
    projected.y *= mix(1.0, apparent, blend);
  }
  var o: VO; o.pos = F.viewProj * vec4f(projected, 1.0); o.world = w; o.n = n; o.uv = v.uv; o.ao = v.a.y; o.part = part; o.code = code;
  o.tg = vec2f(round(v.a.w * 255.0) / ${TAG.groundK.toFixed(1)}, round(v.n.w * 127.0) / ${TAG.eaveK.toFixed(1)});   // a house's ground and eave (world m; eave 0: none)
  return o;
}
${SHORE_LIGHT_WGSL}
fn desat(c: vec3f, k: f32) -> vec3f { return mix(c, vec3f(dot(c, vec3f(0.2126, 0.7152, 0.0722))), k); }
fn hh(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn nz(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2f(1.0, 0.0)), u.x), mix(hh(i + vec2f(0.0, 1.0)), hh(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// a stripe pattern's weight (1 in the seam) at coordinate x over period per, seam width sw; faded to its mean as it shrinks
fn seam(x: f32, per: f32, sw: f32) -> f32 {
  let u = x / per; let fw = max(fwidth(u), 1e-4);
  let s = 1.0 - smoothstep(0.0, sw / per + fw, min(fract(u), 1.0 - fract(u)) * 2.0);
  return mix(s, sw / per, smoothstep(0.25, 0.6, fw));
}
// Local pools below the two shaded lanterns and along the office path.
// Stay within the marina footprint as this shader also draws other towns.
fn officeGlow(p: vec3f, night: f32) -> vec3f {
  if (${tier === 'lite'} || night <= 0.0) { return vec3f(0.0); }
  let d = p.xz - vec2f(12938.7, -506.7);
  if (dot(d,d) > 900.0) { return vec3f(0.0); }
  let axis = vec2f(0.9228, 0.3853);
  let q = vec3f(dot(d, axis), p.y, dot(d, vec2f(-axis.y, axis.x)));
  var glow = 0.0;
  ${WALK_LIGHTS.map(([x,y,z]) => `{
    let w = vec3f(${x}, ${(y + 0.58).toFixed(2)}, ${z}) - p;
    glow += 0.104 * smoothstep(-0.07, 0.13, w.y) / (0.23 + dot(w,w) * 1.33);
  }`).join('\n  ')}
  let pathLight = glow * vec3f(1.55, 0.79, 0.34);
  glow = 0.0;
  ${OFFICE_LIGHTS.map(z => `{
    let ray = vec3f(-7.28, 5.5, ${z}) - q;
    let c = saturate((ray.y + 0.13) * inverseSqrt(0.07 + dot(ray, ray)));
    glow += (0.052 + 0.948 * c) / (0.46 + dot(ray, ray) * 1.36);
  }`).join('\n  ')}
  return pathLight + glow * vec3f(2.1, 0.82, 0.28) * (1.0 - smoothstep(-7.0, -6.72, q.x));
}
struct Mat { a: vec3f, rough: f32, metal: f32, emit: vec3f, spec: f32 }
fn material(part: u32, code: u32, p: vec3f, uv: vec2f, n: ptr<function, vec3f>, night: f32) -> Mat {
  var m = Mat(vec3f(0.5), 0.85, 0.0, vec3f(0.0), 1.0);
  let wet = 1.0 - smoothstep(0.08, 0.5, p.y);           // the wet band over the waterline (spray and the wakes' slop)
  switch part {
    case ${P.deck}u: {   // the composite deck: boards across the dock (0.14 m and a 6 mm gap), each its own tone, weathered
      let b = floor(uv.x / 0.146);
      m.a = hexLin(0x6f6457u) * (0.84 + 0.22 * hh(vec2f(b, 7.0))) * (0.88 + 0.18 * nz(p.xz * 1.7));
      m.a *= 1.0 - 0.75 * seam(uv.x, 0.146, 0.012);
      let fiber = nz(uv * vec2f(74.0, 4.5));
      let age = nz(p.xz * 0.8 + vec2f(3.0, 9.0));
      m.a *= (0.78 + 0.42 * fiber) * (0.63 + 0.69 * age);
      m.rough = 0.61 + 0.28 * age; m.spec = 0.27 + 0.31 * fiber;
    }
    case ${P.rub}u: { m.a = hexLin(0x2a2b2bu) * (0.9 + 0.2 * nz(p.xz * 3.0)); m.rough = 0.75; }
    case ${P.float}u: { m.a = hexLin(0x1d2022u); m.rough = 0.8; m.spec = 0.4; }
    case ${P.pile}u: {   // a timber pile (code 0: a dock's, treated dark brown; 1: the old pier's, weathered silver; 2: end grain): the
                         // grain up the log, checks (the long drying cracks) here and there, darker and greener toward the water, the
                         // growth band at it, a pale ring of dried silt over it
      let silver = code == 1u;
      var base = select(hexLin(0x4f4237u), hexLin(0x6b645au), silver);
      if (code == 2u) {   // the broken top's end grain: rings round the heart, split, grey
        let r = length(uv) * 40.0;
        m.a = hexLin(0x76695au) * (0.8 + 0.2 * sin(r * 6.28 + nz(uv * 30.0) * 3.0)) * (0.85 + 0.2 * nz(uv * 9.0));
        m.rough = 0.95; m.spec = 0.3;
        break;
      }
      m.a = base * (0.8 + 0.28 * nz(vec2f(uv.x * 9.0, p.y * 0.6))) * (0.9 + 0.14 * nz(vec2f(uv.x * 40.0, p.y * 8.0)));
      if (silver) { m.a = mix(m.a, m.a * vec3f(0.78, 0.74, 0.68), smoothstep(0.4, 0.8, nz(vec2f(uv.x * 3.0, p.y * 0.3)))); }   // the grey uneven: brown where it was sheltered
      // checks: a few long dark cracks up the log, each in its own place, not always the full height
      let ck = fract(uv.x * 1.6 + hh(vec2f(floor(uv.x * 1.6), 9.0)) * 0.6);
      let crack = (1.0 - smoothstep(0.0, 0.025, abs(ck - 0.5))) * step(0.45, hh(vec2f(floor(uv.x * 1.6), floor(p.y * 0.7)))) * (1.0 - smoothstep(0.15, 0.6, fwidth(uv.x * 1.6)));
      m.a *= 1.0 - 0.6 * crack;
      m.a = mix(m.a, m.a * 0.5, wet);
      let ringB = smoothstep(0.2, 0.3, p.y) * (1.0 - smoothstep(0.42, 0.6, p.y));
      m.a = mix(m.a, hexLin(0x8e8979u) * (0.8 + 0.3 * nz(vec2f(uv.x * 4.0, p.y * 9.0))), ringB * 0.18 * smoothstep(0.3, 0.8, nz(vec2f(uv.x * 2.0, p.y * 3.0))));
      let g = smoothstep(-0.55, -0.15, p.y) * (1.0 - smoothstep(0.05, 0.22, p.y));
      m.a = mix(m.a, hexLin(0x3b4a2au) * (0.7 + 0.5 * nz(vec2f(uv.x * 14.0, p.y * 20.0))), g * 0.85);
      m.rough = mix(0.9, 0.45, wet); m.spec = 0.6;
    }
    case ${P.cap}u: {   // a pile's white plastic cap, chalked by the sun, grimed and spotted by the gulls
      m.a = hexLin(0xc9c6bbu) * (0.85 + 0.15 * nz(p.xz * 30.0 + vec2f(p.y * 20.0)));
      m.a = mix(m.a, hexLin(0x6e6a60u), smoothstep(0.65, 0.9, nz(p.xz * 18.0)) * 0.4);
      m.rough = 0.7; m.spec = 0.7;
    }
    case ${P.metal}u: {   // cast aluminium gone dull: the cleats, the gangways; a grey oxide film, darker and blotched where hands, ropes and
                          // the weather have had it, the polish only on the horns' rope-worn tops (never a bright plastic grey)
      let ox = smoothstep(0.35, 0.8, nz(p.xz * 22.0 + vec2f(p.y * 30.0)));
      m.a = hexLin(0x8a8c8au) * (0.7 + 0.2 * nz(p.xz * 60.0 + vec2f(p.y * 70.0))) * (1.0 - 0.3 * ox);
      m.rough = 0.5 + 0.2 * ox; m.metal = 0.6; m.spec = 0.7;
    }
    case ${P.pedestal}u: { m.a = hexLin(0xa8a49au) * (0.88 + 0.14 * nz(p.xz * 9.0 + vec2f(p.y * 5.0))); m.rough = 0.6; }   // grey composite, sun-chalked
    case ${P.bumper}u: { m.a = hexLin(0xbdbab1u) * (0.85 + 0.15 * nz(p.xz * 12.0 + vec2f(p.y * 8.0))); m.rough = 0.5; }   // the docks' corner bumpers: vinyl gone grey with grime
    case ${P.line}u: {   // a white double-braid dock line with a navy tracer: the braid's herringbone along it (filtered when small), a satin sheen
      let br = seam(uv.y * 1.0 + uv.x * 0.045, 0.045, 0.014) * (1.0 - smoothstep(0.2, 0.6, fwidth(uv.y / 0.045)));
      let tracer = step(0.82, fract(uv.x + uv.y * 0.9)) * step(fract(uv.x + uv.y * 0.9), 0.95);
      m.a = mix(hexLin(0xf1ede2u), hexLin(0x23335au), tracer) * (1.0 - 0.3 * br); m.rough = 0.5; m.spec = 1.1;
    }
    case ${P.wall}u: {   // siding: code 0 the kiosk's olive lap, 1 dark-stained board and batten, 2 cedar lap, 3 brown lap, 4 forest-green lap
      // the basin's palette (bright walls read as a toy): dark, muted, desaturated natural stains, Munsell value
      // about 3 to 4.5 (sRGB 0x45 to 0x6c), the TRPA scenic contrast matrix's lowest-contrast band (white and light, value 7+, score
      // worst): code 0 a weathered olive, 1 dark-stained cedar board and batten, 2 weathered cedar, 3 brown stain, 4 forest green
      // (2026-12-02: the TRPA chart has no grey: code 0 an olive, 3 a brown stain, 4 a forest green)
      var wallC = hexLin(0x4f5236u);
      if (code == 1u) { wallC = hexLin(0x45372bu); } else if (code == 2u) { wallC = hexLin(0x6f5a40u); } else if (code == 3u) { wallC = hexLin(0x5a4836u); } else if (code == 4u) { wallC = hexLin(0x36432fu); }
      m.a = wallC * (0.93 + 0.12 * nz(p.xz * 0.5 + vec2f(p.y * 0.3))) * (0.86 + 0.22 * nz(vec2f(uv.x * 0.8, p.y * 0.15)));   // weathering streaks
      // runs of boards replaced or re-stained at different times (about 1.3 m wide, kept at every distance), and the paint or
      // stain faded in broad clouds: the wall is never one flat colour from across the water
      { var grp = vec2f(floor(uv.x / 1.3), 0.0);   // board and batten: runs of boards side by side; lap siding: runs of courses, staggered
        if (code != 1u) { let row = floor((p.y + 0.06) / 0.8); grp = vec2f(floor(uv.x / 2.9 + 0.5 * fract(row * 0.37)), row); }
        m.a *= 0.92 + 0.12 * hh(grp + vec2f(f32(code) * 3.0, 31.0)); }
      m.a = mix(m.a, desat(m.a, 0.5) * 1.12, smoothstep(0.55, 0.85, nz(vec2f(uv.x * 0.25, p.y * 0.35) + vec2f(17.0))) * 0.45);
      let up = vec3f(0.0, 1.0, 0.0); let t = normalize(cross(up, *n) + vec3f(1e-5));
      if (code == 1u) {
        // board and batten: 30 cm boards, a 7 cm batten over each joint standing proud (its two edges bend the normal, a shadow
        // line beside it), the boards' grain up the wall, each board its own stain
        let per = 0.32; let d = fract(uv.x / per) * per; let fw = max(fwidth(uv.x / per), 1e-4); let k = 1.0 - smoothstep(0.15, 0.5, fw);
        let e0 = exp(-pow(d / 0.01, 2.0)) + exp(-pow((d - per) / 0.01, 2.0)); let e1 = exp(-pow((d - 0.07) / 0.01, 2.0));
        *n = normalize(*n + t * (e1 - e0) * 0.9 * k);
        let bat = step(d, 0.07);
        m.a *= mix(1.0, mix(0.86 + 0.24 * hh(vec2f(floor(uv.x / per), 3.0)), 1.08, bat) * (1.0 - 0.45 * exp(-pow((d - 0.085) / 0.012, 2.0))), k);
        m.a *= 0.92 + 0.12 * nz(vec2f(uv.x * 30.0, p.y * 1.5));
      } else {
        // lap siding: 20 cm boards, each face tilted out at its butt (the normal), the drip shadow under each butt
        let f = fract((p.y + 0.06) / 0.2); let fw = max(fwidth(p.y / 0.2), 1e-4); let k = 1.0 - smoothstep(0.15, 0.5, fw);
        *n = normalize(*n - up * (0.28 * k) * smoothstep(0.0, 0.08, f));   // the board's face tilts down toward its butt; the butt itself in shadow (below)
        m.a *= mix(1.0 - 0.1, (1.0 - 0.55 * (1.0 - smoothstep(0.0, 0.1, f))) * (0.96 + 0.06 * hh(vec2f(floor((p.y + 0.06) / 0.2), floor(uv.x / 3.7)))), k);
      }
      let grain = nz(vec2f(uv.x * 0.82, p.y * 18.0));
      m.a *= (0.76 + 0.46 * grain) * (0.73 + 0.52 * nz(vec2f(uv.x * 0.32, p.y * 0.95)));
      m.rough = 0.64 + 0.29 * grain; m.spec = 0.31;
    }
    case ${P.roof}u: {   // code: 0 charcoal composition shingle (courses across the slope), 1 brown standing seam, 2 grey metal
      var roofC = hexLin(0x3a3e40u); if (code == 1u) { roofC = hexLin(0x6e5038u); } else if (code == 2u) { roofC = hexLin(0x70757au); } else if (code == 3u) { roofC = hexLin(0x3c4a40u); }   // 3: a forest-green standing seam, sun-dulled
      // the age a roof shows from across the water (kept at every distance, under the courses' detail): broad sun-faded and
      // stained patches, runoff streaks down the slope, bundles of shingle or panels each a little off, needle litter
      m.a = roofC * (0.9 + 0.15 * nz(p.xz * 0.3)) * (0.84 + 0.3 * nz(p.xz * 0.13 + vec2f(11.0, 3.0)));
      m.a *= 0.9 + 0.2 * nz(vec2f(uv.x * 1.6, uv.y * 0.22));
      { let bu = vec2f(uv.x / 1.1, uv.y / 0.8); let fb = max(max(fwidth(bu.x), fwidth(bu.y)), 1e-4);
        m.a *= mix(1.0, 0.9 + 0.2 * hh(floor(bu) + vec2f(f32(code) * 7.0, 13.0)), 1.0 - smoothstep(0.3, 0.8, fb)); }
      m.a = mix(m.a, m.a * vec3f(0.85, 0.8, 0.72), smoothstep(0.6, 0.9, nz(vec2f(uv.x * 0.5, uv.y * 1.4) + vec2f(5.0))) * 0.5);   // needle drifts across the slope
      let dn = normalize(vec3f((*n).x, 0.0, (*n).z) + vec3f(1e-5));   // down the slope (horizontal)
      // the deck under the roofing is never flat: each bundle's patch (1.1 × 0.8 m) bent a little, the sheathing sagging between the
      // rafters (every 0.6 m) — low-frequency relief the light still catches across the water
      { let bu = vec2f(uv.x / 1.1, uv.y / 0.8); let tr2 = normalize(cross(dn, vec3f(0.0, 1.0, 0.0)));
        let sag = sin(uv.x / 0.6 * 6.2832) * 0.035;
        *n = normalize(*n + tr2 * ((hh(floor(bu) + vec2f(3.0, 9.0)) - 0.5) * 0.09 + sag) + dn * (hh(floor(bu) + vec2f(7.0, 1.0)) - 0.5) * 0.07); }
      // the ridge cap: a 0.3 m band of cap shingles (or the flashing) over the ridge line, its own tone and its rounded lip
      { let rc = (1.0 - smoothstep(0.24, 0.3, uv.y)) * step((*n).y, 0.97); let rk = 1.0 - smoothstep(0.1, 0.4, fwidth(uv.y / 0.3));
        m.a = mix(m.a, select(m.a * 0.82, m.a * 1.12, code != 0u), rc * mix(0.6, 1.0, rk));
        *n = normalize(*n + dn * (0.6 * rk * exp(-pow((uv.y - 0.28) / 0.03, 2.0)))); }
      if (code == 0u) {
        // shingle: 20 cm courses, staggered 33 cm tabs each its own shade, the butt of each course a step (the normal and a shadow)
        let cu = uv.y / 0.2; let fw = max(fwidth(cu), 1e-4); let k = 1.0 - smoothstep(0.2, 0.6, fw); let f = fract(cu);
        *n = normalize(*n + dn * (0.8 * k * (1.0 - smoothstep(0.0, 0.1, 1.0 - f))));
        let tab = floor(uv.x / 0.33 + 0.5 * fract(floor(cu) * 0.5));
        m.a *= mix(0.97, (1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.12, 1.0 - f))) * (0.82 + 0.3 * hh(vec2f(tab, floor(cu)))) * (1.0 - 0.3 * seam(uv.x + 0.165 * floor(cu), 0.33, 0.012)), k);
        m.a = mix(m.a, m.a * vec3f(0.9, 1.0, 0.82), smoothstep(0.6, 0.9, nz(p.xz * 0.4)) * 0.6);   // lichen and needle stain
        m.rough = 0.9; m.spec = 0.35;
      } else {
        // standing seam: a 2.5 cm rib every 45 cm down the slope, its two faces catch and lose the light
        let u = uv.x / 0.45; let fw = max(fwidth(u), 1e-4); let k = 1.0 - smoothstep(0.2, 0.6, fw); let d = fract(u) * 0.45;
        let tr = normalize(cross(dn, vec3f(0.0, 1.0, 0.0)));
        *n = normalize(*n + tr * k * (exp(-pow((d - 0.0) / 0.012, 2.0)) - exp(-pow((d - 0.025) / 0.012, 2.0)) + exp(-pow((d - 0.45) / 0.012, 2.0))) * 0.9);
        m.a *= mix(1.0, 1.0 - 0.3 * exp(-pow((d - 0.04) / 0.015, 2.0)), k) * (0.92 + 0.1 * nz(vec2f(uv.x * 2.0, uv.y * 0.3)));
        m.rough = 0.5; m.metal = 0.2; m.spec = 0.8;
      }
    }
    case ${P.trim}u: {   // painted trim: a weathered grey-brown (bright white trim read as a cartoon outline), Munsell
                         // value about 4.5, its paint dulled in patches and worn through to the wood
      // (2026-12-02: a step darker and cooler, the casings read beige in a full low sun)
      m.a = hexLin(0x2f2b27u) * (0.9 + 0.1 * nz(p.xz * 3.0 + vec2f(p.y * 2.0))) * (0.88 + 0.14 * nz(vec2f(p.x + p.z, p.y) * 0.9));
      m.a = mix(m.a, hexLin(0x33291fu), smoothstep(0.62, 0.86, nz(vec2f(p.x + p.z, p.y) * 7.0)) * 0.45);   // the paint worn through to the wood
      m.rough = 0.78; m.spec = 0.6;
    }
    case ${P.soffit}u: { m.a = hexLin(0x6d665cu) * 0.55; m.rough = 0.92; m.spec = 0.2; }   // the eaves' undersides: in their own shade
    case ${P.glass}u: {   // framed windows: the frame round the edge, the mullions every bay; the glass dark, the sky in it (shoreSpec's
                          // lobe at a low roughness); after dusk most panes glow warm
      let bay = max(f32(code) / 10.0, 0.6);
      let fr = seam(uv.x, bay, 0.07);
      let edge = 1.0 - step(0.06, uv.y);   // the sill
      let pane = floor(uv.x / bay);
      // the room behind the glass: dark, darker under the head (the casing's shadow), a curtain at the sides of some panes
      let ux = fract(uv.x / bay); let curtain = step(hh(vec2f(pane, floor(p.y * 0.3) + 7.0)), 0.4) * (1.0 - smoothstep(0.16, 0.2, min(ux, 1.0 - ux)));
      let room = mix(hexLin(0x0e1317u) * mix(1.25, 0.55, smoothstep(0.1, 1.3, uv.y)), hexLin(0x6f6252u) * 0.7, curtain);
      m.a = mix(room, hexLin(0x3b3833u), max(fr, edge));   // dark bronze sashes (no bright white frames)
      // the glass: each pane its own reflection (old glass ripples, a pane open or dusty), the sky stronger toward the top
      let pv = hh(vec2f(pane, floor(p.y * 0.3) + 11.0));
      m.rough = mix(mix(0.05, 0.16, pv), 0.6, max(fr, edge)); m.spec = mix(mix(0.9, 1.35, pv) * mix(0.85, 1.1, smoothstep(0.0, 1.2, uv.y)), 1.0, max(fr, edge));
      let lit = step(hh(vec2f(pane, floor(p.y * 0.3) + floor(p.x * 0.05))), ${LOOK.litShare.toFixed(2)});
      let shade = (0.64 + 0.53 * nz(vec2f(uv.x * 3.3, uv.y * 0.44) + pv)) * (1.0 - 0.64 * curtain);
      let tone = mix(vec3f(1.0, 0.42, 0.16), vec3f(1.0, 0.74, 0.41), pv);
      m.emit = tone * shade * ${LOOK.winRad.toFixed(3)} * night * lit * (1.0 - max(fr, edge)) * (0.8 + 1.55 * pv);
    }
    case ${P.door}u: { m.a = hexLin(0x2c3a3bu) * (1.0 - 0.3 * seam(uv.x, 0.5, 0.03)); m.rough = 0.55; }
    case ${P.rail}u: { m.a = hexLin(0x4a4239u) * (0.88 + 0.14 * nz(p.xz * 4.0)); m.rough = 0.7; }
    case ${P.terrace}u: { m.a = hexLin(0x8a7357u) * (0.85 + 0.2 * hh(vec2f(floor(uv.x / 0.14), 2.0))); m.a *= 1.0 - 0.6 * seam(uv.x, 0.14, 0.01); m.rough = 0.85; }
    case ${P.pole}u: {   // galvanised steel posts gone dull grey, rust at the foot and grime up them (no bright white)
      m.a = hexLin(0x7c7b76u) * (0.85 + 0.2 * nz(vec2f(p.x + p.z, p.y) * 3.0));
      m.a = mix(m.a, hexLin(0x5a3a26u), (1.0 - smoothstep(0.45, 1.1, p.y)) * 0.5 * nz(vec2f(p.x + p.z, p.y) * 8.0));
      m.rough = 0.65; m.metal = 0.25;
      if (code == 1u) {   // the fuel canopy's posts: dark brown paint over steel, chalked by the sun, chipped and rusting from the foot and the bolts
        let sv = vec2f(p.x * 3.0 + p.z * 2.0, p.y);
        m.a = hexLin(0x2f2a25u) * (0.85 + 0.3 * nz(sv * vec2f(1.0, 2.5)));
        m.a = mix(m.a, hexLin(0x4a4640u), smoothstep(0.55, 0.9, nz(sv * vec2f(2.0, 0.8))) * 0.35);   // the sun-chalked paint
        m.a = mix(m.a, hexLin(0x4b2d1cu), max((1.0 - smoothstep(0.45, 1.3, p.y)) * 0.6 * nz(sv * 8.0), step(0.8, nz(sv * vec2f(9.0, 4.0))) * 0.5));   // rust at the foot, chips
        m.rough = 0.72; m.metal = 0.1; m.spec = 0.55;
      }
    }
    case ${P.canopy}u: {   // the fuel canopy (code 1: its navy band)
      m.a = hexLin(0xaeaaa0u) * (0.9 + 0.1 * nz(p.xz * 2.0)); m.rough = 0.6;
      if (code == 1u && (*n).y < 0.5) {   // the canopy's fascia: a sun-faded navy panel, chalky, grime runs from its top edge
        // (2026-12-02: the navy still read blue-grey in the sun) a dark umber band, its paint faded in broad patches, rust weeping
        // from the screws along its top edge, a grime line at the bottom where the rain drips off
        let fu = vec2f(uv.x, p.y);
        m.a = hexLin(0x2b2722u) * (0.85 + 0.25 * nz(fu * vec2f(0.6, 3.0)));
        m.a = mix(m.a, hexLin(0x47423bu), smoothstep(0.6, 0.9, nz(fu * vec2f(0.35, 1.2))) * 0.4);   // the faded patches
        let weep = step(0.55, hh(vec2f(floor(uv.x / 0.6), 5.0))) * (1.0 - smoothstep(0.0, 0.06, abs(fract(uv.x / 0.6) - 0.5) * 0.6)) * smoothstep(0.2, 0.9, nz(fu * vec2f(30.0, 2.0)));
        m.a = mix(m.a, hexLin(0x4a2a18u), weep * 0.55);
        m.a = mix(m.a, m.a * 0.6, smoothstep(0.5, 0.85, nz(fu * vec2f(4.0, 1.5))) * 0.5);
        m.rough = 0.8; m.spec = 0.4;
      }
    }
    case ${P.car}u: {   // a car's paint (code: eight common colours), dark glass over the waist line, a dark sill
      var paint = array<u32, 8>(0xe8e8e4u, 0xa7abaeu, 0x1c1e21u, 0x22314au, 0x8e1f1fu, 0x5d6266u, 0x2e4434u, 0xb8ab90u);
      m.a = hexLin(paint[min(code, 7u)]); m.rough = 0.25; m.metal = 0.5; m.spec = 1.3;
      if (uv.y > 1.0 && uv.y < 1.43) { m.a = hexLin(0x101418u); m.rough = 0.06; m.metal = 0.0; m.spec = 1.6; }
      if (uv.y < 0.42) { m.a = hexLin(0x1b1c1eu); m.rough = 0.6; m.metal = 0.0; }
    }
    case ${P.tyre}u: { m.a = hexLin(0x151515u); m.rough = 0.8; m.spec = 0.3; }
    case ${P.gravel}u: {   // the unpaved lot (102b: "an unpaved gravel parking area"): pale granite gravel, ruts along the lane
      m.a = hexLin(0x857c6cu) * (0.82 + 0.25 * nz(p.xz * 1.8)) * (0.9 + 0.15 * nz(p.xz * 9.0));
      m.a *= 1.0 - 0.12 * (1.0 - smoothstep(0.2, 0.6, abs(abs(uv.y) - 1.2)));   // the wheel ruts
      m.rough = 0.95; m.spec = 0.3;
    }
    case ${P.path}u: {
      if (code == 1u) {   // pine duff under a tree: needles and dirt, darker toward the trunk, cones and needle clumps as flecks
        let r = length(uv);
        m.a = mix(hexLin(0x3b2e22u), hexLin(0x6a5640u), smoothstep(0.1, 1.0, r)) * (0.75 + 0.4 * nz(p.xz * 3.0)) * (0.85 + 0.3 * hh(floor(p.xz * 12.0)));
        m.rough = 0.95; m.spec = 0.3;
      } else if (code == 2u) {   // a building's drip bed: dark bark mulch and needles, chunky, a few pale granite stones, damp at the wall
        m.a = hexLin(0x3a2c20u) * (0.7 + 0.45 * nz(p.xz * 4.0)) * (0.8 + 0.35 * hh(floor(p.xz * 14.0)));
        m.a = mix(m.a, hexLin(0x8a8378u) * (0.8 + 0.3 * hh(floor(p.xz * 5.0))), step(0.93, hh(floor(p.xz * 5.0) + vec2f(3.0))) * 0.8);
        m.rough = 0.95; m.spec = 0.25;
      } else if (code == 3u) {   // a mown lawn in July: watered green with straw-dry patches where the sprinklers miss, the mower's
                                 // faint stripes, clover-dark flecks, trodden to earth in places
        let dry = smoothstep(0.42, 0.75, nz(p.xz * 0.23) * 0.7 + 0.3 * nz(p.xz * 1.1)) ;
        let stripe = 0.5 + 0.5 * sin((p.x * 0.8 + p.z * 0.6) * 3.6);
        var g = mix(hexLin(0x4c5f2cu), hexLin(0x8b8450u), dry * 0.85) * (0.86 + 0.1 * stripe) * (0.8 + 0.3 * nz(p.xz * 7.0)) * (0.88 + 0.2 * hh(floor(p.xz * 23.0)));
        let worn = smoothstep(0.62, 0.8, nz(p.xz * 0.5 + vec2f(40.0)));   // (a world field, so overlapping patches agree)
        m.a = mix(g, hexLin(0x7d6a4cu) * (0.8 + 0.3 * nz(p.xz * 3.0)), worn * 0.7);
        m.rough = 0.95; m.spec = 0.2;
      } else { m.a = hexLin(0x9b917fu) * (0.85 + 0.2 * nz(p.xz * 2.5)); m.rough = 0.9; m.spec = 0.4; }   // a packed decomposed-granite path
    }
    case ${P.hull}u: {   // the rental craft's rotomoulded polyethylene (code: bits 0-2 the colour, bit 3 a kayak's deck, bit 4 a pedal boat;
                         // render/rentalCraft.js): the colour as it is after a few seasons on a rental beach, the surfaces facing the sky
                         // chalked paler and greyer than the sides, a fine orange-peel mottle, satin rather than gloss, long pale scratches
                         // low on the hull and the keel worn where it is dragged up the beach, sand dusting the low hull and the wells
      var hc = array<u32, 8>(${CRAFT_HEX.map((h) => `0x${h.toString(16).padStart(6, '0')}u`).join(', ')});
      let ci = code & 7u; let kay = (code & 8u) != 0u; let ped = (code & 16u) != 0u; let craft = kay || ped;
      var c = hexLin(hc[ci]);
      if ((code & 32u) != 0u) { c = desat(c, 0.42) * 0.8 * select(1.0, 0.8, ci == 5u); }   // a hard-used fleet's (render/rentalCraft.js CRAFT.worn): the colour half gone
      let deck = uv.y >= 1.0; let lat = uv.y - 1.0; let hgt = select(uv.y, 0.4, deck);
      let up = max((*n).y, 0.0); let dark = ci == 6u;
      c *= 0.93 + 0.1 * nz(vec2f(uv.x * 3.0, uv.y * 7.0 + p.y * 2.0)) - 0.05 * nz(p.xz * 0.9 + vec2f(p.y));
      let wornF = (code & 32u) != 0u;
      c = mix(c, desat(c, 0.55) * select(1.06, 0.96, wornF) + vec3f(select(0.008, 0.004, wornF)), (up * select(0.32, 0.12, dark) + 0.05) * f32(craft));   // the sun's chalking
      c *= mix(0.78, 1.0, smoothstep(-0.6, 0.4, (*n).y)) * select(1.0, 0.92, ci == 5u);   // grime on the lower flanks; an old white is never white
      let sw = max(fwidth(uv.y * 140.0), 1e-4);
      let scr = smoothstep(0.72, 0.95, nz(vec2f(uv.x * 1.3, uv.y * 140.0))) * (1.0 - smoothstep(0.08, 0.26, hgt)) * (1.0 - smoothstep(0.3, 0.8, sw));
      c = mix(c, desat(c, 0.7) * 1.35 + vec3f(0.03), scr * 0.55 * f32(craft));
      c = mix(c, desat(c, 0.8) * 0.9 + vec3f(0.04), (1.0 - smoothstep(0.0, 0.035, hgt)) * 0.3 * f32(craft));   // the worn keel
      let sandC = hexLin(0xa49479u) * (0.85 + 0.25 * nz(p.xz * 11.0));
      let low = (1.0 - smoothstep(0.0, 0.07 + 0.05 * nz(vec2f(uv.x * 4.0, 1.0)), hgt)) * smoothstep(0.35, 0.7, nz(vec2f(uv.x * 5.0, uv.y * 30.0)));
      c = mix(c, sandC, low * 0.6 * (1.0 - up) * f32(craft));   // (not on a hull turned up to the sky)
      m.a = c; m.rough = select(0.6, 0.5, dark); m.spec = 0.5;
      if (kay && deck) {
        let t = uv.x / ${CRAFT.kayakL.toFixed(2)} + 0.5;
        let well = smoothstep(0.34, 0.37, t) * (1.0 - smoothstep(0.68, 0.71, t)) * (1.0 - smoothstep(0.18, 0.24, lat));
        // sand carried in on feet, lying in the well's floor
        c = mix(c, sandC, well * smoothstep(0.45, 0.8, nz(p.xz * 7.0)) * 0.55);
        // the scupper holes: dark drains through the hull in the well floor (seat and footwell)
        var sc = 1e3; for (var i = 0; i < 3; i++) { let ta = (array<f32, 3>(0.4, 0.55, 0.66)[i] - 0.5) * ${CRAFT.kayakL.toFixed(2)}; sc = min(sc, length(vec2f(uv.x - ta, abs(lat) - 0.09))); }
        let hole = (1.0 - smoothstep(0.016, 0.024, sc)) * well;
        // the deck bungee across the tank well: black shock cord laced in a zig-zag
        let tw = smoothstep(0.13, 0.15, t) * (1.0 - smoothstep(0.26, 0.28, t));
        let zz = abs(fract((uv.x + 1.4) / 0.22) * 2.0 - 1.0) * 0.17;
        let cord = (1.0 - smoothstep(0.006, 0.013, abs(lat - zz))) * tw * (1.0 - smoothstep(0.4, 1.0, fwidth(uv.x / 0.22) * 8.0));
        c = mix(c, hexLin(0x141414u), max(cord, hole));
        m.a = c;
      }
    }
    case ${P.pump}u: {   // the fuel dispenser (render/harbourMesh.js fuelPump): code 0 its enamelled cabinet, 1 the head's bezel, 2 rubber
      if (code == 2u) { m.a = hexLin(0x1a1a19u) * (0.85 + 0.2 * nz(p.xz * 20.0 + vec2f(p.y * 9.0))); m.rough = 0.85; m.spec = 0.2; break; }
      if (code == 1u) { m.a = hexLin(0x35322eu) * (0.85 + 0.2 * nz(p.xz * 6.0 + vec2f(p.y * 4.0))); m.rough = 0.9; m.spec = 0.15; break; }   // matte: a glossy dark head mirrored the sky as navy
      // chalked off-white enamel, the panels each a little off, a seam between them, a faded maroon band near the top, grime and
      // rust creeping up from the foot, a few dents and drips
      let hgt = uv.y;
      m.a = hexLin(0xa49e91u) * (0.86 + 0.16 * nz(p.xz * 3.0 + vec2f(p.y * 1.5)));
      m.a *= 0.94 + 0.08 * hh(vec2f(floor(hgt / 0.36), floor((p.x + p.z) * 2.0)));
      m.a *= 1.0 - 0.55 * max(seam(hgt + 0.02, 0.36, 0.008), seam(uv.x + 0.26, 0.52, 0.01));
      let band = smoothstep(0.8, 0.81, hgt) * (1.0 - smoothstep(0.93, 0.94, hgt));
      m.a = mix(m.a, hexLin(0x6e2c25u) * (0.85 + 0.25 * nz(vec2f(uv.x * 4.0, hgt * 9.0))), band * 0.9);
      let foot = 1.0 - smoothstep(0.02, 0.28 + 0.12 * nz(vec2f(uv.x * 9.0, 2.0)), hgt);
      m.a = mix(m.a, hexLin(0x5b4433u), foot * 0.55);
      m.a = mix(m.a, m.a * 0.72, smoothstep(0.55, 0.85, nz(vec2f(uv.x * 14.0, hgt * 1.2))) * (1.0 - smoothstep(0.5, 1.0, hgt)) * 0.5);   // drips
      m.a = mix(m.a, hexLin(0x6a4a33u), smoothstep(0.6, 0.9, nz(vec2f(uv.x * 22.0, hgt * 2.5))) * (1.0 - smoothstep(0.78, 0.8, hgt)) * smoothstep(0.4, 0.78, hgt) * 0.45);   // rust weeping under the band
      // the product label and the grade buttons on each face: a dark panel, three pale squares under it
      let lab = step(abs(uv.x), 0.13) * step(0.5, hgt) * step(hgt, 0.7);
      let btn = step(abs(fract(uv.x / 0.08 + 0.5) - 0.5), 0.3) * step(abs(uv.x), 0.12) * step(0.42, hgt) * step(hgt, 0.46);
      m.a = mix(m.a, hexLin(0x2b2d2eu) * (0.85 + 0.2 * nz(p.xz * 30.0)), lab * 0.92);
      m.a = mix(m.a, hexLin(0x8f8a7eu), btn * 0.8);
      m.rough = mix(0.66, 0.9, lab); m.spec = mix(0.5, 0.15, lab);
    }
    case ${P.rock}u: {   // granite riprap: speckled, lichen on the tops, the wet line, the weed under it
      let s = nz(uv * 2.3) * 0.6 + nz(uv * 9.0) * 0.4;
      m.a = hexLin(0x6f6b65u) * (0.7 + 0.45 * s) * (0.9 + 0.2 * hh(floor(uv * 1.4)));
      m.a = mix(m.a, hexLin(0x86886au), smoothstep(0.75, 0.95, (*n).y) * smoothstep(0.6, 0.85, nz(uv * 4.0)) * 0.35);
      m.a = mix(m.a, m.a * vec3f(0.42, 0.45, 0.4), wet);
      m.rough = mix(0.9, 0.5, wet);
    }
    case ${P.core}u: { m.a = hexLin(0x625d55u) * (0.7 + 0.5 * nz(uv * 3.0)); m.a = mix(m.a, m.a * 0.5, wet); m.rough = 0.95; m.spec = 0.4; }
    case ${P.lamp}u: {   // a lantern: dark tinted glass by day; lit after dusk (the heads' bright, the pedestals' and pumps' soft)
      var c = vec3f(1.0, 0.92, 0.78);
      if (code == ${LAMP.green}u) { c = vec3f(0.1, 1.0, 0.35); } else if (code == ${LAMP.red}u) { c = vec3f(1.0, 0.12, 0.06); }
      m.a = c * 0.08 + vec3f(0.03); m.rough = 0.15; m.spec = 1.4;
      let rad = select(${LOOK.lampRad.toFixed(3)}, ${LOOK.headRad.toFixed(3)}, code <= ${LAMP.red}u);
      m.emit = select(c * rad, vec3f(1.01, 0.51, 0.176), code == ${LAMP.shaded}u) * night;
    }
    case ${P.gangway}u: { m.a = hexLin(0x9ea2a4u) * (1.0 - 0.45 * seam(uv.x, 0.3, 0.05)); m.rough = 0.45; m.metal = 0.6; }
    case ${P.concrete}u: {
      if (code == 1u) {   // fieldstone (a foundation, a chimney, a stoop): granite stones in courses, each its own grey-brown, mortar between
        let along = select(uv.x, uv.x + p.y * 0.0, abs((*n).y) < 0.5); let yy = select(p.y, uv.y, abs((*n).y) >= 0.5);
        let row = floor(yy / 0.22); let xo = along / 0.36 + hh(vec2f(row, 1.0)) * 3.0; let cell = floor(xo + 0.25 * sin(row * 3.1));
        let fx = fract(xo + 0.25 * sin(row * 3.1)); let fy = fract(yy / 0.22);
        let mortar = 1.0 - smoothstep(0.03, 0.09, min(min(fx, 1.0 - fx) * 0.36, min(fy, 1.0 - fy) * 0.22) / 0.22 * 2.2);
        let fwS = max(fwidth(yy / 0.22), 1e-4); let k = 1.0 - smoothstep(0.2, 0.6, fwS);
        let h0 = hh(vec2f(cell, row));
        let stone = mix(hexLin(0x5c574fu), hexLin(0x7a7367u), h0) * (0.85 + 0.25 * nz(vec2f(along, yy) * 6.0));
        m.a = mix(hexLin(0x77716au) * 0.95, mix(stone, hexLin(0x4a4640u), mortar), k);
        m.rough = 0.92; m.spec = 0.5;
        break;
      }
      // cast concrete (the walls' caps, plinths, the ramp): poured in 3 m bays each its own grey, the joint between them, the
      // aggregate's speckle, dark runoff and rust bleeding down its faces, its edges chipped, lichen and grime where feet never go
      let vert = abs((*n).y) < 0.5;
      let bay = floor(uv.x / 3.0);
      m.a = hexLin(0x9a968cu) * (0.86 + 0.16 * hh(vec2f(bay, 61.0))) * (0.85 + 0.22 * nz(p.xz * 0.6 + vec2f(p.y))) * (0.92 + 0.12 * nz(uv * 14.0));
      m.a *= 1.0 - 0.45 * seam(uv.x, 3.0, 0.025);
      if (vert) {
        let streak = smoothstep(0.45, 0.85, nz(vec2f(uv.x * 2.6, p.y * 0.5 + hh(vec2f(floor(uv.x * 2.6), 7.0)) * 5.0)));
        m.a = mix(m.a, m.a * vec3f(0.62, 0.6, 0.57), streak * 0.5);
        m.a = mix(m.a, hexLin(0x6a4a30u), smoothstep(0.7, 0.95, nz(vec2f(uv.x * 4.0, p.y * 0.7 + 3.0))) * 0.35);   // rust bleed
      } else {
        let edge = 1.0 - smoothstep(0.0, 0.35, abs(abs(uv.y) - 1.2));   // a walking cap's edges (1.2 m out)
        m.a = mix(m.a, m.a * vec3f(0.84, 0.87, 0.78), smoothstep(0.5, 0.9, nz(uv * 0.7)) * 0.3);   // lichen and grime
        m.a *= 1.0 - 0.15 * edge * nz(uv * 6.0);
      }
      m.a *= 1.0 - 0.25 * smoothstep(0.78, 0.95, nz(uv * 22.0 + vec2f(p.y * 9.0)));   // chips and pits
      m.a = mix(m.a, m.a * 0.55, wet); m.rough = 0.9;
    }
    case ${P.sheet}u: {   // steel sheet piles: the pans every 0.6 m (code 1: in the geometry; else turned in the normal). Decades of weather
                          // seen from the water: the coating gone to an even brown-grey, rusted through in broad patches metres long (one
                          // weathering field along the wall, never a colour per pan), an orange rust band in the splash zone, fine runs
                          // from the cap and the interlocks only where a pixel resolves them; the lake's pale ring above the water, the
                          // wet band and a thin film of algae at the line, silted under the water
      let u = uv.x / 0.6; let f = fract(u) * 2.0 - 1.0; let fw = fwidth(u);
      if (code == 0u) {
        let bend = sign(f) * smoothstep(0.55, 0.85, abs(f)) * 0.5 * (1.0 - smoothstep(0.2, 0.5, fw));
        *n = normalize(*n + bend * normalize(cross(vec3f(0.0, 1.0, 0.0), *n)));
      }
      let fine = 1.0 - smoothstep(0.15, 0.45, fwidth(uv.x * 3.0));   // the runs and interlocks resolved (fades out from across the basin)
      let top = 1.0 - smoothstep(0.0, 1.0, (0.85 - p.y) / 1.0);   // near the cap (the cap's foot at about 0.85 m over the lake)
      // the weathered coating: a brown-grey, mottled over metres along the wall and a little up it
      let mott = nz(vec2f(uv.x * 0.22, p.y * 0.6)) * 0.65 + nz(vec2f(uv.x * 0.9, p.y * 1.4 + 2.0)) * 0.35;
      m.a = mix(hexLin(0x2c2a28u), hexLin(0x3e352eu), smoothstep(0.25, 0.8, mott)) * (0.9 + 0.12 * nz(vec2f(uv.x * 2.3, p.y * 3.0)));
      // rust through the coating: broad patches (5-15 m along), deepest in the splash zone, a dull iron oxide, not a bright orange
      let patchR = smoothstep(0.45, 0.8, nz(vec2f(uv.x * 0.11 + 3.0, p.y * 0.35)) * 0.7 + nz(vec2f(uv.x * 0.5, p.y * 0.9)) * 0.3);
      let splash = smoothstep(-0.1, 0.15, p.y) * (1.0 - smoothstep(0.45, 0.9 + 0.2 * nz(vec2f(uv.x * 0.3, 7.0)), p.y));
      // the fine runs: thin streaks hanging from the cap, each its own length, faint; the interlocks' crevices hold a little more
      let col = floor(uv.x * 9.0); let runL = 0.3 + 1.0 * hh(vec2f(col, 2.0));
      let inter = 1.0 - smoothstep(0.0, 0.25, min(fract(u), 1.0 - fract(u)) * 2.0);
      let run = smoothstep(0.6, 0.9, nz(vec2f(uv.x * 9.0, p.y * 0.35 + hh(vec2f(col, 4.0)) * 9.0))) * (1.0 - smoothstep(0.0, runL, 0.85 - p.y));
      let rust = clamp(patchR * 0.45 + splash * 0.3 + (run * 0.3 + inter * 0.1) * fine + top * 0.1, 0.0, 1.0);
      let rustC = mix(hexLin(0x44301fu), hexLin(0x5e3b24u), nz(vec2f(uv.x * 1.7, p.y * 2.0)));
      m.a = mix(m.a, rustC, rust * 0.6);
      // the lake's ring: a pale band of dried silt and lime the falling lake leaves, 0.25 to 0.8 m over the water, streaked
      let ring = smoothstep(0.18, 0.26, p.y) * (1.0 - smoothstep(0.34, 0.46 + 0.1 * nz(vec2f(uv.x * 0.8, 1.0)), p.y));
      m.a = mix(m.a, hexLin(0x9a9584u) * (0.8 + 0.3 * nz(vec2f(uv.x * 2.5, p.y * 6.0))), ring * 0.4 * (0.5 + 0.5 * nz(vec2f(uv.x * 0.6, 3.0))));
      // the wet band and the algae film at the line
      let alg = smoothstep(-0.35, -0.05, p.y) * (1.0 - smoothstep(0.05, 0.22, p.y));
      m.a = mix(m.a, m.a * 0.45, wet);
      m.a = mix(m.a, hexLin(0x3c4426u) * (0.7 + 0.5 * nz(vec2f(uv.x * 5.0, p.y * 12.0))), alg * 0.7);
      m.rough = mix(mix(0.72, 0.9, rust), 0.4, wet); m.metal = mix(0.1, 0.0, rust); m.spec = mix(0.45, 0.8, wet);
      // under the water: the pans grown over with the lake's pale silt and algae (bare steel read as a black box through clear water)
      let under = 1.0 - smoothstep(-1.8, -0.3, p.y);   // the same ramp with low < high (a reversed smoothstep is undefined in WGSL)
      m.a = mix(m.a, hexLin(0x8a8466u) * (0.8 + 0.35 * nz(vec2f(uv.x * 0.7, p.y * 0.5))), under * 0.85);
      m.metal = mix(m.metal, 0.0, under); m.rough = mix(m.rough, 0.95, under);
    }
    case ${P.berth}u: {   // the berth's outline (docking phase 2): the chart's cream dashed stroke laid on the water, matte, a faint glow of its own
                          // so it reads in the dock's shade and at dusk (never a light: no bloom)
      m.a = hexLin(0xefe6d2u) * 0.85; m.rough = 0.95; m.spec = 0.15; m.emit = hexLin(0xefe6d2u) * ${LOOK.berthRad.toFixed(3)} * (1.0 - 0.7 * night);
    }
    case ${P.timber}u: {
      if (code == 1u || code == 3u) {   // the beach racks' timber (code 1 the upright 4×4s, 3 the 2×6s across): pressure-treated wood gone
                                        // silver-grey, the grain along each piece, each piece its own tone, a few dark checks
        let gu = select(vec2f(uv.x * 2.0, uv.y * 40.0), vec2f(uv.x * 40.0, uv.y * 2.0), code == 1u);
        let g = nz(gu + vec2f(p.x * 3.0 + p.z * 3.0, 0.0));
        m.a = hexLin(0x6a5f50u) * (0.72 + 0.38 * g) * (0.9 + 0.15 * hh(floor(vec2f(p.x + p.z, p.y) * 1.3)));
        m.a *= 1.0 - 0.45 * step(0.9, nz(gu * vec2f(0.4, 2.2) + vec2f(p.x * 5.0, 0.0)));
        m.rough = 0.92; m.spec = 0.45; break;
      }
      if (code == 4u) {   // a public pier's deck planks (0.19 m boards across the walk): sun-bleached grey-brown, each plank its own tone, the grain along
                          // it, the walked middle paler and smoother, dark gaps, a nail line over each joist, a few newer replaced planks
        let b = floor(uv.x / 0.19);
        let g = nz(vec2f(uv.x * 28.0, uv.y * 1.6 + b * 3.7));
        m.a = hexLin(0x7b6f60u) * (0.74 + 0.3 * hh(vec2f(b, 5.0))) * (0.82 + 0.26 * g);
        m.a = mix(m.a, hexLin(0x8f7556u) * (0.85 + 0.2 * g), step(0.93, hh(vec2f(b, 17.0))) * 0.8);   // a plank replaced last season
        m.a = mix(m.a, m.a * 1.14 + vec3f(0.006), (1.0 - smoothstep(0.3, 1.2, abs(uv.y))) * 0.5);   // the walked middle
        m.a *= 1.0 - 0.8 * seam(uv.x, 0.19, 0.014);
        m.a *= 1.0 - 0.35 * (1.0 - smoothstep(0.012, 0.03, abs(fract(uv.y / 0.6 + 0.5) - 0.5) * 0.6)) * step(abs(fract(uv.x / 0.19) - 0.5), 0.3) * (1.0 - smoothstep(0.1, 0.4, fwidth(uv.y / 0.6)));
        m.rough = 0.93; m.spec = 0.4; break;
      }
      if (code == 6u) {   // a floating dock's waler (the 2×12 frame round its deck): treated timber weathered grey-brown, the grain along it, each
                          // length its own tone, a bolt's dark washer every 1.2 m, damp and darker toward the water
        let g = nz(vec2f(uv.x * 1.1, p.y * 60.0));
        m.a = hexLin(0x63584bu) * (0.72 + 0.36 * g) * (0.86 + 0.2 * hh(vec2f(floor(uv.x / 3.6), 9.0)));
        m.a *= 1.0 - 0.5 * (1.0 - smoothstep(0.012, 0.03, length(vec2f((fract(uv.x / 1.2) - 0.5) * 1.2, p.y - 0.27)))) * (1.0 - smoothstep(0.2, 0.6, fwidth(uv.x / 1.2) * 20.0));
        m.a = mix(m.a, m.a * 0.55, 1.0 - smoothstep(0.12, 0.3, p.y));
        m.rough = 0.9; m.spec = 0.4; break;
      }
      if (code == 5u) {   // a pier's framing under the deck (stringers, caps, braces): dark treated timber, the grain along it, checks
        let g = nz(vec2f(uv.x * 1.3, uv.y * 30.0 + p.y * 9.0));
        m.a = hexLin(0x3f352cu) * (0.75 + 0.35 * g) * (0.9 + 0.15 * hh(floor(vec2f(p.x + p.z, p.y) * 0.9)));
        m.a = mix(m.a, m.a * 0.5, wet);
        m.rough = 0.9; m.spec = 0.4; break;
      }
      m.a = hexLin(0x8a7962u) * (0.8 + 0.25 * hh(vec2f(floor(uv.x / 0.15), 5.0))); m.a *= 1.0 - 0.6 * seam(uv.x, 0.15, 0.012); m.rough = 0.9; m.spec = 0.6;
    }
    case ${P.sign}u: {   // a painted sign board (render/placeMesh.js postSign; uv in metres from its middle and its foot; code: its colour): a
                         // routed border, two lines of letter-like marks (no words, no names: each mark a hashed 3 by 5 block letter,
                         // gaps between "words"), the paint chalked and checked by the sun, grime up from its foot
      var bgs = array<u32, 6>(0x25402fu, 0x4f211du, 0x22324au, 0x3a2e24u, 0x2c4a52u, 0x5b4a2au);
      let bg = hexLin(bgs[min(code, 5u)]); let ink = hexLin(0xc9bf9fu);
      let Hb = 0.9; let hwB = 1.2; let fw = max(fwidth(uv.x), fwidth(uv.y));
      let edge = min(hwB - abs(uv.x), min(uv.y, Hb - uv.y));
      let border = (1.0 - smoothstep(0.012, 0.018 + fw, abs(edge - 0.06))) * (1.0 - smoothstep(0.03, 0.09, fw));
      var mark = 0.0;
      for (var line = 0; line < 2; line++) {
        let y0 = select(0.4, 0.17, line == 1); let hL = select(0.3, 0.12, line == 1); let cw = hL * 0.72;
        let half = select(0.95, 0.7, line == 1);
        let cx = floor((uv.x + half) / cw); let gx = fract((uv.x + half) / cw); let gy = (uv.y - y0) / hL;
        if (abs(uv.x) < half && gy > 0.0 && gy < 1.0) {
          let word = step(0.16, hh(vec2f(cx + f32(code) * 17.0, 3.0 + f32(line))));
          let bx = floor(gx * 4.0); let by = floor(gy * 5.0);
          let on = step(0.38, hh(vec2f(cx * 5.0 + min(bx, 2.0) + f32(code) * 31.0, by + f32(line) * 9.0))) * step(bx, 2.5);
          let stem = step(bx, 0.5) * step(0.25, hh(vec2f(cx, 7.0 + f32(code))));
          mark = max(mark, word * max(on, stem) * (1.0 - smoothstep(0.012, 0.05, fw)) + word * 0.45 * smoothstep(0.012, 0.05, fw) * step(gx, 0.75));
        }
      }
      var c = mix(bg, ink, max(border * 0.8, mark));
      c = mix(c, desat(c, 0.5) * 1.1 + vec3f(0.01), 0.3 + 0.25 * nz(uv * 3.0));   // chalked
      c *= 0.9 + 0.12 * nz(uv * vec2f(40.0, 6.0));
      c = mix(c, hexLin(0x4a3f30u), (1.0 - smoothstep(0.0, 0.2 + 0.1 * nz(vec2f(uv.x * 6.0, 1.0)), uv.y)) * 0.35);
      m.a = c; m.rough = 0.7; m.spec = 0.4;
    }
    case ${P.cloth}u: {   // beach fabric (render/placeMesh.js): code bits 0-3 the colour, bit 4 every other panel in natural canvas (uv.x: the panel's
                          // index), bit 5 a towel (terry, woven bands along it; uv in m); uv.y on a canopy: 0 at the hub, 1 at the rim.
                          // Solution-dyed acrylic and cotton after a few summers: faded most where the sun lands, the weave, soft folds between
                          // the ribs, grime and damp along the rim
      var pal = array<u32, 16>(${CLOTH_HEX.map((h) => `0x${h.toString(16).padStart(6, '0')}u`).join(', ')});
      var c = desat(hexLin(pal[code & 15u]), 0.3) * 0.92;
      let towel = (code & 32u) != 0u;
      if ((code & 16u) != 0u && (u32(floor(uv.x)) & 1u) == 1u) { c = hexLin(pal[1]); }
      if (towel) {   // terry: two or three broad woven bands of a second tone with soft edges, the pile's fine mottle, the dips it lies in,
                     // a little sand in its low folds
        let hb = hh(vec2f(f32(code & 15u), 5.0));
        let band = smoothstep(0.3, 0.42, abs(fract(uv.x / 0.62 + hb) - 0.5)) * (1.0 - smoothstep(0.3, 0.9, fwidth(uv.x / 0.62)));
        c = mix(c, mix(c * 0.6, mix(c, hexLin(pal[1]), 0.55), step(0.5, hh(vec2f(f32(code & 15u), 9.0)))), band * 0.8 * step(hb, 0.75));
        let fold = nz(uv * 3.1);
        c *= (0.84 + 0.2 * nz(uv * 60.0)) * (0.8 + 0.35 * fold);
        *n = normalize(*n + vec3f(nz(uv * 3.1 + vec2f(0.15, 0.0)) - fold, 0.0, nz(uv * 3.1 + vec2f(0.0, 0.15)) - fold) * 2.2);   // the rumples it lies in
        m.a = mix(c, hexLin(0x8f8068u), (1.0 - smoothstep(0.2, 0.42, fold)) * smoothstep(0.55, 0.85, nz(uv * 40.0)) * 0.22);   // sand in the low folds
        m.rough = 0.97; m.spec = 0.12;
      } else {
        let top = smoothstep(-0.1, 0.35, (*n).y);
        c = mix(c, desat(c, 0.5) * 1.0 + vec3f(0.008), top * (0.3 + 0.25 * nz(p.xz * 1.3)));   // the sun's fading, uneven
        c *= 0.9 + 0.12 * nz(p.xz * 3.0 + vec2f(p.y * 2.0));
        c *= 1.0 - 0.07 * seam(p.x * 2.0 + p.z * 2.0 + p.y, 0.012, 0.004);   // the weave
        c = mix(c, c * vec3f(0.74, 0.72, 0.66), smoothstep(0.8, 1.0, uv.y) * (0.35 + 0.4 * nz(vec2f(uv.x * 5.0, 1.0))));   // grime along the rim
        let fr = fract(uv.x);
        let t = normalize(cross(vec3f(0.0, 1.0, 0.0), *n) + vec3f(1e-5));
        *n = normalize(*n + t * sin(fr * 6.2832) * 0.16 * smoothstep(0.15, 1.0, uv.y));   // the cloth bellies between two ribs
        c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.035, min(fr, 1.0 - fr))) * (1.0 - smoothstep(0.02, 0.2, fwidth(uv.x)));   // the seam over each rib
        m.a = c; m.rough = 0.94; m.spec = 0.2;
      }
    }
    case ${P.tube}u: {   // a pole or a frame: code 0 anodised aluminium gone dull, 1 an ash pole (varnish weathered off), 2 powder-coated steel in a
                         // chalked grey-white (a pop-up's legs), 3 dark steel, 4 a chair's or a cooler's moulded plastic (a chalked grey)
      let v = vec2f(p.x * 5.0 + p.z * 5.0, p.y * 3.0);
      m.a = hexLin(0x6f7173u) * (0.85 + 0.2 * nz(v)); m.rough = 0.5; m.metal = 0.35; m.spec = 0.7;
      if (code == 1u) { m.a = hexLin(0x86694au) * (0.8 + 0.3 * nz(vec2f(v.x * 6.0, v.y * 0.5))); m.rough = 0.8; m.metal = 0.0; m.spec = 0.5; }
      else if (code == 2u) { m.a = hexLin(0x8a8984u) * (0.86 + 0.16 * nz(v * 2.0)); m.rough = 0.6; m.metal = 0.0; m.spec = 0.6; }
      else if (code == 3u) { m.a = hexLin(0x2d2e2fu) * (0.85 + 0.25 * nz(v * 2.0)); m.rough = 0.6; m.metal = 0.3; m.spec = 0.7; }
      else if (code == 4u) { m.a = hexLin(0x8b8a84u) * (0.86 + 0.16 * nz(v * 2.0)); m.rough = 0.7; m.metal = 0.0; m.spec = 0.4; }
    }
    default: {}
  }
  return m;
}
// a house's weather (the tag: its ground and eave, world m; the eave negative on an end wall or a gable, holding the ridge): on its
// facade parts the soil and rain splash up from the ground with a ragged top, the drip streaks hanging from the eave, the eave's
// occlusion and its cast shadow (the eave's overhang seen at the sun's elevation across the wall: the shadow map is too coarse for
// it); on its roof the dirt and needles gathered toward the eave. Low frequencies only past the boards' scale, so the weathering
// survives the distance at which the boards' detail is filtered away
struct Wx { a: vec3f, ao: f32, sun: f32 }
fn weather(part: u32, p: vec3f, n: vec3f, tg: vec2f, s: vec3f, a: vec3f, ao: f32) -> Wx {
  var o = Wx(a, ao, 1.0);
  let endWall = tg.y < 0.0; let eave = abs(tg.y);
  let above = p.y - tg.x; let below = eave - p.y;
  let facade = abs(n.y) < 0.35 && (part == ${P.wall}u || part == ${P.trim}u || part == ${P.glass}u || part == ${P.door}u || part == ${P.concrete}u || part == ${P.timber}u);
  let al = dot(p.xz, normalize(vec2f(-n.z, n.x) + vec2f(1e-5)));   // along the wall (m)
  if (facade && abs(p.x+3070.) < 740. && abs(p.z+24200.) < 420.) {
    let resin = nz(vec2f(al*3.1,p.y*.36));
    let shadow = nz(p.xz*.26 + p.y*.19);
    o.a *= (.67+.39*resin)*vec3f(1.08,1.,.91);
    o.ao *= .59+.41*shadow;
  }
  if (facade) {
    // the splash: soil and rain-splash up to about 1.2 m, darker and more brown at the foot, its top edge ragged
    let rag = 0.3 * nz(vec2f(al * 0.9, 3.7)) + 0.15 * nz(vec2f(al * 4.0, 9.1));
    let sp = 1.0 - smoothstep(0.0, 1.0, (above - 0.35 - rag) / 1.0);
    o.a = mix(o.a, o.a * vec3f(0.62, 0.57, 0.5), sp * 0.6);
    // the contact with the ground: soil, needles and moss on the lowest 0.1 to 0.4 m over the lawn, in tongues, so the wall never meets the lawn
    // as a clean line
    let soil = 1.0 - smoothstep(0.0, 0.12, above - 0.55 - 0.3 * nz(vec2f(al * 1.7, 5.3)));   // (the tag's ground is the walls' foot, 0.6 m under the floor; the lawn meets them about 0.45 m up)
    o.a = mix(o.a, mix(vec3f(0.055, 0.045, 0.032), vec3f(0.05, 0.06, 0.03), nz(vec2f(al * 3.0, p.y * 4.0))), soil * 0.75);
    // the drip streaks: long and narrow, hanging from the eave (on the long walls) and from the window sills' line, fading down
    let col = floor(al * 2.2); let len = 1.2 + 2.6 * hh(vec2f(col, 5.0));
    let streak = smoothstep(0.45, 0.85, nz(vec2f(al * 2.2, p.y * 0.18 + hh(vec2f(col, 1.0)) * 7.0))) * (1.0 - smoothstep(0.0, len, below));
    let st = select(streak, streak * 0.4, endWall) * select(1.0, 0.4, part == ${P.glass}u);
    o.a = mix(o.a, o.a * vec3f(0.78, 0.78, 0.76), st * 0.55);
    // the eave's occlusion: the sky hidden under the overhang (on an end wall: under the rakes, toward the ridge)
    o.ao = ao * mix(0.62, 1.0, smoothstep(0.0, select(1.1, 1.6, endWall), below));
    // the eave's cast shadow on a long wall: the overhang (0.8 m) over the sun's tangent across the wall
    if (!endWall) {
      let nxz = normalize(vec2f(n.x, n.z) + vec2f(1e-5));
      let tanE = s.y / max(dot(vec2f(s.x, s.z), nxz), 1e-3);
      o.sun = smoothstep(-0.04, 0.04, below - 0.8 * max(tanE, 0.0));
    }
  }
  if (part == ${P.roof}u && !endWall) {
    // the roof's foot: needles, dirt and lichen gathered along the eave, in tongues up the slope
    let up = p.y - eave;
    let tongue = 0.6 * nz(vec2f(al * 0.7, 2.0)) + 0.4 * nz(vec2f(p.x * 1.9, p.z * 1.9));
    let foot = 1.0 - smoothstep(-0.6, 0.6 + 1.6 * tongue, up);
    o.a = mix(o.a, o.a * vec3f(0.72, 0.74, 0.6), foot * 0.6);
  }
  return o;
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = v.world; var n = normalize(v.n); let s = normalize(F.sun.xyz);
  let night = 1.0 - smoothstep(${LOOK.nightSin[1].toFixed(3)}, ${LOOK.nightSin[0].toFixed(3)}, s.y);
  let V = normalize(F.cam.xyz - p);
  var m = material(v.part, v.code, p, v.uv, &n, night);
  var aoV = v.ao; var sunVis = 1.0;
  if (abs(v.tg.y) > 0.5) { let w = weather(v.part, p, n, v.tg, s, m.a, v.ao); m.a = w.a; aoV = w.ao; sunVis = w.sun; }
  let A = m.a * aoV;
  let nl = max(dot(n, s), 0.0);
  var shadow = 0.0; if (nl > 0.001) { shadow = shadowAt(p, nl) * sunVis; }
  let eSky = LIGHT.sky.rgb + nightLand();
  var col: vec3f;
  if (p.y < 0.0 && v.part != ${P.berth}u) {   // the berth's mark rides the water: lit as above it even in a trough
    let dep = -p.y;
    let sinT = sqrt(max(1.0 - V.y * V.y, 0.0)) / NW; let cosT = sqrt(max(1.0 - sinT * sinT, 0.0));
    let sinS = sqrt(max(1.0 - s.y * s.y, 0.0)) / NW; let cosS = sqrt(max(1.0 - sinS * sinS, 0.0));
    let T = exp(-WK * (dep / max(cosT, 0.05) + dep / max(cosS, 0.1)));
    let E = 0.98 * (LIGHT.sun.rgb * shadow + eSky);
    let lit = A * (0.35 + 0.65 * (0.75 * nl + 0.25 * (0.5 + 0.5 * n.y)));
    col = WUP * E / PI * (lit * T + RINF * (1.0 - T));
  } else {
    // the houses' rules (render/buildings.js HOUSE): the sky's light toward neutral (no blue cast on the white trim), and at night the
    // walls, decks and roofs sit dark (the ambient trimmed to ${LOOK.nightAmb}): only the windows and the lamps glow
    let eSun = sunLand(p, s) * nl * shadow;
    var sk = skyIrr(n); sk = mix(sk, vec3f(dot(sk, vec3f(0.2126, 0.7152, 0.0722))), ${LOOK.skyNeutral.toFixed(2)});
    let trimN = mix(1.0, ${LOOK.nightAmb.toFixed(2)}, night);
    // Cool fill from the lake and a lower, warm band along the twilight horizon.
    let floorK = select(1.0, 0.42 + 0.58 * smoothstep(0.0, 1.05, p.y - v.tg.x), abs(v.tg.y) > 0.5);
    let lake = vec3f(0.055, 0.077, 0.116) * (0.48 + 0.52 * n.y + 0.34 * (1.0 - smoothstep(0.0, 2.5, p.y)));
    let west = vec3f(0.095, 0.053, 0.032) * max(0.0, dot(n, normalize(vec3f(-0.92, 0.24, -0.35))));
    let dusk = night * smoothstep(-0.14, -0.025, s.y);
    // The path is shaded by shore pines. Keep the roof and horizontal
    // decks below the brightness of the evening sky.
    let openness = select(.82 - .31 * max(n.y, 0.), .16, v.part == ${P.path}u);
    let fill = (lake + west) * dusk * aoV * floorK * openness + officeGlow(p, night) * night;
    let E = fill + eSun + (sk + eSky * (0.5 + 0.5 * n.y)) * SKY_K * mix(1.0, aoV, 0.6) * trimN;
    col = A * (1.0 - m.metal) * E / PI + shoreSpec(n, V, s, A, m.rough, m.metal, eSun) * m.spec * aoV * trimN + m.emit;
    if (v.part == ${P.cloth}u && (v.code & 32u) == 0u) {   // a canopy's cloth passes a share of the sun: its shaded side glows in its own colour
      let back = max(dot(-n, s), 0.0);
      if (back > 0.001) { col += m.a * sunLand(p, s) * back * shadowAt(p + n * 0.3, back) * ${LOOK.clothPass.toFixed(2)} / PI; }
    }
  }
  var out = aerial(col, v.pos.xy, p);
  let toP = p - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }
  return vec4f(out, 1.0);
}
// the rental craft's contact shade on the sand: drawn over the ground just after the harbour (multiplied into what is there, no
// depth written; the craft themselves stand in front of it), each craft's soft occlusion round its footprint where it meets the sand
// and its sun shadow (its footprint swept away from the sun between its underside's and its top's heights), the terrain's own
// shadow and the overcast taking the sun's share away (the sun map's 2.4 m texel is far too coarse for a kayak)
struct SVO { @builtin(position) pos: vec4f, @location(0) world: vec3f }
@vertex fn vsShade(@location(0) p: vec3f) -> SVO { var o: SVO; o.world = p + HU.origin.xyz; o.pos = F.viewProj * vec4f(o.world, 1.0); return o; }
@fragment fn fsShade(v: SVO) -> @location(0) vec4f {
  let s = normalize(F.sun.xyz);
  let q = v.world.xz - HU.origin.xz;
  var sunK = smoothstep(0.0, 0.08, s.y) * clamp(F.storm.y, 0.0, 1.0);
  if (sunK > 0.001) { sunK *= shadowAt(v.world, max(s.y, 0.05)); }
  let cot = sqrt(max(1.0 - s.y * s.y, 0.0)) / max(s.y, 0.05);
  let sd = normalize(-s.xz + vec2f(1e-5));
  var f = 1.0;
  for (var i = 0u; i < u32(SHU.n.x); i++) {
    let A = SHU.q[2u * i]; let B = SHU.q[2u * i + 1u];
    let d = q - A.xy; let e = A.zw; let ez = vec2f(-e.y, e.x);
    let lp = vec2f(dot(d, e), dot(d, ez)); let hs = max(B.xy, vec2f(0.05));
    // the occlusion where it meets the sand (only a craft on the ground): darkest under its middle, gone 0.4 m out
    let ra = length(lp / (hs + vec2f(0.4)));
    let ao = 1.0 - 0.42 * exp(-B.z * 5.0) * (1.0 - smoothstep(0.5, 1.0, ra));
    // the sun shadow: the footprint (a rounded box, normalised) swept along the sun's way from its underside's height to its top's
    let ol = vec2f(dot(sd, e), dot(sd, ez));
    let a0 = ol * min(B.z * cot, 8.0) / hs; let a1 = ol * min(B.w * cot, 8.0) / hs;
    let qn = lp / hs; let ab = a1 - a0;
    let t = clamp(dot(qn - a0, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    let w = abs(qn - a0 - ab * t);
    let r = pow(pow(w.x, 3.0) + pow(w.y, 3.0), 1.0 / 3.0);
    let soft = 0.1 + 0.05 * t * min(length(ab * hs), 4.0);
    let sh = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, r)) * sunK;
    f = min(f, min(ao, 1.0 - 0.58 * sh));
  }
  return vec4f(vec3f(f), 1.0);
}`;

export const HARBOUR_SHADOW_WGSL = (fs) => `${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${SHADOW_STRUCT}
@group(1) @binding(0) var<uniform> SH: Shadow;
struct HarbourU { t: vec4f, origin: vec4f }
@group(1) @binding(1) var<uniform> HU: HarbourU;
@vertex fn vs(@location(0) p: vec3f) -> @builtin(position) vec4f { return SH.vp * vec4f(p + HU.origin.xyz, 1.0); }`;

// is the eye within r of the harbour's box (or its centre before the plan is in)?
export const nearHarbour = (eye, box, r) => {
  if (!box) return Math.hypot(eye[0] - HARBOUR_CENTRE[0], eye[2] - HARBOUR_CENTRE[1]) < r + 160;
  const dx = Math.max(box[0] - eye[0], 0, eye[0] - box[3]), dz = Math.max(box[2] - eye[2], 0, eye[2] - box[5]);
  return Math.hypot(dx, dz) < r;
};

export function createHarbour({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full', phone = false, neighbours = [], loadPlan = null, ready = () => true, onYard = null, errors = [] }) {   // ready(): its pipelines' group serves (a phone builds them after the first frame)
  const range = RANGE[tier] ?? RANGE.full, farRange = phone ? RANGE.farPhone : RANGE.far;
  const stats = { tier, ready: false, near: false, level: null, verts: 0, triangles: 0, farTriangles: 0, shadowTris: 0, buildMs: null, farBuildMs: null, bytes: 0, dynVerts: 0, draws: 0, counts: null };
  let mesh = null, dvbuf = null, dibuf = null, drawBG = null, shBG = null, loadP = null, dynCount = 0, near = false, failed = false;
  const ubuf = device.createBuffer({ label: 'harbour-u', size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), U4 = new Float32Array(8);
  const shadeU = device.createBuffer({ label: 'harbour-shade-u', size: 16 + CRAFT.shadeMax * 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const planes = new Float64Array(20), shPlanes = new Float64Array(20);
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const drawBGL = device.createBindGroupLayout({ label: 'harbour', entries: [{ binding: 0, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 1, visibility: FR, sampler: { type: 'comparison' } }, { binding: 2, visibility: FR, buffer: { type: 'uniform' } }, { binding: 3, visibility: VX | FR, buffer: { type: 'uniform' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const shBGL = device.createBindGroupLayout({ label: 'harbour-shadow', entries: [{ binding: 0, visibility: VX, buffer: { type: 'uniform' } }, { binding: 1, visibility: VX, buffer: { type: 'uniform' } }] });
  const vlayout = [{ arrayStride: STRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'unorm8x4' }, { shaderLocation: 3, offset: 20, format: 'float32x2' }] }];
  // the pipelines at load (the registry builds nothing after the first frame); the plan's origin is the uniform's
  const mod = reg.shader('harbour', HARBOUR_WGSL(frameStruct, tier));
  reg.add('harbour', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, drawBGL] }),
    vertex: { module: mod, entryPoint: 'vs', buffers: vlayout }, fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  // the rental craft's contact shade: the same bindings, multiplied over what is drawn (dst × src), no depth written
  reg.add('harbour-shade', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, drawBGL] }),
    vertex: { module: mod, entryPoint: 'vsShade', buffers: [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
    fragment: { module: mod, entryPoint: 'fsShade', targets: [{ format: hdrTarget.format, blend: { color: { operation: 'add', srcFactor: 'zero', dstFactor: 'src' }, alpha: { operation: 'add', srcFactor: 'zero', dstFactor: 'one' } } }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const ms = reg.shader('harbour-shadow', HARBOUR_SHADOW_WGSL(frameStruct));
  reg.add('harbour-shadow', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, shBGL] }),
    vertex: { module: ms, entryPoint: 'vs', buffers: [{ arrayStride: STRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } });
  drawBG = device.createBindGroup({ label: 'harbour', layout: drawBGL, entries: [{ binding: 0, resource: shadow.view }, { binding: 1, resource: shadow.sampler }, { binding: 2, resource: { buffer: shadow.buffer } }, { binding: 3, resource: { buffer: ubuf } }, { binding: 4, resource: { buffer: shadeU } }] });
  shBG = device.createBindGroup({ label: 'harbour-shadow', layout: shBGL, entries: [{ binding: 0, resource: { buffer: shadow.buffer } }, { binding: 1, resource: { buffer: ubuf } }] });
  const places = createPlaces({ device, reg, frameBGL, frameStruct, sky, shadow, drawBGL, shBGL, hdrTarget, msaa, depthFormat, tier, ready, errors });
  stats.places = places.stats;
  const mk = (a, usage, label) => { const bytes = a instanceof ArrayBuffer ? new Uint8Array(a) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength); const b = device.createBuffer({ label, size: Math.max(16, Math.ceil(bytes.byteLength / 4) * 4), usage: usage | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(b, 0, bytes); return b; };
  // two levels: the tier's own mesh near (RANGE[tier]) and the lite one past it out to the far range (a phone's lite serves both)
  const levels = [{ tier, range, mesh: null, vbuf: null, ibuf: null }];
  if (tier !== 'lite') levels.push({ tier: 'lite', range: farRange, mesh: null, vbuf: null, ibuf: null }); else levels[0].range = farRange;
  let plan = null, drawn = null;
  function build(L) {
    const t0 = performance.now();
    L.mesh = buildHarbour(plan, { tier: L.tier, neighbours: L === levels[0] ? neighbours : [] });
    L.ms = +(performance.now() - t0).toFixed(1);
    L.vbuf = mk(L.mesh.V, GPUBufferUsage.VERTEX, `harbour-verts-${L.tier}`); L.ibuf = mk(L.mesh.I, GPUBufferUsage.INDEX, `harbour-index-${L.tier}`);
    const sh = L === levels[0] ? L.mesh.shade : null;
    if (sh) {   // the near level's contact shade: its ground grid and its records (the far level draws none)
      L.svbuf = mk(sh.P, GPUBufferUsage.VERTEX, 'harbour-shade-verts'); L.sibuf = mk(sh.I, GPUBufferUsage.INDEX, 'harbour-shade-index'); L.shadeN = sh.I.length;
      const u = new Float32Array(4 + CRAFT.shadeMax * 8); u[0] = sh.count; u.set(sh.records, 4); device.queue.writeBuffer(shadeU, 0, u);
      stats.shadeCraft = sh.count; stats.shadeTris = sh.I.length / 3;
    }
    if (L === levels[0]) {
      mesh = L.mesh;
      U4[4] = mesh.origin[0]; U4[5] = 0; U4[6] = mesh.origin[1]; U4[7] = 0;
      device.queue.writeBuffer(ubuf, 0, U4);
      stats.verts = mesh.verts; stats.triangles = mesh.I.length / 3; stats.shadowTris = mesh.shadowCount / 3; stats.counts = mesh.counts; stats.buildMs = L.ms;
    } else { stats.farTriangles = L.mesh.I.length / 3; stats.farBuildMs = L.ms; if (!mesh) { U4[4] = L.mesh.origin[0]; U4[6] = L.mesh.origin[1]; device.queue.writeBuffer(ubuf, 0, U4); } }
    stats.bytes = levels.reduce((b, q) => b + (q.mesh ? q.mesh.V.byteLength + q.mesh.I.byteLength : 0), 0);
    stats.ready = true;
  }
  function load() {
    return (loadP ??= (async () => {
      plan = loadPlan ? await loadPlan() : (await import('../assets/towns/harbour.json')).default;
      // the shore's pines are the forest's own trees (render/forest.js setYard, through main.js with the buildings' yards)
      const T = [...(plan.shore?.trees ?? [])];
      if (tier === 'full' && T.length) T.push(
        [12950.1,-565.1,8.1,2], [12949.6,-567.2,4.8,1], [12944.4,-563.7,10.2,0],
        [12959.1,-557.4,14.2,1], [12956.1,-550.9,8.3,1], [12965.9,-555.6,13.8,0],
        [12995.3,-529.6,12.3,2], [12992.0,-524.2,7.9,1], [12990.0,-612.9,13.4,1]);
      // (no foundation shrubs: the shrub cards read as soft green mounds against the walls, and the basin's defensible-space
      // practice keeps the first 1.5 m round a building free of plants; the drip bed and the moss band stand there)
      if (onYard && T.length) { const xs = T.map((t) => t[0]), zs = T.map((t) => t[1]); onYard({ x0: Math.min(...xs) - 30, z0: Math.min(...zs) - 30, x1: Math.max(...xs) + 30, z1: Math.max(...zs) + 30, recs: [...T.map(([x, z, h, layer]) => ({ x, z, h, r: (0.9 + 0.09 * h) * 1.1, layer }))] }); stats.trees = T.length; }
      dvbuf = device.createBuffer({ label: 'harbour-dyn-verts', size: DYN_CAP.verts * STRIDE, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      dibuf = device.createBuffer({ label: 'harbour-dyn-index', size: DYN_CAP.idx * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    })().catch((e) => { failed = true; errors.push(`harbour: ${e?.message ?? e}`); }));
  }
  const scratch = { V: new ArrayBuffer(DYN_CAP.verts * STRIDE), I: new Uint32Array(DYN_CAP.idx) };
  const inView = (box, vp) => (frustumPlanes(vp, planes), boxInFrustum(planes, box[0], box[1], box[2], box[3], box[4], box[5]));
  return {
    stats, range, farRange, load, places,
    // a capture: the plan and the levels the eye needs before the first frame
    async prime(eye = null) { if (eye) await places.prime(eye); if (eye && !nearHarbour(eye, null, farRange)) return; await load(); for (const L of levels) if (plan && !L.mesh && (!eye || nearHarbour(eye, null, L.range))) build(L); },
    get near() { return near; }, get mesh() { return mesh; }, get level() { return drawn?.tier ?? null; },
    // the first view's check (engine/firstView.js): every level this eye needs is built and its pipelines serve (out of range, or a
    // failed load: nothing to wait for)
    settled(eye) {
      if (!places.settled(eye)) return false;
      if (failed || !nearHarbour(eye, null, farRange)) return true;
      return !!plan && ready() && !levels.some((q) => !q.mesh && nearHarbour(eye, null, q.range === farRange ? q.range : q.range * RANGE.buildK));
    },
    // eye: [x, y, z]; o: { t (s), dyn: { pose, lines, toWorld, mark } | null } (mark: the berth's outline, harbourMesh.js dynamicHarbour)
    update(eye, viewProj, o = {}) {
      places.update(eye, viewProj, o.t ?? 0);
      if (!loadP && nearHarbour(eye, null, farRange)) load();
      // a level is built once the eye comes within its range (one a frame: the near one first)
      if (plan) { const L = levels.find((q) => !q.mesh && nearHarbour(eye, null, q.range === farRange ? q.range : q.range * RANGE.buildK)); if (L) build(L); }   // the near level a little ahead of its range; the far one at it
      drawn = ready() ? levels.find((q) => q.mesh && nearHarbour(eye, q.mesh.box, q.range)) ?? null : null;
      near = !!drawn && drawn === levels[0] && inView(drawn.mesh.box, viewProj);
      if (drawn && !inView(drawn.mesh.box, viewProj)) drawn = null;
      stats.near = near; stats.level = drawn?.tier ?? null;
      if (!drawn) { stats.draws = 0; return; }
      U4[0] = (o.t ?? 0) % 1000;
      device.queue.writeBuffer(ubuf, 0, U4);
      dynCount = 0;
      const d = o.dyn;
      if (near && d && ((d.lines?.length ?? 0) > 0 || d.mark)) {
        const r = dynamicHarbour(d.pose, d.lines, mesh.origin, d.toWorld, DYN_CAP, scratch, d.mark ?? null);
        if (r.count) { device.queue.writeBuffer(dvbuf, 0, r.V, 0, r.verts * STRIDE); device.queue.writeBuffer(dibuf, 0, r.I.buffer, 0, r.count * 4); dynCount = r.count; stats.dynVerts = r.verts; }
      }
      stats.draws = 1 + (dynCount ? 1 : 0) + (drawn.shadeN && near ? 1 : 0);
    },
    draw(pass, c) {
      places.draw(pass, c);
      if (!drawn) return;
      const M = drawn.mesh;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, drawBG);
      pass.setPipeline(reg.get('harbour'));
      pass.setVertexBuffer(0, drawn.vbuf); pass.setIndexBuffer(drawn.ibuf, 'uint32'); pass.drawIndexed(M.I.length); c.calls++; c.triangles += M.I.length / 3;
      if (dynCount) { pass.setVertexBuffer(0, dvbuf); pass.setIndexBuffer(dibuf, 'uint32'); pass.drawIndexed(dynCount); c.calls++; c.triangles += dynCount / 3; }
      if (drawn.shadeN && near) { pass.setPipeline(reg.get('harbour-shade')); pass.setVertexBuffer(0, drawn.svbuf); pass.setIndexBuffer(drawn.sibuf, 'uint32'); pass.drawIndexed(drawn.shadeN); c.calls++; c.triangles += drawn.shadeN / 3; }
    },
    // the buildings and the canopy into the terrain's sun shadow map (the first shadowCount indices of the drawn level)
    shadowCaster: { draw(pass, c) {
      frustumPlanes(shadow.matrix.vp, shPlanes);
      places.shadowDraw(pass, c, shPlanes);
      const L = drawn; if (!L || !L.mesh.shadowCount || !ready()) return;
      if (!boxInFrustum(shPlanes, L.mesh.box[0], L.mesh.box[1], L.mesh.box[2], L.mesh.box[3], L.mesh.box[4], L.mesh.box[5])) return;
      pass.setBindGroup(1, shBG); pass.setPipeline(reg.get('harbour-shadow'));
      pass.setVertexBuffer(0, L.vbuf); pass.setIndexBuffer(L.ibuf, 'uint32'); pass.drawIndexed(L.mesh.shadowCount); c.calls++;
    } },
  };
}
