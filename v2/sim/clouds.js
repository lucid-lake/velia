// The clouds' pure side (M5a): the deck's numbers, the key's direction mapping, the amortised bake schedule, the
// drift from the shared wind, the params record the shaders read, and the JS twins of the WGSL noise and density
// maths (v2/render/clouds.js holds the WGSL; the tests hold the twins to the same formulas).
//
// The picture: v1's deck (src/clouds.js, a Nubis march per screen pixel, 5.2 ms at 720p) is marched here once per
// direction into a world-anchored panorama from the eye, the "key" (Cold Smoke's idea): azimuth
// across, a sqrt-warped elevation down (the texels packed at the horizon, where cumulus sides are seen from a boat),
// rgb the cloud's light toward the eye (premultiplied), a its transmittance, and a second texture its mean distance.
// A new key is baked a band of rows a frame over a cycle (1 s at 60 Hz), and the picture cross-fades between the last
// two complete keys, so neither the sun nor the weather nor the wind's drift ever costs a whole march in one frame.
// The boat moves 2–3 m/s under clouds 700 m up: the parallax between two keys is a fraction of a texel.
import { createWeatherState } from '../../src/sim/weather/state.js';
import { WEATHER } from '../../src/sim/weather/weatherMenu.js';
import { exposureAt } from '../../src/sim/timeOfDay.js';
import { exposureFactor, sunsetHold, lookBase, TWILIGHT, twilightShare } from './exposure.js';

// v1's CLOUD_DECK (src/sim/core/params.js) but the coverage: the default sky (Fair, the page's own deck) is clearer (owner,
// 2026-11-19,: v1's 0.6 left the noon zenith a pale L 76, C 9 under the deck; the grade delivers a deep blue
// only between the clouds): DEFAULT_COVER keeps clouds for life with the blue between; Cloudy (0.85) keeps its; Clear: CLEAR_COVER
export const DEFAULT_COVER = 0.28;
// Clear is a cloudless summer sky (v2 only; v1 keeps its 0.12): the deck's coverage under the weather map's ±0.35 swing
// (cloudDensity below: cov = coverage + (wR - 0.5) × 0.7, wR in 0..1), so no texel of the deck has a cloud, no small clouds,
// none at the horizon. The menu eases to it at V2_WEATHER.rate (0.065 a second: Fair's 0.28 to here in about 10 s, the last
// small cloud gone after about 9 s; back to Fair the first wisps form within about a second). The sky's own air, haze and colour
// are untouched.
export const CLEAR_COVER = -0.36;
// stormDeck: while a storm runs the deck stays at Fair's or more (a storm from Clear brings its clouds; Storm → Clear clears by the
// storm's own path first, then the deck eases to Clear)
export const V2_WEATHER = Object.freeze({ ...WEATHER, clear: CLEAR_COVER, rate: 0.065, stormDeck: true });   // the Weather menu's numbers on v2 (main.js)
// the sky a v2 page opens on: Clear (cloudless), unless ?weather=fair|clear|wave names one, the home card's pick (kept across the start's
// reload) names Clear, Fair or Wave (Wave only where the menu offers it; else the menu opens Fair), or the URL sets the deck itself (?cloudcov: comparisons, the storm goldens) or starts a storm
// (?weather=storm): those open Fair, the page's own deck, as before. flag: ?weather; card: the card's weather; explicit: ?cloudcov set
export function startSky({ flag = null, card = null, explicit = false, storm = false } = {}) {
  if (flag === 'fair' || flag === 'clear' || flag === 'wave') return flag;
  if (card === 'fair' || card === 'clear' || card === 'wave') return card;
  return explicit || storm ? 'fair' : 'clear';
}
export const DECK = Object.freeze({ coverage: DEFAULT_COVER, type: 0.35, base: 700, thickness: 900, density: 0.04 });
export const KEY = Object.freeze({
  desktop: [2048, 512], phone: [1024, 256],   // azimuth × elevation texels; phone under PHONE_PX backing pixels
  phonePx: 0.6e6, layers: 3, cycleFrames: 60,   // a full key per second at 60 Hz (the live loop; captures step the same)
  steps: 64, lightSteps: 3, maxDistance: 30000,  // the march: samples along the ray, toward the sun, the far fade's end (m)
  shapeM: 5000, detailM: 700, weatherM: 24000,   // the noise tiles (v1's)
  noise: 64, weather: 256, driftMul: 1.5,        // the 3D noise's side, the weather map's side, the drift's share of the wind (v1's 1.5)
  cutM: 100,                                     // an eye jump past this re-bakes the whole key at once (a camera cut)
  jumpM: 1000,                                   // air mode: only a jump past this in one frame does (a launch, a retry)
  detailFadeM: [12, 36],                         // air mode: a key texel this wide (m) at the sample takes the detail's mean (cloudDensity fade)
});

