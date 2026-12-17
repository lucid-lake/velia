// The air drape (terrain/photo.js DRAPE, render/ground.js loadDrape, tools/ground/build_drape.py → v2/photo/air): a pyramid of tiers,
// finest first, the coarsest the whole basin in one window; every tile exists with the manifest's bytes and the set stays inside its
// byte ceiling; a fine tile always has a coarser one under it; the glider's places lie in the tiers they were asked at; a window holds
// the aim with room round it, moves by whole tiles and only past its hold, and no two of its tiles share a place (the GPU's bytes are
// fixed); the stream order is the coarse basin first, then ring by ring from the aim, deterministic; a tier's record reads every point
// of its window from its own tile's place; the photo's shift onto the height map and its flights' matching are recorded, with the
// source and its licence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRAPE, drapeTileUrl, drapeWindow, drapeTiles, drapeOrder, drapeRecord, drapeGpuBytes, textureSize, PHOTO_SETS } from '../terrain/photo.js';
import { AIR_PACK } from '../living/airPack.js';
import { RUNWAY } from '../sim/runway.js';
import { DRAPE_RELIGHT } from '../render/terrain.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const man = JSON.parse(readFileSync(resolve(ROOT, 'v2', DRAPE.manifest), 'utf8'));
const tiers = man.tiers, N = DRAPE.span;
const size = (T) => man.tile * T.texel;
const tileAt = (T, x, z) => `${Math.floor((x - man.x0) / size(T))}-${Math.floor((z - man.z0) / size(T))}`;
const has = (T, x, z) => T.files[tileAt(T, x, z)] != null;
const tier = (texel) => tiers.find((T) => T.texel === texel);

test('the tiers: finest first from the imagery\'s own 0.6 m, one grid each over the basin, the coarsest whole in one window', () => {
  assert.equal(tiers.length, DRAPE.tiers, 'a record a tier'); assert.equal(man.tile, DRAPE.tile);
  assert.deepEqual(tiers.map((T) => T.texel), [0.6, 1, 2.5, 5, 20]);
  for (const T of tiers) {
    assert.equal(T.cols, Math.ceil((man.x1 - man.x0) / size(T) - 1e-9)); assert.equal(T.rows, Math.ceil((man.z1 - man.z0) / size(T) - 1e-9));
    assert.equal(T.tiles, Object.keys(T.files).length);
    for (const k of Object.keys(T.files)) { const [tx, ty] = k.split('-').map(Number); assert.ok(tx >= 0 && tx < T.cols && ty >= 0 && ty < T.rows, `${T.name} ${k} in the grid`); }
  }
  const far = tiers.at(-1);
  assert.ok(far.cols <= N && far.rows <= N, `the coarsest tier (${far.cols} × ${far.rows} tiles) fits a window`);
  const [PW, PH] = textureSize(PHOTO_SETS.full);
  assert.ok(PW <= DRAPE.tile * N && PH <= DRAPE.tile * N, 'the base photo\'s layers fit the drape\'s array');
});

test('every tile exists with the manifest\'s bytes and no other file lies beside them; the set is inside its ceiling', () => {
  let total = 0;
  for (const T of tiers) {
    let bytes = 0;
    for (const [k, n] of Object.entries(T.files)) {
      const [tx, ty] = k.split('-').map(Number), f = resolve(ROOT, 'v2', drapeTileUrl(T, { tx, ty }));
      assert.ok(existsSync(f), `missing ${f}`);
      const b = statSync(f).size; assert.equal(b, n, `${f}: the manifest's bytes`); bytes += b;
    }
    assert.equal(bytes, T.bytes); total += bytes;
    assert.equal(readdirSync(resolve(ROOT, 'v2', DRAPE.dir, T.name)).length, T.tiles, `${T.name}: no stray file`);
  }
  assert.equal(readdirSync(resolve(ROOT, 'v2', DRAPE.dir)).length, tiers.length + 1, 'the tiers\' folders and the manifest, nothing else');
  assert.equal(total, man.bytes);
  assert.ok(total <= DRAPE.bytes, `${(total / 1e6).toFixed(2)} MB of ${DRAPE.bytes / 1e6} MB`);
  // the coarse basin is on the wire first: under half a second of the air pack's line
  assert.ok(tiers.at(-1).bytes <= AIR_PACK.lineMbps * 1e6 / 8 * 0.5, `the coarsest tier ${(tiers.at(-1).bytes / 1e6).toFixed(2)} MB`);
});

