// The landmarks and the shore flag for v2, baked on v1's terrain.
//   src/landmarks.js createLandmarks   the tea-house ruin on Fannette's summit, the waterfall's ribbon and its plunge foam (v1's
//                                      three.js geometry, run here in node, flattened to world-space triangles; the boulders are
//                                      v2's own: render/rocks.js)
//   tools/vikingsholm.mjs              Vikingsholm at the bay's head (its wings round a courtyard, the square tower and the round
//                                      turret, the lumpy sod roofs and the shakes, the arched doors' carved fans, the oriel, the
//                                      dragon heads), its grounds (the path to the beach, the split-rail fence), its duplex on OSM's
//                                      visitor-centre footprint, and the trees round it (the forest's yard: `trees`)
//   src/shoreFlags.js flagSites        the flagpole on Vikingsholm's lawn (the one site it places off a shore layout on
//                                      Lakeside Marina's plan) and v1's pole mesh; no burgee on a pier (no photo shows one)
//   tools/launchSite.mjs               the glider's hill launches: each ramp's deck and posts, its car park and cars, its windsock (a
//                                      flag site and its pole)
// Each part keeps v1's material as numbers v2's shader reads (render/landmarks.js): kind 0 plain (colour a), 1 v1's
// stoneMaterial (dark b to base a by the stones' noise, the mortar's lines), 3 the
// waterfall's streaming ribbon (uv), 4 the plunge foam; Vikingsholm's in the neutral light (as the tea house's: its sky turned toward
// neutral, trimmed by night) 6 plain, 7 hewn logs, 8 granite boulders in light mortar, 9 the turf (grass a, straw b), 10 the path's sand; the roughness;
// double (v1's DoubleSide); fine (a detail a phone leaves out: render/landmarks.js landmarkParts).
//   node tools/v2-landmarks-bake.mjs [--check]   → v2/assets/towns/landmarks.json (positions to 1 mm; --check demands the bytes)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LANDMARKS_FILE = resolve(ROOT, 'v2/assets/towns/landmarks.json');
const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;

// v1's materials, by the meshes' order in createLandmarks (ruin: four walls, the window, the door, the gable; waterfall: the
// ribbon, the foam)
const STONE_RUIN = { kind: 1, a: 0x6f6c66, b: 0x45433f, rough: 0.92 };
const DARK = { kind: 0, a: 0x15140f, rough: 1 }, GABLE = { kind: 0, a: 0x6f6c66, rough: 0.92, double: true };
const FALL = { kind: 3, a: 0xf2f5f4, b: 0xb9c3c6, rough: 0.4, double: true }, FOAM = { kind: 4, a: 0xe6ecec, rough: 0.6, double: true };
const POLE = { kind: 0, a: 0xd8d2c4, rough: 0.55 };

function flatten(THREE, mesh, mat) {
  const g = mesh.geometry.index ? mesh.geometry : mesh.geometry;
  mesh.updateWorldMatrix(true, false);
  const M = mesh.matrixWorld, N = new THREE.Matrix3().getNormalMatrix(M);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const pos = [], nrm = [], uvs = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(r3(v.x), r3(v.y), r3(v.z));
    if (n) { w.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); nrm.push(r4(w.x), r4(w.y), r4(w.z)); } else nrm.push(0, 1, 0);
    if (mat.kind === 3) uvs.push(r4(uv.getX(i)), r4(uv.getY(i)));
  }
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
  return { ...mat, double: !!mat.double, pos, nrm, ...(uvs.length ? { uv: uvs } : {}), idx };
}

export async function bakeLandmarks() {
  const THREE = await import('three/webgpu');
  const { makeTerrain } = await import('../src/sim/terrain.js');
  const { createLandmarks } = await import('../classic/src/landmarks.js');
  const { flagSites, SHORE_FLAGS } = await import('../classic/src/shoreFlags.js');
  const { harbourPlan } = await import('./v2-harbour-bake.mjs');   // Lakeside Marina's plan (the game's harbour; v1's own stays v1's)
  const terrain = makeTerrain({ seed: 1 });
  const lm = createLandmarks({ terrain, seed: 1 });
  lm.group.updateMatrixWorld(true);
  const byName = (n) => lm.group.children.find((c) => c.name === n);
  const ruin = byName('ruin'), fall = byName('waterfall');
  const ruinMats = [STONE_RUIN, STONE_RUIN, STONE_RUIN, STONE_RUIN, DARK, DARK, GABLE];
  if (ruin.children.length !== ruinMats.length) throw new Error(`ruin: ${ruin.children.length} meshes`);
  const { vikingsholmParts, vikingsholmTrees } = await import('./vikingsholm.mjs');
  const launch = (await import('./launchSite.mjs')).launchParts((x, z) => terrain.heightAt(x, z));
  if (fall.children.length !== 2) throw new Error(`waterfall: ${fall.children.length} meshes`);
  const parts = [
    ...ruin.children.map((m, i) => ({ who: 'ruin', ...flatten(THREE, m, ruinMats[i]) })),
    ...vikingsholmParts(terrain),
    { who: 'waterfall', ...flatten(THREE, fall.children[0], FALL) },
    { who: 'waterfall', ...flatten(THREE, fall.children[1], FOAM) },
    ...launch.parts,
  ];
  // the flags: v1's sites without the shoreline's piers (flagSites places a pier's burgee only from a shore layout)
  const harbour = harbourPlan();
  const sites = [...flagSites({ terrain, harbour }).map((s) => ({ name: s.name, x: r3(s.x), z: r3(s.z), y: r3(s.y), h: s.h, shape: s.shape, col: s.col, L: s.L, H: s.H })), ...launch.flags];
  // v1's pole: CylinderGeometry(0.035, 0.06, 1, 8, 1) from its foot, scaled (h / 6, h, h / 6) a site
  const pole = new THREE.CylinderGeometry(0.035, 0.06, 1, 8, 1); pole.translate(0, 0.5, 0);
  const poles = sites.map((s) => { const m = new THREE.Mesh(pole); m.position.set(s.x, s.y, s.z); m.scale.set(s.h / 6, s.h, s.h / 6); return { who: s.name, ...flatten(THREE, m, POLE) }; });
  const out = { v: 1, note: "v1's src/landmarks.js and src/shoreFlags.js on v1's terrain and layouts; tools/v2-landmarks-bake.mjs",
    stats: { ...lm.stats, boulders: undefined }, flags: { ...SHORE_FLAGS, anchors: undefined, sites }, parts, poles, trees: vikingsholmTrees(terrain) };
  return JSON.stringify(out) + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = await bakeLandmarks();
  const J = JSON.parse(text);
  if (process.argv.includes('--check')) {
    const shipped = readFileSync(LANDMARKS_FILE, 'utf8');
    if (shipped !== text) { console.error('landmarks.json differs from the bake'); process.exit(1); }
    console.log(`landmarks.json matches the bake (${J.parts.length} parts, ${J.flags.sites.length} flags)`);
  } else {
    mkdirSync(dirname(LANDMARKS_FILE), { recursive: true });
    writeFileSync(LANDMARKS_FILE, text);
    console.log(`v2/assets/towns/landmarks.json: ${J.parts.length} parts, ${J.parts.reduce((a, p) => a + p.pos.length / 3, 0)} verts, ${J.flags.sites.length} flags, ${text.length} B`);
    for (const s of J.flags.sites) console.log(`  ${s.name}: (${s.x}, ${s.y}, ${s.z}) h ${s.h}`);
  }
}
