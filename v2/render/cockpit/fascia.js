// A moulded surround follows each switch bank's actual curvature. The two
// bakes have different beams. Keep the hardware and moving cover independent.
export function fascia(asset) {
  const { json, streams: { position: p } } = asset;
  const { meshes, materials, roles } = json;
  crownGuard(asset);
  // The smaller DAWN plate uses the same powder coat. Only the switch
  // banks span the centreline.
  const panel = meshes.find(m => {
    if (materials[m.mat].name !== 'ck_powder') return false;
    let port = false, starboard = false;
    for (let i = m.vfirst; i < m.vfirst + m.vcount; i++) {
      port ||= p[i * 3] < 0;
      starboard ||= p[i * 3] > 0;
    }
    return port && starboard;
  });
  // Raise the upper stainless reveal with the brow to clear the REEF scale.
  const trim = meshes.find(m => materials[m.mat].name === 'ck_stainless_brushed' &&
    json.nodes[m.node].parent === json.nodes[panel.node].parent);
  for (let i = trim.vfirst; i < trim.vfirst + trim.vcount; i++) {
    if (p[3 * i + 1] > 0.30) p[3 * i + 1] += 0.018;
  }
  const mat = materials.push({ ...materials[panel.mat], name: 'ck_surround' }) - 1;
  const g = { node: roles.content, mat, p: [], n: [], uv: [], i: [] };
  for (const side of [-1, 1]) {
    const points = [];
    for (let i = panel.vfirst; i < panel.vfirst + panel.vcount; i++) {
      if (p[3 * i] * side > 0) points.push(p.subarray(3 * i, 3 * i + 3));
    }
    const top = Math.max(...points.map(v => v[1]));
    const bottom = Math.min(...points.map(v => v[1]));
    const curve = points.filter(v => v[1] === top).sort((a, b) => a[0] - b[0]);
    for (const v of points) if (v[1] === top) v[1] += 0.018;
    surround(g, curve, bottom, top + 0.034);
  }
  return g;
}

// Offset from panel edge, depth above face, amount of ivory over navy.
const profile = [
  [-0.012, 0.012, 0], [-0.012, 0.057, 0], [-0.006, 0.068, 0],
  [0.009, 0.070, 0], [0.011, 0.072, 1], [0.026, 0.070, 1],
  [0.040, 0.058, 1], [0.051, 0.031, 1], [0.054, -0.010, 1],
];

function surround(g, curve, bottom, top) {
  const left = curve[0][0], right = curve.at(-1)[0], radius = 0.050;
  const path = [];
  for (let k = 0; k < 4; k++) {
    const cx = k === 0 || k === 3 ? right - radius : left + radius;
    const cy = k < 2 ? top - radius : bottom + radius;
    for (let j = 0; j <= 6; j++) {
      const a = (k + j / 6) * Math.PI / 2;
      path.push([cx, cy, Math.cos(a), Math.sin(a)]);
    }
    // The long edges follow the original panel, including its sharper outer bend.
    if (k % 2 === 0) {
      const row = curve.filter(([x]) => x > left + radius && x < right - radius);
      for (const [x] of k === 0 ? row.reverse() : row) path.push([x, cy, 0, k === 0 ? 1 : -1]);
    }
  }
  const start = g.p.length / 3, stride = profile.length;
  for (const [cx, cy, dx, dy] of path) {
    const i = g.p.length / 3;
    const next = start + (i - start + stride) % (path.length * stride);
    for (const [j, [offset, height, ivory]] of profile.entries()) {
      const x = cx + dx * (radius + offset), y = cy + dy * (radius + offset);
      let k = 1;
      while (k < curve.length - 1 && x > curve[k][0]) k++;
      const a = curve[k - 1], b = curve[k], slope = (b[2] - a[2]) / (b[0] - a[0]);
      const z = a[2] + slope * (x - a[0]);
      const prev = profile[Math.max(0, j - 1)], after = profile[Math.min(stride - 1, j + 1)];
      const dr = after[0] - prev[0], dz = after[1] - prev[1];
      const nx = -dx * dz - slope * dr, ny = -dy * dz, len = Math.hypot(nx, ny, dr);
      g.p.push(x, y, z + height);
      g.n.push(nx / len, ny / len, dr / len);
      g.uv.push(ivory, height);
      if (j) g.i.push(i + j - 1, i + j, next + j, i + j - 1, next + j, next + j - 1);
    }
  }
}

// Bow the existing stainless guard over the compass. A smooth transition
// leaves the mounting feet fixed. Transform normals by the inverse transpose.
function crownGuard({ json, streams }) {
  const { position: p, normal: n } = streams;
  const guard = json.meshes.find(m => {
    if (json.nodes[m.node].parent !== json.roles.helm || json.materials[m.mat].name !== 'ck_stainless_tube') return false;
    // Only the protective rail extends above the compass in helm space.
    for (let i = m.vfirst; i < m.vfirst + m.vcount; i++) if (p[3 * i + 1] > 1.05) return true;
    return false;
  });
  for (let i = guard.vfirst; i < guard.vfirst + guard.vcount; i++) {
    const x = p[3 * i], y = p[3 * i + 1];
    const t = Math.max(0, Math.min(1, (y - 0.5) / 0.5));
    const ease = t * t * (3 - 2 * t);
    const drop = 1.22 * x * x;
    p[3 * i + 1] -= drop * ease;
    const ny = n[4 * i + 1] / (1 - drop * 12 * t * (1 - t));
    const nx = n[4 * i] + 2.44 * x * ease * ny, nz = n[4 * i + 2];
    const scale = 127 / Math.hypot(nx, ny, nz);
    n[4 * i] = Math.round(nx * scale);
    n[4 * i + 1] = Math.round(ny * scale);
    n[4 * i + 2] = Math.round(nz * scale);
  }
}
