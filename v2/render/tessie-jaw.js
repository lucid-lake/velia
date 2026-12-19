// Split only the near Blender skin once, at load. Keep its topology elsewhere and the
// same vertex layout, draw call and pose for air, underwater and shadows.
// COLOR_0.a (originally all 1) tags the head. The interior also stores depth in red.
export const JAW = Object.freeze({ skull: 0.75, chin: 0.5, palate: 0.25, floor: 0 });

export function articulateHead(pr, { hinge, jawY: [y0, slope] }) {
  const { POSITION: P, NORMAL: N, COLOR_0: C } = pr.attributes;
  if (!pr.indices || !N || C?.size !== 4) return pr;
  const p = Array.from(P.array), n = Array.from(N.array), c = Array.from(C.array);
  const src = pr.indices.array, indices = [];
  const height = (i) => p[3 * i + 1] - y0 - slope * p[3 * i];
  const skin = (i) => c[4 * i + 2] === 0;
  const cuts = new Map(), rim = [];
  function split(a, b) {
    const key = Math.min(a, b) * P.count + Math.max(a, b);
    if (cuts.has(key)) return cuts.get(key);
    const t = height(a) / (height(a) - height(b));
    const at = (arr, stride, k) => arr[stride * a + k] * (1 - t) + arr[stride * b + k] * t;
    const upper = p.length / 3;
    for (const tag of [JAW.skull, JAW.chin]) {
      for (let j = 0; j < 3; j++) {
        p.push(at(p, 3, j));
        n.push(at(n, 3, j));
        c.push(at(c, 4, j));
      }
      c.push(tag);
    }
    cuts.set(key, upper);
    return upper;
  }
  for (let i = 0; i < P.count; i++) {
    if (skin(i) && p[3 * i] < hinge) c[4 * i + 3] = height(i) < 0 ? JAW.chin : JAW.skull;
  }
  for (let k = 0; k < src.length; k += 3) {
    const a = src[k], b = src[k + 1], d = src[k + 2];
    if (!skin(a) || Math.min(p[3 * a], p[3 * b], p[3 * d]) >= hinge ||
        (height(a) < 0) === (height(b) < 0) && (height(a) < 0) === (height(d) < 0)) {
      indices.push(a, b, d);
      continue;
    }
    const upper = [], lower = [];
    let start, end;
    for (const [i, j] of [[a, b], [b, d], [d, a]]) {
      const below = height(i) < 0;
      (below ? lower : upper).push(i);
      if (below === (height(j) < 0)) continue;
      const u = split(i, j);
      upper.push(u);
      lower.push(u + 1);
      if (below) start = u;
      else end = u;
    }
    for (const face of [upper, lower]) {
      indices.push(face[0], face[1], face[2]);
      if (face.length === 4) indices.push(face[0], face[2], face[3]);
    }
    rim.push([start, end]); // opposite winding to the new edge on the upper skin
  }
  if (!rim.length) return pr;

  // Complete the lip loop behind the hinge, where both jaws are stationary.
  const starts = new Set(rim.map(([i]) => i)), ends = new Set(rim.map(([, j]) => j));
  const first = [...starts].filter(i => !ends.has(i)), last = [...ends].filter(i => !starts.has(i));
  if (first.length !== 1 || last.length !== 1) return pr;
  rim.push([last[0], first[0]]);
  for (const tag of [JAW.palate, JAW.floor]) {
    const sign = tag === JAW.floor ? 1 : -1;
    function inner(x, y, z, depth) {
      const i = p.length / 3;
      p.push(x, y, z);
      n.push(-slope * sign, sign, 0);
      c.push(depth, 0, 0, tag);
      return i;
    }
    // Recess the lining into each half. At zero gape the lips coincide but
    // the two interiors don't fight for depth. Duplicate the edge for hard normals.
    const cx = hinge * 0.54, cy = y0 + slope * cx;
    const centre = inner(cx, cy - sign * 0.032, 0, 1);
    const lining = new Map();
    for (const [i] of rim) {
      const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2];
      lining.set(i, inner(x, y, z, 0));
      inner(x + (cx - x) * 0.12, y + (cy - y) * 0.12 - sign * 0.009, z * 0.88, 0.12);
    }
    for (const [a, b] of rim) {
      const i = lining.get(sign > 0 ? b : a), j = lining.get(sign > 0 ? a : b);
      indices.push(i, j, i + 1, i + 1, j, j + 1, i + 1, j + 1, centre);
    }
  }
  const attr = (src, array) => ({ ...src, array, count: array.length / src.size });
  return { ...pr, indices: { ...pr.indices, array: indices, count: indices.length },
    attributes: { ...pr.attributes, POSITION: attr(P, p), NORMAL: attr(N, n), COLOR_0: attr(C, c) } };
}
