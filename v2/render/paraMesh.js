// The paraglider and its pilot, built by code from an EN-B wing's published figures (Wikipedia "Paragliding": span 8–12 m, area
// 20–35 m², aspect ratio about 5, the pilot 7–8 m under the canopy on risers of about 0.4 m, main lines of 4–5 m and shorter upper
// lines; ATTRIBUTION.md "The paraglider (facts)"). No maker's shape is traced. Pure: plain arrays, no GPU (render/glider.js uploads
// them; v2/tests/para-mesh.test.mjs reads them).
// Frame: x starboard, y up, z aft (the nose at −z), metres, the origin at the flight model's centre of gravity: the pilot's hips in a
// seated harness. The canopy flies 7.6 m over them (polars.js wingUpM), its lift point (30 % of the chord) over the hips.
// Estimated here, not published: a flat span of 11.2 m and a flat area of 24 m² (aspect 5.2), 45 cells, an elliptical chord to 0.47
// of the root at the tip, the arc (each section turned by 82° × |s|^1.7, which puts the tips 2.4 m under the centre and
// the projected span at 8.8 m), a 15.5 % NACA thickness at the root (11 % at the tip) with 3.5 % camber, each cell's top skin
// bulging 1 % of the chord (± 30 % cell to cell: cellBulge) between its ribs, the trailing edge scalloped 18 mm between them (a soft wave, each rib's point rounded:
// sin², no cusp to read as a saw).
// A vertex: position (3), normal (3), material slot (render/gliderMesh.js SLOT), span s (−1 left tip … 1 right tip; 0 off the
// canopy), chord c (0 the leading edge … 1 the trailing edge). The canopy and the risers swing about the carabiners and the trailing
// edge bends down with each brake in the vertex shader (render/glider.js; the same paraDefl as here); the harness and the pilot do not.
// The lines are not triangles: render/glider.js draws them as ribbons facing the eye, three vec4 a line (LINE).
//   buildParaMesh() → { data: Float32Array, count, tris, runs: { near, proxy, mid, far }, lines: Float32Array, mains (the lines drawn at
//   the mid level, first in the buffer), planform: PARA_PLANFORM, wingY }
//   paraDefl(s, c, brakeL, brakeR) → [dx, dy] (m, in the section's plane): the trailing edge pulled down by its side's brake    pure
//   seatedTargets(k, brakes) → the figure's targets (render/figureRig.js) in this frame (k: 0 seated … 1 standing for the landing)
//   seatedHead(k, out) → the helmet's frame without the figure (its asset still streaming)
//   paraPilotPoints(k) → [head, chest, hips, feet]: the shade and the shadow's capsule (render/glider.js)
import { meshBuilder, helmetAt, visorAt, SLOT, VF } from './gliderMesh.js';
import { DYE } from './gliderLook.js';

const DEG = Math.PI / 180;
export const PARA = Object.freeze({
  flatSpanM: 11.2, flatAreaM2: 24, cells: 45, arcDeg: 82, arcPow: 1.7, ellK: 0.88, sweepM: 0.3, liftAt: 0.3, wingY: 7.6,
  thick: Object.freeze([0.155, 0.11]), camber: 0.035, camberAt: 0.35, bulge: 0.010, bulgeVary: 0.3, bulgeUnder: 0.005, scallopM: 0.018,
  pivot: Object.freeze([0, 0.30, 0]),            // the carabiners: what the canopy, the lines and the risers swing about
  riserTop: Object.freeze([0.25, 0.80, -0.03]),  // where the lines meet the risers (right side)
  rows: Object.freeze([0.12, 0.35, 0.60]),       // the A, B and C lines' chord stations; the brakes at the trailing edge
  defl: Object.freeze({ m: 0.45, from: 0.5, s0: 0.05, s1: 0.6 }),   // the brake's pull (m at the trailing edge), from 50 % of the chord, more outboard
});
// the canopy's colours by span (gliderLook.js DYE): the main cloth cream, a navy centre panel over the middle five cells (inside
// centreS of the half span) and navy tips past tipS (render/glider.js shades them; render/pilotLight.js glows them down on the pilot).
// No chart blue on the canopy: from below, the light through a blue cloth is the sky's own blue, and the wing reads as two slabs
export const PARA_DYE = Object.freeze({ main: DYE.cream, centre: DYE.navy, tip: DYE.navy, centreS: 5 / PARA.cells, tipS: 0.70 });
// a riser's vertex u marking its maillon (steel, not webbing: render/glider.js)
export const RISER_MAILLON = 2;
export const LINE = 12;   // floats a line: (x, y, z, onCanopy) at each end, then (its row: LINE_ROW, its level up the cascade: 0 a main, 1, 2 the
                          // uppers to the canopy) and the canopy end's (s, c)
