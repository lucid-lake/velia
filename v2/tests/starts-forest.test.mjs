// The three newer starts' own forest (Sand Harbor, Zephyr Cove, Tahoe City): Jeffrey pines by height, an understory in the
// stand's empty slots, the yards' pines spread in height, and the terrain's own far stand on their hills; none of it at any
// other start (the bay, the west shore, the south shore keep their trees and their terrain's shader as they were).
import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS } from '../forest/lod.js';
import { VARIETY, varietyOf, vary, underAt, yardVary, JEFFREY_DATA, varietyScatterWgsl, varietyDrawWgsl, gladeAt, outcropAt, startGroundOf, startGroundWgsl } from '../forest/variety.js';
import { SPECIES, DATA_EXTRA, pickVariant } from '../forest/trees.js';
import { SHAPES } from '../render/forest.js';
import { LAYER_SHIFT, nearKey } from '../forest/near.js';
import { START_STAND, startStandOf, startStandW } from '../towns/format.js';
import { startStandWgsl } from '../towns/wgsl.js';

const NEW = ['sand-harbor', 'zephyr-cove', 'tahoe-city'], OLD = ['bay', 'tahoe-west', 'south-lake', 'incline-village'];
const hashes = (i) => (k) => ((i * 0.6180339887 + k * 0.1372) % 1);

test('the Jeffrey pines: a tree each, its own data layer and atlas layer, and the near list can name every atlas layer', () => {
  for (const [k, d] of Object.entries(JEFFREY_DATA)) {
    const l = SPECIES.findIndex((s) => s.data === d);
    assert.ok(l >= 0 && SHAPES[l].id.startsWith('jeffrey'), `${k}: a tree`);
    assert.equal(DATA_EXTRA.find((e) => e.data === d).layer, l);
    assert.equal(pickVariant(d, 0.2, 0.5), l, `${k}: the draw picks its own tree`);
    assert.ok(d < 16, 'the record keeps four bits for the data layer');
  }
  assert.ok(SHAPES.length <= 2 ** (32 - LAYER_SHIFT), `${SHAPES.length} layers fit the near key`);
  assert.ok(nearKey(SHAPES.length - 1, 5, 900) > nearKey(SHAPES.length - 2, 5, 1), 'the layer orders the keys first');
  assert.ok(nearKey(3, 0, 40) < nearKey(3, 0, 400), 'then the distance, nearest first');
});

test('only the new starts place Jeffrey pines and shrubs: every other region\'s stand is unchanged', () => {
  for (const key of OLD) {
    const V = varietyOf(REGIONS[key]);
    assert.equal(V.jeffrey, 0); assert.equal(V.under, 0); assert.equal(V.yardThin, 0);
    for (let i = 0; i < 300; i++) {
      const o = vary({ x: 100 + 7 * i, z: -50, y: 30, steep: 0.1, c: new Array(11).fill(0), h: 8 + i % 35, r: 3, layer: 0, p: 1, u: hashes(i) }, V);
      assert.ok(o.why || !Object.values(JEFFREY_DATA).includes(o.layer), key);
      assert.ok(!o.shrub, key);
    }
    const t = { x: 13000.25, z: -500.5, h: 27, r: 3.3, layer: 0 };
    assert.equal(yardVary(t, V), t, `${key}: the yard's trees as they were`);
    assert.doesNotMatch(varietyScatterWgsl(V), /vUnder|JEFFREY/);
  }
  assert.equal(VARIETY.clumpM, 45);
});

