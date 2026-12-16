// The sailplane pilot's sculpted head (v2/render/pilotHead.js) in place of the figure's low-poly face and moulded hat: a real
// profile, the cap standing off the skull with a pre-curved brim, wrap sunglasses on the nose clear of the face; the figure's head
// cut where the sculpted one covers it; the head carried by the figure's head rows and drawn only with the figure; the brim's shade
// on the face; and the gliders' glass and film mirroring the world (the canopy's and the Mylar's env call sites).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { headAt, capAt, brimAt, lensAt, earAt, aboveNeckCut, spline, FRONT, NOSE, CAP_FORM, SHADES, EAR, NECK_CUT, JOINT, SCALE, HEAD_LOOK, BRIM_SHADE } from '../render/pilotHead.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { GLIDER_WGSL, drawsHead } from '../render/glider.js';
import { pilotSkinWgsl, PILOT_LOOK } from '../render/gliderPilot.js';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { sailMesh, verts } from './helpers/sailplane.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const grid = (f, n = 48) => { const out = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) out.push(f(i / n, j / n)); return out; };
const HEAD = grid(headAt, 96);

test('the head is a man\'s: 0.20 to 0.23 m chin to crown, 0.14 to 0.17 m wide, 0.19 to 0.22 m deep; the nose stands 1.5 cm or more off the face, the chin ahead of the throat', () => {
  const ys = HEAD.map((p) => p[1]), xs = HEAD.map((p) => p[0]), zs = HEAD.map((p) => p[2]);
  const chin = Math.min(...HEAD.filter((p) => p[2] > 0.09).map((p) => p[1]));
  const tall = Math.max(...ys) - chin, wide = Math.max(...xs) - Math.min(...xs), deep = Math.max(...zs.filter((z, k) => ys[k] > 0.08)) - Math.min(...zs);
  assert.ok(tall > 0.2 && tall < 0.23, `tall ${tall.toFixed(3)}`); assert.ok(wide > 0.14 && wide < 0.17, `wide ${wide.toFixed(3)}`); assert.ok(deep > 0.19 && deep < 0.22, `deep ${deep.toFixed(3)}`);
  const tip = Math.max(...HEAD.filter((p) => Math.abs(p[1] - 0.05) < 0.004).map((p) => p[2]));
  assert.ok(tip - spline(FRONT, 0.05) >= 0.015, `the nose ${(tip - spline(FRONT, 0.05)).toFixed(3)} m out`);
  assert.ok(spline(FRONT, 0.012) - spline(FRONT, -0.03) > 0.05, 'the chin over the throat');
  assert.ok(Math.max(...NOSE.map((k) => k[1])) > 0.02, 'a nose');
});

test('the cap stands off the skull everywhere over its band (no skin through the crown); its brim reaches 6 to 8 cm and droops at its ends', () => {
  // the crown's distance from its centre along each direction, against the skull's
  let through = 0;
  for (const p of HEAD) {
    const C = CAP_FORM.c, a = Math.atan2(p[0], p[2] - C[2]), band = (CAP_FORM.band[0] + CAP_FORM.band[1]) / 2 + (CAP_FORM.band[0] - CAP_FORM.band[1]) / 2 * Math.cos(a);
    if (p[1] < band + 0.004) continue;
    let best = null, bd = Infinity;
    for (let j = 0; j <= 60; j++) { const q = capAt(a / (2 * Math.PI) + 0.5, j / 60), d = Math.abs(q[1] - p[1]); if (d < bd) { bd = d; best = q; } }
    if (Math.hypot(p[0], p[2] - C[2]) > Math.hypot(best[0], best[2] - C[2]) - 0.002) through++;
  }
  assert.equal(through, 0, `${through} skull points through the crown`);
  const mid = brimAt(0.5, 1, true), root = brimAt(0.5, 0, true), end = brimAt(0.02, 1, true);
  const reach = mid[2] - root[2];
  assert.ok(reach > 0.06 && reach < 0.08, `the brim's reach ${reach.toFixed(3)}`);
  assert.ok(mid[1] - end[1] > 0.012, `its ends droop ${(mid[1] - end[1]).toFixed(3)} m under its middle (a pre-curved brim, never a flat ruler)`);
  assert.ok(brimAt(0.5, 0, true)[1] - brimAt(0.5, 0, false)[1] >= 0.003, 'a brim with its thickness');
});

