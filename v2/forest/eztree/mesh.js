// A grown skeleton (skeleton.js) meshed into v2's tree vertex (forest/trees.js: FL = 14 floats, the unit frame of
// height 1 with the stem's foot at 0, metres / H) as plain typed arrays: the bake's and the near draw's input. It draws
// no random number, so one skeleton meshes at any detail and every mesh has the same outline.
//   Branches are bark tubes (KIND.bark; tx = metres round, metres along the branch). A detail level samples every Nth
// section ring (the first and the last always kept, so tips and forks stay put), scales the radial segments (at
// least 3) and keeps every Nth leaf, scaled up to hold the cover. Each leaf is a tuft of long needles (KIND.tuft): five
// sheets through one point, their normals spread over a sphere and turned by the leaf's own turn (so a tuft follows
// its twig); each vertex's normal is mixed half way to the rounded one, the sheet's normal bent out toward the vertex
// (ez-tree's rounded leaf normals), so a tuft shades as a soft ball and its sheets' edges still show up close.
//   The light the tree keeps from its own crown (ao) and its open sky are trees.js's rules, against the crown's own
// width at each height (the leaves' widest reach, measured from the skeleton).
// Ported from ez-tree, https://github.com/dgreenheck/ez-tree, commit dcf309bd, src/lib/tree.js lines 279-310 (the
// detail strides), 655-728 (the leaves, rounded normals) and 752-837 (the rings). MIT License, Copyright (c) 2024
// Daniel Greenheck; the full notice: LICENSES/ez-tree-MIT.txt.
import { Mesh, KIND } from '../trees.js';
import { rotate } from './math.js';
import { lerp, smooth } from '../../../src/sim/core/math.js';
import { SEC, BR, LEAF } from './skeleton.js';