test('a fine tile always has a coarser tile under it, down to the basin\'s', () => {
  for (let i = 0; i + 1 < tiers.length; i++) {
    const T = tiers[i], C = tiers[i + 1];
    for (const k of Object.keys(T.files)) {
      const [tx, ty] = k.split('-').map(Number), x0 = man.x0 + tx * size(T), z0 = man.z0 + ty * size(T);
      const under = [[0.01, 0.01], [0.99, 0.01], [0.01, 0.99], [0.99, 0.99], [0.5, 0.5]].some(([u, v]) => has(C, x0 + u * size(T), z0 + v * size(T)));
      assert.ok(under, `${T.name} ${k}: no ${C.name} tile under it`);
    }
  }
});

test('the glider\'s places lie in the tiers asked for them', () => {
  const sites = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')).regions.flatMap((r) => [
    ...(r.glider?.launches ?? []).map((l) => [l.id, ...l.slope]), ...(r.glider?.hills ?? []).flatMap((h) => h.ramps.map((p) => [`${h.id}-${p.id}`, ...p.at]))]);
  assert.ok(sites.length >= 3, 'the hill launches');
  // the imagery's own 0.6 m: Emerald Bay and its walls, the hill launches, the airport, the film's low paths
  const native = [['Fannette Island', 0, 0], ['the bay\'s mouth (the Narrows)', 1000, -930], ['the west wall\'s pines', -1010, 150], ['the west shore forest', 100, -1900],
    ['the runway', (RUNWAY.a[0] + RUNWAY.b[0]) / 2, (RUNWAY.a[1] + RUNWAY.b[1]) / 2], ['the runway\'s south end', ...RUNWAY.a], ['the runway\'s north end', ...RUNWAY.b], ...sites];
  for (const [what, x, z] of native) assert.ok(has(tier(0.6), x, z), `${what} (${x}, ${z}) at 0.6 m`);
  // 1 m: the west and south shores, South Lake Tahoe, Stateline
  const near = [['Rubicon', 400, -4600], ['Baldwin Beach', 2300, 1000], ['Camp Richardson', 5420, 2065], ['South Lake Tahoe', 11580, 1500], ['Stateline', 13600, -300], ['the slope above South Lake Tahoe', 14826, 1707]];
  for (const [what, x, z] of [...native, ...near]) assert.ok(has(tier(1), x, z), `${what} (${x}, ${z}) at 1 m`);
  // 2.5 m: the rest of the shore and its slopes
  const shore = [['Zephyr Cove', 13600, -6400], ['Glenbrook', 14600, -15600], ['Sand Harbor', 14450, -27100], ['Incline Village', 13500, -31700], ['Kings Beach', 5600, -33900],
    ['Tahoe City', -4050, -23700], ['Homewood', -5300, -14700], ['Meeks Bay', -1600, -8300], ['Mount Tallac\'s slope', -2400, 6200], ['Fallen Leaf Lake\'s shore', 2500, 6000]];
  for (const [what, x, z] of [...native, ...near, ...shore]) assert.ok(has(tier(2.5), x, z), `${what} (${x}, ${z}) at 2.5 m`);
  // 5 m and the basin's 20 m: the far high ground too
  const high = [['Mount Rose\'s side', 14000, -41000], ['the Sierra crest', -11000, -8000], ['Freel Peak\'s side', 17000, 9000], ['Marlette Lake\'s ridge', 17500, -24000]];
  for (const [what, x, z] of [...native, ...near, ...shore, ...high]) { assert.ok(has(tier(5), x, z), `${what} (${x}, ${z}) at 5 m`); assert.ok(has(tier(20), x, z), `${what} (${x}, ${z}) at 20 m`); }
});

