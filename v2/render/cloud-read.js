// The clouds' readers (M5a): the params record and the key's reads, appended to the sky-read group's WGSL
// (render/sky.js SKY_READ, bindings 7–9) so the sky draw, the water and the terrain composite the deck with one fetch.
// Its one import is the key's numbers (sim/clouds.js, pure): render/sky.js and render/clouds.js both import this file.
import { KEY, HIGH_DECK } from '../sim/clouds.js';
import { THERMAL_CLOUDS } from '../sim/thermalClouds.js';
const KEY_LAYERS = KEY.layers;   // the blended layer's index (render/clouds.js BLEND_LAYER)
export const KEY_ANISO = 4;   // the far water's shimmer fix: the view sampler's anisotropy (render/sky.js sView), for cloudAtUEGrad
// the params record every reader and the bake share (sim/clouds.js fillParams writes it)
export const CLOUD_STRUCT = `
struct CloudU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f, f: vec4f, g: vec4f, h: vec4f, i: vec4f, j: vec4f }
// a: cur layer, prev layer, fade prev→cur, on   b: coverage, type, base (m), thickness (m)   c: drift x, z (m), time, row0
// d: the storm cell x, z, radius (m), its cover   e: the cell's slab (m), its shade, density (/m), the layer being baked
// f: seed, the night floor, rows this dispatch, the evening's high deck (0–1: sim/clouds.js highDeckShare)   g: the light as v1's camera shows it: sun gain, sky gain, sky chroma, the low sun's softening
// (sim/clouds.js cloudLightMatch)   h: the storm cell's drift x, z, the near march's hand-over (m; air mode, 0 off), #18 the towers' growth (0–1)
// i: air mode (1), the sun and thermal maps' centre x, z, the thermal clouds' weight   j: the thermal map's read (1 the cubic B-spline, 0 bilinear), shelf drop (m), sun map active, 0`;

