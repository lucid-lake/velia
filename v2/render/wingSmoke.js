// The wingtip smoke (G while you fly, or the craft menu's Wingtip smoke row; off until the player turns it on): from each wingtip of the
// flown craft (the paraglider's two canopy tips) a thin, near-black thread, as an air show's smoke cartridges lay it. The trail lies
// in the air the wing flew through: each point drifts with the wind it was laid in (the air's mean wind and a share of its gust), sinks a
// little with the tip vortex, curls as it ages (layered smooth noise along the trail: straight from the tip, then fine, dense, uneven
// crinkles that grow over 1 to 12 s, cells 0.3 to 3.5 m and a reach of 5 to 13 cm each, plus a jagged wobble sized in screen pixels (smokeScreen) and a ragged edge (smokeRag) so the
// character survives chase and far range, the two finest with straight sides and corners, the fine ones first, no
// large meander; the longest cells shared by both tips), puffs and breaks up along its length (its width in cells down to 0.35 m, its
// density and its edge's ragged width in cells of 0.13 and 1.1 m, the finest dropped where they fall under a pixel), thickens to about
// four times its birth width and fades out 22 to 38 s after it was laid; near the ring's capacity its oldest points fade so a
// fast craft's trail never ends in a hard cut. Lit by the sky and a dimmed sun whose forward scattering is capped, its light and the
// haze in front of it both greyed to a neutral, so a backlit or golden trail stays dark grey, never orange or tan; the land's
// share of the aerial perspective (as the ground behind it). Drawn as a soft line: an opaque, near-black core of at most maxPx a side at
// any depth and a feathered edge that alone the grain and the rag thin, so it reads dark over the forest and against a bright sky; the stretch nearest the eye keeps most of its alpha (smokeNear)
// and its width capped, so a chase camera sees a dark thread, never a band; far off, thinner than its floor, it fades by a low power of the share it covers, so a distant thread
// stays a faint dark line. Its blend leaves the share of the frame it does not cover in the frame's alpha, and the sun's rays (render/sunRays.js)
// add their light scaled by that alpha: the rays are drawn after the scene from its depth, which the smoke does not write, so
// without it the haze behind a backlit thread was lit over it (a solid black thread read 0.75 of the sky).
// ONE pipeline ('glider-smoke', in the glider's group) and one instanced draw of every segment of both tips' ribbons, each segment
// drawn as SMOKE.sub pieces so the curls are round; the points live in a GPU ring (SMOKE.slots a tip), each written once as it is laid
// (one small writeBuffer), and every motion above is computed in the vertex shader from the point's age, so the CPU steps no particle.
// Nothing is recorded once the last trail has faded.
//   wingTips(pose, out) → out   pure: the two tips' world points [lx, ly, lz, rx, ry, rz] for a drawn pose (render/glider.js update's)
//   smokeWidth(age) → m, smokePuff(s, k) → { w, a }, smokeLit(sky, sun, mu) → [r, g, b], smokeKink(s, age, k) → [across, up] m, smokeScreen(s, age, k, mpp, k720) → [across, up] m, smokeRag(s, k, mpp, k720) → { a, edge },
//   smokeInk(s0, s1, age, k) → 0..1, smokeGrain(s, k, fine) → { a, edge }, smokeFine(px) → 0..1, smokePx(w, depth, fy, resY) → { half, wide, alpha }, smokeNear(dist) → 0..1,
//   smokeSeen(lit, T, inS) → [r, g, b]
//                        the shader's twins (the tests hold them): the trail's width at an age (s); the width and alpha factors of its
//                        puffs at s m along tip k's trail; its lit colour before the air (sky: LIGHT.sky.rgb, sun: the sun's light
//                        there, mu: the cosine between the view and the sun); the wobble's offset at s m along tip k's trail (smokeScreen: the one sized on the screen, a pixel mpp m across there); the alpha
//                        a piece of it keeps as the wobble stretches it; its drawn core half width and its whole half width (the
//                        feather too) in pixels at a view depth (fy: the projection's y scale) and the alpha its floor leaves; the
//                        share of its alpha kept at dist m from the eye; its colour through the air; the density and edge factors of its grain; the share
//                        of the finest grain kept
//   const S = createWingSmoke({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat })
//   S.update(now, lay)   each frame: now the flight's clock (s); lay { tips, s, dir, drift } while it smokes, else null: tips the
//                        wingTips points, s the distance flown through the air (m), dir the trail's axis [x, z] (unit, the way the
//                        wing flies through the air), drift the wind the new point drifts with [x, z] (m/s)
//   S.draw(pass, c)      scene.clear, frame bind group 0 already set     S.free()   air mode left: the ring given back      S.stats
import { ATMO_WGSL, SKY_READ, AP_READ, LAND_LOOK } from './sky.js';
import { poseRows } from '../sim/kayak-clip.js';
import { canopyRows, SAIL_FLEX, FLEX } from './glider.js';
import { HANG, leZ as hangLe, chordAt as hangChord } from './gliderMesh.js';
import { canopyTop } from './paraMesh.js';
import { wingAt } from './sailplaneMesh.js';