test('a window: the aim with room round it, moved by whole tiles and only past its hold; the coarsest never moves', () => {
  const far = tiers.at(-1);
  assert.deepEqual(drapeWindow(man, far, 0, 0), { tx0: 0, ty0: 0, nx: far.cols, ny: far.rows });
  assert.deepEqual(drapeWindow(man, far, 9000, -30000, drapeWindow(man, far, 0, 0)), { tx0: 0, ty0: 0, nx: far.cols, ny: far.rows });
  for (const T of tiers.slice(0, -1)) {
    const S = size(T);
    let win = drapeWindow(man, T, 0, 0), moves = 0;
    assert.equal(win.nx, N); assert.equal(win.ny, N);
    // a flight east at 30 m/s for 20 km, a step a second
    for (let x = 0; x <= 20000; x += 30) {
      const w2 = drapeWindow(man, T, x, 0, win);
      if (w2.tx0 !== win.tx0) { moves++; assert.ok(Math.abs(w2.tx0 - win.tx0) === 1, `${T.name}: a step of one tile`); }
      assert.equal(w2.ty0, win.ty0, 'no move across the flight');
      win = w2;
      const room = Math.min(x - (man.x0 + win.tx0 * S), man.x0 + (win.tx0 + N) * S - x) / S;
      assert.ok(room >= N / 2 - DRAPE.hold - 1e-9, `${T.name}: ${room.toFixed(2)} tiles round the aim`);
    }
    assert.ok(Math.abs(moves - 20000 / S) <= 2, `${T.name}: ${moves} moves in 20 km of ${S} m tiles`);
    // a thermal's circle inside the hold: the window stays
    const c0 = [man.x0 + (win.tx0 + N / 2) * S, man.z0 + (win.ty0 + N / 2) * S];
    for (let a = 0; a < 6.3; a += 0.1) assert.deepEqual(drapeWindow(man, T, c0[0] + 0.7 * S * Math.cos(a), c0[1] + 0.7 * S * Math.sin(a), win), win);
  }
});

test('the GPU\'s bytes are fixed: a window\'s tiles each have a place of their own, whatever the flight', () => {
  for (const [i, T] of tiers.entries()) {
    let win = null, seen = 0;
    for (let k = 0; k <= 400; k++) {   // from Emerald Bay north-east across the lake to Incline, then east
      const x = k < 300 ? k * 45 : 13500 + (k - 300) * 60, z = k < 300 ? -k * 105 : -31500;
      win = drapeWindow(man, T, x, z, win);
      const ts = drapeTiles(man, T, win);
      assert.ok(ts.length <= N * N); assert.equal(new Set(ts.map((t) => t.slot)).size, ts.length, `${T.name}: a place a tile`);
      for (const t of ts) { assert.ok(t.px % man.tile === 0 && t.px < man.tile * N && t.py < man.tile * N); assert.equal(t.slot, (t.py / man.tile) * N + t.px / man.tile); }
      seen += ts.length;
    }
    assert.ok(seen > 0, `${T.name} (layer ${DRAPE.layer0 + i}) holds tiles on the way`);
  }
  assert.equal(drapeGpuBytes(tiers.length), Math.round((2 + 5) * 4096 * 4096 * 4 * 4 / 3));
  assert.ok(drapeGpuBytes(tiers.length) < 640e6, `${(drapeGpuBytes(tiers.length) / 1e6).toFixed(0)} MB on the GPU`);
});