// The evening's high deck (sim/clouds.js HIGH_DECK tells what it is): two thin shells over the lake, the cirrus's streaks and under
// them the altocumulus's field, each read from the deck's noise tile where the view's ray meets the shell (the planet's curve kept:
// the far deck lowers into the horizon as thin bars, as it does), filtered by the pixel's footprint on the shell (the tile's mip
// chain, by the analytic gradient: along the ray's bearing the footprint is long at a grazing look). Its light: the sun's through
// the air from the shell's own height and place (a point `along` km toward the sun still has it when the one overhead has lost it:
// the earth's shadow crosses the deck from the east), on the side the density falls toward the sun; the sky's on its body.
// Returns the premultiplied light (HDR scale) and the transmittance; (0, 0, 0, 1) by day, by night, in a storm and on a Clear sky.
const HIGH_DECK_WGSL = (H = HIGH_DECK) => {
  const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x)), v2 = (a) => `vec2f(${a.map(f).join(', ')})`, v3 = (c) => `vec3f(${c.map(f).join(', ')})`;
  const rot = `mat2x2f(${Math.cos(H.cirrus.turn).toFixed(5)}, ${Math.sin(H.cirrus.turn).toFixed(5)}, ${(-Math.sin(H.cirrus.turn)).toFixed(5)}, ${Math.cos(H.cirrus.turn).toFixed(5)})`;
  return `
// the tile at q (m) with a period per (m): rd the ray's bearing on the shell, fR and fT the footprint along and across it (m). The
// tile lies in the key's layer ${KEY_LAYERS + 1}, repeated across (the sampler wraps there) and twice down (it clamps there: the
// read keeps to the middle period, a half period of the tile on either side)
fn highTap(q: vec2f, per: vec2f, rd: vec2f, fR: f32, fT: f32) -> vec4f {
  let sz = vec2f(textureDimensions(tKey)); let k = vec2f(0.5 * sz.y / sz.x, 0.5);
  let uv = q / per;
  return textureSampleGrad(tKey, sView, vec2f(fract(uv.x) * k.x, 0.25 + fract(uv.y) * 0.5), ${KEY_LAYERS + 1}, rd * fR / per * k, vec2f(-rd.y, rd.x) * fT / per * k);
}
// the deck's share this frame: the params' (the sun's height, the weather), with the sun in the west (the evening's deck: the
// morning's low sun keeps its clear sky)
fn highShare() -> f32 { return CL.f.w * smoothstep(0.0, 0.3, -normalize(F.sun.xyz).x); }
fn highAlto(q0: vec2f, rd: vec2f, fR: f32, fT: f32, k: f32, e: f32, op: f32) -> vec2f {
  let q = q0 + (highTap(q0, vec2f(${f(H.alto.warpM[0])}), rd, fR, fT).ba - 0.5) * ${f(H.alto.warpM[1])};
  let field = smoothstep(${f(H.alto.lo)} - e, ${f(H.alto.hi)} + e, highTap(q, vec2f(${f(H.alto.tileM[0])}), rd, fR, fT).r + 0.25 * (k - 1.0) - ${f(H.open.field)} * op);
  let cells = ${f(H.alto.mix[0])} * highTap(q + vec2f(3100.0, 700.0), vec2f(${f(H.alto.tileM[1])}), rd, fR, fT).g + ${f(H.alto.mix[1])} * highTap(q.yx, vec2f(${f(H.alto.tileM[2])}), rd.yx, fR, fT).b
    + ${f(H.alto.mix[2])} * highTap(q + vec2f(900.0, 5300.0), vec2f(${f(H.alto.tileM[3])}), rd, fR, fT).a;
  let c = cells + ${f(H.alto.cells[2])} * (field - 0.5) - ${f(H.open.cells)} * op;
  // x: the cell's density (its soft edge), y: its depth (rising slowly into the core: the brightness inside a cell follows it)
  return field * vec2f(smoothstep(${f(H.alto.cells[0])} - e, ${f(H.alto.cells[1])} + e, c), smoothstep(${f(H.alto.cells[0])}, ${f(H.alto.cells[0] + H.alto.depthW)}, c));
}
fn highCirrus(q0: vec2f, rd0: vec2f, fR: f32, fT: f32, k: f32, e: f32) -> vec2f {
  let wq = highTap(q0, vec2f(${f(H.cirrus.warpM[0])}), rd0, fR, fT).gb - 0.5;
  let q = ${rot} * (q0 + wq * ${f(H.cirrus.warpM[1])}); let rd = ${rot} * rd0;
  let field = smoothstep(${f(H.cirrus.lo)} - e, ${f(H.cirrus.hi)} + e, highTap(q0 + vec2f(41000.0, 9000.0), vec2f(${f(H.cirrus.tileM[0])}), rd0, fR, fT).a + 0.25 * (k - 1.0));
  let streak = 0.5 * highTap(q, ${v2(H.cirrus.tileM)}, rd, fR, fT).r + 0.3 * highTap(q, ${v2(H.cirrus.fineM)}, rd, fR, fT).g + 0.2 * highTap(q0, vec2f(${f(H.cirrus.breakM)}), rd0, fR, fT).b;
  return vec2f(field * smoothstep(${f(H.cirrus.streak[0])} - e, ${f(H.cirrus.streak[1])} + e, streak));
}
// one shell hKm over the lake (kind 0 the altocumulus, 1 the cirrus) along d, laid over acc
fn highShell(d: vec3f, hKm: f32, kind: i32, tau: f32, pxK: f32, acc: vec4f) -> vec4f {
  let k = highShare();
  let r = Rg + F.sky.z; let rs = Rg + ${f(H.lakeKm)} + hKm;
  if (rs <= r + 0.2) { return acc; }
  let t = -r * d.y + sqrt(max(r * r * (d.y * d.y - 1.0) + rs * rs, 0.0));   // km to the shell
  let nrm = (vec3f(0.0, r, 0.0) + d * t) / rs; let ci = max(dot(d, nrm), 0.03);
  let hd = normalize(d.xz + vec2f(1e-6, 0.0));
  let q = F.cam.xz + d.xz * (t * 1000.0) - CL.c.xy * ${f(H.drift)};
  let fT = t * 1000.0 * ${f(H.px)} * pxK; let fR = fT / ci;
  let s = normalize(F.sun.xyz); let sh = normalize(s.xz + vec2f(1e-6, 0.0));
  // the deck at the film's opening light (the sun over open[1]'s sine) broken into cells over the blue: fewer, smaller thick masses
  let op = smoothstep(${f(H.open.mu[0])}, ${f(H.open.mu[1])}, s.y);
  // the sun's way through the deck (rq: rim.m toward it, wider with the distance by rim.km, so a far cell keeps a lit edge a few
  // pixels wide), cone-filtered: two reads at rim.at × rq, each over a footprint rim.cone of the step (the tile's coarser mips: the
  // field's mean over the cone, not a point of it), × rim.gain. The light left at a point
  // is e^(−rim.k × the density on the way): the sun-facing edge of every mass lit, its far side and its core in the mass's own
  // shade, falling off smoothly (point taps of the thresholded field stepped at each shifted edge: a dark contour inside every cell)
  let rq = sh * (${f(H.rim.m)} * (1.0 + t / ${f(H.rim.km)}));
  let cone = length(rq) * ${f(H.rim.cone)}; let fRw = max(fR, cone); let fTw = max(fT, cone);
  var dd = vec2f(0.0); var way = 0.0;
  let e = select(0.0, ${f(H.mirrorEdge)}, pxK > 1.0);
  if (kind == 0) {
    dd = highAlto(q, hd, fR, fT, k, e, op);
    way = ${f(H.rim.gain)} * (highAlto(q + rq * ${f(H.rim.at[0])}, hd, fRw, fTw, k, e, op).x + highAlto(q + rq * ${f(H.rim.at[1])}, hd, fRw, fTw, k, e, op).x);
  } else { dd = highCirrus(q, hd, fR, fT, k, e); way = 3.0 * highCirrus(q + rq, hd, fRw, fTw, k, e).x; }
  let dn = dd.x; let depth = dd.y * (1.0 - ${f(H.open.depth)} * op);
  // its cover: the optical depth's own soft rise (no stencil cut), the thin edges and the gaps between see through to the blue
  let a = (1.0 - exp(-pow(dn, ${f(H.edgePow)}) * tau)) * k * exp(-t / ${f(H.farKm)}) * select(1.0, ${f(H.mirrorK)}, pxK > 1.0);   // the lake's mirror: the waves mix the deck with the blue between
  if (a <= 0.001) { return acc; }
  // the sun at the shell: its sine there (the planet's curve along the sun's bearing), through the air from the shell's height
  let muS = s.y + dot(d.xz * t, sh) / rs;
  let dip = -sqrt(max(1.0 - (Rg / rs) * (Rg / rs), 0.0));
  var sunC = max(transAt(rs, max(muS, dip)), vec3f(${H.arch.map(f).join(', ')})) * smoothstep(dip - ${f(H.last[0])}, dip + ${f(H.last[1])}, muS) * (F.sky.x * ${f(H.sun)} * F.storm.y);
  // the photos' arc by the sun's sine at the shell: gold, orange, coral, rose (the model's clean air has no dust to draw it so)
  let hue = mix(mix(mix(${v3(H.hue.col[3])}, ${v3(H.hue.col[2])}, smoothstep(${f(H.hue.mu[3])}, ${f(H.hue.mu[2])}, muS)), ${v3(H.hue.col[1])}, smoothstep(${f(H.hue.mu[2])}, ${f(H.hue.mu[1])}, muS)), ${v3(H.hue.col[0])}, smoothstep(${f(H.hue.mu[1])}, ${f(H.hue.mu[0])}, muS));
  // away from the sun the lit sides a softer peach (awayTint, by awaySoft of the way round): the east's cells, never a saturated orange
  let toward = 0.5 + 0.5 * dot(hd, sh);
  sunC = mix(hue, vec3f(${H.awayTint.map(f).join(', ')}), ${f(H.awaySoft)} * (1.0 - toward)) * dot(sunC, vec3f(0.2126, 0.7152, 0.0722));
  // the light through the deck: the sun's share left on its way in (way) and by the point's own depth; a thick core takes none of the
  // sun (no dim orange: brown) and keeps the zenith's slate, a thin cell is lit through
  // toward the sun the eye sees a cell's shaded underside, lit at its sun-facing edge; away from it, the side the sun lights faces the
  // eye (the way's share there: rim.away): the east's cells glow through, never an orange outline round a dark core
  let gone = 1.0 - smoothstep(-0.03, 0.0, s.y);   // the sun gone from the lake: the afterglow lights the deck through, from the arch too
  let lit = smoothstep(${f(H.rim.floor)}, 1.0, exp(-${f(H.rim.k)} * mix(1.0, ${f(H.rim.after)}, gone * select(1.0, ${f(H.rim.afterMirror)}, pxK > 1.0)) * (way + ${f(H.thin[0])} * depth) * mix(${f(H.rim.away)}, 1.0, toward)));   // under rim.floor: the shade's blue, no dim orange
  // the sun's colour fades with its share into the shade (a dim gold reads brown): the deep parts take its light as a grey on the slate
  let warm = mix(vec3f(dot(sunC, vec3f(0.2126, 0.7152, 0.0722))) / max(sunC, vec3f(1e-4)), mix(vec3f(1.0), vec3f(${H.edgeWarm.map(f).join(', ')}), lit), sqrt(lit));
  // the sun's side of the sky the lit edges brightest; away from it they read softer (away: the share left at the sun's back)
  let fwd = (1.0 + ${f(H.fwd[0])} * pow(max(dot(d, s), 0.0), ${f(H.fwd[1])}) * lit) * mix(${f(H.away)}, 1.0, toward);
  // its body: the zenith's slate blue grey, darker into a thick core; the lit parts the sun's colour, not the sun's and the blue's (a salmon)
  let body = dot(LIGHT.sky.rgb, vec3f(0.2126, 0.7152, 0.0722)) * vec3f(${H.bodyTint.map(f).join(', ')}) * (${(H.body / Math.PI).toFixed(5)} * mix(1.0, ${f(H.coreDim)}, depth) * (1.0 + ${f(H.afterK)} * gone) * (1.0 - min(${f(H.bodyOut)} * lit, 1.0)));
  // a lit edge hides the sky behind it (its light, not the blue's: a gold rim, not a salmon one); it tapers with the density, no cut
  let cov = a + (1.0 - a) * min(${f(H.litCover)} * lit, 1.0) * smoothstep(0.0, 0.22, dn) * k * select(1.0, ${f(H.mirrorK)}, pxK > 1.0);
  return vec4f(acc.rgb * (1.0 - cov) + (sunC * warm * (pow(lit, ${f(H.litPow)}) * fwd * ${f(H.thin[1])}) + body) * cov, acc.a * (1.0 - cov));
}
// pxK: the footprint's gain over a pixel's (1 the sky draw; the water's mirror reads it blurred)
fn highDeck(d: vec3f, pxK: f32) -> vec4f {
  var o = vec4f(0.0, 0.0, 0.0, 1.0);
  if (highShare() <= 0.0 || d.y < -0.02) { return o; }
  o = highShell(d, ${f(H.cirrus.km)}, 1, ${f(H.cirrus.tau)}, pxK, o);
  return highShell(d, ${f(H.alto.km)}, 0, ${f(H.alto.tau)}, pxK, o);
}
// c, the sky along d, with the high deck over it
// the sky between the deck's cells as the photos' exposure for the lit clouds shows it: a deeper blue overhead (gap: its tint, by the
// view's sine over gap.mu), the evening's deck only
fn skyUnderHigh(d: vec3f, c: vec3f, pxK: f32) -> vec3f {
  let h = highDeck(d, pxK);
  let g = mix(vec3f(1.0), vec3f(${H.gap.tint.map(f).join(', ')}), highShare() * smoothstep(${f(H.gap.mu[0])}, ${f(H.gap.mu[1])}, d.y) * step(pxK, 1.0));   // the sky draw only: the lake's mirror keeps its own
  return c * g * h.a + h.rgb;
}`;
};

