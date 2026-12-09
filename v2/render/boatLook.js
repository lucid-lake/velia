// The lake's boats in one look: the materials every boat pipeline shares (render/mooredCraft.js, render/smallCraft.js,
// render/paddleWheeler.js), so a boat at her slip, the same boat under way and the big excursion boats read as one fleet. One WGSL
// string (BOAT_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js: bumpN), and the wear rule (wearAt). Pure: no GPU.
//   blH3, blN3              a hash and a value noise (the materials' own, so every pipeline draws the same grain)
//   blGelcoat               a gelcoat by her wear (0 the showroom's terms, 1 a hard-used boat): chalked, yellowed, each boat's own white,
//                           grime runs from the rub rail, blots, the uneven sheen
//   blWaterline             the band where she meets the lake: the wet band the ripples keep wet, the scum line over it
//   blPeel                  the gelcoat's surface: the laminate's long waves and the orange peel, faded by the pixel's size
//   blCanvas                acrylic canvas: a weave faded to its mean, bleached tops, stained hollows, a cover's seams and snaps, a
//                           bimini's panels
//   blStainless             polished 316 stainless mirroring the sky, its water spots and the odd tea-stain at a weld
// Frame: lp is the part's mesh point (y up from her waterline, z aft), metres; own her own number (0-1); wear 0-1.

// A working lake's fleet, never a showroom's: every boat carries wear (her own number between the shares). Inside these boxes (world
// x0, z0, x1, z1: Tahoe City's marina and buoy field, Zephyr Cove's buoys) the older fleet (`share`), elsewhere the newer (`light`).
export const BOAT_WEAR = Object.freeze({ boxes: Object.freeze([Object.freeze([-6000, -27000, 1000, -21000]), Object.freeze([11800, -7600, 14400, -4300])]), share: Object.freeze([0.45, 1]), light: Object.freeze([0.28, 0.62]) });
// a boat's wear from where she lives and her own number (r: { x, z, phase 0-1, kind }); a mooring ball none
export const wearAt = (r) => { if (r.kind === 'ball') return 0; const s = BOAT_WEAR.boxes.some((b) => r.x > b[0] && r.x < b[2] && r.z > b[1] && r.z < b[3]) ? BOAT_WEAR.share : BOAT_WEAR.light; return +(s[0] + (s[1] - s[0]) * r.phase).toFixed(3); };

