// The Rubicon Point light: the small wooden light on the cliff at D.L. Bliss, among the conifers, about 12 ft (3.7 m) tall
// (built 1916, dark since about 1921; restored 2001 and 2017). As the park's photos show it: a square tower of unpainted
// boards weathered silver-grey to brown, its walls tapering to the top, a hip roof of shakes with a small metal-capped vent
// at its peak, no lantern room and no glass, a plain door toward the lake, on a granite footing. Every piece is a box, a
// tapered box's faces or the roof's faces; drawn by render/landmarks.js's own pipeline (kind 6: the plain colour, trimmed by
// night; kind 5: the stone), no new pipeline. Its own chunk: main.js imports it only for a start
// on its level (v2/terrain/region.js levelKeyOfBirth: the tahoe-west region's Rubicon level), as the tea house's parts.
// Pure: no DOM, no GPU, no Math.random.
//   LIGHTHOUSE                     the spot (world m: x east, z south), the sizes, the level it belongs to, the baked seat
//   lighthouseSeat(heightAt)       → { floor, foot } from the terrain under the footing (the test re-checks the baked seat)
//   lighthouseFor(levelKey)        → LIGHTHOUSE on its own level, else null (a start anywhere else never fetches it)
//   lighthouseParts({ L })         → { parts: [{ who, kind, a, b, rough, pos, nrm, idx }], stats: { boxes, triangles } }
//   lighthouseTop(L)               → the vent cap's top over the lake (m)

export const LIGHTHOUSE = Object.freeze({
  // Rubicon Point Light (Wikipedia, read 2026-11-25): 38.99583 N, 120.09472 W, a 12 ft (3.7 m) square wooden tower. That spot
  // in our frame (src/sim/geo.js) is (498, -4626), 66 m back from the water on the 4 m level; the light stands on the cliff's
  // edge, so it sits 32 m east of it, where the 4 m grid's cliff top is 39 m over the lake and 33 m from the water
  x: 530, z: -4640,
  yaw: Math.PI / 2,     // the door faces east, to the lake (the house's +z turned to world +x)
  level: 'tahoe-west',  // the region whose detail level carries it (the region table's tahoe-west row: terrain/rubicon)
  footM: 2.3,           // the granite footing, square
  bodyM: 1.8,           // the timber tower at its foot, square
  topM: 1.3,            // and at its top (the walls taper)
  bodyH: 2.55,          // its walls over the floor
  roofM: 1.75, roofH: 0.8,   // the shake hip roof: its eaves' square (over the tapered top) and its rise
  ventM: 0.22, ventH: 0.22,  // the small vent at the peak, under its metal cap
  capM: 0.34, capH: 0.08,
  // the seat on the shipped Rubicon level (lighthouseSeat on terrain/rubicon's desktop heights; v2/tests/rubicon.test.mjs
  // re-checks it): the floor over the footing's highest ground, the footing down below its lowest
  seat: Object.freeze({ floor: 40.17, foot: 37.25 }),
});

// the footing's points (world x, z) every `step` m, edges included
export function footingPoints(step = 0.25, L = LIGHTHOUSE) {
  const h = L.footM / 2, n = Math.max(1, Math.round(L.footM / step)), out = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) out.push([L.x - h + (i / n) * L.footM, L.z - h + (j / n) * L.footM]);
  return out;
}
// the floor 5 cm over the highest ground under the footing, the footing 0.4 m under its lowest (no corner on air)
export function lighthouseSeat(heightAt, L = LIGHTHOUSE) {
  const hs = footingPoints(0.25, L).map(([x, z]) => heightAt(x, z)).sort((a, b) => a - b);
  return { floor: +(hs.at(-1) + 0.05).toFixed(2), foot: +(hs[0] - 0.4).toFixed(2), groundMin: hs[0], groundMax: hs.at(-1) };
}
export const lighthouseFor = (levelKey, L = LIGHTHOUSE) => (levelKey === L.level ? L : null);
export const lighthouseTop = (L = LIGHTHOUSE) => L.seat.floor + L.bodyH + L.roofH + L.ventH + L.capH;

// the palette (sRGB): unpainted boards weathered silver-grey, the shakes' weathered grey-brown,
// the door's darker boards, the vent's dull galvanised metal, the granite footing; no paint, no white trim
const PAL = Object.freeze({ timber: 0x8a8378, shake: 0x5e554b, door: 0x4e463d, metal: 0x6f7173, stone: 0x9a968e, grain: 0x6c6862 });
const KIND = Object.freeze({ stone: 5, plain: 6 });   // render/landmarks.js: the tea house's stone and plain kinds

