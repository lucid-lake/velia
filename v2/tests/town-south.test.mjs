// South Lake Tahoe's and Stateline's land-use map (v2/assets/towns/town-south.vtm.gz, tools/v2-town-bake.mjs; v2/towns/format.js
// RASTER.TOWN, joinMasks): the shipped file is the data's bake; Highway 50 runs unbroken from the "Y" to Stateline; the forest keeps
// off the streets, the car parks and the roofs; a house stands on its own ground (no paving painted under it), a commercial block
// on its lot; a street's kerb runs straight near the eye; the runway's paint sits on the runway; joined after the towns' mask, each raster
// reads as it did alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { decodeMask, joinMasks, sampleRaster, maskAt, keepOut, RASTER, RUNWAY, KEEP, TOWN_FOOT } from '../towns/format.js';
import { KIND } from '../towns/buildings.js';
import { packTown, GRID } from '../../tools/v2-town-bake.mjs';
import { fromUTM } from '../../src/sim/geo/utm.js';
import { lonLatToWorld } from '../../src/sim/geo.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const file = (n) => new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/assets/towns', n))));
const TOWN = file('town-south.vtm.gz'), BASE = file('mask.vtm.gz');
const M = decodeMask(TOWN);
const DATA = JSON.parse(readFileSync(resolve(ROOT, 'data/geo/south-town.json'), 'utf8'));
const toW = (e, n) => { const q = fromUTM(e + DATA.origin[0], n + DATA.origin[1]); return lonLatToWorld(q.lon, q.lat); };

test('the shipped land-use map is the bake of the data: one town raster, 4 m over the box, two bytes a texel', () => {
  const { bytes } = packTown();
  assert.equal(Buffer.compare(Buffer.from(bytes), Buffer.from(TOWN)), 0, 'town-south.vtm.gz differs from the data (run node tools/v2-town-bake.mjs)');
  assert.equal(M.rasters.length, 1);
  const R = M.rasters[0];
  assert.deepEqual([R.kind, R.x0, R.z0, R.cell, R.ch], [RASTER.TOWN, GRID.box[0], GRID.box[1], GRID.cell, 2]);
  assert.ok(R.w * R.cell >= GRID.box[2] - GRID.box[0] && R.h * R.cell >= GRID.box[3] - GRID.box[1]);
});

test('Highway 50 runs unbroken on the map from the "Y" to Stateline (a walk over road texels joins them)', () => {
  const R = M.rasters[0], road = (i, j) => M.bytes[R.offs[0] + (j * R.w + i) * 2] > 128;
  const cellOf = ([x, z]) => [Math.floor((x - R.x0) / R.cell), Math.floor((z - R.z0) / R.cell)];
  // the nearest road texel to a place (the "Y", where US 50 turns east from the road to Meyers; Stateline: the line at the casinos)
  const near = (p) => { const [ci, cj] = cellOf(p); let best = null, bd = Infinity; for (let j = cj - 10; j <= cj + 10; j++) for (let i = ci - 10; i <= ci + 10; i++) if (road(i, j) && (i - ci) ** 2 + (j - cj) ** 2 < bd) { bd = (i - ci) ** 2 + (j - cj) ** 2; best = [i, j]; } return best; };
  const Y = near([9166, 3823]), S = near([13995, -1085]);
  assert.ok(Y && S, 'a road at both ends');
  // only the trunk's own texels: the walk follows the highway's corridor (its texels and their neighbours inside its 40 m band)
  const trunk = DATA.roads.filter((r) => r.c === 0).map((r) => { const xz = []; for (let i = 0; i < r.p.length; i += 2) xz.push(...toW(r.p[i], r.p[i + 1])); return xz; });
  const band = new Uint8Array(R.w * R.h);
  for (const xz of trunk) for (let k = 0; k + 3 < xz.length; k += 2) {
    const n = Math.ceil(Math.hypot(xz[k + 2] - xz[k], xz[k + 3] - xz[k + 1]) / 2);
    for (let s = 0; s <= n; s++) { const [i, j] = cellOf([xz[k] + (xz[k + 2] - xz[k]) * s / n, xz[k + 1] + (xz[k + 3] - xz[k + 1]) * s / n]); for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (i + a >= 0 && j + b >= 0 && i + a < R.w && j + b < R.h) band[(j + b) * R.w + i + a] = 1; }
  }
  const seen = new Uint8Array(R.w * R.h), q = [Y]; seen[Y[1] * R.w + Y[0]] = 1;
  let found = false;
  while (q.length && !found) {
    const [i, j] = q.pop();
    if (i === S[0] && j === S[1]) found = true;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b, k = y * R.w + x; if (x >= 0 && y >= 0 && x < R.w && y < R.h && !seen[k] && band[k] && road(x, y)) { seen[k] = 1; q.push([x, y]); } }
  }
  assert.ok(found, 'Highway 50 is joined from the "Y" to Stateline');
});

