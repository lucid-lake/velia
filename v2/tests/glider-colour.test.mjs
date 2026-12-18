// The crafts' colours (v2/render/gliderLook.js DYE, render/gliderMesh.js PANELS.dye, render/paraMesh.js PARA_DYE, render/glider.js
// SAIL_MARKS), read where the shader picks them: each in the game's palette (the brand's navy and cream, the chart's water blue, the
// sailplane's white gelcoat), no orange anywhere on a craft, and each craft as a whole standing off the lake by
// its light cloth or its white, the navy and the blue its trim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DYE, LOOK } from '../render/gliderLook.js';
import { PANELS, SLOT } from '../render/gliderMesh.js';
import { PARA_DYE, LINE_LOOK } from '../render/paraMesh.js';
import { GLIDER_WGSL, CANOPY, SAIL_MARKS } from '../render/glider.js';
import { WING, BODY } from '../render/sailplaneMesh.js';
import { GLOW, PARA_GLOW } from '../render/pilotLight.js';
import { hexLinear } from '../render/boat/colour.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL('');
const ch = (c) => (...a) => (a.length === 1 ? a[0] : a[c]);   // a vec3f constructor read as its channel c
const rgb = (f) => [0, 1, 2].map((c) => f(ch(c)));
// a linear colour as the screen shows it (sRGB): its hue (degrees) and its saturation (HSV); its luminance (linear)
const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const hsv = (c) => { const [r, g, b] = c.map(srgb), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn || 1e-9;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: (h * 60 + 360) % 360, s: (mx - mn) / (mx || 1) }; };
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
// the palette's families: its sources (hex, as the game draws them) and how far a dye may sit from its source's hue (degrees)
const SOURCE = { navy: '#1C2340', cream: '#EFE6D2', chart: '#2E6CB2' };
const FAMILY = 8;
// a colour on a craft: a near-neutral (the cream, the sand, the white), or a saturated colour in the palette's blues; never an orange
// (a saturated hue in 10 to 40°)
const SATURATED = 0.25;
const inPalette = (c, what) => {
  const { h, s } = hsv(c);
  if (s < SATURATED) return;
  assert.ok(h < 10 || h > 40, `${what}: no orange (hue ${h.toFixed(1)}°, saturation ${s.toFixed(2)})`);
  const near = ['navy', 'chart'].some((k) => Math.abs(h - hsv(hexLinear(SOURCE[k])).h) <= FAMILY);
  assert.ok(near, `${what}: in the palette's blues (hue ${h.toFixed(1)}°)`);
};
// the craft's mean albedo over its visible cloth or skin ([share, colour] pairs) against the lake's: the craft stands off the lake
const LAKE_CONTRAST = 3;
const standsOff = (parts, what) => {
  const m = [0, 1, 2].map((k) => parts.reduce((a, [w, c]) => a + w * c[k], 0) / parts.reduce((a, [w]) => a + w, 0));
  const r = contrast(lum(m), lum(LOOK.lake));
  assert.ok(r >= LAKE_CONTRAST, `${what}: its mean ${r.toFixed(2)}:1 against the lake's, at least ${LAKE_CONTRAST}:1`);
};

test('the dyes: each in its source\'s family in the game\'s palette, the navy the brand\'s own', () => {
  for (const [k, hex] of Object.entries(SOURCE)) {
    const src = hsv(hexLinear(hex)), d = hsv(DYE[k]);
    assert.ok(Math.abs(d.h - src.h) <= FAMILY && Math.abs(d.s - src.s) <= 0.1,
      `${k}: hue ${d.h.toFixed(1)}° and saturation ${d.s.toFixed(2)} against ${hex}'s ${src.h.toFixed(1)}° and ${src.s.toFixed(2)}`);
    inPalette(DYE[k], k);
  }
  assert.deepEqual(DYE.navy.map((x) => +x.toFixed(3)), hexLinear(SOURCE.navy).map((x) => +x.toFixed(3)), 'the brand navy');
  // real cloth, never a toy's bright: the cream under an undyed sailcloth's albedo
  assert.ok(lum(DYE.cream) <= 0.5, `cream ${lum(DYE.cream).toFixed(3)}`);
  inPalette(LOOK.gelcoat, 'the gelcoat');
});

