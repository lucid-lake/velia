// The gliders' look in one place: the materials the three crafts and their pilots share (render/glider.js), as render/boatLook.js
// is the boats'. One WGSL string (GLIDER_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js) and the pilot's light
// (render/pilotLight.js). Pure: no GPU.
//   gh, gn                  a hash and a value noise
//   gline, gband, rbox      a thin line kept to its energy under a pixel, a flat band, a rounded rectangle's distance
//   cloth                   shadeM's fabric terms plus the light through the cloth (a thin sheet)
//   envSkyline, skylineAt   what a large gloss surface mirrors along R: the sky, the shore round the craft (its skyline gHz
//                           and waterline gSh, RIDGE, SHORE), the lake and the land under it (gEnvLand); envAt the same
//                           without the shore, for small parts
//   paint, metalShade       a painted or gelcoat finish under a clear coat; bare or anodised metal
// The gliders' palette and finishes (linear): the lake's deep colour and the land's (forest over granite) as a gloss surface mirrors
// them from above, the wind waves' slope that keeps the lake's mirror dark (slope: their faces' tilt toward the eye, the sine); the sailplane's gelcoat,
// polished white held under 0.70 (never toy white, as the boats' cap: render/boatLook.js), the laminate's long waves and the orange
// peel (m: their heights); the hang glider's tubes a near-black grey anodising (a low sun's direct light lifts a mid grey to
// tan) and its steel fittings (never chrome), the harness's back panel a navy-black nylon (a sunset's direct light reads a
// paler cloth as bronze; a saturated blue there read as a pool float)
export const LOOK = Object.freeze({ lake: Object.freeze([0.010, 0.026, 0.060]), slope: 0.18, land: Object.freeze([0.020, 0.030, 0.016]),
  gelcoat: Object.freeze([0.64, 0.64, 0.62]), waveM: 0.0018, peelM: 0.0003,
  anodised: Object.freeze([0.02, 0.0205, 0.0215]), steel: Object.freeze([0.46, 0.46, 0.47]), podBack: Object.freeze([0.016, 0.018, 0.027]) });
// the share of the low sun's glow (render/duskRim.js rimGlow; render/glider.js and render/gliderPilot.js set it) the crafts and their pilots take: the glow lights a face from the
// bright band round the sun's bearing only, a small part of its sky, so at the full share the dark Cordura, the navy Dacron and the
// grey tubes all lit to one warm beige (a painted toy's single tone); at this share each keeps its own colour into a low sun
export const CRAFT_RIM = 0.15;
// the crafts' dyes and paints (linear), the game's own palette held as real cloth and paint (muted, never a toy's bright): navy the
// brand's navy (#1C2340); cream an undyed sailcloth in the brand's cream (#EFE6D2); chart the chart's water blue (#2E6CB2, its 14 m
// depth tone). The navy is the lake's own: a craft reads against the lake and the forest by its cream or white, the navy and the blue
// its trim
export const DYE = Object.freeze({ navy: Object.freeze([0.0116, 0.0168, 0.0513]), cream: Object.freeze([0.50, 0.46, 0.37]),
  chart: Object.freeze([0.022, 0.120, 0.356]) });
// the sun through a dyed cloth: the dye's own colour, its brightest channel at 0.9 (a dark cloth passes a dim grey)
export const throughTint = (c) => { const m = Math.max(...c); return Object.freeze(m < 0.1 ? [0.2, 0.2, 0.21] : c.map((x) => 0.9 * x / m)); };
// the shore a gloss surface mirrors (linear albedos under the day's light): the conifer forest's dark green (LOOK.land), the granite
// and bare slopes showing through it, the pale sand and boulders at the water's edge; rock: the share of a slope that is granite
// where its noise says so; beach: the sand's band over the waterline (radians of the mirror's angle); trees: the tree line's
// serration over the ridge (radians) and how many crowns span one bearing step (HZ_N); slopeK: how fast the slope's noises change
// with the mirror's angle over the waterline (per radian)
export const SHORE = Object.freeze({ granite: Object.freeze([0.11, 0.10, 0.085]), sand: Object.freeze([0.30, 0.27, 0.21]), rock: 0.45, beach: 0.0035,
  trees: 0.004, crowns: 35, slopeK: 4 });