export const keySizeFor = (pixels) => (pixels < KEY.phonePx ? KEY.phone : KEY.desktop);

// --- the key's directions: u the azimuth (atan2(z, x)), v = sqrt(e / 90°), e the elevation; row 0 is the horizon ---
export function dirToKeyUV(d) {
  const e = Math.asin(Math.max(-1, Math.min(1, d[1])));
  return [Math.atan2(d[2], d[0]) / (2 * Math.PI) + 0.5, Math.sqrt(Math.max(0, e) / (Math.PI / 2))];
}
export function keyUVToDir(u, v) {
  const az = (u - 0.5) * 2 * Math.PI, e = v * v * (Math.PI / 2);
  return [Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)];
}

// --- the schedule: three layers; `next` is baked `perFrame` rows a step; when whole it becomes `cur`, the old `cur`
// becomes `prev`, and the read fades from prev to cur over the following cycle (fade = the next bake's progress) ---
export function createKeySchedule({ rows, cycleFrames = KEY.cycleFrames, layers = KEY.layers } = {}) {
  if (!(rows > 0) || layers < 3) throw new Error('key schedule: rows > 0 and 3 layers');
  const perFrame = Math.ceil(rows / cycleFrames);
  const s = { cur: 0, prev: 0, next: 1, row: 0, fade: 1, cycles: 0, perFrame, rows };
  const out = { layer: 1, row0: 0, rows: 0, swapped: false, cur: 0, prev: 0, fade: 1 };
  const swap = () => { s.prev = s.cur; s.cur = s.next; s.next = [0, 1, 2].find((k) => k !== s.cur && k !== s.prev); s.row = 0; s.cycles++; };
  return {
    get state() { return s; },
    // one frame's bake: { layer, row0, rows } to march; all: the whole key now (the first frame, a cut), swapped at once
    step(all = false) {
      out.layer = s.next; out.swapped = false;
      if (all) { out.row0 = 0; out.rows = rows; swap(); s.prev = s.cur; out.swapped = true; }
      else {
        out.row0 = s.row; out.rows = Math.min(perFrame, rows - s.row); s.row += out.rows;
        if (s.row >= rows) { swap(); out.swapped = true; }
      }
      out.cur = s.cur; out.prev = s.prev; out.fade = s.row / rows;   // after a swap the read starts at the old key and fades in
      s.fade = out.fade;
      return out;
    },
  };
}

// --- the drift: the deck rides the shared wind (toward: from a compass `from`, (−sin, +cos) in (x east, z south)), at
// driftMul × its speed (v1's world.js), by the scene clock; metres ---
export function cloudDrift(speedMs, fromDeg, t, mul = KEY.driftMul) {
  const a = fromDeg * Math.PI / 180;
  return [-Math.sin(a) * speedMs * mul * t, Math.cos(a) * speedMs * mul * t];
}

