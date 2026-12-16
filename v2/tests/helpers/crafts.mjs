// The gliders' Blender models read from disk (v2/assets/gliders: render/craftModels.js CRAFT_FILE) for the node tests: each model's
// bytes, the hang glider's and the paraglider's meshes (built once), and a fetch over the files so the render's own loader runs.
import { readFileSync } from 'node:fs';
import { CRAFT_FILE, loadCrafts } from '../../render/craftModels.js';
import { buildHangMesh } from '../../render/gliderMesh.js';
import { buildParaMesh } from '../../render/paraMesh.js';

const read = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const craftFile = (id) => read(CRAFT_FILE[id]);
let H = null, P = null;
export const hangMesh = () => (H ??= buildHangMesh(craftFile('hang')));
export const paraMesh = () => (P ??= buildParaMesh(craftFile('para')));
const fsFetch = async (u) => ({ ok: true, status: 200, arrayBuffer: async () => read(u) });
export const loadCraftsFromDisk = () => loadCrafts(fsFetch);
