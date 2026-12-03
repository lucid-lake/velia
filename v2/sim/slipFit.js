// A marina's boats lie in clear water: the place plan's decks, fingers, walkways, breakwater and fuel dock are boxes on the water, and no
// boat's hull box (her length by her beam, and the room her outboard takes astern of a transom) may cross one. fitSlips() settles
// a baked row list against a place plan: a boat that crosses a dock is moved sideways (then along her length) to the nearest clear
// water; a side-tied boat that floats more than a fender's width off the dock it lies by is brought in to a fender's width; one that
// finds no clear water, or ends more than floatMaxM from every dock, is dropped. Pure: the pack (tools/v2-moored-pack.mjs) runs it on Tahoe City's rows, the test checks the result.
//   obstaclesOf(plan) → [{ kind, poly }]; hullBox(row) → 4 corners; fitSlips(rows, plan, { inBox, heightAt }) → the rows kept
import { KIND_DIMS } from './mooredFleet.js';

const DEG = Math.PI / 180;
export const SLIP_FIT = Object.freeze({ sternM: 0.6, marginM: 0.12, fenderM: 0.4, floatM: 0.8, pullMaxM: 5, floatMaxM: 1.2, sideMaxM: 3.2, alongMaxM: 1.6, step: 0.05, minDepthM: 0.8, outboardKinds: Object.freeze(['bowrider', 'covered', 'pontoon']) });
const strip = (a, b, w) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2; return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]; };

export function obstaclesOf(P) {
  const out = [];
  for (const d of P.docks) out.push({ kind: 'dock', poly: d });
  for (const bw of P.breakwater) for (let i = 0; i + 1 < bw.length; i++) out.push({ kind: 'breakwater', poly: strip(bw[i], bw[i + 1], P.breakW) });
  for (const w of P.walks) for (let i = 0; i + 1 < w.length; i++) out.push({ kind: 'walkway', poly: strip(w[i], w[i + 1], P.walkW) });
  for (const f of P.fingers) out.push({ kind: 'finger', poly: strip([f[0], f[1]], [f[2], f[3]], P.fingerW) });
  const F = P.fuel, fz = [-F.dir[1], F.dir[0]];
  out.push({ kind: 'fuel', poly: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [F.x + F.dir[0] * F.len / 2 * a + fz[0] * F.wid / 2 * b, F.z + F.dir[1] * F.len / 2 * a + fz[1] * F.wid / 2 * b]) });
  return out;
}

// the hull box of a boat at (x, z) with this heading: bow ahead, the stern gear astern, grown by `grow` m each side
export function hullBox(r, grow = 0, x = r.x, z = r.z) {
  const D = KIND_DIMS[r.kind], L = D.L * r.scale, B = D.B * r.scale / 2 + grow, h = r.heading * DEG, f = [Math.sin(h), -Math.cos(h)], s = [-f[1], f[0]];
  const aft = (SLIP_FIT.outboardKinds.includes(r.kind) ? SLIP_FIT.sternM : 0) + grow, fwd = L / 2 + grow, back = L / 2 + aft;
  return [[fwd, 1], [fwd, -1], [-back, -1], [-back, 1]].map(([a, b]) => [x + f[0] * a + s[0] * B * b, z + f[1] * a + s[1] * B * b]);
}
const inPoly = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const cross = (a, b, c, d) => orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
export const polysHit = (A, B) => A.some((p) => inPoly(p, B)) || B.some((p) => inPoly(p, A)) || A.some((p, i) => B.some((q, j) => cross(p, A[(i + 1) % A.length], q, B[(j + 1) % B.length])));
const segD = (p, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / l2)); return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t); };
// the clear distance between two polygons (0 when they cross)
export function polyGap(A, B) {
  if (polysHit(A, B)) return 0;
  let m = 1e9;
  for (const p of A) for (let i = 0; i < B.length; i++) m = Math.min(m, segD(p, B[i], B[(i + 1) % B.length]));
  for (const q of B) for (let i = 0; i < A.length; i++) m = Math.min(m, segD(q, A[i], A[(i + 1) % A.length]));
  return m;
}
const bbox = (P) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of P) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };
const near = (a, b, m) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;

export function fitSlips(rows, plan, { inBox, heightAt = null } = {}) {
  const S = SLIP_FIT, obs = obstaclesOf(plan).map((o) => ({ ...o, bb: bbox(o.poly) }));
  const kept = [], boxes = [];
  const clear = (r, x, z, margin) => {
    if (heightAt && heightAt(x, z) > -S.minDepthM) return false;
    const R = hullBox(r, margin, x, z), bb = bbox(R);
    if (obs.some((o) => near(o.bb, bb, 0) && polysHit(R, o.poly))) return false;
    return !boxes.some((q) => near(q.bb, bb, 0) && polysHit(R, q.R));
  };
  const gapOf = (r, x, z) => { const R = hullBox(r, 0, x, z), bb = bbox(R); let m = 1e9; for (const o of obs) if (near(o.bb, bb, 3)) m = Math.min(m, polyGap(R, o.poly)); return m; };
  const stats = { moved: 0, pulled: 0, dropped: 0 };
  for (const r of rows) {
    if (r.kind === 'ball' || r.heading == null || !inBox(r)) { kept.push(r); continue; }
    const h = r.heading * DEG, s = [Math.cos(h), Math.sin(h)], f = [Math.sin(h), -Math.cos(h)], at = (a, l) => [r.x + s[0] * a + f[0] * l, r.z + s[1] * a + f[1] * l];
    let pos = null;
    if (clear(r, r.x, r.z, S.marginM)) {
      pos = [r.x, r.z];
      const g = gapOf(r, r.x, r.z);
      if (g > S.floatM && g < S.pullMaxM) {   // floating off the dock she lies by: in to a fender's width, if the water is clear
        for (let a = 0; a <= S.pullMaxM; a += S.step) {
          let best = null;
          for (const sg of [1, -1]) {
            const q = at(sg * a, 0), gq = gapOf(r, q[0], q[1]);
            if (clear(r, q[0], q[1], S.marginM) && gq >= S.fenderM - 0.05 && gq < g - 0.3 && (!best || gq < best.g)) best = { q, g: gq };
          }
          if (best && best.g <= S.fenderM + 0.15) { pos = best.q; stats.pulled++; break; }
        }
      }
    } else {   // across a dock: the nearest clear water sideways, then with a little along her length
      outer: for (let l = 0; l <= S.alongMaxM; l += 0.2) for (let a = 0; a <= S.sideMaxM; a += S.step) {
        for (const lg of l ? [1, -1] : [1]) for (const sg of a ? [1, -1] : [1]) {
          const q = at(sg * a, lg * l);
          if (clear(r, q[0], q[1], S.marginM)) { pos = q; break outer; }
        }
      }
      if (pos) stats.moved++; else stats.dropped++;
    }
    if (pos && gapOf(r, pos[0], pos[1]) > S.floatMaxM) { stats.dropped++; pos = null; }   // none in open water, off every dock
    if (!pos) continue;
    const row = { ...r, x: +pos[0].toFixed(2), z: +pos[1].toFixed(2) };
    kept.push(row); const R = hullBox(row, 0); boxes.push({ R, bb: bbox(R) });
  }
  fitSlips.stats = stats;
  return kept;
}
