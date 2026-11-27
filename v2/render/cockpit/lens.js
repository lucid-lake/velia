// The binoculars as a real thing in the cockpit (owner, 2026-11-27): the console's BINOS and VHF push-buttons and their words go; a
// pair of marine binoculars stands in their place as the binoculars' control, mirroring the throttle lever about the centreline: the
// lever's own housing and stem, mirrored, carry a short stainless bracket, and the glasses sit where the lever's ball is (its height,
// its distance from the centreline), about 1.8 x a real pair, the eyepieces turned to the helm. Each eyepiece is a disc of glass
// ('lens_peek', render/cockpit.js's peek kind) that shows the water ahead magnified, as a pair seen from behind does (the cockpit's
// peek pass copies the frame's centre into a small texture each frame). It takes the old button's roles (roles.tools.binoculars:
// the eyecups are the ring that lights amber while the glasses are up, the armour the cap that glows under the pointer;
// anchors.binos its hit cell's centre), so the rig's hover and lit code and the PRO recess's hit cell work on it unchanged. Pure (no
// DOM, no GPU): it edits a parsed asset before the upload, appending vertices to the planar streams and meshes, nodes and
// materials to the JSON; the mount's meshes are the lever's own, drawn again at -x.
//   addLens(asset)             → { nodes, meshes, verts, at }   (asset: parseCockpit's result; mutated)
//   dropConsoleTools(asset)    hides BINOS's and VHF's buttons and words, drops roles.tools.radio and anchors.vhf, and folds the
//                              bezel and plate triangles that sat behind them (they lie outboard of |x| > 2.35)
import { composeNodes } from './asset.js';

export const LENS = Object.freeze({
  scale: 1.8,      // x a real pair (owner: about 1.8 x): read at the helm's distance
  bino: { barrelR: 0.034, barrelL: 0.13, gap: 0.08, eyeR: 0.026, eyeL: 0.026, rimL: 0.012 },   // m, real: a 7 x 50 pair, about 19 cm long, 15 cm wide
  tilt: 0.3,       // rad: the eyepieces tip up toward the helm's eye (the camera stands above and aft)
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
const builder = () => ({ p: [], n: [], i: [], uv: [] });
// a flat disc facing +z at z (radius r) with uv 0..1 across it (the eyepiece's glass)
function disc(B, { cx = 0, cy = 0, z, r, n = 32 }) {
  const c = B.p.length / 3; B.p.push(cx, cy, z); B.n.push(0, 0, 1); B.uv.push(0.5, 0.5);
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); B.p.push(cx + r * x, cy + r * y, z); B.n.push(0, 0, 1); B.uv.push(0.5 + 0.5 * x, 0.5 + 0.5 * y); }
  for (let i = 0; i < n; i++) B.i.push(c, c + 1 + i, c + 2 + i);
}

