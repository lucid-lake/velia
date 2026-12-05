// fix(v2) frame look (2026-11-14): v1's camera on v2's frame (render/grade.js). The port is held to v1's own functions:
// v1's grade (src/core/grade.js, importable in node), its LUT bytes, its strengths by the sun; AgX against three.js r184's
// published curve values; the sky match's numbers; the frame's look row.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeSrgb, gradeLutData, gradeStrength, skyStrength, GRADE, SKY, SKY_MATCH, agx, AGX_WGSL, SKY_CURVE_WGSL, toSrgb, srgbToLab, skyNoonShare, gradeAt, noonStep, NOON_GRADE } from '../render/grade.js';
import * as V1 from '../../classic/src/core/grade.js';
import { FRAME_FIELDS } from '../engine/uniforms.js';
import { parseV2Flags } from '../engine/flags.js';

test('the grade is v1\'s: the same numbers, the same colours, the same LUT bytes, the same strengths by the sun', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(GRADE)), JSON.parse(JSON.stringify(V1.GRADE)));
  assert.deepEqual({ ...SKY, dayDeg: [...SKY.dayDeg] }, { ...V1.SKY, dayDeg: [...V1.SKY.dayDeg] });
  for (let r = 0; r <= 1; r += 0.125) for (let g = 0; g <= 1; g += 0.125) for (let b = 0; b <= 1; b += 0.125) {
    const a = gradeSrgb([r, g, b]), w = V1.gradeSrgb([r, g, b]);
    assert.ok(a.every((v, i) => Math.abs(v - w[i]) < 1e-12), `${r},${g},${b}`);
  }
  assert.deepEqual(gradeLutData(), V1.gradeLutData());
  for (let e = -10; e <= 20; e += 0.5) { assert.ok(Math.abs(gradeStrength(e) - V1.gradeStrength(e)) < 1e-12); assert.ok(Math.abs(skyStrength(e) - V1.skyStrength(e)) < 1e-12); }
});

test('AgX is three.js r184\'s: mid grey, the toe and the shoulder, neutral stays neutral, monotone', () => {
  // three's agxToneMapping: 0.18 → 0.2140 display-linear (sRGB 128), 0 → 0 after the clamp, 16 → 0.9 and up
  const grey = agx([0.18, 0.18, 0.18]);
  assert.ok(Math.abs(toSrgb(grey[0]) * 255 - 128) < 1, `mid grey ${toSrgb(grey[0]) * 255}`);
  assert.ok(grey.every((v) => Math.abs(v - grey[0]) < 2e-3), 'a grey stays grey');
  assert.ok(agx([0, 0, 0])[0] < 1e-3 && agx([16, 16, 16])[0] > 0.85);
  let prev = -1;
  for (let x = 1e-4; x < 64; x *= 1.2) { const y = agx([x, x, x])[1]; assert.ok(y >= prev - 1e-9, `monotone at ${x}`); prev = y; }
  assert.match(AGX_WGSL, /fn agx\(x0: vec3f\) -> vec3f/);
});

test('the sky match: v1\'s polariser over it is the fitted whole-sky curve (lum 1.62, sat 1.2); the frame carries the look row', () => {
  assert.ok(Math.abs(SKY_MATCH.lum * SKY.lum - 1.62) < 1e-12 && Math.abs(SKY_MATCH.sat * SKY.sat - 1.2) < 1e-12);
  assert.match(SKY_CURVE_WGSL, /fn skyMatch/); assert.match(SKY_CURVE_WGSL, /fn polarSky/);
  assert.deepEqual(FRAME_FIELDS.find(([n]) => n === 'look'), ['look', 'vec4f', 4]);   // the spume's and the wind's rows follow it
  assert.equal(parseV2Flags('?grade=0').grade, '0');
});

// the noon sky (render/grade.js SKY_MATCH.noon, NOON_GRADE): refit to phone photos of the lake at noon; the low sun, the twilight
// and the night keep v1's match and v1's LUT bytes
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const labHue = (rgb) => { const [, a, b] = srgbToLab(rgb); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };
test('the noon share: none with the sun low (07:00, the golden hour, the night), full with it high; the LUT steps in 1/32', () => {
  assert.equal(skyNoonShare(12), 0); assert.equal(skyNoonShare(-10), 0); assert.equal(skyNoonShare(SKY_MATCH.noon.deg[0]), 0);
  assert.equal(skyNoonShare(SKY_MATCH.noon.deg[1]), 1); assert.equal(skyNoonShare(73), 1);
  let prev = 0; for (let e = 15; e <= 45; e += 0.5) { const n = skyNoonShare(e); assert.ok(n >= prev - 1e-12); prev = n; }
  assert.equal(noonStep(0), 0); assert.equal(noonStep(1), 1); assert.equal(noonStep(0.51), 16 / 32); assert.equal(noonStep(0.004), 0);
  // the noon fit darkens the sky into the tone curve and saturates it (the photos' upper sky is deep, the old one light and cyan)
  assert.ok(SKY_MATCH.noon.lum * SKY.lum < SKY_MATCH.lum * SKY.lum && SKY_MATCH.noon.sat * SKY.sat > SKY_MATCH.sat * SKY.sat);
  assert.match(SKY_CURVE_WGSL, /F\.skyNoon\.x/);
  assert.deepEqual(FRAME_FIELDS.find(([n]) => n === 'skyNoon'), ['skyNoon', 'vec4f', 4]);
});

test('the noon grade: v1\'s LUT bytes at share 0; at noon the light sky blues turn toward ultramarine, the navy and the pale horizon stay', () => {
  assert.equal(gradeAt(0), GRADE);
  assert.deepEqual(gradeLutData(gradeAt(0)), V1.gradeLutData());
  const G1 = gradeAt(1);
  assert.equal(G1.lightTurn.turn, NOON_GRADE.turn);
  // the old noon sky (v1's fit drew 15° up #3A92C4, at the top of a portrait frame #0575AD): turned past v1's hue (sRGB's gamut clips some of the 22°)
  for (const h of ['#3A92C4', '#0575AD']) { const c = hexRgb(h), d = labHue(gradeSrgb(c, G1)) - labHue(gradeSrgb(c)); assert.ok(d > 6, `${h} turned ${d.toFixed(1)}°`); }
  // the deep water (the noon follow camera's navy, the design language's #183461): v1's colour; the pale horizon (chroma about
  // 20) only a little of the turn
  for (const [h, tol] of [['#073B69', 2], ['#183461', 2], ['#9FC6D9', 6], ['#89BADB', 6]]) {
    const c = hexRgb(h), a = gradeSrgb(c, G1), b = gradeSrgb(c);
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < tol / 255), `${h}: ${a.map((v) => Math.round(v * 255))} against ${b.map((v) => Math.round(v * 255))}`);
  }
  // a grey stays grey and the warm colours keep v1's
  for (const c of [[0.5, 0.5, 0.5], [0.8, 0.5, 0.3], [0.3, 0.6, 0.2]]) { const a = gradeSrgb(c, G1), b = gradeSrgb(c); assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-9)); }
});