// the sailplane's polished clear coat (gelcoat): its reflectance head on (f0: over a bare dielectric's 0.04, a waxed show polish) and
// how fast it climbs toward grazing (pow: under the Schlick 5, so the polish mirrors the world over more of a curved skin, the way a
// waxed glass-fibre wing reads in photos; not so far under it that a tight curve, the nose or a sill, turns to a chrome's mirror), the sun's
// tight glint (rough) and the haze round it from the orange peel (hazeRough, its share haze); the sun's streak along a wing's span
// (streak: the lobe's roughness along the span, across the chord, its share: coatStreak); level: the share of an eye's height over the
// skin the mirror drops (levelView); landDim: the share of the white's light taken where the mirror sees the land under the skyline
// (the shore's dark band reads in the white at 1x, as in photos of a polished wing; without it the white's diffuse drowned the band);
// up: the normal's height over which a face keeps the plain mirror (from up[0], fully at up[1]: a canopy's top and a wing's upper skin
// mirror the sky over them); blur: the coat's gloss lobe (rad), the half width of the land's falloff in the white and of the mirrored
// shore's edges, so the band follows the skin's curve softly, never a crisp line along the chord; stands: the forest's stands in the
// band (cycles per bearing step, per radian down from the skyline, how far a stand's dark parts from its mean); hue: how much more of
// the red and the blue than of the green the band takes (the conifers' colour, never a grey stain); aoMirror: the share of the mirror
// left where the skin's occlusion is full (the wing's root, the canopy's lip: the craft hides the world there)
export const COAT = Object.freeze({ f0: 0.2, pow: 2.0, rough: 0.105, hazeRough: 0.30, haze: 0.45, streak: Object.freeze([0.45, 0.07, 0.32]), level: 0.7, landDim: 0.31,
  up: Object.freeze([0.94, 1.0]), blur: 0.08, stands: Object.freeze([4, 14, 0.55]), hue: 0.5, aoMirror: 0.4 });