// the readers, appended to the sky-read group (render/sky.js SKY_READ binds 7, 8, 9 after the LUTs and the light record)
export const CLOUD_READ = (g = 1) => `${CLOUD_STRUCT}
@group(${g}) @binding(7) var<uniform> CL: CloudU;
@group(${g}) @binding(8) var tKey: texture_2d_array<f32>;
@group(${g}) @binding(9) var tKeyD: texture_2d_array<f32>;
// Intersect the sun ray with cloud base, including a backwards projection
// inside the slab. Interpolate the remaining light up to clear sky at the top.
fn cloudSunAt(point: vec3f, sun: vec3f) -> f32 {
  if (CL.j.z < 0.5 || point.y >= CL.b.z + CL.b.w) { return 1.0; }
  let delta = point.xz - CL.i.yz + sun.xz * ((CL.b.z - point.y) / max(sun.y, 0.1));
  let weight = (1.0 - smoothstep(6500.0, 9000.0, length(delta))) * smoothstep(0.11, 0.3, sun.y);
  if (weight <= 0.0) { return 1.0; }
  let dims = vec2f(textureDimensions(tKey, 1));
  let uv = (delta / ${THERMAL_CLOUDS.map.spanM}.0 + 0.5) * dims.y / dims;
  let tr = textureSampleLevel(tKey, sLin, uv, 0, 1.0);
  let height = clamp((point.y - CL.b.z) / CL.b.w, 0.0, 1.0) * 4.0;
  let layer = min(i32(height), 3);
  let next = vec4f(tr.yzw, 1.0);
  return mix(1.0, mix(tr[layer], next[layer], height - f32(layer)), weight);
}
// Broken cloud returns some blocked sunlight as diffuse light. Approximate
// that local fill on matte ground and trees. A clear column stays unchanged,
// and lake glints still use direct transmission alone.
fn cloudLandLight(point: vec3f, sun: vec3f) -> f32 {
  return mix(0.22, 1.0, cloudSunAt(point, sun));
}
// the key's direction mapping: u the azimuth, v = sqrt(elevation / 90°): the texels packed at the horizon. In air mode (CL.i.x 1) the
// key holds the full sphere, so a glider sees clouds level and below: v = 0.5 ± 0.5 sqrt(|elevation| / 90°), the horizon mid-key; the
// readers' guard d.y <= -2 CL.i.x is Sail's "nothing under the horizon" and never true in air mode (one compare, no branch: the
// Metal compiler failed on the glider's shader with the guard as a second condition)
fn cloudV(e: f32) -> f32 { let s = sqrt(max(e, 0.0) / (PI * 0.5)); let n = sqrt(max(-e, 0.0) / (PI * 0.5)); return select(s, 0.5 + 0.5 * (s - n), CL.i.x > 0.5); }
fn cloudUV(d: vec3f) -> vec2f { let e = asin(clamp(d.y, -1.0, 1.0)); return vec2f(atan2(d.z, d.x) / (2.0 * PI) + 0.5, cloudV(e)); }
// the cloud along d from the eye: rgb its light (premultiplied, HDR scale), a its transmittance; the two keys cross-faded
// (the speed pass: the cross-fade is made once a frame into the key's layer ${KEY_LAYERS}, render/clouds.js BLEND_WGSL)
// the objects bar: a Catmull-Rom cubic over the key (nine bilinear taps, the standard fast form: M. Pettineo's) in place of one
// bilinear tap: a near cloud low over the water, its key texels ten screen pixels wide at 4K, read as pixel blocks and diamonds;
// the cubic is smooth across them and keeps the edges' sharpness. In air mode the cubic B-spline in the same nine taps: a far
// cumulus over the horizon is a few key texels, each one opaque or clear (a point of the cloud per texel), and through a film's long
// lens (a texel 7-10 px) Catmull-Rom, which passes through every texel, drew its outline as rounded squares; the B-spline does not
fn cloudAt(d: vec3f) -> vec4f {
  if (CL.a.w < 0.5 || d.y <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let sz = vec2f(textureDimensions(tKey));
  let sp = cloudUV(d) * sz; let tp = floor(sp - 0.5) + 0.5; let f = sp - tp;
  let cr = CL.i.x < 0.5;   // Sail: Catmull-Rom; air mode: the cubic B-spline
  let g = 1.0 - f;
  let w0 = select(g * g * g / 6.0, f * (-0.5 + f * (1.0 - 0.5 * f)), cr); let w1 = select((4.0 + f * f * (-6.0 + 3.0 * f)) / 6.0, 1.0 + f * f * (-2.5 + 1.5 * f), cr);
  let w2 = select((1.0 + f * (3.0 + f * (3.0 - 3.0 * f))) / 6.0, f * (0.5 + f * (2.0 - 1.5 * f)), cr); let w3 = select(f * f * f / 6.0, f * f * (-0.5 + 0.5 * f), cr);
  let w12 = w1 + w2; let o12 = w2 / w12;
  let t0 = (tp - 1.0) / sz; let t3 = (tp + 2.0) / sz; let t12 = (tp + o12) / sz;
  var r = vec4f(0.0);
  r += textureSampleLevel(tKey, sView, vec2f(t0.x, t0.y), ${KEY_LAYERS}, 0.0) * w0.x * w0.y;
  r += textureSampleLevel(tKey, sView, vec2f(t12.x, t0.y), ${KEY_LAYERS}, 0.0) * w12.x * w0.y;
  r += textureSampleLevel(tKey, sView, vec2f(t3.x, t0.y), ${KEY_LAYERS}, 0.0) * w3.x * w0.y;
  r += textureSampleLevel(tKey, sView, vec2f(t0.x, t12.y), ${KEY_LAYERS}, 0.0) * w0.x * w12.y;
  r += textureSampleLevel(tKey, sView, vec2f(t12.x, t12.y), ${KEY_LAYERS}, 0.0) * w12.x * w12.y;
  r += textureSampleLevel(tKey, sView, vec2f(t3.x, t12.y), ${KEY_LAYERS}, 0.0) * w3.x * w12.y;
  r += textureSampleLevel(tKey, sView, vec2f(t0.x, t3.y), ${KEY_LAYERS}, 0.0) * w0.x * w3.y;
  r += textureSampleLevel(tKey, sView, vec2f(t12.x, t3.y), ${KEY_LAYERS}, 0.0) * w12.x * w3.y;
  r += textureSampleLevel(tKey, sView, vec2f(t3.x, t3.y), ${KEY_LAYERS}, 0.0) * w3.x * w3.y;
  return vec4f(max(r.rgb, vec3f(0.0)), clamp(r.a, 0.0, 1.0));   // the cubic's small overshoot clamped
}
// the same, blurred: the blended layer's mip chain at level lod (the storm's soft overcast, render/sky.js STORM_OVERCAST)
fn cloudAtLod(d: vec3f, lod: f32) -> vec4f {
  if (CL.a.w < 0.5 || d.y <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureSampleLevel(tKey, sView, cloudUV(d), ${KEY_LAYERS}, lod);
}
// the same at azimuth u (0–1, cloudUV's) and elevation e (rad): no direction's trig (the water mirror's taps share u)
fn cloudAtUE(u: f32, e: f32) -> vec4f {
  if (CL.a.w < 0.5 || e <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureSampleLevel(tKey, sView, vec2f(u, cloudV(e)), ${KEY_LAYERS}, 0.0);
}
// the same filtered over a footprint of the key (fix(v2) the far water's shimmer: the blended layer's mip chain,
// render/clouds.js KEY_MIP_WGSL): g.x the azimuth's span, g.y the elevation's (key uv units); the view sampler's
// anisotropy (KEY_ANISO : 1, render/sky.js) keeps the azimuth sharper than the elevation (water-aa.js cloudTapGrad, in the upper
// half's mapping: air mode's full-sphere key halves the elevation's span)
fn cloudAtUEGrad(u: f32, e: f32, g: vec2f) -> vec4f {
  if (CL.a.w < 0.5 || e <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureSampleGrad(tKey, sView, vec2f(u, cloudV(e)), ${KEY_LAYERS}, vec2f(g.x, 0.0), vec2f(0.0, g.y * (1.0 - 0.5 * CL.i.x)));
}
// the cloud's mean distance along d, km (1000 where there is none): a surface farther than it stands behind the cloud
fn cloudDistKm(d: vec3f) -> f32 {
  if (CL.a.w < 0.5 || d.y <= -2.0 * CL.i.x) { return 1000.0; }
  // the objects bar: bilinear over the four nearest texels (one nearest texel stepped the cloud's edge across a far ridge in
  // key-texel stairs); each tap's distance capped at 60 km so an empty texel (1000) does not drag a near edge out to the horizon
  let sz = vec2i(textureDimensions(tKeyD)); let t = cloudUV(d) * vec2f(sz) - 0.5; let i = vec2i(floor(t)); let f = t - floor(t);
  let L = i32(CL.a.x); let mx = sz - 1;
  let a = min(textureLoad(tKeyD, clamp(i, vec2i(0), mx), L, 0).r, 60.0); let b = min(textureLoad(tKeyD, clamp(i + vec2i(1, 0), vec2i(0), mx), L, 0).r, 60.0);
  let c = min(textureLoad(tKeyD, clamp(i + vec2i(0, 1), vec2i(0), mx), L, 0).r, 60.0); let e = min(textureLoad(tKeyD, clamp(i + vec2i(1, 1), vec2i(0), mx), L, 0).r, 60.0);
  let v = mix(mix(a, b, f.x), mix(c, e, f.x), f.y);
  return select(v, 1000.0, v >= 59.9);
}
${HIGH_DECK_WGSL()}
// the sky along d with its clouds over it (the sky draw, the water's mirror)
fn skyWithClouds(d: vec3f) -> vec3f { let k = cloudAt(d); return skyRadiance(d) * k.a + k.rgb; }`;