test('the hang glider\'s sail as the shader dyes it: cream with a navy leading edge and navy tips, navy trim under; no orange, the sail off the lake', () => {
  const S = () => wgslScope(W, `case ${SLOT.film}u, ${SLOT.dacronLE}u`);
  const env = { crinkle: 0, scrim: 0, wearN: 0, c: 0.5, pocket: 0, hemK: 0, outer: 0, band: 0, keelP: 0, uSeam: 0 };
  const top = (k) => rgb((v) => { const s = S(); let x; for (let i = 0; i <= k; i++) x = s.expr('{ alb = ', { ...env, vec3f: v }); return x; });
  const film = top(0), le = top(1);
  const te = rgb((v) => S().expr('\n        alb = ', { ...env, vec3f: v }));
  const under = (e) => rgb((v) => { const s = S(); s.expr('\n        alb = ', { ...env, vec3f: v }); return s.expr('\n        alb = ', { ...env, ...e, vec3f: v }); });
  const tip = rgb((v) => wgslScope(W, 'let tipP = ').expr('alb = ', { alb: 0, crinkle: 0, tipP: 1, vec3f: v }));
  const parts = { film, le, te, tip, under: under({}), outer: under({ outer: 1 }), band: under({ band: 1 }), keel: under({ keelP: 1 }) };
  for (const [k, c] of Object.entries(parts)) inPalette(c, `the sail's ${k}`);
  for (const [k, c] of Object.entries(PANELS.dye)) inPalette(c, `PANELS.dye.${k}`);
  assert.ok(hsv(film).s < SATURATED && hsv(te).s < SATURATED && lum(film) > 0.3, `the film and the trailing edge cream: ${film}, ${te}`);
  assert.ok(lum(le) < 0.05 && lum(tip) < 0.05 && lum(parts.outer) < 0.05, 'the leading edge, the tips and the outer panels under navy');
  // the tip panel outboard of PANELS.tipS on the top only, its edge a pixel soft
  const tipP = (au, isTop = true) => wgslScope(W, 'let tipP = ').lets(['tipP'], { au, top: isTop, aa: 0.01 }).tipP;
  assert.ok(tipP(PANELS.tipS + 0.02) === 1 && tipP(PANELS.tipS - 0.02) === 0 && tipP(0.99, false) === 0, 'the tip panel outboard on top');
  // the top as the chase sees it: the leading edge's mean chord share, the trailing edge's, the film's between, the tip panel's span
  const leC = PANELS.le0 - PANELS.leTip / 2, teC = 1 - PANELS.te, IN = PANELS.tipS;
  standsOff([[IN * leC, le], [IN * teC, te], [IN * (1 - leC - teC), film], [1 - IN, tip]], 'the hang glider\'s top');
});

// the clear afternoon sky over a canopy seen from below, as the game draws it (sampled from the palette study's frame from under the
// paraglider): a canopy band in the sky's own blue (within FAMILY of its hue, and not near-neutral) vanishes against it from below
const SKY_BELOW = '#003C7C';
test('the paraglider\'s canopy: cream with a navy centre band and navy tips, nowhere orange, off the lake, and whole against the sky from below', () => {
  const dye = (au) => rgb((v) => wgslScope(W, `case ${SLOT.cell}u`).expr('var alb = ', { au, vec3f: v }));
  const n = 100, parts = [];
  for (let i = 0; i < n; i++) { const au = (i + 0.5) / n, c = dye(au); inPalette(c, `the canopy at ${au.toFixed(2)}`); parts.push([1, c]); }
  assert.deepEqual(dye(0.02), [...PARA_DYE.centre], 'the centre band');
  assert.deepEqual(dye(0.4), [...PARA_DYE.main], 'the main cloth');
  assert.deepEqual(dye(0.9), [...PARA_DYE.tip], 'the tips');
  assert.ok(hsv(PARA_DYE.main).s < SATURATED && lum(PARA_DYE.main) > 0.3, 'the main cloth cream');
  assert.ok(CANOPY.main === PARA_DYE.main, 'the shader reads PARA_DYE');
  standsOff(parts, 'the paraglider\'s canopy');
  const sky = hsv(hexLinear(SKY_BELOW));
  for (const k of ['main', 'centre', 'tip']) {
    const d = hsv(PARA_DYE[k]);
    assert.ok(d.s < SATURATED || Math.abs(d.h - sky.h) > FAMILY, `the ${k}: hue ${d.h.toFixed(1)}° against the sky's ${sky.h.toFixed(1)}°, gone from below`);
  }
});

test('the paraglider\'s lines: each row in the game\'s palette, never an orange or a red', () => {
  LINE_LOOK.colour.forEach((c, k) => inPalette(c, `line row ${k}`));
});

