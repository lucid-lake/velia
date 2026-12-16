// The light on a pilot hanging under a wing, in the wing's own frame (x starboard, y up, z aft; render/gliderMesh.js): one rule
// for the harness, the helmet and the frame's pilot things (render/glider.js) and the figure (render/gliderPilot.js, its own
// twin of the kayaks' skin pipeline). Pure data and WGSL text; the WGSL needs COMMON (render/kayaks.js: sunVis, sunTint, skyMul,
// skyAdd, skyDesat, sunPerp, LIGHT).
//   - The sun through the sail: a ray from the point toward the key (the sun, its elevation held under KEY.elevDeg) meets the
//     sail's plane; under the planform it keeps the panel's share (sailTransmit: the leading-edge and trailing-edge Dacron tint it blue; the double surface ahead of closeAt
//     passes less), the battens' pockets a darker line, so the sail's shadow edge and its battens cross the body.
//   - The body's own shade: ambient occlusion from capsules round the helmet, the torso, the legs in the pod and the four arm
//     bones, and soft shadows from the helmet and the arms, each keeping a quarter of the sun (BODY: prone, turned upright about
//     the hips with the landing, as render/glider.js pilotRot).
//   - The sky the wing hides: the sky light from above falls by the wing's cover of the hemisphere round the normal, and the
//     sail's lit cloth glows down in its place; the sunlit ground below lights the faces turned down (GROUND albedo); a face turned
//     down sees less of the horizon's sky, and the sky's light keeps more of its blue (KEY: the shade side darker and cooler).
//   sailTransmit(p, s) → [r, g, b]   the sun's share at p through the sail (s: the unit sun in the wing frame)   pure, the WGSL's mirror
//   pilotKey(s) → [x, y, z]          the key the pilot's shade is read along (KEY)   pure, the WGSL's mirror
//   PILOT_LIGHT_WGSL                 fn pilotLight(p, nw, s, k, para): sets sunVis (× it), sunTint, skyMul, skyAdd and skyDesat for the shading that follows;
//                                    fn groundBounce(ny): the ground's light on a face (the wing's own faces turned down take it too)
import { HANG, PILOT, GRIP, PANELS, chordAt, leZ } from './gliderMesh.js';
import { PARA_DYE } from './paraMesh.js';
import { throughTint } from './gliderLook.js';

const DEG = Math.PI / 180;
// the ground's albedo under a pilot (the forest and the lake seen from a few hundred metres) and the wing's cover of the sky above a
// face turned up (the planform seen from the pilot: about half the upper hemisphere's cosine-weighted light)
const GROUND = 0.11, WING_COVER = 0.55;
// the key: the sun the sail's shade is read along, its elevation held at most elevDeg (its bearing kept), so a high sun from ahead
// reaches the pilot under the sail's edge as a low sun would (along the sun itself the double-surfaced leading edge passes 3 % of it);
// the shade side: the share of the sky a face turned fully down loses (the horizon's light the upright figure's sky term gives it:
// from a few hundred metres up it sees the forest), and the share of the land's sky desaturation it keeps (the shade stays cool)
export const KEY = Object.freeze({ elevDeg: 38, below: 0.65, desat: 0.15 });
// the key's direction for the unit sun s (wing frame): s itself up to KEY.elevDeg, else its bearing at that elevation   pure, plKey's mirror
export function pilotKey(s) {
  const e = Math.sin(KEY.elevDeg * DEG); if (s[1] <= e) return s.slice();
  const h = Math.hypot(s[0], s[2]) || 1, c = Math.cos(KEY.elevDeg * DEG);
  return [s[0] / h * c, e, s[2] / h * c];
}
// a cloth's light through it averaged over its panels ([share, tint] pairs), times k
const meanTint = (parts, k) => Object.freeze([0, 1, 2].map((c) => k * parts.reduce((a, [w, t]) => a + w * t[c], 0)));
// the sail's mean glow seen from under it: the sun's share through it over the planform (the double surface's and the film's), in
// the colours of the top's panels by their mean chord shares (gliderMesh.js PANELS: the leading edge's, the trailing edge's, the film's
// between) and the tip panel's span share
const LE_C = PANELS.le0 - PANELS.leTip / 2, TE_C = 1 - PANELS.te, IN = PANELS.tipS;
export const GLOW = meanTint([[IN * LE_C, PANELS.tint.le], [IN * TE_C, PANELS.tint.te], [IN * (1 - LE_C - TE_C), PANELS.tint.film], [1 - IN, PANELS.tint.tip]], 0.16);
// the paraglider's canopy glowing down on its pilot: the sun's share through its cloth (render/glider.js CANOPY.transmit) in its dyes'
// colours by their span shares (paraMesh.js PARA_DYE), over the share of the pilot's sky the canopy fills (about a third)
export const PARA_GLOW = meanTint([[PARA_DYE.centreS, throughTint(PARA_DYE.centre)], [PARA_DYE.tipS - PARA_DYE.centreS, throughTint(PARA_DYE.main)],
  [1 - PARA_DYE.tipS, throughTint(PARA_DYE.tip)]], 0.06);
