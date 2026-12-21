// v1's boat models on v2's GPU (M3b): the GLB set from render/boat/models.js (one vertex set, a material table, the
// ranges), drawn with v1's materials ported to WGSL: hullMaterials.js's gelcoat (ivory, wear, chalk, yellowing, the scum
// line, tannin streaks, fender scuffs, the hull-deck joint, the print-through in the clear coat), the moulded non-skid
// diamonds (their bump faded under ≈ 2 px into roughness), the mottled antifouling, the tea-stained 316 stainless, the
// laid teak from the UVs (planks, caulked seams, butt joints, grain, silver bloom); the glTF materials as they are (base
// colour × COLOR_0 × the base texture, roughness / metal × their texture, the normal map on a cotangent frame from the
// derivatives, the clear coat as a second lobe); cockpitLook.js's cabin (unlit, baked light × the day) behind its
// depth-only portal, the clear dodger vinyl and the smoked side panels (blended, after the water and the sky).
// Streaming: nothing here exists in the first frame of a live page. A worker (boat/worker.js) fetches the packed GLBs
// (tools/v2-boat-pack.mjs), parses and builds the set and decodes the images with their mips; the page then uploads a
// slice a frame (≤ UPLOAD_BYTES of vertices, or one image) and, once all is resident, swaps the procedural M3 hull out with
// a dissolve (render/boat.js). Every pipeline is declared with the boat's at load.
//   const gm = createBoatModels({ device, reg, layout pieces… });  gm.start(urls, opts) (live) | await gm.loadAll(urls, opts)
//   each frame: gm.pump() while gm.queued; gm.ready; gm.drawOpaque(pass, c, slots); gm.drawGlass(pass, c); gm.shadow(pass, c)
import { MAT_FLOATS, KIND, RANGES } from './boat/models.js';
import { UNDER_SIDES } from './underMedium.js';
import { BOAT_LOOK } from './boatLook.js';
import { MENISCUS, MENISCUS_WGSL } from './boat/meniscus.js';

export const MODEL_UPLOAD_BYTES = 1 << 20;   // a frame's slice of the vertex set (as the terrain's)
export const TEX_SIZE = Object.freeze([1024, 512]);   // every image's layer (the dodger's are 1024 × 512; the 512² ones stretch)
export const LOD = Object.freeze({ nearM: 15, detailM: 24, band: 1, hyst: 0.05 });   // cockpitLook.js NEAR_M (± 5 %), hullDetailLod (24 ± 1 m)
export const STANCHION_Z = Object.freeze([-3.5, -1.23, 1.05, 3.33, -0.74]);   // hullMaterials.js: the stanchion bases and the chainplate
export const STAIN_FADE_M = Object.freeze([0.0012, 0.0035]);   // the stainless tea stain's fade by the pixel's footprint on the part (m a pixel: kept, gone)
// the GLB textures' fade by the pixel's footprint in UV (tiles a pixel: kept, gone): a tiled weave or canvas whose repeat is wider
// than a pixel keeps its tile pattern through every mip, and 160 repeats along the stern bolster read as a braided rope from the
// close chase camera (2026-11-27); past the fade the colour is the tile's mean (the 1 × 1 mip) and the normal map is flat
export const TEX_FADE_UV = Object.freeze([0.03, 0.12]);
// the race livery's waterline (render/boatLook.js blWaterline, the lake fleet's, on the player's sloop and her rivals): the wet band the
// ripples keep wet (BOAT_LOOK.wetM: a ragged top 12-20 cm over her waterline, by her hull frame's height), darker low down; and the
// contact tone, the shaded tuck where she meets the drawn water (by the height over it, waterAt: it rides the chop with her), at least
// contactPx pixels tall so the line holds at range. wet: the band's darkening at its foot (her topsides are a new race boat's: the
// lake fleet's 0.55 read as old paint on the cream boot top); contact: the tone's darkening; under: m under the drawn water it fades
// out by (what is under it is the underwater medium's: render/underwater.js); soft: the dark water's shade on her lowest topsides (its
// darkening at the water and its fall-off, m), so the cream boot top greys toward the lake instead of meeting it at a hard edge.
// The live line (render/boat/meniscus.js): the contact tone and the shade sit on it, not on the drawn water; strip: the wet strip's
// darkening over it (MENISCUS.wet tall), glossy; film: the water's own colour painted up to it (the lap climbing her boot top), shaded
// by filmShade (the hull's shade and her contact quad's dark line on the water beside her)
export const HULL_WATERLINE = Object.freeze({ wetM: BOAT_LOOK.wetM, wet: 0.5, contactM: BOAT_LOOK.contactM, contactPx: BOAT_LOOK.contactPx, contact: 0.72,
  under: 0.03, soft: Object.freeze([0.35, 0.09]), strip: 0.8, filmShade: 0.6 });
// the livery's waterline darkening (the shader's twin, its albedo factor): y her hull frame's height (m), hw the height over the drawn
// water (m), aaY a pixel in y (m), lapK 0-1 the ragged top's noise; live the live line over the drawn water (m), amp the lap's half
// height (0: no live line), ragK 0-1 the wet strip's ragged top. Returns the albedo factor (film: hullFilm)
export function hullWaterlineK(y, hw, aaY = 0.01, lapK = 0.5, live = 0, amp = 0, ragK = 0.5) {
  const W = HULL_WATERLINE, ss = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  const lap = W.wetM[0] + (W.wetM[1] - W.wetM[0]) * lapK;
  const wl = (1 - ss(lap - 0.012 - aaY, lap + aaY, y)) * (0.75 + 0.25 * (1 - Math.min(1, Math.max(0, y / lap)))) * ss(-0.03 - aaY, -0.03 + aaY, y);
  const hm = hw - live, un = ss(-W.under - aaY, -0.005, hw), ct = (1 - ss(0, Math.max(W.contactM, W.contactPx * aaY), hm)) * un;
  const sh = W.soft[0] * Math.exp(-Math.max(hm, 0) / W.soft[1]) * un;
  const top = (MENISCUS.wet[0] + MENISCUS.wet[1] * amp) * (1 - MENISCUS.rag + 2 * MENISCUS.rag * ragK);
  const ws = amp > 0 ? (1 - ss(top * 0.6 - aaY, top + aaY, hm)) * un : 0;
  return (1 - W.wet * wl) * (1 - W.contact * ct) * (1 - sh) * (1 - W.strip * ws);
}
// the water's colour's share on her hull (the shader's film): 1 under the live line, 0 over it; none without a live line (amp 0) or on
// a face looking down (nyT: the counter's overhang)
export function hullFilm(hw, lap, aaY = 0.01, amp = 1, nyT = 0) {
  if (!(amp > 0)) return 0;
  const ss = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  return (1 - ss(-aaY, aaY + 0.004, hw - lap)) * ss(-HULL_WATERLINE.under - aaY, -0.005, hw) * (1 - ss(0.3, 0.6, -nyT));
}

