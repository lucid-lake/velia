// The ez-tree port (v2/forest/eztree/): the seeded RNG, the quaternion and Euler maths, the skeleton grower, the mesher
// into v2's tree vertex, and the Jeffrey pine's preset. No renderer reads it yet: these check the trees as data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../forest/eztree/rng.js';
import { quatAxisAngle, quatMul, rotate, quatFromEuler, eulerFromQuat, slerp } from '../forest/eztree/math.js';
import { growSkeleton, tableAt, SEC, BR, LEAF } from '../forest/eztree/skeleton.js';
import { meshSkeleton, DETAIL, TRI_CAP } from '../forest/eztree/mesh.js';
import { JEFFREY } from '../forest/eztree/presets.js';
import { FL, KIND, buildTree } from '../forest/trees.js';
import { SHAPES } from '../render/forest.js';

const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
const closeV = (a, b, eps, msg) => a.forEach((x, i) => close(x, b[i], eps, `${msg}[${i}]`));
const SK = growSkeleton(JEFFREY);
const CARD = meshSkeleton(SK, DETAIL.card), LOD0 = meshSkeleton(SK, DETAIL.lod0);

test('the RNG is ez-tree\'s multiply-with-carry: its first draws for seeds 907 and 0, in [min, max)', () => {
  const a = rng(907), b = rng(0);
  assert.deepEqual([a(), a(), a()], [0.09162863227538764, 0.09233139362186193, 0.4339308284688741]);
  assert.deepEqual([b(), b(), b()], [0.7322976540308446, 0.05806277762167156, 0.8218648040201515]);
  const c = rng(5);
  for (let i = 0; i < 2000; i++) { const x = c(0.5, -0.5); assert.ok(x >= -0.5 && x < 0.5, `${x}`); }
});

test('Euler XYZ and quaternions: three.js\'s conventions (R = Rx · Ry · Rz), round trips, products and slerp', () => {
  // one axis: the same as an axis-angle turn
  closeV(quatFromEuler([0.7, 0, 0]), quatAxisAngle(1, 0, 0, 0.7), 1e-12, 'x');
  closeV(quatFromEuler([0, 0, -1.1]), quatAxisAngle(0, 0, 1, -1.1), 1e-12, 'z');
  // XYZ: the z turn first, then y, then x
  const e = [0.4, -0.9, 1.3], v = [0.2, -1.5, 0.7];
  const step = rotate(quatAxisAngle(1, 0, 0, e[0]), rotate(quatAxisAngle(0, 1, 0, e[1]), rotate(quatAxisAngle(0, 0, 1, e[2]), v)));
  closeV(rotate(quatFromEuler(e), v), step, 1e-12, 'Rx Ry Rz');
  // the product applies its right factor first
  const a = quatAxisAngle(0, 1, 0, 0.8), b = quatAxisAngle(1, 0, 0, -0.3);
  closeV(rotate(quatMul(a, b), v), rotate(a, rotate(b, v)), 1e-12, 'a · b');
  // a round trip through Euler angles keeps the angles (y inside ±π/2) and, at the pole, the rotation
  for (let x = -3; x <= 3; x += 0.75) for (let y = -1.5; y <= 1.5; y += 0.5) for (let z = -3; z <= 3; z += 0.75) closeV(eulerFromQuat(quatFromEuler([x, y, z])), [x, y, z], 1e-9, `(${x}, ${y}, ${z})`);
  const pole = quatFromEuler([0.3, Math.PI / 2, 0.5]);
  closeV(rotate(quatFromEuler(eulerFromQuat(pole)), v), rotate(pole, v), 1e-6, 'at the pole');
  // slerp: its ends, the half angle, the shorter arc for a sign-flipped end
  const p = quatAxisAngle(0, 0, 1, 0.2), q = quatAxisAngle(0, 0, 1, 1.4);
  closeV(slerp(p, q, 0), p, 1e-12, 't 0'); closeV(slerp(p, q, 1), q, 1e-12, 't 1');
  closeV(slerp(p, q, 0.5), quatAxisAngle(0, 0, 1, 0.8), 1e-12, 'half');
  closeV(rotate(slerp(p, q.map((c) => -c), 0.25), v), rotate(quatAxisAngle(0, 0, 1, 0.5), v), 1e-12, 'shorter arc');
});