// the body's capsules (wing frame, prone): [a, b, r]; a sphere where a = b
// (the elbow where the figure's IK puts it: render/gliderPilot.js pilotTargets, v2/tests/glider-pilot.test.mjs)
const sh = PILOT.shoulder, el = [0.436, -0.026, -0.209];
export const BODY = Object.freeze([
  [[0, 0.066, -0.51], [0, 0.066, -0.51], 0.135],   // the helmet
  [[0, -0.03, -0.36], [0, -0.11, 0.12], 0.17],   // the torso in the harness
  [[0, -0.12, 0.18], [0, -0.15, 1.12], 0.13],   // the legs in the pod
  ...[1, -1].flatMap((s) => [[[s * sh[0], sh[1], sh[2]], [s * el[0], el[1], el[2]], 0.055], [[s * el[0], el[1], el[2]], [s * GRIP[0], GRIP[1], GRIP[2]], 0.045]]),
].map((c) => Object.freeze(c.map((v) => (Array.isArray(v) ? Object.freeze(v) : v)))));
// which capsules cast a shadow: the helmet and the arms (the torso's and the legs' capsules are rounder than the harness they stand
// for, so their shadows would land in the wrong places; they only occlude)
const CASTS = BODY.map((_, i) => i === 0 || i >= 3);
// the sail's plane over the pilot (m, wing frame): the keel's height plus the root's mean camber
const SAIL_Y = HANG.keelY + 0.08;
const BATTEN_M = 0.022;

const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the sun's share through the sail at p (JS mirror of pilotSail, the batten's soft edge too)
export function sailTransmit(p, s) {
  if (s[1] <= 1e-3) return [1, 1, 1];
  const t = (SAIL_Y - p[1]) / s[1], x = Math.abs(p[0] + s[0] * t), z = p[2] + s[2] * t, u = x / (HANG.spanM / 2);
  if (t <= 0 || u >= 1) return [1, 1, 1];
  const c = (z - leZ(u)) / chordAt(u);
  if (c <= 0 || c >= 1) return [1, 1, 1];
  const le = PANELS.le0 - PANELS.leTip * u, T = PANELS.transmit, tint = PANELS.tint;
  const k = c < le ? T.le : c > PANELS.te ? T.te : T.film, col = c < le ? tint.le : c > PANELS.te ? tint.te : tint.film;
  const ds = c < HANG.lower.closeAt && u < HANG.lower.spanShare ? PANELS.ds : 1;
  const bd = Math.abs(((u * HANG.battens + 0.5) % 1) - 0.5) / HANG.battens * (HANG.spanM / 2), bat = 0.25 + 0.75 * smoothstep(BATTEN_M * 0.6, BATTEN_M * 1.4, bd);
  return col.map((v) => v * k * ds * bat);
}

