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
// The switch is by size on screen, not distance: a tree whose height covers more than px1 pixels turns to its mesh, under
// px0 back to its card, and inside the band it keeps the side it is on. The turn is a dissolve in time, NEAR_FADE_S long
// (the cull keeps each tree's weight: render/forest.js nearJoin), so a still camera always settles on one of the two: a
// dissolve by size left a camera parked in the band with half of each, two needle masks sharing a pixel's samples and the
// sky between them (a see-through ghost of the crown). In the dissolve the mesh comes in whole while the card stays
// whole, then the card goes (nearShares): one of the two is always whole. The long lens (a telephoto camera 200 m off)
// gets meshes too; a wide view only its nearest trees.
//   px0, px1   the hand-over's band (pixels of the tree's height on the render target)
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
// a near tree's parts on a widened crown: the draw fits the tree to the lidar's crown by stretching it level (render/forest.js sxz,
// up to SXZ_MAX × the height), which is right for where a bough ends (a wing meets the crown where it is drawn: sim/glider/canopyTop.js)
// and wrong for what stands on the bough: a sheet of needles stretched twice as wide is a flat green fan, a limb a wedge. A part
// with an anchor (forest/trees.js ANCHOR: the tufts, the limbs' and twigs' rings, the lodgepole's sheets) is put where the stretch
// takes its anchor and drawn round it no wider than widen × its own proportions
export const NEAR_PART = Object.freeze({ widen: 1.25 });
// the level scale of an anchored part (m per unit) on a tree h m tall whose crown is stretched to sxz
export const partScale = (sxz, h, P = NEAR_PART) => Math.min(sxz, P.widen * h);
// where an anchored part's point p (unit frame, level) is drawn (m from the stem), its anchor at a
export const partAt = (p, a, sxz, h, P = NEAR_PART) => a * sxz + (p - a) * partScale(sxz, h, P);
export const NEAR_FADE_S = 0.4;   // the hand-over's dissolve (s)
export const NEAR_CAP_MAX = 2048;   // the sort's workgroup array (2048 keys, 8 kB)
// a near key: the layer (bits 27–31: up to 32 atlas layers), the distance (log2 of metres × DIST_Q, bits 18–26, up to about 1.2 km:
// nearest first, so the depth test turns the trees behind away before their needles are cut), the card's slot in the visible list
// (bits 0–17: cap ≤ 2^18)
export const SLOT_BITS = 18;
export const LAYER_SHIFT = 27;
export const DIST_Q = 50;

// a tree's hand-over for one frame (render/forest.js nearJoin, the same rule on the GPU): px its height on the screen (only a
// tree over the band's foot has one), was last frame's { w, side } (null: new to the band, or a capture's snap), step the
// frame's share of NEAR_FADE_S. Its side: the mesh (1) over px1, the card (0) under the band's middle, else the side it was
// on; its mesh weight w moves toward the side by step at most (new: at once)
export function nearHand(px, was, step, N = NEAR.desktop) {
  const mid = 0.5 * (N.px0 + N.px1);
  if (!was) { const side = px > mid ? 1 : 0; return { w: side, side }; }
  const side = px > N.px1 ? 1 : px < mid ? 0 : was.side;
  return { w: Math.min(1, Math.max(0, was.w + Math.min(step, Math.max(-step, side - was.w)))), side };
}
// the band's two shares at the mesh's weight w (nearHand): the mesh's and the card's coverage, 0..1; their sum is never under 1
export function nearShares(w) {
  return { mesh: Math.min(1, Math.max(0, 2 * w)), card: Math.min(1, Math.max(0, 2 - 2 * w)) };
}
// the same rule for the draws (render/forest.js)
export const NEAR_SHARE_WGSL = `fn meshShare(w: f32) -> f32 { return saturate(2.0 * w); }
fn cardShare(w: f32) -> f32 { return saturate(2.0 - 2.0 * w); }`;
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