export function lighthouseParts({ L = LIGHTHOUSE } = {}) {
  const parts = [], floor = L.seat.floor, cy = Math.cos(L.yaw), sy = Math.sin(L.yaw);
  let boxes = 0, tris = 0;
  // the house's frame (x across, y up over the floor, z toward the door) into the world
  const W = (lx, ly, lz) => [+(L.x + lx * cy + lz * sy).toFixed(4), +(floor + ly).toFixed(4), +(L.z - lx * sy + lz * cy).toFixed(4)];
  const N = (nx, ny, nz) => [+(nx * cy + nz * sy).toFixed(4), ny, +(-nx * sy + nz * cy).toFixed(4)];
  const part = (kind, a, b, rough) => { const p = { who: 'lighthouse', kind, a, b, rough, pos: [], nrm: [], idx: [] }; parts.push(p); return p; };
  const quad = (p, n, q) => { const base = p.pos.length / 3; for (const c of q) { p.pos.push(...W(...c)); p.nrm.push(...N(...n)); } p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); tris += 2; };
  // a box: centre (x, y, z) in the house's frame, size (sx, sy, sz); faces counter-clockwise seen from outside (landmarks.js's)
  function box(x, y, z, sx, syz, sz, kind, a, b = a, rough = 0.85) {
    const p = part(kind, a, b, rough), X = sx / 2, Y = syz / 2, Z = sz / 2, o = (q) => q.map(([u, v, w]) => [x + u, y + v, z + w]);
    quad(p, [1, 0, 0], o([[X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]]));
    quad(p, [-1, 0, 0], o([[-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]]));
    quad(p, [0, 1, 0], o([[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]]));
    quad(p, [0, -1, 0], o([[-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z]]));
    quad(p, [0, 0, 1], o([[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]]));
    quad(p, [0, 0, -1], o([[X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]]));
    boxes++;
  }
  const foot = L.seat.foot - floor;   // negative: the footing's depth under the floor
  box(0, foot / 2, 0, L.footM, -foot, L.footM, KIND.stone, PAL.stone, PAL.grain, 0.92);                 // the granite footing
  // the timber tower: four tapered walls (bodyM at the floor to topM under the eaves), each face's outward normal tilted by the taper
  const b0 = L.bodyM / 2, b1 = L.topM / 2, H = L.bodyH, tilt = (b0 - b1) / H, tn = Math.hypot(1, tilt);
  const walls = part(KIND.plain, PAL.timber, PAL.timber, 0.92);
  const face = (p, n, q) => quad(p, n, q);
  face(walls, [0, tilt / tn, 1 / tn], [[-b0, 0, b0], [b0, 0, b0], [b1, H, b1], [-b1, H, b1]]);
  face(walls, [1 / tn, tilt / tn, 0], [[b0, 0, b0], [b0, 0, -b0], [b1, H, -b1], [b1, H, b1]]);
  face(walls, [0, tilt / tn, -1 / tn], [[b0, 0, -b0], [-b0, 0, -b0], [-b1, H, -b1], [b1, H, -b1]]);
  face(walls, [-1 / tn, tilt / tn, 0], [[-b0, 0, -b0], [-b0, 0, b0], [-b1, H, b1], [-b1, H, -b1]]);
  // the door toward the lake (+z), plain boards, set on the tapered face
  const dw = 0.32, dh = 1.75, dz = (y) => b0 - (b0 - b1) * (y / H) + 0.02;
  face(part(KIND.plain, PAL.door, PAL.door, 0.9), [0, tilt / tn, 1 / tn], [[-dw, 0.05, dz(0.05)], [dw, 0.05, dz(0.05)], [dw, dh, dz(dh)], [-dw, dh, dz(dh)]]);
  // the shake hip roof: four faces from the eaves' square to the peak, and its underside
  const roof = part(KIND.plain, PAL.shake, PAL.shake, 0.95), r = L.roofM / 2, y0 = H, yp = H + L.roofH, top = [0, yp, 0];
  const sl = Math.hypot(r, L.roofH), ny = r / sl, nh = L.roofH / sl;
  for (const [nx, nz, a, b] of [[0, 1, [-r, y0, r], [r, y0, r]], [1, 0, [r, y0, r], [r, y0, -r]], [0, -1, [r, y0, -r], [-r, y0, -r]], [-1, 0, [-r, y0, -r], [-r, y0, r]]]) {
    const base = roof.pos.length / 3;
    for (const c of [a, b, top]) { roof.pos.push(...W(...c)); roof.nrm.push(...N(nx * nh, ny, nz * nh)); }
    roof.idx.push(base, base + 1, base + 2); tris++;
  }
  quad(roof, [0, -1, 0], [[-r, y0, -r], [r, y0, -r], [r, y0, r], [-r, y0, r]]);
  // the vent at the peak and its metal cap
  box(0, yp - 0.04 + L.ventH / 2, 0, L.ventM, L.ventH, L.ventM, KIND.plain, PAL.shake, PAL.shake, 0.9);
  box(0, yp - 0.04 + L.ventH + L.capH / 2, 0, L.capM, L.capH, L.capM, KIND.plain, PAL.metal, PAL.metal, 0.6);
  return { parts, stats: { boxes, triangles: tris } };
}
