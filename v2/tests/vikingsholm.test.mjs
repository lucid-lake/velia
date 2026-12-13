// Vikingsholm from its photos (tools/vikingsholm.mjs, baked into v2/assets/towns/landmarks.json): what shows from the lake (the
// carved fans and oriel, the square tower north and the round turret south, the north range's turf), the living sod roofs, the
// dragon heads at the west wing's gables, the trees and shrubs round it, the path and the fence, the far weathering of its granite
// and shakes, its cost on a desktop and on a phone (render/landmarks.js landmarkParts, src/core/features.js landmarkDetail).
// Behaviour only: the modules are called, their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTerrain } from '../../src/sim/terrain.js';
import { vikingsholmParts, vikingsholmTrees } from '../../tools/vikingsholm.mjs';
import { landmarkParts } from '../render/landmarks.js';
import { yardVary, varietyOf, JEFFREY_DATA } from '../forest/variety.js';
import { SPECIES } from '../forest/trees.js';
import { LANDMARKS_WGSL } from '../render/landmarks.js';
import { wgslScope } from './helpers/wgslEval.mjs';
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
const sodOf = (ps) => ps.find((p) => p.kind === 9 && !p.fine);

test('what shows from the lake: carved sunburst fans and serpent boards on the lake face, the oriel; the dragon heads on the west wing', () => {
  const lakeward = (p) => { let n = 0; for (let i = 0; i < p.idx.length; i += 3) { const k = 3 * p.idx[i]; if (p.nrm[k] * fv[0] + p.nrm[k + 2] * fv[1] > 0.9 && uv(p.pos[k], p.pos[k + 2])[1] > 3) n++; } return n; };
  const fan = P.find((p) => p.a === 0x8a5a36), carve = P.find((p) => p.a === 0x52291a), timber = P.find((p) => p.a === 0x4a3322);
  assert.ok(fan && lakeward(fan) >= 15, `the fans' rays toward the lake (${fan && lakeward(fan)})`);
  assert.ok(lakeward(carve) >= 30, `carved work on the lake face (${lakeward(carve)} triangles)`);
  assert.ok(timber && near(timber).some(([x, , z]) => uv(x, z)[1] > 5.5), 'the oriel stands out from the lake face');
  // the dragon heads: the carvings' highest points stand over the west wing (behind the courtyard), not on the lake face
  const top = near(carve).reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(uv(top[0], top[2])[1] < -15, `the dragon heads over the west wing (v ${uv(top[0], top[2])[1].toFixed(1)})`);
});

test('the dragon heads cross at the west wing\'s gable peaks, a pair at each, turned out in the gable\'s plane (the sod-roof photo)', () => {
  const carve = P.find((p) => p.a === 0x52291a), shakes = P.find((p) => p.kind === 11);
  // the west wing's ridge: its shakes' highest points behind the courtyard, between the wings (the wings' chimney caps aside);
  // the carved work standing over it, in clusters
  const ridge = Math.max(...near(shakes).filter(([x, , z]) => uv(x, z)[1] < -15 && Math.abs(uv(x, z)[0] + 1.5) < 9).map((q) => q[1]));
  const over = near(carve).filter(([x, y, z]) => uv(x, z)[1] < -15 && y > ridge + 0.4).map(([x, y, z]) => [...uv(x, z), y]);
  const groups = [];
  for (const q of over) { const g = groups.find((G) => G.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 2.5)); if (g) g.push(q); else groups.push([q]); }
  assert.ok(groups.length >= 3, `${groups.length} gables with dragon heads (both ends and the courtyard's cross gable)`);
  for (const G of groups) {
    const eu = Math.max(...G.map((q) => q[0])) - Math.min(...G.map((q) => q[0])), ev = Math.max(...G.map((q) => q[1])) - Math.min(...G.map((q) => q[1]));
    // flat in the gable's plane, wide across it: a head out on each side of the peak (not one beam run out along the ridge)
    assert.ok(Math.min(eu, ev) < 0.5 && Math.max(eu, ev) > 2.4, `a crossed pair (${eu.toFixed(2)} by ${ev.toFixed(2)} m)`);
  }
});

