// The sailplane's Blender models read from disk (v2/assets/gliders: render/sailplaneMesh.js SAIL_GLB) for the node tests: the airframe's
// mesh (built once), the cockpit's, a fetch over the files so the render's own loaders run, and the vertices of a model's runs.
import { readFileSync } from 'node:fs';
import { buildSailMesh, buildSailCockpit, loadSailplane, SAIL_GLB } from '../../render/sailplaneMesh.js';
import { VF } from '../../render/gliderMesh.js';

const bytes = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
let M = null, C = null;
export const sailMesh = () => (M ??= buildSailMesh(bytes(SAIL_GLB.airframe)));
export const sailCockpit = () => (C ??= buildSailCockpit(bytes(SAIL_GLB.cockpit)));
export const fsFetch = async (u) => ({ ok: true, status: 200, arrayBuffer: async () => bytes(u) });
export const loadSailplaneFromDisk = () => loadSailplane(fsFetch);
// every vertex of the named runs: { p, n, slot, u, c }
export function verts(mesh, ...runs) {
  const out = [];
  for (const r of runs.map((k) => mesh.runs[k])) for (let i = r.first; i < r.first + r.count; i++) {
    const o = i * VF, d = mesh.data;
    out.push({ p: [d[o], d[o + 1], d[o + 2]], n: [d[o + 3], d[o + 4], d[o + 5]], slot: d[o + 6], u: d[o + 7], c: d[o + 8] });
  }
  return out;
}
