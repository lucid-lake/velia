// The trimmed cockpit (owner, 2026-11-27): the two dial pods, BINOS and VHF leave the coaming (lens.js), and the cockpit ends right at
// the console's outer corner (where BINOS stood) with the original finish: the front coaming's own teak cap and the cream under it run
// straight on at the console's height, turn aft round a rounded corner and close off. No hump: the original side panels (the rise of
// the cap from 0.40 to 0.81 m, the tall cream walls, the seat-back shapes) are gone, and nothing stands outboard of the end. Pure (no
// DOM, no GPU): it edits a parsed asset (asset.js parseCockpit) before the upload.
//   1. level   over the console's corner (lowX..cutX) the cap's rise is taken out: each station of the cap is lowered as a whole (its
//              own cross-section kept) so its top stays at the front deck's height; the cream under it gives way above lowY
//   2. cut     at |x| = cutX the shell is cut clean: triangles wholly outboard fold away, triangles across the plane are clipped (their
//              kept part appended); the cut's edge is the cap's and the coaming's cross-section, chained into polylines
//   3. finish  those cross-sections (teak and cream, as the bake made them) are swept on: a short straight run, a quarter turn aft round
//              a vertical axis, then straight aft as the cockpit's side to the shell's own aft end (off the bottom of the screen, as the
//              original sides ran), at the console's height; closed with their own face; both sides mirrored
//   const t = trimCockpit(asset)  → { cutX, deck, folded, clipped, swept, sections }   (asset: { json, streams, indices, vertices })
import { composeNodes } from './asset.js';
import { appendParts } from './append.js';

export const TRIM = Object.freeze({
  cutX: 2.22,     // m: the console's outer corner: the last station where the front coaming is still its own clean box (its cap
                  //   level at 0.40 m, 23 cm deep; outboard of it the cap starts its rise and the corner panel BINOS stood on turns)
  lowX: 2.22,     // m: the cap starts to rise just outboard of this (0.40 m at 2.2, 0.62 m at 2.5 in the bake)
  lowY: 0.25,     // m: the cream gives way above this; below it (the corner panel's face, its lower trim) nothing moves
  band: 0.1,      // m: the cap's own depth from its top (moved whole)
  frontZ: -1.4,   // m (root z, + aft): the front coaming's box lies forward of this (its aft face at -1.47 m there); aft of it, the sole
  run: 0.03,      // m: the finish runs straight on this far past the corner
  inner: 0.15,    // m: the turn's inner radius (from the section's aft edge to the turn's axis)
  sweep: 0.34,    // m: longitudinal radius of the inner rail, keeping the shoulder low and narrow
  aft: 6.0,       // m (root z): the side runs aft to here, the original shell's own aft end (well past the bottom of the screen)
  soleX: 2.38,    // m: the sole is cut here, under the side's inner face (cutX + run + inner), so no gap shows between them
  steps: 14,      // the quarter turn's stations
});

const identity = (W, o) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].every((v, i) => Math.abs(W[o + i] - v) < 1e-6);
const SHELL = new Set(['ck_gelcoat', 'ck_teak_cap']), CUT = new Set([...SHELL, 'ck_teak_sole']);   // the sole is cut too (nothing outboard), not finished

