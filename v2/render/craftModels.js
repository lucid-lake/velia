// The gliders' Blender models (tools/gliders: the sailplane, its cockpit, the hang glider, the paraglider, the pilots' flying kit and
// the hill launch's props, v2/assets/gliders) and their triangles read as the game's vertices.
//   CRAFT_FILE.sailplane, .cockpit, .hang, .para, .kit, .launch      the models' URLs (kit: render/gliderPilot.js parseKit's file;
//                                    launch: render/launchSite.js's pieces)
//   loadCrafts(fetchFn) → Promise    fetches the three airframes, the kit and the launch's props once (the air pack's load waits on it; the cockpit is fetched
//                                    only in the cockpit view: render/glider.js); craftBytes(id) then has each
//   readModel(glb, label, slots) → { groups, parts }   the GLB's triangles as the game's vertices (render/gliderMesh.js VF floats each),
//     gathered by the group each node hangs under (its root's name: near, mid, far, …): positions and normals carried into the craft's
//     frame by the node's transform, the slot by the material's name (slots: render/gliderMesh.js SLOT), u and c from the UV map, the ambient occlusion Blender baked from the second UV
//     map's u (1 where a part has none); moving parts (a node with an axis in its extras) by name with their hinge
import { parseGlb, sceneNodes, meshPrimitives, materialOf } from '../engine/gltf.js';

export const CRAFT_FILE = Object.freeze({ sailplane: new URL('../assets/gliders/sailplane.glb', import.meta.url), cockpit: new URL('../assets/gliders/sailplane-cockpit.glb', import.meta.url),
  hang: new URL('../assets/gliders/hang.glb', import.meta.url), para: new URL('../assets/gliders/para.glb', import.meta.url), kit: new URL('../assets/gliders/pilot-kit.bin', import.meta.url),
  launch: new URL('../assets/gliders/launch.glb', import.meta.url) });
const LOADED = Object.freeze(['sailplane', 'hang', 'para', 'kit', 'launch']);
const bytes = {};
let load = null;
export function loadCrafts(fetchFn = globalThis.fetch) {
  load ??= Promise.all(LOADED.map((id) => fetchFn(CRAFT_FILE[id]).then((r) => { if (!r.ok) throw new Error(`${id} model: ${r.status}`); return r.arrayBuffer(); })
    .then((b) => { bytes[id] = b; }))).catch((e) => { load = null; throw e; });
  return load;
}
export function craftBytes(id) {
  if (!bytes[id]) throw new Error(`the ${id} model is not loaded`);
  return bytes[id];
}

export function readModel(glb, label, slots) {
  const g = parseGlb(glb), groups = {}, parts = {};
  const nodes = sceneNodes(g), byIndex = new Map(nodes.map((n) => [n.index, n]));
  const rootOf = (n) => { while (n.parent != null) n = byIndex.get(n.parent); return n.name; };
  for (const n of nodes) {
    const ex = g.json.nodes[n.index].extras;
    if (ex?.axis) parts[n.name] = { pivot: [n.world[12], n.world[13], n.world[14]], axis: ex.axis };
    if (n.mesh == null) continue;
    const out = (groups[rootOf(n)] ??= []), W = n.world;
    for (const pr of meshPrimitives(g, n.mesh)) {
      const slot = slots[materialOf(g, pr.material).name];
      if (slot == null) throw new Error(`${label} model: no slot ${materialOf(g, pr.material).name}`);
      const P = pr.attributes.POSITION.array, N = pr.attributes.NORMAL.array, T = pr.attributes.TEXCOORD_0.array, O = pr.attributes.TEXCOORD_1?.array;
      const idx = pr.indices ? pr.indices.array : Array.from({ length: P.length / 3 }, (_, i) => i);
      for (const i of idx) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2];
        out.push(W[0] * x + W[4] * y + W[8] * z + W[12], W[1] * x + W[5] * y + W[9] * z + W[13], W[2] * x + W[6] * y + W[10] * z + W[14],
          W[0] * a + W[4] * b + W[8] * c, W[1] * a + W[5] * b + W[9] * c, W[2] * a + W[6] * b + W[10] * c, slot, T[i * 2], T[i * 2 + 1], O ? O[i * 2] : 1);
      }
    }
  }
  return { groups, parts };
}
//   packRuns(groups, order, label, vf) → { data, runs }   the groups packed in order into one buffer, each group's run of vertices (vf
//     floats a vertex)
export function packRuns(groups, order, label, vf) {
  const runs = {}; let n = 0;
  for (const k of order) { if (!groups[k]) throw new Error(`${label} model: no ${k}`); n += groups[k].length; }
  const data = new Float32Array(n); let at = 0;
  for (const k of order) { const a = groups[k]; runs[k] = { first: at / vf, count: a.length / vf }; data.set(a, at); at += a.length; }
  return { data, runs };
}
