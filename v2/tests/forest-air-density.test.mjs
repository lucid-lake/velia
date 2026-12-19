// Air mode's density under the eye: the cull thins by the crown's footprint on the screen as well as by the distance (forest/lod.js
// AIR_THIN, render/forest.js CULL_WGSL's kAir: the same rule, evaluated), so from above no tree a few pixels wide is thinned; on
// the boat the rule is the distance's alone. And the fill (forest/scatter.js AIR_FILL): the rules scatter again on a finer grid
// round the eye, young trees and shrubs, the same rules (never in the lake, the box or on snow), none where the cells are fine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOREST, REGIONS, keepAt, coverNear, AIR_THIN, AIR_CARDS, AIR_VIEW, AIR_FADE, airFadeStep, airViewK, airReach, inBox, createTilePicker, SOURCE } from '../forest/lod.js';
import { AIR_FILL, airFillRegion, airFillReach, airFillWindow, scatterSlot, RULES } from '../forest/scatter.js';
import { CULL_WGSL, CROWN_K, ABOVE, CARD_DRAW_WGSL, NEAR_DRAW_WGSL, ATLAS, SHAPES } from '../render/forest.js';
import { wgslStruct } from '../engine/uniforms.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { TERRAIN_DRAW_WGSL } from '../render/terrain.js';
import { makeSampler, loadTerrain } from '../../src/sim/terrain-data.js';
import { ground, TAHOE } from './helpers/ground.mjs';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { pickDay } from '../../src/sim/day.js';

const L = FOREST.desktop, FOCAL = 1382;   // 1,440 px tall at 55 deg (a laptop's canvas)
const crownPx = (r, d) => 2 * CROWN_K * r * FOCAL / d;
test('air mode: the cull keeps by the footprint (the WGSL\'s rule is the twin\'s); a crown AIR_THIN.px wide is never thinned', () => {
  for (const d of [2500, 3500, 4500]) for (const r of [1.5, 3, 5]) {
    const kAir = wgslScope(CULL_WGSL, 'fn decide(').lets(['kAir'], { r, d, U: { lod2: { y: FOCAL }, air: { y: AIR_THIN.px } } }).kAir;
    assert.ok(Math.abs(kAir - Math.min(1, (crownPx(r, d) / AIR_THIN.px) ** 2)) < 1e-9, `d ${d} r ${r}: ${kAir}`);
    const kDist = (L.thin / d) ** 2 * (d > L.fade ? 1 - (d - L.fade) / (L.far - L.fade) : 1), u = Math.min(0.999, Math.max(kAir, kDist) - 1e-3);
    if (d < L.fade) assert.ok(keepAt(d, u, L, false, { crownPx: crownPx(r, d) }) > 0, `d ${d} r ${r}: kept in the air`);
  }
  // a 5 m crown at 2.5 km: 7.5 px wide, thinned to (2000 / 2500)² = 64 % from the boat, every one kept from the air
  const n = 2000; let boat = 0, air = 0;
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; if (keepAt(2500, u, L)) boat++; if (keepAt(2500, u, L, false, { crownPx: crownPx(5, 2500) })) air++; }
  assert.ok(boat / n < 0.65 && air === n, `boat ${boat / n}, air ${air / n}`);
});

