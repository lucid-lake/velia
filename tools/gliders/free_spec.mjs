// The free-flight crafts' specs for Blender (tools/gliders/build_free.py): the hang glider's and the paraglider's surfaces the game's
// figures define (render/gliderMesh.js, render/paraMesh.js: the sail, the canopy, the helmet), sampled as point grids at each level of
// detail, and the figures of the parts Blender models itself (the control frame and its fittings, the harness pod, its zip and
// webbing, the risers and their toggles, the seated harness, the pilot's stand-in limbs). The figures the shaders, the camera and the
// tests read and the drawn skin are one shape.
//   hangSpec() / await paraSpec() → { consts, patches: [{ name, lod, slot, nu, nv, pts, uc, mirror, flip, weld }] } (tools/gliders/sailplane_spec.mjs's form)
import { HANG, PILOT, POD, POD_SUB, POD_ROUND, HANG_PT, GRIP, NOSE, KEEL_POCKET, SLOT, sailTop, sailLower, helmetAt, visorAt, curtainAt } from '../../v2/render/gliderMesh.js';
import { PARA, HARNESS_SIDE, SEAT_LEAN_DEG, canopyTop, canopyUnder } from '../../v2/render/paraMesh.js';
import { grid, r5 } from './sailplane_spec.mjs';
import { seatedFigure } from './seated_figure.mjs';

const pt = (p) => p.map(r5);
const BAY = HANG.battens;
// the top surface's columns in a bay (shares of it from one batten to the next): tighter by the battens, where the cloth rises over
// each batten's pocket and the scallop turns
const BAY_COLS = [0, 0.05, 0.15, 0.3, 0.45, 0.6, 0.75, 0.87, 0.95];
// the batten pockets on the top surface: the cloth raised m over each batten (a soft ridge two columns wide), from c0 to c1 of the
// chord (none over the leading edge's tube or at the trailing edge's free cloth): a millimetre or so, the taut cloth's faint line that
// a raking light picks out, never a rib
export const RIDGE = Object.freeze({ m: 0.0012, c0: 0.06, c1: 0.9 });
const spanCols = () => { const u = []; for (let b = 0; b < BAY; b++) for (const f of BAY_COLS) u.push((b + f) / BAY); u.push(1); return u; };
// the top surface's point at span u and chord c with its batten pockets: lifted along the section's up where a batten runs under it
function topRidged(u, c) {
  const p = sailTop(u, c), f = (u * BAY) % 1, d = Math.min(f, 1 - f) * BAY;   // d: bays to the nearest batten
  const k = Math.max(0, 1 - d / 0.06) ** 2 * (c > RIDGE.c0 && c < RIDGE.c1 ? Math.sin(Math.PI * (c - RIDGE.c0) / (RIDGE.c1 - RIDGE.c0)) ** 0.5 : 0);
  return [p[0], p[1] + RIDGE.m * k * (u < 0.985 ? 1 : 0), p[2]];
}
// a grid over explicit samples (us across, vs along) of f(u, v)
function gridAt(name, lod, slot, f, us, vs, o = {}) {
  const pts = vs.map((v) => us.map((u) => pt(f(u, v)))), uc = vs.map((v) => us.map((u) => (o.uv ? o.uv(u, v) : [0, 0]).map(r5)));
  return { name, lod, slot: Object.keys(SLOT).find((k) => SLOT[k] === slot), nu: us.length - 1, nv: vs.length - 1, pts, uc, mirror: !!o.mirror, flip: !!o.flip, weld: o.weld ?? true, part: null };
}
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

// the hang glider's sail at a level: the top surface, the lower surface, the leading edge's pocket round its tube, the tip's closure
function hangSail(lod, us, nv, lower) {
  const H = HANG, out = [];
  out.push(gridAt('sail', lod, SLOT.film, lod === 'near' ? topRidged : sailTop, us, steps(nv), { uv: (i, j) => [i, j], mirror: true }));
  if (lower) out.push(grid('sail', lod, SLOT.under, (i, j) => sailLower(i * H.lower.spanShare, j), lower[0], lower[1],
    { flip: true, uv: (i, j) => [i * H.lower.spanShare, j * H.lower.closeAt], mirror: true }));
  return out;
}
function hangNear() {
  const H = HANG, out = hangSail('near', spanCols(), 12, [30, 8]);
  // the leading edge's pocket: the sail wrapped round the tube, from the top surface's front over the nose and under to the lower surface
  out.push(grid('sail', 'near', SLOT.dacronLE, (i, j) => { const p = sailTop(i, 0), a = Math.PI / 2 + j * Math.PI * 1.15, r = H.leR * (1 - 0.18 * i);
    return [p[0], p[1] - H.leR + Math.sin(a) * r, p[2] + Math.cos(a) * r - 0.004]; }, 52, 4, { flip: true, uv: (i) => [i, 0], mirror: true }));
  // the tip: the tip wand's thin cloth closing the last station, HANG.tipM deep at its middle (the sail stays a sheet there)
  out.push(grid('sail', 'near', SLOT.dacronTE, (i, j) => {
    const t = sailTop(1, j); return [t[0] + 0.002, t[1] - H.tipM * Math.sin(Math.PI * j) * i, t[2]];
  }, 2, 10, { mirror: true }));
  return out;
}