test('each dragon head is carved: one board of even thickness, open jaws, a painted eye standing proud on each side', () => {
  const carve = P.find((p) => p.a === 0x52291a), eye = P.find((p) => p.a === 0x8a5a36), shakes = P.find((p) => p.kind === 11);
  const ridge = Math.max(...near(shakes).filter(([x, , z]) => uv(x, z)[1] < -15 && Math.abs(uv(x, z)[0] + 1.5) < 9).map((q) => q[1]));
  // the heads: the carved work over the west wing's ridge grouped by gable; of each, the triangles wholly within 0.8 m of its top
  // (the heads, not the barge boards' ends); then a head each side of its peak (below)
  const gables = [];
  for (let i = 0; i < carve.idx.length; i += 3) {
    const t = [0, 1, 2].map((k) => carve.pos.slice(3 * carve.idx[i + k], 3 * carve.idx[i + k] + 3));
    const c = uv((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3);
    if (!t.every((q) => q[1] > ridge - 1) || c[1] > -15) continue;
    const g = gables.find((G) => Math.hypot(G.c[0] - c[0], G.c[1] - c[1]) < 3);
    if (g) g.t.push(t); else gables.push({ c, t: [t] });
  }
  for (const g of gables) { const top = Math.max(...g.t.flat().map((q) => q[1])); g.t = g.t.filter((t) => t.every((q) => q[1] > top - 0.8)); }
  assert.ok(gables.length >= 3, `${gables.length} gables with heads`);
  const clusters = (xs, tol) => xs.sort((a, b) => a - b).reduce((g, x) => { if (g.length && x - g.at(-1).at(-1) < tol) g.at(-1).push(x); else g.push([x]); return g; }, []);
  const nrm = ([a, b, d]) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    return n.map((x) => x / l);
  };
  for (const { c: gc, t: GT } of gables) for (const sd of [-1, 1]) {
    // the gable's board normal: level, the faces' most common; a head each side of the gable's middle along the board
    const level = GT.map(nrm).filter((n) => Math.abs(n[1]) < 0.05);
    const nb = level.reduce((best, n) => { const k = level.filter((m) => Math.abs(m[0] * n[0] + m[2] * n[2]) > 0.999).length; return k > best.k ? { n, k } : best; }, { k: 0 }).n;
    const along = (q) => q[0] * -nb[2] + q[2] * nb[0], gm = GT.flat().reduce((a, q) => a + along(q), 0) / (3 * GT.length);
    const T = GT.filter((t) => Math.sign(t.reduce((a, q) => a + along(q), 0) / 3 - gm) === sd);
    const c = [gc[0], gc[1], sd], at = `head ${sd} at ${gc.map((x) => x.toFixed(1)).join(', ')}`, all = T.flat();
    assert.ok(T.length > 20, `${at}: carved (${T.length} faces)`);
    // every corner on one of two planes 0.12 m apart (one board, no beams of other sizes)
    const off = (q) => q[0] * nb[0] + q[2] * nb[2];
    const planes = clusters(all.map(off), 0.02).map((g) => g.reduce((a, b) => a + b) / g.length);
    assert.ok(planes.length === 2 && Math.abs(planes[1] - planes[0] - 0.12) < 0.01, `${at}: one board (planes ${planes.map((x) => x.toFixed(3)).join(', ')})`);
    // in the board's plane (e along it, out from the neck's foot toward the snout; y up): a line across the jaws near the snout
    // meets the upper jaw, the open mouth and the lower jaw
    const e0 = along, y0 = Math.min(...all.map((q) => q[1])), y1 = Math.max(...all.map((q) => q[1]));
    const foot = all.filter((q) => q[1] < y0 + 0.1), mean = (qs) => qs.reduce((a, q) => a + e0(q), 0) / qs.length;
    const sg = Math.sign(mean(all) - mean(foot)), e = (q) => sg * e0(q), x = Math.max(...all.map(e)) - 0.2;
    const cover = (y) => T.some((t) => {
      const [A, B, C] = t.map((q) => [e(q), q[1]]), s = (p, r) => (r[0] - p[0]) * (y - p[1]) - (r[1] - p[1]) * (x - p[0]);
      const d = [s(A, B), s(B, C), s(C, A)];
      return d.some((v) => Math.abs(v) > 1e-9) && (d.every((v) => v >= -1e-9) || d.every((v) => v <= 1e-9));
    });
    const runs = [];
    for (let y = y0; y <= y1; y += 0.005) { const w = cover(y); if (!runs.length || runs.at(-1).w !== w) runs.push({ w, y }); }
    assert.ok(runs.filter((r) => r.w).length >= 2, `${at}: open jaws (${runs.map((r) => `${r.w ? 'wood' : 'air'} from ${r.y.toFixed(2)}`).join(', ')})`);
    // its eye: the lighter paint, standing past both faces of the board
    const mid = (planes[0] + planes[1]) / 2;
    const eyes = near(eye).filter((q) => q[1] > y0 && Math.hypot(uv(q[0], q[2])[0] - c[0], uv(q[0], q[2])[1] - c[1]) < 3 && Math.sign(along(q) - gm) === sd).map((q) => off(q) - mid);
    assert.ok(eyes.length && Math.min(...eyes) < -0.08 && Math.max(...eyes) > 0.08, `${at}: an eye proud of both faces`);
  }
});

