// The crafts' colours (v2/render/gliderLook.js DYE, render/gliderMesh.js PANELS.dye, render/glider.js CANOPY and sailDayglo), read
// where the shader picks them: a warm subject that stands off the cool lake (a teal-orange split), each dye deep and clean, never a
// toy's bright; no part of a craft in the lake's own hue; the sailplane's day-glo where real sailplanes carry it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DYE, LOOK } from '../render/gliderLook.js';
import { PANELS, SLOT } from '../render/gliderMesh.js';
import { GLIDER_WGSL, CANOPY, SAIL_DAYGLO, SAIL_MARK } from '../render/glider.js';
import { TAIL, WING, BODY, CANOPY as SAIL_CANOPY } from '../render/sailplaneMesh.js';
import { PILOT_LIGHT_WGSL } from '../render/pilotLight.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL('');
const ch = (c) => (...a) => (a.length === 1 ? a[0] : a[c]);   // a vec3f constructor read as its channel c
const rgb = (f) => [0, 1, 2].map((c) => f(ch(c)));
// hue (degrees) of a linear colour as the screen shows it (sRGB), its saturation (max − min over max, linear) and luminance
const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const hue = (c) => { const [r, g, b] = c.map(srgb), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn || 1e-9;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const apart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const LAKE_HUE = hue(LOOK.lake);
// the day-glo's cap: a fluorescent paint, brighter than a dyed cloth
const DAYGLO_LUM = 0.22;
// warm: an orange's hue, rich (saturated), deep (under a toy's brightness), and across the wheel from the lake
const warm = (c, what, lumMax = 0.15) => {
  assert.ok(hue(c) >= 5 && hue(c) <= 40, `${what}: hue ${hue(c).toFixed(1)}° in the orange band`);
  assert.ok(sat(c) >= 0.85, `${what}: rich, saturation ${sat(c).toFixed(2)}`);
  assert.ok(lum(c) <= lumMax, `${what}: deep, luminance ${lum(c).toFixed(3)} ≤ ${lumMax}`);
  assert.ok(apart(hue(c), LAKE_HUE) >= 150, `${what}: ${apart(hue(c), LAKE_HUE).toFixed(0)}° off the lake's hue`);
};
// no cloth or paint in the lake's own hue (a blue that sinks into the water): a cool colour must be a neutral
const neverLake = (c, what) => assert.ok(apart(hue(c), LAKE_HUE) > 40 || sat(c) < 0.25, `${what}: ${c.map((v) => v.toFixed(3))} sinks into the lake (hue ${hue(c).toFixed(0)}°)`);

test('the dyes: the orange and the day-glo warm, rich and deep, across the wheel from the lake; the cream and charcoal neutral', () => {
  assert.ok(LAKE_HUE > 190 && LAKE_HUE < 240, `the lake ${LAKE_HUE.toFixed(0)}°`);
  warm(DYE.orange, 'the orange cloth');
  warm(DYE.dayglo, 'the day-glo', DAYGLO_LUM);
  assert.ok(hue(DYE.dayglo) < hue(DYE.orange) + 5, 'the day-glo a red-orange');
  // on screen the marks' clear coat mirrors the blue sky into the day-glo and pulls its hue toward red: with the coat at
  // SAIL_DAYGLO.coat 0.3 the lit pixels measured 4.4 to 7° below the paint's own sRGB hue (view C at headings 75 and 250 and the
  // chase over the lake: 14.2, 16.8 and 14.7° for the paint at 0.62, 0.09, 0.006, reading 21.2°). Under the full polish the shift
  // was 11 to 15.5° and washed the chase's tip bands to a salmon (saturation 0.39 against the cloths' 0.69) and the fin's top to a
  // mauve; at 0.66, 0.075, 0.020 the lit pixels read −5 to 3°, a pink-red. The lit day-glo must land mid the crafts' orange band,
  // 12 to 17° (the hang glider's orange reads 20°, the paraglider's 21°), at both ends of that shift.
  const SKY_SHIFT = [-7.5, -4.5], litBand = [12, 17];
  assert.ok(SAIL_DAYGLO.coat >= 0.2 && SAIL_DAYGLO.coat <= 0.4, `the shift measured with the marks' coat at 0.3: ${SAIL_DAYGLO.coat}`);
  assert.ok(hue(DYE.dayglo) + SKY_SHIFT[0] >= litBand[0] && hue(DYE.dayglo) + SKY_SHIFT[1] <= litBand[1],
    `the day-glo lit on screen at ${(hue(DYE.dayglo) + SKY_SHIFT[0]).toFixed(1)} to ${(hue(DYE.dayglo) + SKY_SHIFT[1]).toFixed(1)}°, in ${litBand.join(' to ')}° (never a pink-red)`);
  assert.ok(sat(DYE.cream) < 0.5 && hue(DYE.cream) > 20 && hue(DYE.cream) < 60, 'the cream a warm off-white');
  assert.ok(sat(DYE.charcoal) < 0.2 && lum(DYE.charcoal) < 0.05, 'the charcoal a dark neutral');
});

test('the hang glider\'s sail as the shader dyes it: the top\'s leading edge and film orange, the trailing edge cream; under, nothing in the lake\'s hue', () => {
  const S = () => wgslScope(W, `case ${SLOT.film}u, ${SLOT.dacronLE}u`);
  const env = { crinkle: 0, scrim: 0, wearN: 0, c: 0.5, pocket: 0, outer: 0, band: 0, keelP: 0, uSeam: 0 };
  const top = (k) => rgb((v) => { const s = S(); let x; for (let i = 0; i <= k; i++) x = s.expr('{ alb = ', { ...env, vec3f: v }); return x; });
  warm(top(0), 'the film'); warm(top(1), 'the leading-edge Dacron');
  const te = rgb((v) => S().expr('\n        alb = ', { ...env, vec3f: v }));
  assert.ok(sat(te) < 0.5 && lum(te) > 0.3, `the trailing edge cream ${te}`);
  for (const [k, e] of [['the lower surface', {}], ['its outer panels', { outer: 1 }], ['its band', { band: 1 }], ['the keel\'s pocket', { keelP: 1 }]]) {
    const c = rgb((v) => { const s = S(); s.expr('\n        alb = ', { ...env, vec3f: v }); return s.expr('\n        alb = ', { ...env, ...e, vec3f: v }); });
    neverLake(c, k);
    if (e.outer || e.band) warm(c, k);
  }
  for (const [k, c] of Object.entries(PANELS.dye)) neverLake(c, `the sail's ${k}`);
});

test('the paraglider\'s canopy: orange over most of the span, nowhere in the lake\'s hue', () => {
  const dye = (au) => rgb((v) => wgslScope(W, `case ${SLOT.cell}u`).expr('var alb = ', { au, vec3f: v }));
  let warmSpan = 0; const n = 100;
  for (let i = 0; i < n; i++) { const c = dye((i + 0.5) / n); neverLake(c, `the canopy at ${((i + 0.5) / n).toFixed(2)}`); if (Math.abs(hue(c) - hue(DYE.orange)) < 1 && sat(c) > 0.85) warmSpan++; }
  assert.ok(warmSpan >= 55, `orange over ${warmSpan} % of the half span`);
  warm(dye(0.4), 'the canopy\'s orange');
});

test('the sailplane\'s day-glo where real sailplanes carry it: the nose cap ahead of the canopy, a band in from each tip, the fin\'s top over the letters', () => {
  const gband = (d, w, aa) => 1 - Math.min(1, Math.max(0, (Math.abs(d) - (w - aa)) / (2 * aa)));   // the WGSL's, its edges a pixel soft
  // the function's own return, so each mark is read through the select that picks it for its part of the skin
  const g = (lp, wing, tail, au) => { const env = { lp, wing, tail, au, aa: 0.002, gband }, s = wgslScope(W, 'fn sailDayglo(');
    s.lets(['nose', 'tip', 'fin'], env); return s.expr('return ', env); };
  assert.equal(g({ x: 0, y: -0.1, z: BODY.noseZ + 0.1 }, false, false, 0), 1, 'the nose');
  assert.equal(g({ x: 0, y: 0.1, z: SAIL_CANOPY.z0 }, false, false, 0), 0, 'clear of the canopy\'s frame');
  assert.equal(g({ x: 0, y: 0, z: 0 }, false, false, 0), 0, 'the fuselage white');
  const half = WING.spanM / 2;
  assert.equal(g({ x: 0, y: 0, z: 0 }, true, false, SAIL_DAYGLO.tipM / half), 1, 'the wing\'s band');
  assert.equal(g({ x: 0, y: 0, z: 0 }, true, false, 0.5), 0, 'the wing white inboard');
  assert.equal(g({ x: 0, y: 0, z: BODY.noseZ + 0.1 }, true, false, 0.5), 0, 'the nose\'s cap never on the wing');
  assert.equal(g({ x: 0, y: (SAIL_DAYGLO.finY + TAIL.finTop.y) / 2, z: 4 }, true, false, 0.5), 0, 'the fin\'s top never on the wing');
  assert.equal(g({ x: 0, y: 0, z: BODY.noseZ + 0.1 }, false, true, 0), 0, 'the nose\'s cap never on the tail');
  assert.ok((SAIL_DAYGLO.tipM + SAIL_DAYGLO.halfM) / half <= WING.tipFrom, 'the band inboard of the tip\'s curve');
  assert.equal(g({ x: 0, y: (SAIL_DAYGLO.finY + TAIL.finTop.y) / 2, z: 4 }, false, true, 0), 1, 'the fin\'s top');
  assert.equal(g({ x: 0, y: SAIL_MARK.y, z: 4 }, false, true, 0), 0, 'the letters on white');
  assert.ok(SAIL_DAYGLO.finY > SAIL_MARK.y + SAIL_MARK.h / 2 + 0.02, 'the band clear of the letters');
  // the skin's colour where the mark is whole: the day-glo, warm against the lake
  const env = { gap: 0, bugs: 0, belly: 0, ink: 0, tape: 0, sailDayglo: () => 1, v: {}, wing: false, tail: false, au: 0, aa: 0 };
  const skin = rgb((v) => wgslScope(W, 'let ink = select(0.0, sailLetters').lets(['glo', 'paint', 'alb'], { ...env, vec3f: v }).alb);
  warm(skin, 'the marked gelcoat', DAYGLO_LUM);
  // the marks' clear coat: the gelcoat's share times SAIL_DAYGLO.coat over the day-glo (the sky shift above measured with it)
  assert.ok(W.includes('let glo = sailDayglo(v.lp, wing, tail, au, aa);'), 'the marks read once for the paint and the coat');
  const coatArg = W.match(/col = gelcoat\(v\.world, n, nm, alb, (.*?), near,/)?.[1];
  assert.ok(coatArg, 'the skin\'s coat share in its gelcoat call');
  const mix = (x, y, t) => x * (1 - t) + y * t, coat = (glo) => Function('mix', 'max', 'tape', 'ink', 'glo', `return ${coatArg};`)(mix, Math.max, 0, 0, glo);
  assert.equal(coat(0), 1, 'the white gelcoat its full polish');
  assert.ok(Math.abs(coat(1) - SAIL_DAYGLO.coat) < 1e-6, `the marked coat ${coat(1)}, SAIL_DAYGLO.coat ${SAIL_DAYGLO.coat}`);
  // the fuselage in the wing's mirror at the root: its nose cap the same day-glo
  const mirror = rgb((v) => wgslScope(W, 'fn sailFuseMirror(').expr('let white = ', { sailDayglo: () => 1, q: {}, lit: 1, vec3f: v }));
  assert.deepEqual(mirror.map((x) => +x.toFixed(4)), DYE.dayglo.map((x) => +x.toFixed(4)), 'the mirrored nose the day-glo');
  const gel = rgb((v) => wgslScope(W, 'fn sailFuseMirror(').expr('let white = ', { sailDayglo: () => 0, q: {}, lit: 1, vec3f: v }));
  assert.deepEqual(gel.map((x) => +x.toFixed(4)), LOOK.gelcoat.map((x) => +x.toFixed(4)), 'the mirrored fuselage the gelcoat');
});

test('the hang glider\'s pilot lit by the sail glowing down: warm as the orange and cream cloth it comes through', () => {
  const m = PILOT_LIGHT_WGSL.match(/let glow = [^;]*vec3f\(([^)]*)\)/);
  assert.ok(m, 'the glow\'s colour in pilotLight');
  const glow = m[1].split(',').map(Number);
  assert.ok(glow[0] > glow[1] && glow[1] > glow[2], `warm: ${glow}`);
  assert.ok(hue(glow) >= 15 && hue(glow) <= 45 && sat(glow) > 0.3 && sat(glow) < 0.85, `a soft orange, hue ${hue(glow).toFixed(0)}°, saturation ${sat(glow).toFixed(2)}`);
  assert.ok(apart(hue(glow), LAKE_HUE) >= 150, 'across the wheel from the lake');
});