test('the new starts: young, mature and old Jeffrey pines by height, wider crowns, an understory in the empty slots', () => {
  for (const key of NEW) {
    const V = varietyOf(REGIONS[key]);
    assert.ok(V.jeffrey > 0 && V.under > 0, key);
    const by = { young: 0, mature: 0, old: 0 };
    for (let i = 0; i < 600; i++) {
      const h = 6 + (i % 40), o = vary({ x: 14000 + 3 * i, z: -27000, y: 30, steep: 0.1, c: new Array(11).fill(0), h, r: 3, layer: 0, p: 0, u: hashes(i) }, V);
      if (o.why || o.shrub) continue;
      for (const [k, d] of Object.entries(JEFFREY_DATA)) if (o.layer === d) { by[k]++; assert.ok(o.r >= 3 * Math.min(...V.jeffreyR) - 1e-9, `${key}: a crown no narrower`); }
    }
    assert.ok(by.young > 0 && by.mature > 0 && by.old > 0, `${key}: ${JSON.stringify(by)}`);
    let shrubs = 0;
    for (let i = 0; i < 2000; i++) { const s = underAt({ x: 14000 + 9 * i, z: -27000 + 5 * i, steep: 0.2, u: hashes(i), veg: 0.6 }, V); if (s) { shrubs++; assert.equal(s.layer, 6); assert.ok(s.h >= 0.7 && s.h <= 2.3 && s.r > 0, `${key}: a shrub's size`); } }
    assert.ok(shrubs > 50, `${key}: ${shrubs} shrubs`);
    assert.equal(underAt({ x: 0, z: 0, steep: 0.9, u: () => 0, veg: 1 }, V), null, 'none on a steep face');
    assert.equal(underAt({ x: 0, z: 0, steep: 0.1, u: () => 0, veg: 0.05 }, V), null, 'none on bare ground');
    assert.match(varietyScatterWgsl(V), /fn vUnder/);
  }
});

test('the yards at the new starts: some pines left out, the rest spread from young to tall, Jeffrey pines among them', () => {
  const V = varietyOf(REGIONS['zephyr-cove']);
  let kept = 0, jeff = 0, lo = Infinity, hi = 0;
  for (let i = 0; i < 1000; i++) {
    const t = yardVary({ x: 12800 + 3.25 * i, z: -6000 - 1.5 * i, h: 27.5, r: 3.4, layer: 0 }, V);
    if (!t) continue;
    kept++; lo = Math.min(lo, t.h); hi = Math.max(hi, t.h);
    if (Object.values(JEFFREY_DATA).includes(t.layer)) jeff++;
  }
  assert.ok(kept > 600 && kept < 820, `kept ${kept}`);
  assert.ok(lo < 15 && hi > 33, `heights ${lo.toFixed(1)}..${hi.toFixed(1)}`);
  assert.ok(jeff > 0.8 * kept, `${jeff} Jeffrey pines of ${kept}`);
});

test('the far stand on the new starts\' hills: none at any other start, none on the beach, full up the slope', () => {
  for (const key of OLD) { assert.deepEqual(startStandOf(key), []); assert.equal(startStandWgsl(startStandOf(key)), ''); }
  for (const key of NEW) {
    const B = startStandOf(key);
    assert.ok(B.length > 0 && START_STAND[key] === B, key);
    const [x0, z0, x1, z1, , k, lowM] = B[0], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    assert.ok(Math.abs(startStandW(B, cx, cz, 300) - k) < 1e-9, `${key}: the box's weight inside`);
    assert.equal(startStandW(B, cx, cz, lowM - 1), 0, `${key}: none on the shore`);
    assert.equal(startStandW(B, x1 + 5000, cz, 300), 0, `${key}: none far past the rim`);
    assert.match(startStandWgsl(B), /fn startStand\(xz: vec2f, h: f32\) -> f32/);
  }
});

