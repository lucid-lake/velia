// Vikingsholm from its photos (tools/vikingsholm.mjs, baked into v2/assets/towns/landmarks.json): what shows from the lake (the
// carved fans and oriel, the square tower north and the round turret south), the living sod roofs, the trees round it, the path
// and the fence, its cost on a desktop and on a phone (render/landmarks.js landmarkParts, src/core/features.js landmarkDetail).
// Behaviour only: the modules are called, their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTerrain } from '../../src/sim/terrain.js';
import { vikingsholmParts, vikingsholmTrees } from '../../tools/vikingsholm.mjs';
import { landmarkParts } from '../render/landmarks.js';
import { yardVary, varietyOf } from '../forest/variety.js';
import { REGIONS } from '../forest/lod.js';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';

const T = makeTerrain({ seed: 1 });
const P = vikingsholmParts(T), H = T.landmarks.house;
const tris = (ps) => ps.reduce((a, p) => a + p.idx.length / 3, 0);
// the frame the house is built in: v toward the lake (down the shore distance), u along the shore (south)
const e = 2, gx = T.shoreDistance(H.x + e, H.z) - T.shoreDistance(H.x - e, H.z), gz = T.shoreDistance(H.x, H.z + e) - T.shoreDistance(H.x, H.z - e);
const fv = [-gx / Math.hypot(gx, gz), -gz / Math.hypot(gx, gz)], fu = [-fv[1], fv[0]];
const uv = (x, z) => [(x - H.x) * fu[0] + (z - H.z) * fu[1], (x - H.x) * fv[0] + (z - H.z) * fv[1]];
const verts = (p) => Array.from({ length: p.pos.length / 3 }, (_, i) => p.pos.slice(3 * i, 3 * i + 3));
const near = (p) => verts(p).filter(([x, , z]) => Math.hypot(x - H.x, z - H.z) < 50);

test('what shows from the lake: carved sunburst fans and serpent boards on the lake face, the oriel; the dragon heads on the west wing', () => {
  const lakeward = (p) => { let n = 0; for (let i = 0; i < p.idx.length; i += 3) { const k = 3 * p.idx[i]; if (p.nrm[k] * fv[0] + p.nrm[k + 2] * fv[1] > 0.9 && uv(p.pos[k], p.pos[k + 2])[1] > 3) n++; } return n; };
  const fan = P.find((p) => p.a === 0x8a5a36), carve = P.find((p) => p.a === 0x6b3a26), timber = P.find((p) => p.a === 0x4a3322);
  assert.ok(fan && lakeward(fan) >= 15, `the fans' rays toward the lake (${fan && lakeward(fan)})`);
  assert.ok(lakeward(carve) >= 30, `carved work on the lake face (${lakeward(carve)} triangles)`);
  assert.ok(timber && near(timber).some(([x, , z]) => uv(x, z)[1] > 5.5), 'the oriel stands out from the lake face');
  // the dragon heads: the carvings' highest points stand over the west wing (behind the courtyard), not on the lake face
  const top = near(carve).reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(uv(top[0], top[2])[1] < -15, `the dragon heads over the west wing (v ${uv(top[0], top[2])[1].toFixed(1)})`);
});

test('the towers: the square one north is the tallest, its timber storey of windows; the round turret south under a cone', () => {
  const shakes = P.find((p) => p.kind === 11), stone = P.find((p) => p.kind === 8);
  const top = near(shakes).reduce((a, b) => (b[1] > a[1] ? b : a)), [tu] = uv(top[0], top[2]);
  assert.ok(tu < -12, `the highest roof over the north end (u ${tu.toFixed(1)})`);
  const ground = T.heightAt(H.x, H.z);
  assert.ok(top[1] - ground > 13 && top[1] - ground < 20, `${(top[1] - ground).toFixed(1)} m over the ground`);
  // the turret: its granite walls round (the same radius from its axis at every bearing) at the south end
  // (its outer half past the east wing's end and the chimney behind it: u over 14 m)
  const south = near(stone).map(([x, , z]) => uv(x, z)).filter(([u, v]) => u > 14 && v > -2.5 && v < 8);
  // its axis by a least-squares circle (u² + v² = a·u + b·v + c over the wall's corners)
  const S = (f) => south.reduce((t, q) => t + f(q), 0), w = ([u, v]) => u * u + v * v;
  const M = [[S(([u]) => u * u), S(([u, v]) => u * v), S(([u]) => u)], [S(([u, v]) => u * v), S(([, v]) => v * v), S(([, v]) => v)], [S(([u]) => u), S(([, v]) => v), south.length]];
  const y = [S((q) => w(q) * q[0]), S((q) => w(q) * q[1]), S(w)];
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const col = (k) => M.map((row, i) => row.map((x, j) => (j === k ? y[i] : x))), D = det(M);
  const cu = det(col(0)) / D / 2, cv = det(col(1)) / D / 2;
  const r = south.map(([u, v]) => Math.hypot(u - cu, v - cv));
  assert.ok(r.length > 40 && Math.max(...r) - Math.min(...r) < 0.6, `a round wall (${Math.min(...r).toFixed(2)}..${Math.max(...r).toFixed(2)} m)`);
});

