// The gliders as real kit from the wingtip camera (v2/render/glider.js, gliderLook.js, pilotHead.js, sailplaneMesh.js, gliderPilot.js):
// the sailplane's canopy a near-black smoked bubble with the world's light in it, its gelcoat mirroring the ground under it, the
// pilot's face shaded in its hollows and lit through the acrylic, the pilot drawn with the sculpted head carried by the figure's head;
// the hang glider's webbing black nylon, its pod gathered at the straps, its helmet vented; the crash's slack sail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, SAIL_GLASS, WEB, POD_FOLD, POD_STRAP, HELMET, HANG_FOLD, solidRuns, SEAT_CHUTE } from '../render/glider.js';
import { GLIDER_LOOK_WGSL, LOOK, GROUND } from '../render/gliderLook.js';
import { FACE_AO, FRONT, LIPS, spline } from '../render/pilotHead.js';
import { buildSailMesh, filletAt, COCKPIT_SUN, SEAT_BACK, seatPt, bodyAt } from '../render/sailplaneMesh.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { pilotSkinWgsl, SUIT } from '../render/gliderPilot.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const first = (...a) => a[0];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const rbox = (p, b, r) => { const q = [Math.abs(p[0]) - b[0] + r, Math.abs(p[1]) - b[1] + r]; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - r; };

test('the canopy from outside: near black head on (two faces of acrylic, no floor), the pilot dim behind the smoke, the sky\'s blue mirrored weakly, its body a grey-green', () => {
  const S = (ci) => wgslScope(W, 'let ci = clamp(abs(dot(n, V))').lets(['ci', 'ct', 'rs', 'rp', 'fa', 'smoke', 'fr2'], { dot: () => ci, n: 0, V: 0 });
  const head = S(1);
  assert.ok(head.fr2 > 0.07 && head.fr2 < 0.085, `head on ${head.fr2.toFixed(3)}: the acrylic's own two faces`);
  assert.ok(S(Math.cos(80 * Math.PI / 180)).fr2 > 0.4, 'toward grazing a mirror: the sky\'s streak along the bubble\'s turn');
  const a = wgslScope(W, 'let ci = clamp(abs(dot(n, V))').expr('\n    a = ', { smoke: SAIL_GLASS.smoke, fr2: head.fr2, clamp: (x, l, h) => Math.min(h, Math.max(l, x)) });
  assert.ok(a > 0.85, `the cockpit behind the pane at ${((1 - a) * 100).toFixed(0)} % (the pilot dim)`);
  // the mirrored sky: a saturated blue in, its colour kept only at SAIL_GLASS.blue over its brightness
  const blue = [0.1, 0.3, 0.9], L = lum(blue);
  const env = [0, 1, 2].map((c) => wgslScope(W, 'let env0 = envSkyline(R);').expr('let env = ', { env0: blue[c], dot: () => L, vec3f: first }));
  const chroma = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
  assert.ok(chroma(env) < 0.6 * chroma(blue), `the sky's blue weak in it (${env.map((x) => x.toFixed(3))})`);
  assert.ok(SAIL_GLASS.tint[1] >= SAIL_GLASS.tint[0] && SAIL_GLASS.tint[1] > SAIL_GLASS.tint[2], 'a grey-green acrylic');
});

test('the gelcoat mirrors the ground under the craft over land (stands, meadows, rock), never one flat tone; the lake mirrors the shore at its depth', () => {
  const ret = (envLand) => wgslScope(GLIDER_LOOK_WGSL, 'fn envSkyline(').expr('  return ', {
    sky: 1, land: 0, hills: 0, lake: 0.5, groundMirror: () => 0.123, R: 0, d: 0, lit: 0, fw: 0, gEnvLand: envLand, down: 1, mix: (a, b, t) => a + (b - a) * t, vec3f: first });
  assert.equal(ret(1), 0.123, 'over land: the ground\'s mirror');
  assert.equal(ret(0), 0.5, 'over the lake: the lake');
  // the lake under the waterline carries the shore at its depth (hillsM: the mirrored slope's share)
  const lake = (hillsM) => wgslScope(GLIDER_LOOK_WGSL, 'fn envSkyline(').expr('let lake = ', { vec3f: first, lit: 1, sky: 1, shoreLand: () => 0.3, r: 0, m: 0, sh: 0, fw: 0, haze: 0, hillsM, lakeFresnel: () => 0.25, d: 0 });
  assert.ok(Math.abs(lake(1) - (LOOK.lake[0] + 0.3 * 0.25)) < 1e-9, `the shore in the lake: ${lake(1)}`);
  assert.ok(Math.abs(lake(0) - (LOOK.lake[0] + 0.25)) < 1e-9, 'the sky past it');
  // the ground's patches: forest, meadows, rock, their scales a few pixels at a wing's range; hazed far off
  assert.ok(lum(GROUND.meadow) > 1.5 * lum(LOOK.land) && GROUND.patch[0] > GROUND.patch[1] && GROUND.haze[1] > GROUND.haze[0]);
  const land = wgslScope(GLIDER_LOOK_WGSL, 'fn groundMirror(');
  const L = land.lets(['h', 'dd', 'L'], { gGround: 5, d: 0.5, max: Math.max });
  assert.equal(L.h, GROUND.minH, 'a skim never smears the ground: the least height read');
});

