// The binoculars as a real thing in the cockpit (owner, 2026-11-27): the console's BINOS and VHF push-buttons and their words go;
// a pair of marine binoculars (?lens=mono: a short brass-and-navy monocular) rests in a low stainless cradle on the front deck the
// winches stand on, between the jib winch and the wheel, as far from the centreline as the throttle lever's ball (mirrored), low
// enough never to cover the water or the boat ahead. It
// is the binoculars' control: it takes the old button's roles (roles.tools.binoculars: the eyecups are the ring that lights amber
// while the glasses are up, the armour the cap that glows under the pointer; anchors.binos its hit cell's centre), so the rig's
// hover and lit code and the PRO recess's hit cell work on it unchanged. Pure (no DOM, no GPU): it edits a parsed asset before the
// upload, appending its vertices to the planar streams and its meshes, nodes and materials to the JSON.
//   addLens(asset, { kind })   kind 'bino' (default) | 'mono'  → { nodes, meshes, verts, at }   (asset: parseCockpit's result; mutated)
//   dropConsoleTools(asset)    hides BINOS's and VHF's buttons and words, drops roles.tools.radio and anchors.vhf, and folds the
//                              bezel and plate triangles that sat behind them (they lie outboard of |x| > 2.35)
import { composeNodes } from './asset.js';

export const LENS = Object.freeze({
  bino: { barrelR: 0.036, barrelL: 0.155, gap: 0.086, eyeR: 0.02, eyeL: 0.03, rimL: 0.012 },   // m: a 7 x 50 pair: about 20 cm long, 16 cm wide
  mono: { barrelR: 0.03, barrelL: 0.19, eyeR: 0.018, eyeL: 0.028, rimL: 0.014 },             // m: a short spyglass, about 23 cm
  seat: 0.004,     // m: the glasses sit this far into the cradle (no float)
  cradle: 0.008,   // m: the barrels' clearance over the deck: they lie in a low stainless cradle that hugs them, no legs showing
  ahead: 0.1,      // m: forward of the winches' row: the middle of the front deck's strip
  navy: [0.012, 0.024, 0.06],   // linear: the armour (the brand navy, #1B2B47)
  brass: [0.48, 0.29, 0.076],   // linear: the objective rims (the cockpit's brass)
  glow: [1, 0.434, 0.162],      // the hover glow's colour (the old BINOS cap's)
  bezelX: 2.35,                 // m: the console's bezel and plate triangles wholly outboard of this went with the buttons
});

const SH0 = [0, 0.2, 0.35];   // the sh attribute where the geometry has none (asset.js note)