const BUF = globalThis.GPUBufferUsage ?? { COPY_DST: 8, UNIFORM: 64, STORAGE: 128 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
// slots: points a tip in the ring; spacingM: a point each spacingM flown through the air, perFrame at most in one frame; sub: the pieces
// each segment is drawn in (the curls evaluated along it); breakM: a jump this far (a relaunch, a retry) starts a new trail; lifeS: its
// fade's end, varying along the trail over lifeM; w: the width (m) from w[0] to w[1] with time constant wS, its alpha falling as (w[0] / w)
// to the power spread as it widens; alpha: the core's opacity (opaque: the puffs thin it, the grain and the rag its feather);
// tail: the oldest share of the ring that fades out; curl: the layered smooth noise the trail wobbles with (each layer's
// cells lambda m apart along the trail, its reach m, grown over s seconds; the layers from sharedM up are the same for both tips, the
// finer ones each tip's own, their strength varying along the trail over patchM); screen: a jagged wobble sized on the screen, so it survives
// distance: cells lambda m long (straight sides and corners), each at most px pixels (at 720 lines) of reach and at most slope of its cell's length, kept only while its cell is between showPx[0] and
// showPx[1] pixels long and again hidden from hidePx[0] to hidePx[1] (finer is sub-pixel, coarser a meander), grown over s seconds; puff: the density
// along the trail (two layers lambda m apart, weights k), the width from w[0] to w[1] times and the alpha from a[0] to a[1] times as it
// thins and puffs; sink: the vortex's
// descent (m/s, decaying over tauS); gust: the share of the air's gust a point keeps; albedo (linear): the smoke's near-black neutral grey; g:
// its forward scattering, the phase capped at hgMax; sun0 + sunK × phase: the sun's share; nearM: the trail fades in
// between these two distances from the eye; minPx, maxPx: its core's half width floor (its alpha
// falls under it, as the share it covers to the power thinPow) and ceiling in pixels at 720 lines, so the near end by a chase camera
// stays a line, never a band, and a far thread a faint dark line; featherPx: the soft edge beyond the core, flat × the core the share of it that is
// full; grain: the density (lambda m cells, weights k, alpha a[0] to a[1] times) and the core's width (edge[0] to edge[1] times) breaking up
// along the trail, rag: the edge's ragged width (edge) and the density (a) varying by that share in cells of px pixels, whatever the range;
// finepx the on-screen size (px) of its finest cell between which that layer fades in; nearMin: the share of its alpha kept at the eye; jagged: the finest curl
// layers with straight sides; inkMin: the least share of
// its alpha a piece keeps as its curls stretch it (smokeInk); air: the share of the aerial perspective it takes (the land's)
export const SMOKE = Object.freeze({ slots: 3072, spacingM: 0.5, perFrame: 64, sub: 4, breakM: 30, lifeS: Object.freeze([22, 38]), lifeM: 70,
  w: Object.freeze([0.08, 0.3]), wS: 10, spread: 0.2, alpha: 1, tail: 0.2,
  curl: Object.freeze({ lambda: Object.freeze([0.3, 0.5, 0.8, 1.5, 3.5]), m: Object.freeze([0.05, 0.08, 0.12, 0.13, 0.08]),
    s: Object.freeze([1, 2, 4, 7, 12]), sharedM: 3, patchM: 23, jagged: 2 }),
  screen: Object.freeze({ lambda: Object.freeze([0.3, 0.6, 1.2, 2.4, 4.8, 9.6]), px: 5, slope: 0.7, showPx: Object.freeze([1.5, 3]), hidePx: Object.freeze([24, 48]), s: 0.25 }),
  rag: Object.freeze({ px: 3, edge: 0.3, a: 0.15 }),
  grain: Object.freeze({ lambda: Object.freeze([0.13, 1.1]), k: Object.freeze([0.6, 0.4]), a: Object.freeze([0.8, 1]), edge: Object.freeze([0.75, 1]) }),
  puff: Object.freeze({ lambda: Object.freeze([0.35, 1.1, 3.7]), k: Object.freeze([0.35, 0.4, 0.25]), w: Object.freeze([0.8, 1.25]), a: Object.freeze([0.92, 1]) }),
  sink: Object.freeze({ ms: 0.45, tauS: 9 }), gust: 0.3,
  albedo: Object.freeze([0.008, 0.008, 0.008]), g: 0.35, hgMax: 0.1, sun0: 0.015, sunK: 0.25, nearM: Object.freeze([3, 10]), nearMin: 0.85,
  minPx: 1.6, maxPx: 2.5, thinPow: 0.12, inkMin: 0.6, featherPx: 1.4, flat: 0.8, finepx: Object.freeze([0.8, 2.5]), air: LAND_LOOK.hazeK });
const REC = 4;   // vec4s a slot: (left point, t0), (left drift x z, s, dir angle + break), the same for the right
const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));

