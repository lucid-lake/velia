// Air mode's density under the eye: the cull thins by the crown's footprint on the screen as well as by the distance (forest/lod.js
// AIR_THIN, render/forest.js CULL_WGSL's kAir: the same rule, evaluated), so from above no tree a few pixels wide is thinned; on
// the boat the rule is the distance's alone. And the fill (forest/scatter.js AIR_FILL): the rules scatter again on a finer grid
// round the eye, young trees and shrubs, the same rules (never in the lake, the box or on snow), none where the cells are fine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOREST, REGIONS, keepAt, coverNear, AIR_THIN, AIR_CARDS, airCardsK, airReach, inBox, createTilePicker, SOURCE } from '../forest/lod.js';
import { AIR_FILL, airFillRegion, airFillReach, airFillWindow, scatterSlot, RULES } from '../forest/scatter.js';
import { CULL_WGSL, CROWN_K, ABOVE, CARD_DRAW_WGSL, NEAR_DRAW_WGSL, ATLAS, SHAPES } from '../render/forest.js';
import { wgslStruct } from '../engine/uniforms.js';
import { wgslScope } from './helpers/wgslEval.mjs';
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
  const shown = (hv, fillE) => wgslScope(CULL_WGSL, 'fn decide(').expr('if (fill) { keep = keep && ', { hash01: () => hv, treeSeed: () => 1, rec: { x: 0, y: 0 }, fillE });
  for (const fillE of [0, 0.3, 0.6, 0.7, 0.8, 0.9, 0.99, 1]) for (const hv of [0.05, 0.3, 0.5, 0.8, 0.95]) {
    const k = Math.min(1, Math.max(0, (fillE - (1 - AIR_FILL.fade)) / AIR_FILL.fade));
    assert.equal(shown(hv, fillE), hv < 1 - k * k * (3 - 2 * k), `fillE ${fillE} hash ${hv}`);
  }
});

const CARD = () => wgslScope(CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256), '@vertex fn vs(');
test('from the air the cards end near the eye and the canopy surface takes the rest; on the boat and in a low glide the ground\'s reach', () => {
  const [h0, h1] = AIR_CARDS.h;
  assert.equal(airCardsK(0), 0); assert.equal(airCardsK(h0), 0, 'a low glide along a shore keeps the ground\'s reach');
  assert.equal(airCardsK(h1), 1); assert.equal(airCardsK(800), 1);
  for (let a = h0; a < h1; a += 5) assert.ok(airCardsK(a + 5) >= airCardsK(a), `the weight rises with the eye: ${a} m`);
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

test('from the air a cabin keeps its yard trees past the cards: the picker takes its cell to the ground\'s reach, the cull fades it there', () => {
  // an eye 400 m up; a yard cell and a fill cell 1 km off (past the air reach, inside the ground's)
  const air = airReach(L, 1), yard = { x0: 1000, z0: -10, x1: 1020, z1: 10, first: 7, count: 3 }, fill = { ...yard, first: 70, fill: true };
  const P = createTilePicker({ L: air, yardL: L, ground: (x0, z0, x1, z1, out) => { out[0] = 0; out[1] = 30; }, boxInFrustum: () => true });
  P.src.yard = [yard]; P.src.fill = [fill];
  const n = P.pick([0, 400, 0], new Float64Array(20));
  const srcs = Array.from({ length: n }, (_, i) => [P.out[4 * i], P.out[4 * i + 2]]);
  assert.deepEqual(srcs, [[7, SOURCE.yard]], 'the yard cell alone, as a yard\'s');
  // the cull: a yard tree's fade and far are the ground's (U.fade.w, U.air.w), every other tree's the air reach's (U.lod)
  const reach = (yard) => wgslScope(CULL_WGSL, 'fn decide(').lets(['thin', 'fade', 'far'], { yard, U: { lod: { x: air.thin, y: air.fade, z: air.far, w: 1.5 }, fade: { w: L.fade }, air: { w: L.far } } });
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