test('the fill shows round the eye, inside its window: a window move adds or drops no tree (the cull\'s fillE, evaluated)', () => {
  const R = REGIONS['south-lake'], scope = () => wgslScope(CULL_WGSL, 'fn decide(');
  // the cull's share of the fill kept for a tree at (x, z), the eye at e (the window w, its first tile, only bounds the trees there are), as the WGSL has it
  const share = (x, z, e, w) => {
    const { fillE } = scope().lets(['fillE'], { rec: { x, y: z }, U: { eye: { x: e[0], y: e[1], z: e[2] } } });
    const k = 1 - Math.min(1, Math.max(0, (fillE - (1 - AIR_FILL.fade)) / AIR_FILL.fade));
    return k * k * (3 - 2 * k);
  };
  // the eye flies 3 km east in 3 m steps over the forest scene; trees on a 16 m grid round it
  let w = null, moves = 0, worst = 0, outside = 0;
  for (let dx = 0; dx <= 3000; dx += 3) {
    const e = [13300 + dx, 900, 1707], was = w; w = airFillWindow(e, R, w);
    const moved = was && w !== was; if (moved) moves++;
    if (!moved && dx % 30) continue;   // (every tree at each move; the window's bound every 30 m)
    const x0 = R.x0 + w[0] * R.tile, z0 = R.z0 + w[1] * R.tile, ext = AIR_FILL.tiles * R.tile;
    for (let x = e[0] - 600; x <= e[0] + 600; x += 16) for (let z = e[2] - 600; z <= e[2] + 600; z += 64) {
      const k = share(x, z, e, w), inWin = x >= x0 && x < x0 + ext && z >= z0 && z < z0 + ext;
      if (k > 0 && !inWin) outside++;
      if (moved && inWin && x >= R.x0 + was[0] * R.tile && x < R.x0 + was[0] * R.tile + ext) worst = Math.max(worst, Math.abs(k - share(x, z, e, was)));
    }
  }
  assert.ok(moves >= 10, `the window moved ${moves} times`);
  assert.equal(outside, 0, 'a fill tree shown outside the window');
  assert.ok(worst < 1e-9, `a window move changed a tree's share by ${worst}`);
});

test('the fill\'s grid: twice the region\'s cells where they are coarse, young heights, none at Sand Harbor\'s fine cells', () => {
  const south = airFillRegion(REGIONS['south-lake']), bay = airFillRegion(REGIONS.bay);
  assert.ok(south.cell < REGIONS['south-lake'].cell / 1.9 && bay.cell < REGIONS.bay.cell / 1.9);
  for (const R of [south, bay]) assert.ok(R.n * R.n <= AIR_FILL.slots && R.h[0] + R.h[1] <= 12, `${R.n} cells a side, heights ${R.h}`);
  // no crown under 5 m and a fifth of the slots kept at most: from the air small young crowns read as a field of round dots
  for (const [R, of] of [[south, REGIONS['south-lake']], [bay, REGIONS.bay]]) assert.ok(R.h[0] >= 5 && R.keepK <= 0.2 * (of.keepK ?? 1) + 1e-9, `heights from ${R.h[0]} m, keep ${R.keepK}`);
  assert.equal(airFillRegion(REGIONS['sand-harbor']), null);
});

test('the fill\'s trees: the rules\' own guards (no lake, no box, no snow), smaller than the stand, a stand round the forest scene', async () => {
  const [D, G] = await Promise.all([loadTerrain('full'), ground('full')]);
  const Sm = makeSampler(D), tmp = new Float32Array(11);
  const ctx = { field: { height: (x, z) => G.height(x, z) }, cover: (x, z) => Array.from(Sm.cover(x, z, tmp)), S: pickDay(CURRENT_WATERS, 'highlight').season,
    treeline: CURRENT_WATERS.treeline, y0: TAHOE.y0 ?? 1897.89 };
  const R = airFillRegion(REGIONS['south-lake']);
  // the 256 m tile under the forest scene (living/airScene.js forest: 14826, 1707)
  const ti = Math.floor((14826 - R.x0) / R.tile), tj = Math.floor((1707 - R.z0) / R.tile);
  let valid = 0, tall = 0;
  for (let c = 0; c < R.n * R.n; c++) {
    const s = scatterSlot(ti * R.n + (c % R.n), tj * R.n + Math.floor(c / R.n), ctx, R);
    if (!s.valid) continue;
    valid++;
    assert.ok(ctx.field.height(s.x, s.z) >= RULES.minH && !inBox(s.x, s.z));
    if (!s.shrub && s.h > R.h[0] + R.h[1] + 0.5) tall++;
  }
  assert.ok(valid > 200, `the fill's trees in the scene's tile: ${valid}`);
  assert.equal(tall, 0, 'no fill tree taller than its young heights');
});