// --- the cloud light as v1's camera shows it (fix(v2) cloud colour, 2026-11-14; the owner: "Our cloud color … do not
// match V1": v2's clouds read grey with dark undersides against v1's white tops and light grey undersides). Two causes,
// measured by switching terms off in both apps (tools/v2-cloud-colour.mjs, v2/notes/sky.md § The clouds' colour):
//   the sky light: v1 lights the deck with the sky's irradiance E (takram's indirect scalar illuminance, 2π E, over 2π),
//     the port read it as a mean radiance and took E / π: π too little sky light on every cloud;
//   the camera: v1 exposes the clouds with a fixed base by day and lets its sky-only polariser curve (src/core/grade.js
//     SKY: × 0.53) and AgX's soft shoulder keep them bright; v2's one exposure puts a grey card at 0.24 into ACES (the
//     navy water with no grade), which leaves the clouds ≈ 3 × darker in the mids and 1.4 × at the sunlit tops.
// So the deck's light carries v1's camera: the sun × `sun`, the sky × `sky` (π for E, × 3.2 for the exposure), the sky
// light's chroma × `chroma` (AgX and v1's LUT desaturate a lit blue; ACES keeps it), each scaled by the ratio of v1's
// exposure to v2's at the sun's height (v2 adapts toward dusk, v1 holds its base above 8.5°; never above noon's) and
// faded out below the sun's `dayDeg` (the night keeps its own look, owner 2026-11-13). #18 r2: it holds in a storm too
// (it faded out under a storm's dark or cover; v1's camera is the same in the rain: cam L under the anvil read 109, 120, 142
// against v1's 109, 125, 142 under the ACES camera, tools/v2-storm.mjs). Fitted at noon (cam E, cam A, the follow camera) against v1's samples. ---
// fix(v2) frame look: with v1's camera on the frame (AgX, v1's LUT, v1's day exposure: sim/exposure.js, render/grade.js) the
// match is re-fitted against v1's samples (tools/v2-cloud-colour.mjs, noon cam E, cam A, the follow camera, 09:00, 18:45):
// AgX's and the LUT's shoulder takes a white further in than ACES did, so the sun × 1.85 and the sky × 7.7 at the day
// exposure 0.34, the sky light's chroma × 1.05; the exposure ratio r is 1 all day now (both follow v1's schedule). The ACES
// camera's match (LIGHT_MATCH_V2, the numbers above) stays as MIRROR_DECK's reference
const LIGHT_MATCH_V2 = Object.freeze({ sun: 1.4, sky: 10, chroma: 0.5, dayDeg: [-2, 10] });
export const LIGHT_MATCH = Object.freeze({ sun: 1.85, sky: 7.7, chroma: 1.05, dayDeg: [-2, 10] });
// the water's mirror takes the deck's light as before the camera change, not the screen's extra gain for AgX's shoulder
// (render/water.js mirrorBlur): with the full gain the reflected clouds lifted the near sea out of its navy
export const MIRROR_DECK = LIGHT_MATCH_V2.sun / LIGHT_MATCH.sun;
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// → [sun gain, sky gain, sky chroma, the low sun's softening] for the march (1, 1, 1, 0 at night), in a storm too
//: through the twilight the deck's sky light is lifted with the drawn sky (render/grade.js TWILIGHT.cloudSky),
// never below the day's match where that is higher; the night (under the twilight's -11 deg) keeps its own look
// The fourth: the low sun's softening (LOW_SUN). The sun's light on the deck is the air's transmittance along its ray: through
// the horizon's air a deep red, so a sunset's clouds were one flat crimson, their shaded bodies as light as their lit sides (the
// day's sky gain held on). A real cloud at sunset is lit as much by the bright warm sky round the sun as by its disc, and scatters
// that light many times: gold, then coral, then a rose pink, over a blue-grey body. With the sun under `deg[0]`° (whole under
// `deg[1]`°, out again from `deg[2]`° to `deg[3]`° as the last sun leaves the deck: the blue hour's deck is its own): the sun's
// colour drawn `soften` of the way to its own grey and its level × `sun` (never over noon's gain: the last light through the
// horizon's air is a hundredth of noon's, and a cloud facing it is still the brightest thing in the evening sky), the sky's light on
// the body × `sky` and its chroma × `chroma` (a darker, bluer body: the lit side reads against it).
export const LOW_SUN = Object.freeze({ deg: [10, 3, -0.5, -2.5], soften: 0.42, sun: 2, sky: 0.5, chroma: 1.5 });
export const lowSunShare = (sunElevDeg, L = LOW_SUN) => (1 - smooth01(L.deg[1], L.deg[0], sunElevDeg)) * smooth01(L.deg[3], L.deg[2], sunElevDeg);
export function cloudLightMatch(sunElevDeg, M = LIGHT_MATCH, L = LOW_SUN) {
  const r = Math.min(1, (exposureAt(sunElevDeg) / 6) / (exposureFactor(6, sunElevDeg) / sunsetHold(sunElevDeg) / lookBase()));   // before the sunset's hold: the deck darkens with the frame
  const w = smooth01(M.dayDeg[0], M.dayDeg[1], sunElevDeg);   // #18 r2: in a storm too (it faded out under the storm's dark or cover)
  const tw = twilightShare(sunElevDeg);
  const low = lowSunShare(sunElevDeg, L);
  return [Math.min(M.sun, (1 + w * (M.sun * r - 1)) * (1 + low * (L.sun - 1))), Math.max(1 + w * (M.sky * r - 1), 1 + tw * (TWILIGHT.cloudSky - 1)) * (1 + low * (L.sky - 1)),
    (1 + w * (M.chroma - 1)) * (1 + low * (L.chroma - 1)), low * L.soften];
}