test('the canopy\'s light on the pilot: the sun through the sills and the acrylic on the sculpted head, the sky\'s too; the figure\'s sky through the acrylic', () => {
  const S = wgslScope(W, '// the sailplane pilot\'s head under the glass');
  assert.equal(S.expr('sunVis *= ', { sunVis: 1, cockpitSun: () => 0.4, v: { wf: 0 }, sw: 0 }), 0.4, 'the head takes the cockpit\'s sun');
  assert.equal(S.expr('skyMul *= ', { skyMul: 1 }), COCKPIT_SUN.glass, 'the sky through the smoked acrylic');
  assert.equal(wgslScope(SKIN, '// and the sky\'s light through the smoked acrylic').expr('skyMul *= ', { skyMul: 1 }), +COCKPIT_SUN.glass.toFixed(3), 'the figure\'s sky too');
});

test('the sculpted head is drawn with the figure, after the levels (never round the eye in it), and carried by the head\'s rows', () => {
  const M = buildSailMesh(), R = M.runs, all = () => true;
  const with_ = solidRuns(R, all, true, false), without = solidRuns(R, all, false, false), eye = solidRuns(R, all, true, true);
  const head = (L) => L.some(([c, f]) => c === R.head.count && f === R.head.first);
  assert.ok(head(with_) && !head(without) && !head(eye), 'the head with the figure only, never round the eye');
  assert.equal(with_.length, 4, 'three levels and the head');
  assert.equal(with_[0][0], R.near.count, 'near without the stand-in while the figure is drawn');
  assert.equal(without[0][0], R.near.count + R.proxy.count, 'the stand-in with the near level otherwise');
  // the vertex shader: the head's slots read their paint in the head's own frame (lp: the point as built), the body's in the wing's
  const lp = (sl) => { const S = wgslScope(W, '@vertex fn vs('); const { inHead } = S.lets(['sl', 'inHead'], { slot: sl, u32: Math.floor });
    return S.expr('o.lp = ', { p: 'wing', pIn: 'head', inHead, sl }); };
  for (const s of ['face', 'capCloth', 'helmet', 'visor']) assert.equal(lp(SLOT[s]), 'head', s);
  assert.equal(lp(SLOT.pod), 'wing', 'the pod in the wing\'s frame');
  // carried by the head's rows (GI 5 … 7)
  const p = wgslScope(W, 'if (inHead) {').expr('p = ', { vec3f: (...a) => a, dot: (r, q) => r, GI: [0, 0, 0, 0, 0, 'r5', 'r6', 'r7'], p4h: 0 });
  assert.deepEqual(p, ['r5', 'r6', 'r7']);
});

test('the face\'s hollows in their own shade (the eye sockets, under the nose, the folds to the mouth), the cheek open; a profile whose lips and chin sit behind the brow', () => {
  const ao = (q) => { let a = 1; for (const b of FACE_AO.blobs) a *= 1 - b.d * Math.exp(-((Math.hypot(Math.abs(q[0]) - b.c[0], q[1] - b.c[1], q[2] - b.c[2]) / b.r) ** 2)); return a; };
  assert.ok(ao([0.034, 0.086, 0.086]) < 0.5 && ao([0.06, 0.06, 0.07]) > 0.95, 'the socket dark, the cheek open');
  const S = wgslScope(W, 'let ao = mix(faceAO(lp)');
  assert.equal(S.expr('skyMul *= ', { skyMul: 1, ao: 0.4 }), 0.4, 'the sky\'s light in the hollows');
  const brow = spline(FRONT, 0.115), lips = spline(FRONT, 0.03) + LIPS.m, chin = spline(FRONT, 0.01);
  assert.ok(lips < brow && chin < lips, `brow ${brow.toFixed(3)}, lips ${lips.toFixed(3)}, chin ${chin.toFixed(3)}: a face, never a beak on a flat front`);
});