// the skyline a gloss surface mirrors over the horizon (radians): the terrain's on HZ_N bearings (render/glider.js horizonRing) plus
// base (the far ridges past the samples) and amp × a noise by the bearing (the line's peaks); soft: the line's half width;
// haze: the far ridges' share of the horizon's sky, none where the slope stands over nearY[1] from its waterline (a near slope); shore: the
// soft edge where the sky meets the ground under the horizon over open water
// the world's light on the gelcoat (worldShare): the least of the sky's light a face turned down to the shore keeps (the lake and
// the forest's own bounce, the haze)
export const WORLD_LIGHT = Object.freeze({ floor: 0.25 });
export const HZ_N = 16;
// the land a gloss surface mirrors under the craft (gGround: the craft's height over it, m; gCraft: its x, z): where R meets the
// ground's plane, stands of forest (LOOK.land) broken by clearings of dry grass (meadow) and granite or dirt (rock, SHORE.granite) at
// patch[0] m and patch[1] m (their shares: open, rock), so a wing's underside and a fuselage's lower side carry the ground passing under
// it, never one flat tone; each noise fades to its mean where a patch spans under two pixels on the ground, and the ground hazes to the
// skyline's far colour past haze[0] … haze[1] m (minH: the least height read, so a skim never stretches the ground to a smear)
export const GROUND = Object.freeze({ meadow: Object.freeze([0.075, 0.07, 0.035]), patch: Object.freeze([90, 22]), open: 0.35, rock: 0.25, haze: Object.freeze([1500, 6000]), minH: 20 });
export const RIDGE = Object.freeze({ base: 0.012, amp: 0.025, soft: 0.006, haze: 0.5, nearY: Object.freeze([0.04, 0.2]), shore: 0.02 });
const f4 = (x) => x.toFixed(4), v3 = (a) => `vec3f(${a.map(f4).join(', ')})`;
export const GLIDER_LOOK_WGSL = `
fn gh(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn gn(p: vec2f) -> f32 { let i = floor(p); let fr = fract(p); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(gh(i), gh(i + vec2f(1.0, 0.0)), u.x), mix(gh(i + vec2f(0.0, 1.0)), gh(i + vec2f(1.0, 1.0)), u.x), u.y); }
// a thin line at distance d of width w, kept to its energy under a pixel (aa: the pixel's size in the same units)
fn gline(d: f32, w: f32, aa: f32) -> f32 { let ww = max(w, aa); return (1.0 - smoothstep(0.0, ww, abs(d))) * min(1.0, w / max(aa, 1e-5)); }
// a flat band of half width w about d = 0 (webbing), its edges a pixel soft
fn gband(d: f32, w: f32, aa: f32) -> f32 { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
// a rounded rectangle's signed distance (half sizes b, corner radius r)
fn rbox(p: vec2f, b: vec2f, r: f32) -> f32 { let q = abs(p) - b + vec2f(r); return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
// cloth: shadeM's fabric terms, plus the light on its far face through it, as a thin sheet does: a share (transmit) of it in the
// cloth's colour (back), diffused out of the near face. The sun's by its incidence on the far face (none when the sun is on the near
// side), and the sky's (sky: the share of the far face's sky light that comes through, 0 for a cloth the shader lights another way)
fn cloth(world: vec3f, n: vec3f, alb: vec3f, rough: f32, fabric: f32, transmit: f32, back: vec3f, sky: f32) -> vec3f {
  var col = shadeM(world, n, alb, rough, 0.0, 0.5, fabric, 0.0);
  let s = normalize(F.sun.xyz); let through = max(-dot(n, s), 0.0);
  col += back * transmit * (through * sunPerp() + sky * ambientAt(-n)) / 3.14159;
  return col;
}
// a painted finish and a metal (the R44's terms)
// what a gloss surface mirrors along R: the sky over the skyline, and in front of it the shore round the craft (gHz: the skyline's
// height on HZ_N bearings; gSh: its waterline's, both in radians, east first, counter-clockwise toward −z; render/glider.js
// horizonRing samples the terrain): the forest from the waterline up to the ridge, its tree line serrated, granite showing through, a
// pale sand band at the water, far ridges hazed toward the horizon's sky; under the waterline the lake (its deep blue, with the sky and
// the shore it mirrors toward grazing: the water's Fresnel) or the land under the craft, mixed by the land's share there (gEnvLand: 0 all
// lake … 1 all land). So a polished wing carries the shore's forest, its sand line, the horizon and the lake, never the sky upside
// down; the shore is fixed to the world, so it slides along the skin as the craft turns
var<private> gEnvLand: f32 = 0.0;
var<private> gGround: f32 = 100.0; var<private> gCraft: vec2f = vec2f(0.0);
var<private> gHz: array<vec4f, ${HZ_N / 4}>; var<private> gSh: array<vec4f, ${HZ_N / 4}>;
// the value on bearing i of a ring of HZ_N held in vec4s, picked by selects from constant reads (a private array read by a varying index
// spills to memory on many GPUs)
fn ringAt(sh: bool, i: u32) -> f32 {
  let k = i % ${HZ_N}u; let c = k % 4u;
  let a = select(gHz[0], gSh[0], sh); let b = select(gHz[1], gSh[1], sh); let d = select(gHz[2], gSh[2], sh); let e = select(gHz[3], gSh[3], sh);
  let v = select(select(a, b, k >= 4u), select(d, e, k >= 12u), k >= 8u);
  return dot(v, vec4f(select(0.0, 1.0, c == 0u), select(0.0, 1.0, c == 1u), select(0.0, 1.0, c == 2u), select(0.0, 1.0, c == 3u)));
}
// the ring's place for R: the bearing step t (0 … HZ_N), its two samples and the blend
struct GRing { i: u32, w: f32, t: f32 }
fn ringOf(R: vec3f) -> GRing { let t = fract(atan2(-R.z, R.x) / 6.28318) * ${HZ_N}.0; return GRing(u32(floor(t)), smoothstep(0.0, 1.0, fract(t)), t); }
fn skylineAt(R: vec3f) -> f32 {
  let r = ringOf(R); let bear = vec2f(R.x, R.z) / max(length(vec2f(R.x, R.z)), 1e-3);
  return mix(ringAt(false, r.i), ringAt(false, r.i + 1u), r.w) + ${f4(RIDGE.base)} + ${f4(RIDGE.amp)} * gn(bear * 4.0 + vec2f(7.1, 3.3));
}
// the same world without the skyline (the sky over the horizon, the lake or the land under it), for the small glossy parts (the
// helmet, its visor, the tubes and fittings, the panel, the knobs), where the shore would not show and its cost would
// the lake's own mirror seen along R (d: how far R looks down, its sine): the water's Fresnel on its wind waves, whose faces tip toward
// the eye by LOOK.slope, so the lake a craft mirrors reads as the deep blue the game's water shows to its horizon, never the sky's
// near-white a flat pane gives at grazing
fn lakeFresnel(d: f32) -> f32 { return 0.02 + 0.98 * pow(1.0 - min(d + ${f4(LOOK.slope)}, 1.0), 5.0); }
// the ground under the craft seen along R (d: how far R looks down, its sine; fw: R's turn over a pixel): stands of forest, meadows
// and rock where R meets the ground's plane, faded to their mean by the pixel's footprint there, hazed toward the sky's far colour
fn groundMirror(R: vec3f, d: f32, lit: vec3f, fw: f32, far: vec3f) -> vec3f {
  let h = max(gGround, ${f4(GROUND.minH)}); let dd = max(d, 0.01); let L = h / dd;
  let g = gCraft + vec2f(R.x, R.z) / max(length(vec2f(R.x, R.z)), 1e-4) * L * sqrt(max(1.0 - dd * dd, 0.0));
  let foot = fw * L / dd;   // the pixel's footprint on the ground (m)
  let kA = 1.0 - smoothstep(0.25, 0.5, foot / ${f4(GROUND.patch[0])}); let kB = 1.0 - smoothstep(0.25, 0.5, foot / ${f4(GROUND.patch[1])});
  let a = mix(0.5, gn(g / ${f4(GROUND.patch[0])} + vec2f(3.7, 1.9)), kA); let b = mix(0.5, gn(g / ${f4(GROUND.patch[1])} + vec2f(8.3, 5.1)), kB);
  let n = 0.65 * a + 0.35 * b;
  let open = smoothstep(${f4(1 - GROUND.open - 0.1)}, ${f4(1 - GROUND.open + 0.1)}, n) * mix(${f4(GROUND.open)}, 1.0, kA);
  let rock = smoothstep(0.55, 0.8, mix(0.5, gn(g / ${f4(GROUND.patch[1] * 1.7)} + vec2f(1.3, 9.7)), kB)) * open;
  let land = mix(mix(${v3(LOOK.land)} * (0.75 + 0.5 * b), ${v3(GROUND.meadow)}, open), ${v3(SHORE.granite)}, ${f4(GROUND.rock / GROUND.open)} * rock);
  return mix(land * lit, far, smoothstep(${f4(GROUND.haze[0])}, ${f4(GROUND.haze[1])}, L));
}
fn envAt(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let lit = (LIGHT.sky.rgb + LIGHT.sun.rgb) / PI; let d = max(-R.y, 0.0);
  let lake = ${v3(LOOK.lake)} * lit + sky * lakeFresnel(d);
  return mix(sky, mix(lake, ${v3(LOOK.land)} * lit, gEnvLand), smoothstep(0.0, ${f4(RIDGE.shore)}, d));
}
// the shore's slope at the mirror's angle y on ring place r: forest, granite through it by a noise along the bearing (stands of
// trees and rock faces side by side, as a far slope reads), the slope a little darker toward its waterline; the sand band over its
// waterline sh. Its noises vary along the bearing only, slowly up the slope (SHORE.slopeK): a wing's polish seen at grazing spreads a
// small turn of the mirror's angle over the whole skin, so a noise up the slope grows into blotches there (a camouflage)
fn shoreLand(r: GRing, y: f32, sh: f32, lit: vec3f, fw: f32) -> vec3f {
  let up = clamp((y - sh) * ${f4(SHORE.slopeK)}, 0.0, 1.0);
  // each noise fades to its mean where one of its cycles along the bearing spans under two pixels (fw: R's turn over a pixel, rad)
  let kK = 1.0 - smoothstep(0.25, 0.5, fw * ${f4(9 * HZ_N / (2 * Math.PI))}); let rK = 1.0 - smoothstep(0.25, 0.5, fw * ${f4(4 * HZ_N / (2 * Math.PI))});
  let k = mix(0.5, gn(vec2f(r.t * 9.0, up)), kK) * (0.85 + 0.3 * up); let rock = mix(0.12, smoothstep(0.55, 0.85, gn(vec2f(r.t * 4.0 + 11.0, 0.5 * up))), rK);
  let land = mix(${v3(LOOK.land)} * (0.7 + 0.6 * k), ${v3(SHORE.granite)}, ${f4(SHORE.rock)} * rock);
  let sandK = 1.0 - smoothstep(sh, sh + ${f4(SHORE.beach)} + fw, y);
  return mix(land, ${v3(SHORE.sand)} * (0.8 + 0.4 * k), sandK) * lit;
}
fn envSkyline(R: vec3f, blur: f32) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let lit = (LIGHT.sky.rgb + LIGHT.sun.rgb) / PI;   // the day's light on the ground (its sky and its sun, as groundBounce reads them)
  let r = ringOf(R);
  // the mirror prefiltered by its own footprint: R's turn over a pixel (rad), large where a curved skin or a grazing view spreads the
  // world over few pixels. The crowns' serration fades where a crown spans under two pixels, the edges widen to a pixel, so a fuselage's
  // side carries one clean horizon and waterline, never a crinkled band or a row of specks
  let fw = length(fwidth(R));
  let ridge = skylineAt(R) + ${f4(SHORE.trees)} * gn(vec2f(r.t * ${SHORE.crowns}.0, 1.7)) * (1.0 - smoothstep(0.25, 0.5, fw * ${f4(SHORE.crowns * HZ_N / (2 * Math.PI))}));
  let sh = mix(ringAt(true, r.i), ringAt(true, r.i + 1u), r.w);
  let haze = ${f4(RIDGE.haze)} * (1.0 - smoothstep(${f4(RIDGE.nearY[0])}, ${f4(RIDGE.nearY[1])}, ridge - sh));
  let land = mix(shoreLand(r, R.y, sh, lit, fw), sky, haze);
  let soft = max(${f4(RIDGE.soft)}, fw) + blur;
  let hills = 1.0 - smoothstep(ridge - soft, ridge + soft, R.y);
  // under the waterline the lake, mirroring the shore at its depth (the slope's angle reflected about the waterline: 2 sh − y)
  let m = 2.0 * sh - R.y;
  let hillsM = 1.0 - smoothstep(ridge - soft, ridge + soft, m);
  let d = max(-R.y, 0.0);
  let lake = ${v3(LOOK.lake)} * lit + mix(sky, mix(shoreLand(r, m, sh, lit, fw), sky, haze), hillsM) * lakeFresnel(d);
  let down = 1.0 - smoothstep(sh - soft * 0.5, sh + soft * 0.5, R.y);
  return mix(mix(sky, land, hills), mix(lake, groundMirror(R, d, lit, fw, sky), gEnvLand), down);
}
fn paint(world: vec3f, n: vec3f, alb: vec3f, rough: f32, cc: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky0 = ambientAt(n); let eSky = (mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * skyDesat * boatDay()) * skyMul + skyAdd) * ao;
  let diff = alb / PI * (eSun * nl + eSky);
  let nv = max(dot(n, V), 0.0); let fc = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let base = ggxSpec(n, V, s, rough, vec3f(0.04)) * eSun * (1.0 - cc);
  let coat = (envAt(reflect(-V, n)) * fc * mix(0.35, 1.0, ao) + ggxSpec(n, V, s, 0.07, vec3f(0.04)) * eSun) * cc;
  return diff * (1.0 - fc * cc) + base + coat;
}
// the sailplane's skin: white gelcoat under its polish (COAT, its share cc: 1 the polished skin, less on the tape and the vinyl); the
// world mirrored by envSkyline takes the place of the white's diffuse as the skin turns away (energy kept: diffuse × (1 − the mirror's
// share)); near: what the airframe itself puts in the mirror there (its colour, its share: the fuselage and the canopy in the wing's root);
// ao: the occlusion baked on the skin (render/sailplaneMesh.js), its sky's light (skyMul, the caller's) and down to COAT.aoMirror of its mirror
// how much of the sky light ambientAt gives a face of normal n its world really sends: the sky's generic side light assumes the open
// horizon's glow, but under the shore's skyline (skylineAt, along the way the face looks) the face sees the forest and the lake. The
// share of its hemisphere under that line, smooth with the face's tilt (an irradiance, never a mirror's crisp line), takes the
// sky's light down to WORLD_LIGHT.floor
fn worldShare(n: vec3f) -> f32 {
  let below = smoothstep(-1.0, 1.0, skylineAt(n) - n.y);
  return 1.0 - ${f4(1 - WORLD_LIGHT.floor)} * below;
}
// nm: the mirror's normal, the laminate's long waves only (the orange peel's fine bumps, in n, break up the sun's glint; in the mirror
// they turned the shore's clean line into a crinkled foil band)
// the sun's streak along a wing's span: GGX stretched along t (the span: the laminate's spanwise waves and the long sanding strokes
// spread the sun's glint along the wing, as a wingtip camera sees it), tight across the chord (COAT.streak: the two roughnesses, its share)
fn coatStreak(n: vec3f, V: vec3f, L: vec3f, t: vec3f) -> f32 {
  let tt = normalize(t - n * dot(t, n)); let b = cross(n, tt); let h = normalize(V + L);
  let x = dot(h, tt) / ${f4(COAT.streak[0])}; let y = dot(h, b) / ${f4(COAT.streak[1])}; let z = dot(h, n);
  let q = x * x + y * y + z * z;
  let D = 1.0 / (PI * ${f4(COAT.streak[0] * COAT.streak[1])} * q * q);
  let F = ${f4(COAT.f0)} + ${f4(1 - COAT.f0)} * pow(1.0 - max(dot(h, V), 0.0), 5.0);
  return D * F * 0.25 / max(dot(h, V) * dot(h, V), 0.1) * max(dot(n, L), 0.0);
}
// the view a large gloss surface mirrors for: the eye's height over the skin taken down by COAT.level (an eye from above only), so the
// world's horizon and its shore sit along a fuselage's widest line, a wing's forward chord and a canopy's flank, as a camera level with
// the craft shows them in photos; from above the plain mirror shows these faces only the land under them and the sky's top. A face
// turned up to the sky (n's height over COAT.up) keeps the plain mirror: a canopy's top and a wing's upper skin mirror the sky over them
fn levelView(V: vec3f, n: vec3f) -> vec3f {
  let k = ${f4(COAT.level)} * step(0.0, V.y) * (1.0 - smoothstep(${f4(COAT.up[0])}, ${f4(COAT.up[1])}, n.y));
  return normalize(vec3f(V.x, V.y * (1.0 - k), V.z));
}
// the forest's stands as the polish mirrors them: dark stands and paler clearings along the mirrored bearing and down from the
// skyline (below, rad), as soft as the gloss lobe blurs them (COAT.stands: cycles per bearing step, per radian down, how far a stand's
// dark parts from its mean)
fn landStands(R: vec3f, below: f32) -> f32 {
  let r = ringOf(R);
  let k = 0.6 * gn(vec2f(r.t * ${f4(COAT.stands[0])}, below * ${f4(COAT.stands[1])})) + 0.4 * gn(vec2f(r.t * ${f4(COAT.stands[0] * 2.3)} + 5.1, below * ${f4(COAT.stands[1] * 2.3)} + 2.7));
  return 1.0 + ${f4(COAT.stands[2])} * (2.0 * k - 1.0);
}
fn gelcoat(world: vec3f, n: vec3f, nm: vec3f, alb: vec3f, cc: f32, near: vec4f, span: vec3f, ao: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp(); let eSky0 = ambientAt(n) * worldShare(n); let eSky = (mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * skyDesat * boatDay()) * skyMul + skyAdd);
  let fc = (${f4(COAT.f0)} + ${f4(1 - COAT.f0)} * pow(1.0 - max(dot(nm, V), 0.0), ${f4(COAT.pow)})) * cc;
  let diff = alb / PI * (eSun * nl + eSky) * (1.0 - fc);
  var glint = (ggxSpec(n, V, s, ${f4(COAT.rough)}, vec3f(${f4(COAT.f0)})) + ggxSpec(n, V, s, ${f4(COAT.hazeRough)}, vec3f(${f4(COAT.f0)})) * ${f4(COAT.haze)}) * eSun * cc;
  if (dot(span, span) > 0.0) { glint += coatStreak(n, V, s, span) * ${f4(COAT.streak[2])} * eSun * cc; }
  let satin = ggxSpec(n, V, s, 0.35, vec3f(0.04)) * eSun * (1.0 - cc);
  let R = reflect(-levelView(V, nm), nm);
  // the share of the white's light the land's band takes where the mirror sees it under the skyline (COAT.landDim), its falloff as
  // wide as the coat's gloss lobe (COAT.blur), and darker where the mirror meets a stand of forest than a clearing (landStands)
  // the band runs from the skyline down to the shore's waterline only (faded out under it over the gloss lobe): under it the mirror sees
  // the lake or the ground under the craft (envSkyline's own), so a face looking down (a wing's underside, the belly seen from below) keeps its white, never the stands' dark
  // streaks along its curve
  let below = skylineAt(R) - R.y;
  let rg = ringOf(R); let wl = mix(ringAt(true, rg.i), ringAt(true, rg.i + 1u), rg.w);
  let land = smoothstep(-${f4(COAT.blur)}, ${f4(COAT.blur)}, below) * smoothstep(wl - ${f4(COAT.blur)}, wl, R.y) * cc * landStands(R, below);
  // the dark the forest's colour: red and blue taken more than green (COAT.hue), so the band reads as conifers mirrored, never grey paint
  let dim = ${f4(COAT.landDim)} * land * (vec3f(1.0) + ${f4(COAT.hue)} * (vec3f(1.0) - ${v3(LOOK.land.map((c) => c / Math.max(...LOOK.land)))}));
  return diff * (vec3f(1.0) - dim) + mix(envSkyline(R, ${f4(COAT.blur)}), near.rgb, near.a) * fc * mix(${f4(COAT.aoMirror)}, 1.0, ao) + glint + satin;
}
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = (ambientAt(n) * skyMul + skyAdd) * ao;
  let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(reflect(-V, n)) * fr * (1.0 - 0.75 * specRough(rough, n)) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
`;
