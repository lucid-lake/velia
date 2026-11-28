// The binoculars as a real thing in the cockpit (owner, 2026-11-27): the console's BINOS and VHF push-buttons and their words go; a
// pair of marine binoculars, about 1.8 x a real pair, is the binoculars' control: it lies straight on the deck the winches stand on
// (nothing under it), between the jib winch and the wheel, as far from the centreline as the throttle lever's ball (mirrored), the
// big objectives forward and the small eyepieces with their rubber eyecups aft, toward the helm (owner, 2026-11-27). Each small eyepiece's glass
// ('lens_peek', render/cockpit.js's peek kind) that shows the water ahead magnified, as a pair seen from behind does (the cockpit's
// peek pass copies the frame's centre into a small texture each frame). It takes the old button's roles (roles.tools.binoculars:
// the eyecups are the ring that lights amber while the glasses are up, the armour the cap that glows under the pointer;
// anchors.binos its hit cell's centre), so the rig's hover and lit code and the PRO recess's hit cell work on it unchanged. Pure (no
// DOM, no GPU): it edits a parsed asset before the upload, appending vertices to the planar streams and meshes, nodes and
// materials to the JSON.
//   addLens(asset)             → { nodes, meshes, verts, at }   (asset: parseCockpit's result; mutated)
//   dropConsoleTools(asset)    hides BINOS's and VHF's buttons and words, drops roles.tools.radio and anchors.vhf, and folds the
//                              bezel and plate triangles that sat behind them (they lie outboard of |x| > 2.35)
import { composeNodes } from './asset.js';
import { appendParts } from './append.js';

export const LENS = Object.freeze({
  scale: 1.8,      // x a real pair (owner: about 1.8 x): read at the helm's distance
  bino: { barrelR: 0.033, rearR: 0.021, barrelL: 0.13, gap: 0.078, eyeGap: 0.062, eyeR: 0.017, eyeL: 0.024, rimL: 0.012 },   // m, real: a 7 x 50 pair; the barrels taper to the small eyepieces (rearR, eyeR)   // m, real: a 7 x 50 pair, about 19 cm long, 15 cm wide
  ahead: 0.1,      // m: forward of the winches' row: the middle of the front deck's strip
  left: 0.1,       // m: further outboard (to port) than the ball's mirror, toward the jib winch (owner: "move left a little")
  navy: [0.012, 0.024, 0.06],   // linear: the armour (the brand navy, #1B2B47)
  brass: [0.48, 0.29, 0.076],   // linear: the objective rims (the cockpit's brass)
  glow: [1, 0.434, 0.162],      // the hover glow's colour (the old BINOS cap's)
  bezelX: 2.35,                 // m: the console's bezel and plate triangles wholly outboard of this went with the buttons
});


// a closed cylinder along z from z0 to z1 (radius r, n sides) in a group's frame; pushes into the builder
function cylinder(B, { cx = 0, cy = 0, z0, z1, r, r1 = r, n = 24, caps = true }) {   // r at z0, r1 at z1 (a cone's frustum when they differ)
  const base = B.p.length / 3, slope = (r - r1) / (z1 - z0), nl = Math.hypot(1, slope);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    for (const [z, rr] of [[z0, r], [z1, r1]]) { B.p.push(cx + rr * x, cy + rr * y, z); B.n.push(x / nl, y / nl, slope / nl); }
  }
  for (let i = 0; i < n; i++) { const a = base + 2 * i; B.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  if (!caps) return;
  for (const [z, s, rr] of [[z0, -1, r], [z1, 1, r1]]) {
    const c = B.p.length / 3; B.p.push(cx, cy, z); B.n.push(0, 0, s);
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; B.p.push(cx + rr * Math.cos(a), cy + rr * Math.sin(a), z); B.n.push(0, 0, s); }
    for (let i = 0; i < n; i++) B.i.push(c, c + 1 + (s > 0 ? i : i + 1), c + 1 + (s > 0 ? i + 1 : i));
  }
}
// a box from min to max
function box(B, [x0, y0, z0], [x1, y1, z1]) {
  const F = [[[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]], [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]], [[0, -1, 0], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]]],
    [[0, 0, 1], [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]]], [[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]]];
  for (const [n, q] of F) { const b = B.p.length / 3; for (const v of q) { B.p.push(...v); B.n.push(...n); } B.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
}
const builder = () => ({ p: [], n: [], i: [], uv: [] });
// a flat disc facing +z at z (radius r) with uv 0..1 across it (the eyepiece's glass)
function disc(B, { cx = 0, cy = 0, z, r, n = 32 }) {
  const c = B.p.length / 3; B.p.push(cx, cy, z); B.n.push(0, 0, 1); B.uv.push(0.5, 0.5);
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); B.p.push(cx + r * x, cy + r * y, z); B.n.push(0, 0, 1); B.uv.push(0.5 + 0.5 * x, 0.5 + 0.5 * y); }
  for (let i = 0; i < n; i++) B.i.push(c, c + 1 + i, c + 2 + i);
}

