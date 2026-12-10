// The lake's boats in one look: the materials every boat pipeline shares (render/mooredCraft.js, render/smallCraft.js,
// render/paddleWheeler.js), so a boat at her slip, the same boat under way and the big excursion boats read as one fleet. One WGSL
// string (BOAT_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js: bumpN), and the wear rule (wearAt). Pure: no GPU.
//   blH3, blN3              a hash and a value noise (the materials' own, so every pipeline draws the same grain)
//   blGelcoat               a gelcoat by her wear (0 the showroom's terms, 1 a hard-used boat): chalked, yellowed, each boat's own white,
//                           grime runs from the rub rail, blots, the uneven sheen, a film over the waterline
//   blGelcoatTone           her clean gelcoat by her wear, before the marks: chalked, yellowed, capped, each boat's own white
//   blWaterline             the band where she meets the lake, from the water up: the antifouling under it (seen through the clear
//                           water), the wet band the ripples keep wet, the scum line, and the contact tone that carries the line at
//                           range (at least two pixels tall: a far hull sits in the water, never on it)
//   blTube                  a pontoon's brushed aluminium tube, its olive stain and scum at the water
//   blPeel                  the gelcoat's surface: the laminate's long waves and the orange peel, faded by the pixel's size
//   blCanvas                acrylic canvas: a weave faded to its mean, bleached tops, stained hollows, a cover's seams and snaps, a
//                           bimini's panels
//   blStainless             polished 316 stainless mirroring the sky (never silver), its water spots and the odd tea-stain at a weld
// Frame: lp is the part's mesh point (y up from her waterline, z aft), metres; own her own number (0-1); wear 0-1.

// A working lake's fleet, never a showroom's: every boat carries wear (her own number between the shares). Inside these boxes (world
// x0, z0, x1, z1: Tahoe City's marina and buoy field, Zephyr Cove's buoys) the older fleet (`share`), elsewhere the newer (`light`).
export const BOAT_WEAR = Object.freeze({ boxes: Object.freeze([Object.freeze([-6000, -27000, 1000, -21000]), Object.freeze([11800, -7600, 14400, -4300])]), share: Object.freeze([0.45, 1]), light: Object.freeze([0.28, 0.62]) });
// a boat's wear from where she lives and her own number (r: { x, z, phase 0-1, kind }); a mooring ball none
export const wearAt = (r) => { if (r.kind === 'ball') return 0; const s = BOAT_WEAR.boxes.some((b) => r.x > b[0] && r.x < b[2] && r.z > b[1] && r.z < b[3]) ? BOAT_WEAR.share : BOAT_WEAR.light; return +(s[0] + (s[1] - s[0]) * r.phase).toFixed(3); };