// the WGSL that every GLB pipeline shares (on top of render/boat.js's MODEL + LIGHT_FN)
export const GLB_HEAD = `
struct Mat { base: vec4f, mr: vec4f, kind: vec4f, ex: vec4f }   // base rgba; (metal, rough, coat, coatRough); (kind, texBase, texNormal, texMR); (vcol, scale, opacity, 0)
@group(3) @binding(0) var<storage, read> MATS: array<Mat>;
@group(3) @binding(1) var texC: texture_2d_array<f32>;
@group(3) @binding(2) var texD: texture_2d_array<f32>;
@group(3) @binding(3) var sRep: sampler;
struct GV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) nl: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) lp: vec3f, @location(5) yl: f32, @location(6) @interpolate(flat) mat: u32, @location(7) air: vec3f }
fn gv(p: vec3f, n: vec3f, uv: vec2f, c: vec4f, m: u32) -> GV {
  let w = M.m * vec4f(p, 1.0);
  var o: GV; o.pos = F.viewProj * w; o.world = w.xyz; o.nl = n; o.uv = uv; o.col = c; o.lp = p; o.mat = m;
  o.yl = (M.q.w + p.y) * M.q.z + (1.0 - M.q.z) * 1.0; o.air = w.xyz;
  return o;
}
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) c: vec4f, @location(4) m: u32) -> GV { return gv(p, n, uv, c, m); }
// the opaque hull's: what is under the drawn water is placed where the refracted eye ray finds it (render/boat.js uwPlace); the
// cabin and the portal keep vs (the companionway's trick needs the hull's own frame)
@vertex fn vsW(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) c: vec4f, @location(4) m: u32) -> GV {
  var o = gv(p, n, uv, c, m);
  let ap = uwPlace(o.world, o.yl); o.air = ap.air; o.pos = F.viewProj * vec4f(ap.p, 1.0);
  return o;
}
// value-free gradient noise (a Perlin-style lattice on an integer hash: no sin() precision loss at 70 cycles a metre)
fn hashu(x: u32) -> u32 { let v = x * 747796405u + 2891336453u; let w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u; return (w >> 22u) ^ w; }
fn gradAt(c: vec3i) -> vec3f {
  let h = hashu((bitcast<u32>(c.x) * 73856093u) ^ (bitcast<u32>(c.y) * 19349663u) ^ (bitcast<u32>(c.z) * 83492791u));
  return normalize(vec3f(f32(h & 1023u), f32((h >> 10u) & 1023u), f32((h >> 20u) & 1023u)) / 511.5 - 1.0 + 1e-4);
}
fn noise3(p: vec3f) -> f32 {
  let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let n000 = dot(gradAt(i), f); let n100 = dot(gradAt(i + vec3i(1, 0, 0)), f - vec3f(1.0, 0.0, 0.0));
  let n010 = dot(gradAt(i + vec3i(0, 1, 0)), f - vec3f(0.0, 1.0, 0.0)); let n110 = dot(gradAt(i + vec3i(1, 1, 0)), f - vec3f(1.0, 1.0, 0.0));
  let n001 = dot(gradAt(i + vec3i(0, 0, 1)), f - vec3f(0.0, 0.0, 1.0)); let n101 = dot(gradAt(i + vec3i(1, 0, 1)), f - vec3f(1.0, 0.0, 1.0));
  let n011 = dot(gradAt(i + vec3i(0, 1, 1)), f - vec3f(0.0, 1.0, 1.0)); let n111 = dot(gradAt(i + vec3i(1, 1, 1)), f - vec3f(1.0, 1.0, 1.0));
  return 1.6 * mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y), mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}
fn n01(p: vec3f) -> f32 { return noise3(p) * 0.5 + 0.5; }
// the screen-door dissolve of the swap (render/boat.js): interleaved gradient noise per pixel
fn ign(px: vec2f) -> f32 { return fract(52.9829189 * fract(dot(px, vec2f(0.06711056, 0.00583715)))); }
struct Surf { alb: vec3f, rough: f32, metal: f32, coat: f32, coatRough: f32, n: vec3f, coatN: vec3f, f0s: f32, lake: f32, film: f32 }   // lake: this face mirrors the lake below the horizon (the gloss topsides); film: the water's colour's share (the live waterline, livery)
${MENISCUS_WGSL}
`;