// each craft's right tip in its wing frame (x out, y up, z aft): the hang glider's tip at its mid chord, the paraglider's canopy tip on
// its top skin at 60 % of the chord, the sailplane's tip at its mid chord; the left tip is the mirror
const TIP = Object.freeze({
  hang: Object.freeze([HANG.spanM / 2, HANG.keelY - (HANG.spanM / 2) * Math.tan((HANG.anhedralDeg * Math.PI) / 180), hangLe(1) + 0.5 * hangChord(1)]),
  para: Object.freeze(canopyTop(1, 0.6)),
  sailplane: Object.freeze(wingAt(0.99, 0.5, true)),
});
const rows = new Float32Array(12), canopy = new Float32Array(12);
export function wingTips(pose, out = new Float64Array(6)) {
  const id = TIP[pose.craft] ? pose.craft : 'hang', t = TIP[id], load = (pose.n ?? 1) - 1;
  // the tips rise with the load as the drawn wing does (render/glider.js FLEX.rise, SAIL_FLEX); the canopy swings about its carabiners
  const rise = id === 'sailplane' ? SAIL_FLEX * load : id === 'hang' ? FLEX.rise * load : 0;
  poseRows({ x: pose.x, y: pose.y, z: pose.z, yaw: -pose.heading, pitch: pose.pitch, roll: -pose.bank }, rows);
  if (id === 'para') canopyRows(pose.swing, canopy);
  for (let k = 0; k < 2; k++) {
    let p = [k ? t[0] : -t[0], t[1] + rise, t[2]];
    if (id === 'para') p = [0, 1, 2].map((r) => canopy[r * 4] * p[0] + canopy[r * 4 + 1] * p[1] + canopy[r * 4 + 2] * p[2] + canopy[r * 4 + 3]);
    for (let r = 0; r < 3; r++) out[k * 3 + r] = rows[r * 4] * p[0] + rows[r * 4 + 1] * p[1] + rows[r * 4 + 2] * p[2] + rows[r * 4 + 3];
  }
  return out;
}

// the trail's width (m) at an age (s): the shader's o.w
export const smokeWidth = (age, S = SMOKE) => S.w[0] + (S.w[1] - S.w[0]) * (1 - Math.exp(-age / S.wS));
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// a colour greyed to its luminance
const greyed = (c) => { const l = lumOf(c); return [l, l, l]; };
// its lit colour before the aerial perspective: the shader's lit
export function smokeLit(sky, sun, mu, S = SMOKE) {
  const hg = Math.min((1 - S.g * S.g) / Math.pow(1 + S.g * S.g - 2 * S.g * mu, 1.5) / (4 * Math.PI), S.hgMax), k = S.sun0 + S.sunK * hg;
  return greyed([0, 1, 2].map((c) => sky[c] / Math.PI + sun[c] * k)).map((v, c) => S.albedo[c] * v);
}

