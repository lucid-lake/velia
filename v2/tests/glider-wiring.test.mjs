// The gliders' finishes are wired where they are drawn: each test runs the shader's own line where a feature is applied (its call site
// in render/glider.js, render/gliderLook.js or render/gliderPilot.js, read by tests/helpers/wgslEval.mjs) and checks what it computes,
// so a feature defined but not used, or used with the wrong input, fails here: the polished wing root's mirror of the fuselage, the
// gelcoat's Fresnel curve and its occlusion, the ailerons' normals, the panel's screws, the canopy frame's gelcoat, the compass's glint, the cockpit's and
// the seated pilot's sill shade, the hang glider pod's centre seam, its weave and its sheen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, POD_FOLD, POD_CLOTH, COMPASS_GLASS, FRAME_LOOK } from '../render/glider.js';
import { COCKPIT_SUN } from '../render/sailplaneMesh.js';
import { GLIDER_LOOK_WGSL, COAT, LOOK } from '../render/gliderLook.js';
import { pilotSkinWgsl } from '../render/gliderPilot.js';
import { SLOT } from '../render/gliderMesh.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const first = (...a) => a[0];   // a vecNf read as one channel

test('the gelcoat mirrors what the airframe puts there (the fuselage in the wing root) over the world, by its share; less of it where the skin is occluded', () => {
  const ret = (near, ao = 1) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').expr('return ', { diff: 0, glint: 0, satin: 0, fc: 0.5, envSkyline: () => 0.2, R: 0, dim: 0, vec3f: first, near, ao });
  assert.ok(Math.abs(ret({ rgb: 0.9, a: 1 }) - 0.45) < 1e-9, 'all the fuselage where it fills the mirror');
  assert.ok(Math.abs(ret({ rgb: 0.9, a: 0 }) - 0.1) < 1e-9, 'the world where it does not');
  assert.ok(Math.abs(ret({ rgb: 0.9, a: 0 }, 0) - 0.1 * COAT.aoMirror) < 1e-9 && COAT.aoMirror < 0.6, 'the mirror dims in a fully occluded corner');
  // the sailplane's call passes the vertex's baked occlusion, and the solid pass takes the sky's light by it
  assert.equal(wgslScope(W, 'col = gelcoat(v.world').args('gelcoat(', { v: { world: 0, ao: 'AO' } }, [7])[7], 'AO');
  const S = wgslScope(W, '@fragment fn fsSolid('), sky = S.expr('skyAdd = ', { groundBounce: () => 0.5, n: { y: 0 }, v: { ao: 0.4 } });
  assert.ok(Math.abs(sky - 0.2) < 1e-9, `the ground's bounce occluded: ${sky}`);
  assert.equal(S.expr('skyMul *= ', { v: { ao: 0.4 } }), 0.4, 'and the sky\'s light');
});

test('the gelcoat\'s polish climbs toward grazing slower than a chrome\'s: under 0.3 at 45°, over 0.6 at 75°', () => {
  const fc = (deg) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').expr('let fc = ', { dot: () => Math.cos(deg * Math.PI / 180), n: 0, nm: 0, V: 0, cc: 1 });
  assert.ok(fc(0) === COAT.f0 && fc(45) < 0.3 && fc(75) > 0.6, `${fc(0)}, ${fc(45).toFixed(3)}, ${fc(75).toFixed(3)}`);
});

test('the ailerons\' normals turn with their deflection (the light on a moving aileron changes)', () => {
  const S = wgslScope(W, 'let dA = ');
  const n = S.expr('\n    n = ', { n: { x: 0, y: 1, z: 0 }, dA: 0.3, cos: Math.cos, sin: Math.sin });
  assert.ok(Math.abs(n[1] - Math.cos(0.3)) < 1e-9 && Math.abs(n[2] + Math.sin(0.3)) < 1e-9, `${n}`);
});

test('the panel\'s instrument screws are painted: dull steel heads, their slot dark', () => {
  const alb = (slot) => wgslScope(W, 'let crinkle = (gn(q').expr('\n      alb = ', { alb: 0.05, screw: 1, slot, vec3f: first });
  assert.ok(Math.abs(alb(0) - 0.3) < 1e-9, 'the head'); assert.ok(Math.abs(alb(1) - 0.02) < 1e-9, 'the slot');
});

