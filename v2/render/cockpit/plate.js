// The nameplate (owner, 2026-11-27: one name for the boat ahead and the helm): a small navy plate on the PRO recess's closed cover, her name
// in the transom's own lettering (the gold-leaf italic with a navy ground, render/boat/models.js name_letters), so the console and the
// boat ahead carry one name. Pure geometry (it appends a thin plate to a parsed asset); the lettering is a canvas drawn once
// (drawPlate) and uploaded into the cockpit's spare face texture (render/cockpit.js, kind 'plate': the dial pods are gone in the trim).
//   addPlate(asset)          → { at, w, h }   appends the plate (material 'ck_nameplate', uv 0..1 over its face)
//   drawPlate(canvas)        draws the plate's face into the top PLATE.band of a square canvas
export const PLATE = Object.freeze({
  name: 'Halcyon',
  x: -1.43,        // m: on the PRO recess's closed cover, right of its PRO word: the console's one wide blank face (it hides while PRO is open)
  y: 0.112,       // m: its middle's height
  w: 0.94, h: 0.334, t: 0.017,   // m: its width, height and standoff from the cover
  band: 0.375,     // the share of the square texture the plate's face uses (its aspect, roughly 3 to 1)
  navy: '#13243a', gold: '#edbf70',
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
  json.nodes.push({ name: 'nameplate', parent: json.nodes[cm.node].parent, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], r: [0, 0, 0], visible: true });
  const node = json.nodes.length - 1;
  // Counterclockwise rounded perimeter with a dark return to the cover.
  const g = { node, mat, p: [PLATE.x, PLATE.y, zAt(PLATE.x)], n: N.slice(), uv: [0.5, 0.5], i: [] };
  const radius = 0.044, steps = 5;
  for (let corner = 0; corner < 4; corner++) {
    const cx = corner === 0 || corner === 3 ? x1 - radius : x0 + radius;
    const cy = corner < 2 ? y1 - radius : y0 + radius;
    for (let j = 0; j <= steps; j++) {
      const angle = (corner + j / steps) * Math.PI / 2;
      const x = cx + radius * Math.cos(angle), y = cy + radius * Math.sin(angle);
      const i = g.p.length / 3, next = corner === 3 && j === steps ? 1 : i + 3;
      g.p.push(x, y, zAt(x), x, y, zAt(x), x, y, zBack(x));
      const side = [Math.cos(angle), Math.sin(angle), 0];
      g.n.push(...N, ...side, ...side);
      g.uv.push((x - x0) / PLATE.w, (y1 - y) / PLATE.h, 0.005, 0.5, 0.005, 0.5);
      g.i.push(0, i, next, i + 1, i + 2, next + 1, next + 1, i + 2, next + 2);
    }
  }
  appendParts(a, [g]);
  json.plate = { at: [PLATE.x, PLATE.y, zAt(PLATE.x)], w: PLATE.w, h: PLATE.h, node };
  return json.plate;
}

export function drawPlate(canvas) {
  const S = canvas.width, H = Math.round(S * PLATE.band), c = canvas.getContext('2d');
  c.clearRect(0, 0, S, S);
  c.save();
  c.scale(S / 384, S / 384);
  const rim = c.createLinearGradient(0, 0, 0, 144);
  for (const [at, color] of [[0, '#f6e3bd'], [0.23, '#92764c'], [0.63, '#51452f'], [1, '#baa47a']]) rim.addColorStop(at, color);
  function inset(x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  }
  c.fillStyle = '#08121a'; c.fillRect(0, 0, 384, 384);
  inset(3, 3, 378, 138, 17, rim);
  inset(7, 7, 370, 130, 14, PLATE.navy);
  inset(16, 65, 352, 67, 9, '#435363');
  inset(17, 65, 350, 64, 8, '#08121a');
  for (const x of [24, 360]) {
    inset(x - 6, 28, 12, 12, 6, rim);
    inset(x - 4, 33, 8, 2, 1, PLATE.navy);
  }
  c.fillStyle = PLATE.gold; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = "italic 600 47px Georgia, 'Times New Roman', serif";
  c.fillText(PLATE.name, 192, 35, 219);
  c.beginPath(); c.moveTo(183, 63); c.lineTo(201, 63); c.lineTo(192, 75); c.fill();
  // The two half turns share N and S, each with 32 px of padding for filtering.
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let row = 0; row < 2; row++) {
    const y = 192 + 96 * row;
    for (let tick = 0; tick <= 36; tick++) {
      const x = 32 + tick * 320 / 36;
      const major = tick % 9 === 0;
      c.fillStyle = major ? '#ffcf80' : '#97b1c3';
      c.fillRect(x - 1, y - 23, 2, major ? 13 : tick % 3 === 0 ? 10 : 5);
      if (major) {
        const label = points[(row * 4 + tick / 9) % 8];
        c.fillStyle = label === 'N' ? '#ffba60' : '#e9f6ff';
        c.font = 'bold 25px sans-serif';
        c.fillText(label, x, y + 9);
      }
    }
  }
  c.restore();
  return { w: S, h: H };
}