// v1's materials (hullMaterials.js) as a surface: the local position lp and normal nl are the HULL frame's (the merged
// set is baked there), the derivatives taken once in uniform flow by the caller
const SURFACE_FN = `
const GEL_IVORY = vec3f(0.97, 0.925, 0.84); const ALBEDO_MAX = 0.72;
fn gelcoat(lp: vec3f, nl: vec3f, vc: vec3f, scale: f32, s: ptr<function, Surf>) {
  let p = lp; let y = p.y;
  let wear = smoothstep(0.25, 0.9, n01(p * 0.9));
  let up = smoothstep(0.72, 0.95, nl.y); let side = (1.0 - smoothstep(0.1, 0.45, abs(nl.y)));
  let drift = noise3(p * vec3f(0.55, 0.9, 0.42) + 3.1); let drift2 = noise3(p * vec3f(1.7, 2.2, 1.3) + 9.7);
  let chalk = up * smoothstep(-0.2, 0.7, drift2);
  let nearWater = (1.0 - smoothstep(0.18, 0.80, y)) * side; let nearStern = smoothstep(3.2, 4.2, p.z) * side;
  var base = vc * scale * mix(vec3f(1.0), vec3f(0.985, 0.975, 0.95), wear);
  base = base * GEL_IVORY * (1.0 + drift * 0.06);
  base = base * mix(vec3f(1.0), vec3f(0.96, 0.89, 0.70), max(nearWater * 0.55, nearStern * 0.38) * (drift2 * 0.25 + 0.8));
  base = mix(base, base * vec3f(0.93, 0.92, 0.89) + 0.012, chalk * 0.8);
  let sc = smoothstep(0.160, 0.185, y) * (1.0 - smoothstep(0.222, 0.272, y)) * side;
  let scn = n01(vec3f(p.z * 2.4, y * 26.0, p.x * 1.1));
  base = mix(base, vec3f(0.36, 0.29, 0.18) * 0.8, sc * smoothstep(0.1, 0.5, scn) * 0.7);
  var st = 0.0;
  ${STANCHION_Z.map((z) => `{ let d = abs(p.z - (${z.toFixed(3)})); st = max(st, exp(d * d * ${(-1 / (0.022 * 0.022)).toFixed(3)})); }`).join(' ')}
  let stn = n01(vec3f(p.z * 40.0, y * 2.2, p.x));
  let streak = st * smoothstep(0.35, 0.8, stn + 0.25) * smoothstep(0.30, 0.62, y + stn * 0.3) * side;
  base = mix(base, vec3f(0.42, 0.32, 0.20), streak * 0.5);
  let sf = n01(vec3f(p.z * 2.6, y * 34.0, p.x * 1.3));
  let sparse = smoothstep(0.35, 0.65, n01(vec3f(p.z * 0.7, 0.0, p.x * 0.5) + 5.5));
  let fender = smoothstep(0.40, 0.50, y) * (1.0 - smoothstep(0.60, 0.70, y)) * side;
  let scuff = smoothstep(0.66, 0.80, sf) * sparse * fender;
  base = mix(base, vec3f(0.20), scuff * 0.7);
  let joint = smoothstep(0.80, 0.93, y) * side * (noise3(p * vec3f(3.5, 8.0, 3.5)) * 0.3 + 0.7);
  base = mix(base, base * vec3f(0.78, 0.79, 0.78), joint * 0.8);
  (*s).alb = min(base, vec3f(ALBEDO_MAX)); (*s).metal = 0.0; (*s).f0s = 1.1;   // ior 1.54
  // moulded gelcoat has no clear coat: a satin base (a broad soft sheen) and a thin, slightly rough gloss lobe for the polish, so a
  // rounded coaming or deck edge at a low sun shows a soft band, not a mirror line of the sun
  (*s).rough = mix(0.28, 0.4, wear) + chalk * 0.18 + scuff * 0.1;
  (*s).coat = 0.15 * (1.0 - chalk * 0.55); (*s).coatRough = 0.18;
  // the print-through: the clear coat's normal tilted by a faint long-wave ripple (≈ 0.018 rad over a metre)
  let q = p * vec3f(1.3, 2.6, 0.55);
  (*s).coatN = normalize(nl + vec3f(noise3(q), noise3(q + 17.3), noise3(q + 41.7)) * 0.018);
}
// the race livery (the look round of 2026-11-25) on the hull's own skin (boat/models.js hullSkin; KIND.livery): v1's gelcoat
// under it, then, on the side faces, a cream boot top over the antifouling, the topsides in the boat's colour (M.p.w: the
// player's navy, a rival's or a lake boat's tint; 0 keeps the white gelcoat: the Regatta's white fleet) at a race hull's gloss
// and without the cruiser's yellowing, streaks and scuffs, and two stripes under the sheer that follow it (d: the depth under the
// sheer line, baked in uv.x): a gold cove line and a thin cream pinstripe. All edges 6 mm soft: crisp at any distance
const LIV_BOOT0 = 0.028; const LIV_BOOT1 = 0.118; const LIV_COVE = 0.19; const LIV_COVE_W = 0.030; const LIV_PIN = 0.248; const LIV_PIN_W = 0.011; const LIV_E = 0.006;
// Keep the sun glint compact and share reflectance with the polish. Two near-mirror
// lobes stacked the same low sun twice and bleached the navy topsides.
const HULL_GLOSS = vec2f(0.18, 0.10);
const LIV_CREAM = vec3f(0.80, 0.77, 0.70); const LIV_GOLD = vec3f(0.62, 0.41, 0.12);
// side: a side face (the boot top and the stripes); the topsides' colour also takes the counter's downward faces under the transom
// (boat/models.js hullSkin), so the stern overhang reads navy, not a pale faceted wedge of the gelcoat under it
// hw: the height over the drawn water; lapH: the live line over it (render/boat/meniscus.js), amp its half height; nyT: the face's own
// normal's y, never flipped to the eye (the counter's downward faces seen from behind at her silhouette are hull skin, not the deck's
// gelcoat: flipped, they read up and left pale flecks along the counter's edge)
fn livery(lp: vec3f, nl: vec3f, vc: vec3f, scale: f32, d: f32, tint: f32, hw: f32, aaY: f32, lapH: f32, amp: f32, nyT: f32, s: ptr<function, Surf>) {
  gelcoat(lp, nl, vc, scale, s);
  let y = lp.y; let side = 1.0 - smoothstep(0.45, 0.7, abs(nl.y)); let notUp = 1.0 - smoothstep(0.45, 0.7, nyT);
  let boot = smoothstep(LIV_BOOT0 - LIV_E, LIV_BOOT0 + LIV_E, y) * (1.0 - smoothstep(LIV_BOOT1 - LIV_E, LIV_BOOT1 + LIV_E, y)) * side;
  let tops = smoothstep(LIV_BOOT1 - LIV_E, LIV_BOOT1 + LIV_E, y) * notUp;
  let cove = (1.0 - smoothstep(LIV_COVE_W * 0.5 - LIV_E, LIV_COVE_W * 0.5 + LIV_E, abs(d - LIV_COVE))) * tops;
  let pin = (1.0 - smoothstep(LIV_PIN_W * 0.5 - LIV_E, LIV_PIN_W * 0.5 + LIV_E, abs(d - LIV_PIN))) * tops;
  var a = (*s).alb;
  if (tint > 0.5) {
    let gloss = 1.0 + noise3(lp * vec3f(0.55, 0.9, 0.42) + 3.1) * 0.05;   // the coat's faint unevenness (gelcoat's drift)
    a = mix(a, tintOf(tint) * gloss, tops);
    (*s).f0s *= 1.0 - 0.18 * tops;   // the polished fraction already reflects at the outer surface
    (*s).rough = mix((*s).rough, HULL_GLOSS.x, tops); (*s).coat = mix((*s).coat, 0.18, tops); (*s).coatRough = mix((*s).coatRough, HULL_GLOSS.y, tops);
    (*s).lake = tops;   // the close chase camera (2026-11-27): a gloss navy hull seen from astern mirrors the water under the horizon, not a flat horizon sky
  }
  a = mix(a, LIV_CREAM, boot);
  a = mix(a, LIV_GOLD, cove);
  a = mix(a, LIV_CREAM, pin);
  // Sun-faded clear coat. Fender rub and rinse marks run vertically,
  // anchored to the hull. Filter fine detail before it goes sub-pixel.
  let polish = n01(lp * vec3f(1.7, 3.5, 1.27));
  let runs = smoothstep(0.46, 0.84, n01(lp * vec3f(13.0, 1.2, 11.0))) * (1.0 - smoothstep(0.018, 0.055, aaY));
  let wear = tops * (0.54 * polish + 0.46 * runs);
  (*s).alb = mix(a, vec3f(0.17, 0.164, 0.15), wear * 0.055);
  (*s).coatRough += 0.10 * wear;
  (*s).rough = mix((*s).rough, 0.21, max(boot, max(cove, pin))) + wear * 0.085;
  // the waterline (HULL_WATERLINE): the wet band to its ragged top, a little darker low down, glossy; then, on the live line (the
  // lap climbing and falling on her boot top), the contact tone, the dark water's shade and the wet strip, and the water's colour under it
  let lap = ${HULL_WATERLINE.wetM[0].toFixed(3)} + ${(HULL_WATERLINE.wetM[1] - HULL_WATERLINE.wetM[0]).toFixed(3)} * n01(vec3f(lp.z * 3.0, 0.0, 1.7));
  let wl = (1.0 - smoothstep(lap - 0.012 - aaY, lap + aaY, y)) * mix(0.75, 1.0, 1.0 - clamp(y / lap, 0.0, 1.0)) * smoothstep(-0.03 - aaY, -0.03 + aaY, y);
  let un = smoothstep(-${HULL_WATERLINE.under.toFixed(3)} - aaY, -0.005, hw);
  let hm = hw - lapH;   // the height over the live line
  let ct = (1.0 - smoothstep(0.0, max(${HULL_WATERLINE.contactM.toFixed(3)}, ${HULL_WATERLINE.contactPx.toFixed(2)} * aaY), hm)) * un;
  let sh = ${HULL_WATERLINE.soft[0].toFixed(3)} * exp(-max(hm, 0.0) / ${HULL_WATERLINE.soft[1].toFixed(3)}) * un;
  let top = (${MENISCUS.wet[0].toFixed(3)} + ${MENISCUS.wet[1].toFixed(3)} * amp) * (${(1 - MENISCUS.rag).toFixed(3)} + ${(2 * MENISCUS.rag).toFixed(3)} * (0.65 * n01(vec3f(lp.z * 2.2, F.cam.w * 0.15, 3.1)) + 0.35 * n01(vec3f(lp.z * 13.0, F.cam.w * 0.5, 7.3))));
  let ws = (1.0 - smoothstep(top * 0.6 - aaY, top + aaY, hm)) * un * step(1e-4, amp);
  (*s).alb *= (1.0 - ${HULL_WATERLINE.wet.toFixed(3)} * wl) * (1.0 - ${HULL_WATERLINE.contact.toFixed(3)} * ct) * (1.0 - sh) * (1.0 - ${HULL_WATERLINE.strip.toFixed(3)} * ws);
  (*s).rough = mix(mix((*s).rough, 0.1, wl * (1.0 - tops)), 0.05, ws); (*s).coat = max((*s).coat * (1.0 - 0.6 * ct), 0.35 * ws); (*s).coatRough = mix((*s).coatRough, 0.03, ws);
  (*s).lake = max((*s).lake, ws);   // the wet strip mirrors the lake under the horizon, not the pale horizon sky
  (*s).film = (1.0 - smoothstep(-aaY, aaY + 0.004, hm)) * un * step(1e-4, amp) * (1.0 - smoothstep(0.3, 0.6, -nyT));   // not on the counter's overhang
}
const PITCH = 0.010;
fn nonskid(lp: vec3f, nl: vec3f, vc: vec3f, scale: f32, dpx: vec3f, dpy: vec3f, s: ptr<function, Surf>) {
  let k = 1.0 / PITCH; let kk = k * 0.7071;
  let p2 = vec2f(lp.x + lp.z, lp.x - lp.z) * kk;
  let f = fract(p2) - 0.5; let ax = abs(f.x); let ay = abs(f.y); let d = max(ax, ay);
  let h = (1.0 - smoothstep(0.30, 0.42, d));
  let slope = ((1.0 - smoothstep(0.30, 0.42, d - 0.02)) - (1.0 - smoothstep(0.30, 0.42, d + 0.02))) / 0.04;
  let xMajor = ax > ay;
  let gx = select(0.0, sign(f.x), xMajor); let gy = select(sign(f.y), 0.0, xMajor);
  let sl = -kk * slope;
  let cells = max(kk * (abs(dpx.x + dpx.z) + abs(dpy.x + dpy.z)), kk * (abs(dpx.x - dpx.z) + abs(dpy.x - dpy.z)));
  let fade = (1.0 - smoothstep(0.45, 0.85, cells));
  let amp = 0.0007 * fade;
  let dhdx = (gx + gy) * sl * amp; let dhdz = (gx - gy) * sl * amp;
  (*s).n = normalize(nl - (vec3f(dhdx, 0.0, dhdz) - nl * (nl.x * dhdx + nl.z * dhdz)));
  let grime = n01(lp * 2.1);
  let px = abs(lp.x); let pz = lp.z; let py = lp.y;
  let sideDeck = smoothstep(0.98, 1.10, px) * (1.0 - smoothstep(1.26, 1.40, px)) * smoothstep(-3.0, -2.4, pz) * (1.0 - smoothstep(1.2, 1.7, pz));
  let sole = (1.0 - smoothstep(0.50, 0.62, px)) * (1.0 - smoothstep(0.45, 0.58, py)) * smoothstep(0.9, 1.4, pz);
  let path = max(sideDeck, sole) * (noise3(lp * vec3f(2.3, 2.3, 1.1) + 2.2) * 0.25 + 0.8);
  let groove = 1.0 - h;
  let dirt = mix(vec3f(1.0), vec3f(0.70, 0.70, 0.67), groove * fade * (1.0 - path * 0.7) * 0.9);
  let trodden = mix(vec3f(1.0), vec3f(0.84, 0.81, 0.74), path * 0.9);
  (*s).alb = vc * mix(1.0, mix(0.90, 1.02, h), fade) * mix(1.0, 0.84, grime * grime) * (0.96 + noise3(lp * vec3f(0.7, 1.0, 0.5)) * 0.06) * dirt * trodden * scale;
  (*s).rough = mix(0.74, mix(0.80, 0.58, h), fade) - path * 0.1; (*s).metal = 0.0; (*s).coat = 0.0;
}
// fw: the pixel's footprint on the part (m): the tea stain's 70-cycle speckle (4 mm spots on a 14 mm lattice) fades to its mean
// once a pixel spans more than about a spot (the close chase camera, 2026-11-27: at 6 mm a pixel the pushpit's top rail read as a
// braided rope; the helm view at 1 mm a pixel keeps the stains)
// Rain smooths the upper faces of exposed rails. Keep a broad lobe on
// subpixel fittings and on the rough patches of tea-stained stainless.
fn railRoughness(dry: f32, rain: f32, up: f32, footprint: f32) -> f32 {
  let wet = smoothstep(0.02, 0.85, rain) * smoothstep(-0.25, 0.8, up);
  let detail = 1.0 - smoothstep(0.003, 0.018, footprint);
  return mix(dry, max(0.12, dry * 0.68), wet * detail);
}
fn stainless(lp: vec3f, fw: f32, s: ptr<function, Surf>) {
  let fine = 1.0 - smoothstep(${STAIN_FADE_M[0]}, ${STAIN_FADE_M[1]}, fw);
  let spot = mix(0.07, smoothstep(0.62, 0.78, n01(lp * 70.0)), fine) * smoothstep(-0.1, 0.5, noise3(lp * 4.0 + 8.0));
  let haze = n01(lp * 9.0);
  (*s).alb = mix(vec3f(0.58, 0.575, 0.56), vec3f(0.42, 0.33, 0.24), spot * 0.55);
  (*s).rough = mix(0.15, 0.27, haze) + spot * 0.2; (*s).metal = 1.0; (*s).coat = 0.0;
}
const TEAK_W = 0.055;
fn rndPlank(idx: f32, k: f32) -> f32 { return fract(sin(idx * 12.9898 + k * 78.233) * 43758.5453); }
fn teak(lp: vec3f, uv: vec2f, duvx: vec2f, duvy: vec2f, vc: vec3f, s: ptr<function, Surf>) {
  let u = uv.x; let v = uv.y; let idx = floor(u); let f = fract(u);
  let r1 = rndPlank(idx, 1.0); let r2 = rndPlank(idx, 2.0); let r3 = rndPlank(idx, 3.0);
  let S = 0.0035 / TEAK_W;
  let fu = max(abs(duvx.x) + abs(duvy.x), 1e-5); let fv = max(abs(duvx.y) + abs(duvy.y), 1e-5);
  let du = min(f, 1.0 - f);
  let seamU = smoothstep(S + fu, S - fu, du);
  let L = 2.2; let jv = fract((v + r2 * L) / L) * L; let dv = min(jv, L - jv);
  let seamV = smoothstep(fv + 0.0035, 0.0035 - fv, dv);
  let aaU = smoothstep(0.12, 0.45, fu); let aaV = smoothstep(0.004, 0.02, fv);
  let seam = max(mix(seamU, S * 2.0, aaU), mix(seamV, 0.0035 * 2.0 / 2.2, aaV));
  let g1 = n01(vec3f(f * TEAK_W * 160.0, v * 1.6, idx * 1.37)); let g2 = n01(vec3f(f * TEAK_W * 45.0, v * 0.5, idx * 2.11 + 7.0));
  // the grain's lines run across the plank 6 mm apart (g1; g2 at 22 mm): past a pixel that spans a third of a plank they alias into
  // a diagonal braid (the close chase camera, 2026-11-27: the stern perch pad read as a wrapped rope), so each fades to its mean
  let aaG1 = 1.0 - smoothstep(0.04, 0.12, fu); let aaG2 = 1.0 - smoothstep(0.15, 0.40, fu);
  let late = mix(0.21, smoothstep(0.55, 0.85, g1), aaG1) * 0.7 + mix(0.17, smoothstep(0.6, 0.9, g2), aaG2) * 0.4;
  var wood = mix(vec3f(0.125, 0.042, 0.008), vec3f(0.058, 0.018, 0.003), min(late, 1.0)) * (0.82 + r1 * 0.36);
  let bloom = 0.08 + r3 * 0.10 + noise3(lp * vec3f(1.4, 1.4, 0.8) + 4.4) * 0.10;
  let trod = (1.0 - smoothstep(0.45, 0.60, lp.y)) * (1.0 - smoothstep(0.25, 0.55, abs(lp.x))) * 0.12;
  wood = mix(wood, vec3f(0.13, 0.095, 0.060), min(bloom + trod, 0.6));
  (*s).alb = mix(wood, vec3f(0.022, 0.021, 0.020), seam) * vc;
  (*s).rough = mix(0.82 - late * 0.06, 0.6, seam); (*s).metal = 0.0; (*s).coat = 0.0; (*s).f0s = 0.45;   // dry oiled wood: a weak sheen
}
// K2 (2026-11-17: "the boat bottom should not be that clean"): the underbody a well-kept boat has a few months into the season, seen
// only when she is on her side (kw: the knockdown's large-angle switch, M.q.x; 0 upright: never called, the approved look bit for
// bit). In the hull frame (y up from the waterline, z aft): the antifouling matte and uneven (the roller's laps along the hull, faded
// chalky patches), a thin green-brown slime in the band under the waterline, light growth darker toward the keel and the rudder,
// faint streaks running down, and the keel's bottom and leading edge scuffed to the grey under the paint.
fn underbody(lp: vec3f, kw: f32, s: ptr<function, Surf>) {
  let p = lp; let deep = clamp(-p.y / 1.7, 0.0, 1.0);
  var a = (*s).alb;
  let roller = n01(vec3f(p.z * 1.1, p.y * 0.25, p.x * 3.0) + 1.7); a = a * mix(0.9, 1.08, roller);
  let chalk = smoothstep(0.5, 0.8, n01(p * vec3f(0.7, 1.4, 0.7) + 2.3)) * (1.0 - deep * 0.5);
  a = mix(a, mix(a, vec3f(dot(a, vec3f(0.33))), 0.6) * 1.9 + 0.035, chalk * 0.75);
  let streak = smoothstep(0.62, 0.9, n01(vec3f(p.z * 7.0, p.y * 0.35, p.x * 7.0) + 4.4)); a = a * (1.0 - 0.14 * streak);
  let film = smoothstep(-0.5, -0.08, p.y) * (1.0 - smoothstep(0.02, 0.1, p.y)) * (0.6 + 0.4 * n01(p * vec3f(2.2, 9.0, 2.2) + 8.1));
  a = mix(a, vec3f(0.16, 0.16, 0.07), film * 0.85);
  let grow = smoothstep(0.25, 0.95, deep) * smoothstep(0.32, 0.78, n01(p * vec3f(2.6, 3.4, 2.6) + 7.1));
  a = mix(a, vec3f(0.07, 0.08, 0.042), grow * 0.6);
  let keel = (1.0 - smoothstep(-0.85, -0.62, p.y)) * (1.0 - smoothstep(0.12, 0.3, abs(p.x)));
  let scr = smoothstep(0.8, 0.9, n01(vec3f(p.z * 13.0, p.y * 38.0, p.x * 13.0) + 0.6)) + smoothstep(0.86, 0.94, n01(vec3f(p.z * 3.0, p.y * 24.0, p.x * 30.0) + 5.2));
  a = mix(a, vec3f(0.30, 0.29, 0.27), keel * min(scr, 1.0) * 0.7);
  (*s).alb = mix((*s).alb, a, kw);
  (*s).rough = mix((*s).rough, 0.95 - film * 0.25, kw);   // the slime a little wet
}
// the boot stripe and the topsides just over the waterline stained by the scum line (only on her side, as above)
fn bootStain(lp: vec3f, nl: vec3f, kw: f32, s: ptr<function, Surf>) {
  let side = 1.0 - smoothstep(0.1, 0.45, abs(nl.y));
  let band = (1.0 - smoothstep(0.02, 0.22, lp.y)) * smoothstep(-0.05, 0.0, lp.y) * side;
  let st = band * (0.5 + 0.5 * n01(vec3f(lp.z * 3.5, lp.y * 30.0, lp.x * 2.0) + 3.3));
  (*s).alb = mix((*s).alb, (*s).alb * vec3f(0.66, 0.62, 0.44), st * 0.8 * kw);
}
// the cotangent frame (three's perturbNormal2Arb) from the world derivatives: a tangent-space normal map on n
fn perturb(n: vec3f, q0: vec3f, q1: vec3f, st0: vec2f, st1: vec2f, mapN: vec3f) -> vec3f {
  let q1p = cross(q1, n); let q0p = cross(n, q0);
  let T = q1p * st0.x + q0p * st1.x; let B = q1p * st0.y + q0p * st1.y;
  let det = max(dot(T, T), dot(B, B));
  let sc = select(inverseSqrt(det), 0.0, det == 0.0);
  return normalize(T * (mapN.x * sc) + B * (mapN.y * sc) + n * mapN.z);
}
// the textures' fade by the pixel's UV footprint (TEX_FADE_UV): 0 the texture, 1 its tile mean and a flat normal
fn texFar(duvx: vec2f, duvy: vec2f) -> f32 { return smoothstep(${TEX_FADE_UV[0]}, ${TEX_FADE_UV[1]}, max(length(duvx), length(duvy))); }
// the material record → the surface (in the HULL frame; the caller turns the normals to the world)
fn surfaceOf(v: GV, mt: Mat, ff: bool, dpx: vec3f, dpy: vec3f, duvx: vec2f, duvy: vec2f) -> Surf {
  var s: Surf;
  let nl0 = normalize(v.nl) * select(-1.0, 1.0, ff);   // two-sided: the normal on the camera's side
  s.n = nl0; s.coatN = nl0; s.f0s = 1.0; s.lake = 0.0; s.film = 0.0;
  let vc = select(vec3f(1.0), v.col.rgb, mt.ex.x > 0.5);
  let kind = i32(mt.kind.x + 0.5);
  if (kind == ${KIND.name} && M.r.w > 0.5) { discard; }   // a rival's blank transom (render/boat.js RIVAL_R: the player's name is hers alone)
  s.alb = mt.base.rgb * vc; s.metal = mt.mr.x; s.rough = mt.mr.y; s.coat = mt.mr.z; s.coatRough = mt.mr.w;
  let far = texFar(duvx, duvy);
  if (mt.kind.y >= 0.0) { let l = i32(mt.kind.y); s.alb *= mix(textureSampleGrad(texC, sRep, v.uv, l, duvx, duvy).rgb, textureSampleLevel(texC, sRep, v.uv, l, 16.0).rgb, far); }
  if (mt.kind.w >= 0.0) { let l = i32(mt.kind.w); let t = mix(textureSampleGrad(texD, sRep, v.uv, l, duvx, duvy), textureSampleLevel(texD, sRep, v.uv, l, 16.0), far); s.rough *= t.g; s.metal *= t.b; }
  if (kind == ${KIND.gelcoat}) { gelcoat(v.lp, nl0, vc, mt.ex.y, &s); if (M.q.x > 0.0) { bootStain(v.lp, nl0, clamp(M.q.x, 0.0, 1.0), &s); } }
  else if (kind == ${KIND.livery}) {
    let hw = v.world.y - select(M.q.y, waterAt(v.world.xz), wpOn());   // the height over the drawn water (the waterline's contact tone)
    let amp = heroLapAmp(F.wind.x);   // the live waterline (render/boat/meniscus.js)
    livery(v.lp, nl0, vc, mt.ex.y, v.uv.x, M.p.w, hw, max(abs(dpx.y) + abs(dpy.y), 1e-4), heroLap(v.world.xz, F.cam.w, amp), amp, normalize(v.nl).y, &s); if (M.q.x > 0.0) { bootStain(v.lp, nl0, clamp(M.q.x, 0.0, 1.0), &s); }
  }
  else if (kind == ${KIND.nonskid}) { nonskid(v.lp, nl0, vc, mt.ex.y, dpx, dpy, &s); }
  else if (kind == ${KIND.antifouling}) { s.alb = vc * mix(0.85, 1.12, n01(v.lp * vec3f(3.0, 6.0, 3.0))); s.rough = 0.9; s.metal = 0.0; if (M.q.x > 0.0) { underbody(v.lp, clamp(M.q.x, 0.0, 1.0), &s); } }
  else if (kind == ${KIND.stainless}) { stainless(v.lp, max(length(dpx), length(dpy)), &s); }
  else if (kind == ${KIND.teak}) { teak(v.lp, v.uv, duvx, duvy, vc, &s); }
  return s;
}
`;