test('the stream order: the coarse basin first, then ring by ring from the aim, the coarser tier first in a ring; deterministic', () => {
  const at = [700, -500], wins = tiers.map((T) => drapeWindow(man, T, ...at));
  const o = drapeOrder(man, wins, ...at), o2 = drapeOrder(man, wins, ...at);
  const id = (t) => `${t.tier}:${t.key}`;
  assert.deepEqual(o.map(id), o2.map(id));
  assert.equal(o.length, tiers.reduce((s, T, i) => s + drapeTiles(man, T, wins[i]).length, 0)); assert.equal(new Set(o.map(id)).size, o.length);
  const far = tiers.length - 1;
  assert.ok(o.slice(0, tiers[far].tiles).every((t) => t.tier === far), 'the whole basin\'s coarse tier before any other tile');
  const rest = o.slice(tiers[far].tiles);
  assert.ok(rest.every((t) => t.tier !== far));
  for (let i = 1; i < rest.length; i++) {
    const a = rest[i - 1], b = rest[i];
    assert.ok(a.ring <= b.ring, 'ring by ring');
    if (a.ring === b.ring) { assert.ok(a.texel >= b.texel, 'the coarser tier first'); if (a.tier === b.tier) assert.ok(a.d2 <= b.d2, 'the nearer tile first'); }
  }
  // the ground under the aim sharpens through every tier before the far ground starts
  const first = (i) => rest.findIndex((t) => t.tier === i);
  assert.deepEqual([3, 2, 1, 0].map(first).map((k, j, a) => j === 0 || k > a[j - 1]), [true, true, true, true]);
  assert.ok(rest.findIndex((t) => t.tier === 0) < rest.findLastIndex((t) => t.tier === 3), 'the finest under the eye before the 5 m tier\'s far tiles');
  // the first rings' bytes (everything within a ring of the aim, every tier): a second or two of the line
  const near = rest.filter((t) => t.ring === 0).reduce((s, t) => s + tiers[t.tier].files[t.key], 0);
  assert.ok(near < 2 * AIR_PACK.lineMbps * 1e6 / 8, `${(near / 1e6).toFixed(2)} MB within a ring of the aim`);
});

test('a tier\'s record reads every point of its window from its own tile\'s place', () => {
  const W = man.tile * N;
  for (const [i, T] of tiers.entries()) for (const at of [[0, 0], [9100, 6600], [14335, -6625], [-3000, -23700], [20000, -40000]]) {
    const win = drapeWindow(man, T, ...at), r = drapeRecord(man, T, i, win), ts = drapeTiles(man, T, win);
    assert.equal(r[3], DRAPE.layer0 + i); assert.ok(Math.abs(r[2] - 1 / T.texel) < 1e-12);
    assert.ok(Number.isInteger(Math.round((r[0] - man.x0) / (W * T.texel) * 1e6) / 1e6), 'the origin a whole number of windows from the grid\'s corner');
    for (const t of ts) for (const [u, v] of [[0.01, 0.01], [0.5, 0.5], [0.99, 0.99]]) {
      const x = t.x0 + u * (t.x1 - t.x0), z = t.z0 + v * (t.z1 - t.z0);
      assert.ok(x > r[4] && x < r[6] && z > r[5] && z < r[7], 'inside the window\'s box');
      const fr = (a) => a - Math.floor(a), px = fr((x - r[0]) * r[2] / W) * W, py = fr((z - r[1]) * r[2] / W) * W;
      assert.equal(Math.floor(px / man.tile) * man.tile, t.px, `${T.name} ${t.key}: its column`); assert.equal(Math.floor(py / man.tile) * man.tile, t.py, `${T.name} ${t.key}: its row`);
    }
    const off = drapeRecord(man, T, i, win, false);
    assert.ok(off[6] <= off[4] && off[7] <= off[5], 'off: an empty box');
  }
  // the coarsest tier's box reaches past the basin by the fade (its own edge is in its tiles' alpha)
  const far = tiers.at(-1), r = drapeRecord(man, far, tiers.length - 1, drapeWindow(man, far, 0, 0));
  assert.equal(r[4], man.x0 - DRAPE.fade * far.texel); assert.equal(r[7], man.z0 + far.rows * size(far) + DRAPE.fade * far.texel);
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