test('the sunglasses wrap round the face clear of it: the lens ahead of the eyes and the nose\'s bridge, its ends past the face\'s sides', () => {
  const face = (y, x) => { let z = -1; for (const p of HEAD) if (Math.abs(p[1] - y) < 0.003 && Math.abs(p[0] - x) < 0.004) z = Math.max(z, p[2]); return z; };
  for (let i = 0.05; i <= 0.95; i += 0.05) for (const j of [0, 0.5, 1]) {
    const l = lensAt(i, j), f = face(l[1], l[0]);
    assert.ok(f < 0 || l[2] - f > 0.002, `the lens at ${i.toFixed(2)}, ${j} clear of the face (${(l[2] - f).toFixed(4)})`);
  }
  const eye = lensAt(0.5 + Math.asin(0.033 / SHADES.rx) / (2 * SHADES.end), 0.5);
  assert.ok(Math.abs(eye[1] - 0.088) < 0.01, 'over the eyes\' height');
  assert.ok(Math.abs(lensAt(1, 0.5)[0]) > 0.075 && lensAt(1, 0.5)[2] < 0.06, 'wrapped round to the temples');
  const ear = earAt(0, 0, 1); assert.ok(ear[0] > EAR.c[0] && ear[1] < CAP_FORM.band[0], 'the ear on the head\'s side under the cap');
});

test('the figure\'s own head is cut where the sculpted head takes its place: the shader\'s line is the rule, the shoulders and the arms never cut, the sculpted neck below the cut', async () => {
  const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
  const B = asset.json.bones, part = asset.json.parts.find((p) => p.name === PILOT_LOOK.o.sex);
  let wrong = 0, head = 0;
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); let dom = 0; for (let q = 0; q < 4; q++) if (v.w[q] > v.w[dom]) dom = q;
    if (!aboveNeckCut(v.p)) continue;
    if (/^Head$|neck/.test(B[v.j[dom]])) head++; else wrong++;
  }
  assert.ok(head > 500 && wrong === 0, `${head} head points cut, ${wrong} others`);
  const cut = (bp, capped = 1) => wgslScope(SKIN, '// the capped pilot\'s own head').cond('INS[I + 11u].w > 0.5 && v.bp.y > ', { INS: Array.from({ length: 16 }, () => ({ w: capped })), I: 0, v: { bp: { x: bp[0], y: bp[1], z: bp[2] } } });
  for (const bp of [[0, NECK_CUT.y + 0.01, 0], [0.09, NECK_CUT.y + 0.05, 0], [0.09, NECK_CUT.y + 0.07, 0], [0.2, 1.5, 0]]) assert.equal(!!cut(bp), aboveNeckCut(bp), `${bp}`);
  assert.equal(!!cut([0, 1.7, 0], 0), false, 'a helmet\'s pilot keeps the figure\'s head');
  const rig = createFigureRig(asset.json, createClips(asset));
  assert.deepEqual([...rig.joints(PILOT_LOOK.o.sex)[B.indexOf('Head')]], [...JOINT], 'the head joint');
  assert.ok(Math.abs(rig.scale(PILOT_LOOK.o.sex) - SCALE) < 0.002, 'the figure\'s scale');
  assert.ok(Math.min(...HEAD.map((p) => p[1])) < (NECK_CUT.y - JOINT[1]) * SCALE - 0.015, 'the sculpted neck runs down past the cut');
});

test('the head is the sailplane\'s own run, drawn with the figure only (never round the eye in it), carried by the head\'s rows', () => {
  const M = sailMesh(), H = M.runs.head, slots = new Set();
  for (let k = H.first; k < H.first + H.count; k++) slots.add(M.data[k * VF + 6]);
  assert.deepEqual([...slots].sort(), [SLOT.face, SLOT.capCloth, SLOT.shades].sort());
  for (const r of ['near', 'proxy', 'mid', 'far']) assert.ok(M.runs[r].first + M.runs[r].count <= H.first || M.runs[r].first >= H.first + H.count, `not in ${r}`);
  assert.equal(drawsHead(M.runs, true, false), true); assert.equal(drawsHead(M.runs, false, false), false); assert.equal(drawsHead(M.runs, true, true), false);
  const inHead = (sl) => wgslScope(W, '@vertex fn vs(').lets(['sl', 'inHead'], { slot: sl, u32: (x) => Math.floor(x) }).inHead;
  for (const s of ['face', 'capCloth', 'shades', 'helmet', 'visor']) assert.equal(inHead(SLOT[s]), true, s);
  for (const s of ['sailBody', 'seat', 'glove']) assert.equal(inHead(SLOT[s]), false, s);
});

