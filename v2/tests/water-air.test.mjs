// The lake from above (v2/render/waterAir.js): nothing at a boat's eye, all of it from 160 m; the wind's lanes lie along the local
// wind at any heading and turn with it; the field rides the lanes' drift; the roughness swings between glassy slicks and rough water
// but stays calm (no more than about 4 times over) while its mean holds; the lanes fade toward a grazing view; the body is Tahoe's
// cobalt from above, lightest over the drop-off. The look on the GPU: v2/tests/pages/waterAir.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR_WATER, AIR_WATER_WGSL, airEyeK, airField, airRough, airSheen, airTint, airBedTint, airColumn, airToneOf, airGustSoft } from '../render/waterAir.js';
import { gustWeight, gustAirWeight } from '../render/windWater.js';
import { WATER_DRAW_WGSL } from '../render/water.js';
import { wgslStruct } from '../engine/uniforms.js';
import { lintWgsl } from '../engine/wgsl-lint.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const DEG = Math.PI / 180;

test('the eye gate: nothing at a boat\'s or a chase camera\'s eye (under 40 m), all of it from 160 m', () => {
  for (const h of [0, 2, 3.2, 12, 25, 40]) assert.equal(airEyeK(h), 0, `${h} m`);
  assert.ok(airEyeK(100) > 0.3 && airEyeK(100) < 0.7);
  for (const h of [160, 300, 800, 1500]) assert.equal(airEyeK(h), 1, `${h} m`);
});

// the field's long axis over a 6 km square: the structure tensor of its gradient (central differences at 10 m, a seventeenth of a lane's
// width); the weak direction of the gradient is the lanes' direction (the patches, round, add no direction)
function axisDeg(travelRad) {
  let xx = 0, zz = 0, xz = 0;
  const e = 10, f = (x, z) => airField(x, z, travelRad);
  for (let i = 0; i < 120; i++) for (let j = 0; j < 120; j++) {
    const x = -5000 + i * 50, z = -9000 + j * 50;
    const gx = (f(x + e, z) - f(x - e, z)) / (2 * e), gz = (f(x, z + e) - f(x, z - e)) / (2 * e);
    xx += gx * gx; zz += gz * gz; xz += gx * gz;
  }
  const strong = 0.5 * Math.atan2(2 * xz, xx - zz);   // the gradient's strong direction; the lanes lie across it
  return (((strong + Math.PI / 2) / DEG) % 180 + 180) % 180;
}
const axisErr = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

test('the lanes lie along the local wind at any heading, and turn with it', () => {
  for (const deg of [0, 37, 90, 143]) {
    const ax = axisDeg(deg * DEG);
    assert.ok(axisErr(ax, deg) < 8, `wind travelling ${deg}°: the lanes at ${ax.toFixed(1)}°`);
  }
  const a = axisDeg(20 * DEG), b = axisDeg(110 * DEG);
  assert.ok(Math.abs(axisErr(a, b) - 90) < 10, `a 90° turn turns the lanes by ${axisErr(a, b).toFixed(1)}°`);
});

test('the field rides the lanes\' drift (the frame\'s integral of 3 % of the wind): a drifted point carries its value', () => {
  for (const [x, z, d] of [[100, -2000, [40, 0]], [-2500, -9000, [12.5, -30]], [3000, -4000, [-250, 90]]]) {
    assert.ok(Math.abs(airField(x + d[0], z + d[1], 0.4, d) - airField(x, z, 0.4, [0, 0])) < 1e-9);
  }
});

test('the roughness swings between glassy slicks and rough water, calmly (the 10th to the 90th percentile 1.6 to 4 times over), and its mean holds', () => {
  const r = [], lg = [];
  for (let i = 0; i < 80; i++) for (let j = 0; j < 80; j++) { const m = airRough(airField(-4000 + i * 50, -9000 + j * 50, 1.1)); r.push(m); lg.push(Math.log2(m)); }
  r.sort((a, b) => a - b);
  const p10 = r[Math.floor(0.1 * r.length)], p90 = r[Math.floor(0.9 * r.length)], mean = lg.reduce((a, b) => a + b, 0) / lg.length;
  assert.ok(p90 / p10 > 1.6 && p90 / p10 < 4, `p90 / p10 ${(p90 / p10).toFixed(2)}`);
  assert.ok(Math.abs(mean) < 0.35, `the mean of log2 (roughness) ${mean.toFixed(3)}`);
  assert.ok(airRough(-1) < 0.3 && airRough(1) > 1.8, 'a slick is glassy, a lane rough');
});