test('the north wing\'s range past the square tower shows its turf to the lake, set back from the tower\'s face, low beside it', () => {
  const sod = sodOf(P), stone = P.find((p) => p.kind === 8);
  const tower = near(stone).map(([x, y, z]) => [...uv(x, z), y]).filter(([u, v]) => u < -12 && u > -21 && v > -4);
  const towerU = Math.min(...tower.map((q) => q[0])), towerV = Math.max(...tower.map((q) => q[1])), towerTop = Math.max(...tower.map((q) => q[2]));
  // the turf north of the tower whose slope faces the lake (the lake photos' turf over the long timber wall)
  const lakeward = [];
  for (let i = 0; i < sod.nrm.length; i += 3) {
    const [u, v] = uv(sod.pos[i], sod.pos[i + 2]), toLake = sod.nrm[i] * fv[0] + sod.nrm[i + 2] * fv[1];
    if (u < towerU && toLake > 0.4) lakeward.push([u, v, sod.pos[i + 1]]);
  }
  assert.ok(lakeward.length >= 40, `${lakeward.length} turf vertices facing the lake north of the tower`);
  assert.ok(Math.max(...lakeward.map((q) => q[0])) - Math.min(...lakeward.map((q) => q[0])) > 15, 'a long range');
  assert.ok(Math.max(...lakeward.map((q) => q[1])) < towerV - 2, 'set back from the tower\'s face');
  assert.ok(Math.max(...lakeward.map((q) => q[2])) < towerTop, 'its turf under the top of the tower\'s granite');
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
  const sod = sodOf(P), fringe = P.find((p) => p.kind === 9 && p.fine);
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
  const TR = vikingsholmTrees(T).filter((t) => t.layer !== 6);
  assert.ok(TR.length >= 12, `${TR.length} trees`);
  for (const t of TR) assert.ok(T.shoreDistance(t.x, t.z) > 4 && t.fixed === true, `a tree on land at (${t.x}, ${t.z})`);
  const front = TR.filter((t) => { const [u, v] = uv(t.x, t.z); return v > 5 && v < 20 && Math.abs(u) < 25 && t.h > 25; });
  assert.ok(front.length >= 4, `${front.length} tall pines in front of the house`);
  assert.ok(TR.some((t) => t.layer === 4) && TR.some((t) => t.layer === 2), 'a cedar and white firs among them');
  // the forest's yard keeps them as given in a region that thins and varies its yard trees
  const V = varietyOf(REGIONS['zephyr-cove']);
  for (const t of TR) assert.equal(yardVary(t, V), t, 'kept, height and species as given');
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  assert.deepEqual(J.trees, vikingsholmTrees(T), 'baked into landmarks.json');
});

test('the tall pines in front are old Jeffrey pines: their crowns start over the roofs, their trunks stand 7 m and more out from the walls', () => {
  const front = vikingsholmTrees(T).filter((t) => { const [u, v] = uv(t.x, t.z); return v > 5 && v < 20 && Math.abs(u) < 25 && t.h > 25; });
  const shakes = P.find((p) => p.kind === 11), roofTop = Math.max(...near(shakes).map((q) => q[1])) - T.heightAt(H.x, H.z);
  const crown0 = SPECIES.find((s) => s.data === JEFFREY_DATA.old).y0;
  for (const t of front) {
    assert.equal(t.layer, JEFFREY_DATA.old, 'an old Jeffrey pine');
    assert.ok(crown0 * t.h > roofTop, `its crown from ${(crown0 * t.h).toFixed(1)} m, over the roofs' ${roofTop.toFixed(1)} m`);
    assert.ok(uv(t.x, t.z)[1] > 12 || uv(t.x, t.z)[0] < -20 || uv(t.x, t.z)[0] > 19, `7 m and more from the lake face (${uv(t.x, t.z).map((x) => x.toFixed(1))})`);
  }
});