test('the far hills at Tahoe City and Zephyr Cove: clearings and granite outcrops, the same patches in the stand and the ground', () => {
  for (const key of [...OLD, 'sand-harbor']) {
    const V = varietyOf(REGIONS[key]);
    assert.equal(V.glade, 0); assert.equal(V.outcrop, null);
    assert.equal(startGroundOf(REGIONS[key]), null, `${key}: the terrain's text unchanged`);
    assert.equal(startGroundWgsl(startGroundOf(REGIONS[key])), '');
    assert.doesNotMatch(varietyScatterWgsl(V), /vOutcrop|vGlade/);
  }
  for (const key of ['tahoe-city', 'zephyr-cove']) {
    const V = varietyOf(REGIONS[key]), G = startGroundOf(REGIONS[key]);
    assert.ok(G && G.glade > 0 && G.outcrop, key);
    assert.match(startGroundWgsl(G), /fn vGlade\(x: f32, z: f32\) -> f32[\s\S]*fn vOutcrop\(x: f32, z: f32, y: f32, steep: f32\) -> f32/);
    assert.match(varietyScatterWgsl(V), /fn vOutcrop[\s\S]*fn vGlade|fn vGlade[\s\S]*fn vOutcrop/);
    // over a 3 x 3 km hill: some ground in outcrops, some in clearings, most still stand
    let rock = 0, glade = 0, n = 0, removed = 0;
    for (let i = 0; i < 120; i++) for (let j = 0; j < 120; j++) {
      const x = -6000 + 25 * i, z = -28000 + 25 * j; n++;
      const o = outcropAt(x, z, 200, 0.3, V), g = gladeAt(x, z, V);
      assert.ok(o >= 0 && o <= V.outcrop[0] + 1e-9 && g >= 0 && g <= V.glade + 1e-9);
      if (o > 0.5) rock++; if (g > 0.5) glade++;
      const t = vary({ x, z, y: 200, steep: 0.3, c: new Array(11).fill(0), h: 20, r: 3, layer: 0, p: 1, u: hashes(i * 131 + j) }, V);
      if (t.why || t.shrub) removed++;
    }
    assert.ok(rock / n > 0.02 && rock / n < 0.2, `${key}: outcrops ${(100 * rock / n).toFixed(1)} %`);
    assert.ok(glade / n > 0.01 && glade / n < 0.15, `${key}: clearings ${(100 * glade / n).toFixed(1)} %`);
    assert.ok(removed / n < 0.6, `${key}: the stand mostly kept (${(100 * removed / n).toFixed(1)} % removed)`);
    assert.equal(outcropAt(-6000, -28000, V.outcrop[2] - 1, 0.3, V), 0, 'no outcrop on the low shore');
  }
});

test('the new starts\' crowns: heights spread per tree, a colour per tree and by age, grey red-brown bark', () => {
  for (const key of NEW) {
    const V = varietyOf(REGIONS[key]);
    assert.ok(V.hJit > 0 && V.crownVar > 0 && V.bark, key);
    assert.match(varietyDrawWgsl(V), /fn crownK\(seed: u32, dl: u32, xz: vec2f\) -> vec3f/);
    for (const k of V.bark) assert.ok(k > 0.4 && k < 1, `${key}: the bark darker`);
    assert.ok(V.bark[0] < V.bark[2], `${key}: and less red`);
    const hs = [];
    for (let i = 0; i < 400; i++) { const o = vary({ x: 14000, z: -27000, y: 30, steep: 0.1, c: new Array(11).fill(0), h: 20, r: 3, layer: 0, p: 0, u: hashes(i) }, V); if (!o.why && !o.shrub) hs.push(o.h); }
    assert.ok(Math.max(...hs) / Math.min(...hs) > 1.4, `${key}: one stand's heights spread (${Math.min(...hs).toFixed(1)}..${Math.max(...hs).toFixed(1)} m)`);
  }
  for (const key of OLD) {
    const V = varietyOf(REGIONS[key]);
    assert.equal(V.hJit, 0); assert.equal(V.crownVar, 0); assert.equal(V.bark, null);
    assert.doesNotMatch(varietyDrawWgsl(V), /crownK/);
  }
  for (const s of SHAPES.filter((x) => x.id.startsWith('jeffrey'))) {
    assert.ok(s.bark[0] / s.bark[2] < 1.5 && s.bark[0] < 0.12, `${s.id}: a grey red-brown, not orange (${s.bark})`);
  }
});

test('Tahoe City: a denser mixed conifer stand, white firs among the pines, the aspens kept', () => {
  const R = REGIONS['tahoe-city'];
  assert.ok(R.species[2] >= 2 * R.species[0], 'white fir weighted over pine');
  assert.ok(R.keepK > 1, 'a closer stand');
  assert.ok(varietyOf(R).aspen > 0, 'aspens on the wet shore');
});
