// The south shore's moored fleet baked for v2 (v2/sim/mooredFleet.js planFleet: the rules; render/mooredCraft.js draws it).
//   node tools/v2-moored-pack.mjs [--check]
// Inputs: Lakeside Marina's plan (v2/assets/towns/harbour.json: its wall rows' slips), the piers (v2/assets/towns/piers.json: Ski Run
// Marina's), the buoys (data/geo/south-moorings.json and zephyr-moorings.json: the 2016 survey of every buoy on the lake, TRPA's Tahoe Open Data) projected
// into the world frame as the towns are, the lake bed (the terrain's full sampler) for the depths, and the paddle-wheeler's route (its
// lane kept clear of the buoy boats).
// Output: v2/assets/towns/moored.json { v, note, boats: [[x, z, heading | -1, kind, scale, hull, stripe, cover, phase]] }.
// --check (and v2/tests/moored.test.mjs) compares a fresh plan with the shipped file.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planFleet, packRow, thinFleet, MOORED_KINDS } from '../v2/sim/mooredFleet.js';
import { fitSlips } from '../v2/sim/slipFit.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MOORED_FILE = resolve(ROOT, 'v2/assets/towns/moored.json');

export async function mooredInputs() {
  const { makeGeo } = await import('../src/sim/geo.js');
  const { CURRENT_WATERS } = await import('../src/sim/waters/current.js');
  const { loadTerrain, makeSampler } = await import('../src/sim/terrain-data.js');
  const g = makeGeo(CURRENT_WATERS), S = makeSampler(await loadTerrain('full'));
  const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
  const { trafficOf } = await import('../v2/sim/regions.js');
  const { MOORED } = await import('../v2/sim/mooredFleet.js');
  const { paddleLaps } = await import('../v2/sim/paddleWheeler.js');
  // the paddle-wheelers' lanes: every lap, closed (its last leg back to her pier)
  const keepOut = trafficOf(CURRENT_WATERS).filter((r) => r.kind === 'paddle').flatMap((r) => Object.values(paddleLaps(r)).map((lap) => ({ pts: [...lap, lap[0]].map((q) => q.at), m: MOORED.buoy.laneM })));
  const { listBirthplaces } = await import('../v2/sim/birthplace.js');
  for (const b of listBirthplaces(CURRENT_WATERS, { all: true })) if (!b.berth) keepOut.push({ pts: [[b.x, b.z], [b.x, b.z]], m: MOORED.buoy.startM });   // a start's own water
  // the south shore's buoys, then Tahoe City's and its marina's slips, then Zephyr Cove's (appended: earlier rows keep their places and their hashed looks)
  const moorings = read('data/geo/south-moorings.json').points.map(([lat, lon, type]) => [...g.lonLatToWorld(lon, lat), type]);
  // Tahoe City (TRPA's lake zones Tahoe City/Commons Beach and Lake Forest) and its marina's slips (OSM's docks), on the Tahoe City level's
  // bed inside its box (v1's coarse grid reads that sand shelf as dry): tools/v2-buildings-pack.mjs
  for (const [lat, lon, type] of read('data/geo/tahoe-city-moorings.json').points) moorings.push([...g.lonLatToWorld(lon, lat), type]);
  for (const [lat, lon, type] of read('data/geo/zephyr-moorings.json').points) moorings.push([...g.lonLatToWorld(lon, lat), type]);
  const { inputs: townInputs, tahoeCitySlips } = await import('./v2-buildings-pack.mjs');
  const T = await townInputs(), slips = tahoeCitySlips(T);
  const TB = [-6000, 1000, -27000, -21000], inTc = (x, z) => x > TB[0] && x < TB[1] && z > TB[2] && z < TB[3];
  const heightAt = (x, z) => (T.tcDepth && inTc(x, z) ? -T.tcDepth.depthAt(x, z) : S.height(x, z));
  return { harbour: read('v2/assets/towns/harbour.json'), piers: read('v2/assets/towns/piers.json'), moorings, heightAt, keepOut, slips };
}

export async function packMoored(I = null) {
  I ??= await mooredInputs();
  // Tahoe City's slip boats are then settled against the marina's decks (the place plan, v2/assets/towns/place-tahoecity.json: it does not
  // read the fleet): none across a dock or a walkway, none floating off the dock she lies by, none in another's water (v2/sim/slipFit.js)
  const TC = [-3660, -24320, -3020, -23700], plan = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/place-tahoecity.json'), 'utf8'));
  const boats = thinFleet(fitSlips(planFleet(I), plan, { inBox: (r) => r.x > TC[0] && r.x < TC[2] && r.z > TC[1] && r.z < TC[3], heightAt: I.heightAt }));   // then the busy dusk's fleet: fewer boats, none moved
  const json = { v: 1, note: 'the moored fleet: Lakeside Marina\'s wall rows, Ski Run Marina\'s piers, Tahoe City Marina\'s slips, the buoy fields (TRPA 2016 survey); tools/v2-moored-pack.mjs', kinds: MOORED_KINDS, boats: boats.map(packRow) };
  return { json, text: JSON.stringify(json).replace(/\],\[/g, '],\n['), boats };
}