// --- the evening's high deck: altocumulus and cirrus far over the cumulus (render/cloud-read.js highDeck holds the WGSL) ---
// A July evening over the Sierra keeps the day's convection as a thin field of altocumulus and streaks of cirrus, kilometres over the
// lake's cumulus. They are what a sunset is made of: high enough to stand in the sun's light after the lake has lost it (a shell
// `km` over the lake sees the sun until it is about 2.5° under the lake's horizon), lit from below through the whole depth of the
// air, gold, then coral, then magenta, then a blue grey as the earth's shadow reaches them, the far ones toward the sun last.
// Drawn as two thin shells from one tile of soft noise (highDeckTile: the key's extra layer, two periods down its height so the
// tile's own wrap is filtered under a sampler that clamps there), no march: in the sky draw and the water's mirror.
//   deg      the sun's heights the deck forms over (none over deg[0]°, whole under deg[1]°) and leaves over (deg[2]° to deg[3]°: the
//            night's sky is the stars'); the day's sky has none of it
//   cover    the cumulus deck's coverage it comes with: none on a Clear sky (cover[0]), whole from Fair's (cover[1])
//   alto, cirrus   each shell: km over the lake, tau its optical depth where full, lo/hi the noise's levels between which its
//            field forms (its patches, tileM[0] m), warpM the field that bends it (its size, how far, m). The altocumulus's cells:
//            three octaves (tileM[1..3] m, weights mix) formed between cells[0] and cells[1], cells[2] of the field's own swell
//            added (soft edges and breaks inside a patch, never one flat sheet). The cirrus's streaks along and across (tileM m,
//            fineM the finer pair, breakM their breaks), turned `turn` rad off north, formed between streak[0] and streak[1]
//   sun      the sun's light on it (× the air's luminance transmittance from the shell's own height), in the hue of the photos'
//            arc by the sun's sine at the shell: gold, orange, a deep orange at the sunset, rose only after it, at hue.mu[0..3] (the model's clean upper air has no
//            dust to draw the evening's colours)
//   last     the shell's last light: the sun's falls over last[0] (sine) under the shell's own horizon and last[1] over it (the
//            twilight arch still lights a cloud the sun has just left: no hard edge of the earth's shadow across the deck)
//   arch     the least of the sun's transmittance there (r, g, b): past the direct sun the twilight arch's dim magenta, to the last light's end
//   body     the sky's light on its body (× the level sky's luminance / π: the zenith's slate blue grey, not the band's warm), drawn
//            `bodyTint`, coreDim of it in a thick core, afterK more once the sun is down (the afterglow's deck stays light)
//   depthW   a cell's depth (its brightness inside follows it) rises over depthW of the cells' noise past cells[0]: soft edges, a
//            gradient into the core, never a stencil cut; edgePow its cover's rise with the density (thin edges see the blue through)
//   open     the film's opening light: with the sun over open.mu (sine) the deck breaks into cells over the blue (the field and the
//            cells' levels raised by field, cells; the depth × 1 − depth): broken golden cells at 20:00, not heavy masses
//   rim      the sun's way through the deck: three taps toward it rim.m m apart (wider with the distance: × 1 + t / rim.km), the light
//            left e^(−rim.k × (the way's density + thin[0] × the depth)), cut under rim.floor (no dim orange: brown); away from the
//            sun's bearing × rim.away (the side the sun lights faces the eye): the sun-facing edge of every mass a gold rim; once the
//            sun has left the lake × rim.after (the afterglow lights the deck through: rose cells, not slate with a rim; afterMirror of it in the lake's mirror,
//            so the lake keeps its blue)
//   thin     thin[1] the lit parts' gain; litPow the light's falloff into the shade; edgeWarm the lit edges' warmth; litCover how far a
//            lit edge hides the sky behind it (its gold, not a salmon of gold and blue); bodyOut how fast the body's slate leaves the
//            lit parts; the sun's colour fades to a grey into the shade
//   away, awayTint, awaySoft   away from the sun's bearing the lit sides × away and their hue awaySoft of the way to awayTint (a
//            softer peach in the east, never a saturated orange)
//   gap      the sky between the cells overhead (the view's sine over gap.mu) × tint: the photos' deep blue between the lit cells
//   fwd      the forward lobe toward the sun (gain, power) on its lit parts: the silver lining
//   farKm    the e-folding distance of its fade into the horizon's air
//   px       a pixel's angle (rad), for the tile's filtering by the shell's footprint (× mirrorPx in the water's mirror: the waves' blur, and the
//            fields' edges wider by mirrorEdge of the noise's range there; mirrorK its share there: the waves mix it with the
//            blue between); lakeKm the lake over the sea (render/sky.js SUN.lakeAltKm)
export const HIGH_DECK = Object.freeze({ deg: [11, 5, -6.5, -9], cover: [0.02, 0.24], drift: 2.5, lakeKm: 1.897,
  alto: Object.freeze({ km: 4.6, tileM: [64000, 6000, 2100, 900], mix: [0.45, 0.35, 0.2], cells: [0.41, 0.85, 0.35], depthW: 0.45, warpM: [30000, 300], tau: 5.0, lo: 0.46, hi: 0.96 }),
  cirrus: Object.freeze({ km: 8.2, tileM: [60000, 26000], fineM: [20000, 6000], breakM: 3500, streak: [0.42, 0.78], warpM: [70000, 3500], turn: 0.5, tau: 0.4, lo: 0.52, hi: 0.92 }),
  gap: Object.freeze({ tint: [0.58, 0.7, 1.0], mu: [0.02, 0.35] }), open: Object.freeze({ mu: [0.03, 0.08], field: 0.07, cells: 0.09, depth: 0.6 }), edgePow: 1.1,
  sun: 0.035, last: [0.06, 0.012], arch: [0.03, 0.009, 0.014], body: 1.7, bodyTint: [0.7, 0.79, 0.97], coreDim: 0.72, bodyOut: 2.0, litCover: 2.0, litPow: 1.6, away: 0.5, awayTint: [2.0, 1.0, 0.8], awaySoft: 0.6, afterK: 0.3,
  rim: Object.freeze({ m: 260, km: 12, k: 0.8, floor: 0, away: 0.3, after: 0.3, afterMirror: 0.5, at: [1.0, 2.5], gain: 1.2, cone: 0.6, soft: 0.08 }),
  thin: [2.0, 2.3], edgeWarm: [1.12, 0.94, 0.6],
  hue: Object.freeze({ mu: [0.06, 0.02, 0.0, -0.025], col: [[2.3, 0.85, 0.02], [2.4, 0.66, 0.0], [2.5, 0.5, 0.02], [1.9, 0.6, 0.9]] }), fwd: [1.0, 4], farKm: 170, px: 0.0012, mirrorPx: 60, mirrorEdge: 0.12, mirrorK: 0.15 });