// the parts in the glasses' own frame (real size; the group scales them): +z aft (toward the helm), the barrels' axes at y = 0, the
// objectives forward (-z)
function parts() {
  const out = { armour: builder(), rims: builder(), eyecups: builder(), glass: builder() };
  const L = LENS.bino, h = L.barrelL / 2;
  for (const s of [-1, 1]) {
    const cx = s * L.gap / 2, ex = s * L.eyeGap / 2;
    // the barrel: the big objective forward (-z), tapering aft toward the eyepiece; its axis leans in toward the eyepiece's
    cylinder(out.armour, { cx: (cx + ex) / 2, z0: -h, z1: h, r: L.barrelR, r1: L.rearR });
    cylinder(out.rims, { cx: (cx + ex) / 2, z0: -h - L.rimL, z1: -h + 0.002, r: L.barrelR * 1.05 });     // the objective's brass ring
    cylinder(out.armour, { cx: ex, z0: h - 0.004, z1: h + 0.012, r: L.eyeR * 1.1, r1: L.eyeR });         // the small eyepiece
    cylinder(out.eyecups, { cx: ex, z0: h + 0.012, z1: h + L.eyeL, r: L.eyeR * 1.06, caps: false });     // its rubber eyecup (a tube)
    disc(out.glass, { cx: ex, z: h + 0.018, r: L.eyeR * 0.8 });                                         // the eyepiece's glass (the peek)
  }
  box(out.armour, [-L.gap / 2 + 0.01, -0.006, -h * 0.45], [L.gap / 2 - 0.01, L.rearR * 0.9, h * 0.55]);   // the hinge bridge between them
  const fw = builder(); cylinder(fw, { z0: -0.011, z1: 0.011, r: 0.012 });                                // the focus wheel, its axle across
  for (let k = 0; k < fw.p.length; k += 3) { const x = fw.p[k], z = fw.p[k + 2]; fw.p[k] = z; fw.p[k + 2] = -x + h * 0.25; fw.p[k + 1] += L.rearR * 0.9 + 0.006; const nx = fw.n[k], nz = fw.n[k + 2]; fw.n[k] = nz; fw.n[k + 2] = -nx; }
  for (let k = 0; k < fw.i.length; k++) out.rims.i.push(fw.i[k] + out.rims.p.length / 3);
  out.rims.p.push(...fw.p); out.rims.n.push(...fw.n);
  return out;
}

const identity = (n) => n.p.every((v) => v === 0) && n.q[0] === 0 && n.q[1] === 0 && n.q[2] === 0 && n.s.every((v) => v === 1);

export function dropConsoleTools({ json, streams, indices }, { ids = ['binoculars', 'radio'], fold = true } = {}) {
  const R = json.roles, hide = [];
  for (const id of ids) {
    const ring = R.tools?.[id]?.ring; if (ring == null) continue;
    let g = ring; while (json.nodes[g].parent >= 0 && !identity(json.nodes[json.nodes[g].parent])) g = json.nodes[g].parent;   // the group under the console's frame
    hide.push(g);
  }
  for (const L of R.labels ?? []) if ((L.text === 'BINOS' && ids.includes('binoculars')) || (L.text === 'VHF' && ids.includes('radio'))) hide.push(L.mesh);
  for (const g of hide) json.nodes[g].visible = false;
  if (ids.includes('radio')) { delete R.tools.radio; delete json.anchors.vhf; }
  if (!fold) return { hidden: hide.length, folded: 0 };
  // the bezels and plates behind them (meshes in the console's frame): triangles wholly outboard of bezelX fold to a point
  const P = streams.position;
  let folded = 0;
  for (const m of json.meshes) {
    const nd = json.nodes[m.node]; if (!identity(nd) || !['ck_stainless', 'ck_bezel', ''].includes(json.materials[m.mat].name)) continue;
    for (let k = m.first; k < m.first + m.count; k += 3) {
      const out = [0, 1, 2].every((j) => Math.abs(P[3 * indices[k + j]]) > LENS.bezelX);
      if (out) { indices[k + 1] = indices[k]; indices[k + 2] = indices[k]; folded++; }
    }
  }
  return { hidden: hide.length, folded };
}

