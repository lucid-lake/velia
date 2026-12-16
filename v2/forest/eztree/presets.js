// Tahoe's trees for the ez-tree grower (skeleton.js), in ez-tree's fields (src/lib/options.js) with lengths and radii in
// metres. Per level (0 the trunk, then limbs, branches, twigs): length (a child's length before its shape), radius (a
// child's over its parent's radius where it grows), sections and radial segments (the near tree's; the cards' tree
// samples them, mesh.js DETAIL), children (per branch of the level before), start (where children begin on their
// parent, 0..1), angle (degrees from the parent; [at the start, at the tip] for a range), gnarliness and twist (radians).
// Ours: H the model height (the unit frame's divisor), sink (the share of H the stem goes under the ground, so a tree
// on a slope shows no gap), rMin (m: the thinnest wood the gnarl and the force see), and shape: a level's child length against the height on its parent, a table of [t, factor]
// in place of the evergreen cone (1 − t).
// Every angle is our estimate (no source gives degrees); heights and crown widths from USFS FEIS and Silvics and FVS
// Western Sierra crown widths.
// The fields follow ez-tree, https://github.com/dgreenheck/ez-tree, commit dcf309bd, src/lib/options.js and presets/.
// MIT License, Copyright (c) 2024 Daniel Greenheck; the full notice: LICENSES/ez-tree-MIT.txt.

// The Jeffrey pine, mature: 32 m, a crown 0.18 of its height in radius (11.3 m across at 36 in), clear of limbs to 0.40
// of its height, 30-45 limbs drooping below the horizontal at the crown's base (105°) and rising toward the top (60°),
// a rounded top (the limbs' length held high in the crown, then falling fast), twigs ending in tufts of long needles.
export const JEFFREY = Object.freeze({
  id: 'jeffrey', H: 32, seed: 907, type: 'evergreen', sink: 0.02, rMin: 0.02, levels: 3,
  length: [31.6, 5.2, 2.0, 0.8],
  radius: [0.46, 0.34, 0.45, 0.5],
  sections: [20, 12, 6, 4],
  segments: [12, 8, 4, 3],
  children: [38, 3, 2],
  start: [0, 0.40, 0.25, 0.35],
  angle: [0, [105, 60], 50, 40],
  gnarliness: [0.004, 0.035, 0.05, 0.06],
  twist: [0, 0, 0, 0],
  force: { direction: [0, -1, 0], strength: 0.0008 },
  shape: { 1: [[0.40, 0.78], [0.56, 1.0], [0.72, 0.95], [0.84, 0.78], [0.92, 0.55], [0.97, 0.3], [1.0, 0.12]] },
  leaves: { count: 2, start: 0.6, angle: 30, size: 0.42, sizeVariance: 0.25 },
});