test('air mode: the cull lifts the keep share by the footprint only in the air, and the widening follows the lifted share (the GPU\'s own use of kAir)', () => {
  const env = { r: 5, d: 2500, U: { lod2: { y: FOCAL }, air: { y: AIR_THIN.px, x: 1 }, lod: { w: 1.5 } }, wmax: 1.5 };
  const kDist = (L.thin / 2500) ** 2;
  const lift = (air) => { const W = wgslScope(CULL_WGSL, 'fn decide('), { kAir } = W.lets(['kAir'], env);
    const k = W.expr('    k = ', { ...env, k: kDist, kAir, U: { ...env.U, air: { ...env.U.air, x: air } } });
    return { kAir, k, widen: W.expr('widen = ', { ...env, k, wmax: 1.5 }) }; };
  const on = lift(1), off = lift(0);
  assert.ok(on.kAir > kDist * 1.2, 'the footprint rule keeps more than the distance rule here');
  assert.equal(off.k, kDist, 'on the boat the keep share is the distance\'s');
  assert.equal(on.k, Math.max(kDist, on.kAir), 'in the air the larger share');
  assert.ok(on.widen < off.widen, `a lifted share widens less: ${on.widen} against ${off.widen}`);
});

test('the fill fades out over the outer share of its reach by its own hash (the cull\'s edge, evaluated), and it reaches past the cards\' air reach', () => {
  const R = REGIONS['south-lake'];
  assert.ok(airFillReach(R) >= AIR_CARDS.far, `the fill reaches ${airFillReach(R)} m from the eye`);
  const shown = (hv, fillE) => wgslScope(CULL_WGSL, 'fn decide(').expr('if (fill) { hard = hard && ', { hash01: () => hv, treeSeed: () => 1, rec: { x: 0, y: 0 }, fillE });
  for (const fillE of [0, 0.3, 0.6, 0.7, 0.8, 0.9, 0.99, 1]) for (const hv of [0.05, 0.3, 0.5, 0.8, 0.95]) {
    const k = Math.min(1, Math.max(0, (fillE - (1 - AIR_FILL.fade)) / AIR_FILL.fade));
    assert.equal(shown(hv, fillE), hv < 1 - k * k * (3 - 2 * k), `fillE ${fillE} hash ${hv}`);
  }
});

const CARD = () => wgslScope(CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256), '@vertex fn vs(');
test('from the air a tree seen from the side keeps the ground\'s reach and one seen from above the air\'s, by the angle to it alone', () => {
  const [s0, s1] = AIR_VIEW.sin;
  assert.equal(airViewK(0, 500), 0, 'level with the eye: the ground\'s reach');
  assert.equal(airViewK(s0 * 5000, 5000), 0); assert.equal(airViewK(s1 * 5000, 5000), 1);
  // a tree whose side still stands in the view stays a tree, unless the view is steep
  assert.ok(airViewK(0.3 * 400, 400, 25) < 0.05, 'a 25 m pine 400 m off, 17 deg under the eye'); assert.equal(airViewK(0.9 * 400, 400, 25), 1, 'the same seen from high above'); assert.equal(airViewK(300, 300), 1);
  for (let k = 0; k < 40; k++) assert.ok(airViewK(k + 1, 400) >= airViewK(k, 400), `the weight rises with the angle: ${k} m under`);
  for (const V of [FOREST.desktop, FOREST.phone]) {
    const g = airReach(V, 0);
    for (const k of ['thin', 'fade', 'far', 'shrubFar', 'wmax', 'cap']) assert.equal(g[k], V[k], `the boat's ${k}`);
    assert.equal(g.air, 0, 'the terrain draws no air canopy at weight 0');
    const a = airReach(V, 1);
    assert.ok(Math.abs(a.far - AIR_CARDS.far) < 1e-9 && Math.abs(a.fade - AIR_CARDS.fade) < 1e-9, `from high up the cards end at ${a.far} m`);
    assert.ok(a.thin <= a.fade && a.shrubFar <= a.far && a.air === 1);
    // between, the reach falls smoothly (the same share a metre: no step as the eye climbs) and never past the ground's
    let last = Infinity;
    for (let k = 0; k <= 1.0001; k += 0.05) { const r = airReach(V, Math.min(k, 1)); assert.ok(r.far <= last && r.far <= V.far && r.thin <= r.fade && r.fade <= r.far); last = r.far; }
  }
  // the cull keeps no card past the air reach, and the terrain's cover share under the cards ends there too
  const a = airReach(L, 1);
  assert.equal(keepAt(AIR_CARDS.far + 1, 0, a), 0); assert.ok(keepAt(AIR_CARDS.fade - 1, 0.5, a) > 0);
  assert.equal(coverNear(AIR_CARDS.far, a), 0); assert.equal(coverNear(AIR_CARDS.fade * 0.5, a), 1);
});