// the shaders' value noise (render/gliderLook.js gh, gn) in JS, scalar
const fr = (x) => x - Math.floor(x);
const gh = ([x, y]) => { let q = [fr(x * 0.1031), fr(y * 0.1031), fr(x * 0.1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33);
  q = q.map((c) => c + d); return fr((q[0] + q[1]) * q[2]); };
const gn = ([x, y]) => { const i = [Math.floor(x), Math.floor(y)], f = [fr(x), fr(y)], u = f.map((c) => c * c * (3 - 2 * c)), m = (a, b, t) => a + (b - a) * t;
  return m(m(gh(i), gh([i[0] + 1, i[1]]), u[0]), m(gh([i[0], i[1] + 1]), gh([i[0] + 1, i[1] + 1]), u[0]), u[1]); };

test('the canopy\'s frame round the opening (its gelcoat code, c its depth from the edge): an aged off-white gelcoat under the acrylic, '
  + 'matte (never a polished tube); a grime line by the seal, grime streaks and thin scuffs on the lip only; the wall under it the cockpit\'s grey, darker the deeper it runs', () => {
  const at = (dep, noise = () => 0, z = 0) => { const S = wgslScope(W, 'let fk = u32(round(v.uc.x));');
    const env = { v: { uc: { y: dep }, lp: { x: 0.3, y: -0.08, z } }, aa: 1e-4, gn: noise, vec2f: (...a) => a, vec3f: first };
    const L = S.lets(['dep', 'onLip', 'occ', 'along', 'streak', 'grime', 'sc', 'chip'], env), alb0 = S.expr('var alb = ', { ...env, ...L }), alb = S.expr('alb = ', { ...env, ...L, alb: alb0 });
    const { lit, cc } = S.lets(['lit', 'cc'], { ...env, ...L, alb });
    return { ...L, alb, lit, cc }; };
  const seal = at(FRAME_LOOK.edgeM[0]), lip = at(FRAME_LOOK.edgeM[1] + 0.001), face = at(FRAME_LOOK.faceM), wall = at(FRAME_LOOK.wallM * 1.5);
  assert.ok(lip.alb < LOOK.gelcoat[0] * 0.6 && lip.alb > 0.3, `the lip's aged off-white ${lip.alb.toFixed(3)} under the skin's ${LOOK.gelcoat[0]}`);
  assert.ok(wall.alb < 0.6 * lip.alb && wall.alb > 0.1, `the wall the cockpit's grey ${wall.alb.toFixed(3)}`);
  assert.ok(seal.grime > 0.8 && seal.alb < 0.4 * lip.alb, `the grime line by the seal: ${seal.alb.toFixed(3)}`);
  assert.ok(Math.abs(lip.lit - COCKPIT_SUN.glass) < 1e-9, 'the lip lit through the smoked acrylic');
  assert.ok(lip.cc <= 0.12 && lip.cc >= 0.1 && lip.cc > 2 * face.cc && face.cc <= FRAME_LOOK.wallCoat + 1e-9 && FRAME_LOOK.rough >= 0.6,
    `a weak sheen on the lip ${lip.cc.toFixed(3)}, the face matte ${face.cc.toFixed(3)}, the gelcoat rough ${FRAME_LOOK.rough}`);
  assert.ok(Math.abs(wall.occ - FRAME_LOOK.occ[2]) < 1e-9 && wall.lit < face.lit && face.lit < lip.lit, `darker down the face ${face.lit.toFixed(3)} and the walls ${wall.lit.toFixed(3)}`);
  // the streaks and scuffs on the lip only: at the noise's peak the lip chipped and streaked, the wall neither
  const peakLip = at(FRAME_LOOK.lipM * 0.6, () => 1), peakWall = at(FRAME_LOOK.wallM, () => 1);
  assert.ok(peakLip.chip === 1 && peakLip.grime > 0.5 && peakWall.chip === 0 && peakWall.grime === 0,
    `chipped ${peakLip.chip} and streaked ${peakLip.grime} on the lip; the wall ${peakWall.chip}, ${peakWall.grime}`);
  assert.ok(peakLip.alb < lip.alb, 'a chip darker than the gelcoat round it');
  // the grime in streaks along the edge, never dots: with the shaders' noise its patches run far longer along the edge than across it
  const runs = (vals, step) => { let n = 0; for (let i = 1; i < vals.length; i++) if ((vals[i] > 0.3) !== (vals[i - 1] > 0.3)) n++; return vals.length * step / Math.max(n, 1); };
  let along = 0, across = 0;
  for (let k = 0; k < 8; k++) {
    along += runs(Array.from({ length: 1500 }, (_, i) => at(0.016 + 0.001 * k, gn, i * 0.001).streak), 0.001);
    across += runs(Array.from({ length: 1500 }, (_, i) => at(0.012 + i * 0.00006, gn, 0.37 * k).streak), 0.00006);
  }
  assert.ok(along > 4 * across, `the streaks ${(along / 8 * 1000).toFixed(1)} mm long along the edge, ${(across / 8 * 1000).toFixed(1)} mm across`);
  // the scuffs thin streaks along the edge as on a rubbed canopy rim, never blotchy chips: each mark far longer than wide, hairline
  // across (the mean length of the runs where a scuff shows, along the edge and across it)
  const chipAt = (dep, z) => wgslScope(W, 'let fk = u32(round(v.uc.x));').lets(['dep', 'onLip', 'along', 'sc', 'chip'], { v: { uc: { y: dep }, lp: { x: 0.3, y: -0.08, z } }, aa: 1e-4, gn, vec2f: (...q) => q }).chip;
  const onRun = (vals, step) => { let on = 0, n = 0; for (let i = 0; i < vals.length; i++) if (vals[i] > 0.3) { on++; if (i === 0 || vals[i - 1] <= 0.3) n++; } return n ? on * step / n : 0; };
  const sAlong = onRun(Array.from({ length: 400 }, (_, i) => chipAt(0.012, i * 0.002)), 0.002);
  const sAcross = onRun(Array.from({ length: 500 }, (_, i) => chipAt(0.004 + i * 0.00005, 0.137)), 0.00005);
  assert.ok(sAlong > 0 && sAcross > 0 && sAlong > 10 * sAcross && sAcross < 0.0015, `the scuffs ${(sAlong * 1000).toFixed(1)} mm along the edge, ${(sAcross * 1000).toFixed(2)} mm across`);
});

test('the compass glass carries the sun\'s tight glint over its card', () => {
  const col = wgslScope(W, 'let env = envAt(R); let envL').expr('col = face + ', { face: 0, env: 0, envL: 0, fr: 1, dot: () => 1, vec3f: first, ggxSpec: () => 1,
    normalize: (a) => a, F: { sun: { xyz: 0 } }, n: 0, V: 0, sunPerp: () => 1 });
  assert.equal(col, COMPASS_GLASS.share);
});

test('the sailplane\'s tub, handles, seat and stick sit in the sills\' shade; the wing and the wool do not', () => {
  const inShade = (slot) => wgslScope(W, 'let aa = max(length(fwidth(lp))').cond(`v.slot == ${SLOT.cockpit}u`, { v: { slot, uc: { x: 0 } } });
  for (const s of ['cockpit', 'knob', 'seat', 'frame']) assert.equal(inShade(SLOT[s]), true, s);
  for (const s of ['sailWing', 'wool', 'panel']) assert.equal(inShade(SLOT[s]), false, s);
});

test('the seated sailplane pilot takes the sills\' shade on the sun', () => {
  const vis = wgslScope(SKIN, '// the sailplane\'s pilot: the white cockpit').expr('sunVis *= ', { sunVis: 1, cockpitSun: () => 0.3, v: { lp: 0 }, vec3f: first, dot: () => 0, c0: 0, c1: 0, c2: 0, s: 0 });
  assert.equal(vis, 0.3);
});

test('the hang glider pod\'s back panel: its centre seams a darker welt, the nylon\'s weave up close, the back\'s soft sheen', () => {
  const alb = (cseam, weaveP) => wgslScope(W, 'let weaveP = ').expr('alb *= ', { alb: 1, cseam, weaveP });
  assert.ok(Math.abs(alb(1, 0) - 0.55) < 1e-9, `the seam ${alb(1, 0)}`);
  assert.ok(Math.abs(alb(0, 0.5) - (1 + POD_CLOTH.weave * 0.5)) < 1e-9, 'the weave');
  const sheen = wgslScope(W, '// the sides\' matte Cordura against').args('shadeM(', { bk: 0 }, [5])[5];
  assert.equal(sheen, +POD_FOLD.sheen.toFixed(4));
});

test('the hang glider pod\'s back is pulled by the straps: creases near their anchor, none down the leg bag nor on the belly; the kit dark, its piping a shade over it', async () => {
  const { POD_SIDE } = await import('../render/glider.js');
  const S = () => wgslScope(W, 'let pullK = ');
  const at = (z, back = true) => { const ends = { z: -0.3 }; const s = S(); const L = s.lets(['pullK', 'pull'], { lp: { x: 0.1, z }, ends, back, gn: () => 0.3, vec2f: first, abs: Math.abs });
    return { ...L, h: s.expr('let h = ', { ...L, gn: () => 0.5, vec2f: first, lp: { z, x: 0.1 }, ang: 0, near: 1, web: 0, fore: 0, bindT: 1, aa: 1, dBody: 1, dTongue: 1, bkSlot: 0, rib: 0, under: 0, noseF: 0 }) }; };
  const sh = at(-0.25);
  assert.ok(sh.pullK > 0.8 && Math.abs(sh.pull) > 0, `by the shoulders ${sh.pullK.toFixed(2)}`);
  assert.ok(at(1.2).pullK < 0.05, 'down the leg bag');
  assert.equal(at(-0.25, false).pullK, 0, 'the belly');
  assert.ok(Math.abs(sh.h) > 0, 'the crease reaches the normal');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(POD_SIDE.side) < 0.06 && lum(POD_SIDE.pipe) > lum(POD_SIDE.side) && lum(POD_SIDE.tapeC) - lum(POD_SIDE.side) < 0.06, 'dark sides, the piping and the zip\'s tapes a shade over them, never pale');
});

