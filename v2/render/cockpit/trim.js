// The trimmed cockpit (owner, 2026-11-27): the two dial pods leave the coaming and its ends close in to just outside BINOS and VHF.
// Pure (no DOM, no GPU): it edits a parsed asset (asset.js parseCockpit) before the upload. The shell's merged meshes (the gelcoat,
// the teak cap, the sole, the console's trim: all in the cockpit root's frame) keep every vertex inside |x| <= from and squeeze
// what lies beyond into from..end (x' = from + (|x| - from) * k), so each coaming end, its cap and its rounded corner keep their
// own shape, only narrower: no cut, no gap, the same materials. The side coamings aft of the console (the tall walls the pods hid)
// sink to a low rim, so the coaming's top line never climbs past the console's: it carries the front's curve out and rounds down and
// away aft, like a sheer line seen from the helm. Normals follow (n' = (nx / k, ny / f, nz), renormalised). The dial pods
// (roles.inst) are hidden by the station (rig.set inst.show false); their anchors move in with the ends, so the fold tabs follow.
//   const t = trimCockpit(asset, { from, end })  → { k, from, end, maxX, meshes, verts }   (asset: { json, streams })
//   trimX(x, t) → the squeezed x (a root-frame point)
import { composeNodes } from './asset.js';

export const TRIM = Object.freeze({
  clear: 0.14,  // m: from = the outermost part on the console (the BINOS / VHF word plates: 2.56 on the desktop bake) + this: the inner wall that curves round them stays put, so their words keep clear of it
  flat: 0.85,   // the side coamings aft of the console lose this share of their height above flatY: a low rim, no
                //   wall standing up where the pods were; the front coaming keeps its height and its top rounds down and away aft
  flatY: 0.25,  // m (root y): the sink acts above this height only, so the console's corner panels (BINOS, VHF, their words) stay put
  flatX: [2.15, 2.75],     // m (|x| before the squeeze): the sink's ramp across: none over the console, whole on the side coamings
  flatZ: [-2.3, -1.8],  // m (root z, + aft): and along: none on the front coaming, whole by the helm
  nudge: 0,     // (kept at 0: a slid button leaves its baked socket behind)  // m: BINOS and VHF (the button with its anchor, and its word) slide this far inboard along their own panel, clear of
                //   the side wall
  end: 0.08,    // m: the coaming's new outer end, this far past from (2.78 on the desktop bake; BINOS's and VHF's lens rings end at 2.47)
});

export const trimX = (x, t) => { const a = Math.abs(x); return a <= t.from ? x : Math.sign(x) * (t.from + (a - t.from) * t.k); };
const smooth = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
export const flatK = (x, z) => 1 - TRIM.flat * smooth(TRIM.flatX[0], TRIM.flatX[1], Math.abs(x)) * smooth(TRIM.flatZ[0], TRIM.flatZ[1], z);   // the share of the height above the deck kept at (x, z)

const identity = (W, o) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].every((v, i) => Math.abs(W[o + i] - v) < 1e-6);

export function trimCockpit({ json, streams }, { from = null, end = null } = {}) {
  const P = streams.position, N = streams.normal, W = composeNodes(json.nodes);
  const pods = new Set(); for (const side of ['chart', 'wind']) { const g = json.roles?.inst?.[side]?.g; if (g != null) pods.add(g); }
  const inPod = (i) => { for (let k = i; k >= 0; k = json.nodes[k].parent) if (pods.has(k)) return true; return false; };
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
  if (t.k >= 1) return t;
  const seen = new Uint8Array(json.layout.vertexCount);
  for (const m of list) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
    if (seen[v]) continue; seen[v] = 1;
    const x = P[3 * v], y = P[3 * v + 1], y0 = TRIM.flatY, f = y > y0 ? flatK(x, P[3 * v + 2]) : 1, out = Math.abs(x) > from;
    if (!out && f === 1) continue;
    P[3 * v] = trimX(x, t); P[3 * v + 1] = y > y0 ? y0 + (y - y0) * f : y; t.verts++;
    if (N) {
      const nx = N[4 * v] / 127 / (out ? t.k : 1), ny = N[4 * v + 1] / 127 / f, nz = N[4 * v + 2] / 127, l = Math.hypot(nx, ny, nz) || 1;
      N[4 * v] = Math.round(127 * nx / l); N[4 * v + 1] = Math.round(127 * ny / l); N[4 * v + 2] = Math.round(127 * nz / l);
    }
  }
  // BINOS and VHF slide inboard along their panel (each tool's group is turned to its corner panel; its word is a root-frame mesh)
  if (TRIM.nudge) for (const id of ['binoculars', 'radio']) {
    const ring = json.roles?.tools?.[id]?.ring; if (ring == null) continue;
    let g = ring; while (g >= 0 && json.nodes[json.nodes[g].parent] && !identity(W, 16 * json.nodes[g].parent)) g = json.nodes[g].parent;   // the group whose parent is the root's frame
    const nd = json.nodes[g], ry = nd.r?.[1] ?? 0, side = Math.sign(nd.p[0]), d = TRIM.nudge;
    const dx = -side * Math.cos(ry) * d, dz = -Math.sin(Math.abs(ry)) * d;   // along the panel's tangent (the group's own x, turned by ry): inboard and a little forward
    nd.p[0] += dx; nd.p[2] += dz;
    const word = (json.roles.labels ?? []).find((L) => L.text === (id === 'radio' ? 'VHF' : 'BINOS'));
    const wm = word && json.meshes.find((m) => m.node === word.mesh);
    if (wm && identity(W, 16 * wm.node)) for (let v = wm.vfirst; v < wm.vfirst + wm.vcount; v++) { P[3 * v] += dx; P[3 * v + 2] += dz; }
    t.nudged = (t.nudged ?? 0) + 1;
  }
  // the pods' groups (and so their anchors i:chart:l … i:wind:r, which the fold tabs read) move in with the ends
  for (const side of ['chart', 'wind']) {
    const g = json.roles?.inst?.[side]?.g; if (g == null) continue;
    const p = json.nodes[g].p; p[0] = trimX(p[0], t);
  }
  json.trim = { from, end, k: t.k };
  return t;
}