// lighting a surface (the M3 solid's terms + the clear coat as a second lobe): sun through the shadow map, the sky and
// the lake, the sky's mirror, the GGX highlight; below the waterline the column, then the air
const SHADE_FN = `
// the sunlit water's light on the hull (fix/hull-gloss): the sun mirrored up off the lake (its Fresnel at the sun's height: strong at a
// low sun, near nothing at noon) onto the faces that look toward it, focused by the moving waves into rippled caustic bands that blur
// out within about a metre of the waterline. h: the face's height over the drawn water (m)
const SHIM_H = 0.6; const SHIM_K = 0.6;   // K: the bands keep about 0.35 of the mirrored light on average (the rest scattered by the waves)
fn hullShimmer(nW: vec3f, world: vec3f, h: f32, eSun: vec3f) -> vec3f {
  let s = normalize(F.sun.xyz);
  let up = vec3f(s.x, -s.y, s.z);   // toward the sun's image in the water
  let face = max(dot(nW, up), 0.0) * (1.0 - smoothstep(0.55, 0.85, nW.y));
  let fw = 0.02 + 0.98 * pow(1.0 - max(s.y, 0.0), 5.0);
  let near = smoothstep(-0.02, 0.03, h) * exp(-max(h, 0.0) / SHIM_H);
  if (face * near * fw <= 0.0) { return vec3f(0.0); }
  let tt = F.cam.w * (0.7 + 0.8 * uwWindK());
  let u = dot(world.xz, normalize(vec2f(s.z, -s.x)));   // along the hull, across the sun
  var q = vec2f(u * 1.8 + tt * 0.3, h * 4.5 - tt * 0.8);
  q += vec2f(mirNoise(q * 0.6 + vec2f(tt * 0.2, 3.1)), mirNoise(q * 0.6 + vec2f(7.7, -tt * 0.25))) * 1.6;   // the waves' warp: wandering lines
  let r1 = 1.0 - abs(2.0 * mirNoise(q) - 1.0); let r2 = 1.0 - abs(2.0 * mirNoise(q * vec2f(1.9, 1.4) + vec2f(5.2, 1.3)) - 1.0);
  let sharp = mix(5.0, 14.0, exp(-max(h, 0.0) / 0.35));   // crisp lines at the water, softer up the side
  let bands = pow(r1, sharp) * 4.0 + pow(r2, sharp) * 2.5;
  return eSun * fw * face * near * bands * SHIM_K;
}
// nW0, cW0: the surface's and the clear coat's normals; on the gloss topsides (s.lake) a normal that faces away from the eye (a smooth
// normal at her silhouette: the counter's edge) is bent back to grazing, or its Fresnel mirrored the bright sky as pale flecks
fn shadeSurf(s: Surf, nW0: vec3f, cW0: vec3f, world: vec3f, yl: f32, px: vec2f, air: vec3f) -> vec3f {
  let V = normalize(F.cam.xyz - world);
  let nW = select(nW0, normalize(nW0 + V * (0.05 - dot(nW0, V))), s.lake > 0.0 && dot(nW0, V) < 0.05);
  let cW = select(cW0, normalize(cW0 + V * (0.05 - dot(cW0, V))), s.lake > 0.0 && dot(cW0, V) < 0.05);
  let sd = normalize(F.sun.xyz);
  let nl = max(dot(nW, sd), 0.0);
  let crest = crestLit(world, sd) * cloudSunAt(world, sd);
  rimGlow = SLOOP_RIM * mix(0.20, 1.0, crest);
  let eSun = sunPerp() * crest * shadowAt(world, nl);
  let eSky = ambientAt(nW);
  var rough = clamp(s.rough, 0.04, 1.0); let metal = clamp(s.metal, 0.0, 1.0);
  var f0s = s.f0s; var coat = s.coat; var coatRough = s.coatRough;
  // K2 (knocked down, the bottom and side read very shiny and unreal, 2026-11-17): on its side the hull turns faces the
  // upright boat never shows to the eye. Past 34° of heel (M.q.x, render/boat.js) the hull is shaded as a real one: what a face
  // reflects below the horizon is the lake (the sky mirrored at the water's Fresnel, over the deep water's own light), not the
  // horizon sky the clamp gave; the antifouling is matte (a rough surface's Fresnel stays low at grazing angles, a low f0); the
  // gelcoat's clear coat is satin, not a mirror; a thin wet sheen only where the water just ran off (the band over the waterline).
  // Upright (q.x 0) nothing here runs: the approved look, bit for bit.
  let kdK = clamp(M.q.x, 0.0, 1.0);
  // the lake in the reflections (lk): the knocked-down hull's faces, and (2026-11-27) the gloss topsides upright too (s.lake): what a
  // face reflects below the horizon is the water (the sky at the water's Fresnel over the deep's own light)
  let lk = max(kdK, s.lake);
  var below = 0.0; var lakeR = vec3f(0.0); var lakeC = vec3f(0.0);
  if (kdK > 0.0) {
    let wet = (1.0 - smoothstep(0.0, 0.35, world.y - select(M.q.y, waterAt(world.xz), wpOn()))) * kdK;   // the band the water just ran off (the drawn water's height there)
    if (rough > 0.6) { rough = mix(rough, 0.97, kdK); f0s = mix(f0s, 0.5, kdK); }   // the antifouling (0.9): matte, a low sheen
    rough = mix(rough, rough * 0.55, wet);
    coatRough = mix(coatRough, mix(0.32, 0.12, wet), kdK); coat = mix(coat, coat * 0.6, kdK * (1.0 - wet));
  }
  if (lk > 0.0) {
    let Rr = reflect(-V, nW); below = (1.0 - smoothstep(-0.06, 0.0, Rr.y)) * lk;
    let Rm = normalize(vec3f(Rr.x, abs(Rr.y), Rr.z));
    let Rcr = reflect(-V, cW); let Rcm = normalize(vec3f(Rcr.x, abs(Rcr.y), Rcr.z));
    let deep = WUP * (LIGHT.sun.rgb + LIGHT.sky.rgb) / PI * RINF;
    lakeR = skyMirror(Rm) * (0.02 + 0.98 * pow(1.0 - Rm.y, 5.0)) + deep;
    lakeC = skyMirror(Rcm) * (0.02 + 0.98 * pow(1.0 - Rcm.y, 5.0)) + deep;
    below = max(below, 0.0); lakeC = mix(skyMirror(normalize(vec3f(Rcr.x, max(Rcr.y, 0.02), Rcr.z))), lakeC, (1.0 - smoothstep(-0.06, 0.0, Rcr.y)));
  }
  let f0 = mix(vec3f(0.04 * f0s), s.alb, metal);
  let diff = s.alb * (1.0 - metal) / PI * (eSun * nl + eSky + navLightAt(world, nW));   // fix(v2) boat night light: her own lights
  var R = reflect(-V, nW); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  let nv = max(dot(nW, V), 0.0);
  var fres = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0);
  var envL = skyMirror(R);
  if (kdK > 0.0) { fres = mix(fres, f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0), kdK); }   // a rough face's Fresnel (Fdez-Agüera 2019)
  if (lk > 0.0) { envL = mix(envL, lakeR, below); }
  let env = envL * fres * (1.0 - 0.7 * specRough(rough, nW));
  let spec = ggxSpec(nW, V, sd, rough, f0) * eSun + moonSpecAt(nW, V, rough, f0);   // the moon's sheen on the gloss
  var col = diff + env + spec;
  if (s.coat > 0.0 && kdK <= 0.0) {   // the gelcoat near the water: the lake's light in moving bands (upright; a knockdown keeps its look)
    let h = world.y - select(M.q.y, waterAt(world.xz), wpOn());
    col += (s.alb * (1.0 - metal) + vec3f(0.02)) / PI * hullShimmer(nW, world, h, eSun);
  }
  if (coat > 0.0) {
    let fc = 0.04 + 0.96 * pow(1.0 - max(dot(cW, V), 0.0), 5.0);
    var Rc = reflect(-V, cW); Rc = normalize(vec3f(Rc.x, max(Rc.y, 0.02), Rc.z));
    var skyC = skyMirror(Rc);
    if (lk > 0.0) { skyC = mix(skyC, lakeC, lk); }
    let coatL = skyC * fc * (1.0 - 0.7 * specRough(coatRough, cW)) + ggxSpec(cW, V, sd, coatRough, vec3f(0.04)) * eSun + moonSpecAt(cW, V, coatRough, vec3f(0.04));
    col = col * (1.0 - coat * fc) + coatL * coat;
  }
  if (s.film > 0.0) {   // the live waterline: the lake's own colour up to it (the sky at the water's Fresnel over the deep's light, in her shade)
    let Rw = normalize(vec3f(-V.x, max(V.y, 0.02), -V.z));
    let lakeW = skyMirror(Rw) * (0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0)) + WUP * (LIGHT.sun.rgb + LIGHT.sky.rgb) / PI * RINF;
    col = mix(col, lakeW * ${HULL_WATERLINE.filmShade.toFixed(3)}, s.film);
  }
  col = underwater(col, s.alb, nW, world, air, yl);
  var Tair = vec3f(1.0);
  let inS = aerialParts(px, world, &Tair);
  return col * Tair + inS;
}
fn toWorld(n: vec3f) -> vec3f { return normalize((M.n * vec4f(n, 0.0)).xyz); }
`;

