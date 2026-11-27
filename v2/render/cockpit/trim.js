// The trimmed cockpit (owner, 2026-11-27): the two dial pods, BINOS and VHF leave the coaming (lens.js), and its ends are a boat's
// quarters: in plan the coaming and its teak cap turn aft round a generous radius, and the side runs on aft as a low coaming. Pure (no
// DOM, no GPU): it edits a parsed asset (asset.js parseCockpit) before the upload. The shell's merged meshes (the gelcoat, the teak cap,
// the sole: all in the cockpit root's frame) keep every vertex inside |x| <= from and squeeze what lies beyond by k (x' = from +
// (|x| - from) * k), so the corner keeps its own round shape at half the width; outboard of the console whatever stood over the front
// deck's top (the side coamings' rise, the tall walls the pods hid) is pressed down to that top, ramped so the cap's line has no step:
// the coaming's top runs out level with the console's, turns aft and never climbs. Normals follow. The dial pods (roles.inst) are
// hidden by the station (rig.set inst.show false); their anchors move in with the ends.
//   const t = trimCockpit(asset, { from, end })  → { k, from, end, maxX, meshes, verts, deck }   (asset: { json, streams })
//   trimX(x, t) → the squeezed x (a root-frame point)
import { composeNodes } from './asset.js';

export const TRIM = Object.freeze({
  clear: 0.02,  // m: from = the outermost part left on the console (MOOR's ring, 2.40 on the desktop bake) + this
  k: 0.5,       // the share of the coaming's width outboard of `from` kept: the corner keeps a generous radius in plan (a boat's quarter,
                //   about 0.5 m), only narrower; its side runs on aft as a low coaming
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
  // the meshes to squeeze: in the root's frame (identity) and reaching past `from` (the shell's merged meshes); a mesh in another
  // frame past `from` is a dial pod (hidden), and is moved with its anchors below
  const list = [];
  let maxX = 0;
  for (const m of json.meshes) {
    if (!identity(W, 16 * m.node)) continue;
    let mx = 0; for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) mx = Math.max(mx, Math.abs(P[3 * v]));
    if (mx > from) { list.push(m); maxX = Math.max(maxX, mx); }
  }
  end ??= from + (maxX - from) * TRIM.k;
  const t = { from, end, maxX, k: maxX > from ? (end - from) / (maxX - from) : 1, meshes: list.length, verts: 0 };
  const deck = W[16 * (json.roles?.winch?.jib?.at ?? 0) + 13] + TRIM.topAdd;   // the front deck's top (the winches' base)
  const smooth = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
  t.deck = deck;
  if (t.k >= 1) return t;
  const seen = new Uint8Array(json.layout.vertexCount);
  for (const m of list) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
    if (seen[v]) continue; seen[v] = 1;
    const x = P[3 * v], y = P[3 * v + 1], out = Math.abs(x) > from;
    const f = y > deck ? 1 - smooth(TRIM.lowX[0], TRIM.lowX[1], Math.abs(x)) * (1 - TRIM.keep) : 1;
    if (!out && f === 1) continue;
    P[3 * v] = trimX(x, t); t.verts++;
    if (f !== 1) P[3 * v + 1] = deck + (y - deck) * f;
    if (N) {
      // squeezed in x: n.x / k; pressed in y: n.y / f
      let nx = N[4 * v] / 127 / (out ? t.k : 1), ny = N[4 * v + 1] / 127 / Math.max(f, 0.02), nz = N[4 * v + 2] / 127;   // pressed flat: the normal turns up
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
