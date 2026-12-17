// The air drape (terrain/photo.js DRAPE, render/ground.js loadDrape, tools/ground/build_drape.py → v2/photo/air): every level fits a
// layer of the photo array and the shader's record count, finest first; every tile exists with the manifest's bytes and the set stays
// inside its byte ceiling (the air pack's 25 MB with the pack's own files); neighbouring levels overlap past their 200 m soft edges (no
// seam falls to the base look inside the drape); the glider's places lie whole inside it; the stream order is nearest first and
// deterministic; the source and its licence are recorded.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRAPE_RELIGHT } from '../render/terrain.js';
import { DRAPE, TILE, tilesOf, drapeOrder, drapeTileUrl, textureSize, PHOTO_SETS } from '../terrain/photo.js';
import { AIR_PACK } from '../living/airPack.js';
import { RUNWAY } from '../sim/runway.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const man = JSON.parse(readFileSync(resolve(ROOT, 'v2', DRAPE.manifest), 'utf8'));
const levels = man.levels;
const EDGE = 200;   // a level's soft edge (render/terrain.js photoLevel)
const box = (L) => ({ x0: L.x0, z0: L.z0, x1: L.x0 + L.w * L.texel, z1: L.z0 + L.h * L.texel });
// how far inside a level a point is (m; negative outside)
const inside = (L, x, z) => { const b = box(L); return Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z); };
// the drape's weight at a point, as the shader adds its levels finest first
const weight = (x, z) => { let w = 0; for (const L of levels) { const e = inside(L, x, z); if (e <= 0) continue; const t = Math.min(1, e / EDGE), k = t * t * (3 - 2 * t); w += k * (1 - w); } return w; };

test('every level fits a layer of the photo array and the shader\'s records, finest first', () => {
  const [PW, PH] = textureSize(PHOTO_SETS.full);
  assert.ok(levels.length >= 1 && levels.length <= DRAPE.levels, `${levels.length} levels, ${DRAPE.levels} records`);
  for (const L of levels) {
    assert.ok(L.w <= PW && L.h <= PH, `${L.name}: ${L.w} × ${L.h} in a ${PW} × ${PH} layer`);
    assert.equal(L.tiles, tilesOf(L).length); assert.equal(L.cols, Math.ceil(L.w / TILE)); assert.equal(L.rows, Math.ceil(L.h / TILE));
  }
  for (let i = 1; i < levels.length; i++) assert.ok(levels[i - 1].texel <= levels[i].texel, 'finest first');
  assert.ok(levels.some((L) => L.texel <= 1), 'a level at 1 m');
});

test('every tile exists with the manifest\'s bytes; the set is inside its ceiling and the air pack\'s', () => {
  let total = 0;
  for (const L of levels) {
    let bytes = 0;
    for (const t of tilesOf(L)) {
      const f = resolve(ROOT, 'v2', drapeTileUrl(L, t));
      assert.ok(existsSync(f), `missing ${f}`);
      const b = statSync(f).size; assert.equal(b, L.files[`${t.tx}-${t.ty}`], `${f}: the manifest's bytes`); bytes += b;
    }
    assert.equal(bytes, L.bytes); total += bytes;
  }
  assert.equal(total, man.bytes);
  assert.ok(total <= DRAPE.bytes && DRAPE.bytes < AIR_PACK.ceilingBytes, `${(total / 1e6).toFixed(2)} MB of ${DRAPE.bytes / 1e6} MB`);
});

