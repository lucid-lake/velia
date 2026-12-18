// The gliders' gloss as a reflection, and the finishes a chase camera reads (v2/render/gliderLook.js, glider.js, gliderPilot.js): the
// land the gelcoat mirrors fades over the coat's gloss lobe (no crisp line along the chord), darker where it meets a stand of forest
// and in the forest's colour; a face turned up to the sky keeps the plain mirror (the canopy's top and the wing's upper skin carry the
// sky); the pinned values a review settled (the canopy's mirror floor, the webbing's satin, the cap's blotches); the hang glider's
// pod ending in a stiff tail fairing with its lumps long and slack, its helmet a mid grey with open vents, the sleeves' folds kept to
// a chase camera's footprint. Each test runs the shader's own line where the feature is applied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, SAIL_GLASS, WEB, POD_FOLD, HELMET } from '../render/glider.js';
import { GLIDER_LOOK_WGSL, COAT, RIDGE } from '../render/gliderLook.js';
import { HEAD_LOOK } from '../render/pilotHead.js';
import { POD } from '../render/gliderMesh.js';
import { pilotSkinWgsl, SUIT } from '../render/gliderPilot.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const first = (...a) => a[0];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const mix = (a, b, t) => a + (b - a) * t;

test('the land in the gelcoat fades over the gloss lobe: half at the skyline, all of it COAT.blur under, none COAT.blur over', () => {
  const land = (below) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').lets(['R', 'below', 'rg', 'wl', 'land'], { ringOf: () => ({ i: 0, w: 0 }), ringAt: () => -1.5, V: 0, nm: 0, cc: 1, levelView: () => 0, reflect: () => ({ y: -below }), skylineAt: () => 0, landStands: () => 1 }).land;
  assert.equal(land(0), 0.5, 'the skyline itself half way');
  assert.equal(land(COAT.blur), 1); assert.equal(land(-COAT.blur), 0);
  assert.ok(land(COAT.blur / 2) > 0.6 && land(COAT.blur / 2) < 0.95, `a soft ramp, never a step: ${land(COAT.blur / 2)}`);
  assert.ok(COAT.blur >= 0.05, 'a gloss lobe of a few degrees: the band\'s edge spans the chord\'s curve, never a line along it');
});