// live: her live waterline on the race livery (render/boat/meniscus.js: the lap, the wet strip and the film; src/core/features.js
// heroLap); off (a phone): the line on the drawn water, its noise and sines never read (LIVE_OFF swaps them out)
export const LIVE_OFF = Object.freeze([
  [/let amp = heroLapAmp\(F\.wind\.x\);/, 'let amp = 0.0;'],
  [/heroLap\(v\.world\.xz, F\.cam\.w, amp\), amp,/, '0.0, amp,'],
  [/let top = \([^;]*\);/, 'let top = 0.0;'],   // the wet strip's ragged top: its two noise reads
]);
const liveOff = (t) => LIVE_OFF.reduce((a, [from, to]) => { if ((a.match(new RegExp(from.source, 'g')) || []).length !== 1) throw new Error(`LIVE_OFF: ${from}`); return a.replace(from, to); }, t);
export const GLB_WGSL = (head, mode, live = true) => `diagnostic(off, derivative_uniformity);
${head}
${GLB_HEAD}
${live ? SURFACE_FN : liveOff(SURFACE_FN)}
${SHADE_FN}
@fragment fn fs(v: GV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let dpx = dpdx(v.lp); let dpy = dpdy(v.lp); let duvx = dpdx(v.uv); let duvy = dpdy(v.uv);
  let wdx = dpdx(v.world); let wdy = dpdy(v.world);
  ${mode === 'opaque' ? `if ((M.p.z < 1.0 && ign(v.pos.xy) >= M.p.z) || rivalCut(v.pos.xy)) { discard; }   // the swap's dissolve in; a near rival's crossfade with her middle boat (render/boat.js rivalCut)` : ''}
  let mt = MATS[v.mat];
  var s = surfaceOf(v, mt, ff, dpx, dpy, duvx, duvy);
  var nW = toWorld(s.n);
  if (mt.kind.z >= 0.0) {
    let t = mix(textureSampleGrad(texD, sRep, v.uv, i32(mt.kind.z), duvx, duvy).xyz * 2.0 - 1.0, vec3f(0.0, 0.0, 1.0), texFar(duvx, duvy));
    nW = perturb(nW, wdx, wdy, duvx, duvy, t);
  }
  if (F.rain.x > 0.02 && i32(mt.kind.x + 0.5) == ${KIND.stainless}) {
    s.rough = railRoughness(s.rough, F.rain.x, nW.y, max(length(dpx), length(dpy)));
  }
  let cW = select(nW, toWorld(s.coatN), i32(mt.kind.x + 0.5) == ${KIND.gelcoat});
  ${mode === 'glass'
    ? `let V = normalize(F.cam.xyz - v.world); let sd = normalize(F.sun.xyz);
  let a = mt.ex.z;
  let fres = 0.04 + 0.96 * pow(1.0 - abs(dot(nW, V)), 5.0);
  var R = reflect(-V, nW); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  let nl = abs(dot(nW, sd));
  let crest = crestLit(v.world, sd) * cloudSunAt(v.world, sd);
  rimGlow = SLOOP_RIM * mix(0.20, 1.0, crest);
  let lit = s.alb / PI * (sunPerp() * crest * shadowAt(v.world, nl) * nl + ambientAt(nW)) * a;
  let refl = skyMirror(R) * fres * (1.0 - 0.7 * specRough(s.rough, nW)) + ggxSpec(nW, V, sd, max(s.rough, 0.04), vec3f(0.04)) * sunPerp() * crest + moonSpecAt(nW, V, s.rough, vec3f(0.04));
  var Tair = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &Tair);
  let alpha = clamp(a + fres * (1.0 - a), 0.0, 1.0);
  return vec4f((lit + refl) * Tair + inS * alpha, alpha);`
    : `return vec4f(shadeSurf(s, nW, cW, v.world, v.yl, v.pos.xy, v.air), 1.0);`}
}`;

// the cabin seen through the companionway (cockpitLook.js): unlit, its baked vertex light × the base texture × the day's
// level (CABIN_LIGHT 0.55 of v1's luminance unit, a lit white ≈ 3.5 of it: a cabin in shade)
export const CABIN_LIGHT = 0.55 / 3.5;
export const CABIN_WGSL = (head) => `diagnostic(off, derivative_uniformity);
${head}
${GLB_HEAD}
@fragment fn fs(v: GV) -> @location(0) vec4f {
  let duvx = dpdx(v.uv); let duvy = dpdy(v.uv);
  let mt = MATS[v.mat];
  var c = v.col.rgb;
  if (mt.kind.y >= 0.0) { c *= textureSampleGrad(texC, sRep, v.uv, i32(mt.kind.y), duvx, duvy).rgb; }
  var lit = (sunPerp() * max(normalize(F.sun.xyz).y, 0.0) * 0.7 + LIGHT.sky.rgb) / PI * ${CABIN_LIGHT.toFixed(5)};
  // M5e: by night a red night light (v1's src/boat/nightLight.js NIGHT_FACE.cabin: 5 % of the day's level on screen, so its
  // value is divided by the frame's exposure factor), the brighter of the two
  lit = max(lit, vec3f(1.0, 0.36, 0.22) * (${CABIN_LIGHT.toFixed(5)} * 0.05 * 0.3 / max(F.params.x, 1e-4)) * F.night.w);
  var Tair = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &Tair);
  return vec4f(c * lit * Tair + inS, 1.0);
}`;
// the portal: depth only (no colour), after the cabin and before everything else of the boat
export const PORTAL_WGSL = (head) => `${head}
${GLB_HEAD}
@fragment fn fs(v: GV) -> @location(0) vec4f { return vec4f(0.0); }`;

// --- the GPU side ---
export function createBoatModels({ device, reg, layout, frameStruct, head, hdrTarget, msaa, depthFormat, glbBGL, errors = [], under = null, live = true }) {   // live: GLB_WGSL's   // under: phase 2a: the opaque model text to its under-water twin (render/boat.js underTwin; null: none)
  const f3 = (loc) => ({ arrayStride: 12, attributes: [{ shaderLocation: loc, offset: 0, format: 'float32x3' }] });
  const BUFS = [f3(0), f3(1), { arrayStride: 8, attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x2' }] },
    { arrayStride: 4, attributes: [{ shaderLocation: 3, offset: 0, format: 'unorm8x4' }] }, { arrayStride: 4, attributes: [{ shaderLocation: 4, offset: 0, format: 'uint32' }] }];
  const depthOn = { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' };
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  const mO = reg.shader('boat-glb', GLB_WGSL(head, 'opaque', live)), mG = reg.shader('boat-glb-glass', GLB_WGSL(head, 'glass', live));
  const mC = reg.shader('boat-glb-cabin', CABIN_WGSL(head)), mP = reg.shader('boat-glb-portal', PORTAL_WGSL(head));
  const prim = { topology: 'triangle-list', cullMode: 'none' };
  reg.add('boat-glb', { layout, vertex: { module: mO, entryPoint: 'vsW', buffers: BUFS }, fragment: { module: mO, entryPoint: 'fs', targets: [hdrTarget] }, primitive: prim, depthStencil: depthOn, multisample: { count: msaa } });
  if (under) {
    const prevU = reg.group?.('under');
    const mOU = reg.shader('boat-glb-under', under(GLB_WGSL(head, 'opaque', live)));
    reg.add('boat-glb-under', { layout, vertex: { module: mOU, entryPoint: 'vsW', buffers: BUFS }, fragment: { module: mOU, entryPoint: 'fs', targets: [hdrTarget] }, primitive: prim, depthStencil: depthOn, multisample: { count: msaa } });
    const up = { UM_SIDE: UNDER_SIDES.over };   // the parts over the surface, through the window (render/underMedium.js UNDER_SIDE_WGSL)
    reg.add('boat-glb-under-up', { layout, vertex: { module: mOU, entryPoint: 'vsW', buffers: BUFS, constants: up }, fragment: { module: mOU, entryPoint: 'fs', targets: [hdrTarget], constants: up }, primitive: prim, depthStencil: depthOn, multisample: { count: msaa } });
    if (prevU != null) reg.group(prevU);
  }
  reg.add('boat-glb-glass', { layout, vertex: { module: mG, entryPoint: 'vs', buffers: BUFS }, fragment: { module: mG, entryPoint: 'fs', targets: [{ ...hdrTarget, blend }] }, primitive: prim, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('boat-glb-cabin', { layout, vertex: { module: mC, entryPoint: 'vs', buffers: BUFS }, fragment: { module: mC, entryPoint: 'fs', targets: [hdrTarget] }, primitive: prim, depthStencil: depthOn, multisample: { count: msaa } });
  reg.add('boat-glb-portal', { layout, vertex: { module: mP, entryPoint: 'vs', buffers: BUFS }, fragment: { module: mP, entryPoint: 'fs', targets: [{ ...hdrTarget, writeMask: 0 }] }, primitive: prim, depthStencil: depthOn, multisample: { count: msaa } });

  const st = { phase: 'idle', bytes: 0, wireBytes: 0, files: 0, queued: 0, uploadMsMax: 0, uploadFrames: 0, buildMs: 0, decodeMs: 0, startMs: null, residentMs: null, error: null, triangles: null, materials: 0, images: 0 };
  let set = null, gpu = null, jobs = [], bg = null, worker = null;
  const lod = { near: true, detail: true };
  const now = () => performance.now();

  // the upload plan: every vertex array and the index in slices, then one image (all its mips) a job
  function plan(s, bitmaps) {
    const CD = GPUBufferUsage.COPY_DST;
    const mk = (label, arr, usage) => device.createBuffer({ label, size: Math.max(16, Math.ceil(arr.byteLength / 4) * 4), usage: usage | CD });
    gpu = {
      pos: mk('glb-pos', s.position, GPUBufferUsage.VERTEX), nrm: mk('glb-nrm', s.normal, GPUBufferUsage.VERTEX), uv: mk('glb-uv', s.uv, GPUBufferUsage.VERTEX),
      col: mk('glb-col', s.color, GPUBufferUsage.VERTEX), mat: mk('glb-mat', s.mat, GPUBufferUsage.VERTEX), idx: mk('glb-idx', s.index, GPUBufferUsage.INDEX),
      mats: mk('glb-mats', s.materials, GPUBufferUsage.STORAGE),
    };
    const nC = Math.max(1, s.images.filter((i) => i.array === 'C').length), nD = Math.max(1, s.images.filter((i) => i.array === 'D').length);
    const mips = Math.floor(Math.log2(Math.max(...TEX_SIZE))) + 1;
    gpu.texC = device.createTexture({ label: 'glb-texC', size: [TEX_SIZE[0], TEX_SIZE[1], nC], format: 'rgba8unorm-srgb', mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    gpu.texD = device.createTexture({ label: 'glb-texD', size: [TEX_SIZE[0], TEX_SIZE[1], nD], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    gpu.samp = device.createSampler({ label: 'glb-rep', addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
    jobs = [];
    const slices = (buf, arr) => { const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); for (let o = 0; o < u8.byteLength; o += MODEL_UPLOAD_BYTES) { const n = Math.min(MODEL_UPLOAD_BYTES, u8.byteLength - o); jobs.push({ bytes: n, run: () => { const pad = (n + 3) & ~3; if (pad === n) device.queue.writeBuffer(buf, o, u8, o, n); else { const t = new Uint8Array(pad); t.set(u8.subarray(o, o + n)); device.queue.writeBuffer(buf, o, t); } } }); } };
    slices(gpu.mats, s.materials); slices(gpu.idx, s.index); slices(gpu.pos, s.position); slices(gpu.nrm, s.normal);
    slices(gpu.uv, s.uv); slices(gpu.col, s.color); slices(gpu.mat, s.mat);
    s.images.forEach((im, k) => {
      const levels = bitmaps[k];
      jobs.push({ bytes: TEX_SIZE[0] * TEX_SIZE[1] * 4, run: () => {
        const tex = im.array === 'C' ? gpu.texC : gpu.texD;
        levels.forEach((b, l) => { device.queue.copyExternalImageToTexture({ source: b, flipY: false }, { texture: tex, mipLevel: l, origin: [0, 0, im.layer], premultipliedAlpha: false }, [b.width, b.height, 1]); b.close?.(); });
      } });
    });
    st.queued = jobs.length;
  }
  function finish() {
    bg = device.createBindGroup({ label: 'glb', layout: glbBGL, entries: [
      { binding: 0, resource: { buffer: gpu.mats } }, { binding: 1, resource: gpu.texC.createView({ dimension: '2d-array' }) },
      { binding: 2, resource: gpu.texD.createView({ dimension: '2d-array' }) }, { binding: 3, resource: gpu.samp }] });
    st.phase = 'resident'; st.residentMs = now();
  }
  function landed(msg) {
    set = msg.set;
    st.buildMs = msg.buildMs; st.decodeMs = msg.decodeMs; st.wireBytes = msg.wireBytes; st.files = msg.files; st.triangles = set.triangles; st.materials = set.materialNames.length; st.images = set.images.length;
    st.bytes = ['position', 'normal', 'uv', 'color', 'mat', 'index', 'materials'].reduce((a, k) => a + set[k].byteLength, 0);
    plan(set, msg.bitmaps);
    st.phase = 'uploading';
  }
  const request = (urls, opts) => new Promise((ok, no) => {
    worker = new Worker(new URL('./boat/worker.js', import.meta.url), { type: 'module', name: 'velia-boat' });
    worker.onmessage = (e) => { worker.terminate(); worker = null; if (e.data.error) no(new Error(e.data.error)); else ok(e.data); };
    worker.onerror = (e) => { worker?.terminate(); worker = null; no(new Error(e.message ?? 'boat worker')); };
    worker.postMessage({ urls, ...opts, texSize: TEX_SIZE });
  });

  let drawable = true;
  const api = {
    get ready() { return drawable && st.phase === 'resident'; },
    get queued() { return jobs.length; },
    get set() { return set; },
    stats: st,
    lod,
    // Only phones start fetching and uploading during compilation. Keep the
    // procedural hull until both the upload and the model group are ready.
    async start(urls, opts, pipelines = null, overlap = false) {
      if (pipelines && !overlap) await pipelines;
      drawable = !pipelines;
      st.phase = 'fetching'; st.startMs = now();
      const uploadPlan = request(urls, opts).then(landed, (e) => { st.phase = 'failed'; st.error = String(e?.message ?? e); errors.push(`boat models: ${st.error}`); });
      const [ready] = await Promise.all([pipelines ?? true, uploadPlan]);
      drawable = ready;
    },
    // a capture: everything before the first frame
    async loadAll(urls, opts) { await api.start(urls, opts); while (jobs.length) api.pump(Infinity); },
    pump(budget = MODEL_UPLOAD_BYTES) {
      if (!jobs.length) return;
      const t = now(); let spent = 0;
      while (jobs.length && (spent === 0 || spent + jobs[0].bytes <= budget)) { const j = jobs.shift(); j.run(); spent += j.bytes; }
      st.uploadFrames++; st.uploadMsMax = Math.max(st.uploadMsMax, now() - t); st.queued = jobs.length;
      if (!jobs.length) finish();
    },
    // v1's LODs from the boat's distance to the eye: the cockpit's near set inside 15 m (± 5 %), the small parts inside 24 ± 1 m
    updateLod(dist) {
      lod.near = lod.near ? dist < LOD.nearM * (1 + LOD.hyst) : dist < LOD.nearM * (1 - LOD.hyst);
      lod.detail = lod.detail ? dist < LOD.detailM + LOD.band : dist < LOD.detailM - LOD.band;
    },
    bindVB(pass, all = true) {
      pass.setVertexBuffer(0, gpu.pos);
      if (all) { pass.setVertexBuffer(1, gpu.nrm); pass.setVertexBuffer(2, gpu.uv); pass.setVertexBuffer(3, gpu.col); pass.setVertexBuffer(4, gpu.mat); }
      pass.setIndexBuffer(gpu.idx, 'uint32');
    },
    range(name) { return set.ranges[name]; },
    // the static ranges this frame (the LOD's choice), in draw order
    staticRanges(out) { out.length = 0; out.push('always'); if (lod.detail) out.push('detail'); out.push(lod.near ? 'near' : 'far'); return out; },
    get bg() { return bg; },
  };
  return api;
}
export { RANGES, MAT_FLOATS };
