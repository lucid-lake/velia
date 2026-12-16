// The sailplane's Blender models read from disk (v2/assets/gliders: render/sailplaneMesh.js SAIL_GLB) for the node tests: the airframe's
// mesh (built once), the cockpit's, a fetch over the files so the render's own loaders run, the vertices of a model's runs, and the
// canopy's modelled glass's height over a point.
import { readFileSync } from 'node:fs';
import { buildSailMesh, buildSailCockpit, loadSailplane, SAIL_GLB } from '../../render/sailplaneMesh.js';
import { VF } from '../../render/gliderMesh.js';

const bytes = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
let M = null, C = null;
export const sailMesh = () => (M ??= buildSailMesh(bytes(SAIL_GLB.airframe)));
export const sailCockpit = () => (C ??= buildSailCockpit(bytes(SAIL_GLB.cockpit)));
export const fsFetch = async (u) => ({ ok: true, status: 200, arrayBuffer: async () => bytes(u) });
export const loadSailplaneFromDisk = () => loadSailplane(fsFetch);
// the canopy's outer face (the near glass run) over x, z: its highest point there (m), or null off the glass
export function glassY(x, z) {
  const G = verts(sailMesh(), 'glass'); let best = null;
  for (let i = 0; i < G.length; i += 3) {
    const [a, b, c] = [G[i].p, G[i + 1].p, G[i + 2].p], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-12) continue;
    const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
    if (Math.min(l1, l2, l3) < -1e-9) continue;
    const y = l1 * a[1] + l2 * b[1] + l3 * c[1]; if (best == null || y > best) best = y;
  }
  return best;
}
// every vertex of the named runs: { p, n, slot, u, c }
export function verts(mesh, ...runs) {
  const out = [];
  for (const r of runs.map((k) => mesh.runs[k])) for (let i = r.first; i < r.first + r.count; i++) {
    const o = i * VF, d = mesh.data;
    out.push({ p: [d[o], d[o + 1], d[o + 2]], n: [d[o + 3], d[o + 4], d[o + 5]], slot: d[o + 6], u: d[o + 7], c: d[o + 8] });
  }
  return out;
}