// value noise (about −1 … 1) on hashed integer cells, a Catmull-Rom curve through them (its slope continuous, so it curls without a
// corner or a flat step): the shader's hash1 and curl1
function hash1(i) {
  let v = (Math.imul(i | 0, 747796405) + 2891336453) >>> 0;
  v = Math.imul(((v >>> ((v >>> 28) + 4)) ^ v) >>> 0, 277803737) >>> 0; v = ((v >>> 22) ^ v) >>> 0;
  return v * (2 / 4294967295) - 1;
}
function curl1(x) {
  const i = Math.floor(x), t = x - i, p0 = hash1(i - 1), p1 = hash1(i), p2 = hash1(i + 1), p3 = hash1(i + 2);
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}
// value noise on the same cells joined by straight lines (corners at the cells' ends: the jagged fine wobble): the shader's lin1
const lin1 = (x) => { const i = Math.floor(x), t = x - i; return hash1(i) + (hash1(i + 1) - hash1(i)) * t; };
// the wobble's offset (across, up; m) at s m along tip k's trail at an age (s): the shader's kink
export function smokeKink(s, age, k, S = SMOKE) {
  const C = S.curl, tip = 131 * k, patchy = 0.65 + 0.35 * curl1(s / C.patchM + tip + 5), o = [0, 0];
  C.lambda.forEach((l, i) => {
    const own = l < C.sharedM, seed = (own ? tip : 0) + 17 * i, g = C.m[i] * (1 - Math.exp(-age / C.s[i])) * (own ? patchy : 1);
    const n = i < C.jagged ? lin1 : curl1;
    o[0] += n(s / l + seed) * g; o[1] += n(s / l + seed + 61) * g;
  });
  return o;
}
// the screen-sized wobble's offset (across, up; m) at s m along tip k's trail at an age (s), where a pixel is mpp m across at that depth
// (k720: the lines over 720, at least 1): each octave's reach is a fixed count of pixels, so it reads the same at any range, and it is kept only
// while its cells are a few to a few tens of pixels long: the shader's screenKink
export function smokeScreen(s, age, k, mpp, k720 = 1, S = SMOKE) {
  const C = S.screen, tip = 131 * k, o = [0, 0], grow = 1 - Math.exp(-age / C.s);
  C.lambda.forEach((l, i) => {
    const c = l / (mpp * k720), w = smooth(C.showPx[0], C.showPx[1], c) * (1 - smooth(C.hidePx[0], C.hidePx[1], c));
    if (w <= 0) return;
    const seed = tip + 23 * i + 200, g = w * Math.min(C.px, C.slope * c) * k720 * mpp * grow;
    o[0] += lin1(s / l + seed) * g; o[1] += lin1(s / l + seed + 61) * g;
  });
  return o;
}
// the puffs at s m along tip k's trail: the factors on its width and its alpha (denser where wider): the shader's puff
export function smokePuff(s, k, S = SMOKE) {
  const P = S.puff, n = P.lambda.reduce((a, l, i) => a + P.k[i] * curl1(s / l + 131 * k + 37 + 11 * i), 0);
  const d = Math.min(Math.max(0.5 + 0.5 * n, 0), 1);
  return { w: P.w[0] + (P.w[1] - P.w[0]) * d, a: P.a[0] + (P.a[1] - P.a[0]) * d };
}
// the ragged edge at s m along tip k's trail, its cells about rag.px pixels long wherever the eye is (two neighbouring octaves of straight-sided
// noise blended by where the cell's size falls between them, so it never pops): the factors on the core's width and on the alpha, each from 1 down to 1 less its share, so the edge never passes the quad; the shader's rag
export function smokeRag(s, k, mpp, k720 = 1, S = SMOKE) {
  const R = S.rag, lv = Math.log2(Math.max(R.px * k720 * mpp, 0.05)), fl = Math.floor(lv), t = lv - fl, seed = 131 * k + 311;
  const n = lin1(s / 2 ** fl + seed) * (1 - t) + lin1(s / 2 ** (fl + 1) + seed + 7) * t;
  return { a: 1 - R.a * (0.5 - 0.5 * n), edge: 1 - R.edge * (0.5 - 0.5 * n) };
}
// the share of the finest grain kept when its cells are px pixels long on screen (sub-pixel cells would only alias into dots): the shader's fine
export const smokeFine = (px, S = SMOKE) => smooth(S.finepx[0], S.finepx[1], px);
// the grain at s m along tip k's trail: the factors on its alpha (its density breaking up in fine and coarse cells, the finest by
// `fine`) and on the core's width (its edge ragged): the shader's grain
export function smokeGrain(s, k, fine = 1, S = SMOKE) {
  const G = S.grain, n = G.lambda.reduce((a, l, i) => a + G.k[i] * (i ? 1 : fine) * curl1(s / l + 131 * k + 71 + 13 * i), 0), d = Math.min(Math.max(0.5 + 0.5 * n, 0), 1);
  return { a: G.a[0] + (G.a[1] - G.a[0]) * d, edge: G.edge[0] + (G.edge[1] - G.edge[0]) * d };
}
// the share of its alpha a piece of the trail from s0 to s1 m keeps at an age: the smoke laid along it spread over its wobbled length
// (the shader's ink), so a tight wobble thins instead of stacking into a dark bead
export function smokeInk(s0, s1, age, k, S = SMOKE) {
  const a = smokeKink(s0, age, k, S), b = smokeKink(s1, age, k, S), d = Math.abs(s1 - s0);
  return Math.min(Math.max(d / Math.max(Math.hypot(d, b[0] - a[0], b[1] - a[1]), 1e-4), S.inkMin), 1);
}
// the drawn core half width (px) of a trail w m wide at a view depth, its whole half width with the feather, and the alpha its floor
// leaves: the shader's core, wide and alpha
export function smokePx(w, depth, fy, resY, S = SMOKE) {
  const px = (0.5 * w * (resY / 2) * fy) / Math.max(depth, 1e-3), k = Math.max(1, resY / 720), half = Math.min(Math.max(px, S.minPx * k), S.maxPx * k);
  return { half, wide: half + S.featherPx * k, alpha: Math.min(px / (S.minPx * k), 1) ** S.thinPow };
}
// the share of its alpha the trail keeps dist m from the eye: the shader's near
export const smokeNear = (dist, S = SMOKE) => { const t = Math.min(Math.max((dist - S.nearM[0]) / (S.nearM[1] - S.nearM[0]), 0), 1); return S.nearMin + (1 - S.nearMin) * t * t * (3 - 2 * t); };
// its colour through the air (T: the air's transmittance to it, inS: the air's in-scatter there, both greyed as its own light): the
// shader's last line
export const smokeSeen = (lit, T, inS, S = SMOKE) => { const t = lumOf(T), g = lumOf(inS); return lit.map((v) => v * (1 + (t - 1) * S.air) + g * S.air); };

