// The trimmed cockpit (owner, 2026-11-27): the two dial pods leave the coaming, and with BINOS and VHF gone (lens.js) the cockpit
// ends where the front coaming's teak cap ends. Pure (no DOM, no GPU): it edits a parsed asset (asset.js parseCockpit) before the
// upload. The shell's merged meshes (the gelcoat, the teak cap, the sole: all in the cockpit root's frame) keep every vertex
// inside |x| <= from and squeeze what lies beyond into from..end (x' = from + (|x| - from) * k), so the coaming's corner keeps its
// own rounded shape, only narrower. Aft of the console's face, everything outboard of the console (the side coamings the pods hid,
// the corner panels BINOS and VHF stood on, the hull's flank) folds forward onto that face (z' = cutZ + (z - cutZ) * kz): the
// surfaces that ran aft shrink to nothing and the corner's own curve becomes the coaming's end, its teak cap on top and its gelcoat
// face below, in the order they had (no coplanar fight), with nothing standing up beside or behind it. Normals follow. The dial
// pods (roles.inst) are hidden by the station (rig.set inst.show false); their anchors move in with the ends.
//   const t = trimCockpit(asset, { from, end })  → { k, from, end, maxX, meshes, verts, folded }   (asset: { json, streams })
//   trimX(x, t) → the squeezed x (a root-frame point)
import { composeNodes } from './asset.js';

export const TRIM = Object.freeze({
  clear: 0.14,  // m: from = the outermost part left on the console (MOOR's ring, 2.40 on the desktop bake) + this
  end: 0.08,    // m: the coaming's new outer end, this far past from
  cutX: 2.3,    // m (|x| before the squeeze): outboard of the console's own frame (its outermost trim stands at 2.32)
  cutZ: -1.36,  // m (root z, + aft): just aft of the front cap's aft edge at its end (the console curves aft: -1.85 amidships, -1.38 at 2.3 m out)
  kz: 0.004,    // the fold's depth scale: 6 m of side coaming become 2.4 cm, in their order
  under: 0.03,  // m: what folds stays this far under the deck's top (under the cap's end, out of sight)
  keep: 0,      // outboard of the console the shell's height over the front deck's top (the deck the winches stand on, + topAdd)
                //   keeps this share: the side coamings' rise is pressed out, the coaming's top runs out level with the console's
  topAdd: 0,    // m: over the winches' deck (their base's height): the front deck's own top
  lowX: [2.24, 2.34],  // m (|x| before the squeeze): the press's ramp across (the cap starts to rise at 2.3)
});

export const trimX = (x, t) => { const a = Math.abs(x); return a <= t.from ? x : Math.sign(x) * (t.from + (a - t.from) * t.k); };

const identity = (W, o) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].every((v, i) => Math.abs(W[o + i] - v) < 1e-6);

export function trimCockpit({ json, streams }, { from = null, end = null } = {}) {
  const P = streams.position, N = streams.normal, W = composeNodes(json.nodes);
  const pods = new Set(); for (const side of ['chart', 'wind']) { const g = json.roles?.inst?.[side]?.g; if (g != null) pods.add(g); }
  const inPod = (i) => { for (let k = i; k >= 0; k = json.nodes[k].parent) if (pods.has(k) || json.nodes[k].visible === false) return true; return false; };   // a pod, or a part hidden before the trim (BINOS, VHF: lens.js)
  const xOf = (m) => { const o = 16 * m.node; let mx = 0; for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2]; mx = Math.max(mx, Math.abs(W[o] * x + W[o + 4] * y + W[o + 8] * z + W[o + 12])); } return mx; };
  if (from == null) { let mx = 0; for (const m of json.meshes) if (!identity(W, 16 * m.node) && !inPod(m.node)) mx = Math.max(mx, xOf(m)); from = mx + TRIM.clear; }
  end ??= from + TRIM.end;
  // the meshes to squeeze: in the root's frame (identity) and reaching past `from` (the shell's merged meshes); a mesh in another
  // frame past `from` is a dial pod (hidden), and is moved with its anchors below
  const list = [];
  let maxX = 0;
  for (const m of json.meshes) {
    if (!identity(W, 16 * m.node)) continue;
    let mx = 0; for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) mx = Math.max(mx, Math.abs(P[3 * v]));
    if (mx > from) { list.push(m); maxX = Math.max(maxX, mx); }
  }
  const t = { from, end, maxX, k: maxX > from ? (end - from) / (maxX - from) : 1, meshes: list.length, verts: 0 };
  const deck = W[16 * (json.roles?.winch?.jib?.at ?? 0) + 13] + TRIM.topAdd;   // the front deck's top (the winches' base)
  const smooth = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
  t.deck = deck;
  if (t.k >= 1) return t;
  const seen = new Uint8Array(json.layout.vertexCount);
  for (const m of list) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
    if (seen[v]) continue; seen[v] = 1;
    const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], out = Math.abs(x) > from, cut = Math.abs(x) > TRIM.cutX && z > TRIM.cutZ;
    const f = y > deck ? 1 - smooth(TRIM.lowX[0], TRIM.lowX[1], Math.abs(x)) * (1 - TRIM.keep) : 1;
    if (!out && !cut && f === 1) continue;
    P[3 * v] = trimX(x, t); t.verts++;
    if (f !== 1) P[3 * v + 1] = deck + (y - deck) * f;
    if (cut) { P[3 * v + 2] = TRIM.cutZ + (z - TRIM.cutZ) * TRIM.kz; P[3 * v + 1] = Math.min(P[3 * v + 1], deck - TRIM.under); t.folded = (t.folded ?? 0) + 1; }   // folded: flush under the cap's end, never above it
    if (N) {
      // squeezed in x: n.x / k; folded in z: the surface now faces aft (the helm), toward the camera
      let nx = N[4 * v] / 127 / (out ? t.k : 1), ny = N[4 * v + 1] / 127 / Math.max(f, 0.02), nz = N[4 * v + 2] / 127;   // pressed flat: the normal turns up
      if (cut) { nz = nz / TRIM.kz; }
      const l = Math.hypot(nx, ny, nz) || 1;
      N[4 * v] = Math.round(127 * nx / l); N[4 * v + 1] = Math.round(127 * ny / l); N[4 * v + 2] = Math.round(127 * nz / l);
    }
  }
  // the pods' groups (and so their anchors i:chart:l … i:wind:r, which the fold tabs read) move in with the ends
  for (const side of ['chart', 'wind']) {
    const g = json.roles?.inst?.[side]?.g; if (g == null) continue;
    const p = json.nodes[g].p; p[0] = trimX(p[0], t);
  }
  json.trim = { from, end, k: t.k };
  return t;
}