// a closed cylinder along z from z0 to z1 (radius r, n sides) in a group's frame; pushes into the builder
function cylinder(B, { cx = 0, cy = 0, z0, z1, r, n = 24, caps = true }) {
  const base = B.p.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    for (const z of [z0, z1]) { B.p.push(cx + r * x, cy + r * y, z); B.n.push(x, y, 0); }
  }
  for (let i = 0; i < n; i++) { const a = base + 2 * i; B.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  if (!caps) return;
  for (const [z, s] of [[z0, -1], [z1, 1]]) {
    const c = B.p.length / 3; B.p.push(cx, cy, z); B.n.push(0, 0, s);
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; B.p.push(cx + r * Math.cos(a), cy + r * Math.sin(a), z); B.n.push(0, 0, s); }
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
const builder = () => ({ p: [], n: [], i: [] });

// the parts in the glasses' own frame: +z aft (toward the helm), y up from the mount's top, the objectives forward (-z)
function parts(kind) {
  const out = { armour: builder(), rims: builder(), eyecups: builder(), cradle: builder() };
  const C = LENS.cradle, saddle = (x0, x1) => { for (const z of [-0.05, 0.05]) box(out.cradle, [x0, -C, z - 0.016], [x1, 0.022, z + 0.016]); };
  if (kind === 'mono') {
    const L = LENS.mono, r = L.barrelR, h = L.barrelL / 2;
    cylinder(out.armour, { cy: r, z0: -h, z1: h, r });
    cylinder(out.rims, { cy: r, z0: -h - L.rimL, z1: -h + 0.002, r: r * 1.06 });
    cylinder(out.rims, { cy: r, z0: h - 0.02, z1: h - 0.008, r: r * 1.04, caps: false });   // a brass band near the eye end
    cylinder(out.eyecups, { cy: r, z0: h, z1: h + L.eyeL, r: L.eyeR });
    saddle(-r * 0.8, r * 0.8);
  } else {
    const L = LENS.bino, r = L.barrelR, h = L.barrelL / 2;
    for (const s of [-1, 1]) {
      const cx = s * L.gap / 2;
      cylinder(out.armour, { cx, cy: r, z0: -h, z1: h, r });
      cylinder(out.rims, { cx, cy: r, z0: -h - L.rimL, z1: -h + 0.002, r: r * 1.05 });
      cylinder(out.eyecups, { cx: s * L.gap * 0.36, cy: r * 1.1, z0: h, z1: h + L.eyeL, r: L.eyeR });
    }
    box(out.armour, [-L.gap / 2, r * 0.7, -h * 0.55], [L.gap / 2, r * 1.6, h * 0.35]);   // the bridge and its focus wheel's housing
    cylinder(out.rims, { cy: r * 1.75, z0: -0.012, z1: 0.012, r: 0.011 });               // the focus wheel
    saddle(-L.gap / 2 - r * 0.7, L.gap / 2 + r * 0.7);
  }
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

export function addLens(a, { kind = 'bino' } = {}) {
  const { json } = a, R = json.roles, A = json.anchors, N = json.nodes;
  // where: on the front deck the winches stand on (their base's height), between the jib winch and the wheel, as far from the
  // centreline as the throttle lever (its ball's x, mirrored), mid-way across the deck's strip (the winches' row, 0.1 m forward)
  const W = composeNodes(N), wi = 16 * R.winch.jib.at, lv = 16 * (A.knob ?? R.stem);
  const deckY = W[wi + 13], at = [-Math.abs(W[lv + 12]), deckY + LENS.cradle - LENS.seat, W[wi + 14] - LENS.ahead];
  const add = (n) => { N.push({ name: '', parent: 52, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], r: [0, 0, 0], visible: true, ...n }); return N.length - 1; };
  const parent = N[R.winch.jib.at].parent >= 0 ? 52 : 52;
  const group = add({ name: 'lens', parent, p: at, r: [0, Math.PI / 2, 0], q: [0, Math.SQRT1_2, 0, Math.SQRT1_2] });   // lying athwartships: the helm sees its profile, eyepieces inboard, the brass objectives outboard
  const ids = { armour: add({ parent: group }), rims: add({ parent: group }), eyecups: add({ parent: group }), cradle: add({ parent: group }), anchor: add({ parent: group, p: [0, 0.03, 0] }) };
  // materials: the armour (its own, so its hover glow is its own), the brass
  const mat = (m) => { json.materials.push({ type: 'standard', opacity: 1, transparent: false, depthWrite: true, side: 'front', clearcoat: null, clearcoatRoughness: null, ior: null, specularIntensity: null,
    emissive: [0, 0, 0], emissiveIntensity: 1, polygonOffset: false, polygonOffsetFactor: 0, polygonOffsetUnits: 0, map: null, emissiveMap: null, mapSrgb: null, mapImage: null, mapFlipY: null, emissiveMapImage: null, emissiveMapFlipY: null, ...m }); return json.materials.length - 1; };
  const armourMat = mat({ name: 'lens_armour', color: [...LENS.navy], roughness: 0.62, metalness: 0, emissive: [...LENS.glow], emissiveIntensity: 0 });
  const brassMat = mat({ name: 'lens_brass', color: [...LENS.brass], roughness: 0.36, metalness: 1 });
  // geometry: append to the planar streams
  const G = parts(kind);
  const steel = json.materials.findIndex((m) => m.name === 'ck_stainless_brushed');
  const list = [['armour', armourMat], ['rims', brassMat], ['eyecups', R.ringOff], ['cradle', steel >= 0 ? steel : brassMat]];
  const n0 = json.layout.vertexCount, i0 = a.indices.length;
  const nv = list.reduce((t, [k]) => t + G[k].p.length / 3, 0), ni = list.reduce((t, [k]) => t + G[k].i.length, 0);
  const n1 = n0 + nv, streams = json.layout.streams, bytes = { float32x3: 12, float32x2: 8, snorm8x4: 4 };
  let off = 0; const lay = streams.map((st) => { const o = off; off += Math.ceil((bytes[st.format] * n1) / 4) * 4; return { ...st, offset: o, stride: bytes[st.format] }; });
  const vb = new ArrayBuffer(off), old = a.vertices;
  for (let k = 0; k < streams.length; k++) new Uint8Array(vb, lay[k].offset, bytes[streams[k].format] * n0).set(new Uint8Array(old, streams[k].offset, bytes[streams[k].format] * n0));
  const view = (st) => (st.format.startsWith('float32') ? new Float32Array(vb, st.offset, n1 * (st.format.endsWith('x3') ? 3 : 2)) : new Int8Array(vb, st.offset, n1 * 4));
  const S = Object.fromEntries(lay.map((st) => [st.name, view(st)]));
  const ix = new Uint32Array(i0 + ni); ix.set(a.indices);
  let v = n0, k = i0;
  for (const [part, m] of list) {
    const g = G[part], vfirst = v, first = k;
    for (let j = 0; j < g.p.length / 3; j++, v++) {
      S.position.set(g.p.slice(3 * j, 3 * j + 3), 3 * v);
      S.normal.set([Math.round(127 * g.n[3 * j]), Math.round(127 * g.n[3 * j + 1]), Math.round(127 * g.n[3 * j + 2]), 0], 4 * v);
      if (S.uv) S.uv.set([0, 0], 2 * v);
      if (S.sh) S.sh.set(SH0, 3 * v);
    }
    for (const q of g.i) ix[k++] = vfirst + q;
    json.meshes.push({ node: ids[part], mat: m, first, count: g.i.length, renderOrder: 0, vfirst, vcount: g.p.length / 3 });
  }
  json.layout = { ...json.layout, vertexCount: n1, streams: lay };
  a.vertices = vb; a.indices = ix; a.streams = S;
  // the binoculars' roles: the eyecups light, the armour glows under the pointer, the hit cell on the glasses
  R.tools.binoculars = { ring: ids.eyecups, cap: ids.armour, capMat: armourMat };
  A.binos = ids.anchor;
  json.lens = { kind, at };
  return { nodes: 6, meshes: 4, verts: nv, at };
}