test('determinism: a seed grows the same skeleton and meshes byte for byte; another seed grows another tree', () => {
  const again = growSkeleton(JEFFREY);
  for (const k of ['sec', 'br', 'leaf']) assert.deepEqual(Buffer.from(again[k].buffer), Buffer.from(SK[k].buffer), k);
  for (const [d, m] of [['card', CARD], ['lod0', LOD0]]) {
    const m2 = meshSkeleton(again, DETAIL[d]);
    assert.deepEqual(Buffer.from(m2.V.buffer), Buffer.from(m.V.buffer), `${d} V`);
    assert.deepEqual(Buffer.from(m2.I.buffer), Buffer.from(m.I.buffer), `${d} I`);
  }
  const other = growSkeleton(JEFFREY, JEFFREY.seed + 1);
  assert.notDeepEqual(Buffer.from(other.sec.buffer), Buffer.from(SK.sec.buffer));
});

// every branch's two ends: the centres of its first and last rings (a ring: consecutive bark vertices at one distance
// along their branch, tx.y; a branch starts where that distance is 0), in metres
function ends(m, H) {
  const at = (k, f) => m.V[k * FL + f], rings = [];
  for (let k = 0; k < m.nv && at(k, 6) === KIND.bark;) {
    let n = 1; while (k + n < m.nv && at(k + n, 6) === KIND.bark && at(k + n, 11) === at(k, 11)) n++;
    // (the ring's centre: the mean of its vertices but the last, which repeats the first at the seam)
    const c = [0, 1, 2].map((a) => { let s = 0; for (let j = 0; j < n - 1; j++) s += at(k + j, a); return s / (n - 1) * H; });
    rings.push({ first: at(k, 11) === 0, c });
    k += n;
  }
  return rings.filter((r, i) => r.first || i === rings.length - 1 || rings[i + 1].first).map((r) => r.c);
}
// each tuft's centre (the mean of its first sheet's corners: tufts are five sheets of four corners, after the bark), in mm
function tuftCentres(m, H) {
  let f = 0; while (m.V[f * FL + 6] !== KIND.tuft) f++;
  const out = [];
  for (let k = f; k < m.nv; k += 20) out.push([0, 1, 2].map((a) => { let s = 0; for (let j = 0; j < 4; j++) s += m.V[(k + j) * FL + a]; return Math.round(s / 4 * H * 1000); }).join(','));
  return out;
}

test('LOD strides keep the skeleton: the cards\' tree has the near tree\'s tips and every 2nd tuft, and meshing changes nothing', () => {
  const before = Float64Array.from(SK.sec);
  meshSkeleton(SK, DETAIL.lod0);
  const card2 = meshSkeleton(SK, DETAIL.card);
  assert.deepEqual(Buffer.from(SK.sec.buffer), Buffer.from(before.buffer), 'the mesher leaves the skeleton as it was');
  assert.deepEqual(Buffer.from(card2.V.buffer), Buffer.from(CARD.V.buffer), 'a mesh after another is the same mesh');
  // every branch starts and ends at the same points in both meshes (to float32), with odd section counts too (a
  // stride that does not land on the last ring)
  for (const sk of [SK, growSkeleton({ ...JEFFREY, sections: [21, 11, 5, 3] })]) {
    const ec = ends(meshSkeleton(sk, DETAIL.card), sk.H), el = ends(meshSkeleton(sk, DETAIL.lod0), sk.H);
    assert.equal(el.length, 2 * sk.br.length / BR, 'two ends a branch');
    ec.forEach((c, i) => closeV(c, el[i], 2e-5, `branch end ${i}`));
  }
  const H = SK.H;
  const cc = tuftCentres(CARD, H), cl = tuftCentres(LOD0, H);
  assert.equal(cl.length, SK.leaf.length / LEAF);
  assert.deepEqual(cc, cl.filter((_, i) => i % DETAIL.card.leafStride === 0), 'the cards keep every 2nd tuft, in place');
  assert.ok(CARD.ni < LOD0.ni * 0.6, `the cards' tree is lighter: ${CARD.ni / 3} vs ${LOD0.ni / 3} triangles`);
});

