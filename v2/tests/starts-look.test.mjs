// The starts' look (Lakeside Marina, Sand Harbor): the beach grill's patio has tables and no umbrellas; the rental fleet is a
// batch in a few worn colours; a short sea shoals only near the beach and its crests are short (no rings across a wide shelf);
// a light breeze thins the caps; the granite blocks carry their own height for the rounded shading; Heavenly's runs are toned
// toward the forest outside a stand; Sand Harbor's far stand reaches the ridges south of the point; the launch ramp's head stays
// under its bank.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHarbour, STRIDE, PART } from '../render/harbourMesh.js';
import { shoreWaves, shoreParams, SHORE } from '../sim/shoreField.js';
import { capLight, SURF } from '../render/water-surface.js';
import { graniteInstances } from '../render/granite.js';
import { SKI_RUN, startStandOf, startStandW } from '../towns/format.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const H = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/harbour.json'), 'utf8'));

test('the beach grill and the pavilion: tables on their patios, no umbrella cloth (the canopy part is the fuel canopy alone)', () => {
  const M = buildHarbour(H, { tier: 'full', neighbours: [] });
  const u8 = new Uint8Array(M.V);
  let canopy = 0, cloth = 0;
  for (let k = 0; k < M.verts; k++) { const o = k * STRIDE; if (u8[o + 16] === PART.canopy) { canopy++; if (u8[o + 18] >= 2) cloth++; } }
  assert.ok(canopy > 0, 'the fuel canopy is drawn');
  assert.equal(cloth, 0, 'no umbrella canvas');
});

test('the rental fleet: one batch in at most three worn colours (yellow, orange, red), never a five-colour row', () => {
  const S = H.shore;
  assert.equal(S.worn, true);
  const colours = new Set([...S.racks.flatMap((r) => r.colours), ...S.sand.map((q) => q[5])]);
  assert.ok(colours.size <= 3, [...colours].join());
  for (const c of colours) assert.ok([0, 1, 2].includes(c), `colour ${c}`);
});

const TEX = { tau0: 12, tau1: 12, dx: 1, dz: 0, rt: 1, beta: 0.05, fade: 1 };
test('a short sea shoals only near the beach: at 3 m/s no train over 2.5 m of water; at 12 m/s the same depth carries one', () => {
  const light = shoreParams({ U: 3, travelRad: 0 }), strong = shoreParams({ U: 12, travelRad: 0 });
  assert.ok(Math.PI * 9.81 / (light.w0 * light.w0) < 2.5, 'the light sea\'s half wavelength is under 2.5 m');
  let lightMax = 0, strongMax = 0;
  for (let x = 0; x < 60; x += 1.3) for (const t of [0, 0.5, 1.2]) {
    lightMax = Math.max(lightMax, Math.abs(shoreWaves(x, 0, 2.5, 0.12, t, TEX, light).y));
    strongMax = Math.max(strongMax, Math.abs(shoreWaves(x, 0, 2.5, 0.5, t, TEX, strong).y));
  }
  assert.equal(lightMax, 0);
  assert.ok(strongMax > 0.01, `strong ${strongMax}`);
});

test('the crests are short: along one crest line the train\'s amplitude falls under a third of its peak in places, and keeps its peak in others', () => {
  const p = shoreParams({ U: 8, travelRad: 0 });
  const a = []; for (let z = 0; z < 200; z += 2) a.push(shoreWaves(0, z, 0.8, 0.3, 0, TEX, p).a0);
  const max = Math.max(...a);
  assert.ok(max > 0, 'a train');
  assert.ok(a.filter((v) => v < max / 3).length >= 5, 'broken crests');
  assert.ok(a.filter((v) => v > 0.8 * max).length >= 5, 'whole crests too');
  assert.ok(SHORE.crest[1] > 0 && SHORE.crest[1] < 1);
});

test('a light breeze thins the caps: their density × 0.6 under a mean of 5 m/s, whole past 9', () => {
  assert.equal(capLight(4), SURF.lightCap[2]);
  assert.equal(capLight(9), 1);
  assert.ok(capLight(7) > SURF.lightCap[2] && capLight(7) < 1);
});

test('the granite blocks carry their scan\'s height (the rounded shading\'s ellipsoid)', () => {
  const I = graniteInstances([[0, 0, 0, 2, 0, 0.5, 0], [5, 0, 5, 1, 1, 0.2, 0]], 3, [0.7, 1.2, 1.5]);
  for (const b of I) assert.equal(b.hv, [0.7, 1.2, 1.5][b.v]);
});

test('Heavenly\'s runs (outside any stand) are toned toward the forest: darker than the paint, lighter than a stand\'s runs, greenest in green', () => {
  for (let c = 0; c < 3; c++) assert.ok(SKI_RUN.lake[c] < 1 && SKI_RUN.lake[c] > SKI_RUN.shade[c]);
  assert.ok(SKI_RUN.lake[1] > SKI_RUN.lake[0] && SKI_RUN.lake[1] > SKI_RUN.lake[2]);
  assert.ok(Math.max(...SKI_RUN.lake) < 0.5, 'a dull grass a step over the forest, not a lit glyph (0.76 drew the runs at twice its brightness)');
  assert.ok(SKI_RUN.lakeEdge[1] - SKI_RUN.lakeEdge[0] > SKI_RUN.edge[1] - SKI_RUN.edge[0], 'a softer edge');
});

test('Sand Harbor\'s far stand reaches the Carson Range south of the point (Marlette, Glenbrook), never its beach', () => {
  const B = startStandOf('sand-harbor');
  assert.ok(startStandW(B, 17000, -15000, 400) > 0.5, 'the ridge above Glenbrook');
  assert.equal(startStandW(B, 17000, -15000, 5), 0, 'not on the shore');
});

test('the launch ramp\'s head sits under the bank at both top corners (no corner of the slab stands out of a cross-sloped bank)', async () => {
  const { lakesidePlan, LAKESIDE } = await import('../../tools/v2-harbour-bake.mjs');
  const [ax, az] = LAKESIDE.ramp.a, [bx, bz] = LAKESIDE.ramp.b, L = Math.hypot(bx - ax, bz - az), ez = [-(bz - az) / L, (bx - ax) / L];
  // a bank 2.4 m up at the ramp's head, falling 0.04 m a metre across it (the real one's tilt from the 4 m level) and toward the lake
  const ground = (x, z) => 2.4 + 0.04 * ((x - ax) * ez[0] + (z - az) * ez[1]) - 0.14 * Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L);
  const P = lakesidePlan((x, z) => -ground(x, z));
  const hw = LAKESIDE.ramp.width / 2, low = Math.min(...[-1, 1].map((sd) => ground(ax + ez[0] * hw * sd, az + ez[1] * hw * sd)));
  assert.ok(P.ramp.yA <= low - 0.05 && P.ramp.yA >= low - 0.15, `head ${P.ramp.yA} against the low corner's ground ${low.toFixed(2)}`);
});