// the lines' rows, as a maker colour-codes them (the A, B and C rows at PARA.rows, the brakes), and each row's colour (linear: sun-faded
// sheathed Dyneema, matte, in the game's palette): the A lines navy, the B the chart's blue, the C sand, the brakes a faded grey; each
// level's radius up the cascade (m: the mains thickest, the uppers to the canopy thinnest), and the least share of a pixel each level
// covers far off
export const LINE_ROW = Object.freeze({ a: 0, b: 1, c: 2, brake: 3 });
export const LINE_LOOK = Object.freeze({ colour: Object.freeze([DYE.navy, DYE.chart, Object.freeze([0.30, 0.27, 0.20]),
  Object.freeze([0.14, 0.14, 0.15])]), r: Object.freeze([0.0012, 0.0008, 0.0006]),
  minCover: Object.freeze([0.45, 0.3, 0.2]) });   // each level's least coverage of its pixel, however far (render/glider.js fsWire)
const B = PARA.flatSpanM / 2, ARC = PARA.arcDeg * DEG;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the arc: each section's turn at flat span |s| and its place (x out, y down from the centre), integrated once
const ARC_N = 400, ARC_X = new Float64Array(ARC_N + 1), ARC_Y = new Float64Array(ARC_N + 1);
for (let i = 1; i <= ARC_N; i++) { const u = (i - 0.5) / ARC_N, th = ARC * u ** PARA.arcPow; ARC_X[i] = ARC_X[i - 1] + Math.cos(th) * B / ARC_N; ARC_Y[i] = ARC_Y[i - 1] - Math.sin(th) * B / ARC_N; }
const arcAt = (s) => { const u = Math.min(1, Math.abs(s)) * ARC_N, i = Math.min(ARC_N - 1, Math.floor(u)), f = u - i; return [Math.sign(s) * (ARC_X[i] + (ARC_X[i + 1] - ARC_X[i]) * f), ARC_Y[i] + (ARC_Y[i + 1] - ARC_Y[i]) * f]; };
const thetaAt = (s) => ARC * Math.abs(s) ** PARA.arcPow;
// the root chord from the area: ∫ √(1 − k²s²) ds over the span, numerically
const ELL = (() => { let a = 0; for (let i = 0; i < 200; i++) { const s = -1 + (i + 0.5) / 100; a += Math.sqrt(1 - PARA.ellK ** 2 * s * s) / 100; } return a; })();
export const ROOT_CHORD = PARA.flatAreaM2 / (B * ELL);
export const chordAt = (s) => ROOT_CHORD * Math.sqrt(1 - PARA.ellK ** 2 * s * s);
const zLE = (s) => -PARA.liftAt * chordAt(s) + PARA.sweepM * s * s;
const cellF = (s) => { const w = 2 / PARA.cells, f = ((s + 1) / w) % 1; return f < 0 ? f + 1 : f; };
// the section's profile at chord c: the camber line ± the half thickness (fractions of the chord)
function profile(s, c) {
  const t = PARA.thick[0] + (PARA.thick[1] - PARA.thick[0]) * Math.abs(s), m = PARA.camber, p = PARA.camberAt;
  const yt = 5 * t * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
  const yc = c < p ? (m / (p * p)) * (2 * p * c - c * c) : (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * c - c * c);
  return [yc + yt, yc - yt];
}
// a point of the canopy at span s, chord c, h metres out along the section's up; the brake's pull adds along the same plane
function canopyAt(s, c, h) {
  const [ax, ay] = arcAt(s), th = thetaAt(s), ux = Math.sign(s) * Math.sin(th), uy = Math.cos(th);
  const z = zLE(s) + c * chordAt(s) - PARA.scallopM * Math.sin(Math.PI * cellF(s)) ** 2 * c ** 4;
  return [ax + ux * h, PARA.wingY + ay + uy * h, z];
}
// each cell's own bulge: its cloth cut and loaded a little apart from its neighbours' (PARA.bulgeVary of the bulge, by the cell's index)
const cellOf = (s) => Math.min(PARA.cells - 1, Math.floor(((s + 1) / 2) * PARA.cells));
export const cellBulge = (s) => 1 + PARA.bulgeVary * (2 * (((Math.sin(cellOf(s) * 12.9898) * 43758.5453) % 1 + 1) % 1) - 1);
export function canopyTop(s, c) { const ch = chordAt(s), [top] = profile(s, c); return canopyAt(s, c, top * ch + PARA.bulge * cellBulge(s) * ch * Math.sin(Math.PI * cellF(s)) * Math.sin(Math.PI * Math.min(1, c / 0.95)) ** 0.6); }
export function canopyUnder(s, c) { const ch = chordAt(s), [, lo] = profile(s, c); return canopyAt(s, c, lo * ch - PARA.bulgeUnder * ch * Math.sin(Math.PI * cellF(s)) * Math.sin(Math.PI * c) ** 0.8); }
// the brake's pull at (s, c): down the section's up, by its side's brake
export function paraDefl(s, c, brakeL, brakeR) {
  const D = PARA.defl, b = s < 0 ? brakeL : brakeR, d = b * D.m * smooth(D.from, 1, c) ** 1.5 * (0.4 + 0.6 * smooth(D.s0, D.s1, Math.abs(s))), th = thetaAt(s);
  return [-Math.sign(s) * Math.sin(th) * d, -Math.cos(th) * d];
}
// the projected outline (x, z): the root's leading edge, the right tip's leading and trailing edges, the root's trailing edge, the left's
export const PARA_PLANFORM = Object.freeze([[0, zLE(0)], [arcAt(1)[0], zLE(1)], [arcAt(1)[0], zLE(1) + chordAt(1)], [0, zLE(0) + chordAt(0)], [-arcAt(1)[0], zLE(1) + chordAt(1)], [-arcAt(1)[0], zLE(1)]].map(Object.freeze));