const f = (x) => x.toFixed(4), v3 = (a) => `vec3f(${a.map(f).join(', ')})`;
export const PILOT_LIGHT_WGSL = `
// the pilot's light (render/pilotLight.js): the sail's shade, the body's capsules, the wing's cover of the sky and the ground below
fn plRot(q: vec3f, k: f32) -> vec3f {   // nose-up by k × the landing's turn about the hips (render/glider.js pilotRot)
  let a = k * ${f(PILOT.uprightDeg * DEG)}; let d = q - ${v3(PILOT.hips)}; let c = cos(a); let s = sin(a);
  return ${v3(PILOT.hips)} + vec3f(d.x, d.y * c - d.z * s, d.y * s + d.z * c);
}
fn pilotSail(p: vec3f, s: vec3f) -> vec3f {
  if (s.y <= 0.001) { return vec3f(1.0); }
  let t = (${f(SAIL_Y)} - p.y) / s.y; let x = abs(p.x + s.x * t); let z = p.z + s.z * t; let u = x / ${f(HANG.spanM / 2)};
  if (t <= 0.0 || u >= 1.0) { return vec3f(1.0); }
  let ch = ${f(chordAt(1))} * u + ${f(chordAt(0))} * (1.0 - u);
  let c = (z - (${f(HANG.noseZ)} + x * ${f(Math.tan((90 - HANG.noseDeg / 2) * DEG))})) / ch;
  if (c <= 0.0 || c >= 1.0) { return vec3f(1.0); }
  let le = ${f(PANELS.le0)} - ${f(PANELS.leTip)} * u;
  let dac = c < le || c > ${f(PANELS.te)};
  var k = select(${f(PANELS.transmit.film)}, select(${f(PANELS.transmit.te)}, ${f(PANELS.transmit.le)}, c < le), dac);
  let tint = select(${v3(PANELS.tint.film)}, select(${v3(PANELS.tint.te)}, ${v3(PANELS.tint.le)}, c < le), dac);
  if (c < ${f(HANG.lower.closeAt)} && u < ${f(HANG.lower.spanShare)}) { k *= ${f(PANELS.ds)}; }
  let bd = abs(fract(u * ${HANG.battens}.0 + 0.5) - 0.5) / ${HANG.battens}.0 * ${f(HANG.spanM / 2)};
  k *= mix(0.25, 1.0, smoothstep(${f(BATTEN_M * 0.6)}, ${f(BATTEN_M * 1.4)}, bd));
  return tint * k;
}
// the sunlit ground's light on a face whose normal's up is ny (the forest and the lake a few hundred metres down)
fn groundBounce(ny: f32) -> vec3f { return (LIGHT.sun.rgb + LIGHT.sky.rgb) * ${f(GROUND)} * (0.5 - 0.5 * clamp(ny, -1.0, 1.0)); }
// the key's direction (KEY.elevDeg) for the unit sun s
fn plKey(s: vec3f) -> vec3f {
  if (s.y <= ${f(Math.sin(KEY.elevDeg * DEG))}) { return s; }
  let h = normalize(vec3f(s.x, 0.0, s.z) + vec3f(1e-5, 0.0, 0.0));
  return vec3f(h.x * ${f(Math.cos(KEY.elevDeg * DEG))}, ${f(Math.sin(KEY.elevDeg * DEG))}, h.z * ${f(Math.cos(KEY.elevDeg * DEG))});
}
// the shade side's sky: the share a face of up ny keeps (KEY.below)
fn plBelow(ny: f32) -> f32 { return 1.0 - ${f(KEY.below)} * (1.0 - smoothstep(-0.75, 0.15, ny)); }
// the closest point to p on the segment a-b
fn plSeg(p: vec3f, a: vec3f, b: vec3f) -> vec3f { let ba = b - a; return a + ba * clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); }
// a capsule's soft shadow along s: the ray's closest approach to its axis against its radius, the penumbra growing with the
// distance (the sun's disc and the cloth's soft edge); none from the capsule p lies on
fn plShadow(p: vec3f, s: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 {
  if (length(p - plSeg(p, a, b)) < r * 1.08) { return 1.0; }
  // the ray p + s t against the segment: the parameters of the closest pair (two lines), the segment's clamped
  let ba = b - a; let w = p - a; let bb = dot(ba, ba); let sb = dot(s, ba); let den = max(bb - sb * sb, 1e-6);
  let u = clamp((dot(w, ba) - sb * dot(w, s)) / den, 0.0, 1.0); let q = a + ba * u;
  let t = max(dot(q - p, s), 0.0); let d = length(p + s * t - q);
  return mix(0.25, 1.0, smoothstep(r - 0.01 - 0.12 * t, r + 0.01 + 0.12 * t, d)) * step(0.0, dot(q - p, s)) + (1.0 - step(0.0, dot(q - p, s)));
}
// a capsule's ambient occlusion of a face (p, n): a sphere's at the axis's nearest point (Quilez), none from inside it
fn plOcc(p: vec3f, n: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 {
  let d = plSeg(p, a, b) - p; let l = length(d);
  if (l < r * 1.02) { return 0.0; }
  return max(dot(n, d / l), 0.0) * (r * r) / (l * l);
}
// p, nw: the point and its normal in the wing frame; s the unit sun there; k the landing's upright share; para: the paraglider's sun
// share through its canopy (render/glider.js pilotSunShare: the seated pilot has neither the sail's plane nor the prone body), else < 0
fn pilotLight(p: vec3f, nw: vec3f, s: vec3f, k: f32, para: f32) {
  skyDesat = ${f(KEY.desat)};
  // the paraglider's seated pilot: the canopy's shade (para), and its sunlit cloth glowing down from 7 m over the pilot in the dyes'
  // colour (PARA_GLOW, by the sun's height and how far the face turns up); the ground below
  if (para >= 0.0) {
    sunVis *= para; skyMul = plBelow(nw.y);
    skyAdd = groundBounce(nw.y) + sunPerp() * max(s.y, 0.0) * ${v3(PARA_GLOW)} * smoothstep(-0.5, 1.0, nw.y);
    return;
  }
  var vis = 1.0; var occ = 0.0;
${BODY.map(([a, b, r], i) => `  { let a${i} = plRot(${v3(a)}, k); let b${i} = plRot(${v3(b)}, k);${CASTS[i] ? ` vis *= plShadow(p, s, a${i}, b${i}, ${f(r)});` : ''} occ += plOcc(p, nw, a${i}, b${i}, ${f(r)}); }`).join('\n')}
  let ao = clamp(1.0 - occ, 0.35, 1.0);
  let tr = pilotSail(p, plKey(s));
  // the sky: the wing's cover of the hemisphere round the normal, its lit cloth glowing in the covered share
  let cover = ${f(WING_COVER)} * smoothstep(-0.35, 1.0, nw.y);
  let sun0 = sunPerp();   // before sunVis takes the sail's shade: the open sun
  let glow = sun0 * max(s.y, 0.0) * ${v3(GLOW)} * cover;
  let ground = groundBounce(nw.y);
  sunVis *= vis;
  sunTint = tr;
  skyMul = (1.0 - cover) * ao * plBelow(nw.y);
  skyAdd = (glow + ground) * ao;
}
`;