test('the sailplane\'s marks on the white gelcoat: the navy band round each wing and the navy cheat line along the fuselage, none on the tail', () => {
  const gband = (d, w, aa) => 1 - Math.min(1, Math.max(0, (Math.abs(d) - (w - aa)) / (2 * aa)));
  const sailSec = () => ({ x: 0, y: 0.3, z: 0.3 });   // a section centred at y 0, its half height 0.3 m
  // the function's own returns: the wing's, then the fuselage's or the tail's
  const mark = (lp, wing, tail, au) => { const s = wgslScope(W, 'fn sailMarks('), env = { lp, wing, tail, au, aa: 0.002, gband, sailSec };
    const w = s.expr('if (wing) { return ', env); if (wing) return w; s.lets(['sec', 'line'], env); return s.expr('return ', env); };
  const half = WING.spanM / 2, lineY = SAIL_MARKS.lineAt * 0.3;
  assert.equal(mark({ x: 0, y: 0, z: 0 }, true, false, SAIL_MARKS.tipM / half), 1, 'the wing\'s band');
  assert.equal(mark({ x: 0, y: 0, z: 0 }, true, false, 0.5), 0, 'the wing white inboard');
  assert.ok((SAIL_MARKS.tipM + SAIL_MARKS.halfM) / half <= WING.tipFrom, 'the band inboard of the tip\'s curve');
  assert.equal(mark({ x: 0.3, y: lineY, z: 0 }, false, false, 0), 1, 'the cheat line on the fuselage\'s side');
  assert.equal(mark({ x: 0.3, y: lineY + 0.1, z: 0 }, false, false, 0), 0, 'white over the line');
  assert.equal(mark({ x: 0, y: lineY, z: BODY.noseZ + 0.1 }, false, false, 0), 0, 'the nose white');
  assert.equal(mark({ x: 0, y: lineY, z: 3 }, false, true, 0), 0, 'none on the tail');
  // the skin's colour where a mark is whole, and the fuselage in the wing's mirror at the root: the navy
  const env = { gap: 0, bugs: 0, belly: 0, ink: 0, tape: 0, sailMarks: () => 1, v: {}, wing: false, tail: false, au: 0, aa: 0.8, spanPixel: 0.02 };
  const skin = rgb((v) => wgslScope(W, 'let ink = select(0.0, sailLetters').lets(['paint'], { ...env, vec3f: v }).paint);
  // At a grazing angle only the wing bands use the narrower span footprint.
  for (const wing of [false, true]) {
    const sailMarks = (lp, w, tail, au, width) => {
      assert.equal(width, wing ? env.spanPixel : env.aa);
      return 1;
    };
    wgslScope(W, 'let ink = select(0.0, sailLetters').lets(['paint'], { ...env, wing, sailMarks, vec3f: (x) => x });
  }
  const mirror = rgb((v) => wgslScope(W, 'fn sailFuseMirror(').expr('let white = ', { sailMarks: () => 1, q: {}, lit: 1, vec3f: v }));
  for (const [k, c] of [['the marked skin', skin], ['the mirrored line', mirror]]) {
    assert.deepEqual(c.map((x) => +x.toFixed(4)), DYE.navy.map((x) => +x.toFixed(4)), `${k} navy`); inPalette(c, k);
  }
  inPalette(SAIL_MARKS.paint, 'the marks\' paint');
  // the sailplane as the chase sees it: the white skin, its marks a few per cent of it
  standsOff([[0.95, LOOK.gelcoat], [0.05, SAIL_MARKS.paint]], 'the sailplane');
});

test('the light through the cloth onto the pilots follows the dyes: the hang glider\'s sail and the paraglider\'s canopy, never an orange', () => {
  inPalette(GLOW, 'the hang glider\'s glow'); inPalette(PARA_GLOW, 'the paraglider\'s glow');
  assert.ok(Math.abs(hsv(PARA_GLOW).h - hsv(PARA_DYE.main).h) < 20 || hsv(PARA_GLOW).s < SATURATED, `the canopy's glow in its main cloth's colour (${PARA_GLOW})`);
  assert.ok(lum(GLOW) > 0.05 && lum(PARA_GLOW) > 0.02 && lum(PARA_GLOW) < CANOPY.transmit, `a fill, never a second sun: ${lum(GLOW).toFixed(3)}, ${lum(PARA_GLOW).toFixed(3)}`);
});