// the cull's reach for one tree (the WGSL evaluated): its foot at (x, y, z), the eye at e, flying; U.lod the ground's reach (the CPU's Lv)
const cullReach = (e, t, yard = false, V = FOREST.desktop) => {
  const G = airReach(V, 0, {}, true), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return wgslScope(CULL_WGSL, 'fn decide(').lets(['ka', 'fade0', 'far0', 'fade', 'far', 'thin'], {
    yard, rec: { x: t[0], z: t[1], y: t[2], xzy: t }, p: 0, h: 10,
    airViewK, distance: (a, b) => dist(a, b), U: { eye: { x: e[0], y: e[1], z: e[2], xyz: e }, air: { x: 1, w: V.far }, fade: { w: V.fade }, lod: { x: G.thin, y: G.fade, z: G.far, w: G.wmax } },
  });
};

test('a glider descending over the bay never turns the far forest on at once: each tree\'s reach moves only with the angle to it (the cull, evaluated)', () => {
  // the eye comes down from 160 to 20 m over the lake toward a wooded wall; trees from 300 m to 5 km off, their feet 2 to 600 m up.
  // An eye-height reach (main) dropped every tree past 240 m above 80 m and drew them all again under 25 m: thousands of trees
  // switched in the same 2 s of a descent. Now a tree seen from the side keeps the ground's reach and one seen from above the air's
  const trees = [];
  for (let d = 300; d <= 5000; d += 47) for (const y of [2, 40, 120, 300, 600]) trees.push([d, y, 0]);
  const kept = (eyeY, t) => { const r = cullReach([0, eyeY, 0], t); return Math.hypot(t[0], t[1] - eyeY) < r.far; };
  let worstFlips = 0, total = 0;
  let prev = trees.map((t) => kept(160, t));
  for (let y = 159; y >= 20; y--) {
    const now = trees.map((t) => kept(y, t)), flips = now.filter((v, i) => v !== prev[i]).length;
    worstFlips = Math.max(worstFlips, flips); total += flips; prev = now;
  }
  assert.ok(worstFlips <= trees.length * 0.02, `${worstFlips} of ${trees.length} trees switched in one metre of descent`);
  // a wall seen from the side keeps the ground's reach at any height of the glide; the lake shore under a high eye is the photo
  for (const y of [25, 50, 80, 160]) {
    const r = cullReach([0, y, 0], [2000, 150, 0]);
    assert.equal(r.ka, 0); assert.equal(r.far, FOREST.desktop.far, `the wall 2 km off from ${y} m`);
  }
  const under = cullReach([0, 400, 0], [600, 2, 0]);
  assert.equal(under.ka, 1); assert.ok(Math.abs(under.far - AIR_CARDS.far) < 1e-6, 'the shore 600 m off, 400 m under the eye: the air reach');
  // the yard trees keep the ground's at any angle
  assert.equal(cullReach([0, 400, 0], [600, 2, 0], true).ka, 0);
});