test('shrubs at its foot: low manzanita mounds against the lake face and the north range, kept as given', () => {
  const S = vikingsholmTrees(T).filter((t) => t.layer === 6);
  assert.ok(S.length >= 6, `${S.length} shrubs`);
  for (const t of S) {
    const [u, v] = uv(t.x, t.z);
    assert.ok(t.h > 0.6 && t.h < 2.5 && t.fixed, `a shrub ${t.h} m tall`);
    assert.ok(v > 1 && v < 8 && Math.abs(u) < 36, `at the walls' foot (${u.toFixed(1)}, ${v.toFixed(1)})`);
    assert.equal(yardVary(t, varietyOf(REGIONS['zephyr-cove'])), t, 'kept as given');
  }
});

test('the grounds: a path from the arched doors across the lawn and on onto the beach\'s sand, the split-rail fence along the lawn\'s edge with a gap for it', () => {
  const path = P.find((p) => p.kind === 10), rail = P.find((p) => p.a === 0x6f665a);
  assert.ok(path.who === 'grounds' && rail.who === 'grounds' && rail.fine && !path.fine);
  const pv = verts(path).map(([x, y, z]) => ({ v: uv(x, z)[1], y, x, z }));
  const first = pv.reduce((a, b) => (b.v < a.v ? b : a)), last = pv.reduce((a, b) => (b.v > a.v ? b : a));
  assert.ok(first.v < 6, `the path starts at the house (v ${first.v.toFixed(1)})`);
  // across the lawn, past the fence and on over the beach's sand, narrowing to a point there (the drawn ground's sand runs about
  // 18 m up from the water on the path's line: the ground photo's lawn gives way to it there), short of the wet edge
  const Fv = Math.min(...verts(rail).map(([x, , z]) => uv(x, z)[1]));
  assert.ok(last.v > Fv + 10, `it runs ${(last.v - Fv).toFixed(1)} m past the fence`);
  const sd = (q) => T.shoreDistance(q.x, q.z), onSand = pv.filter((q) => sd(q) < 18);
  assert.ok(sd(last) > 8 && sd(last) < 17, `it ends on the sand, ${sd(last).toFixed(1)} m from the water`);
  assert.ok(Math.max(...onSand.map((q) => q.v)) - Math.min(...onSand.map((q) => q.v)) > 1.5, 'its last metres over the sand');
  const width = (sel) => { const r = pv.filter(sel), us = r.map((q) => uv(q.x, q.z)[0]); return Math.max(...us) - Math.min(...us); };
  assert.ok(width((q) => q.v > last.v - 0.1) < 0.3 * width((q) => q.v < first.v + 0.1), 'narrowed to a point at its end');
  assert.ok(width((q) => sd(q) < 18) < width((q) => q.v < first.v + 0.1), 'narrowing as it meets the sand');
  for (const q of pv) assert.ok(q.y - T.heightAt(q.x, q.z) > 0.02 && q.y - T.heightAt(q.x, q.z) < 0.1, 'laid a hand over the ground');
  const posts = verts(rail).map(([x, , z]) => uv(x, z)[0]);
  assert.ok(Math.max(...posts) - Math.min(...posts) > 35, 'the fence along the lawn');
  assert.ok(!posts.some((u) => Math.abs(u - 1.0) < 1.5), 'no post or rail across the path');
});

test('the path\'s rows are fixed by its length: a shore that never comes near still ends it', () => {
  // a terrain whose shore never comes near the house, and which gives up after 1,000 questions (a path walked till it meets
  // the water would ask on for ever)
  let asked = 0;
  const far = { landmarks: { house: { x: 0, z: 0 } }, heightAt: () => 2, shoreDistance: (x) => { if (++asked > 1000) throw new Error('the shore asked 1,000 times'); return 1000 + x; } };
  const path = vikingsholmParts(far).find((p) => p.kind === 10);
  assert.ok(path.pos.length / 3 < 60, `${path.pos.length / 3} path vertices`);
});

