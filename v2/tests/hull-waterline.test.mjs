// Halcyon in the water at her hull: the race livery's waterline (render/boatModels.js: the lake fleet's wet band
// and contact tone, render/boatLook.js blWaterline, on her own hull; the counter's downward faces take her topsides' colour,
// render/boat/models.js hullSkin), her contact plan drawn in at the transom (render/boatContact.js stern), and the bow's white with no
// speed gap between the contact ring and the roll (render/wake.js BOW_LOW, the roll on her own waterline plan BOW_FIT).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGlb } from '../engine/gltf.js';
import { buildBoatModels, hullSkin, sheerFn, LIVERY } from '../render/boat/models.js';
import { HULL_WATERLINE, hullWaterlineK, hullFilm } from '../render/boatModels.js';
import { MENISCUS } from '../render/boat/meniscus.js';
import { BOAT_LOOK } from '../render/boatLook.js';
import { planHalfBeam, createBoatContact } from '../render/boatContact.js';
import { HERO_CONTACT, createHeroContact } from '../render/heroContact.js';
import { bowHalfBreadth, bowWhite } from '../render/wake.js';
import { WAKE } from '../sim/wake.js';
import { buildHull } from '../render/boat/mesh.js';
import { BOAT_MODELS } from '../../tools/build/glb-pack.mjs';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import CANVAS from '../../src/boat/canvas.json' with { type: 'json' };

globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// the hull mesh's waterline half-breadth (m) at hull-frame z (the widest crossing of the y = 0 plane within ±dz)
const HULL = buildHull(DEFAULT_DIMS, { foils: false });
function waterlineAt(z, dz = 0.13) {
  const p = HULL.position, idx = HULL.index; let w = 0;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const i = idx[t + e], j = idx[t + (e + 1) % 3], ya = p[3 * i + 1], yb = p[3 * j + 1];
    if ((ya > 0) === (yb > 0)) continue;
    const k = ya / (ya - yb), x = p[3 * i] + k * (p[3 * j] - p[3 * i]), zz = p[3 * i + 2] + k * (p[3 * j + 2] - p[3 * i + 2]);
    if (Math.abs(zz - z) <= dz) w = Math.max(w, Math.abs(x));
  }
  return w;
}

test('the counter: her stern overhang\'s downward faces are the hull skin (navy), the deck and the cabin\'s undersides are not', () => {
  const sheer = sheerFn(DEFAULT_DIMS);
  assert.equal(hullSkin([0.8, 0.12, 4.0], [0, -0.98, 0.2], sheer), true, 'the counter under the transom');
  assert.equal(hullSkin([0.8, 0.3, 4.4], [0, -0.8, 0.5], sheer), true, 'its aft rise');
  assert.equal(hullSkin([0.8, 0.7, 4.0], [0, -0.9, 0.2], sheer), false, 'a downward face high in the stern (the deck\'s gear)');
  assert.equal(hullSkin([0.8, 0.2, 1.0], [0, -0.9, 0.2], sheer), false, 'a downward face amidships');
  // the built boat: no gelcoat face looks down in the counter's box (left gelcoat it was the pale faceted wedge under her transom)
  const raw = Object.fromEntries(BOAT_MODELS.map((n) => [n, parseGlb(readFileSync(resolve(ROOT, 'models/boat', `${n}.glb`)))]));
  const S = buildBoatModels(raw, { dims: DEFAULT_DIMS, canvas: CANVAS.variants[CANVAS.default] });
  const li = S.records.findIndex((r) => r.name === 'hull_livery'), gi = S.records.findIndex((r) => r.name === 'gelcoat');
  let gel = 0, liv = 0;
  for (let t = 0; t < S.index.length; t += 3) {
    const m = S.mat[S.index[t]]; if (m !== li && m !== gi) continue;
    const P = [0, 1, 2].map((k) => [0, 1, 2].map((j) => S.position[S.index[t + k] * 3 + j]));
    const c = [0, 1, 2].map((j) => (P[0][j] + P[1][j] + P[2][j]) / 3);
    const e1 = P[1].map((v, j) => v - P[0][j]), e2 = P[2].map((v, j) => v - P[0][j]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n);
    if (!(l > 1e-9) || n[1] / l > -0.7) continue;
    if (c[2] > LIVERY.counter.z + 0.2 && c[1] > 0.0 && c[1] < 0.4) { if (m === gi) gel++; else liv++; }
  }
  assert.ok(liv > 200, `the counter's downward faces painted: ${liv}`);
  assert.equal(gel, 0, 'none left as the gelcoat');
});