export const BOAT_LOOK_WGSL = `
fn blH3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn blN3(p: vec3f) -> f32 { let i = floor(p); let u = fract(p); let s = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(blH3(i), blH3(i + vec3f(1.0, 0.0, 0.0)), s.x), mix(blH3(i + vec3f(0.0, 1.0, 0.0)), blH3(i + vec3f(1.0, 1.0, 0.0)), s.x), s.y),
             mix(mix(blH3(i + vec3f(0.0, 0.0, 1.0)), blH3(i + vec3f(1.0, 0.0, 1.0)), s.x), mix(blH3(i + vec3f(0.0, 1.0, 1.0)), blH3(i + vec3f(1.0, 1.0, 1.0)), s.x), s.y), s.z); }
struct BlS { alb: vec3f, rough: f32, spK: f32, metal: f32 }
// gelcoat: alb0 the paint (the hull's colour, its stripe band mixed in: band 1 on it), top the rub rail's height (m: where the runs of
// grime start); matte with a gentle sheen
fn blGelcoat(alb0: vec3f, wear: f32, own: f32, lp: vec3f, band: f32, top0: f32) -> BlS {
  var s: BlS; s.alb = alb0; s.rough = 0.38; s.spK = 0.75; s.metal = 0.0;
  if (wear > 0.0) {
    // seasons in the sun and on the water: the gelcoat chalked (duller, flatter) and a little yellowed, the stripe faded toward it;
    // runs of grime down the topsides from the rub rail (narrow, each its own length); a brown-green film climbing a hand over the
    // waterline
    var alb = s.alb;
    let lum = dot(alb, vec3f(0.2126, 0.7152, 0.0722));
    alb = mix(alb, mix(vec3f(lum), vec3f(0.62, 0.6, 0.52), 0.45), wear * (0.22 + 0.3 * band));
    alb *= mix(vec3f(1.0), vec3f(0.95, 0.93, 0.87) * (0.74 + 0.14 * own), wear * smoothstep(0.3, 0.6, lum));
    // each boat's own white: a warm cream, a cool grey or a sandy off-white, none brighter than a sun-chalked 0.74 of the paint
    let hv = fract(wear * 131.7); let hue = mix(mix(vec3f(1.0, 0.95, 0.82), vec3f(0.84, 0.9, 0.97), step(0.33, hv)), vec3f(0.95, 0.87, 0.72), step(0.66, hv));
    alb *= mix(vec3f(1.0), hue * (0.86 + 0.1 * fract(hv * 7.0)), wear * smoothstep(0.3, 0.6, lum));
    let col = floor(lp.z * 5.0 + own * 40.0); let run = blH3(vec3f(col, own * 17.0, 3.0)); let off = (blH3(vec3f(col, own * 5.0, 9.0)) - 0.5) * 0.5;
    let top = top0 * (0.8 + 0.4 * run); let streak = step(0.7, run) * smoothstep(top - 0.9 * run, top, lp.y) * (1.0 - smoothstep(0.04, 0.16 + 0.2 * run, abs(fract(lp.z * 5.0 + own * 40.0) - 0.5 - off)));
    let blot = smoothstep(0.5, 0.85, blN3(lp * vec3f(1.3, 2.6, 1.3) + vec3f(own * 31.0)));
    alb *= (1.0 - wear * (0.2 * streak + 0.2 * blot)) * (1.0 - 0.1 * wear);
    let film = (1.0 - smoothstep(0.05, 0.2 + 0.1 * blN3(lp * vec3f(2.5, 0.5, 2.5) + vec3f(own * 5.0)), lp.y)) * wear;
    alb = mix(alb, vec3f(0.2, 0.19, 0.11), 0.55 * film);
    // the gelcoat's sheen is still there, unevenly: chalked matte where the sun and the fenders have had it, a soft gloss in the
    // patches a hand has waxed or the dock never touches (orange peel breaks the highlight)
    let chalk = smoothstep(0.3, 0.75, blN3(lp * vec3f(0.9, 1.6, 0.9) + vec3f(own * 23.0)));
    s.rough = mix(s.rough, mix(0.2, 0.46, chalk) + 0.05 * blN3(lp * 40.0), wear); s.spK = mix(s.spK, mix(0.95, 0.5, chalk), wear);
    alb *= 1.0 - 0.07 * wear * (1.0 - chalk);
    s.alb = alb;
  }
  return s;
}
// the waterline: the wet band the ripples keep wet (a hand over the line, ragged), the scum line over it (1.2 cm, wider on an older
// boat), the hull dark and glossy under it where the water laps (aaY: a pixel in lp.y)
fn blWaterline(s0: BlS, lp: vec3f, wear: f32, own: f32, aaY: f32) -> BlS {
  var s = s0;
  let lap = 0.09 + 0.05 * blN3(vec3f(lp.z * 3.0, 0.0, own * 7.0));
  let wl = 1.0 - smoothstep(0.0, lap + aaY, lp.y);
  let sw = 0.012 + 0.03 * wear;
  let scum = (1.0 - smoothstep(sw - aaY, sw + aaY, abs(lp.y - lap - sw))) * (0.55 + 0.45 * blN3(lp * vec3f(6.0, 1.0, 6.0) + vec3f(own * 3.0)));
  s.alb = mix(s.alb, vec3f(0.24, 0.21, 0.13), 0.55 * scum);
  s.alb = s.alb * (1.0 - 0.4 * wl); s.rough = mix(s.rough, 0.12, wl); s.spK = mix(s.spK, 1.0, wl);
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
      alb *= 1.0 - 0.3 * max(seamZ, seamX) * (1.0 - smoothstep(0.02, 0.08, max(fz, fx)));
      let hem = 1.0 - up; let snap = (1.0 - smoothstep(0.012, 0.02 + fz, abs(fract(lp.z / 0.32) - 0.5) * 0.32)) * hem * (1.0 - smoothstep(0.01, 0.04, fz));
      alb = mix(alb * (1.0 - 0.18 * hem), vec3f(0.5, 0.5, 0.48), snap * 0.8);
    }
  }
  if (bimini) {
    let fz = max(fwidth(lp.z), 1e-4); let up = smoothstep(0.4, 0.8, abs(nv.y)); let fade = 1.0 - smoothstep(0.015, 0.06, fz);
    let lap = abs(fract(lp.z / 0.62 + 0.5 + own) - 0.5) * 0.62;
    let seam = (1.0 - smoothstep(0.008, 0.016 + fz, lap)) * fade; let stitch = (1.0 - smoothstep(0.0, 0.004 + fz, abs(lap - 0.022))) * fade;
    alb *= (1.0 - 0.22 * seam * up) * (1.0 - 0.15 * stitch * up);
    alb *= 1.0 - 0.14 * (1.0 - up);
  }
  s.alb = alb;
  return s;
}
// polished 316 stainless: the sky sharp in it; on a worn boat a film of water spots and the odd tea-stain of rust at a weld
fn blStainless(lp: vec3f, wear: f32, own: f32) -> BlS {
  var s: BlS; s.alb = vec3f(0.78, 0.79, 0.81); s.rough = 0.1; s.metal = 0.95; s.spK = 1.0;
  if (wear > 0.0) {
    let spot = smoothstep(0.55, 0.85, blN3(lp * 40.0 + vec3f(own * 9.0)));
    s.rough = 0.1 + 0.16 * spot + 0.06 * wear; s.alb = mix(s.alb, vec3f(0.55, 0.42, 0.3), 0.25 * wear * smoothstep(0.7, 0.95, blN3(lp * 11.0 + vec3f(own * 4.0))));
  }
  return s;
}
`;