test('the paraglider\'s lower skin carries its line tabs: a doubled patch on every second rib at each line row, the cloth gathered toward it; none on the top skin', async () => {
  const { CANOPY } = await import('../render/glider.js');
  const at = (fcv, c, s, top = false) => wgslScope(W, 'let tx = select(').lets(['tx', 'ty', 'tab', 'gather'], {
    fc: fcv, c, s, cw: 0.24, ch: 2.0, top, aa: 1e-4, u32: (x) => x, round: Math.round, length: (v) => Math.hypot(...v), atan2: Math.atan2, vec2f: (...a) => a });
  const sEven = -1;   // the wing's tip: rib index 0 (even, load-bearing)
  const on = at(0.0, CANOPY.tabC[1], sEven);
  assert.equal(on.tab, 1, 'on a load-bearing rib at the B row');
  assert.ok(Math.abs(on.gather) >= 0, 'the gather defined there');
  assert.equal(at(0.0, (CANOPY.tabC[1] + CANOPY.tabC[2]) / 2, sEven).tab, 0, 'between the rows');
  assert.equal(at(0.5, CANOPY.tabC[1], sEven).tab, 0, 'mid cell');
  assert.equal(at(0.0, CANOPY.tabC[1], sEven, true).tab, 0, 'not on the top skin');
  const { PARA } = await import('../render/paraMesh.js');
  const ribS = (i) => 2 * i / PARA.cells - 1;   // the wing's place on rib i (0 the tip)
  assert.equal(at(0.0, CANOPY.tabC[1], ribS(1)).tab, 0, 'none on an odd rib (it carries no lines)');
  assert.equal(at(0.0, CANOPY.tabC[1], ribS(3)).tab, 0, 'none on the next odd rib');
  assert.equal(at(0.0, CANOPY.tabC[1], ribS(2)).tab, 1, 'on the next even rib');
  const alb = wgslScope(W, 'let tx = select(').expr('alb *= ', { tab: 1 }); assert.ok(Math.abs(alb - (1 - CANOPY.tabDark)) < 1e-9, 'its doubled cloth darker');
});

test('the yaw string\'s tape is clear film: the blue sky reads through it with its own colour, never a grey tab', () => {
  const sky = [0.2, 0.35, 0.7], lum = 0.2126 * sky[0] + 0.7152 * sky[1] + 0.0722 * sky[2];
  const film = sky.map((c) => c * FRAME_LOOK.through * (1 - FRAME_LOOK.frost) + lum * FRAME_LOOK.through * FRAME_LOOK.frost);
  const sat = (c) => c[2] / c[0];
  assert.ok(sat(film) > 0.6 * sat(sky) && film[2] > 0.85 * sky[2], `the sky through the tape ${film.map((c) => c.toFixed(3))} (sky ${sky})`);
});
