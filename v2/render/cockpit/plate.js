// The nameplate (owner, 2026-11-27: one name for the boat ahead and the helm): a small navy plate on the PRO recess's closed cover, her name
// in the transom's own lettering (the gold-leaf italic with a navy ground, render/boat/models.js name_letters), so the console and the
// boat ahead carry one name. Pure geometry (it appends a thin plate to a parsed asset); the lettering is a canvas drawn once
// (drawPlate) and uploaded into the cockpit's spare face texture (render/cockpit.js, kind 'plate': the dial pods are gone in the trim).
//   addPlate(asset)          → { at, w, h }   appends the plate (material 'ck_nameplate', uv 0..1 over its face)
//   drawPlate(canvas)        draws the plate's face into the top PLATE.band of a square canvas
export const PLATE = Object.freeze({
  name: 'Halcyon',
  x: -1.43,        // m: on the PRO recess's closed cover, right of its PRO word: the console's one wide blank face (it hides while PRO is open)
  y: 0.125,       // m: its middle's height
  w: 0.66, h: 0.174, t: 0.012,   // m: its width, height and standoff from the cover
  band: 0.25,     // the share of the square texture the plate's face uses (its aspect, 4:1-ish)
  navy: '#1C2340', gold: '#D1A04A', rule: '#B8893A',
});

import { appendParts } from './append.js';

export function addPlate(a) {
  const { json } = a, P = a.streams.position;
  // the PRO recess's closed cover (roles.cover's first mesh: a flat panel, a little turned): its surface at x, by a line fit
  const cm = json.meshes.find((m) => m.node === json.cover.meshNodes[0]);
  let n = 0, sx = 0, sz = 0, sxx = 0, sxz = 0;
  for (let v = cm.vfirst; v < cm.vfirst + cm.vcount; v++) { const x = P[3 * v], z = P[3 * v + 2]; if (Math.abs(x - PLATE.x) > PLATE.w) continue; n++; sx += x; sz += z; sxx += x * x; sxz += x * z; }
  const k = n > 1 ? (n * sxz - sx * sz) / Math.max(1e-9, n * sxx - sx * sx) : 0, c0 = n ? (sz - k * sx) / n : -1.7;
  const zAt = (x) => c0 + k * x + PLATE.t, zBack = (x) => c0 + k * x - 0.001;
  const x0 = PLATE.x - PLATE.w / 2, x1 = PLATE.x + PLATE.w / 2, y0 = PLATE.y - PLATE.h / 2, y1 = PLATE.y + PLATE.h / 2;
  const nl = Math.hypot(k, 1), N = [-k / nl, 0, 1 / nl];
  json.materials.push({ name: 'ck_nameplate', type: 'standard', color: [1, 1, 1], opacity: 1, transparent: false, depthWrite: true, side: 'front', roughness: 0.35, metalness: 0, clearcoat: null, clearcoatRoughness: null, ior: null,
    specularIntensity: null, emissive: [0, 0, 0], emissiveIntensity: 1, polygonOffset: false, polygonOffsetFactor: 0, polygonOffsetUnits: 0, map: null, emissiveMap: null, mapSrgb: null, mapImage: null, mapFlipY: null, emissiveMapImage: null, emissiveMapFlipY: null });
  const mat = json.materials.length - 1;
  json.nodes.push({ name: 'nameplate', parent: 52, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], r: [0, 0, 0], visible: true });
  const node = json.nodes.length - 1;
  // the face (uv over it: u along x, v top to bottom), and the four edges back to the console (uv on the border)
  const g = { node, mat, p: [], n: [], uv: [], i: [] }, quad = (pts, n, uvs) => { const b = g.p.length / 3; pts.forEach((q, k) => { g.p.push(...q); g.n.push(...n); g.uv.push(...uvs[k]); }); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const F = (x, y) => [x, y, zAt(x)], Bk = (x, y) => [x, y, zBack(x)];
  quad([F(x0, y1), F(x0, y0), F(x1, y0), F(x1, y1)], N, [[0, 0], [0, 1], [1, 1], [1, 0]]);
  const e = [[0.002, 0.5], [0.002, 0.5], [0.002, 0.5], [0.002, 0.5]];
  quad([Bk(x0, y1), F(x0, y1), F(x1, y1), Bk(x1, y1)], [0, 1, 0], e);
  quad([F(x0, y0), Bk(x0, y0), Bk(x1, y0), F(x1, y0)], [0, -1, 0], e);
  quad([Bk(x0, y1), Bk(x0, y0), F(x0, y0), F(x0, y1)], [-1, 0, 0], e);
  quad([F(x1, y1), F(x1, y0), Bk(x1, y0), Bk(x1, y1)], [1, 0, 0], e);
  appendParts(a, [g]);
  json.plate = { at: [PLATE.x, PLATE.y, zAt(PLATE.x)], w: PLATE.w, h: PLATE.h, node };
  return json.plate;
}

export function drawPlate(canvas) {
  const S = canvas.width, H = Math.round(S * PLATE.band), c = canvas.getContext('2d');
  c.clearRect(0, 0, S, S);
  c.fillStyle = PLATE.navy; c.fillRect(0, 0, S, H);
  c.strokeStyle = PLATE.rule; c.lineWidth = Math.max(2, H * 0.05); c.strokeRect(c.lineWidth, c.lineWidth, S - 2 * c.lineWidth, H - 2 * c.lineWidth);
  for (const x of [S * 0.063, S * 0.937]) {
    const y = H / 2, r = H * 0.065;
    c.fillStyle = PLATE.gold; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
    c.strokeStyle = PLATE.navy; c.lineWidth = r * 0.55;
    c.beginPath(); c.moveTo(x - r * 0.65, y + r * 0.4); c.lineTo(x + r * 0.65, y - r * 0.4); c.stroke();
  }
  c.fillStyle = PLATE.gold; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `italic 600 ${Math.round(H * 0.7)}px Georgia, 'Times New Roman', serif`;
  c.fillText(PLATE.name, S / 2, H * 0.54, S * 0.74);
  return { w: S, h: H };
}