// the deck's share (0–1) for a sun elevation (degrees), the cumulus deck's coverage and the storm
export function highDeckShare(sunElevDeg, coverage, storm = false, H = HIGH_DECK) {
  if (storm) return 0;
  return (1 - smooth01(H.deg[1], H.deg[0], sunElevDeg)) * smooth01(H.deg[3], H.deg[2], sunElevDeg) * smooth01(H.cover[0], H.cover[1], coverage);
}
// The deck's noise tile: side × side RGBA values in 0..1 (Float32Array), four tileable fields, each stretched to the whole range and
// deterministic by the seed. R and A soft value noise (five octaves from 4 cells: a lattice of seeded values under a quintic): the
// deck's broad field and the cirrus's streaks. G and B the altocumulus's cells: a Perlin-Worley slice (five Perlin octaves from 4
// cells remapped by a three-octave Worley fBm, the Nubis billow), so a cell is a rounded mass with narrow creases between, not the
// value noise's marbled swirl
export function highDeckTile(side, seed = 1) {
  const out = new Float32Array(side * side * 4), f = new Float32Array(side * side);
  for (let ch = 0; ch < 4; ch++) {
    f.fill(0);
    if (ch === 1 || ch === 2) {
      const s = seed * 32 + ch * 8, P = [0, 1, 2, 3, 4].map((o) => perlin2(4 << o, s + o)), Wn = [worley2(4, s + 11), worley2(8, s + 12), worley2(16, s + 13)];
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const u = x / side, v = y / side;
        let pn = 0, a = 0.5, n = 0;
        for (let o = 0; o < 5; o++) { const p = 4 << o; pn += P[o](u * p, v * p) * a; n += a; a *= 0.5; }
        pn = pn / n * 0.5 + 0.5;
        const w = Wn[0](u * 4, v * 4) * 0.625 + Wn[1](u * 8, v * 8) * 0.25 + Wn[2](u * 16, v * 16) * 0.125;
        f[y * side + x] = w + pn * (1 - w);   // remap(perlin, 0, 1, worley, 1): a dome over each Worley cell, the Perlin between
      }
    } else for (let o = 0, a = 0.5; o < 5; o++, a *= 0.5) {
      const p = 4 << o, lat = new Float32Array(p * p), wx = new Float32Array(side), ix = new Int32Array(side);
      for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) lat[j * p + i] = hash3(i, j, 7, seed * 32 + ch * 8 + o);
      for (let x = 0; x < side; x++) { const u = x / side * p; ix[x] = Math.floor(u); wx[x] = fade(u - ix[x]); }
      for (let y = 0; y < side; y++) {
        const j0 = ix[y] * p, j1 = wrap(ix[y] + 1, p) * p, fy = wx[y];
        for (let x = 0; x < side; x++) { const i0 = ix[x], i1 = wrap(i0 + 1, p); f[y * side + x] += a * lerp(lerp(lat[j0 + i0], lat[j0 + i1], wx[x]), lerp(lat[j1 + i0], lat[j1 + i1], wx[x]), fy); }
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < f.length; i++) { lo = Math.min(lo, f[i]); hi = Math.max(hi, f[i]); }
    for (let i = 0; i < f.length; i++) out[i * 4 + ch] = (f[i] - lo) / (hi - lo);
  }
  return out;
}
// a float as IEEE half-float bits (the key's texel format), for a value in 0..1
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
export function halfBits(v) {
  F32[0] = v; const x = U32[0], e = ((x >> 23) & 0xff) - 112;
  return e <= 0 ? 0 : ((x >> 16) & 0x8000) | (e << 10) | ((x >> 13) & 0x3ff);
}
// The tile as the key's extra layer, one level of its mip chain: w × h texels (rgba16float bits) holding the tile's level (side
// `side`, values 0..1) repeated across and down; a level smaller than the tile's last takes the tile's mean. → Uint16Array
export function highDeckLevel(tile, side, w, h) {
  const out = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y % side) * side + (x % side)) * 4, o = (y * w + x) * 4; for (let c = 0; c < 4; c++) out[o + c] = halfBits(tile[i + c]); }
  return out;
}
// the tile one level down: the 2 × 2 box mean (side even)
export function tileHalf(tile, side) {
  const h = side >> 1, n = new Float32Array(h * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 4; c++) { const i = (2 * y * side + 2 * x) * 4 + c; n[(y * h + x) * 4 + c] = 0.25 * (tile[i] + tile[i + 4] + tile[i + side * 4] + tile[i + side * 4 + 4]); }
  return n;
}

