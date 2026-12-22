import { guestMotion, guestShader } from './guestMotion.js';
// The paddle-wheeler's drawing (v2/sim/paddleWheeler.js, v2/render/paddleWheelerMesh.js): one pipeline, 'paddle-solid' (lit, opaque,
// declared in the boat effects' group; the kayaks' lighting: render/kayaks.js COMMON). Steady, one draw a frame: the LOD for her
// distance (near, mid, far; a lite tier never takes near), one instance record. A step between levels cross-fades (paddleWheelerMesh.js
// lodFade): for half a second two draws, both levels, each on its own record, a screen-door dither handing the pixels over. Her
// wheel turns in the vertex shader (the slots >= SLOT.wheel about the axle by her wheel angle); nothing under her own waterline is
// drawn (the water covers it, as for every boat). The window bands are cut into panes by the shader: by day dark glass with the
// sky in it, at night most panes lit warm from inside (a seeded pattern: some cabins dark); the mid LOD's railings are bands the
// shader cuts into posts and two rails.
//   const PR = createPaddleRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier })
//   PR.update(S, { eye, heightAt, sunElevDeg, dt })   once a frame (S: the sim; null: nothing drawn; dt: the frame's time, s)
//   PR.draw(pass, c)                              before the water (the boats' order)
//   PR.drawContact(pass, c)                       after the water: her contact with it (render/boatContact.js; the full tier)
import { COMMON } from './kayaks.js';
import { lodDither, LOD_CUT_WGSL, lodFade, lodFadeState } from './lodCut.js';
import { buildPaddleMeshes, buildPaddle, VF, SLOT, DRAW_M, lodFor, LOD_FADE, WINDOW_BANDS, RAIL_DECKS, SHAPE, PROMENADE } from './paddleWheelerMesh.js';
import { buildPaddleTwo, lodForTwo, SHAPE_TWO, WINDOW_BANDS_TWO, RAIL_DECKS_TWO } from './paddleTwoMesh.js';
import { poseRows } from '../sim/kayak-clip.js';
import { PADDLE, PADDLE_TWO } from '../sim/paddleWheeler.js';
import { navLevel } from '../sim/night.js';
import { BOAT_LOOK_WGSL } from './boatLook.js';
import { createBoatContact, CONTACT_LOOKS } from './boatContact.js';

const REC = 5;   // vec4 per instance record: three rows of her pose, (night, wheel angle, LOD, home: 1 alongside her pier), (the level's screen-door code: render/lodCut.js lodDither, bow surge, 0 0)
export const WINDOW_LIGHT = Object.freeze({ radiance: 0.14, litShare: 0.78, colour: Object.freeze([1.0, 0.72, 0.42]), home: 0.35 });   // the lit panes at full night; home: their share at her pier between runs (the deck lights dimmed, no running lights)
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const NAVY = lin(0x1c2340), CREAM = lin(0xefe6d2), WHEEL = lin(0x9a1d16);
// the two-deck boat's own paint (her operator's photos, reference only): gold stack crowns, a yellow wheel with red buckets
const GOLD = lin(0xb8862b), WHEEL_YELLOW = lin(0xd8a520);
// her paint's wear (render/boatLook.js): a working boat's, out every day of the season; her own number for the gelcoat's grain
export const PADDLE_WEAR = Object.freeze({ '3deck': 0.55, '2deck': 0.5, own: 0.37 });
const v3 = (a, k = 1) => `vec3f(${a.map((x) => (x * k).toFixed(4)).join(', ')})`;
const f = (x) => x.toFixed(3);