test('the terrain\'s floor and canopy read the cull\'s weight at each point (airAt, evaluated against airViewK)', () => {
  const src = TERRAIN_DRAW_WGSL(''), T = () => wgslScope(src, 'fn airAt(');
  for (const [cy, px, py] of [[80, 500, 0], [80, 2000, 150], [400, 600, 2], [30, 300, 10], [160, 900, 60]]) {
    const p = [px, py, 0], d = Math.hypot(px, cy - py);
    const env = { TU: { forest: { w: 2 } }, F: { cam: { y: cy, xyz: [0, cy, 0] } }, p: { y: py, xyz: p }, distance: () => d }, S = T();
    S.lets(['d', 'sn', 'side'], env); const k = S.expr('return ', env);
    assert.ok(Math.abs(k - airViewK(cy - py, d)) < 1e-6, `eye ${cy} m, point ${px} m off ${py} m up: terrain ${k}, cull ${airViewK(cy - py, d)}`);
  }
});

test('from the air a cabin keeps its yard trees past the cards: the picker takes its cell to the ground\'s reach, the cull fades it there', () => {
  // an eye 400 m up; a yard cell and a fill cell 1 km off (past the air reach, inside the ground's)
  const air = airReach(L, 1), yard = { x0: 1000, z0: -10, x1: 1020, z1: 10, first: 7, count: 3 }, fill = { ...yard, first: 70, fill: true };
  const P = createTilePicker({ L: air, yardL: L, ground: (x0, z0, x1, z1, out) => { out[0] = 0; out[1] = 30; }, boxInFrustum: () => true });
  P.src.yard = [yard]; P.src.fill = [fill];
  const n = P.pick([0, 400, 0], new Float64Array(20));
  const srcs = Array.from({ length: n }, (_, i) => [P.out[4 * i], P.out[4 * i + 2]]);
  assert.deepEqual(srcs, [[7, SOURCE.yard]], 'the yard cell alone, as a yard\'s');
  // the cull: a yard tree's fade and far are the ground's (U.fade.w, U.air.w), every other tree's the air reach's (U.lod)
  const reach = (yard) => wgslScope(CULL_WGSL, 'fn decide(').lets(['ka', 'fade0', 'far0', 'fade', 'far', 'thin'], { yard, airViewK, distance: () => 1, rec: {}, p: 0, U: { eye: {}, lod: { x: air.thin, y: air.fade, z: air.far, w: 1.5 }, fade: { w: L.fade }, air: { x: 0, w: L.far } } });
  assert.deepEqual([reach(true).fade, reach(true).far], [L.fade, L.far]);
  assert.deepEqual([reach(false).fade, reach(false).far], [air.fade, air.far]);
});

test('air mode: the near meshes and the cards take one olive grade from above, the same share from the side', () => {
  const NEAR = () => wgslScope(NEAR_DRAW_WGSL(wgslStruct(), 4, SHAPES.map(() => ({ i0: 0, ni: 3 }))), '@vertex fn vs(');
  const near = (air, down) => NEAR().lets(['grade'], { U: { air: { x: air, z: down } } }).grade;
  const card = (air, we, fe0) => CARD().lets(['topW'], { U: { air: { x: air } }, we, fe0, NE: ATLAS.el.length }).topW;
  assert.equal(near(0, 1), 0, 'on the boat no grade');
  assert.equal(near(1, 0), ABOVE.side, 'in the air from the side the grade keeps its side share');
  assert.equal(near(1, 1), 1, 'looking straight down, the whole grade');
  assert.equal(card(1, 1, ATLAS.el.length - 1), 1, 'a card on the top tile takes the whole grade');
  assert.equal(card(1, 0.3, 0), ABOVE.side, 'a card from the side takes the side share, as the near mesh');
  assert.equal(card(0, 1, ATLAS.el.length - 1), 0);
});