export function addLens(a) {
  const { json } = a, R = json.roles, A = json.anchors, N = json.nodes;
  const W = composeNodes(N), knob = 16 * A.knob, wi = 16 * R.winch.jib.at;
  // where: on the front deck the winches stand on (their base's height), between the jib winch and the wheel, as far from the
  // centreline as the throttle lever's ball (mirrored), mid-way across the deck's strip (the winches' row, LENS.ahead forward)
  const deck = W[wi + 13], x = -Math.abs(W[knob + 12]) - LENS.left, z = W[wi + 14] - LENS.ahead;
  // lying on the deck: the barrels rest on their lowest line (the big front and the tapering rear both touch), so the eyepieces dip a
  // little toward the deck as a real pair's do; nothing under them
  const SC = LENS.scale, B = LENS.bino, tl = Math.atan((B.barrelR - B.rearR) / B.barrelL);   // the lean that lays the barrel's underside flat
  const yAxis = deck + SC * ((B.barrelR + B.rearR) / 2 + B.barrelR * 0.05) * Math.cos(tl);   // the objectives' brass rings (5 % proud) touch the deck
  const at = [x, yAxis, z];
  const add = (n) => { N.push({ name: '', parent: 52, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], r: [0, 0, 0], visible: true, ...n }); return N.length - 1; };
  const group = add({ name: 'lens', parent: 52, p: at, s: [SC, SC, SC], r: [tl, 0, 0], q: [Math.sin(tl / 2), 0, 0, Math.cos(tl / 2)] });   // the eyepieces (+z, aft) dip by tl
  const ids = { armour: add({ parent: group }), rims: add({ parent: group }), eyecups: add({ parent: group }), glass: add({ parent: group }), anchor: add({ parent: group, p: [0, 0.02, 0.04] }) };
  // materials: the armour (its own, so its hover glow is its own), the brass, the eyepieces' glass (the peek)
  const mat = (m) => { json.materials.push({ type: 'standard', opacity: 1, transparent: false, depthWrite: true, side: 'front', clearcoat: null, clearcoatRoughness: null, ior: null, specularIntensity: null,
    emissive: [0, 0, 0], emissiveIntensity: 1, polygonOffset: false, polygonOffsetFactor: 0, polygonOffsetUnits: 0, map: null, emissiveMap: null, mapSrgb: null, mapImage: null, mapFlipY: null, emissiveMapImage: null, emissiveMapFlipY: null, ...m }); return json.materials.length - 1; };
  const armourMat = mat({ name: 'lens_armour', color: [...LENS.navy], roughness: 0.62, metalness: 0, emissive: [...LENS.glow], emissiveIntensity: 0 });
  const brassMat = mat({ name: 'lens_brass', color: [...LENS.brass], roughness: 0.36, metalness: 1 });
  const glassMat = mat({ name: 'lens_peek', color: [1, 1, 1], roughness: 0.05, metalness: 0 });
  // geometry: append to the planar streams
  const Gp = parts();
  const list = [['armour', armourMat], ['rims', brassMat], ['eyecups', R.ringOff], ['glass', glassMat]];
  const nv = appendParts(a, list.map(([part, m]) => ({ node: ids[part], mat: m, ...Gp[part] })));
  // the binoculars' roles: the eyecups light, the armour glows under the pointer, the hit cell on the glasses
  R.tools.binoculars = { ring: ids.eyecups, cap: ids.armour, capMat: armourMat };
  A.binos = ids.anchor;
  json.lens = { kind: 'bino', at, glassMat };
  return { nodes: 7, meshes: list.length, verts: nv, at };
}
