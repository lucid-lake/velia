// The harbour's plan for v2's own harbour draw (v2/render/harbour.js, v2/render/harbourMesh.js): v1's layout (src/harbour-layout.js
// harbourLayout on v1's terrain, seed 1: the same plan the piers file and v1's mesh come from) as a small JSON: the docks, the piles,
// the slips, the breakwaters, the buildings, the ramp, the frame and the entrance. A few kB, fetched only near the harbour.
//   node tools/v2-harbour-bake.mjs [--check]   → v2/assets/towns/harbour.json (rounded to 1 cm; --check demands the shipped bytes)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const HARBOUR_FILE = resolve(ROOT, 'v2/assets/towns/harbour.json');

const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 10000) / 10000;
const pt = (p) => [r2(p[0]), r2(p[1])];

export async function bakeHarbour() {
  const { makeTerrain } = await import('../src/sim/terrain.js');
  const { harbourLayout } = await import('../src/harbour-layout.js');
  const terrain = makeTerrain({ seed: 1 });
  const L = harbourLayout({ terrain, seed: 1 });
  const bed = (x, z) => r2(Math.max(-9, terrain.heightAt(x, z)));
  const out = {
    v: 1, note: 'v1 harbourLayout (src/harbour-layout.js) on v1 terrain, seed 1; tools/v2-harbour-bake.mjs',
    frame: { origin: pt(L.frame.origin), t: [r4(L.frame.t[0]), r4(L.frame.t[1])], n: [r4(L.frame.n[0]), r4(L.frame.n[1])] },
    entrance: { a: pt(L.entrance.a), b: pt(L.entrance.b), centre: pt(L.entrance.centre) },
    docks: L.docks.map((d) => ({ kind: d.kind, a: pt(d.a), b: pt(d.b), width: d.width, deckY: d.deckY, ...(d.head ? { head: true } : {}), bedA: bed(...d.a), bedB: bed(...d.b) })),
    piles: L.piles.map(([x, z, top]) => [r2(x), r2(z), r2(top), bed(x, z)]),
    slips: L.slips.map((s) => ({ id: s.id, dock: s.dock, side: s.side, x: r2(s.x), z: r2(s.z), dir: [r4(s.dir[0]), r4(s.dir[1])] })),
    breakwaters: L.breakwaters.map((b) => ({ kind: b.kind, path: b.path.map(pt), crestY: b.crestY, crestWidth: b.crestWidth, ...(b.baseWidth ? { baseWidth: b.baseWidth } : {}), baseY: b.baseY })),
    buildings: L.buildings.map((b) => ({ kind: b.kind, x: r2(b.x), z: r2(b.z), y: r2(b.y), dir: [r4(b.dir[0]), r4(b.dir[1])], w: b.w, d: b.d, h: b.h })),
    ramp: { a: pt(L.ramp.a), b: pt(L.ramp.b), width: L.ramp.width, yA: r2(L.ramp.yA), yB: r2(L.ramp.yB) },
  };
  return JSON.stringify(out) + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = await bakeHarbour();
  if (process.argv.includes('--check')) {
    const shipped = readFileSync(HARBOUR_FILE, 'utf8');
    if (shipped !== text) { console.error('harbour.json differs from the bake'); process.exit(1); }
    console.log(`harbour.json matches the bake (${text.length} B)`);
  } else {
    mkdirSync(dirname(HARBOUR_FILE), { recursive: true });
    writeFileSync(HARBOUR_FILE, text);
    console.log(`v2/assets/towns/harbour.json: ${text.length} B`);
  }
}