test('the forest keeps off the streets, the car parks and the roofs (the joined mask\'s keep-out)', () => {
  const J = decodeMask(joinMasks(BASE, TOWN));
  // every 20th street's points (7 m wide or more) and every 40th footprint's centre in the box: kept out; a point 60 m into open ground off the map is not
  let streets = 0;
  DATA.roads.filter((r, i) => i % 20 === 0 && r.w >= 7).forEach((r) => { for (let i = 0; i < r.p.length; i += 2) { const [x, z] = toW(r.p[i], r.p[i + 1]); if (x < GRID.box[0] + 10 || z < GRID.box[1] + 10 || x > GRID.box[2] - 10 || z > GRID.box[3] - 10) continue; assert.ok(keepOut(J, x, z), `a tree kept off the street at (${x.toFixed(0)}, ${z.toFixed(0)})`); streets++; } });
  const T = JSON.parse(readFileSync(resolve(ROOT, 'data/geo/tahoe-towns.json'), 'utf8')), F = T.buildingFields.length;
  let roofs = 0;
  for (let b = 0; b < T.buildings.length; b += F * 40) {
    const [x, z] = toW(T.buildings[b], T.buildings[b + 1]);
    if (x < GRID.box[0] || z < GRID.box[1] || x > GRID.box[2] || z > GRID.box[3] || Math.min(T.buildings[b + 2], T.buildings[b + 3]) < 12) continue;
    assert.ok(maskAt(J, x, z).foot > KEEP.foot && keepOut(J, x, z), `a tree kept off the roof at (${x.toFixed(0)}, ${z.toFixed(0)})`); roofs++;
  }
  assert.ok(streets > 100 && roofs > 50, `${streets} street points, ${roofs} roofs`);
  assert.ok(!keepOut(decodeMask(BASE), 11300, 1500), 'the towns\' mask alone keeps no street in the town');
});

test('the runway\'s paint lies on the runway the map draws: its ends at the data\'s thresholds, its width the published 150 ft', () => {
  const rw = DATA.roads.find((r) => DATA.classes[r.c] === 'runway');
  const a = toW(rw.p[0], rw.p[1]), b = toW(rw.p[rw.p.length - 2], rw.p[rw.p.length - 1]);
  assert.ok(Math.hypot(a[0] - RUNWAY.a[0], a[1] - RUNWAY.a[1]) < 3 && Math.hypot(b[0] - RUNWAY.b[0], b[1] - RUNWAY.b[1]) < 3, `thresholds ${a} ${b}`);
  assert.equal(rw.w, RUNWAY.w);
  const ax = [(RUNWAY.b[0] - RUNWAY.a[0]), (RUNWAY.b[1] - RUNWAY.a[1])], L = Math.hypot(...ax), u = [ax[0] / L, ax[1] / L], v = [-u[1], u[0]];
  for (const t of [0.1, 0.5, 0.9]) for (const s of [-18, 0, 18]) {
    const x = RUNWAY.a[0] + u[0] * L * t + v[0] * s, z = RUNWAY.a[1] + u[1] * L * t + v[1] * s;
    assert.ok(sampleRaster(M, 0, x, z, 0) > 0.95, `asphalt at ${t} along, ${s} m across`);
  }
});