export function hangSpec() {
  const H = HANG, F = H.frame;
  // the pilot's stand-in limbs (the figure's asset still streaming, and the mid level): from the shoulders to the hands on the
  // basetube, the legs inside the pod
  const limbs = [];
  for (const s of [1, -1]) {
    const sh = [s * PILOT.shoulder[0], PILOT.shoulder[1], PILOT.shoulder[2]], hand = [s * GRIP[0], GRIP[1], GRIP[2]], el = [s * 0.42, -0.10, -0.30];
    limbs.push(['sleeve', sh, el, 0.055, 0.05], ['sleeve', el, hand, 0.045, 0.04], ['glove', [hand[0], hand[1] + 0.01, hand[2] - 0.02], [hand[0], hand[1] - 0.06, hand[2] - 0.05], 0.042, 0.036]);
    const hp = PILOT.hips, hip = [s * 0.09, hp[1], hp[2]], knee = [s * 0.095, hp[1] - 0.01, hp[2] + 0.46], ankle = [s * 0.09, hp[1] - 0.01, hp[2] + 0.86];
    limbs.push(['trouser', hip, knee, 0.07, 0.065], ['trouser', knee, ankle, 0.055, 0.05],
      ['shoe', [ankle[0], ankle[1] - 0.02, ankle[2] - 0.02], [ankle[0], ankle[1] + 0.06, ankle[2] + 0.06], 0.05, 0.045]);
  }
  const patches = [
    ...hangNear(),
    // the full-face helmet in the head's own frame (x the head's left, y up, z the face; the origin the head joint: render/glider.js
    // carries it by the figure's head), its visor and its chin curtain (c = 1: the shader's fabric)
    grid('helmet', 'near', SLOT.helmet, helmetAt, 32, 14, { flip: true }), grid('helmet', 'near', SLOT.visor, visorAt, 32, 3),
    grid('helmet', 'near', SLOT.helmet, curtainAt, 32, 3, { uv: () => [0, 1] }),
    ...hangSail('mid', steps(16), 6, [12, 3]),
    grid('helmet', 'mid', SLOT.helmet, helmetAt, 8, 5, { flip: true }), grid('helmet', 'mid', SLOT.visor, visorAt, 8, 1),
    ...hangSail('far', steps(3), 1, null),
  ];
  return {
    consts: { HANG: { keelY: H.keelY, noseZ: H.noseZ, keelM: H.keelM }, FRAME: F, POD, POD_SUB, POD_ROUND, HANG_PT, NOSE, KEEL_POCKET,
      limbs: limbs.map(([s, a, b, ra, rb]) => [s, pt(a), pt(b), ra, rb]) },
    patches,
  };
}

// ── the paraglider ──
const S_ = (i) => -1 + 2 * i, C_ = (j) => (1 - Math.cos(Math.PI * j)) / 2;   // the grid's span and chord (the chord bunched at the edges)
function paraCanopy(lod, n) {
  const out = [], cv = (i, j) => [S_(i), C_(j)];
  out.push(grid('canopy', lod, SLOT.cell, (i, j) => canopyTop(S_(i), C_(j)), n[0], n[1], { uv: cv }));
  out.push(grid('canopy', lod, SLOT.cellUnder, (i, j) => canopyUnder(S_(i), C_(j)), n[2], n[3], { flip: true, uv: cv }));
  // the tips' closures from the top skin to the lower
  if (lod === 'near') for (const sg of [1, -1]) out.push(grid('canopy', lod, SLOT.cellUnder, (i, j) => {
    const a = canopyTop(sg, C_(j)), b = canopyUnder(sg, C_(j)); return [a[0] + (b[0] - a[0]) * i, a[1] + (b[1] - a[1]) * i, a[2] + (b[2] - a[2]) * i];
  }, 2, 12, { uv: (i, j) => [sg, C_(j)] }));
  return out;
}
// the right leg loop's line round the seated pilot's thigh (tools/gliders/seated_figure.mjs): at HARNESS_SIDE.loop's z, LOOP_N rays from
// its centre, each out to the thigh's own outline across the webbing's width (the widest of its middle and its two edges; a three-ray
// mean, never inside it) plus half the webbing's thickness, so the loop lies flush on the trousers all the way round (the left its mirror)
const LOOP_N = 16, LOOP_OFF = 0.0025, LOOP_W = 0.024;
async function loopLine() {
  const { c, r } = HARNESS_SIDE.loop, F = await seatedFigure();
  const at = [-0.5, 0, 0.5].map((e) => F.ring([c[0], c[1]], c[2] + e * LOOP_W, LOOP_N));
  const R = at[0].map((_, i) => Math.max(...at.map((q) => q[i]).filter(Number.isFinite), 0) || r);
  return R.map((q, i) => {
    const m = Math.max(q, (R[(i + LOOP_N - 1) % LOOP_N] + q + R[(i + 1) % LOOP_N]) / 3) + LOOP_OFF, th = 2 * Math.PI * i / LOOP_N;
    return pt([c[0] + m * Math.cos(th), c[1] + m * Math.sin(th), c[2]]);
  });
}
export async function paraSpec() {
  const N = PARA.cells, patches = [
    ...paraCanopy('near', [N * 4, 15, N * 2, 10]),
    grid('helmet', 'near', SLOT.helmet, helmetAt, 28, 12, { flip: true }), grid('helmet', 'near', SLOT.visor, visorAt, 28, 3),
    ...paraCanopy('mid', [30, 6, 30, 3]),
    grid('helmet', 'mid', SLOT.helmet, helmetAt, 8, 5, { flip: true }), grid('helmet', 'mid', SLOT.visor, visorAt, 8, 1),
    ...paraCanopy('far', [8, 2, 8, 1]),
  ];
  return { consts: { PARA: { pivot: PARA.pivot, riserTop: PARA.riserTop }, HARNESS_SIDE, LOOP: { line: await loopLine(), w: LOOP_W }, leanDeg: SEAT_LEAN_DEG }, patches };
}