// a craft's wear from her traffic row (a moving boat: her id's own number, her route's first point as where she lives; a hire craft,
// a jet ski or a rental pontoon, hard-used: `rental`)
const RENTAL_WEAR = Object.freeze([0.5, 0.8]);
export function wearOfRow(row, { rental = false } = {}) {
  const id = String(row?.id ?? ''), h = (id.split('').reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % 1000) / 1000;
  if (rental) return +(RENTAL_WEAR[0] + (RENTAL_WEAR[1] - RENTAL_WEAR[0]) * h).toFixed(3);
  const p = row?.route?.[0], at = Array.isArray(p) ? p : p?.at ?? [0, 0];
  return wearAt({ x: at[0], z: at[1], phase: h, kind: row?.kind });
}
// The lake's palette for what every boat shares: the gelcoat's brightest (linear: a new boat's, an old one's), how far under it each
// boat's own white may sit (ownWhite), the marks of her years (each one's share at wear 1; the film's ink linear; mean: the streaks',
// blots' and waxed patches' mean darkening over her topsides at wear 1, which her blurred mirror in the water shows), the scum line's height
// (m: new, old), the wet band's ragged top (m over her waterline, low to high: the drawn water's chop climbs her a hand, so the band
// and the scum over it stand clear of the drawn surface, not under it), the contact tone's floor (m) and its pixels, the antifouling paints (sRGB hex) and the canvas colours with their shares
// (sun-faded acrylic: navy, burgundy, charcoal, tan, grey)
export const BOAT_LOOK = Object.freeze({
  gelcoat: '#ECEBE4', gelcoatMax: Object.freeze([0.74, 0.62]), ownWhite: 0.06,
  marks: Object.freeze({ streak: 0.2, blot: 0.2, wax: 0.07, film: 0.55, filmInk: Object.freeze([0.2, 0.19, 0.11]), mean: 0.076 }),
  scumM: Object.freeze([0.03, 0.05]), wetM: Object.freeze([0.12, 0.2]), contactM: 0.05, contactPx: 2.5,
  antifoul: Object.freeze(['#1C2340', '#18191B', '#6E1F1A', '#24382A']),
  canvas: Object.freeze([Object.freeze(['#1F2D4A', 0.4]), Object.freeze(['#5A2228', 0.15]), Object.freeze(['#3A3B3D', 0.15]), Object.freeze(['#8C7A5E', 0.15]), Object.freeze(['#7D8084', 0.15])]),
});
const lin = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c0) => { const c = c0 / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); };
const v3 = (hex) => `vec3f(${lin(hex).map((c) => c.toFixed(4)).join(', ')})`;
const M = BOAT_LOOK.marks;

// The JS twin of the shader's gelcoat colour (blGelcoatTone, then blGelcoat's marks) for one point: rgb linear 0-1; marks { band, streak,
// blot, chalk, film } each 0-1 as the shader computes them there (film before her wear; chalk 1: matte, no waxed patch)
const mix3 = (a, b, t) => a.map((x, i) => x + ((Array.isArray(b) ? b[i] : b) - x) * t);
const lumOf = (a) => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const fr = (x) => x - Math.floor(x);
export function gelcoatTone(alb0, wear, own, band = 0) {
  let alb = [...alb0]; const lum = lumOf(alb);
  if (wear > 0) {
    alb = mix3(alb, mix3([lum, lum, lum], [0.62, 0.6, 0.55], 0.45), wear * (0.22 + 0.3 * band));
    alb = alb.map((c, i) => c * (1 + ([0.98, 0.97, 0.94][i] - 1) * wear * sstep(0.3, 0.6, lum)));
  }
  const cap = BOAT_LOOK.gelcoatMax[0] + (BOAT_LOOK.gelcoatMax[1] - BOAT_LOOK.gelcoatMax[0]) * wear;
  alb = alb.map((c) => c * Math.min(1, cap / Math.max(lumOf(alb), 1e-4)));
  if (wear > 0) {
    const hv = fr(wear * 131.7), hue = hv < 0.33 ? [1, 0.97, 0.9] : hv < 0.66 ? [0.93, 0.96, 1] : [0.99, 0.955, 0.89];
    const k = (1 - BOAT_LOOK.ownWhite + BOAT_LOOK.ownWhite * fr(hv * 7 + own)) / lumOf(hue), t = wear * sstep(0.3, 0.6, lum);
    alb = alb.map((c, i) => c * (1 + (hue[i] * k - 1) * t));
  }
  return alb;
}
export function gelcoatColour(alb0, wear, own, { band = 0, streak = 0, blot = 0, chalk = 1, film = 0 } = {}) {
  let alb = gelcoatTone(alb0, wear, own, band);
  if (wear <= 0) return alb;
  alb = alb.map((c) => c * (1 - wear * (M.streak * streak + M.blot * blot)) * (1 - M.wax * wear * (1 - chalk)));
  return mix3(alb, M.filmInk, M.film * film * wear);
}