test('the wing\'s root fairing is built into the near mesh, over and under the wing', () => {
  const M = buildSailMesh(), R = M.runs.near;
  for (const up of [true, false]) {
    const t = filletAt(0.5, 0.5, up); let best = Infinity;
    for (let k = R.first; k < R.first + R.count; k++) {
      const o = k * VF; if (M.data[o + 6] !== SLOT.sailBody) continue;
      best = Math.min(best, Math.hypot(M.data[o] - t[0], M.data[o + 1] - t[1], M.data[o + 2] - t[2]));
    }
    assert.ok(best < 0.002, `the fillet ${up ? 'over' : 'under'} the wing in the mesh (${(best * 1000).toFixed(1)} mm)`);
  }
});

test('the parachute pack\'s top shows over the sills behind the shoulders, in a grey a shade apart from the jacket, its webs black', () => {
  const top = seatPt(SEAT_BACK.chute.along[1], SEAT_BACK.chute.behind[0]);
  assert.ok(top[1] - bodyAt(top[2]).yc > 0.02, `${((top[1] - bodyAt(top[2]).yc) * 100).toFixed(1)} cm over the sill`);
  assert.ok(lum(SEAT_CHUTE.cloth) > 0.09 && lum(SEAT_CHUTE.web) < 0.03, 'a grey pack, black webs');
  const alb = wgslScope(W, '// the parachute\'s container').expr('var alb = ', { vec3f: first, vec2f: (a, b) => [a, b], gn: () => 0.5, v: { lp: { x: 0 } }, along: 0 });
  assert.ok(Math.abs(alb - SEAT_CHUTE.cloth[0]) < 1e-9, 'the pack in its grey');
});

test('the hang glider\'s webbing is black nylon with its weave, never a pale band; the pod\'s cloth gathered either side of each strap; the sleeves\' folds deep', () => {
  assert.ok(lum(WEB.nylon) < 0.08, 'black webbing');
  const alb = wgslScope(W, 'let wRib = ').expr('alb = ', { alb: 0, web: 1, wRib: 0.5, vec3f: first, mix: (a, b, t) => a + (b - a) * t });
  assert.ok(Math.abs(alb - WEB.nylon[0]) < 1e-9, `the strap's colour ${alb}`);
  const ret = wgslScope(W, 'fn podFold(').expr('  return ', { ring: 0, lump: 0, gather: 1 });
  assert.equal(ret, POD_FOLD.gather[0], 'the gathers in the pod\'s folds');
  assert.ok(POD_FOLD.gather[1] > POD_STRAP.webM / 2, 'the ridges beside the strap, never under it');
  assert.ok(SUIT.shade >= 0.25 && SUIT.drape >= 0.009, 'the sleeves\' folds read at a chase camera');
});

test('the hang glider\'s helmet is vented: dark slots along the crown and exhausts at the back, the shell between them whole', () => {
  const hole = (d) => wgslScope(W, 'let V0 = ').lets(['V0', 'V1', 'vCrown', 'vRear', 'vd', 'hole'], { d, dw: 0.001, vec3f: (x, y, z) => ({ x, y, z }), vec2f: (a, b) => [a, b], rbox, select: (f, t, c) => (c ? t : f) }).hole;
  const V = HELMET.vents;
  assert.equal(hole({ x: V.crown[0], y: 0.8, z: V.crown[2] }), 1, 'a crown slot');
  assert.equal(hole({ x: V.rear[0], y: V.rear[1], z: -0.9 }), 1, 'a rear exhaust');
  assert.equal(hole({ x: 0, y: 0.9, z: V.crown[2] }), 0, 'the shell between the slots');
  assert.equal(hole({ x: V.crown[0], y: -0.5, z: V.crown[2] }), 0, 'none low on the sides');
});

test('a hard crash\'s broken side goes slack: its cloth dropped between the battens by the fold, none on the whole wing', () => {
  const S = (fk, x, y) => wgslScope(W, '// the broken side\'s sail gone slack').expr('p.y -= ', { fk, uc: { x, y } });
  assert.ok(S(1, 0.7, 0.8) > 0 && S(1, 0.7, 0.8) <= HANG_FOLD.slackM, 'the cloth drops, at most slackM');
  assert.equal(S(0, 0.7, 0.8), 0, 'none where the wing is whole');
});