// the seat harness's side panels (m, the right side; the left its mirror): a bilinear patch from the back protector's low edge (backLow)
// to the seat's front (seatFront) and from the back protector under the arm (backTop) to the carabiner (cara), bulged out by bulge at its
// middle (the hips' padding); the leg loops round each thigh (their centre on the right, their radius)
export const HARNESS_SIDE = Object.freeze({ backLow: Object.freeze([0.20, -0.10, 0.12]), seatFront: Object.freeze([0.21, -0.14, -0.18]),
  backTop: Object.freeze([0.185, 0.31, 0.19]), cara: Object.freeze([0.195, 0.26, 0.0]), bulge: 0.025,
  loop: Object.freeze({ c: Object.freeze([0.10, -0.01, -0.13]), r: 0.088 }) });
// ── the pilot, seated: the torso leaning back 20°, the thighs on the seat, the shins hanging forward; for the landing (k → 1) standing
// with the legs under the hips. Hands on the brake toggles at the risers; each brake brings its hand down toward the hip ──
const LEAN = 20 * DEG;
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export function seatedTargets(k = 0, brakes = [0, 0]) {
  const q = Math.max(0, Math.min(1, k)), lean = LEAN * (1 - 0.8 * q);
  const hand = (sg, b) => { const t = Math.max(0, Math.min(1, b)); return [sg * (0.25 - 0.04 * t), 0.50 - 0.42 * t, -0.10 - 0.04 * t]; };
  return {
    hip: [0, 0, 0], up: [0, Math.cos(lean), Math.sin(lean)], across: [1, 0, 0],
    hands: [hand(-1, brakes[0]), hand(1, brakes[1])],
    elbowPole: [[-1, -1, 0.3], [1, -1, 0.3]], palm: [[0.3, 0, -1], [-0.3, 0, -1]],
    feet: [lerp([-0.12, -0.52, -0.46], [-0.12, -0.9, 0.02], q), lerp([0.12, -0.52, -0.46], [0.12, -0.9, 0.02], q)],
    kneePole: [[-0.1, 0.4, -1], [0.1, 0.4, -1]], footFwds: [[-0.1, -0.3, -1], [0.1, -0.3, -1]], footTurn: 0.1,
    headLevel: 0.9, headUp: [0, 1, 0], armReach: 1.0,
  };
}
export function seatedHead(k, out) {
  const lean = LEAN * (1 - 0.8 * Math.max(0, Math.min(1, k))), p = [0, 0.64 * Math.cos(lean), 0.64 * Math.sin(lean)];
  const x = [-1, 0, 0], y = [0, 1, 0], z = [0, 0, -1];
  for (let r = 0; r < 3; r++) { out[r * 4] = x[r]; out[r * 4 + 1] = y[r]; out[r * 4 + 2] = z[r]; out[r * 4 + 3] = p[r]; }
  return out;
}
export const paraPilotPoints = (k) => { const q = Math.max(0, Math.min(1, k)); return [[0, 0.66, 0.2], [0, 0.36, 0.12], [0, 0, 0], lerp([0, -0.5, -0.45], [0, -0.92, 0.02], q)]; };