// the convex hull (monotone chain) of [u, v, payload] points, counter-clockwise
function hull2(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export function trimCockpit(a) {
  const { json, streams } = a, P = streams.position, N = streams.normal, UV = streams.uv, SH = streams.sh, I = a.indices;
  const W = composeNodes(json.nodes);
  const deck = W[16 * (json.roles?.winch?.jib?.at ?? 0) + 13];   // the front deck's top: the winches' base (0.40 m)
  const C = TRIM;
  const meshes = json.meshes.filter((m) => identity(W, 16 * m.node));   // the shell, the console's trim: all in the root's frame
  const shell = meshes.filter((m) => SHELL.has(json.materials[m.mat].name));
  const capMesh = shell.find((m) => json.materials[m.mat].name === 'ck_teak_cap');
  const t = { cutX: C.cutX, deck, folded: 0, clipped: 0, swept: 0, sections: 0 };

  // ---- 1. level: the cap's top by |x| (1 cm bins) over the corner, forward of frontZ ----
  const bins = new Map();
  for (let v = capMesh.vfirst; v < capMesh.vfirst + capMesh.vcount; v++) {
    const ax = Math.abs(P[3 * v]); if (ax < C.lowX - 0.05 || ax > C.cutX + 0.06 || P[3 * v + 2] > C.frontZ) continue;
    const k = Math.round(ax * 100); bins.set(k, Math.max(bins.get(k) ?? -9, P[3 * v + 1]));
  }
  const capTop = (ax) => { const k = ax * 100, k0 = Math.floor(k), f = k - k0, a0 = bins.get(k0) ?? deck, a1 = bins.get(k0 + 1) ?? a0; return Math.max(deck, a0 + (a1 - a0) * f); };
  const seen = new Uint8Array(json.layout.vertexCount);
  for (const m of shell) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
    if (seen[v]) continue; seen[v] = 1;
    const ax = Math.abs(P[3 * v]), y = P[3 * v + 1];
    if (ax <= C.lowX || ax > C.cutX + 0.06 || P[3 * v + 2] > C.frontZ || y <= C.lowY) continue;
    const top = capTop(ax), d = top - deck; if (d <= 1e-5) continue;
    const yb = top - C.band;
    if (y >= yb) P[3 * v + 1] = y - d;
    else { const k = (yb - d - C.lowY) / Math.max(1e-6, yb - C.lowY); P[3 * v + 1] = C.lowY + (y - C.lowY) * Math.max(0, k); }
  }

  // ---- 2. cut at |x| = cutX: fold what lies outboard, clip what crosses; collect the cut's segments per material and side ----
  const attr = (v) => ({ p: [P[3 * v], P[3 * v + 1], P[3 * v + 2]], n: [N[4 * v] / 127, N[4 * v + 1] / 127, N[4 * v + 2] / 127], uv: UV ? [UV[2 * v], UV[2 * v + 1]] : [0, 0], sh: SH ? [SH[3 * v], SH[3 * v + 1], SH[3 * v + 2]] : [0, 0.2, 0.35] });
  const lerp = (A, B, f) => { const L = (x, y) => x.map((u, i) => u + (y[i] - u) * f); const n = L(A.n, B.n), l = Math.hypot(...n) || 1; return { p: L(A.p, B.p), n: n.map((u) => u / l), uv: L(A.uv, B.uv), sh: L(A.sh, B.sh) }; };
  const clipParts = [], segs = new Map();   // segs: `${mat}|${side}` → [[A, B], …] (points on the plane)
  for (const m of meshes) {
    const mname = json.materials[m.mat].name, inShell = CUT.has(mname);
    let part = null;
    for (let k = m.first; k < m.first + m.count; k += 3) {
      const ids = [I[k], I[k + 1], I[k + 2]]; if (ids[0] === ids[1] && ids[1] === ids[2]) continue;
      const X0 = mname === 'ck_teak_sole' ? C.soleX : C.cutX;
      const out = ids.map((v) => Math.abs(P[3 * v]) > X0), no = out.filter(Boolean).length;
      if (!no || !inShell) continue;   // only the shell is cut: the console's own parts by the line (REEF's words, its trim) stay whole, inside the finished end
      I[k + 1] = I[k]; I[k + 2] = I[k]; t.folded++;   // the original folds away; a crossing triangle's kept part is appended
      if (!inShell) continue;
      if (no === 3 && new Set(ids.map((v) => Math.sign(P[3 * v]))).size === 1) continue;   // wholly outboard on one side (a triangle spanning both sides keeps its middle)
      // clipped against both planes in turn (a big sole triangle can reach past both); each plane's crossing points are the cut
      let poly = ids.map(attr); const cuts = [];
      for (const side of [1, -1]) {
        const X = side * X0, inside = (q) => side * q.p[0] <= X0, next = [], cut = [];
        for (let e = 0; e < poly.length; e++) {
          const A = poly[e], B = poly[(e + 1) % poly.length], ai = inside(A), bi = inside(B);
          if (ai) next.push(A);
          if (ai !== bi) { const f = (X - A.p[0]) / (B.p[0] - A.p[0]), Q = lerp(A, B, f); Q.p[0] = X; next.push(Q); cut.push(Q); }
        }
        poly = next; if (cut.length === 2) cuts.push({ side, cut });
        if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      part ??= { node: m.node, mat: m.mat, p: [], n: [], uv: [], sh: [], i: [] };
      const b0 = part.p.length / 3;
      for (const q of poly) { part.p.push(...q.p); part.n.push(...q.n); part.uv.push(...q.uv); part.sh.push(...q.sh); }
      for (let j = 1; j + 1 < poly.length; j++) part.i.push(b0, b0 + j, b0 + j + 1);
      t.clipped++;
      for (const { side, cut } of cuts) if (SHELL.has(mname) && cut[0].p[2] < C.frontZ && cut[1].p[2] < C.frontZ) {   // the front coaming's section (the sole aft of it is only cut)
        const key = `${m.mat}|${side}|${m.node}`; if (!segs.has(key)) segs.set(key, []); segs.get(key).push(cut);
      }
    }
    if (part) clipParts.push(part);
  }

  // ---- 3. finish: chain each material's segments into polylines and sweep them round the corner ----
  const keyOf = (q) => `${q.p[1].toFixed(5)},${q.p[2].toFixed(5)}`;
  const chains = (list) => {
    const out = [], used = new Uint8Array(list.length), ends = new Map();
    list.forEach((s, i) => { for (const e of [0, 1]) { const k = keyOf(s[e]); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
    for (let i = 0; i < list.length; i++) {
      if (used[i]) continue; used[i] = 1;
      const line = [list[i][0], list[i][1]];
      for (const dir of [1, -1]) {   // grow at the tail, then at the head
        for (;;) {
          const tip = dir > 0 ? line[line.length - 1] : line[0], nb = (ends.get(keyOf(tip)) ?? []).find((j) => !used[j]);
          if (nb == null) break;
          used[nb] = 1; const s = list[nb], next = keyOf(s[0]) === keyOf(tip) ? s[1] : s[0];
          if (dir > 0) line.push(next); else line.unshift(next);
        }
      }
      if (line.length >= 3) out.push(line);
    }
    return out;
  };
  const sweptParts = [];
  for (const [key, list] of segs) {
    const [mat, sideS, node] = key.split('|').map(Number), side = sideS;
    const lines = chains(list); t.sections += lines.length;
    // Sweep a rigid cross-section along an ellipse. Using the tangent angle for
    // the normal keeps the teak the same width around the entire shoulder.
    let zmax = -9; for (const L of lines) for (const q of L) zmax = Math.max(zmax, q.p[2]);
    const xA = side * (C.cutX + C.run), zA = zmax + C.sweep;
    const part = { node, mat, p: [], n: [], uv: [], sh: [], i: [] };
    const stations = [{ x: side * C.cutX, z: zmax, th: 0, s: 0 }, { x: xA, z: zmax, th: 0, s: C.run }];
    for (let k = 1; k <= C.steps; k++) {
      const u = (k / C.steps) * Math.PI / 2, prev = stations[k];
      const x = xA + side * C.inner * Math.sin(u), z = zA - C.sweep * Math.cos(u);
      const th = Math.atan2(C.sweep * Math.sin(u), C.inner * Math.cos(u));
      stations.push({ x, z, th, s: prev.s + Math.hypot(x - prev.x, z - prev.z) });
    }
    const dz = Math.max(0, C.aft - zA); if (dz > 0) stations.push({ ...stations.at(-1), z: C.aft, s: stations.at(-1).s + dz });   // the side, straight aft
    for (const L of lines) {
      const base = part.p.length / 3, nL = L.length;
      stations.forEach((st, si) => {
        const c = Math.cos(st.th), sn = Math.sin(st.th);
        for (const q of L) {
          const r = zmax - q.p[2];
          const x = st.x + side * r * sn, z = st.z - r * c;
          const nx = q.n[0] * c + side * (-q.n[2]) * sn, nz = q.n[2] * c + side * q.n[0] * sn;   // the normal turned with the section
          const arc = st.s + r * st.th;
          part.p.push(x, q.p[1], z); part.n.push(nx, q.n[1], nz); part.uv.push(q.uv[0] + side * arc * 0.5, q.uv[1]); part.sh.push(...q.sh);
        }
        if (si) for (let j = 0; j + 1 < nL; j++) { const a0 = base + (si - 1) * nL + j, b0 = base + si * nL + j; if (side > 0) part.i.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); else part.i.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }   // a mirrored side winds the other way (the shader turns a back face's normal)
      });
    }
    // close off: one face over the whole section at the last station (its outline's hull in the section's plane), facing along the
    // run; the teak's face stands 1 mm proud of the cream's so the cap's end grain shows over it
    {
      const teak = json.materials[mat].name === 'ck_teak_cap', pts = [];
      for (const L of lines) for (const q of L) pts.push(q);
      const hull = hull2(pts.map((q) => [C.inner + zmax - q.p[2], q.p[1], q]));   // (distance forward of the axis, height): the section's plane at the end
      const cB = part.p.length / 3, xEnd = side * (C.cutX + C.run), zEnd = zA + dz + (teak ? 0.001 : 0);
      let my = 0, mr = 0; for (const h of hull) { mr += h[0]; my += h[1]; } my /= hull.length; mr /= hull.length;
      part.p.push(xEnd + side * mr, my, zEnd); part.n.push(0, 0, 1); part.uv.push(0, 0.5); part.sh.push(...hull[0][2].sh);
      for (const h of hull) { part.p.push(xEnd + side * h[0], h[1], zEnd); part.n.push(0, 0, 1); part.uv.push(0, h[2].uv[1]); part.sh.push(...h[2].sh); }
      for (let j = 0; j < hull.length; j++) { const p1 = cB + 1 + j, p2 = cB + 1 + ((j + 1) % hull.length); if (side > 0) part.i.push(cB, p1, p2); else part.i.push(cB, p2, p1); }
    }
    if (part.i.length) { sweptParts.push(part); t.swept += part.p.length / 3; }
  }
  appendParts(a, [...clipParts, ...sweptParts]);
  // the pods' groups (and so their anchors, which the fold tabs read) stand in at the cut
  for (const side of ['chart', 'wind']) {
    const g = json.roles?.inst?.[side]?.g; if (g == null) continue;
    const p = json.nodes[g].p; p[0] = Math.sign(p[0]) * Math.min(Math.abs(p[0]), C.cutX + C.run);
  }
  json.trim = { cutX: C.cutX, deck };
  return t;
}