// each boat's drawing: her dims, massing, window bands, railed decks, the walls that take the decks' shade, her rub strake's foot, her
// flag's foot, her paint (dark: a black hull and black stacks, the two-deck boat's; crown: the stacks' crowns, else black; wheel: its
// spokes, hub and rims, then its buckets, else dark red), her meshes and her LOD bands
const ao2 = (S, keys) => keys.map((k) => [S[k].y0, S[k].y1]);
export const PADDLE_VARIANTS = Object.freeze({
  '3deck': Object.freeze({ wear: PADDLE_WEAR['3deck'], P: PADDLE, S: SHAPE, WB: WINDOW_BANDS, RD: RAIL_DECKS, cabins: ao2(SHAPE, ['cabin1', 'cabin2', 'pilot']), guardY0: SHAPE.guard.y0, flagY0: SHAPE.flag.y1 - 0.08 - SHAPE.flag.h, dark: false, crown: GOLD,
    build: (lod) => buildPaddle({ lod }), lodFor, ride: Object.freeze([17, 4.2]) }),
  '2deck': Object.freeze({ wear: PADDLE_WEAR['2deck'], P: PADDLE_TWO, S: SHAPE_TWO, WB: WINDOW_BANDS_TWO, RD: RAIL_DECKS_TWO, cabins: ao2(SHAPE_TWO, ['cabin1', 'pilot']), guardY0: SHAPE_TWO.rub.y0, flagY0: SHAPE_TWO.flag.y1 - 0.06 - SHAPE_TWO.flag.h, dark: true, crown: GOLD, wheel: Object.freeze([WHEEL_YELLOW, WHEEL]),
    build: (lod) => buildPaddleTwo({ lod }), lodFor: lodForTwo, ride: Object.freeze([7.5, 2.8]) }),
});
const PADDLE_WGSL = (fs, V = PADDLE_VARIANTS['3deck']) => `${COMMON(fs)}
${BOAT_LOOK_WGSL}
const PW_WEAR = ${V.wear.toFixed(3)}; const PW_OWN = ${PADDLE_WEAR.own.toFixed(3)};
@group(2) @binding(0) var<storage, read> PI_: array<vec4f>;
const AY = ${f(V.P.wheel.y)}; const AZ = ${f(V.P.wheel.z)};
struct PV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) ln: vec3f, @location(4) @interpolate(flat) slot: u32, @location(5) @interpolate(flat) cut: f32 }
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> PV {
  let r0 = PI_[ii * ${REC}u]; let r1 = PI_[ii * ${REC}u + 1u]; let r2 = PI_[ii * ${REC}u + 2u]; let p0 = PI_[ii * ${REC}u + 3u];
  var q = p; var m = n;
  ${guestShader('PI_', 2*REC)}
  ${V.S === SHAPE ? `if (slot == ${SLOT.surge}.0) {
    let speed = PI_[ii * ${REC}u + 4u].y;
    let d = p.z - (${f(V.P.bowZ)});
    let curl = blN3(vec3f(p.x * 2.0, (d - 2.47 * F.cam.w) * 1.6, F.cam.w * 0.85));
    let runup = (1.0 - smoothstep(0.0, 9.0, d)) * (1.0 - smoothstep(0.0, 0.45, p.y));
    q.y = -0.06 + speed * runup * (0.24 + curl * 0.3);
    m = vec3f(p.y, curl, speed);
  }` : ''}
  if (slot > ${SLOT.wheel - 0.5}) {   // the wheel: turned about its axle (x through AY, AZ); its buckets sweep aft under the water
    let a = -p0.y; let c = cos(a); let s = sin(a);
    let d = q.yz - vec2f(AY, AZ);
    q = vec3f(q.x, AY + d.x * c - d.y * s, AZ + d.x * s + d.y * c);
    m = vec3f(m.x, m.y * c - m.z * s, m.y * s + m.z * c);
  }
  if ((slot > ${SLOT.fender - 0.5} && slot < ${SLOT.line + 0.5}) && p0.w < 0.5) { q = vec3f(0.0, -9.0, 0.0); }   // her fenders and lines: only alongside
  let p4 = vec4f(q, 1.0); let n4 = vec4f(m, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: PV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = q; o.ln = m; o.slot = u32(slot + 0.5); o.cut = PI_[ii * ${REC}u + 4u].x; return o;
}
// the glass boat's shade (render/tourBoat.js shadeK): the boat's light term for term, a broken specular
fn shadeP(world: vec3f, n: vec3f, alb: vec3f, rough: f32, metal: f32, spK: f32, ao: f32, visibility: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * visibility; let eSky0 = ambientAt(n); let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay());
  let f0 = mix(vec3f(0.04), alb, metal);
  let diff = alb * (1.0 - metal) / PI * (eSun * nl + eSky * ao);
  var R = reflect(-V, n); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  let fres = f0 + (1.0 - f0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return diff + (skyMirror(R) * ao * fres * (1.0 - 0.8 * rough) + ggxSpec(n, V, s, rough, f0) * eSun) * spK;
}
// the light the decks above and below take from a wall (a baked ambient occlusion by height): darker into each cabin's foot on its
// deck and up under the deck that overhangs it, the hull's topsides under the guards' overhang
fn aoWall(y: f32) -> f32 {
  var a = 1.0;
  ${V.cabins.map(([f0, c0]) => `if (y > ${f(f0 - 0.02)} && y < ${f(c0 + 0.02)}) { a = 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.7, y - ${f(f0)})) - 0.34 * (1.0 - smoothstep(0.0, 1.0, ${f(c0)} - y)); }`).join(' ')}
  if (y < ${f(V.guardY0 + 0.01)}) { a = 1.0 - 0.32 * (1.0 - smoothstep(0.0, 0.6, ${f(V.guardY0)} - y)); }
  return a;
}
// her white paint: the lake's gelcoat at a working boat's wear (render/boatLook.js: chalked, her own off-white, runs of grime under
// the decks' edges from top0), never brighter than a worn boat's
fn pwWhite(lp: vec3f, top0: f32) -> BlS { return blGelcoat(vec3f(0.8, 0.795, 0.77), PW_WEAR, PW_OWN, lp, 0.0, top0); }
// the coordinate along a wall (its side: along her; its end: across her)
fn along(lp: vec3f, ln: vec3f) -> f32 { return select(lp.x, lp.z, abs(ln.x) > abs(ln.z)); }
// Project the sun through the canopy onto the benches and deck. The
// instance's three rotation rows are the columns of the inverse rotation.
fn roofLight(p: vec3f) -> f32 {
  let localSun = mat3x3f(PI_[0].xyz, PI_[1].xyz, PI_[2].xyz) * F.sun.xyz;
  let atRoof = p.xz + localSun.xz * ((${f(SHAPE.deck3.y1 + PROMENADE.eave)} - p.y) / max(0.05, localSun.y));
  let edge = max(abs(atRoof.x) - ${f(PROMENADE.awningX)}, max(${f(PROMENADE.front)} - atRoof.y, atRoof.y - ${f(PROMENADE.back)}));
  return mix(0.08, 1.0, smoothstep(-0.22, 0.22, edge));
}
fn lit(v: PV) -> vec3f {
  let p0 = PI_[3u];
  let night = p0.x; let lp = v.lp; let run = 1.0 - p0.w;
  // the derivatives first (uniform flow): a pixel along a wall and up it
  let u = along(lp, v.ln); let pixelX = fwidth(lp.x);
  let aaU = max(fwidth(u), 1e-4); let aaY = max(fwidth(lp.y), 1e-4);
  if (lp.y < -0.03) { discard; }
  ${V.S === SHAPE ? `if (v.slot == ${SLOT.surge}u) {
    let drift = vec3f(lp.x, lp.y, lp.z - F.cam.w * 2.47);
    let wind = blN3(drift * vec3f(5.0, 6.0, 3.0) + v.ln.y * 2.0);
    let foam = blN3(drift * vec3f(22.0, 25.0, 14.0) + wind * 2.0);
    let lace = 0.42 * wind + 0.36 * foam + 0.22 * v.ln.y + 0.22 * smoothstep(0.04, 0.3, lp.y);
    let scatter = mix(vec3f(0.033, 0.089, 0.112), vec3f(0.68, 0.77, 0.79), smoothstep(0.56, 0.79, lace));
    return scatter * (ambientAt(vec3f(0.0, 1.0, 0.0)) + sunPerp() * max(F.sun.y, 0.0)) / PI;
  }` : ''}
  let V = normalize(F.cam.xyz - v.world);
  var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
  var alb = vec3f(0.78); var rough = 0.4; var metal = 0.0; var emit = vec3f(0.0); var spK = 1.0;
  let lo = blN3(lp * 1.3); let hi = blN3(lp * 19.0);
  let wall = abs(v.ln.y) < 0.5;   // a wall (not a deck, a roof or an underside)
  var ao = select(1.0, aoWall(lp.y), wall);
  var direct = 1.0;
  switch (v.slot) {
    case ${SLOT.hull}u: {   // the topsides in her worn white (rust-tea streaks under the scuppers), the black boot top, then the waterline:
                            // the wet band, the scum line and the contact tone (render/boatLook.js)
      let streak = smoothstep(0.7, 0.92, blN3(vec3f(lp.z * 3.0, lp.y * 0.5, lp.x * 3.0))) * smoothstep(0.3, 1.2, lp.y) * 0.5;
      var g = pwWhite(lp, ${f(V.guardY0)});
      g.alb = g.alb * (0.95 + 0.05 * hi) * (1.0 - 0.08 * streak) + vec3f(0.03, 0.02, 0.01) * streak;
      let boot = 1.0 - smoothstep(1.15 - aaY, 1.15 + aaY, lp.y);
      ${V.dark ? 'g.alb = vec3f(0.035, 0.036, 0.04) * (0.9 + 0.1 * hi) + vec3f(0.02, 0.014, 0.008) * streak; g.rough = 0.42;' : `g.alb = mix(g.alb, vec3f(0.014, 0.019, 0.026) * (0.9 + 0.1 * lo), boot); g.rough = mix(g.rough, 0.5, boot);`}
      g = blWaterline(g, lp, PW_WEAR, PW_OWN, aaY); alb = g.alb; rough = g.rough; spK = g.spK;
      let pe = blPeel(n, v.world, lp, PW_OWN, rough); n = pe.xyz; rough = pe.w;
    }
    case ${SLOT.deck}u: {
      alb = vec3f(0.19, 0.205, 0.195) * (0.93 + 0.07 * lo); rough = 0.83; spK = 0.28;
      ${V.S === SHAPE ? `if (abs(lp.y - ${f(SHAPE.deck3.y1)}) < 0.01) {
        direct = roofLight(lp);
        let row = ${PROMENADE.rows.map(z => 'abs(lp.z - ' + f(z + PROMENADE.seatDepth / 2) + ')').reduce((a, b) => 'min(' + a + ', ' + b + ')')};
        let bench = max(abs(abs(lp.x) - ${f(PROMENADE.seatX)}) - ${f(PROMENADE.halfSeat)}, row - ${f(PROMENADE.seatDepth / 2)});
        ao = 0.55 + 0.45 * smoothstep(-0.1, 0.18, bench);
        let plank = abs(fract(lp.x / 0.16) - 0.5);
        alb *= 1.0 - 0.14 * (1.0 - smoothstep(0.0, 0.06, plank)) * (1.0 - smoothstep(0.03, 0.09, pixelX));
      }` : ''}
    }
    case ${SLOT.coat}u: {
      let warm = (lp.x < 0.0) != (lp.z > 3.0);
      alb = select(vec3f(0.027, 0.16, 0.21), vec3f(0.56, 0.105, 0.034), warm);
      rough = 0.88;
    }
    case ${SLOT.skin}u: { alb = select(vec3f(0.32, 0.14, 0.08), vec3f(0.63, 0.34, 0.2), lp.z > 2.9); rough = 0.65; }
    case ${SLOT.cap}u: { alb = select(vec3f(0.044, 0.032, 0.021), vec3f(0.61, 0.54, 0.39), lp.x > 0.0); rough = 0.87; }
    case ${SLOT.trim}u: { alb = vec3f(0.37,0.018,0.025); rough = 0.45; }
    case ${SLOT.face}u: { alb = vec3f(.63,.32,.18); rough = .74; }
    case ${SLOT.tan}u: { alb = vec3f(.28,.113,.068); rough = .75; }
    case ${SLOT.ochre}u: { alb = vec3f(.91,.39,.045); rough = .8; }
    case ${SLOT.berry}u: { alb = vec3f(.54,.038,.065); rough = .8; }
    case ${SLOT.sea}u: { alb = vec3f(.045,.32,.39); rough = .8; }
    case ${SLOT.night}u: { alb = vec3f(.06,.084,.18); rough = .8; }
    case ${SLOT.linen}u: { alb = vec3f(.86,.82,.73); rough = .8; }
    case ${SLOT.canvas}u: {
      alb = vec3f(0.48, 0.018, 0.024) * (0.92 + 0.08 * hi);
      rough = 0.85; spK = 0.22;
    }
    case ${SLOT.wood}u: {
      alb = vec3f(0.23, 0.084, 0.034) * (0.82 + 0.18 * lo);
      rough = 0.43; spK = 0.68;
      direct = roofLight(lp); ao = mix(0.65, 1.0, direct);
    }
    case ${SLOT.cabin}u: {   // the cabins' white panels: faint seams every 1.5 m
      let seam = 1.0 - smoothstep(0.0, aaU * 1.2 + 0.006, abs(fract(u / 1.5 + 0.5) - 0.5) * 1.5);
      direct = smoothstep(0.45, 0.94, ao);
      let g = pwWhite(lp, 99.0);
      let runnel = smoothstep(.58,.92,blH3(vec3f(floor(u*3.),1.,floor(lp.y/2.6))));
      let dust = (1.-smoothstep(.0,.38,fract(lp.y/2.6)))*(.2+.8*runnel);
      alb = mix(g.alb, vec3f(.26,.20,.16),.19*dust+.08*lo) * (0.95 + 0.05 * hi) * (1.0 - 0.12 * seam); rough = g.rough + 0.05 * lo; spK = g.spK;
    }
    case ${SLOT.window}u: {   // the window bands: regular panes between white mullions; dark glass by day, lit warm at night
      let pw = ${V.S === SHAPE ? '1.05' : '1.5'}; let fr = fract(u / pw); let d = min(fr, 1.0 - fr) * pw;
      // At distance a post only contributes its share of the pane.
      let mull = mix(1.0 - smoothstep(0.045 - aaU, 0.045 + aaU, d), 0.09 / pw, smoothstep(0.035, 0.32, aaU));
      // the band's own top and bottom frame (each band's heights: render/paddleWheelerMesh.js WINDOW_BANDS)
      var fy = 9.0;
      ${V.WB.map(([a, b]) => `if (lp.y > ${f(a - 0.05)} && lp.y < ${f(b + 0.05)}) { fy = min(lp.y - ${f(a)}, ${f(b)} - lp.y); }`).join('\n      ')}
      let rim = mix(1.0 - smoothstep(0.06 - aaY, 0.06 + aaY, fy), 0.09, smoothstep(0.03, 0.30, aaY));
      var frame = max(mull, rim);
      ${V.S === SHAPE ? `// A service bay at the stern breaks the run of saloon windows.
      if (lp.y < 4.45 && lp.z > 10.3) { frame = 1.0; }
      if (lp.y < 7.05 && lp.y > 4.45 && lp.z > 6.2 && lp.z < 8.3) { frame = 1.0; }` : ''}
      // A recessed ribbon of windows sits beneath the continuous deck lip.
      direct = mix(0.18, 0.62, smoothstep(0.0, 0.4, fy));
      ao *= 0.72;
      let pane = floor(u / pw); let level = floor(lp.y / 2.6);
      let h = blH3(vec3f(pane, level, 7.0)); let h2 = blH3(vec3f(pane * 1.7, level, 3.0));
      let on = step(1.0 - ${WINDOW_LIGHT.litShare.toFixed(2)}, h) * step(0.18, blH3(vec3f(floor(pane / 4.0), level, 11.0)));   // whole cabins dark now and then
      alb = mix(vec3f(0.009, 0.022, 0.032) * (0.72 + h2 * 0.48), pwWhite(lp, 99.0).alb, frame); rough = mix(0.04, 0.4, frame); spK = 1.0;
      // Warm spill through the saloon blinds. Leave individual panes dark.
      let blind = smoothstep(.03,.19,fy) * (.43+.57*smoothstep(.08,.34,abs(fr-.45)+h2*.26));
      let glass = vec3f(.019,.027,.031)*(1.-frame)*(.22+h2);
      alb+=glass;
      emit = blind * ${v3(WINDOW_LIGHT.colour)} * ${WINDOW_LIGHT.radiance.toFixed(2)} * max(night, .38*run*(1.-smoothstep(.02,.27,F.sun.y))) * on * (0.6 + 0.8 * h2) * (1.0 - frame) * mix(${WINDOW_LIGHT.home.toFixed(2)}, 1.0, run);
    }
    case ${SLOT.rail}u: { alb = pwWhite(lp, 99.0).alb * (0.95 + 0.05 * hi); rough = 0.42; }
    case ${SLOT.railBand}u: {   // pickets cut out of a band
      var hh = -1.0;
      ${V.RD.map((d) => `if (lp.y > ${f(d - 0.02)} && lp.y < ${f(d + V.S.railH + 0.04)}) { hh = lp.y - ${f(d)}; }`).join('\n      ')}
      let spacing = ${V.S === SHAPE ? '0.23' : '1.6'};
      let fr = fract(u / spacing); let dp = min(fr, 1.0 - fr) * spacing;
      // A rail thinner than a sample must never expand to fill the whole
      // opening. Reduce it into the fascia as the gap falls below two pixels.
      let fade = 1.0 - smoothstep(0.16, 0.5, aaY);
      let wy = 0.035 * fade; let wp = ${V.S === SHAPE ? 0.017 : 0.025} * fade * (1.0 - smoothstep(0.15, 0.6, aaU));
      let keep = hh >= 0.0 && fade > 0.0 && (hh > ${f(V.S.railH)} - wy * 2.0 || abs(hh - ${f(V.S.railH / 2)}) < 0.5 * wy || dp < wp);
      if (!keep) { discard; }
      alb = pwWhite(lp, 99.0).alb; rough = 0.42;
    }
    case ${SLOT.dark}u: { alb = vec3f(0.03, 0.031, 0.034) * (0.9 + 0.2 * lo); rough = 0.5; }
    case ${SLOT.crown}u: {   // the stacks' flared crowns in her paint (V.crown: the two-deck boat's gold, a weathered enamel, never a polished
                             // brass), sooted on the lip
      alb = ${v3(V.crown ?? [0.03, 0.031, 0.034])} * (0.88 + 0.2 * lo) * (1.0 - 0.45 * smoothstep(${f(V.S.stacks.y1 + V.S.stacks.crownH * 0.7)}, ${f(V.S.stacks.y1 + V.S.stacks.crownH)}, lp.y));
      rough = 0.42 + 0.12 * hi; metal = ${V.crown ? '0.35' : '0.0'}; spK = 0.8;
    }
    case ${SLOT.fender}u: {   // white marine vinyl, its moulded rib, scuffed grey where it rubs; wet and greened at its foot
      alb = vec3f(0.62, 0.62, 0.6) * (0.9 + 0.1 * hi); rough = 0.4; spK = 0.7;
      alb = mix(alb, vec3f(0.3, 0.3, 0.29), 0.5 * smoothstep(0.55, 0.85, blN3(lp * vec3f(9.0, 3.0, 9.0))));
      alb = mix(alb, vec3f(0.2, 0.21, 0.15), 0.5 * (1.0 - smoothstep(0.3, 0.45, lp.y)));
    }
    case ${SLOT.line}u: {   // double-braid nylon, sun-greyed, the braid's twill
      let braid = abs(fract((lp.x + lp.z) * 70.0 + lp.y * 70.0) - 0.5); alb = vec3f(0.6, 0.58, 0.52) * (0.82 + 0.3 * braid); rough = 0.88; spK = 0.18;
    }
    case ${SLOT.stack}u: {
      alb = vec3f(0.03, 0.031, 0.034) * (0.9 + 0.2 * lo);
      rough = 0.54;
    }
    case ${SLOT.under}u: { alb = vec3f(0.66, 0.66, 0.64) * (0.95 + 0.05 * lo); rough = 0.6; ao = select(1.0, 0.62, v.ln.y < -0.5); }   // the decks' undersides (shaded: a deck over them), the roofs
    case ${SLOT.flag}u: {   // a plain flag: navy, a cream stripe across its middle (no ensign, no marks)
      let fv = (lp.y - ${f(V.flagY0)}) / ${f(V.S.flag.h)};
      let stripe = 1.0 - smoothstep(0.11 - aaY, 0.11 + aaY, abs(fv - 0.5));
      alb = mix(${v3(NAVY)}, ${v3(CREAM, 0.85)}, stripe); rough = 0.85; spK = 0.3;
    }
    case ${SLOT.lensW}u: { alb = vec3f(0.55); rough = 0.1; emit = vec3f(1.0, 0.95, 0.85) * 6.0 * night * run; }
    case ${SLOT.lensR}u: { alb = vec3f(0.3, 0.035, 0.03); rough = 0.1; emit = vec3f(1.0, 0.22, 0.16) * 6.0 * night * run; }
    case ${SLOT.lensG}u: { alb = vec3f(0.035, 0.26, 0.09); rough = 0.1; emit = vec3f(0.2, 1.0, 0.45) * 6.0 * night * run; }
    case ${SLOT.guard}u: {   // the decks' fascias and the wheel's beams: white, a navy rub strake low on the guards
      let g = pwWhite(lp, 99.0);
      let runnel = smoothstep(.58,.92,blH3(vec3f(floor(u*3.),1.,floor(lp.y/2.6))));
      let dust = (1.-smoothstep(.0,.38,fract(lp.y/2.6)))*(.2+.8*runnel);
      alb = mix(g.alb, vec3f(.26,.20,.16),.19*dust+.08*lo) * (0.95 + 0.05 * hi); rough = g.rough;
      let rub = step(${f(V.guardY0 - 0.01)}, lp.y) * (1.0 - smoothstep(${f(V.guardY0 + 0.13)} - aaY, ${f(V.guardY0 + 0.13)} + aaY, lp.y));
      let belt = select(0.0, 0.46, lp.y > ${f(V.guardY0 + 0.35)} && abs(v.ln.y) < 0.5);
      ${V.S === SHAPE ? `if (abs(v.ln.y) < 0.5 && (lp.y > 4.44 || rub > 0.5)) {
        alb = vec3f(.51,.016,.028) * (.9 + .1 * lo);
      }` : `alb = mix(alb, ${v3(NAVY)} * 1.2, max(belt, rub));`}
    }
    case ${SLOT.wheel}u: {   // the wheel: worn paint (V.wheel: the 46 m boat's dark red; the two-deck boat's yellow spokes, hub and rims
                             // with red buckets), wet low down (just out of the water)
      let rr = length(lp.yz - vec2f(AY, AZ)); let bucket = smoothstep(${f(V.P.wheel.r - 0.37)}, ${f(V.P.wheel.r - 0.33)}, rr);
      alb = mix(${v3((V.wheel ?? [WHEEL, WHEEL])[0], 0.9)}, ${v3((V.wheel ?? [WHEEL, WHEEL])[1], 0.9)}, bucket) * (0.85 + 0.2 * lo) * (0.92 + 0.08 * hi); rough = mix(0.14, 0.5, smoothstep(0.2, 1.6, lp.y)); spK = 0.9;
    }
    case ${SLOT.wheelDark}u: { alb = vec3f(0.05, 0.05, 0.055); rough = 0.3; metal = 0.6; }
    default: {}
  }
  ${V.S === SHAPE ? `// Dull the enamel where runoff collects below trim and along the waterline.
  if (v.slot == ${SLOT.hull}u || v.slot == ${SLOT.cabin}u || v.slot == ${SLOT.guard}u || v.slot == ${SLOT.trim}u || v.slot == ${SLOT.wheel}u) {
    let drip = blN3(lp * vec3f(6.0, 0.49, 6.0));
    let patina = smoothstep(0.5, 0.87, 0.78 * drip + 0.22 * hi);
    alb *= (0.78 + 0.19 * lo + 0.11 * hi) * (1.0 - 0.19 * patina);
    alb = mix(alb, vec3f(0.19, 0.123, 0.071), (0.07 + 0.26 * patina) * smoothstep(0.3, 0.89, lo));
    rough = min(0.93, rough + 0.065 + 0.16 * patina);
    spK *= 0.66 - 0.18 * drip;
    if (v.slot == ${SLOT.hull}u) {
      let wear = smoothstep(0.34, 0.86, 0.78 * lo + 0.22 * hi);
      let coat = 1.0 - smoothstep(1.26, 1.59, lp.y + hi * 0.14);
      alb = mix(alb, vec3f(0.048, 0.046, 0.041), coat * 0.63 * wear);
      ao *= 0.60 + 0.31 * smoothstep(0.12, 0.61, lp.y - 0.22 * lo);
    }
  }` : ''}
  return shadeP(v.world, n, alb, rough, metal, spK, ao, direct) + emit;
}
// the level's cross-fade (render/lodCut.js): v.cut is the level's screen-door code
${LOD_CUT_WGSL}@fragment fn fs(v: PV) -> @location(0) vec4f {
  if (lodCut(v.pos.xy, v.cut)) { discard; }
  return finish(lit(v), v.pos.xy, v.world);
}`;