// the two meshes of a tree: the cards' tree (every 2nd ring, half the segments, every 2nd tuft 1.25 × larger) and the
// near tree (lod0: every ring and tuft), and the most triangles each may have
export const DETAIL = Object.freeze({
  card: Object.freeze({ sectionStride: 2, segmentFactor: 0.5, leafStride: 2, leafScale: 1.25 }),
  lod0: Object.freeze({ sectionStride: 1, segmentFactor: 1, leafStride: 1, leafScale: 1 }),
});
export const TRI_CAP = Object.freeze({ card: 16000, lod0: 24000 });
const ROUND = 0.5;   // a tuft vertex's normal: this share of the rounded normal, the rest the sheet's own
const TUFT_SHEETS = 5, TAU = 2 * Math.PI;
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export function meshSkeleton(sk, detail) {
  const { sec, br, leaf, H, cb } = sk, out = new Mesh();
  const stride = Math.max(1, Math.floor(detail.sectionStride)), lstride = Math.max(1, Math.floor(detail.leafStride));
  // the crown's width against height: the leaves' widest reach in bins of H / 24, each bin at least its neighbours'
  // mean (a gap between two clumps is still crown)
  const NB = 24, wide = new Float64Array(NB);
  const bin = (y) => Math.min(NB - 1, Math.max(0, Math.floor(y / H * NB)));
  for (let i = 0; i < leaf.length; i += LEAF) { const k = bin(leaf[i + 1]); wide[k] = Math.max(wide[k], Math.hypot(leaf[i], leaf[i + 2])); }
  const crown = Float64Array.from(wide, (w, k) => Math.max(w, 0.5 * ((wide[k - 1] ?? 0) + (wide[k + 1] ?? 0)), 0.014 * H));
  const inCrown = (x, y, z) => smooth(0.25, 0.9, Math.hypot(x, z) / crown[bin(y)]);
  const openAt = (y) => lerp(0.62, 1.0, Math.min(1, Math.max(0, y / H)));
  const put = (p, n, kind, ao, open, seed, a, b, c, sc) => out.put(p[0] / H, p[1] / H, p[2] / H, n[0], n[1], n[2], kind, ao, open, seed, a, b, c, sc);

  for (let j = 0; j < br.length; j += BR) {
    const s0 = br[j], ns = br[j + 1], segs = Math.max(3, Math.round(br[j + 2] * detail.segmentFactor)), level = br[j + 3], bough = br[j + 4];
    const rings = [];
    for (let k = 0; k < ns; k += stride) rings.push(k);
    if ((ns - 1) % stride !== 0) rings.push(ns - 1);
    const v0 = out.nv;
    let run = 0;
    for (let k = 0; k < rings.length; k++) {
      const o = (s0 + rings[k]) * SEC, c = [sec[o], sec[o + 1], sec[o + 2]], q = [sec[o + 3], sec[o + 4], sec[o + 5], sec[o + 6]], rad = sec[o + 7];
      if (k > 0) { const p = (s0 + rings[k - 1]) * SEC; run += Math.hypot(c[0] - sec[p], c[1] - sec[p + 1], c[2] - sec[p + 2]); }
      // the stem: trees.js's stem light (lit below the crown, darker up in it); a limb: its bough's
      const y = c[1], qy = Math.min(1, Math.max(0, y / H));
      const ao = level === 0 ? (y < cb * H ? 0.8 : lerp(0.35, 0.8, qy * qy)) : 0.55;
      const open = level === 0 ? (y < cb * H ? 0.55 : lerp(0.1, 0.7, qy * qy)) : 0.45 * openAt(y);
      for (let s = 0; s <= segs; s++) {
        const an = s * TAU / segs, n = rotate(q, [Math.cos(an), 0, Math.sin(an)]);
        put([c[0] + n[0] * rad, c[1] + n[1] * rad, c[2] + n[2] * rad], n, KIND.bark, ao, open, bough, an * rad, run, 0, 1);
      }
    }
    for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < segs; s++) {
      const a = v0 + k * (segs + 1) + s, c = a + segs + 1;
      out.tri(a, c, a + 1); out.tri(a + 1, c, c + 1);
    }
  }

  for (let i = 0; i < leaf.length; i += LEAF * lstride) {
    const p = [leaf[i], leaf[i + 1], leaf[i + 2]], q = [leaf[i + 3], leaf[i + 4], leaf[i + 5], leaf[i + 6]], rs = leaf[i + 7] * detail.leafScale, bough = leaf[i + 8];
    const qc = inCrown(p[0], p[1], p[2]), ao = lerp(0.4, 0.85, qc), open = lerp(0.2, 0.95, qc) * openAt(p[1]);
    for (let s = 0; s < TUFT_SHEETS; s++) {
      // the sheet's normal: a fibonacci point on the sphere in the leaf's frame, turned up if it faced down (the sheets
      // are seen from both sides; the sky is above)
      const zz = 1 - (2 * s + 1) / TUFT_SHEETS, rr = Math.sqrt(1 - zz * zz), ph = s * 2.39996;
      let nrm = rotate(q, [rr * Math.cos(ph), zz, rr * Math.sin(ph)]);
      if (nrm[1] < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
      const u = Math.hypot(nrm[0], nrm[2]) < 1e-3 ? [1, 0, 0] : norm([nrm[2], 0, -nrm[0]]);
      const w = norm([nrm[1] * u[2] - nrm[2] * u[1], nrm[2] * u[0] - nrm[0] * u[2], nrm[0] * u[1] - nrm[1] * u[0]]);
      const v0 = out.nv;
      for (let c = 0; c < 4; c++) {
        const su = c & 1 ? 1 : -1, sv = c & 2 ? 1 : -1;
        const d = [u[0] * su + w[0] * sv, u[1] * su + w[1] * sv, u[2] * su + w[2] * sv];
        const round = norm([nrm[0] + d[0] / Math.SQRT2, nrm[1] + d[1] / Math.SQRT2, nrm[2] + d[2] / Math.SQRT2]);
        const n = norm([lerp(nrm[0], round[0], ROUND), lerp(nrm[1], round[1], ROUND), lerp(nrm[2], round[2], ROUND)]);
        put([p[0] + d[0] * rs, p[1] + d[1] * rs, p[2] + d[2] * rs], n, KIND.tuft, ao, open, bough * 7 + s, su * rs, sv * rs, rs, 1);
      }
      out.tri(v0, v0 + 1, v0 + 2); out.tri(v0 + 1, v0 + 3, v0 + 2);
    }
  }
  let boughs = 0;
  for (let j = 0; j < br.length; j += BR) if (br[j + 3] === 1) boughs++;
  return out.finish({ boughs });
}