const CURL = SMOKE.curl, SCREEN = SMOKE.screen, RAG = SMOKE.rag, PUFF = SMOKE.puff, GRAIN = SMOKE.grain;
export const SMOKE_WGSL = (fs) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
@group(2) @binding(0) var<storage, read> P: array<vec4f>;
// now, the newest slot, the slots a tip, 1 while it smokes; the two tips now (xyz)
struct SmokeU { now: vec4f, tipL: vec4f, tipR: vec4f }
@group(2) @binding(1) var<uniform> U: SmokeU;
struct SV { @builtin(position) pos: vec4f, @location(0) across: f32, @location(1) alpha: f32, @location(2) world: vec3f, @location(3) core: f32, @location(4) sk: vec2f }
// a point as it hangs now, before its curls: where the drift and the sink took it, how far along the air (s) and how old, its width
// by age, its alpha by its life and its place in the ring, the trail's axis angle
struct Pt { p: vec3f, s: f32, age: f32, w: f32, a: f32, t0: f32, ang: f32, cut: bool }
fn sunPerp() -> vec3f { let rC = Rg + F.sky.z; let s = normalize(F.sun.xyz); return F.sky.x * transAt(rC, s.y) * step(0.0, raySphere(vec3f(0.0, rC, 0.0), s, Rg) * -1.0) * F.storm.y; }
// value noise along the trail (about −1 … 1): hashed integer cells, so the curls never repeat; a Catmull-Rom curve through them, its
// slope continuous, so every bend is round
fn hash1(i: f32) -> f32 {
  var v = bitcast<u32>(i32(i)) * 747796405u + 2891336453u;
  v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u; v = (v >> 22u) ^ v;
  return f32(v) * ${f(2 / 4294967295)} - 1.0;
}
fn lin1(x: f32) -> f32 { let i = floor(x); return mix(hash1(i), hash1(i + 1.0), x - i); }
fn curl1(x: f32) -> f32 {
  let i = floor(x); let t = x - i;
  let p0 = hash1(i - 1.0); let p1 = hash1(i); let p2 = hash1(i + 1.0); let p3 = hash1(i + 2.0);
  return p1 + 0.5 * t * (p2 - p0 + t * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 + t * (3.0 * (p1 - p2) + p3 - p0)));
}
// the wobble (across, up; m) at s m along tip k's trail at an age: layers of noise, the fine ones grown first and coming and going in
// patches, each tip's own; the longest cells the same for both tips
fn kinkAt(s: f32, age: f32, k: u32) -> vec2f {
  let tip = 131.0 * f32(k);
  let patchy = 0.65 + 0.35 * curl1(s / ${f(CURL.patchM)} + tip + 5.0);
  var o = vec2f(0.0);
${CURL.lambda.map((l, i) => {
    const own = l < CURL.sharedM, seed = own ? `tip + ${f(17 * i)}` : f(17 * i);
    const n = i < CURL.jagged ? 'lin1' : 'curl1';
    return `  o += vec2f(${n}(s / ${f(l)} + ${seed}), ${n}(s / ${f(l)} + ${seed} + 61.0)) * ${f(CURL.m[i])}`
      + ` * (1.0 - exp(-age / ${f(CURL.s[i])}))${own ? ' * patchy' : ''};`;
  }).join('\n')}
  return o;
}
// the screen-sized wobble (across, up; m) at s m along tip k's trail, a pixel being mpp m across there (k720: the lines over 720)
fn screenKink(s: f32, age: f32, k: u32, mpp: f32, k720: f32) -> vec2f {
  let tip = 131.0 * f32(k); let grow = 1.0 - exp(-age / ${f(SCREEN.s)});
  var o = vec2f(0.0);
${SCREEN.lambda.map((l, i) => `  { let c = ${f(l)} / (mpp * k720); let w = smoothstep(${f(SCREEN.showPx[0])}, ${f(SCREEN.showPx[1])}, c) * (1.0 - smoothstep(${f(SCREEN.hidePx[0])}, ${f(SCREEN.hidePx[1])}, c));
    if (w > 0.0) { let q = s / ${f(l)} + tip + ${f(23 * i + 200)}; o += vec2f(lin1(q), lin1(q + 61.0)) * (w * min(${f(SCREEN.px)}, ${f(SCREEN.slope)} * c) * k720 * mpp * grow); } }`).join('\n')}
  return o;
}
// the puffs at s m along tip k's trail: (width, alpha) factors, denser where wider
fn puff(s: f32, k: u32) -> vec2f {
  let tip = 131.0 * f32(k);
  let n = ${PUFF.lambda.map((l, i) => `${f(PUFF.k[i])} * curl1(s / ${f(l)} + tip + ${f(37 + 11 * i)})`).join(' + ')};
  let d = clamp(0.5 + 0.5 * n, 0.0, 1.0);
  return vec2f(${f(PUFF.w[0])} + ${f(PUFF.w[1] - PUFF.w[0])} * d, ${f(PUFF.a[0])} + ${f(PUFF.a[1] - PUFF.a[0])} * d);
}
// the grain at s m along tip k's trail: (alpha, core width) factors, the density broken up and the edge ragged
fn grain(s: f32, k: f32, fine: f32) -> vec2f {
  let n = ${GRAIN.lambda.map((l, i) => `${f(GRAIN.k[i])} * ${i ? '' : 'fine * '}curl1(s / ${f(l)} + 131.0 * k + ${f(71 + 13 * i)})`).join(' + ')};
  let d = clamp(0.5 + 0.5 * n, 0.0, 1.0);
  return vec2f(${f(GRAIN.a[0])} + ${f(GRAIN.a[1] - GRAIN.a[0])} * d, ${f(GRAIN.edge[0])} + ${f(GRAIN.edge[1] - GRAIN.edge[0])} * d);
}
// the ragged edge (alpha, core width) factors at s m along tip k's trail, a pixel being mpp m across
fn rag(s: f32, k: f32, mpp: f32, k720: f32) -> vec2f {
  let lv = log2(max(${f(RAG.px)} * k720 * mpp, 0.05)); let fl = floor(lv); let t = lv - fl; let seed = 131.0 * k + 311.0;
  let n = lin1(s / exp2(fl) + seed) * (1.0 - t) + lin1(s / exp2(fl + 1.0) + seed + 7.0) * t;
  return vec2f(1.0 - ${f(RAG.a)} * (0.5 - 0.5 * n), 1.0 - ${f(RAG.edge)} * (0.5 - 0.5 * n));
}
// a point of tip k (0 left, 1 right) in slot j as it hangs now, before its curls
fn pointAt(k: u32, j: u32) -> Pt {
  var o: Pt;
  let A = P[${REC}u * j + 2u * k]; let B = P[${REC}u * j + 2u * k + 1u];
  o.t0 = A.w; o.cut = B.w > 5.0;
  o.age = max(U.now.x - A.w, 0.0); o.s = B.z; o.ang = B.w - select(0.0, 10.0, o.cut);
  let tau = ${f(SMOKE.sink.tauS)};
  o.p = A.xyz + vec3f(B.x, 0.0, B.y) * o.age - vec3f(0.0, ${f(SMOKE.sink.ms)} * tau * (1.0 - exp(-o.age / tau)), 0.0);
  o.w = ${f(SMOKE.w[0])} + ${f(SMOKE.w[1] - SMOKE.w[0])} * (1.0 - exp(-o.age / ${f(SMOKE.wS)}));
  // fading out toward its life's end (varying along the trail), thinner as it widens; the ring's oldest share fades out by its place
  // behind the newest, so a trail the ring cannot hold ends softly
  let tip = 131.0 * f32(k);
  let life = ${f(SMOKE.lifeS[0])} + ${f(SMOKE.lifeS[1] - SMOKE.lifeS[0])} * (0.5 + 0.5 * curl1(o.s / ${f(SMOKE.lifeM)} + tip));
  let n = u32(U.now.z);
  let back = f32((u32(U.now.y) + n - j) % n) / f32(n);
  o.a = ${f(SMOKE.alpha)} * pow(${f(SMOKE.w[0])} / o.w, ${f(SMOKE.spread)}) * (1.0 - smoothstep(0.55 * life, life, o.age)) * (1.0 - smoothstep(${f(1 - SMOKE.tail)}, 1.0, back)) * step(1e-3, A.w);
  return o;
}
fn lensY() -> f32 { return length(vec3f(F.viewProj[0][1], F.viewProj[1][1], F.viewProj[2][1])); }
// the trail's place a share f of the way from point a to point b, wobbled in metres
fn placed(a: Pt, b: Pt, f: f32, k: u32) -> vec3f {
  let ax = vec3f(cos(a.ang), 0.0, sin(a.ang)); let e1 = vec3f(-ax.z, 0.0, ax.x);
  let c = kinkAt(mix(a.s, b.s, f), mix(a.age, b.age, f), k);
  return mix(a.p, b.p, f) + e1 * c.x + vec3f(0.0, c.y, 0.0);
}
// the same place with the screen-sized wobble added, its pixel's size taken at that depth
fn lensed(p: vec3f, a: Pt, b: Pt, f: f32, k: u32) -> vec3f {
  let ax = vec3f(cos(a.ang), 0.0, sin(a.ang)); let e1 = vec3f(-ax.z, 0.0, ax.x);
  let mpp = distance(p, F.cam.xyz) / (0.5 * F.res.y * lensY());
  let c = screenKink(mix(a.s, b.s, f), mix(a.age, b.age, f), k, mpp, max(1.0, F.res.y / 720.0));
  return p + e1 * c.x + vec3f(0.0, c.y, 0.0);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SV {
  var o: SV;
  let n = u32(U.now.z); let k = ii / n; let j = ii % n; let head = u32(U.now.y);
  let a = pointAt(k, j);
  var b: Pt;
  if (j == head) {   // the newest point joins the tip itself while it smokes
    b.p = select(U.tipL.xyz, U.tipR.xyz, k == 1u); b.w = ${f(SMOKE.w[0])}; b.a = ${f(SMOKE.alpha)}; b.t0 = U.now.x; b.cut = U.now.w < 0.5;
    b.age = 0.0; b.s = a.s + distance(a.p, b.p); b.ang = a.ang;
  } else { b = pointAt(k, (j + 1u) % n); }
  if (b.cut || a.t0 <= 0.0 || b.t0 <= a.t0 || a.a + b.a <= 0.0) { o.pos = vec4f(0.0, 0.0, -2.0, 1.0); return o; }
  // this vertex's piece of the segment: from f0 to f1 of the way from a to b
  let q = vi / 6u; let f0 = f32(q) / ${f(SMOKE.sub)}; let f1 = f32(q + 1u) / ${f(SMOKE.sub)};
  let w0 = placed(a, b, f0, k); let w1 = placed(a, b, f1, k);
  // the smoke laid along this piece spread over its wobbled length (the metres' wobble: the screen-sized one is a few pixels, never a stretch)
  let ink = clamp(distance(a.p, b.p) / ${f(SMOKE.sub)} / max(distance(w0, w1), 1e-4), ${f(SMOKE.inkMin)}, 1.0);
  let p0 = lensed(w0, a, b, f0, k); let p1 = lensed(w1, a, b, f1, k);
  var A = F.viewProj * vec4f(p0, 1.0); var B = F.viewProj * vec4f(p1, 1.0);
  let eps = 0.05;   // the near clip in w (reversed z: w is the view depth)
  if (A.w < eps && B.w < eps) { o.pos = vec4f(0.0, 0.0, -2.0, 1.0); return o; }
  var pa = p0; var pb = p1;
  if (A.w < eps) { let t = (eps - A.w) / (B.w - A.w); A = mix(A, B, t); pa = mix(p0, p1, t); }
  if (B.w < eps) { let t = (eps - B.w) / (A.w - B.w); B = mix(B, A, t); pb = mix(p1, p0, t); }
  let half = F.res.xy * 0.5;
  var d = B.xy / B.w * half - A.xy / A.w * half; let dl = length(d); d = select(vec2f(1.0, 0.0), d / dl, dl > 1e-4);
  let nrm = vec2f(-d.y, d.x);
  var cs = array<vec2f, 6>(vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = cs[vi % 6u]; let atB = c.x > 0.5;
  let fv = select(f0, f1, atB);
  var P0 = select(A, B, atB); let wp = select(pa, pb, atB);
  let pf = puff(mix(a.s, b.s, fv), k);
  let w = mix(a.w, b.w, fv) * pf.x;
  // the core's width through the lens at this depth, held between minPx and maxPx; under the floor the alpha falls with a low power
  // of the share it covers
  let fy = lensY();
  let px = 0.5 * w * half.y * fy / max(P0.w, 1e-3);
  let k720 = max(1.0, F.res.y / 720.0); let floorPx = ${f(SMOKE.minPx)} * k720;
  let core = min(max(px, floorPx), ${f(SMOKE.maxPx)} * k720); let wide = core + ${f(SMOKE.featherPx)} * k720;
  let near = ${f(SMOKE.nearMin)} + ${f(1 - SMOKE.nearMin)} * smoothstep(${f(SMOKE.nearM[0])}, ${f(SMOKE.nearM[1])}, distance(wp, F.cam.xyz));
  o.alpha = mix(a.a, b.a, fv) * pf.y * ink * pow(min(px / floorPx, 1.0), ${f(SMOKE.thinPow)}) * near;
  let off = nrm * c.y * wide / half;   // the quad's half width; the pieces meet end to end (an overlap would bead the joints)
  o.pos = vec4f(P0.xy + off * P0.w, P0.zw);
  o.across = c.y * wide; o.world = wp; o.core = core; o.sk = vec2f(mix(a.s, b.s, fv), f32(k));
  return o;
}
@fragment fn fs(v: SV) -> @location(0) vec4f {
  // an opaque core, even across, feathered out over featherPx beyond it (across: pixels from the line's middle); the grain and the rag
  // thin the feather only, so the core stays near-black against a bright sky and the edge stays fuzzy
  let k720 = max(1.0, F.res.y / 720.0);
  let fy = lensY();
  let cellPx = ${f(GRAIN.lambda[0])} * 0.5 * F.res.y * fy / max(distance(v.world, F.cam.xyz), 1e-3);
  let fine = smoothstep(${f(SMOKE.finepx[0])}, ${f(SMOKE.finepx[1])}, cellPx);
  let gr = grain(v.sk.x, v.sk.y, fine);
  let rg = rag(v.sk.x, v.sk.y, distance(v.world, F.cam.xyz) / (0.5 * F.res.y * fy), k720);
  let ew = v.core * gr.y * rg.y;
  let fall = smoothstep(${f(SMOKE.flat)} * ew, ew + ${f(SMOKE.featherPx)} * k720, abs(v.across));
  let a = v.alpha * (1.0 - fall) * mix(1.0, gr.x * rg.x, min(3.0 * fall, 1.0));
  if (a <= 1e-4) { discard; }
  let V = normalize(v.world - F.cam.xyz); let mu = dot(V, normalize(F.sun.xyz));
  // the forward scattering capped; the light and the haze in front greyed: a backlit or golden trail stays dark grey, never orange or tan
  let g = ${f(SMOKE.g)}; let hg = min((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / ${f(4 * Math.PI)}, ${f(SMOKE.hgMax)});
  let L = LIGHT.sky.rgb / PI + sunPerp() * (${f(SMOKE.sun0)} + ${f(SMOKE.sunK)} * hg);
  let lum = vec3f(0.2126, 0.7152, 0.0722);
  let lit = vec3f(${SMOKE.albedo.map(f).join(', ')}) * dot(L, lum);
  var T = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &T);
  // the land's share of the air, as the ground behind the trail takes it (sky.js aerialLand), its colour grey
  return vec4f((lit * mix(1.0, dot(T, lum), ${f(SMOKE.air)}) + dot(inS, lum) * ${f(SMOKE.air)}) * a, a);
}`;

export function createWingSmoke({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', slots = SMOKE.slots }) {
  const bytes = slots * REC * 16;
  const m = reg.shader('glider-smoke', SMOKE_WGSL(frameStruct));
  const bgl = device.createBindGroupLayout({ label: 'glider-smoke', entries: [{ binding: 0, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: STAGE.VERTEX, buffer: { type: 'uniform' } }] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('glider-smoke', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: m, entryPoint: 'vs' },
    fragment: { module: m, entryPoint: 'fs', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stage = new Float32Array(SMOKE.perFrame * REC * 4), u = new Float32Array(12);
  const stats = { on: false, points: 0, head: -1, alive: false, draws: 0, writes: 0, bytes: 0 };
  // prev: the last frame that smoked { t, s, tips }; lastT: when the newest point was laid; nextS: where along the air the next is laid
  let sbuf = null, ubuf = null, bg = null, head = -1, prev = null, lastT = null, nextS = 0;
  const bufs = () => {
    if (sbuf) return;
    sbuf = device.createBuffer({ label: 'glider-smoke', size: bytes, usage: BUF.STORAGE | BUF.COPY_DST });
    ubuf = device.createBuffer({ label: 'glider-smoke-u', size: u.byteLength, usage: BUF.UNIFORM | BUF.COPY_DST });
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: sbuf } }, { binding: 1, resource: { buffer: ubuf } }] });
    stats.bytes = bytes + u.byteLength;
  };
  // the frame's new points (staged from slot `from`, n of them) into the ring: one write, two where it wraps
  const flush = (from, n) => {
    const first = Math.min(n, slots - from), F = REC * 4;
    device.queue.writeBuffer(sbuf, from * REC * 16, stage, 0, first * F);
    if (n > first) device.queue.writeBuffer(sbuf, 0, stage, first * F, (n - first) * F);
    stats.writes++;
  };
  // the points of this frame: one each spacingM along the air since the last, its place and time between the last frame's and this
  // one's (a frame's step at speed lays several); a jump (a relaunch, a retry) starts a new trail at the tips
  function lay(t, L) {
    const cut = !prev || Math.abs(L.s - prev.s) > SMOKE.breakM || Math.hypot(L.tips[0] - prev.tips[0], L.tips[1] - prev.tips[1], L.tips[2] - prev.tips[2]) > SMOKE.breakM;
    if (cut) nextS = L.s;
    const from = (head + 1) % slots, ang = Math.atan2(L.dir[1], L.dir[0]);
    let n = 0;
    for (; nextS <= L.s && n < SMOKE.perFrame; nextS += SMOKE.spacingM, n++) {
      const k = cut || L.s <= prev.s ? 1 : (nextS - prev.s) / (L.s - prev.s), o = n * REC * 4;
      for (let side = 0; side < 2; side++) {
        const q = o + side * 8;
        for (let r = 0; r < 3; r++) stage[q + r] = cut ? L.tips[side * 3 + r] : prev.tips[side * 3 + r] + (L.tips[side * 3 + r] - prev.tips[side * 3 + r]) * k;
        stage[q + 3] = cut ? t : prev.t + (t - prev.t) * k;
        stage[q + 4] = L.drift[0]; stage[q + 5] = L.drift[1]; stage[q + 6] = nextS; stage[q + 7] = ang + (cut && n === 0 ? 10 : 0);
      }
    }
    if (n) { flush(from, n); head = (from + n - 1) % slots; lastT = t; stats.points = Math.min(slots, stats.points + n); }
    if (nextS <= L.s) nextS = L.s + SMOKE.spacingM;   // more than a frame's points: the rest of the step skipped
    prev = { t, s: L.s, tips: Array.from(L.tips) };
  }
  return {
    stats,
    update(now, L) {
      // the clock starts at 1 s, so a slot never written (t0 0) reads as empty
      const t = now + 1;
      stats.on = !!L;
      if (L) { bufs(); lay(t, L); } else prev = null;
      stats.alive = lastT != null && t - lastT < SMOKE.lifeS[1];
      stats.head = head;
      if (!stats.alive) return;
      u[0] = t; u[1] = head; u[2] = slots; u[3] = L ? 1 : 0;
      if (L) { u.set(L.tips.slice(0, 3), 4); u.set(L.tips.slice(3, 6), 8); }
      device.queue.writeBuffer(ubuf, 0, u);
    },
    draw(pass, c) {
      if (!stats.alive) return;   // no trail left: nothing recorded
      pass.setPipeline(reg.get('glider-smoke')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.draw(6 * SMOKE.sub, 2 * slots); c.calls++; c.triangles += 4 * SMOKE.sub * slots; stats.draws++;
    },
    free() {
      sbuf?.destroy(); ubuf?.destroy();
      sbuf = null; ubuf = null; bg = null; head = -1; prev = null; lastT = null;
      Object.assign(stats, { on: false, points: 0, head: -1, alive: false, bytes: 0 });
    },
  };
}