test('the brim shades the face under it from a high sun ahead, never from a sun behind; the sky over the brow dimmed', () => {
  const shade = (hp, s) => { if (s[1] <= 0.02 || hp[1] >= BRIM_SHADE.y) return 0; const S = wgslScope(W, 'fn pilotBrim('), env = { hp: { x: hp[0], y: hp[1], z: hp[2] }, sH: { x: s[0], y: s[1], z: s[2] }, max: Math.max, sqrt: Math.sqrt, abs: Math.abs };
    const L = S.lets(['t', 'qx', 'qz', 'u', 'reach'], env); return S.expr('return ', { ...env, ...L }); };
  const n = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  assert.ok(shade([0, 0.09, 0.11], n([0, 1, 0.3])) > 0.9, 'the eyes under a high sun ahead');
  assert.equal(shade([0, 0.09, 0.11], n([0, 1, -0.8])), 0, 'a sun behind');
  assert.ok(shade([0, 0.0, 0.1], n([0, 0.6, 1])) === 0, 'the chin under a low sun ahead');
  const sky = (y) => wgslScope(W, 'sunVis *= 1.0 - pilotBrim(lp, sH);').expr('skyMul *= ', { skyMul: 1, lp: { y, z: 0.1 } });
  assert.ok(Math.abs(sky(0.09) - (1 - BRIM_SHADE.sky)) < 1e-9 && sky(0.0) === 1, 'the brow\'s sky dimmed, the chin\'s not');
});

test('the gliders\' glass and film mirror the world: the canopy\'s outer face and the hang glider\'s Mylar take envSkyline along R', () => {
  const env = 0.37;
  const g = wgslScope(W, 'let ci = clamp(abs(dot(n, V))').lets(['env1', 'env0', 'env'], { abs: Math.abs, dot: () => env, n: 0, V: 0, clamp: (x, a, b) => Math.min(b, Math.max(a, x)), sqrt: Math.sqrt, max: Math.max, envSkyline: () => env, reflect: () => 0, levelView: () => 0, R: 0, Rl: 0, lobe: 0, low: 0, fb: 0, fr2: 0.5, vec3f: (...a) => a[0] });
  assert.equal(g.env, env, 'the canopy\'s mirror is the world along R');
  const refl = wgslScope(W, 'let ci = clamp(abs(dot(n, V))').expr('refl = ', { env, fr2: 0.5, ggxSpec: () => 0, sunPerp: () => 0, n: 0, V: 0, s: 0, vec3f: (...a) => a[0] });
  assert.ok(Math.abs(refl - env * 0.5) < 1e-9, 'its reflection carries that mirror by Fresnel');
  const film = wgslScope(W, '// the Mylar film over the scrim').expr('col = ', { col: 0, fF: 0.5, envSkyline: () => env, reflect: () => 0, V: 0, n: 0, ggxSpec: () => 0, sun: 0, sunPerp: () => 0, vec3f: (...a) => a[0] });
  assert.ok(Math.abs(film - env * 0.5) < 1e-9, `the Mylar's gloss is the world along R: ${film}`);
});

test('the head\'s look: a tanned skin, dark hair, the lens a mirror over smoke, the collar round the neck', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(HEAD_LOOK.skin[0] > HEAD_LOOK.skin[1] && HEAD_LOOK.skin[1] > HEAD_LOOK.skin[2] && lum(HEAD_LOOK.skin) < 0.3, 'a tan, never a pale figurine\'s beige');
  assert.ok(lum(HEAD_LOOK.hairCol) < 0.03 && lum(HEAD_LOOK.lens.smoke) < 0.01 && HEAD_LOOK.lens.f0 >= 0.2, 'dark hair, a mirrored lens');
  assert.ok(HEAD_LOOK.collar.y[1] > HEAD_LOOK.collar.y[0], 'the collar higher at the nape');
});