test('far off the granite and the shakes weather in patches and streaks, about half their albedo; near, their own stones and courses lead', () => {
  const src = LANDMARKS_WGSL('', false);
  // its tone from the two noises (stubbed: blot, streak), then the share of it by the pixel's sharpness
  const W = (sharp, blot, streak) => {
    const S = wgslScope(src, 'fn weathered('), env = { p: 0, along: 0, sharp, mxNoise3: () => blot, mxNoise: () => streak, vec2f: () => 0 };
    S.lets(['blot', 'streak', 'mottle'], env);
    return S.expr('return ', env);
  };
  const range = (sharp) => { const k = [-0.6, 0, 0.6].flatMap((b) => [-0.6, 0.6].map((s) => W(sharp, b, s))); return [Math.min(...k), Math.max(...k), k.reduce((a, b) => a + b) / k.length]; };
  const [f0, f1, fm] = range(0), [n0, n1] = range(1);
  assert.ok(f1 - f0 > 0.35, `far: ${f0.toFixed(2)}..${f1.toFixed(2)} across the patches`);
  // (from the bay's head 1.3 km off, the house at 0.74 of its albedo was the brightest thing on the shore, a pale pink-grey)
  assert.ok(fm < 0.5, `far: under the trees' shade (${fm.toFixed(2)} of the albedo on average)`);
  assert.ok(n1 - n0 < 0.12 && n0 > 0.85, `near: ${n0.toFixed(2)}..${n1.toFixed(2)}, a light touch`);
});

test('the granite\'s and the shakes\' own shading take the weathering, at their own sharpness; the turf takes its tussocks', () => {
  const src = LANDMARKS_WGSL('', false);
  // weathered stubbed to a mark: what each branch multiplies its albedo by, and the sharpness it hands over
  const seen = [], mark = 0.61, weathered = (p, along, sharp) => { seen.push(sharp); return mark; };
  const p = { x: 3, y: 2, z: 5 }, n = { x: 0.6, y: 0, z: 0.8 };
  // the granite (kind 8): its albedo's every factor after the stones and the mortar
  const S8 = wgslScope(src, '} else if (kind == 8u) {');
  const k8 = S8.every('A *= ', { weathered, p, n, sharp: 0.3 }, '} else if (kind == 7u) {');
  assert.equal(k8.reduce((a, b) => a * b, 1), mark, 'the granite weathered');
  assert.deepEqual(seen, [0.3], 'at the granite\'s own sharpness');
  // the shakes (kind 11): their courses' albedo (both tones 1 here) times the weathering
  const S11 = wgslScope(src, '} else if (kind == 11u) {'), one = { rgb: 1 };
  assert.equal(S11.expr('A = ', { weathered, p, v: { a: one, b: one }, tone: 0.5, line: 1, along: 2, sharp: 0.8 }), mark, 'the shakes weathered');
  assert.deepEqual(seen, [0.3, 0.8], 'at the shakes\' own sharpness');
  // the turf (kind 9): its tussocks and hollows, a factor round 1 from the noise, a metre or two across
  const tuss = (q, nz) => {
    let at = null;
    const k = wgslScope(src, '} else if (kind == 9u) {').every('A *= ', { q, mxNoise: (x) => { at = x; return nz; } }, '} else if (kind == 11u) {');
    return { k, at };
  };
  const lo = tuss(0, -0.6).k, hi = tuss(0, 0.6).k;
  assert.ok(lo.length === 1 && hi[0] - lo[0] > 0.3 && Math.abs((hi[0] + lo[0]) / 2 - 1) < 0.05, `the tussocks ${lo[0]?.toFixed(2)}..${hi[0]?.toFixed(2)} of the turf's tone`);
  const size = 1 / (tuss(1, 0).at - tuss(0, 0).at);
  assert.ok(size > 1 && size < 3, `tussocks ${size.toFixed(1)} m across`);
});

test('the cost: under 6,000 triangles on a desktop, a phone leaves the fine detail out (under 3,000)', () => {
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  const mine = (ps) => ps.filter((p) => p.who === 'house' || p.who === 'grounds');
  const full = tris(mine(landmarkParts(J))), lite = tris(mine(landmarkParts(J, { lite: true })));
  assert.ok(full > 2500 && full < 6000, `${full} triangles on a desktop`);
  assert.ok(lite < 3000 && lite < full * 0.6, `${lite} triangles on a phone`);
  assert.ok(landmarkParts(J, { lite: true }).every((p) => !p.fine), 'no fine part on a phone');
  const others = (p) => p.who !== 'house' && p.who !== 'grounds' && p.who !== 'launch';   // the glider's launch site: all fine (a phone flies no glider)
  assert.deepEqual(landmarkParts(J, { lite: true }).filter(others), J.parts.filter(others), 'the ruin and the waterfall the same');
  assert.ok(J.parts.some((p) => p.who === 'launch') && J.parts.filter((p) => p.who === 'launch').every((p) => p.fine), 'the launch site: fine, left out on a phone');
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