// The cost bound (the busy dusk plan): the moored triangles submitted at each start pose (before the frustum's culling: each boat at her
// level, render/mooredCraftMesh.js levelFor, the runabouts' L0 only for the nearest few, capL0; balls included), never above the
// fleet's count before the busy dusk's thinning, with its old two-level meshes.
export const TODAY_START_TRIS = Object.freeze({ fannette: 0, narrows: 0, 'ski-run': 23872, harbour: 84424, 'zephyr-cove': 99263, 'tahoe-city': 62238, 'sand-harbor': 0 });
// shapes: with the new boat shapes (?boatshapes=1: the sloop and the pontoon in four levels, render/boatShapes.js)
export async function startTriangles(rows, { shapes = false } = {}) {
  const { buildMooredMeshes, levelsOf, levelFor, capL0, bandedKind } = await import('../v2/render/mooredCraftMesh.js');
  const { MOORED_DRAW } = await import('../v2/render/mooredCraft.js');
  const { CURRENT_WATERS } = await import('../src/sim/waters/current.js');
  const { listBirthplaces } = await import('../v2/sim/birthplace.js');
  const { runs } = buildMooredMeshes({ shapes }), out = {}, tri = (r, lv) => runs[`${r.kind}-${levelsOf(r.kind, shapes)[lv]}`].count / 3;
  for (const b of listBirthplaces(CURRENT_WATERS, { all: true })) {
    const p = b.berth ? [b.berth.x, b.berth.z] : [b.x, b.z], band = { b60: 0, b300: 0, b1200: 0, b3500: 0 }, d = new Float64Array(rows.length), want0 = [];
    let tris = 0, balls = 0;
    rows.forEach((r, i) => {
      d[i] = Math.hypot(r.x - p[0], r.z - p[1]); if (d[i] > MOORED_DRAW.full) return;
      const lv = levelFor(r.kind, d[i], null, false, shapes);
      if (bandedKind(r.kind, shapes) && lv === 0) want0.push(i); else tris += tri(r, lv);
      if (r.kind === 'ball') { balls++; return; }
      band[d[i] <= 60 ? 'b60' : d[i] <= 300 ? 'b300' : d[i] <= 1200 ? 'b1200' : 'b3500']++;
    });
    const keep = capL0(want0, d); want0.forEach((i, k) => { tris += tri(rows[i], k < keep ? 0 : 1); });
    out[b.id] = { tris: Math.round(tris), balls, ...band };
  }
  return out;
}

async function main() {
  const { json, text, boats } = await packMoored();
  const tally = {}; for (const b of boats) tally[`${b.src}:${b.kind}`] = (tally[`${b.src}:${b.kind}`] ?? 0) + 1;
  if (process.argv.includes('--check')) {
    const old = JSON.parse(readFileSync(MOORED_FILE, 'utf8'));
    const same = JSON.stringify(old.boats) === JSON.stringify(json.boats);
    console.log(`moored.json: ${same ? 'matches' : 'DIFFERS'}`); if (!same) process.exit(1);
  } else { writeFileSync(MOORED_FILE, text + '\n'); console.log(`moored.json: ${boats.length} rows`); }
  console.log(JSON.stringify(tally));
  // the per-start triangle check (the pack's cost bound): each start's moored triangles against today's
  const T = await startTriangles(boats.map((b) => ({ x: b.x, z: b.z, kind: b.kind }))), bad = [];
  console.log('start            tris(now / today)   boats <=60 / 60-300 / 300-1200 / 1200-3500   balls');
  for (const [id, t] of Object.entries(T)) {
    const today = TODAY_START_TRIS[id] ?? 0; if (t.tris > today) bad.push(id);
    console.log(`${id.padEnd(14)} ${String(t.tris).padStart(8)} / ${String(today).padStart(6)}   ${t.b60} / ${t.b300} / ${t.b1200} / ${t.b3500}   ${t.balls}${t.tris > today ? '   OVER' : ''}`);
  }
  // the same with the new boat shapes (?boatshapes=1): held to the same line
  const T2 = await startTriangles(boats.map((b) => ({ x: b.x, z: b.z, kind: b.kind })), { shapes: true });
  console.log('with the new boat shapes (?boatshapes=1):');
  for (const [id, t] of Object.entries(T2)) { const today = TODAY_START_TRIS[id] ?? 0; if (t.tris > today) bad.push(`${id} (shapes)`); console.log(`${id.padEnd(14)} ${String(t.tris).padStart(8)} / ${String(today).padStart(6)}${t.tris > today ? '   OVER' : ''}`); }
  if (bad.length) { console.log(`moored triangles above today's at: ${bad.join(', ')}`); process.exit(1); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
