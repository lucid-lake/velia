// A tree's skeleton grown from a preset and a seed: every branch as a list of sections (a ring's centre, its turn and
// its radius) and every leaf as a placement. All the randomness is here, so any number of meshes (the cards' tree, the
// near tree) can be made from one skeleton and share its outline. Plain JS, no DOM: a worker can run it.
//   The grower: the trunk first, then a queue of branches, level by level. Each section turns by a random ±g about x and
// z, g = max(1, 1/√r) × gnarliness (thin twigs wander more than thick limbs), twists about its own axis, and turns
// toward the force's direction by at most strength / r (thin tips bend most). A branch's children sit stratified along
// it (start + (i + rand) × step) at angles from a shuffled slot list (Fisher-Yates on the tree's RNG) jittered ±½ slot,
// so height and angle are not tied and no spiral or tier shows. The last level carries the leaves, placed the same way.
//   Ours: the level-1 angle runs from angle[1][0] at the crown's base to angle[1][1] at the top, and a level's child
// length can follow a table against the height on its parent (`shape`: a pine's rounded top) in place of ez-tree's
// evergreen cone (1 − start). The gnarl and the force read a radius no thinner than rMin: a linear taper makes a
// crown's top limbs millimetres thick, and 1/r would fold them flat. The 'deciduous' section length reads the type as
// written ('deciduous'; ez-tree compares 'Deciduous' and never matches). The parent's turn at a child is interpolated
// from the upper section toward the lower one, as ez-tree does.
// Ported from ez-tree, https://github.com/dgreenheck/ez-tree, commit dcf309bd, src/lib/tree.js lines 247-646 (the
// skeleton) and 736-743 (the shuffle). MIT License, Copyright (c) 2024 Daniel Greenheck; the full notice:
// LICENSES/ez-tree-MIT.txt.
import { rng } from './rng.js';
import { quatAxisAngle, quatMul, rotate, quatFromEuler, eulerFromQuat, slerp } from './math.js';

// the record widths: a section (x, y, z, qx, qy, qz, qw, radius), a branch (first section, section count, radial
// segments, level, bough: the level-1 limb it grows from, −1 on the trunk), a leaf (x, y, z, qx, qy, qz, qw, size, bough)
export const SEC = 8, BR = 5, LEAF = 9;
const DEG = Math.PI / 180;

// a piecewise-linear table [[x, y], …] at x (held flat past its ends)
export function tableAt(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let k = 1; k < tab.length; k++) if (x <= tab[k][0]) { const [x0, y0] = tab[k - 1], [x1, y1] = tab[k]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return tab[tab.length - 1][1];
}

