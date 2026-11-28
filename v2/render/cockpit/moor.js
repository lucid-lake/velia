// MOOR's place on the console (a parsed asset, before the upload; pure: no DOM, no GPU). In the bake the push-button stands on the cap
// over REEF's end of the face and its placard hangs over REEF's "0 1". Both slide along the coaming toward the wheel, to MOOR.toX
// (the placard's centre, root x), so the placard clears the rotary's numbers; button, placard and look are the bake's own.
//   const m = moveMoor(asset)  → { moved, dx, dz, dyaw } | { moved: false }
import { composeNodes, setRotation } from './asset.js';

export const MOOR = Object.freeze({ toX: 1.82 });   // m, root frame: the placard's centre (the bake had it at 2.195, over REEF's "0 1")

// z along the front coaming at x, a parabola through the three toggles' pivots (they sit on its face); and its slope
function curve(pts) {
  const [a, b, c] = pts;
  const f = (x) => a[1] * (x - b[0]) * (x - c[0]) / ((a[0] - b[0]) * (a[0] - c[0])) + b[1] * (x - a[0]) * (x - c[0]) / ((b[0] - a[0]) * (b[0] - c[0])) + c[1] * (x - a[0]) * (x - b[0]) / ((c[0] - a[0]) * (c[0] - b[0]));
  const d = (x) => (f(x + 1e-3) - f(x - 1e-3)) / 2e-3;
  return { f, d };
}

export function moveMoor({ json, streams }, { toX = MOOR.toX } = {}) {
  const R = json.roles, tg = R?.toggles, mo = R?.moor;
  if (!tg?.sails || !tg.anchor || !tg.reef || mo?.g == null || mo.plate == null) return { moved: false };
  const N = json.nodes, W = composeNodes(N), at = (i) => [W[16 * i + 12], W[16 * i + 14]];
  const btn = N[mo.g].parent, plate = mo.plate;   // the button's frame node (its placement) and the placard's group
  const C = curve([tg.sails.pivot, tg.anchor.pivot, tg.reef.pivot].map(at));
  // the placard's centre from its vertices (the bake lays them in the root's frame)
  let x0 = 0, z0 = 0, n = 0;
  const P = streams.position;
  for (const m of json.meshes) {
    let p = m.node; while (p != null && p >= 0 && p !== plate) p = N[p].parent;
    if (p !== plate) continue;
    for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { x0 += P[3 * v]; z0 += P[3 * v + 2]; n++; }
  }
  if (!n) return { moved: false };
  x0 /= n; z0 /= n;
  const dx = toX - x0, dz = C.f(toX) - C.f(x0), dyaw = -(Math.atan(C.d(toX)) - Math.atan(C.d(x0)));
  // the button: its frame node slides and turns with the coaming
  const b = N[btn]; b.p[0] += dx; b.p[2] += dz; setRotation(N, btn, 1, b.r[1] + dyaw);
  // the placard: x' = R(dyaw) x + p about its own centre
  // (the words, MOOR and DAWN, are their own nodes in the same frame: they ride with it)
  const c = Math.cos(dyaw), s = Math.sin(dyaw);
  for (const i of [plate, mo.lines, mo.dawn]) {
    if (i == null) continue;
    const pl = N[i];
    pl.p[0] = x0 + dx - (c * x0 + s * z0); pl.p[2] = z0 + dz - (-s * x0 + c * z0);
    setRotation(N, i, 1, dyaw);
  }
  return { moved: true, dx, dz, dyaw, x0 };
}