// the skeleton's level-1 limbs: base height (m), base angle from the trunk's own axis there (degrees), azimuth, tip height
function limbs(sk) {
  const out = [], tn = sk.br[1], up = (o) => rotate([sk.sec[o + 3], sk.sec[o + 4], sk.sec[o + 5], sk.sec[o + 6]], [0, 1, 0]);
  for (let j = 0; j < sk.br.length; j += BR) {
    if (sk.br[j + 3] !== 1) continue;
    const s = sk.br[j] * SEC, e = (sk.br[j] + sk.br[j + 1] - 1) * SEC, y = sk.sec[s + 1], u = up(s);
    let k = 0; while (k < tn - 2 && sk.sec[(k + 1) * SEC + 1] <= y) k++;
    const tu = up(k * SEC), c = u[0] * tu[0] + u[1] * tu[1] + u[2] * tu[2];
    out.push({ y, angle: Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI, az: Math.atan2(u[2], u[0]), tipY: sk.sec[e + 1] });
  }
  return out;
}
// the crown's radius by height (bins of 5 % of H): the widest leaf in each
function profile(sk) {
  const r = new Array(20).fill(0);
  for (let i = 0; i < sk.leaf.length; i += LEAF) { const k = Math.min(19, Math.floor(sk.leaf[i + 1] / sk.H * 20)); r[k] = Math.max(r[k], Math.hypot(sk.leaf[i], sk.leaf[i + 2])); }
  return r;
}
// the crown's shape: where its widest bin sits between the crown's base and top (0..1: a cone's is 0), and the mean
// radius over the top 30 % of the crown over the widest (a cone's about 0.15, a column's about 1, a dome's between)
function crownShape(sk) {
  const r = profile(sk), w = r.indexOf(Math.max(...r)), b = r.findIndex((x) => x > 0), t = r.findLastIndex((x) => x > 0);
  const upper = r.slice(Math.round(t - 0.3 * (t - b)), t + 1);
  return { widest: (w - b) / (t - b), top: upper.reduce((s, x) => s + x, 0) / upper.length / r[w] };
}