test('toward a grazing view the lanes and the patches fade (no stripes or blobs packed at the horizon)', () => {
  let steep = 0, graze = 0;
  for (let i = 0; i < 400; i++) {
    const x = -3000 + i * 13.7, z = -7000 + i * 7.1;
    steep += airField(x, z, 0.3, [0, 0], 5, 1) ** 2; graze += airField(x, z, 0.3, [0, 0], 5, 0.07) ** 2;
  }
  assert.ok(steep > 0 && graze === 0, `the field's power ${graze.toFixed(2)} grazing, ${steep.toFixed(1)} steep`);
});

test('past the footprint the lanes resolve, the field is their mean: a far pixel sees no lane', () => {
  let sNear = 0, sFar = 0;
  for (let i = 0; i < 400; i++) { const x = -3000 + i * 13.7, z = -7000 + i * 7.1; sNear += airField(x, z, 0.3, [0, 0], 5) ** 2; sFar += airField(x, z, 0.3, [0, 0], 400) ** 2; }
  assert.ok(sFar === 0 && sNear > 0, `${sNear.toFixed(2)} near, ${sFar} far`);
});

test('the body from above: Tahoe\'s cobalt (green lifted most: v2\'s navy is purple-blue) lightest over the drop-off, a deeper cobalt over the basin', () => {
  const drop = airTint(55), deep = airTint(400);
  assert.ok(drop[1] > drop[2] && drop[2] > 1 && drop[1] > 3, `the drop-off ${drop.map((v) => v.toFixed(2))}`);
  assert.ok(deep.every((v, i) => v > 1 && v < drop[i]), `the basin ${deep.map((v) => v.toFixed(2))}`);
  assert.ok(AIR_WATER.drop[1] < AIR_WATER.deep[1], 'the drop-off before the basin');
});

test('the column from above never dips through the drop-off: the shelf\'s teal turns into the cobalt, no dark band between them', () => {
  // the column's light down a slope from the shelf to the basin, channel by channel (the bed's own teal × its tint, lifted to the cobalt)
  for (const keep of [1, 0.8]) {
    for (let c = 0; c < 3; c++) {
      const deep = airColumn(120, keep)[c];
      for (let d = 0; d <= 120; d += 0.5) {
        const col = airColumn(d, keep)[c];
        const bed = airBedTint(d, keep)[c];
        assert.ok(col >= Math.min(bed, deep) - 1e-9, `${d} m, channel ${c}, keep ${keep}: ${col.toFixed(3)} under the shelf's ${bed.toFixed(3)} and the basin's ${deep.toFixed(3)}`);
        if (d >= AIR_WATER.drop[1]) assert.ok(col >= deep - 1e-9, `${d} m: past the drop-off the column is the cobalt's`);
      }
    }
  }
  assert.deepEqual(airColumn(2).map((v, c) => v >= airBedTint(2)[c]), [true, true, true], 'the shelf keeps its own teal');
});

test('the tone from above: rough water reads darker, a slick (the wind\'s or a wake\'s) silvery, calm (± AIR_WATER.tone at most)', () => {
  assert.equal(airToneOf(1), 1);
  assert.ok(airToneOf(airRough(1)) < 1 && airToneOf(airRough(-1)) > 1, 'a lane darker, a slick lighter');
  for (const m of [0.05, 0.3, 1, 3, 30]) assert.ok(Math.abs(airToneOf(m) - 1) <= AIR_WATER.tone + 1e-9, `m ${m}`);
});

// the metres over which a gust's weight rises from 10 % to 90 % across a front where the ratio (the local wind over its mean) climbs g a metre
const gustRise = (weight, g) => {
  let a = null, b = null;
  for (let x = -200; x <= 300; x += 0.25) { const w = weight(6 * (1 + g * x)); if (a === null && w >= 0.1) a = x; if (b === null && w >= 0.9) b = x; }
  return b - a;
};
test('from above a gust\'s edge eases over tens of metres (a pixel there is a fraction of one), where the pixel\'s contour is a few', () => {
  for (const [g, fp] of [[0.004, 0.4], [0.002, 0.8], [0.008, 0.3]]) {
    const air = gustRise((u) => gustAirWeight(u, 6, g * fp * airGustSoft(fp)), g), px = gustRise((u) => gustWeight(u, 6, u, 0, g * fp), g);
    assert.ok(air >= 0.5 * AIR_WATER.gustEdgeM && air > 4 * px, `a ratio rising ${g} a metre, ${fp} m pixels: ${air.toFixed(1)} m from above, ${px.toFixed(1)} m the pixel's`);
  }
  assert.equal(airGustSoft(200), 1, 'a far pixel wider than the edge: the pixel\'s');
});