export function createPaddleRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full', variant = '3deck' }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const V = PADDLE_VARIANTS[variant] ?? PADDLE_VARIANTS['3deck'];
  const motion = guestMotion(), base = REC * 4 * 2;
  const mesh = V === PADDLE_VARIANTS['3deck'] ? buildPaddleMeshes(motion) : paddleMeshesOf(V);
  const vb = device.createBuffer({ label: 'paddle-mesh', size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vb, 0, mesh.data);
  const inst = new Float32Array(base + motion.length);   // record 0 the level she takes, record 1 the level she leaves while she fades
  const ibuf = device.createBuffer({ label: 'paddle-instance', size: inst.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: 'paddle', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
  const mod = reg.shader(V === PADDLE_VARIANTS['3deck'] ? 'paddle' : 'paddle-2deck', PADDLE_WGSL(frameStruct, V));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  reg.add('paddle-solid', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const lite = tier !== 'full', drawM = lite ? DRAW_M.lite : DRAW_M.full;
  const contact = lite ? null : createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat,
    name: V === PADDLE_VARIANTS['3deck'] ? 'paddle' : 'paddle-2deck', max: 1, look: CONTACT_LOOKS.paddle });
  const stats = { lod: null, from: null, fade: 1, distM: null, calls: 0, triangles: 0, tier };
  const rows = new Float32Array(12);
  const LV = lodFadeState(), last = { eye: [0, 0], at: [0, 0] };
  let shown = false, occupied = false;
  const lodIdx = (l) => (l === 'near' ? 0 : l === 'mid' ? 1 : 2);
  function update(S, { eye, heightAt, sunElevDeg = 90, dt = 0, head = null } = {}) {
    shown = false;
    if (!S) { stats.lod = null; stats.from = null; LV.band = null; contact?.commit(0); return; }
    const b = S.boat, d = Math.hypot(b.x - eye[0], b.z - eye[2]);
    occupied = !b.home || !!b.boarding;
    stats.distM = Math.round(d);
    if (d > drawM) { stats.lod = null; stats.from = null; LV.band = null; contact?.commit(0); return; }
    // a camera cut or her own jump (a respawn, the first birth's shift) takes the level at once
    const cut = Math.hypot(eye[0] - last.eye[0], eye[2] - last.eye[1]) > LOD_FADE.cutM || Math.hypot(b.x - last.at[0], b.z - last.at[1]) > LOD_FADE.cutM;
    last.eye[0] = eye[0]; last.eye[1] = eye[2]; last.at[0] = b.x; last.at[1] = b.z;
    lodFade(LV, d, { dt, pick: V.lodFor, lite, cut });
    // her ride on the drawn water: the mean of four points (her ends and her guards), a 300 t hull's pitch and roll a share of the slope;
    // Tessie's hit adds its own roll (v2/sim/paddleWheeler.js PADDLE_HIT)
    const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), [L2, B2] = V.ride;
    const yb = heightAt(b.x + fx * L2, b.z + fz * L2), ys = heightAt(b.x - fx * L2, b.z - fz * L2), yS = heightAt(b.x - fz * B2, b.z + fx * B2), yP = heightAt(b.x + fz * B2, b.z - fx * B2);
    poseRows({ x: b.x, y: (yb + ys + yS + yP) / 4, z: b.z, yaw: -b.heading, pitch: Math.atan2(yb - ys, 2 * L2) * 0.6, roll: Math.atan2(yS - yP, 2 * B2) * 0.45 - (b.heel ?? 0) }, rows);   // a hit's roll (the sim's heel, + starboard down; poseRows' roll + lifts starboard)
    inst.set(rows, 0);
    inst[12] = navLevel(sunElevDeg); inst[13] = b.wheel; inst[14] = lodIdx(LV.band); inst[15] = b.home ? 1 : 0; inst[16] = lodDither(LV, LV.band);
    inst[17] = b.home ? 0 : Math.min(1, (b.v ?? 0) / 4);
    if (LV.from) { inst.copyWithin(REC * 4, 0, REC * 4); inst[REC * 4 + 14] = lodIdx(LV.from); inst[REC * 4 + 16] = lodDither(LV, LV.from); }
    const moving = occupied && motion.length && (LV.band === 'near' || LV.from === 'near');
    if (moving) {
      let sight = null;
      if (head && head[1]>.65) {
        const x=head[0]-b.x, z=head[2]-b.z;
        if (Math.hypot(x,z)<85) sight = {x:x*Math.cos(b.heading)+z*Math.sin(b.heading), z:z*Math.cos(b.heading)-x*Math.sin(b.heading)};
      }
      motion.update(inst,base,S.t ?? 0,sight);
    }
    device.queue.writeBuffer(ibuf, 0, inst, 0, moving ? inst.length : LV.from ? REC * 8 : REC * 4);
    if (contact) { const zc = (V.P.bowZ + V.P.transomZ) / 2; contact.set(0, { x: b.x - fx * zc, y: (yb + ys + yS + yP) / 4, z: b.z - fz * zc, heading: b.heading, halfL: (V.P.transomZ - V.P.bowZ) / 2, halfB: V.P.hullBeam / 2, v: b.v }); contact.commit(1); }
    shown = true; stats.lod = LV.band; stats.from = LV.from; stats.fade = +LV.k.toFixed(3); stats.night = +inst[12].toFixed(2); stats.y = +((yb + ys + yS + yP) / 4).toFixed(3);
  }
  function draw(pass, c) {
    if (!shown) { stats.calls = 0; stats.triangles = 0; return; }
    pass.setPipeline(reg.get('paddle-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    stats.calls = 0; stats.triangles = 0;
    drawLevel(pass, c, LV.band, 0);
    if (LV.from) drawLevel(pass, c, LV.from, 1);   // the level she leaves, on its own record
  }
  function drawLevel(pass, c, l, ii) {
    const run = mesh.runs[l];
    const count = occupied ? run.count : (run.empty ?? run.count);
    pass.draw(count, 1, run.first, ii);
    c.calls++; c.triangles += count / 3; stats.calls++; stats.triangles += count / 3;
  }
  function drawContact(pass, c) { if (shown) contact?.draw(pass, c); }
  return { update, draw, drawContact, stats, mesh, variant, get pose() { return shown ? rows : null; } };
}

// a variant's LODs in one vertex set: { data, runs: { near, mid, far: { first, count } } }
export function paddleMeshesOf(V) {
  const parts = { near: V.build('near'), mid: V.build('mid'), far: V.build('far') };
  const data = new Float32Array(Object.values(parts).reduce((k, a) => k + a.length, 0)), runs = {};
  let o = 0;
  for (const [k, a] of Object.entries(parts)) { data.set(a, o); runs[k] = { first: o / VF, count: a.length / VF }; o += a.length; }
  return { data, runs };
}