// the lines: per side the A, B and C rows, each four mains from the riser's top that split in two and in two again to 16 attachments on
// the ribs of the lower surface; the brake: one main to the trailing edge, splitting to 8; mains first (the mid level draws only them)
function buildLines() {
  const mains = [], rest = [];
  const ribS = (j, n) => (2 * Math.round(j * 22 / (n - 1)) + 1) / 45;   // the j-th of n attachments, on a rib (45 cells: ribs at odd 45ths)
  const cen = (P) => P.reduce((m, p) => [m[0] + p[0] / P.length, m[1] + p[1] / P.length, m[2] + p[2] / P.length], [0, 0, 0]);
  const toward = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const line = (out, a, b, sc = null, row = 0, lvl = 0) => out.push([a, b, sc, row, lvl]);
  for (const sg of [1, -1]) {
    const R = [sg * PARA.riserTop[0], PARA.riserTop[1], PARA.riserTop[2]];
    // a cascade: the main from R toward the group's centre, then halves of the group in turn; leaves end on the canopy
    const cascade = (pts, t, first, row, lvl) => {
      if (pts.length === 1) { line(rest, first, pts[0].p, pts[0].sc, row, lvl); return; }
      const M = toward(first, cen(pts.map((q) => q.p)), t), h = pts.length / 2;
      return [M, pts.slice(0, h), pts.slice(h)];
    };
    const grow = (from, pts, out, t, row, lvl = 0) => {
      const node = cascade(pts, t, from, row, lvl); if (!node) return;
      const [M, a, b] = node; line(out, from, M, null, row, lvl);
      grow(M, a, rest, 0.5, row, lvl + 1); grow(M, b, rest, 0.5, row, lvl + 1);
    };
    PARA.rows.forEach((c, row) => { for (let g = 0; g < 4; g++) {
      const pts = Array.from({ length: 4 }, (_, j) => { const s = sg * ribS(g * 4 + j, 16); return { p: canopyUnder(s, c), sc: [s, c] }; });
      grow(R, pts, mains, 0.55, row);
    } });
    const tail = Array.from({ length: 8 }, (_, j) => { const s = sg * (0.2 + 0.8 * j / 7), cc = 0.99; return { p: canopyUnder(s, cc), sc: [s, cc] }; });
    grow([R[0], R[1], R[2] + 0.06], tail, mains, 0.55, LINE_ROW.brake);
  }
  const all = [...mains, ...rest], out = new Float32Array(all.length * LINE);
  all.forEach(([a, b, sc, row, lvl], i) => { out.set([...a, 0, ...b, sc ? 1 : 0, row, Math.min(lvl, 2), sc?.[0] ?? 0, sc?.[1] ?? 0], i * LINE); });
  return { lines: out, mains: mains.length };
}