test('the sod roofs are living turf: lumpy (off their planes by a hand), their normals varied, grass hanging past the eaves', () => {
  const sod = P.find((p) => p.a === 0x4c6626), fringe = P.find((p) => p.a === 0x6b6a35);
  assert.ok(sod && fringe && fringe.fine, 'the turf and its fringe (a detail a phone leaves out)');
  // the normals' spread: a flat slope has one normal, the turf many
  const ns = new Set(); for (let i = 0; i < sod.nrm.length; i += 3) ns.add(sod.nrm.slice(i, i + 3).map((x) => x.toFixed(2)).join());
  assert.ok(ns.size > 100, `${ns.size} distinct normals`);
  // off the plane through each slope's corners: lumps and a sag of 10 cm and more
  let off = 0;
  for (let i = 0; i < sod.idx.length; i += 3) {
    const a = sod.pos.slice(3 * sod.idx[i], 3 * sod.idx[i] + 3), na = sod.nrm.slice(3 * sod.idx[i], 3 * sod.idx[i] + 3);
    const b = sod.pos.slice(3 * sod.idx[i + 1], 3 * sod.idx[i + 1] + 3);
    off = Math.max(off, Math.abs((b[0] - a[0]) * na[0] + (b[1] - a[1]) * na[1] + (b[2] - a[2]) * na[2]));
  }
  assert.ok(off > 0.08, `the turf off its own tangent by ${off.toFixed(2)} m`);
  assert.ok(tris([sod]) >= 300, `${tris([sod])} triangles of turf`);
});

test('the trees round it: tall pines in front of the lake face, firs and cedars by the wings, every one on land and kept as given', () => {
  const TR = vikingsholmTrees(T);
  assert.ok(TR.length >= 12, `${TR.length} trees`);
  for (const t of TR) assert.ok(T.shoreDistance(t.x, t.z) > 4 && t.fixed === true, `a tree on land at (${t.x}, ${t.z})`);
  const front = TR.filter((t) => { const [u, v] = uv(t.x, t.z); return v > 5 && v < 20 && Math.abs(u) < 25 && t.h > 25; });
  assert.ok(front.length >= 4, `${front.length} tall pines in front of the house`);
  assert.ok(TR.some((t) => t.layer === 4) && TR.some((t) => t.layer === 2), 'a cedar and white firs among them');
  // the forest's yard keeps them as given in a region that thins and varies its yard trees
  const V = varietyOf(REGIONS['zephyr-cove']);
  for (const t of TR) assert.equal(yardVary(t, V), t, 'kept, height and species as given');
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  assert.deepEqual(J.trees, TR, 'baked into landmarks.json');
});

test('the grounds: a path from the arched doors down to the beach, the split-rail fence along the lawn\'s edge with a gap for it', () => {
  const path = P.find((p) => p.kind === 10), rail = P.find((p) => p.a === 0x6f665a);
  assert.ok(path.who === 'grounds' && rail.who === 'grounds' && rail.fine && !path.fine);
  const pv = verts(path).map(([x, y, z]) => ({ v: uv(x, z)[1], y, x, z }));
  const first = pv.reduce((a, b) => (b.v < a.v ? b : a)), last = pv.reduce((a, b) => (b.v > a.v ? b : a));
  assert.ok(first.v < 6, `the path starts at the house (v ${first.v.toFixed(1)})`);
  assert.ok(T.shoreDistance(last.x, last.z) < 8, `it reaches the beach (${T.shoreDistance(last.x, last.z).toFixed(1)} m from the water)`);
  for (const q of pv) assert.ok(q.y - T.heightAt(q.x, q.z) > 0.02 && q.y - T.heightAt(q.x, q.z) < 0.1, 'laid a hand over the ground');
  const posts = verts(rail).map(([x, , z]) => uv(x, z)[0]);
  assert.ok(Math.max(...posts) - Math.min(...posts) > 35, 'the fence along the lawn');
  assert.ok(!posts.some((u) => Math.abs(u - 1.0) < 1.5), 'no post or rail across the path');
});

test('the cost: under 6,000 triangles on a desktop, a phone leaves the fine detail out (under 3,000)', () => {
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  const mine = (ps) => ps.filter((p) => p.who === 'house' || p.who === 'grounds');
  const full = tris(mine(landmarkParts(J))), lite = tris(mine(landmarkParts(J, { lite: true })));
  assert.ok(full > 2500 && full < 6000, `${full} triangles on a desktop`);
  assert.ok(lite < 3000 && lite < full * 0.6, `${lite} triangles on a phone`);
  assert.ok(landmarkParts(J, { lite: true }).every((p) => !p.fine), 'no fine part on a phone');
  assert.deepEqual(landmarkParts(J, { lite: true }).filter((p) => p.who !== 'house' && p.who !== 'grounds'), J.parts.filter((p) => p.who !== 'house' && p.who !== 'grounds'), 'the ruin and the waterfall the same');
  assert.deepEqual(vikingsholmParts(T), P, 'built the same every time');
});

// the policy (src/core/features.js landmarkDetail): the fine detail on a desktop and a tablet; a phone draws the house without it
const fake = (win, gpu = 0) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu }), on: () => () => {} });
const tier = (dev, ctx = {}, search = '', gpu = 0) => createFeatures({ profile: fake({ ...DEVICES[dev], location: { search } }, gpu), doc: null }).configure({ headless: false, flags: {}, ...ctx }).feature('landmarkDetail');
test('the fine detail on a desktop and a tablet (any level, a capture too); a phone draws the house without it', () => {
  for (const d of ['desktop', 'smallDesktop', 'touchLaptop', 'ipadTrackpad', 'ipadPro', 'ipadOld', 'androidTablet']) assert.equal(tier(d).tier, 'full', d);
  for (const d of ['iphoneTurned', 'androidSideways']) assert.equal(tier(d).tier, 'lite', d);
  assert.equal(tier('desktop', {}, '', 3).tier, 'full', 'a weak desktop GPU keeps it');
  assert.equal(tier('desktop', { headless: true }, '?profile=form:phone').tier, 'lite', 'a capture forced to a phone');
  assert.equal(tier('desktop').fixed, true, 'fixed at build');
});