test('the Jeffrey pine measures as its preset: 32 m, crown radius 0.18 H, clear to 0.40 H, 30-45 limbs at 105° → 60°, a rounded top', () => {
  const P = JEFFREY, H = P.H;
  const top = LOD0.top * H;
  assert.ok(top > 0.95 * H && LOD0.top <= 1, `height ${top.toFixed(2)} m of ${H}`);
  let reach = 0; for (let i = 0; i < SK.leaf.length; i += LEAF) reach = Math.max(reach, Math.hypot(SK.leaf[i], SK.leaf[i + 2]) + SK.leaf[i + 7]);
  close(reach / H, 0.18, 0.18 * 0.15, 'crown radius over height (FVS: 11.3 m across at 36 in)');
  const L = limbs(SK);
  assert.ok(L.length >= 30 && L.length <= 45, `${L.length} limbs`);
  const low = Math.min(...L.map((l) => l.y)) / H;
  close(low, P.start[1], 0.05, 'the lowest limb over H (the clear bole)');
  let lowest = Infinity; for (let i = 0; i < SK.leaf.length; i += LEAF) lowest = Math.min(lowest, SK.leaf[i + 1] / H);
  assert.ok(lowest > 0.3, `the lowest tuft at ${lowest.toFixed(3)} H: a clear stem under the crown`);
  // the limbs' angle from the trunk: from 105° (drooping past the horizontal) at the crown's base to 60° at the top
  const [a0, a1] = P.angle[1];
  for (const l of L) {
    const t = (l.y + P.sink * H) / P.length[0];
    close(l.angle, a0 + (a1 - a0) * (t - P.start[1]) / (1 - P.start[1]), 1.5, `the limb at ${l.y.toFixed(1)} m`);
  }
  // the limbs go round the stem: every eighth of the circle has at least one
  const oct = new Set(L.map((l) => Math.floor(((l.az + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4))));
  assert.equal(oct.size, 8, 'limbs on every side');
  // a rounded top: the upper crown stands well outside the cone, and does only because of the shape table
  const round = crownShape(SK), cone = crownShape(growSkeleton({ ...P, shape: undefined }));
  assert.ok(round.widest > 0.35 && round.widest < 0.8, `widest at ${round.widest.toFixed(2)} of the crown`);
  assert.ok(round.top > 0.4 && round.top < 0.85, `the top 30 % of the crown at ${round.top.toFixed(2)} of the widest: a dome`);
  assert.ok(cone.widest < 0.2, `ez-tree's evergreen rule without the table: widest at ${cone.widest.toFixed(2)}, its base`);
});

test('the top limbs rise: the force reads no wood thinner than rMin, so 1/r does not fold the crown\'s thin top limbs down', () => {
  const rising = (sk) => { const L = limbs(sk).sort((a, b) => a.y - b.y).slice(-6); return L.filter((l) => l.tipY > l.y).length; };
  assert.ok(rising(SK) >= 5, `${rising(SK)} of the top 6 limbs end above their base`);
  assert.ok(rising(growSkeleton({ ...JEFFREY, rMin: 0 })) <= 2, 'without the floor they fold down');
});

test('vertex format: v2\'s 14 floats, bark and tufts only, unit normals, ao and open in 0..1, inside the Jeffrey card\'s frame', () => {
  const frame = SHAPES.find((s) => s.id === 'jeffrey');
  for (const [d, m] of [['card', CARD], ['lod0', LOD0]]) {
    assert.equal(m.V.length, m.nv * FL, d);
    assert.ok(m.I instanceof Uint32Array && m.I.length % 3 === 0 && m.I.every((i) => i < m.nv), `${d}: indices`);
    for (let k = 0; k < m.nv; k++) {
      const o = k * FL, kind = m.V[o + 6];
      assert.ok(kind === KIND.bark || kind === KIND.tuft, `${d}: kind ${kind}`);
      for (let f = 0; f < FL; f++) assert.ok(Number.isFinite(m.V[o + f]), `${d}: vertex ${k} field ${f}`);
      close(Math.hypot(m.V[o + 3], m.V[o + 4], m.V[o + 5]), 1, 1e-3, `${d}: normal ${k}`);
      assert.ok(m.V[o + 7] >= 0 && m.V[o + 7] <= 1 && m.V[o + 8] >= 0 && m.V[o + 8] <= 1, `${d}: ao, open ${m.V[o + 7]}, ${m.V[o + 8]}`);
      if (kind === KIND.tuft) assert.ok(m.V[o + 12] > 0 && Math.hypot(m.V[o + 10], m.V[o + 11]) <= m.V[o + 12] * Math.SQRT2 + 1e-5, `${d}: a tuft's sheet spans its rim`);
    }
    assert.ok(m.top <= 1 && m.bottom >= -0.06, `${d}: ${m.bottom.toFixed(3)}..${m.top.toFixed(3)}`);
    assert.ok(m.reach <= frame.R, `${d}: reach ${m.reach.toFixed(3)} within R ${frame.R}`);
    assert.equal(m.boughs, limbs(SK).length);
  }
});

test('triangle caps: the cards\' tree and the near tree under theirs, and no more tufts near than today\'s Jeffrey pine', () => {
  assert.ok(CARD.ni / 3 <= TRI_CAP.card, `card ${CARD.ni / 3}`);
  assert.ok(LOD0.ni / 3 <= TRI_CAP.lod0, `lod0 ${LOD0.ni / 3}`);
  const tuftTris = (m) => { let n = 0; for (let t = 0; t < m.ni; t += 3) if (m.V[m.I[t] * FL + 6] === KIND.tuft) n++; return n; };
  const layer = SHAPES.findIndex((s) => s.id === 'jeffrey'), old = buildTree(layer, SHAPES[layer], true);
  assert.ok(tuftTris(LOD0) <= tuftTris(old), `${tuftTris(LOD0)} tuft triangles against ${tuftTris(old)}`);
});

test('a deciduous tree: each branch goes on from its parent\'s tip, and a level\'s length is shared over the levels', () => {
  const P = {
    ...JEFFREY, type: 'deciduous', levels: 3, taper: [0.7, 0.7, 0.7, 0.7], length: [8, 4, 2, 1], children: [3, 2, 2],
    shape: undefined, gnarliness: [0, 0, 0, 0], force: { direction: [0, 1, 0], strength: 0 },
  };
  const sk = growSkeleton(P);
  // the trunk: straight up, its length over (levels − 1) sections' worth: ez-tree's intent ('Deciduous' never matched)
  const t0 = sk.br[0], tn = sk.br[1];
  close(sk.sec[(t0 + tn - 1) * SEC + 1] - sk.sec[t0 * SEC + 1], P.length[0] / (P.levels - 1), 1e-9, 'trunk length');
  // a level-1 branch starts at the trunk's tip with the trunk's sections and segments
  const tip = [0, 1, 2].map((a) => sk.sec[(t0 + tn - 1) * SEC + a]);
  let found = false;
  for (let j = BR; j < sk.br.length; j += BR) {
    const s = sk.br[j] * SEC;
    if (sk.br[j + 3] === 1 && [0, 1, 2].every((a) => Math.abs(sk.sec[s + a] - tip[a]) < 1e-9)) { found = true; assert.equal(sk.br[j + 1], tn); assert.equal(sk.br[j + 2], sk.br[2]); }
  }
  assert.ok(found, 'a terminal branch on the trunk\'s tip');
  // the last level ends in a leaf at its tip, and its own leaves along it
  let last = 0; for (let j = 0; j < sk.br.length; j += BR) if (sk.br[j + 3] === P.levels) last++;
  assert.equal(sk.leaf.length / LEAF, last * (P.leaves.count + 1));
});

test('tableAt: linear between its points, flat past its ends', () => {
  const t = [[0.4, 1], [0.6, 3], [1, 0]];
  assert.equal(tableAt(t, 0), 1); assert.equal(tableAt(t, 0.5), 2); close(tableAt(t, 0.8), 1.5, 1e-12, "0.8"); assert.equal(tableAt(t, 2), 0);
});