// --- the params record (10 × vec4, 160 B), the uniform every reader and the bake share ---
// air: air mode's sky ({ cx, cz, weight, baseM, thickM }: the thermal map's centre, the thermal clouds' weight, the slab on the
// ceiling: sim/thermalClouds.js), or null (Sail: the deck as it is, the key over the upper half); cubic: the thermal map read with the
// cubic B-spline (air mode at L0-L1: the key's step every frame; L2-L3 keep the bilinear read)
export const PARAM_FLOATS = 40;
export function fillParams(out, { cur = 0, prev = 0, fade = 1, on = 1, deck = DECK, drift = [0, 0], t = 0, row0 = 0, layer = 0, weather = null, seed = 1, night = 0, match = [1, 1, 1, 0], air = null, near = 0, high = 0, cubic = false }) {
  const w = weather ?? NO_WEATHER;
  out[0] = cur; out[1] = prev; out[2] = fade; out[3] = on;
  out[4] = deck.coverage; out[5] = deck.type; out[6] = air ? air.baseM : deck.base; out[7] = air ? air.thickM : deck.thickness;
  out[8] = drift[0]; out[9] = drift[1]; out[10] = t; out[11] = row0;
  out[12] = w.cell[0]; out[13] = w.cell[1]; out[14] = Math.max(w.cell[2], 1); out[15] = w.on ? w.cover : 0;
  out[16] = w.on ? w.slab : 0; out[17] = w.on ? w.shade : 0; out[18] = deck.density; out[19] = layer;
  out[20] = seed; out[21] = night; out[22] = 0; out[23] = on ? high : 0;
  out[24] = match[0]; out[25] = match[1]; out[26] = match[2]; out[27] = match[3] ?? 0;
  // #18: the towers' growth (v1's cellMask spreads the anvil with it); storm round 2: the cell's drift (unit x, z: the one wind's
  // steering flow, v2/sim/storm.js); 30 the near march's hand-over distance in air mode (m; 0: the key holds the whole ray)
  out[28] = w.on && w.dir ? w.dir[0] : 0; out[29] = w.on && w.dir ? w.dir[1] : 0; out[30] = air ? near : 0; out[31] = w.on ? w.tall : 0;
  out[32] = air ? 1 : 0; out[33] = air ? air.cx : 0; out[34] = air ? air.cz : 0; out[35] = air ? air.weight : 0;
  out[36] = air && cubic ? 1 : 0; out[37] = 0; out[38] = 0; out[39] = 0;
  return out;
}
const NO_WEATHER = createWeatherState();
export { createWeatherState };