// growSkeleton(P, seed): P a preset (presets.js), all lengths in metres → { H, cb, sec, br, leaf } (typed arrays)
export function growSkeleton(P, seed = P.seed) {
  const r = rng(seed), deciduous = P.type === 'deciduous';
  const sec = [], br = [], leaf = [];
  let boughs = 0;
  const shuffled = (n) => {
    const a = Array.from({ length: n }, (_, k) => k);
    for (let k = n - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
    return a;
  };
  const S = (i, f) => sec[i * SEC + f];
  const at = (i) => [S(i, 0), S(i, 1), S(i, 2)], qAt = (i) => [S(i, 3), S(i, 4), S(i, 5), S(i, 6)];
  const queue = [{ o: [0, -P.sink * P.H, 0], q: [0, 0, 0, 1], length: P.length[0], radius: P.radius[0], level: 0, n: P.sections[0], segs: P.segments[0], bough: -1 }];
  const recordLeaf = (o, q, bough) => {
    const v = P.leaves.sizeVariance;
    leaf.push(o[0], o[1], o[2], q[0], q[1], q[2], q[3], P.leaves.size * (1 + r(v, -v)), bough);
  };
  // the point at t (0..1) along the branch whose sections are s0 … s0 + ns − 1: its origin, radius and turn
  const along = (s0, ns, t) => {
    const k = Math.min(ns - 1, Math.floor(t * (ns - 1))), A = s0 + k, B = k === ns - 1 ? A : A + 1, a = t * (ns - 1) - k;
    const oA = at(A), oB = at(B);
    return { o: [oA[0] + (oB[0] - oA[0]) * a, oA[1] + (oB[1] - oA[1]) * a, oA[2] + (oB[2] - oA[2]) * a], r: S(A, 7) + (S(B, 7) - S(A, 7)) * a, q: slerp(qAt(B), qAt(A), a) };
  };
  // n placements stratified from `start` to the tip, each at its shuffled radial slot, tilted by `tilt(t)` (radians)
  const place = (n, start, tilt, s0, ns, put) => {
    const off = r(), step = (1 - start) / n, slots = shuffled(n);
    for (let i = 0; i < n; i++) {
      const t = start + (i + r()) * step, p = along(s0, ns, t);
      const radial = 2 * Math.PI * (off + (slots[i] + r(0.5, -0.5)) / n);
      put(t, p, quatMul(p.q, quatMul(quatAxisAngle(0, 1, 0, radial), quatAxisAngle(1, 0, 0, tilt(t)))));
    }
  };
  const fdir = P.force.direction, fl = Math.hypot(fdir[0], fdir[1], fdir[2]), target = [fdir[0] / fl, fdir[1] / fl, fdir[2] / fl];

  for (let qi = 0; qi < queue.length; qi++) {
    const b = queue[qi], n = b.n, s0 = sec.length / SEC;
    const segLen = b.length / n / (deciduous ? Math.max(1, P.levels - 1) : 1);
    const o = b.o.slice();
    let e = eulerFromQuat(b.q);
    for (let i = 0; i <= n; i++) {
      let rad = b.radius;
      if (i === n && b.level === P.levels) rad = 0.001;
      else rad *= deciduous ? 1 - P.taper[b.level] * (i / n) : 1 - i / n;
      const q = quatFromEuler(e);
      sec.push(o[0], o[1], o[2], q[0], q[1], q[2], q[3], rad);
      if (i === n) break;
      const d = rotate(q, [0, segLen, 0]);
      o[0] += d[0]; o[1] += d[1]; o[2] += d[2];
      const rw = Math.max(rad, P.rMin);   // (the wood's radius as the gnarl and the force see it)
      const g = Math.max(1, 1 / Math.sqrt(rw)) * P.gnarliness[b.level];
      e = [e[0] + r(g, -g), e[1], e[2] + r(g, -g)];
      let qs = quatMul(quatFromEuler(e), quatAxisAngle(0, 1, 0, P.twist[b.level]));
      // turn the section's axis toward the force's direction (away from it for a negative strength), by at most the
      // angle between them
      const up = rotate(qs, [0, 1, 0]);
      const ax = [up[1] * target[2] - up[2] * target[1], up[2] * target[0] - up[0] * target[2], up[0] * target[1] - up[1] * target[0]];
      const sinA = Math.hypot(ax[0], ax[1], ax[2]);
      if (sinA > 1e-6) {
        const full = Math.atan2(sinA, up[0] * target[0] + up[1] * target[1] + up[2] * target[2]);
        const turn = Math.max(-full, Math.min(full, P.force.strength / rw));
        qs = quatMul(quatAxisAngle(ax[0] / sinA, ax[1] / sinA, ax[2] / sinA, turn), qs);
      }
      e = eulerFromQuat(qs);
    }
    br.push(s0, n + 1, b.segs, b.level, b.bough);
    const ns = n + 1, last = s0 + n;
    // a deciduous branch goes on from its own tip (the next level, as many sections and segments), or ends in a leaf
    if (deciduous) {
      if (b.level < P.levels) queue.push({ o: at(last), q: qAt(last), length: P.length[b.level + 1], radius: S(last, 7), level: b.level + 1, n, segs: b.segs, bough: b.bough });
      else recordLeaf(at(last), qAt(last), b.bough);
    }
    if (b.level === P.levels) {
      place(P.leaves.count, P.leaves.start, () => P.leaves.angle * DEG, s0, ns, (t, p, q) => recordLeaf(p.o, q, b.bough));
    } else {
      const lv = b.level + 1, a = P.angle[lv], st = P.start[lv], shape = P.shape?.[lv];
      const tilt = Array.isArray(a) ? (t) => (a[0] + (a[1] - a[0]) * (t - st) / (1 - st)) * DEG : () => a * DEG;
      place(P.children[b.level], st, tilt, s0, ns, (t, p, q) => queue.push({
        o: p.o, q, radius: P.radius[lv] * p.r, level: lv, n: P.sections[lv], segs: P.segments[lv],
        length: P.length[lv] * (deciduous ? 1 : shape ? tableAt(shape, t) : 1 - t),
        bough: lv === 1 ? boughs++ : b.bough,
      }));
    }
  }
  return { H: P.H, cb: P.start[1], sec: Float64Array.from(sec), br: Int32Array.from(br), leaf: Float64Array.from(leaf) };
}