test('the livery\'s waterline: the wet band 12-20 cm (the lake fleet\'s), the contact tone at the drawn water, dry topsides above', () => {
  assert.deepEqual(HULL_WATERLINE.wetM, BOAT_LOOK.wetM); assert.equal(HULL_WATERLINE.contactPx, BOAT_LOOK.contactPx);
  const dry = hullWaterlineK(0.5, 0.5), boot = hullWaterlineK(0.08, 0.08), atWater = hullWaterlineK(0.01, 0.0);
  assert.ok(dry > 0.99, `the topsides over the band: untouched (${dry.toFixed(4)})`);
  assert.ok(boot < 0.6 && boot > 0.4, `the cream boot top in the wet band: ${boot.toFixed(3)}`);
  assert.ok(atWater < 0.2, `at the water: the contact tone ${atWater.toFixed(3)}`);
  assert.ok(hullWaterlineK(0.01, 0.01) > atWater && hullWaterlineK(0.01, 0.04) > hullWaterlineK(0.01, 0.01), 'it fades up from the water');
  assert.ok(hullWaterlineK(-0.1, -0.1) === 1, 'under the drawn water: the underwater medium\'s, not darkened again');
  // the tone keeps contactPx pixels when a pixel is taller than its floor (a far hull still sits in the water)
  assert.ok(hullWaterlineK(0.06, 0.06, 0.04) < hullWaterlineK(0.06, 0.06, 0.005) - 0.1);
});

test('the live waterline on her boot top: the lake\'s colour up to it, a dark wet strip over it, the pale boot top only clearly above', () => {
  const amp = MENISCUS.idle, live = 0.03;   // the lap 3 cm up her boot top here
  assert.ok(hullFilm(0.01, live) > 0.99 && hullFilm(0.05, live) < 0.01, 'the water\'s colour under the live line, none over it');
  assert.equal(hullFilm(0.01, live, 0.01, 0), 0, 'no live line without a lap (amp 0)');
  assert.equal(hullFilm(0.01, live, 0.01, 1, -0.9), 0, 'none on the counter\'s overhang (a face looking down)');
  const strip = hullWaterlineK(0.045, 0.045, 0.01, 0.5, live, amp), clear = hullWaterlineK(0.11, 0.11, 0.01, 0.5, live, amp);
  assert.ok(strip < 0.15, `just over the live line: dark (${strip.toFixed(3)})`);
  assert.ok(clear > 0.4, `the boot top well over it: still pale (${clear.toFixed(3)})`);
  assert.ok(hullWaterlineK(0.045, 0.045, 0.01, 0.5, live, 0) > strip * 2, 'without a lap the old band (no wet strip)');
  // the line follows the lap: the same point is under water where the lap climbs and dry where it falls
  assert.ok(hullFilm(0.02, 0.04) > 0.99 && hullFilm(0.02, -0.01) < 0.01);
});

const gpu = () => {
  const codes = {};
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  return { codes, device, reg: { shader: (l, code) => { codes[l] = code; return {}; }, add() {}, get: () => ({}) } };
};
const base = (g) => ({ device: g.device, reg: g.reg, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' } });

test('her contact plan draws in at the transom to her hull\'s waterline (no dark tick past its corner); the other craft keep a full-beam stern', () => {
  const tr = HERO_CONTACT.halfB * planHalfBeam(1, HERO_CONTACT.stern), mesh = waterlineAt(3.5);
  assert.ok(mesh > 1.05 && mesh < 1.25, `the mesh at the transom: ${mesh.toFixed(2)} m`);
  assert.ok(tr <= mesh + 0.02 && tr > mesh - 0.12, `her plan at the transom ${tr.toFixed(2)} m vs her hull's ${mesh.toFixed(2)} m`);
  assert.ok(HERO_CONTACT.halfB * planHalfBeam(1) > mesh + 0.05, 'a full-beam plan stood out past it');
  assert.equal(planHalfBeam(0.62, HERO_CONTACT.stern), planHalfBeam(0.62), 'amidships: unchanged');
  // her record and pipeline: one quad, as before (the taper is in the plan, not a second draw)
  const g = gpu(); const H = createHeroContact({ ...base(g) });
  assert.ok(g.codes['boat-contact'], 'her pipeline built with the taper');
  assert.doesNotThrow(() => createBoatContact({ ...base(g), name: 'craft' }), 'a craft\'s default: a full-beam stern');
  assert.equal(H.stats.shown, 0);
});

test('the bow\'s white has no speed gap: the slow lace from 0.6 m/s hands over to the roll; both on her own waterline plan', () => {
  assert.deepEqual(bowWhite(0.5), { roll: 0, lace: 0 }, 'at rest and drifting: the contact ring alone');
  for (let U = 0.7; U <= 3.0; U += 0.05) { const b = bowWhite(U); assert.ok(Math.max(b.roll, b.lace) > 0.01, `white at ${U.toFixed(2)} m/s`); }
  assert.ok(bowWhite(1.2).lace > 0.25 && bowWhite(1.2).roll === 0, 'at 1.2 m/s the lace, weak');
  assert.ok(bowWhite(1.2).lace < bowWhite(3).roll, 'never stronger than the roll');
  // the plan: within 0.08 m of the hull mesh's waterline from 0.25 m aft of the stem to amidships (v1's sqrt plan stood 0.2-0.25 m out)
  const L = WAKE_L, Bm = DEFAULT_DIMS.HULL.beam, stemZ = -L / 2;
  for (const a of [0.25, 0.5, 1, 1.5, 2, 2.5, 3]) {
    const m = waterlineAt(stemZ + a), f = bowHalfBreadth(a, L, Bm, WAKE.bwl);
    assert.ok(Math.abs(f - m) < 0.08, `${a} m aft: plan ${f.toFixed(2)} vs mesh ${m.toFixed(2)}`);
  }
});
const WAKE_L = 7.26;