export const BOAT_LOOK_WGSL = `
fn blH3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn blN3(p: vec3f) -> f32 { let i = floor(p); let u = fract(p); let s = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(blH3(i), blH3(i + vec3f(1.0, 0.0, 0.0)), s.x), mix(blH3(i + vec3f(0.0, 1.0, 0.0)), blH3(i + vec3f(1.0, 1.0, 0.0)), s.x), s.y),
             mix(mix(blH3(i + vec3f(0.0, 0.0, 1.0)), blH3(i + vec3f(1.0, 0.0, 1.0)), s.x), mix(blH3(i + vec3f(0.0, 1.0, 1.0)), blH3(i + vec3f(1.0, 1.0, 1.0)), s.x), s.y), s.z); }
struct BlS { alb: vec3f, rough: f32, spK: f32, metal: f32 }
// a boat's canvas colour by her own number (BOAT_LOOK.canvas, by the shares)
fn blCanvasOf(own: f32) -> vec3f {
  ${(() => { let a = 0; return BOAT_LOOK.canvas.map(([hex, sh], i) => { a += sh; return i < BOAT_LOOK.canvas.length - 1 ? `if (own < ${a.toFixed(3)}) { return ${v3(hex)}; }` : `return ${v3(hex)};`; }).join(' '); })()}
}
// gelcoat's clean colour by her wear, before any mark (alb0 the paint, band 1 on the stripe): chalked (duller, but no darker: chalk is
// a white powder, so an old hull still reflects about 0.6 and reads light grey in its own shade), a little yellowed, the stripe faded
// toward it; then never toy white (a new boat's no brighter than ${BOAT_LOOK.gelcoatMax[0]} linear, an old one's ${BOAT_LOOK.gelcoatMax[1]}); then each boat's own white,
// a warm cream, a cool grey or a sandy off-white a few per cent under the cap, so the fleet's whites differ boat to boat
fn blGelcoatTone(alb0: vec3f, wear: f32, own: f32, band: f32) -> vec3f {
  var alb = alb0;
  let lum = dot(alb, vec3f(0.2126, 0.7152, 0.0722));
  if (wear > 0.0) {
    alb = mix(alb, mix(vec3f(lum), vec3f(0.62, 0.6, 0.55), 0.45), wear * (0.22 + 0.3 * band));
    alb *= mix(vec3f(1.0), vec3f(0.98, 0.97, 0.94), wear * smoothstep(0.3, 0.6, lum));
  }
  let l = dot(alb, vec3f(0.2126, 0.7152, 0.0722)); let cap = mix(${BOAT_LOOK.gelcoatMax[0].toFixed(3)}, ${BOAT_LOOK.gelcoatMax[1].toFixed(3)}, wear);
  alb *= min(1.0, cap / max(l, 1e-4));
  if (wear > 0.0) {
    let hv = fract(wear * 131.7); let hue = mix(mix(vec3f(1.0, 0.97, 0.9), vec3f(0.93, 0.96, 1.0), step(0.33, hv)), vec3f(0.99, 0.955, 0.89), step(0.66, hv));
    let tint = hue / dot(hue, vec3f(0.2126, 0.7152, 0.0722)) * (${(1 - BOAT_LOOK.ownWhite).toFixed(3)} + ${BOAT_LOOK.ownWhite.toFixed(3)} * fract(hv * 7.0 + own));
    alb *= mix(vec3f(1.0), tint, wear * smoothstep(0.3, 0.6, lum));
  }
  return alb;
}
// gelcoat: alb0 the paint (the hull's colour, its stripe band mixed in: band 1 on it), top0 the rub rail's height (m: where the runs of
// grime start); matte with a gentle sheen. Her clean colour (blGelcoatTone), then the marks of her years darken it under the cap:
// runs of grime down the topsides from the rub rail (narrow, each its own length), blots, the waxed patches, a brown-green film over the
// waterline (BOAT_LOOK.marks: each mark's share at wear 1)
fn blGelcoat(alb0: vec3f, wear: f32, own: f32, lp: vec3f, band: f32, top0: f32) -> BlS {
  var s: BlS; s.alb = blGelcoatTone(alb0, wear, own, band); s.rough = 0.38; s.spK = 0.75; s.metal = 0.0;
  if (wear > 0.0) {
    var alb = s.alb;
    let col = floor(lp.z * 5.0 + own * 40.0); let run = blH3(vec3f(col, own * 17.0, 3.0)); let off = (blH3(vec3f(col, own * 5.0, 9.0)) - 0.5) * 0.5;
    let top = top0 * (0.8 + 0.4 * run); let streak = step(0.7, run) * smoothstep(top - 0.9 * run, top, lp.y) * (1.0 - smoothstep(0.04, 0.16 + 0.2 * run, abs(fract(lp.z * 5.0 + own * 40.0) - 0.5 - off)));
    let blot = smoothstep(0.5, 0.85, blN3(lp * vec3f(1.3, 2.6, 1.3) + vec3f(own * 31.0)));
    // the gelcoat's sheen is still there, unevenly: chalked matte where the sun and the fenders have had it, a soft gloss in the
    // patches a hand has waxed or the dock never touches (orange peel breaks the highlight)
    let chalk = smoothstep(0.3, 0.75, blN3(lp * vec3f(0.9, 1.6, 0.9) + vec3f(own * 23.0)));
    let film = (1.0 - smoothstep(0.05, 0.16 + 0.08 * blN3(lp * vec3f(2.5, 0.5, 2.5) + vec3f(own * 5.0)), lp.y)) * wear;
    alb *= (1.0 - wear * (${M.streak.toFixed(3)} * streak + ${M.blot.toFixed(3)} * blot)) * (1.0 - ${M.wax.toFixed(3)} * wear * (1.0 - chalk));
    alb = mix(alb, vec3f(${M.filmInk.map((c) => c.toFixed(3)).join(', ')}), ${M.film.toFixed(3)} * film);
    s.rough = mix(s.rough, mix(0.28, 0.5, chalk) + 0.05 * blN3(lp * 40.0), wear); s.spK = mix(s.spK, mix(0.8, 0.5, chalk), wear);
    s.alb = alb;
  }
  return s;
}
// the waterline, from the water up (aaY: a pixel in lp.y): under it the antifouling in her own paint (navy, black, red or green; matte,
// seen through the clear water), the wet band the ripples keep wet (wetM: 12-20 cm, ragged, so it stands over the drawn chop; dark
// and glossy), the scum line over it (3 cm on a new boat, 5 cm on an old one), and the contact tone: the shaded tuck where she meets the lake, at least contactPx pixels tall, so
// a hull at 60-200 m still sits in the water
fn blWaterline(s0: BlS, lp: vec3f, wear: f32, own: f32, aaY: f32) -> BlS {
  var s = s0;
  let k = fract(own * 3.7);
  let af = select(select(select(${v3(BOAT_LOOK.antifoul[3])}, ${v3(BOAT_LOOK.antifoul[2])}, k < 0.75), ${v3(BOAT_LOOK.antifoul[1])}, k < 0.6), ${v3(BOAT_LOOK.antifoul[0])}, k < 0.4);
  let under = 1.0 - smoothstep(-0.03 - aaY, -0.03 + aaY, lp.y);
  s.alb = mix(s.alb, af * (0.85 + 0.2 * blN3(lp * vec3f(3.0, 1.0, 3.0) + vec3f(own * 5.0))), under); s.rough = mix(s.rough, 0.7, under); s.spK = mix(s.spK, 0.3, under);
  let lap = ${BOAT_LOOK.wetM[0].toFixed(3)} + ${(BOAT_LOOK.wetM[1] - BOAT_LOOK.wetM[0]).toFixed(3)} * blN3(vec3f(lp.z * 3.0, 0.0, own * 7.0));
  // a band, not a fade: wet to its ragged top (a little darker low down, where the lake never lets it dry), then dry gelcoat
  let wl = (1.0 - smoothstep(lap - 0.012 - aaY, lap + aaY, lp.y)) * mix(0.75, 1.0, 1.0 - clamp(lp.y / lap, 0.0, 1.0)) * (1.0 - under);
  let sw = 0.5 * mix(${BOAT_LOOK.scumM[0].toFixed(3)}, ${BOAT_LOOK.scumM[1].toFixed(3)}, wear);
  let scum = (1.0 - smoothstep(sw - aaY, sw + aaY, abs(lp.y - lap - 0.5 * sw))) * (0.6 + 0.4 * blN3(lp * vec3f(6.0, 1.0, 6.0) + vec3f(own * 3.0)));
  s.alb = mix(s.alb, vec3f(0.17, 0.14, 0.07), 0.75 * scum * (1.0 - under));
  s.alb = s.alb * (1.0 - 0.55 * wl); s.rough = mix(s.rough, 0.12, wl); s.spK = mix(s.spK, 1.0, wl);
  let ct = (1.0 - smoothstep(0.0, max(${BOAT_LOOK.contactM.toFixed(3)}, ${BOAT_LOOK.contactPx.toFixed(2)} * aaY), lp.y)) * (1.0 - under);
  s.alb *= 1.0 - 0.7 * ct; s.spK *= 1.0 - 0.6 * ct;
  return s;
}
// a pontoon's tube: brushed aluminium (a fine grain along it), dulled and oxidised by wear, an olive stain and the scum at the water
fn blTube(lp: vec3f, wear: f32, own: f32, aaY: f32) -> BlS {
  var s: BlS;
  s.alb = vec3f(0.52, 0.53, 0.54) * (0.9 + 0.1 * blN3(lp * vec3f(2.0, 60.0, 0.4))) * (1.0 - 0.15 * wear * blN3(lp * vec3f(1.0, 3.0, 0.6) + vec3f(own * 7.0)));
  s.rough = 0.34 + 0.18 * wear; s.metal = 0.85; s.spK = 0.75;
  let stain = (1.0 - smoothstep(0.02, 0.16 + 0.06 * blN3(vec3f(lp.z * 2.0, 0.0, own * 9.0)), lp.y)) * (0.4 + 0.5 * wear);
  s.alb = mix(s.alb, vec3f(0.16, 0.16, 0.09), stain); s.metal = mix(s.metal, 0.2, stain); s.rough = mix(s.rough, 0.6, stain);
  let ct = 1.0 - smoothstep(0.0, max(${BOAT_LOOK.contactM.toFixed(3)}, ${BOAT_LOOK.contactPx.toFixed(2)} * aaY), lp.y);
  s.alb *= 1.0 - 0.6 * ct;
  return s;
}
// the gelcoat's surface: a moulded hull's long waves in the reflections (the laminate printing through, 0.6 m) and the orange peel's
// fine pebble (2 cm) that breaks the sky and the sun in it; faded out where a pixel covers more than the pebble. Returns the bent
// normal (xyz) and the rough floor (w)
fn blPeel(n: vec3f, world: vec3f, lp: vec3f, own: f32, rough: f32) -> vec4f {
  let fp = max(fwidth(lp.y), max(fwidth(lp.x), fwidth(lp.z)));
  let hb = 0.0022 * blN3(lp * vec3f(1.2, 2.4, 1.6) + vec3f(own * 13.0)) + 0.00035 * blN3(lp * 48.0) * (1.0 - smoothstep(0.006, 0.02, fp));
  return vec4f(bumpN(n, world, hb), max(rough, 0.18 + 0.12 * smoothstep(0.006, 0.03, fp)));
}
// acrylic canvas in its colour: matte, a weave faded to its mean, the folds a little darker; on a worn boat bleached on top, stained in
// its hollows; covered: a cover sewn in panels (a seam down the ridge, one across every 1.3 m, each a doubled lap with its stitch
// shadow), the hem's webbing tabs and snaps every 0.32 m; bimini: the top sewn in panels across her every 0.62 m, the valance a shade
// darker (nv: the part's normal, normalised, unflipped)
fn blCanvas(colour: vec3f, wear: f32, own: f32, lp: vec3f, nv: vec3f, covered: bool, bimini: bool) -> BlS {
  var s: BlS; s.metal = 0.0;
  let wv = abs(fract(vec2f(lp.x, lp.z) * 60.0) - 0.5); let fw = max(fwidth(lp.x * 60.0), 1e-3);
  var alb = colour * (0.9 + 0.12 * blN3(lp * 6.0)) * (1.0 - 0.06 * (1.0 - smoothstep(0.3, 0.6, fw)) * step(min(wv.x, wv.y), 0.12)); s.rough = 0.9; s.spK = 0.15;
  if (wear > 0.0) {
    let lum = dot(alb, vec3f(0.2126, 0.7152, 0.0722)); let up = smoothstep(0.35, 0.8, nv.y);
    alb = mix(alb, vec3f(lum * 1.25 + 0.03) * vec3f(1.0, 0.98, 0.92), wear * (0.3 + 0.3 * up)) * (1.0 - 0.25 * wear * smoothstep(0.55, 0.85, blN3(lp * vec3f(1.5, 3.0, 1.5) + vec3f(own * 3.0))));
    if (covered) {
      let fz = max(fwidth(lp.z), 1e-4); let fx = max(fwidth(lp.x), 1e-4);
      let seamZ = 1.0 - smoothstep(0.012, 0.02 + fz, abs(fract(lp.z / 1.3 + own) - 0.5) * 1.3);
      let seamX = (1.0 - smoothstep(0.012, 0.02 + fx, abs(lp.x))) * up;
      alb *= 1.0 - 0.35 * max(seamZ, seamX) * (1.0 - smoothstep(0.02, 0.08, max(fz, fx)));
      let hem = 1.0 - up; let snap = (1.0 - smoothstep(0.012, 0.02 + fz, abs(fract(lp.z / 0.32) - 0.5) * 0.32)) * hem * (1.0 - smoothstep(0.01, 0.04, fz));
      alb = mix(alb * (1.0 - 0.18 * hem), vec3f(0.5, 0.5, 0.48), snap * 0.8);
    }
  }
  if (bimini) {
    let fz = max(fwidth(lp.z), 1e-4); let up = smoothstep(0.4, 0.8, abs(nv.y)); let fade = 1.0 - smoothstep(0.02, 0.07, fz);
    let lap = abs(fract(lp.z / 0.62 + 0.5 + own) - 0.5) * 0.62;
    let seam = (1.0 - smoothstep(0.01, 0.02 + fz, lap)) * fade; let stitch = (1.0 - smoothstep(0.0, 0.005 + fz, abs(lap - 0.026))) * fade;
    alb *= (1.0 - 0.32 * seam * up) * (1.0 - 0.2 * stitch * up);
    alb *= 1.0 - 0.14 * (1.0 - up);
  }
  s.alb = alb;
  return s;
}
// polished 316 stainless: the sky in it, a darker metal than a mirror (never silver); on a worn boat a film of water spots and the odd tea-stain of rust at a weld
fn blStainless(lp: vec3f, wear: f32, own: f32) -> BlS {
  var s: BlS; s.alb = vec3f(0.64, 0.65, 0.66); s.rough = 0.14; s.metal = 0.95; s.spK = 1.0;
  if (wear > 0.0) {
    let spot = smoothstep(0.55, 0.85, blN3(lp * 40.0 + vec3f(own * 9.0)));
    s.rough = 0.14 + 0.16 * spot + 0.06 * wear; s.alb = mix(s.alb, vec3f(0.55, 0.42, 0.3), 0.25 * wear * smoothstep(0.7, 0.95, blN3(lp * 11.0 + vec3f(own * 4.0))));
  }
  return s;
}
`;