test('the mirror over a lane leans to the sky\'s mean, over a slick away from it; none at a boat\'s eye', () => {
  const sky = [0.02, 0.05, 0.12], eSky = [0.3, 0.45, 0.9], mean = eSky.map((v) => v / Math.PI);   // the mirrored ray darker than the sky's mean (a steep eye)
  const lane = airSheen(sky, eSky, airRough(1), 1), slick = airSheen(sky, eSky, airRough(-1), 1);
  for (let i = 0; i < 3; i++) {
    assert.ok(lane[i] > sky[i] && lane[i] < mean[i], `a lane toward the mean (${i})`);
    assert.ok(slick[i] < sky[i] && slick[i] >= 0.5 * sky[i], `a slick away from it, never under half (${i})`);
  }
  assert.deepEqual(airSheen(sky, eSky, airRough(1), 0), sky, 'nothing at a boat\'s eye');
});

test('aerial absorption over dry land cannot overflow before the shoreline fade', () => {
  // Sunset over Ski Run, 68 m up. A negative column under the far ridge
  // produced black horizontal streaks even though its opacity was zero.
  for (const detail of [false, true]) {
    const shader = WATER_DRAW_WGSL(wgslStruct(), null, false, null, detail);
    assert.match(shader, /exp\(-WK \* max\(depth, 0\.0\) \* awPath\(V\.y, s\.y\)\)/);
  }
});

test('the WGSL lints', () => {
  const issues = lintWgsl(AIR_WATER_WGSL(2048));
  assert.deepEqual(issues, []);
});

test('cross chop preserves slope power and fades on still or unresolved water', () => {
  const shader = WATER_DRAW_WGSL(wgslStruct(), null, false, null, true);
  const weights = (hsLoc, fp, awK) => wgslScope(shader, '@fragment fn fs(')
    .lets(['oblique', 'primary'], { hsLoc, fp, awK });
  assert.deepEqual(lintWgsl(shader), []);
  assert.equal(weights(0, 0.01, 0).oblique, 0);
  assert.equal(weights(1, 0.5, 0).oblique, 0);
  assert.equal(weights(1, 0.01, 1).oblique, 0);
  assert.ok(weights(0.3, 0.01, 0).oblique > 0.25);
  for (const hs of [0.01, 0.05, 0.11, 0.7, 1.2]) {
    for (const air of [0, 0.2, 0.8, 1]) {
      let last = 1;
      for (let i = 0; i <= 50; i++) {
        const { oblique, primary } = weights(hs, i / 100, air);
        assert.ok(oblique >= 0 && oblique <= last && primary > 0.9);
        assert.ok(Math.abs(primary ** 2 + oblique ** 2 - 1) < 1e-9);
        last = oblique;
      }
    }
  }
});

test('fair lake foam selects high compressed crests and preserves storm and shore coverage', () => {
  const shader = WATER_DRAW_WGSL(wgslStruct(), null, false, null, true);
  const gain = (eta, jac, depth = 30, storm = 0, foamU = 3, eye = 30) => {
    const w = wgslScope(shader, '@fragment fn fs(');
    const F = { cam: { y: eye }, storm: { x: storm } };
    w.lets(['peak', 'folding', 'breaking', 'sprayK', 'sparse', 'overhead'], { eta, jac, hsLoc: .5, F, capWind: foamU });
    return w.expr('capF *= ', { depth, F });
  };
  assert.ok(gain(-.1, .4) < .005);
  assert.ok(gain(.3, 1) < .005);
  assert.ok(gain(.3, .4) > .05 && gain(.3, .4) < .1);
  assert.ok(gain(.3, .4) > gain(.15, .4));
  assert.equal(gain(0, 1, .5), 1);
  assert.equal(gain(0, 1, 30, 0, 6, 3), 1);
  assert.ok(gain(.3, .4, 30, 0, 13) > .99);
  assert.equal(gain(0, 1, 30, 1), 1);
});

test('daylight camera reduces polarized reflection near Brewster angle only at elevation', () => {
  const shader = WATER_DRAW_WGSL(wgslStruct(), null, false, null, true);
  const gain = (nv, y = .55, sun = .8) => wgslScope(shader, '@fragment fn fs(')
    .lets(['ci', 'ior', 'ct', 'rs', 'rp', 'polarized', 'lens'], { nv, V: { y }, F: { sun: { y: sun } } }).lens;
  assert.equal(gain(1), 1);
  assert.equal(gain(0), 1);
  assert.equal(gain(.6, .02), 1);
  assert.equal(gain(.6, .55, -.1), 1);
  assert.ok(gain(.6) < .5);
  for (let i = 0; i <= 100; i++) assert.ok(gain(i/100) >= .46 && gain(i/100) <= 1);
});