test('the mirrored shore\'s edges widen by the gloss lobe the gelcoat passes (the glass and the film pass none)', () => {
  const soft = (blur) => wgslScope(GLIDER_LOOK_WGSL, 'fn envSkyline(').lets(['fw', 'soft'], { R: 0, fwidth: () => 0, length: () => 1e-5, blur, max: Math.max }).soft;
  assert.equal(soft(0), RIDGE.soft); assert.ok(Math.abs(soft(0.08) - RIDGE.soft - 0.08) < 1e-12);
  const passed = wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').args('mix(envSkyline(', { R: 0 }, [1]);
  assert.equal(passed[1], COAT.blur, 'the gelcoat mirrors through its lobe');
});

test('the land\'s dark follows the forest\'s stands: darker over a stand, lighter over a clearing, about its mean', () => {
  const st = (g) => wgslScope(GLIDER_LOOK_WGSL, 'fn landStands(').expr('return ', { k: g });
  assert.ok(Math.abs(st(1) - (1 + COAT.stands[2])) < 1e-9 && Math.abs(st(0) - (1 - COAT.stands[2])) < 1e-9 && st(0.5) === 1);
  // wired: the stand's factor scales the land's share in the white
  const land = (s) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').lets(['R', 'below', 'rg', 'wl', 'land'], { ringOf: () => ({ i: 0, w: 0 }), ringAt: () => -1.5, V: 0, nm: 0, cc: 1, levelView: () => 0, reflect: () => ({ y: -1 }), skylineAt: () => 0, landStands: () => s }).land;
  assert.equal(land(1.4), 1.4); assert.equal(land(0.6), 0.6);
  // the stands vary along the mirrored bearing
  const k = (t) => wgslScope(GLIDER_LOOK_WGSL, 'fn landStands(').lets(['r', 'k'], { R: 0, ringOf: () => ({ t }), below: 0.02, vec2f: (a, b) => [a, b], gn: (p) => Math.sin(p[0] * 1.7) * 0.5 + 0.5 }).k;
  assert.notEqual(k(1), k(1.6), 'the stands change along the bearing');
});

test('a face turned up to the sky keeps the plain mirror: the level view only on the flanks', () => {
  const lv = (ny) => { const S = wgslScope(GLIDER_LOOK_WGSL, 'fn levelView('); return S.lets(['k'], { V: { y: 0.5 }, n: { y: ny } }).k; };
  assert.equal(lv(0), COAT.level, 'a flank: the level view');
  assert.equal(lv(1), 0, 'the canopy\'s top, a wing\'s upper skin: the plain mirror, the sky over them');
  assert.ok(COAT.up[0] > 0.8 && COAT.up[1] <= 1, 'only faces turned nearly straight up');
  const below = wgslScope(GLIDER_LOOK_WGSL, 'fn levelView(').lets(['k'], { V: { y: -0.5 }, n: { y: 0 } }).k;
  assert.equal(below, 0, 'from below: the plain mirror');
  // wired: the gelcoat and the canopy pass the face's normal
  const gArgs = wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').args('let R = reflect(-levelView(', { V: 0, nm: 0 }, null);
  assert.equal(gArgs.length, 2);
  const cArgs = wgslScope(W, 'let fr2 = max(').args('let Rl = reflect(-levelView(', { V: 0, n: 0 }, null);
  assert.equal(cArgs.length, 2);
});

test('pinned finishes: the canopy\'s mirror floor, the webbing\'s satin, the cap\'s sun-faded blotches', () => {
  assert.equal(SAIL_GLASS.mirror, 0.2, 'the canopy\'s floor: the world along the flank, never a mirror ball');
  assert.equal(WEB.rough, 0.55, 'the woven nylon\'s satin against the Cordura\'s matte');
  const rough = wgslScope(W, '// the sides\' matte Cordura against').args('shadeM(', { mix, backW: 0, tail: 0, web: 1, tongue: 0, bk: 0 }, [3])[3];
  assert.equal(rough, WEB.rough, 'wired: the webbing shaded at its satin');
  assert.equal(HEAD_LOOK.crumple.blotch, 0.14);
  const blot = (g) => wgslScope(W, '// the worn cotton\'s creases across the crown').expr('alb *= ', { gn: () => g, crown: 1, vec2f: () => 0, lp: { x: 0, y: 0, z: 0 } });
  assert.ok(Math.abs(blot(1) - (1 - HEAD_LOOK.crumple.blotch)) < 1e-9 && blot(0.2) === 1, 'wired: the blotches in the cap\'s dye');
});

test('the hang glider\'s pod: its cloth\'s folds fade over its rounded end (one bag, no stiff tail); its slack lumps long enough to break the outline', () => {
  const soft = (z) => wgslScope(W, 'fn podFold(').expr('let soft = ', { p: { z } });
  assert.equal(soft(POD_FOLD.end[1]), 0, 'none over the end'); assert.equal(soft(POD_FOLD.end[0]), 1, 'all of them ahead of it');
  assert.equal(wgslScope(W, 'fn podFold(').expr('  return ', { ring: 1, lump: 0, gather: 0, soft: 0, lc: 0, longK: 1 }), 0, 'wired: the folds scaled by it');
  const creases = (z) => wgslScope(W, '// the hang glider\'s harness in Cordura').expr('let near = ', { aa: 0, lp: { z } });
  assert.equal(creases(POD_FOLD.end[1]), 0, 'no soft creases over the end'); assert.equal(creases(0.5), 1, 'on the leg bag');
  assert.ok(POD_FOLD.end[1] <= POD.at(-1).z && POD_FOLD.end[0] > POD[10].z, 'the fade over the bag\'s rounded end only');
  // the lumps: a few along the leg bag (a cycle over 1 / lumpK m)
  const zs = []; wgslScope(W, 'fn podFold(').lets(['ang', 'waist', 'ring', 'lump'], { p: { x: 0.1, y: 0, z: 0.5 }, gn: (q) => { zs.push(q); return 0.5; }, vec2f: (a, b) => [a, b], atan2: Math.atan2 });
  assert.ok(Math.abs(zs[2][0] - 0.5 * POD_FOLD.lumpK) < 1e-9 && 1 / POD_FOLD.lumpK > 0.3, `the lumps' rate ${POD_FOLD.lumpK} per m`);
});

test('the hang glider\'s helmet reads from a chase camera: a mid grey shell over the dark pod, its vents open wide', () => {
  assert.ok(lum(HELMET.shell) > 0.12 && lum(HELMET.shell) < 0.3, `the shell ${lum(HELMET.shell).toFixed(3)}: never black, never toy white`);
  const alb = wgslScope(W, 'n = bumpN(n, v.rp, ${f(HELMET.vents.lipM)}'.replace('${f(HELMET.vents.lipM)}', HELMET.vents.lipM.toFixed(4))).expr('var alb = ', { vec3f: first, scuff: 0, gn: () => 0.5, vec2f: () => 0, lp: { x: 0, z: 0 } });
  assert.ok(Math.abs(alb - HELMET.shell[0]) < 1e-9, 'wired: the shell\'s paint');
  assert.ok(HELMET.vents.half[0] >= 0.06 && HELMET.vents.half[1] >= 0.09, 'slots a chase camera sees');
  // its paint (each colour mixed into the shell's albedo, up to its sheen): none paler than a shade over the shell, so no pin line
  // reads as a toy's white trim
  const from = W.indexOf('// a two-tone full-face shell'), body = W.slice(from, W.indexOf('// the coat\'s sheen by height', from));
  const pale = [...body.matchAll(/mix\(alb, vec3f\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map((m) => lum(m.slice(1, 4).map(Number)));
  assert.ok(pale.length >= 4 && Math.max(...pale) <= 1.5 * lum(HELMET.shell), `the helmet's palest paint lum ${Math.max(...pale).toFixed(3)} against the shell's ${lum(HELMET.shell).toFixed(3)}`);
});

test('the sleeves\' drape and the wind\'s ripples stay to a chase camera\'s footprint, the fine creases gone before them', () => {
  const h = (near, nearA) => wgslScope(SKIN, 'let pull = select(').expr('let h = ', { drape: 0, drapeA: 1, gy: 0, gx: 1, crease: 1, gath: 0, ripple: 1, pull: 0, near, nearA });
  assert.ok(Math.abs(h(0, 1) - SUIT.drape - SUIT.ripple) < 1e-9, 'past the creases\' fade: the drape and the ripples');
  assert.ok(Math.abs(h(1, 0) - SUIT.crease) < 1e-9, 'past the drape\'s fade: nothing but what near keeps');
  const nearA = (fp) => wgslScope(SKIN, '// the sleeve\'s drape and the wind\'s ripples').expr('let nearA = ', { fp });
  assert.equal(nearA(0.011), 1); assert.equal(nearA(SUIT.drapeFade[1]), 0);
  assert.ok(SUIT.drapeFade[0] >= 0.012, 'kept past the creases\' fade (0.012)');
  // the drape's folds several centimetres round the arm, so a few span a sleeve at the chase camera
  const ks = []; wgslScope(SKIN, 'let drapeA = ').expr('let drapeA = ', { vnoise3: () => 0.5, v: { bp: 0 }, vec3f: (...a) => { ks.push(a); return 0; } });
  assert.deepEqual(ks[0], SUIT.drapeK.concat(SUIT.drapeK[1]).map((x) => +x.toFixed(1)), 'wired: the drape\'s rate');
  assert.ok(1 / SUIT.drapeK[1] >= 0.03, 'creases 3 cm or more apart round the arm');
});