export function buildParaMesh() {
  const { v, grid, tube, loft, run, push, norm } = meshBuilder();
  const N = PARA.cells;
  const S = (i) => -1 + 2 * i, C = (j) => (1 - Math.cos(Math.PI * j)) / 2;   // the grid's span and chord (the chord bunched at the edges)
  const cv = (i, j) => [S(i), C(j)];
  // a tube with flat ends (the harness's back)
  const capped = (a, b, ra, rb, seg, s, long) => {
    tube(a, b, ra, rb, seg, s, long);
    const ax = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), u = norm([long[0] - ax[0] * (long[0] * ax[0] + long[1] * ax[1] + long[2] * ax[2]), long[1] - ax[1] * (long[0] * ax[0] + long[1] * ax[1] + long[2] * ax[2]), long[2] - ax[2] * (long[0] * ax[0] + long[1] * ax[1] + long[2] * ax[2])]);
    const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
    for (const [o, d] of [[a, -1], [b, 1]]) for (let i = 0; i < seg; i++) {
      const r = (t) => [o[0] + u[0] * Math.cos(t) * ra + w[0] * Math.sin(t) * rb, o[1] + u[1] * Math.cos(t) * ra + w[1] * Math.sin(t) * rb, o[2] + u[2] * Math.cos(t) * ra + w[2] * Math.sin(t) * rb];
      const n = ax.map((x) => x * d);
      push(o, n, s); push(r((i / seg) * 2 * Math.PI), n, s); push(r(((i + 1) / seg) * 2 * Math.PI), n, s);
    }
  };
  const lean = [0, Math.cos(LEAN), Math.sin(LEAN)], back = [0, -Math.sin(LEAN), Math.cos(LEAN)];
  const spine = (t, off) => [0, lean[1] * t + back[1] * off, lean[2] * t + back[2] * off];
  // the harness: the seat board's cushion under the thighs, the foam protector under it, the back protector behind the leaning back,
  // the side panels (HARNESS_SIDE) wrapping the hips from the back protector to the seat's front and up to the carabiners, so the pilot
  // sits in the harness, not on a chair; the leg loops round the thighs, the shoulder straps over to the carabiners, the chest strap
  // between them, the carabiners
  function harness(seg) {
    const S = HARNESS_SIDE, lerp3 = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
    grid((i, j) => { const p = lerp3(lerp3(S.backLow, S.seatFront, i), lerp3(S.backTop, S.cara, i), j);
      return [p[0] + S.bulge * Math.sin(Math.PI * i) * Math.sin(Math.PI * j), p[1], p[2]]; }, Math.max(3, seg >> 1), Math.max(2, seg >> 2), () => SLOT.pod);
    if (seg > 8) for (const sg of [1, -1]) {
      const c = [sg * S.loop.c[0], S.loop.c[1], S.loop.c[2]], ring = (t) => [c[0] + S.loop.r * Math.cos(t), c[1] + S.loop.r * Math.sin(t), c[2]];
      for (let k = 0; k < 10; k++) tube(ring(k / 10 * 2 * Math.PI), ring((k + 1) / 10 * 2 * Math.PI), 0.012, 0.004, 4, SLOT.strap, [0, 0, 1]);
    }
    loft([{ z: 0.17, y: -0.15, a: 0.10, b: 0.04 }, { z: 0.11, y: -0.16, a: 0.20, b: 0.06 }, { z: -0.06, y: -0.16, a: 0.21, b: 0.055 },
      { z: -0.26, y: -0.15, a: 0.20, b: 0.045 }, { z: -0.36, y: -0.14, a: 0.15, b: 0.025 }], SLOT.pod, seg);
    loft([{ z: 0.19, y: -0.24, a: 0.07, b: 0.04 }, { z: 0.12, y: -0.29, a: 0.17, b: 0.10 }, { z: -0.08, y: -0.30, a: 0.18, b: 0.11 },
      { z: -0.27, y: -0.25, a: 0.14, b: 0.07 }, { z: -0.35, y: -0.20, a: 0.06, b: 0.035 }], SLOT.chute, seg);
    capped(spine(-0.08, 0.16), spine(0.44, 0.14), 0.17, 0.06, seg + 4, SLOT.pod, [1, 0, 0]);
    const cara = (sg) => [sg * 0.19, PARA.pivot[1], PARA.pivot[2]];
    for (const sg of [1, -1]) {
      const top = spine(0.47, 0.10); top[0] = sg * 0.11;
      tube(top, [sg * 0.17, 0.46, 0.0], 0.022, 0.006, 6, SLOT.strap, [1, 0, 0]); tube([sg * 0.17, 0.46, 0.0], cara(sg), 0.022, 0.006, 6, SLOT.strap, [1, 0, 0]);
      tube([sg * 0.19, -0.10, 0.10], cara(sg), 0.02, 0.006, 6, SLOT.strap, [1, 0, 0]);
      tube([cara(sg)[0], cara(sg)[1] - 0.04, 0], [cara(sg)[0], cara(sg)[1] + 0.05, 0], 0.012, 0.012, 6, SLOT.fitting);
    }
    tube([-0.17, PARA.pivot[1] - 0.02, 0], [0.17, PARA.pivot[1] - 0.02, 0], 0.016, 0.005, 6, SLOT.strap, [0, 1, 0]);
  }
  // the risers: two flat webbings a side from the carabiner to the lines (front A, rear C and the brake's pulley), and at each top the
  // steel maillon the lines hang from (u = RISER_MAILLON: the shader's steel; they swing with the risers)
  function risers(seg, maillons = false) {
    for (const sg of [1, -1]) for (const dz of [-0.025, 0.02]) {
      const t = [sg * PARA.riserTop[0], PARA.riserTop[1], PARA.riserTop[2] + dz];
      tube([sg * 0.19, PARA.pivot[1] + 0.04, dz * 0.4], t, 0.0125, 0.0025, seg, SLOT.riser, [0, 0, 1]);
      if (maillons) tube([t[0], t[1] - 0.012, t[2]], [t[0], t[1] + 0.03, t[2]], 0.008, 0.008, 6, SLOT.riser, null, RISER_MAILLON);
    }
  }
  // the stand-in pilot (the figure's asset still streaming, and the mid level): torso, arms to the toggles, legs forward
  function body(seg) {
    tube(spine(0.02, 0.0), spine(0.44, 0.02), 0.16, 0.10, seg, SLOT.sleeve, [1, 0, 0]);
    for (const sg of [1, -1]) {
      const sh = [sg * 0.19, ...spine(0.44, 0).slice(1)], hand = [sg * 0.25, 0.50, -0.10], el = [sg * 0.32, 0.26, 0.04];
      tube(sh, el, 0.05, 0.045, seg, SLOT.sleeve); tube(el, hand, 0.042, 0.038, seg, SLOT.sleeve);
      const hip = [sg * 0.10, 0, -0.02], knee = [sg * 0.11, -0.05, -0.44], ankle = [sg * 0.12, -0.48, -0.48];
      tube(hip, knee, 0.075, 0.07, seg, SLOT.trouser); tube(knee, ankle, 0.055, 0.05, seg, SLOT.trouser);
      tube([ankle[0], ankle[1] - 0.03, ankle[2] + 0.04], [ankle[0], ankle[1] - 0.05, ankle[2] - 0.16], 0.05, 0.04, seg, SLOT.shoe);
    }
  }

  // ── near: the canopy's top skin (four steps a cell, so each cell bulges between its ribs), the lower skin, the tips' closures ──
  grid((i, j) => canopyTop(S(i), C(j)), N * 4, 20, () => SLOT.cell, { both: false, uv: cv });
  grid((i, j) => canopyUnder(S(i), C(j)), N * 2, 12, () => SLOT.cellUnder, { both: false, flip: true, uv: cv });
  for (const sg of [1, -1]) grid((i, j) => { const a = canopyTop(sg, C(j)), b = canopyUnder(sg, C(j)); return [a[0] + (b[0] - a[0]) * i, a[1] + (b[1] - a[1]) * i, a[2] + (b[2] - a[2]) * i]; }, 2, 12, () => SLOT.cellUnder, { both: false, uv: (i, j) => [sg, C(j)] });
  risers(4, true);
  harness(18);
  grid(helmetAt, 32, 14, () => SLOT.helmet, { both: false, flip: true });
  grid(visorAt, 32, 4, () => SLOT.visor, { both: false });
  const proxyFrom = v.length / VF;
  body(8);
  const near = { first: 0, count: proxyFrom }, proxy = run(proxyFrom);
  // ── mid: the silhouette ──
  const midFrom = v.length / VF;
  grid((i, j) => canopyTop(S(i), C(j)), 30, 6, () => SLOT.cell, { both: false, uv: cv });
  grid((i, j) => canopyUnder(S(i), C(j)), 30, 3, () => SLOT.cellUnder, { both: false, flip: true, uv: cv });
  harness(6);
  grid(helmetAt, 8, 5, () => SLOT.helmet, { both: false, flip: true });
  grid(visorAt, 8, 1, () => SLOT.visor, { both: false });
  body(4);
  const mid = run(midFrom);
  // ── far: the arc and a dot of a pilot ──
  const farFrom = v.length / VF;
  grid((i, j) => canopyTop(S(i), C(j)), 8, 2, () => SLOT.cell, { both: false, uv: cv });
  grid((i, j) => canopyUnder(S(i), C(j)), 8, 1, () => SLOT.cellUnder, { both: false, flip: true, uv: cv });
  tube([0, -0.2, 0], [0, 0.6, 0.1], 0.2, 0.15, 4, SLOT.pod);
  const far = run(farFrom);
  const data = new Float32Array(v), { lines, mains } = buildLines();
  return { data, count: data.length / VF, tris: (near.count + proxy.count) / 3, runs: { near, proxy, mid, far }, lines, mains, planform: PARA_PLANFORM, wingY: PARA.wingY };
}