test('what the gloss mirrors under the horizon is the lake as the game\'s water shows it (its wind waves\' Fresnel, deep blue to the horizon), never the sky\'s near-white', async () => {
  const { GLIDER_LOOK_WGSL, LOOK } = await import('../render/gliderLook.js');
  const fres = (d) => wgslScope(GLIDER_LOOK_WGSL, 'fn lakeFresnel(').expr('return ', { d, min: Math.min, pow: Math.pow });
  assert.ok(fres(0) < 0.4 && fres(0.05) < 0.3 && fres(1) < 0.03, `${fres(0).toFixed(3)} at the horizon`);
  assert.ok(LOOK.slope > 0.1 && LOOK.slope < 0.3, 'a wind sea\'s slope');
  const first = (...a) => a[0];
  for (const fn of ['fn envAt(', 'fn envSkyline(']) {
    const S = wgslScope(GLIDER_LOOK_WGSL, fn), env = { skyMirror: () => 1, normalize: (a) => a, vec3f: first, R: { x: 1, y: -0.1, z: 0 }, LIGHT: { sky: { rgb: 0 }, sun: { rgb: Math.PI } }, PI: Math.PI,
      lakeFresnel: () => 0.25, max: Math.max, mix: (a, b, t) => a + (b - a) * t, shoreLand: () => 0, smoothstep: () => 0, ringOf: () => ({}), skylineAt: () => 0, ringAt: () => 0, gn: () => 0,
      fwidth: () => 0, length: () => 0, haze: 0, sh: 0, ridge: 1, soft: 0.01, m: 0, hillsM: 0, r: {}, lit: 1, sky: 1, d: 0.1, fw: 0 };
    const lake = S.expr('let lake = ', env);
    assert.ok(Math.abs(lake - (LOOK.lake[0] + 0.25)) < 1e-9, `${fn} reads the lake's own Fresnel: ${lake}`);
  }
});

test('the sun reaches the pilot\'s head over the sills through the smoked acrylic, not around it', async () => {
  const { COCKPIT_SUN_WGSL, COCKPIT_SUN, CANOPY } = await import('../render/sailplaneMesh.js');
  const v = (y, z) => wgslScope(COCKPIT_SUN_WGSL, 'fn cockpitSun(').expr('if (p.y >= s0.x) { return ', { p: { y, z }, s0: { x: 0, z: 0.4 }, select: (a, b, c) => (c ? b : a) });
  assert.equal(v(0.2, (CANOPY.z0 + CANOPY.z1) / 2), COCKPIT_SUN.glass, 'under the bubble');
  assert.equal(v(0.6, (CANOPY.z0 + CANOPY.z1) / 2), 1, 'over it');
  assert.equal(v(0.2, CANOPY.z0 - 0.1), 1, 'ahead of the canopy');
});

test('the whole trailing edge is hinged: the flaps inboard of the ailerons carry the hinge\'s slot and tape, a gap between the panels; none at the root', async () => {
  const { SAIL_FLAP, SAIL_AIL } = await import('../render/glider.js');
  const outer = (au) => wgslScope(W, 'let hinge = (c - ').lets(['hinge', 'outer'], { c: 0.9, ch: 1, au }).outer;
  assert.equal(outer((SAIL_FLAP.span[0] + SAIL_AIL.span[0]) / 2), 1, 'the flap');
  assert.equal(outer((SAIL_AIL.span[0] + SAIL_AIL.span[1]) / 2), 1, 'the aileron');
  assert.equal(outer(SAIL_FLAP.span[0] - 0.02), 0, 'the root');
  assert.ok(SAIL_FLAP.span[1] === SAIL_AIL.span[0] && SAIL_FLAP.gapM > 0.002, 'the flap runs to the aileron, a gap between');
});

