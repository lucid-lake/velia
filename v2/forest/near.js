// The near trees (LOD0): a tree that stands big on the screen is drawn as its real mesh (forest/trees.js: the stem, the
// boughs, the sprays, curtains and tufts whose needles are cut per pixel), not as its baked card. Plain JS, no DOM:
// render/forest.js and the node tests.
//
// Why the mesh and not a sharper card: the card's atlas holds 12 × 3 photographs of a tree at 128 × 256 (desktop). A 20 m
// fir 40 m away stands about 600 px tall on a 1600 px screen: the card is magnified 2–5 × and its boughs read as stacked
// flat plates, the pine's limbs as crosses (the view moves between two photographs). The meshes are already built at
// load for the bake (0.7–6.4 k triangles a tree, 3.7 MB for all 13); kept, they draw a near tree in true 3D (the boughs
// in depth, sky between them, the needles cut live at the screen's own resolution) for a few hundred thousand triangles.
// A sharper atlas (4 × the texels: about 1.4 GB) or depth impostors would still freeze the view between photographs.
//
// The switch is by size on screen, not distance: a tree whose height covers more than px1 pixels is a mesh, under px0 a
// card, between them both, dithered per pixel (each pixel shows one of the two: no pop, no double tree). The long lens
// (a telephoto camera 200 m off) gets meshes too; a wide view only its nearest trees.
//   px0, px1   the crossfade's band (pixels of the tree's height on the render target)
//   cap        the most mesh trees a frame (the rest stay cards; stats().forest.near counts the overflow)
export const NEAR = Object.freeze({
  desktop: Object.freeze({ px0: 480, px1: 580, cap: 2048 }),
});
// per quality level (engine/quality.js): L0 the band above, L1 a tree must stand 35 % bigger on the screen, L2 and below
// none (the cards alone; a page that starts there never builds the meshes: src/core/features.js nearTrees). The governor's
// render scale shrinks every tree's pixels too, so a busy frame meshes fewer trees by itself
export const NEAR_LEVEL_K = Object.freeze([1, 1.35]);
export function nearAt(level, N = NEAR.desktop) {
  const k = NEAR_LEVEL_K[level];
  return k == null ? null : { ...N, px0: N.px0 * k, px1: N.px1 * k };
}
export const NEAR_CAP_MAX = 2048;   // the sort's workgroup array (2048 keys, 8 kB)
// a near key: the layer (bits 27–31: up to 32 atlas layers), the distance (log2 of metres × DIST_Q, bits 18–26, up to about 1.2 km:
// nearest first, so the depth test turns the trees behind away before their needles are cut), the card's slot in the visible list
// (bits 0–17: cap ≤ 2^18)
export const SLOT_BITS = 18;
export const LAYER_SHIFT = 27;
export const DIST_Q = 50;

// the share of the mesh at a tree h m tall, d m from the eye, on a screen of focal length focalPx (px): 0 a card, 1 the mesh
export function nearWeight(h, d, focalPx, N = NEAR.desktop) {
  const px = h * focalPx / Math.max(d, 1e-3);
  const t = Math.min(1, Math.max(0, (px - N.px0) / (N.px1 - N.px0)));
  return t * t * (3 - 2 * t);
}
export const nearKey = (layer, slot, d = 1) => ((layer << LAYER_SHIFT) | (Math.min(Math.floor(Math.log2(Math.max(d, 1)) * DIST_Q), (1 << (LAYER_SHIFT - SLOT_BITS)) - 1) << SLOT_BITS) | slot) >>> 0;

// the 13 meshes as one vertex buffer and one index buffer (indices global, so the vertex index names the layer); per
// layer its vertex range and its index range (each layer's drawIndexedIndirect)
export function mergeMeshes(meshes, floats) {
  let nv = 0, ni = 0;
  for (const m of meshes) { nv += m.nv; ni += m.ni; }
  const V = new Float32Array(nv * floats), I = new Uint32Array(ni), ranges = [];
  let v0 = 0, i0 = 0;
  for (const m of meshes) {
    V.set(m.V.subarray(0, m.nv * floats), v0 * floats);
    for (let k = 0; k < m.ni; k++) I[i0 + k] = m.I[k] + v0;
    ranges.push({ v0, nv: m.nv, i0, ni: m.ni });
    v0 += m.nv; i0 += m.ni;
  }
  return { V, I, ranges, nv, ni };
}