// --- the JS twins of the WGSL noise (render/clouds.js NOISE_WGSL): a u32 hash, tileable Perlin and inverted Worley
// with an integer period, the Nubis shape and the Worley-fBm detail, the weather map's fBm; and the density algebra ---
const u32 = (x) => x >>> 0;
export function hash3(x, y, z, seed) {
  let h = u32(Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 1442695041));
  h = u32(Math.imul(h ^ (h >>> 13), 1274126177));
  return u32(h ^ (h >>> 16)) / 4294967296;
}
const wrap = (i, p) => ((i % p) + p) % p;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
import { lerp } from '../../src/sim/core/math.js';
// gradient noise with period p cells, roughly in [−1, 1]
export function perlin(x, y, z, p, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const g = (i, j, k, dx, dy, dz) => {
    const wi = wrap(i, p), wj = wrap(j, p), wk = wrap(k, p);
    const th = hash3(wi, wj, wk, seed) * 6.283185, ph = hash3(wi, wj, wk, seed + 17) * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - ph * ph));
    return Math.cos(th) * s * dx + Math.sin(th) * s * dy + ph * dz;
  };
  const u = fade(fx), v = fade(fy), w = fade(fz);
  return lerp(
    lerp(lerp(g(xi, yi, zi, fx, fy, fz), g(xi + 1, yi, zi, fx - 1, fy, fz), u), lerp(g(xi, yi + 1, zi, fx, fy - 1, fz), g(xi + 1, yi + 1, zi, fx - 1, fy - 1, fz), u), v),
    lerp(lerp(g(xi, yi, zi + 1, fx, fy, fz - 1), g(xi + 1, yi, zi + 1, fx - 1, fy, fz - 1), u), lerp(g(xi, yi + 1, zi + 1, fx, fy - 1, fz - 1), g(xi + 1, yi + 1, zi + 1, fx - 1, fy - 1, fz - 1), u), v), w) * 1.6;
}
// inverted Worley (1 at a feature point, 0 a cell away) with period p cells
export function worley(x, y, z, p, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let d2 = 9;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, cz = zi + k, wx = wrap(cx, p), wy = wrap(cy, p), wz = wrap(cz, p);
    const dx = cx + hash3(wx, wy, wz, seed) - x, dy = cy + hash3(wx, wy, wz, seed + 1) - y, dz = cz + hash3(wx, wy, wz, seed + 2) - z;
    d2 = Math.min(d2, dx * dx + dy * dy + dz * dz);
  }
  return 1 - Math.min(1, Math.sqrt(d2));
}
// gradient noise and inverted Worley on a plane (a 2-D tile, period p cells), each seeded lattice hashed once: perlin2's gradient
// angles and worley2's feature points, p × p each; perlin2 roughly in [−1, 1]
function perlin2(p, seed) {
  const gx = new Float32Array(p * p), gy = new Float32Array(p * p);
  for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) { const th = hash3(i, j, 0, seed) * 6.283185; gx[j * p + i] = Math.cos(th); gy[j * p + i] = Math.sin(th); }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, i0 = wrap(xi, p), i1 = wrap(xi + 1, p), j0 = wrap(yi, p) * p, j1 = wrap(yi + 1, p) * p;
    const u = fade(fx), v = fade(fy);
    return lerp(lerp(gx[j0 + i0] * fx + gy[j0 + i0] * fy, gx[j0 + i1] * (fx - 1) + gy[j0 + i1] * fy, u),
      lerp(gx[j1 + i0] * fx + gy[j1 + i0] * (fy - 1), gx[j1 + i1] * (fx - 1) + gy[j1 + i1] * (fy - 1), u), v) * 1.4;
  };
}
function worley2(p, seed) {
  const ox = new Float32Array(p * p), oy = new Float32Array(p * p);
  for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) { ox[j * p + i] = hash3(i, j, 0, seed); oy[j * p + i] = hash3(i, j, 0, seed + 1); }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = wrap(yi + j, p) * p + wrap(xi + i, p), dx = xi + i + ox[k] - x, dy = yi + j + oy[k] - y;
      d2 = Math.min(d2, dx * dx + dy * dy);
    }
    return 1 - Math.min(1, Math.sqrt(d2));
  };
}
const remap = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);
// the shape (Perlin-Worley billows remapped by a low Worley fBm: the Nubis base) and the detail (a Worley fBm), on the
// unit cube, before the stretch; v1's clouds-noise.js formulas
export function shapeRaw(x, y, z, seed) {
  let pn = 0, a = 0.5, n = 0;
  for (let o = 0; o < 4; o++) { const p = 4 << o; pn += perlin(x * p, y * p, z * p, p, seed + o) * a; n += a; a *= 0.5; }
  pn = pn / n * 0.5 + 0.5;
  const w = worley(x * 4, y * 4, z * 4, 4, seed + 11) * 0.625 + worley(x * 8, y * 8, z * 8, 8, seed + 12) * 0.25 + worley(x * 16, y * 16, z * 16, 16, seed + 13) * 0.125;
  return remap(remap(pn, 0, 1, w, 1), w - 1, 1, 0, 1);
}
export function detailRaw(x, y, z, seed) {
  return worley(x * 4, y * 4, z * 4, 4, seed + 21) * 0.625 + worley(x * 8, y * 8, z * 8, 8, seed + 22) * 0.25 + worley(x * 16, y * 16, z * 16, 16, seed + 23) * 0.125;
}
export function weatherRaw(x, y, seed) {
  let c = 0, t = 0, a = 0.5, n = 0;
  for (let o = 0; o < 5; o++) { const p = 4 << o; c += perlin(x * p, y * p, 0.5, p, seed + 31 + o) * a; t += perlin(x * (p >> 1), y * (p >> 1), 3.5, p >> 1, seed + 41 + o) * a; n += a; a *= 0.5; }
  return [c / n, t / n];
}
// v1 stretched each volume's 1st..99th percentile to 0..1 (toBytes). The GPU bake has no percentiles, so the stretch
// is these fixed bounds (measured on seed 1's 32³ sample; the test holds them within 0.06 of the sample's percentiles)
export const STRETCH = Object.freeze({ shape: [0.73, 0.92], detail: [0.20, 0.75], weather: [-0.40, 0.37] });
export const stretch = (v, [lo, hi]) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));