test('air mode: the needles\' light lifted under a low sun, none on the boat or under a high sun', () => {
  const low = (air, sunY) => wgslScope(CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256), 'fn airLow(').expr('return ', { air, sunY });
  assert.equal(low(0, 0.1), 0);
  assert.equal(low(1, 0.9), 0);
  assert.equal(low(1, ABOVE.liftSun[0]), 1);
  assert.ok(low(1, 0.2) > 0 && low(1, 0.2) < low(1, 0.1));
  // the sun's lift stays under the sky's: a lit side warm, never lime
  assert.ok(ABOVE.lift.sun < ABOVE.lift.sky && ABOVE.lift.sun <= 1);
});

test('in flight a tree the eye hands over fades over AIR_FADE.s, never at once, and an edge the eye keeps crossing never flickers', () => {
  const dt = 1 / 60;
  // the rule's share at the tree sweeps from keep to drop and back as the eye moves: the tree's share never steps more than a
  // frame's share of AIR_FADE.s, and it takes about AIR_FADE.s to go
  let st = airFadeStep(null, 0.5, 0.9, true, dt), worst = 0, frames = 0;
  for (let i = 0; i < 1300; i++) {
    const kk = 0.5 + 0.4 * Math.cos(i / 200);
    const nx = airFadeStep(st, 0.5, kk, true, dt);
    worst = Math.max(worst, Math.abs(nx.share - st.share)); if (nx.share > 0 && nx.share < 1) frames++;
    st = nx;
  }
  assert.ok(worst <= dt / AIR_FADE.s + 1e-9, `a frame stepped the share by ${worst}`);
  assert.ok(frames >= 1.8 * AIR_FADE.s * 60, `${frames} frames between whole and gone over a fade out and in`);
  // the rule's share wobbling round the tree's hash inside the margin: the target holds
  st = { share: 1, target: 1 };
  for (let i = 0; i < 300; i++) { st = airFadeStep(st, 0.5, 0.5 + 0.9 * AIR_FADE.margin * Math.sin(i), true, dt); assert.equal(st.target, 1); }
  // a capture (dt 0) and a tree new to the cull take the rule at once
  assert.deepEqual(airFadeStep({ share: 1, target: 1 }, 0.5, 0.1, true, 0), { share: 0, target: 0 });
  assert.equal(airFadeStep(null, 0.2, 0.9, true, dt).share, 1, 'a tree new to the cull (its tile at the view\'s edge) takes its target');
});

test('the cull steps each tree\'s fade by the same rule (decide, evaluated against airFadeStep)', () => {
  const W = () => wgslScope(CULL_WGSL, 'fn decide(');
  // the count pass's new share for a known tree one frame on: the WGSL's clamp step against the JS twin's
  for (const [s0, tgt] of [[0, 1], [0.5, 0], [1, 1], [0.98, 1], [0.01, 0]]) {
    const step = 1 / 60 / 0.4;   // U.fade.x: a frame's dt over NEAR_FADE_S
    const v = W().expr('let st = ', { U: { fade: { x: step } } });
    const js = airFadeStep({ share: s0, target: tgt }, tgt ? 0 : 1, 0.5, true, 1 / 60).share;
    const wg = Math.min(1, Math.max(0, s0 + Math.min(v, Math.max(-v, tgt - s0))));
    assert.ok(Math.abs(wg - js) < 1e-9, `from ${s0} toward ${tgt}: WGSL ${wg}, JS ${js}`);
  }
});

test('a nearby pine retains a silhouette crossing the slope before yielding to the overhead image', () => {
  const reach = sine => airReach(FOREST.desktop, airViewK(sine * 700, 700, 22)).far;
  assert.ok(reach(0.55) > 700);
  assert.ok(reach(0.76) < 700);
  assert.equal(airViewK(640, 700, 22), 1);
});