test('every pilot keeps their colours (a blue jacket over khaki trousers, never one grey); a crash\'s needles fall brown-green, never black specks nor pale dots; its spray grey-blue, never snow-white', async () => {
  const { STAND_IN, MOTE_ALB } = await import('../render/glider.js');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], chroma = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
  assert.ok(chroma(STAND_IN.top) > 0.6 && STAND_IN.top[2] > STAND_IN.top[0], `a blue jacket (${STAND_IN.top.map((x) => x.toFixed(3))})`);
  assert.ok(chroma(STAND_IN.trouser) > 0.25 && STAND_IN.trouser[0] > STAND_IN.trouser[2] && lum(STAND_IN.trouser) > 1.3 * lum(STAND_IN.top), 'khaki trousers, lighter than the jacket');
  const [r, g, b] = MOTE_ALB[1];
  assert.ok(lum(MOTE_ALB[1]) > 0.08 && lum(MOTE_ALB[1]) < 0.2 && g >= r && r > 1.5 * b, `the needles brown-green (${MOTE_ALB[1]})`);
  assert.ok(lum(MOTE_ALB[3]) < 0.7 && MOTE_ALB[3][2] > MOTE_ALB[3][0], `the spray grey-blue (${MOTE_ALB[3]})`);
});

test('the hang glider\'s leg bag carries its compression straps in the webbing\'s grey, a ladder lock on each side; none between them nor under the belly', async () => {
  const { POD_STRAP } = await import('../render/glider.js');
  const at = (z, ny = 0.5, x = 0.05) => { const S = wgslScope(W, 'let legStrap = '), env = { lp: { x, z }, nw: { y: ny }, aa: 1e-4, gband: (d, w) => (Math.abs(d) < w ? 1 : 0), smoothstep: (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); },
    vec2f: (...a) => a, rbox: (q, b) => Math.max(Math.abs(q[0]) - b[0], Math.abs(q[1]) - b[1]), shoulder: 0, chest: 0 };
    return { ...S.lets(['legStrap', 'lad', 'ladder', 'web'], env) }; };
  assert.equal(at(POD_STRAP.z[0]).web, 1, 'the first strap'); assert.equal(at(POD_STRAP.z[1]).web, 1, 'the second');
  assert.equal(at((POD_STRAP.z[0] + POD_STRAP.z[1]) / 2).web, 0, 'none between');
  assert.equal(at(POD_STRAP.z[0], -0.6).legStrap, 0, 'none under the belly');
  assert.equal(at(POD_STRAP.z[0], 0, POD_STRAP.buckleX).ladder, 1, 'the ladder lock on the side');
  const alb = wgslScope(W, 'metalA, bk);').expr('alb = ', { alb: 1, ladder: 1, mix: (a, b, t) => a + (b - a) * t, vec3f: (...a) => a[0] });
  assert.ok(alb < 0.05, 'a black buckle');
});

test('the wing grows out of the fuselage through a root fairing (Blender\'s): a fillet over and under the wing from its skin round to the body\'s side, none at the leading edge', async () => {
  const { bodyAt, bulgeAt, wingAt, WING } = await import('../render/sailplaneMesh.js');
  // the skin's half width at height y over the section at z (the figures' superellipse), and how far a point stands out of it
  const half = (z, y) => { const b = bodyAt(z), h = y > b.yc ? b.top + bulgeAt(z) : b.low; return b.a * Math.max(0, 1 - Math.min(1, Math.abs(y - b.yc) / h) ** b.e) ** (1 / b.e); };
  const body = verts(sailMesh(), 'near').filter((v) => v.slot === SLOT.sailBody && v.p[0] > 0);
  const at = (c, dz = 0.03) => { const z = wingAt(0, c, true)[2]; return body.filter((v) => Math.abs(v.p[2] - z) < dz && v.p[0] > half(v.p[2], v.p[1]) + 0.004 && Math.abs(v.p[1] - WING.y) < 0.25); };
  const mid = at(0.5), le = at(0, 0.005);
  const out = Math.max(...mid.map((v) => v.p[0] - half(v.p[2], v.p[1])));
  const top = wingAt(0, 0.5, true)[1], low = wingAt(0, 0.5, false)[1];
  assert.ok(out > 0.03, `the fillet spans out from the body ${out.toFixed(3)} m`);
  assert.ok(mid.some((v) => v.p[1] > top + 0.02) && mid.some((v) => v.p[1] < low - 0.02), 'up the body\'s side over the wing, down it under');
  assert.ok(le.every((v) => v.p[0] - half(v.p[2], v.p[1]) < 0.01), 'none at the leading edge');
});