const sat = (x) => Math.min(1, Math.max(0, x));
import { smooth } from '../../src/sim/core/math.js';
// the density algebra at one sample (the WGSL's `baseDensity` + `erode`), from the noise values already fetched:
// shape, detail in 0..1 (stretched), the weather map's coverage and type variations in 0..1, h the height fraction in
// the slab, the deck's coverage and type; cell: the storm cell's weight here (0 fair); fade: the detail's share taken by its mean
// (air mode's key: a texel wider than the detail's cells, KEY.detailFadeM). Returns the eroded density 0..1.
export function cloudDensity({ shape, detail, wR, wG, h, coverage, type, cell = 0, cellCover = 0, fade = 0 }) {
  if (h <= 0 || h >= 1) return 0;
  // M5e: in the storm cell (v1's hooks): the type toward towers, a flat base, the coverage held under 1
  const mc = cell * (cellCover > 0.001 ? 1 : 0) * sat(cellCover);
  const t = lerp(sat(type + (wG - 0.5) * 0.5), 0.97, mc);
  const hTop = lerp(0.3, 1.0, t);
  const grad = smooth(0, lerp(lerp(0.35, 0.1, t), 0.015, mc), h) * (1 - smooth(hTop * 0.55, hTop, h));
  const cov = Math.max(sat(coverage + (wR - 0.5) * 0.7 + cell * cellCover), mc * 0.82);
  const d = sat((shape * grad - (1 - cov)) / Math.max(cov, 0.05)) * sat(cov * 1.5);
  if (d <= 0) return 0;
  const dm = lerp(lerp(detail, 1 - detail, sat(h * 4)), 0.5, fade);   // wispy under, billowy above; far, the mean
  return sat((d - dm * 0.3) / 0.7);
}
// the two-lobe Henyey-Greenstein phase of v1's march (× 4π, + 0.1 floor)
export const hg = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5) / (4 * Math.PI);
export const phase = (c) => (hg(c, 0.6) * 0.7 + hg(c, -0.25) * 0.3) * 4 * Math.PI + 0.1;