test('joined after the towns\' mask, every raster reads as it did alone, at every level', () => {
  const B = decodeMask(BASE), J = decodeMask(joinMasks(BASE, TOWN));
  assert.deepEqual(J.rasters.map((r) => r.kind), [...B.rasters.map((r) => r.kind), RASTER.TOWN]);
  assert.equal(J.size, J.bytes.length);
  const pts = [[200, -300], [-500, 600], [11300, 1500], [9341, 5708], [13800, -900], [-12000, -15000]];
  B.rasters.forEach((r, k) => { for (let l = 0; l < r.levels; l += 2) for (const [x, z] of pts) for (let c = 0; c < r.ch; c++) assert.equal(sampleRaster(J, k, x, z, c, l), sampleRaster(B, k, x, z, c, l)); });
  for (let l = 0; l < M.rasters[0].levels; l++) for (const [x, z] of pts) for (const c of [0, 1]) assert.equal(sampleRaster(J, B.rasters.length, x, z, c, l), sampleRaster(M, 0, x, z, c, l));
  assert.throws(() => joinMasks(joinMasks(BASE, TOWN), joinMasks(TOWN, TOWN)), /at most 4/);
});

test('a house stands on its own ground: no paving painted at its footprint off a lot (the forest still kept off it); a commercial block stands on its lot', () => {
  const T = JSON.parse(readFileSync(resolve(ROOT, 'data/geo/tahoe-towns.json'), 'utf8')), F = T.buildingFields.length, house = new Set([KIND.house, KIND.lodge, KIND.boathouse]);
  const hits = { house: 0, block: 0 };
  for (let b = 0; b < T.buildings.length; b += F) {
    const [x, z] = toW(T.buildings[b], T.buildings[b + 1]);
    if (x < GRID.box[0] || z < GRID.box[1] || x > GRID.box[2] || z > GRID.box[3] || Math.min(T.buildings[b + 2], T.buildings[b + 3]) < 20) continue;
    const m = maskAt(M, x, z), k = house.has(T.buildings[b + 7]) ? 'house' : 'block';
    if (k === 'house' && m.road < 0.01 && m.foot <= TOWN_FOOT + 0.01) {
      assert.ok(m.pave === 0 && m.foot > KEEP.foot, `a house at (${x.toFixed(0)}, ${z.toFixed(0)}): paint ${m.pave.toFixed(2)}, raw ${m.foot.toFixed(2)}`); hits.house++;
    }
    if (k === 'block') { assert.ok(m.pave === 1, `a block at (${x.toFixed(0)}, ${z.toFixed(0)}): paint ${m.pave.toFixed(2)}`); hits.block++; }
  }
  assert.ok(hits.house > 500 && hits.block > 100, JSON.stringify(hits));
});

test('a street\'s kerb runs straight near the eye: along long straight streets the reader\'s 0.5 line (its B-spline read, towns/wgsl.js twCubic) wanders under 0.08 m (median)', () => {
  const R = M.rasters[0], tex = (a, q) => (a < 0 || q < 0 || a >= R.w || q >= R.h ? 0 : M.bytes[R.offs[0] + (q * R.w + a) * 2]);
  const bs = (t) => [(1 - t) ** 3 / 6, ((3 * t - 6) * t * t + 4) / 6, (((-3 * t + 3) * t + 3) * t + 1) / 6, t ** 3 / 6];
  const read = (x, z) => {
    const fx = (x - R.x0) / R.cell - 0.5, fz = (z - R.z0) / R.cell - 0.5, i = Math.floor(fx) - 1, j = Math.floor(fz) - 1, wu = bs(fx - Math.floor(fx)), wv = bs(fz - Math.floor(fz));
    let t = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) t += tex(i + a, j + b) * wu[a] * wv[b]; return t / 255;
  };
  const sds = [];
  for (const r of DATA.roads) {
    if (DATA.classes[r.c] !== 'residential' || sds.length >= 150) continue;
    for (let k = 0; k + 3 < r.p.length && sds.length < 150; k += 2) {
      const a = toW(r.p[k], r.p[k + 1]), b = toW(r.p[k + 2], r.p[k + 3]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 120) continue;
      const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]], edge = [];
      for (let t = 30; t < L - 30; t += 0.7) for (let d = 0; d < 10; d += 0.02) if (read(a[0] + u[0] * t + v[0] * d, a[1] + u[1] * t + v[1] * d) < 0.5) { edge.push(d); break; }
      if (edge.length < 20) continue;
      const m = edge.reduce((p, q) => p + q, 0) / edge.length;
      sds.push(Math.sqrt(edge.reduce((p, q) => p + (q - m) ** 2, 0) / edge.length));
    }
  }
  sds.sort((p, q) => p - q);
  assert.ok(sds.length >= 100 && sds[sds.length >> 1] < 0.08, `${sds.length} streets, the kerb line's median wander ${sds[sds.length >> 1]?.toFixed(3)} m`);
});