// the parts in the glasses' own frame (real size; the group scales them): +z aft (toward the helm), the barrels' axes at y = 0, the
// objectives forward (-z); the bracket under the bridge
function parts() {
  const out = { armour: builder(), rims: builder(), eyecups: builder(), glass: builder(), bracket: builder() };
  const L = LENS.bino, r = L.barrelR, h = L.barrelL / 2;
  for (const s of [-1, 1]) {
    const cx = s * L.gap / 2, ex = cx;   // the eyepieces on the barrels' axes: their glass as large as a real pair's
    cylinder(out.armour, { cx, z0: -h, z1: h, r });
    cylinder(out.rims, { cx, z0: -h - L.rimL, z1: -h + 0.002, r: r * 1.05 });
    cylinder(out.armour, { cx: ex, z0: h - 0.004, z1: h + 0.012, r: L.eyeR * 1.15 });              // the eyepiece's barrel
    cylinder(out.eyecups, { cx: ex, z0: h + 0.012, z1: h + L.eyeL, r: L.eyeR, caps: false });     // the rubber eyecup (a tube)
    disc(out.glass, { cx: ex, z: h + 0.016, r: L.eyeR * 0.86 });                                   // the eyepiece's glass, set in the cup
  }
  box(out.armour, [-L.gap / 2, -r * 0.25, -h * 0.6], [L.gap / 2, r * 0.55, h * 0.4]);   // the bridge
  cylinder(out.rims, { cy: r * 0.75, z0: -0.012, z1: 0.012, r: 0.011 });               // the focus wheel
  box(out.bracket, [-0.012, -r - 0.026, -0.022], [0.012, -r * 0.2, 0.022]);               // the bracket's block under the bridge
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

// the throttle lever's group (its stem's parent) and the node of its ball (the knob anchor's mesh parent)
function leverOf(json) {
  const R = json.roles, N = json.nodes, stem = R.stem, group = N[stem].parent;
  const under = (i, root) => { for (let k = i; k >= 0; k = N[k].parent) if (k === root) return true; return false; };
  // the ball: the mesh under the stem with the highest centre (the stem's rod and collar are lower)
  return { group, stem, under };
}

export function addLens(a) {
  const { json } = a, R = json.roles, A = json.anchors, N = json.nodes;
  const W = composeNodes(N), lv = leverOf(json), knob = A.knob;
  const ball = [W[16 * knob + 12], W[16 * knob + 13], W[16 * knob + 14]];   // the lever's ball, at rest
  const at = [-ball[0], ball[1], ball[2]];
  const add = (n) => { N.push({ name: '', parent: 52, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], r: [0, 0, 0], visible: true, ...n }); return N.length - 1; };
  // the mount: the lever's group mirrored (its housing, boot, stem and collar, drawn again at -x; the ball left out: the glasses
  // take its place), the stem at the lever's rest angle
  const map = new Map(), G0 = N[lv.group];
  map.set(lv.group, add({ name: 'lens-mount', parent: G0.parent, p: [-G0.p[0], G0.p[1], G0.p[2]], q: [...G0.q], s: [...G0.s], r: [...(G0.r ?? [0, 0, 0])] }));
  const ballMeshNodes = new Set();
  for (let i = lv.group + 1; i < N.length && map.size; i++) {
    if (!lv.under(i, lv.group) || map.has(i)) continue;
    const n = N[i]; if (!map.has(n.parent)) continue;
    const isBall = i === knob || lv.under(i, knob) || (json.meshes.some((m) => m.node === i) && Math.hypot(W[16 * i + 12] - ball[0], W[16 * i + 13] - ball[1], W[16 * i + 14] - ball[2]) < 0.02);
    if (isBall) { ballMeshNodes.add(i); continue; }
    map.set(i, add({ parent: map.get(n.parent), p: [...n.p], q: [...n.q], s: [...n.s], r: [...(n.r ?? [0, 0, 0])], visible: n.visible !== false }));
  }
  // the stem at rest (the rig sets the lever's angle on its own stem only)
  const ms = map.get(lv.stem); if (ms != null) { const la = -0.08, h = la / 2; N[ms].r = [la, 0, 0]; N[ms].q = [Math.sin(h), 0, 0, Math.cos(h)]; }
  const mountMeshes = json.meshes.filter((m) => map.has(m.node) && m.node !== lv.group && !ballMeshNodes.has(m.node)).map((m) => ({ ...m, node: map.get(m.node) }));
  // the glasses' group: at the ball, scaled, tipped up toward the helm
  const SC = LENS.scale, tl = LENS.tilt;
  const group = add({ name: 'lens', parent: 52, p: at, s: [SC, SC, SC], r: [-tl, 0, 0], q: [Math.sin(-tl / 2), 0, 0, Math.cos(tl / 2)] });
  const ids = { armour: add({ parent: group }), rims: add({ parent: group }), eyecups: add({ parent: group }), glass: add({ parent: group }), bracket: add({ parent: group }), anchor: add({ parent: group, p: [0, 0, 0.05] }) };
  // materials: the armour (its own, so its hover glow is its own), the brass, the eyepieces' glass (the peek)
  const mat = (m) => { json.materials.push({ type: 'standard', opacity: 1, transparent: false, depthWrite: true, side: 'front', clearcoat: null, clearcoatRoughness: null, ior: null, specularIntensity: null,
    emissive: [0, 0, 0], emissiveIntensity: 1, polygonOffset: false, polygonOffsetFactor: 0, polygonOffsetUnits: 0, map: null, emissiveMap: null, mapSrgb: null, mapImage: null, mapFlipY: null, emissiveMapImage: null, emissiveMapFlipY: null, ...m }); return json.materials.length - 1; };
  const armourMat = mat({ name: 'lens_armour', color: [...LENS.navy], roughness: 0.62, metalness: 0, emissive: [...LENS.glow], emissiveIntensity: 0 });
  const brassMat = mat({ name: 'lens_brass', color: [...LENS.brass], roughness: 0.36, metalness: 1 });
  const glassMat = mat({ name: 'lens_peek', color: [1, 1, 1], roughness: 0.05, metalness: 0 });
  const steel = json.materials.findIndex((m) => m.name === 'ck_stainless_brushed');
  // geometry: append to the planar streams
  const Gp = parts();
  const list = [['armour', armourMat], ['rims', brassMat], ['eyecups', R.ringOff], ['glass', glassMat], ['bracket', steel >= 0 ? steel : brassMat]];
  const n0 = json.layout.vertexCount, i0 = a.indices.length;
  const nv = list.reduce((t, [k]) => t + Gp[k].p.length / 3, 0), ni = list.reduce((t, [k]) => t + Gp[k].i.length, 0);
  const n1 = n0 + nv, streams = json.layout.streams, bytes = { float32x3: 12, float32x2: 8, snorm8x4: 4 };
  let off = 0; const lay = streams.map((st) => { const o = off; off += Math.ceil((bytes[st.format] * n1) / 4) * 4; return { ...st, offset: o, stride: bytes[st.format] }; });
  const vb = new ArrayBuffer(off), old = a.vertices;
  for (let k = 0; k < streams.length; k++) new Uint8Array(vb, lay[k].offset, bytes[streams[k].format] * n0).set(new Uint8Array(old, streams[k].offset, bytes[streams[k].format] * n0));
  const view = (st) => (st.format.startsWith('float32') ? new Float32Array(vb, st.offset, n1 * (st.format.endsWith('x3') ? 3 : 2)) : new Int8Array(vb, st.offset, n1 * 4));
  const S = Object.fromEntries(lay.map((st) => [st.name, view(st)]));
  const ix = new Uint32Array(i0 + ni); ix.set(a.indices);
  let v = n0, k = i0;
  for (const [part, m] of list) {
    const g = Gp[part], vfirst = v, first = k;
    for (let j = 0; j < g.p.length / 3; j++, v++) {
      S.position.set(g.p.slice(3 * j, 3 * j + 3), 3 * v);
      S.normal.set([Math.round(127 * g.n[3 * j]), Math.round(127 * g.n[3 * j + 1]), Math.round(127 * g.n[3 * j + 2]), 0], 4 * v);
      if (S.uv) S.uv.set(g.uv.length ? g.uv.slice(2 * j, 2 * j + 2) : [0, 0], 2 * v);
      if (S.sh) S.sh.set(SH0, 3 * v);
    }
    for (const q of g.i) ix[k++] = vfirst + q;
    json.meshes.push({ node: ids[part], mat: m, first, count: g.i.length, renderOrder: 0, vfirst, vcount: g.p.length / 3 });
  }
  json.meshes.push(...mountMeshes);   // the mount: the lever's own meshes, the same vertices and indices, drawn again at -x
  json.layout = { ...json.layout, vertexCount: n1, streams: lay };
  a.vertices = vb; a.indices = ix; a.streams = S;
  // the binoculars' roles: the eyecups light, the armour glows under the pointer, the hit cell on the glasses
  R.tools.binoculars = { ring: ids.eyecups, cap: ids.armour, capMat: armourMat };
  A.binos = ids.anchor;
  json.lens = { kind: 'bino', at, glassMat };
  return { nodes: map.size + 7, meshes: list.length + mountMeshes.length, verts: nv, at };
}