test('neighbouring levels overlap past their soft edges: the drape is whole between them', () => {
  // a line across the union along each shared edge: the weight never dips under 0.99 where both levels' boxes, less their soft edge, meet
  const pts = [];
  for (const A of levels) for (const B of levels) {
    if (A === B) continue;
    const a = box(A), b = box(B);
    const x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1), z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1);
    if (x1 <= x0 || z1 <= z0) continue;
    for (let x = x0 + EDGE; x < x1 - EDGE; x += 97) for (let z = z0 + EDGE; z < z1 - EDGE; z += 97) pts.push([x, z]);
  }
  assert.ok(pts.length > 100, 'the levels overlap');
  // every point of the union at least 200 m inside the union's own outline is whole
  const U = levels.map(box), x0 = Math.min(...U.map((b) => b.x0)), x1 = Math.max(...U.map((b) => b.x1)), z0 = Math.min(...U.map((b) => b.z0)), z1 = Math.max(...U.map((b) => b.z1));
  const deep = (x, z) => [[EDGE + 1, 0], [-EDGE - 1, 0], [0, EDGE + 1], [0, -EDGE - 1], [EDGE, EDGE], [-EDGE, -EDGE], [EDGE, -EDGE], [-EDGE, EDGE]].every(([dx, dz]) => levels.some((L) => inside(L, x + dx, z + dz) > 0));
  let n = 0;
  for (let x = x0; x <= x1; x += 53) for (let z = z0; z <= z1; z += 53) if (deep(x, z)) { n++; assert.ok(weight(x, z) > 0.99, `a seam at (${x}, ${z}): ${weight(x, z).toFixed(3)}`); }
  assert.ok(n > 10000);
});

test('the glider\'s places lie whole inside the drape', () => {
  const sites = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')).regions.flatMap((r) => [
    ...(r.glider?.launches ?? []).map((l) => [l.id, ...l.slope]), ...(r.glider?.hills ?? []).flatMap((h) => h.ramps.map((p) => [`${h.id}-${p.id}`, ...p.at]))]);
  const places = [['Fannette Island', 0, 0], ['the bay\'s mouth', 1000, -930], ['the west shore forest', 100, -1900], ['Camp Richardson', 5420, 2065],
    ['South Lake Tahoe', 11580, 490], ['the runway', (RUNWAY.a[0] + RUNWAY.b[0]) / 2, (RUNWAY.a[1] + RUNWAY.b[1]) / 2], ['the runway\'s south end', ...RUNWAY.a],
    ['the slope above South Lake Tahoe', 14826, 1707], ...sites.filter(([id]) => id !== 'zephyr-slope')];
  for (const [what, x, z] of places) assert.ok(weight(x, z) > 0.99, `${what} (${x}, ${z}): ${weight(x, z).toFixed(3)}`);
});

test('the stream order: nearest the eye first, the finer level first at a tie, every tile once, deterministic', () => {
  const o = drapeOrder(levels, 700, -500), o2 = drapeOrder(levels, 700, -500);
  assert.deepEqual(o.map((t) => `${t.level}:${t.tx}-${t.ty}`), o2.map((t) => `${t.level}:${t.tx}-${t.ty}`));
  assert.equal(o.length, levels.reduce((s, L) => s + L.tiles, 0));
  assert.equal(new Set(o.map((t) => `${t.level}:${t.tx}-${t.ty}`)).size, o.length);
  for (let i = 1; i < o.length; i++) assert.ok(o[i - 1].d2 <= o[i].d2);
  assert.equal(o[0].d2, 0); assert.equal(o[0].texel, levels[0].texel, 'the eye\'s own tile from the finest level');
  assert.ok(o.every((t) => t.layer === DRAPE.layer0 + levels.findIndex((L) => L.name === t.level)));
});

test('the source is recorded: NAIP 2022, public domain, the service, its flights and the fetch date', () => {
  assert.match(man.source, /NAIP 2022/); assert.match(man.source, /public domain/);
  assert.match(man.service, /^https:\/\/imagery\.nationalmap\.gov\//);
  assert.ok(man.flights.length >= 1 && man.flights.every((d) => /^2022-\d\d-\d\d$/.test(d)), man.flights.join(', '));
  assert.ok(man.fetched.length >= 1);
  assert.equal(man.grade.gain, DRAPE.albedo, 'the shader\'s gain is the build\'s');
  assert.equal(DRAPE_RELIGHT.slope, man.strength, 'the shader puts back the share of the slope\'s shading the build took out');
  const attr = readFileSync(resolve(ROOT, 'ATTRIBUTION.md'), 'utf8');
  assert.match(attr, /v2\/photo\/air/, 'ATTRIBUTION.md names the drape');
});
