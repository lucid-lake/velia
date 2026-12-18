// The gliders as real kit from the wingtip camera (v2/render/glider.js, gliderLook.js, pilotHead.js, sailplaneMesh.js, gliderPilot.js):
// the sailplane's canopy a near-black smoked bubble with the world's light in it, its gelcoat mirroring the ground under it, the
// pilot's face shaded in its hollows and lit through the acrylic, the pilot drawn with the sculpted head carried by the figure's head;
// the hang glider's webbing black nylon, its pod gathered at the straps, its helmet vented; the crash's slack sail. The gloss seen
// from a level eye (the horizon along the flank), the land's band in the white, the sun's streak along the span, the craft's height
// over the ground in its record, the ear's helix and the cap's slouch and creases, the straps' shade on the bag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, SAIL_GLASS, WEB, POD_FOLD, POD_STRAP, POD_SIDE, HELMET, HANG_FOLD, solidRuns, SEAT_CHUTE, createGliderRender } from '../render/glider.js';
import { indicatedAt } from '../sim/glider/flight.js';
import { GLIDER_LOOK_WGSL, LOOK, GROUND, COAT } from '../render/gliderLook.js';
import { FACE_AO, FRONT, LIPS, EAR, HEAD_LOOK, CAP_FORM, spline, earAt, capAt } from '../render/pilotHead.js';
import { COCKPIT_SUN, SEAT_BACK, seatPt, bodyAt } from '../render/sailplaneMesh.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { pilotSkinWgsl, SUIT } from '../render/gliderPilot.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { sailMesh } from './helpers/sailplane.mjs';
import { loadCraftsFromDisk } from './helpers/crafts.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const first = (...a) => a[0];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const rbox = (p, b, r) => { const q = [Math.abs(p[0]) - b[0] + r, Math.abs(p[1]) - b[1] + r]; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - r; };

test('the canopy from outside: a light smoked pane with the world mirrored over a floor (its horizon along the flank), the pilot plainly seen through it, the sky\'s blue mirrored weakly, its body a grey-green', () => {
  const S = (ci) => wgslScope(W, 'let ci = clamp(abs(dot(n, V))').lets(['ci', 'ct', 'rs', 'rp', 'fa', 'smoke', 'fr2'], { dot: () => ci, n: 0, V: 0 });
  const head = S(1);
  assert.equal(head.fr2, SAIL_GLASS.mirror, `head on ${head.fr2.toFixed(3)}: the floor`);
  assert.ok(S(Math.cos(80 * Math.PI / 180)).fr2 > 0.4, 'toward grazing a mirror: the sky\'s streak along the bubble\'s turn');
  const a = wgslScope(W, 'let ci = clamp(abs(dot(n, V))').expr('\n    a = ', { smoke: SAIL_GLASS.smoke, fr2: head.fr2, clamp: (x, l, h) => Math.min(h, Math.max(l, x)) });
  assert.ok(a > 0.55 && a < 0.75, `the cockpit behind the pane at ${((1 - a) * 100).toFixed(0)} % (the pilot seen from outside)`);
  // the mirrored sky: a saturated blue in, its colour kept only at SAIL_GLASS.blue over its brightness
  const blue = [0.1, 0.3, 0.9], L = lum(blue);
  const env = [0, 1, 2].map((c) => wgslScope(W, 'let env0 = env1 + ').expr('let env = ', { env0: blue[c], dot: () => L, vec3f: first }));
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
  const M = sailMesh(), R = M.runs, all = () => true;
  const with_ = solidRuns(R, all, true, false), without = solidRuns(R, all, false, false), eye = solidRuns(R, all, true, true);
  const head = (L) => L.some(([c, f]) => c === R.head.count && f === R.head.first);
  assert.ok(head(with_) && !head(without) && !head(eye), 'the head with the figure only, never round the eye');
  assert.equal(with_.length, 4, 'three levels and the head');
  assert.equal(with_[0][0], R.near.count + R.inside.count, 'near and the inside seen through the glass, without the stand-in while the figure is drawn');
  assert.equal(without[0][0], R.near.count + R.inside.count + R.proxy.count, 'the stand-in with the near level otherwise');
  // the cockpit model drawn in the inside's place: near alone, then the stand-in in its own draw
  const ck = solidRuns(R, all, false, true, true);
  assert.deepEqual(ck.slice(0, 2).map(([c, f]) => [c, f]), [[R.near.count, R.near.first], [R.proxy.count, R.proxy.first]], 'no inside under the cockpit model');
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
  const ret = wgslScope(W, 'fn podFold(').expr('  return ', { ring: 0, lump: 0, gather: 1, soft: 1, lc: 0, longK: 0 });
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

globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const refl = (d, n) => { const k = 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]); return d.map((x, i) => x - k * n[i]); };
const levelView = (V, n = [1, 0, 0]) => { const S = wgslScope(GLIDER_LOOK_WGSL, 'fn levelView('), env = { V: { x: V[0], y: V[1], z: V[2] }, n: { x: n[0], y: n[1], z: n[2] }, vec3f: (...a) => a, normalize: norm };
  return S.expr('return ', { ...env, ...S.lets(['k'], env) }); };

test('the craft\'s record carries its height over the ground under it, from the terrain (the gloss\'s ground mirror), and a crash\'s shed panel', async () => {
  await loadCraftsFromDisk();
  const obj = (label) => ({ label, createView: () => ({}) }), writes = new Map();
  const device = new Proxy({ createBuffer: (d) => obj(d?.label), queue: { writeBuffer: (b, off, data) => { if (b?.label) writes.set(b.label, Float32Array.from(data)); } } }, { get: (t, k) => (k in t ? t[k] : () => obj()) });
  const reg = { shader: () => ({}), add() {}, get: () => ({}), group: () => null };
  const ground = (x, z) => 1900 + 0.01 * x - 0.02 * z;
  const R = createGliderRender({ device, reg, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' }, shadow: { view: {}, sampler: {}, buffer: {} }, height: ground,
    canopyWeather: () => ({ on: 1, rain: 1 }), rainWind: () => ({ vx: 2, vz: 0 }) });
  // The final four rows hold ground and instruments, two shed-panel rows and canopy water.
  const at = (x, y, z) => { R.update({ craft: 'sailplane', x, y, z, heading: 0, pitch: 0, bank: 0, t: 0 }, null, 0, [x, y + 1, z + 20], 1000); const I = writes.get('glider-instance'); return I[I.length - 16]; };
  assert.ok(Math.abs(at(100, 2200, 0) - (2200 - ground(100, 0))) < 1e-3, 'over the ground under it');
  assert.ok(Math.abs(at(-300, 2050, 500) - (2050 - ground(-300, 500))) < 1e-3, 'another place, another height');
  // a crash's shed panel rides just before the water row: its side, its joint and its tip in the airframe's frame; none when whole
  const shed = (sh) => { R.update({ craft: 'sailplane', x: 0, y: 2100, z: 0, heading: 0, pitch: 0, bank: 0, t: 0, shed: sh }, null, 0, [0, 2101, 20], 1000); return [...writes.get('glider-instance').slice(-12, -4)]; };
  const rows = shed({ side: -1, joint: [-5.1, 3.2, 0.4], tip: [-7.3, 4.9, 1.1] });
  assert.deepEqual(rows.map((v) => +v.toFixed(3)), [-1, -5.1, 3.2, 0.4, -7.3, 4.9, 1.1, 0], 'the panel where the tumble left it');
  assert.equal(shed(null)[0], 0, 'a whole wing: no panel shed');
  assert.equal(R.stats.shed, 0);
  for (let i = 0; i <= 30; i++) {
    R.update({ craft: 'sailplane', x: 0, y: 2100, z: -i, heading: 0, pitch: 0, bank: 0, t: i / 30, V: 30 }, null, 0, [0, 2101, 20], 1000);
  }
  const data = writes.get('glider-instance');
  assert.ok(Math.abs(data.at(-13) - indicatedAt(30, 2100)) < 1e-4, 'pitot speed in the instrument row');
  assert.equal(data[14], 30, 'true airspeed retained for the yaw string');
  const [water, side, aft, phase] = data.slice(-4);
  assert.ok(water > 0.5 && side > 1 && aft > 25 && phase > 0, 'the last row carries moving rain');
  assert.equal(data.at(-12), 0, 'the rain left the wing whole');
});

test('the ground\'s mirror: the land\'s stands near, hazed to the sky far off, its patches faded to their mean once a pixel spans them', () => {
  const ret = (L) => wgslScope(GLIDER_LOOK_WGSL, 'fn groundMirror(').expr('  return ', { land: 0.05, lit: 2, far: 1, L });
  assert.ok(Math.abs(ret(200) - 0.1) < 1e-9, `the land under a craft 200 m up: ${ret(200)}`);
  assert.equal(ret(GROUND.haze[1] + 1), 1, 'the far ground the sky\'s haze');
  // the craft's height moves where R meets the ground: higher, the same R looks farther
  const L = (h) => wgslScope(GLIDER_LOOK_WGSL, 'fn groundMirror(').lets(['h', 'dd', 'L'], { gGround: h, d: 0.2 }).L;
  assert.ok(Math.abs(L(100) - 500) < 1e-6 && Math.abs(L(400) - 2000) < 1e-6, `${L(100)}, ${L(400)}`);
  const kA = (foot) => wgslScope(GLIDER_LOOK_WGSL, 'fn groundMirror(').expr('let kA = ', { foot });
  assert.equal(kA(1), 1, 'a patch over many pixels: its noise'); assert.equal(kA(GROUND.patch[0]), 0, 'a patch under two pixels: its mean');
});

test('a gloss skin mirrors as from a level eye: the horizon along a fuselage\'s flank seen from above, the land in the dark under it', () => {
  // an eye 20° over the fuselage's side (its normal level, toward the eye): the plain mirror looks 20° down at the ground, the level
  // view's within COAT.level's share of it, so the skyline sits along the flank as photos show it
  const V = norm([1, Math.tan(20 * Math.PI / 180), 0]), n = [1, 0, 0];
  const plain = refl(V.map((x) => -x), n), lv = refl(levelView(V).map((x) => -x), n);
  assert.ok(plain[1] < -0.3 && lv[1] > 0.5 * plain[1] && lv[1] < 0, `down ${plain[1].toFixed(3)} plain, ${lv[1].toFixed(3)} level`);
  assert.deepEqual(levelView([0.6, -0.8, 0]).map((x) => +x.toFixed(6)), [0.6, -0.8, 0], 'from below: the plain mirror (a wing\'s underside sees the ground)');
  // where the mirror sees the land under the skyline, the white takes a share of its dark (COAT.landDim)
  const land = (Ry, sky) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').lets(['R', 'below', 'rg', 'wl', 'land'], { ringOf: () => ({ i: 0, w: 0 }), ringAt: () => -1.5, V: 0, nm: 0, cc: 1, levelView: () => 0, reflect: () => ({ y: Ry }), skylineAt: () => sky, landStands: () => 1 }).land;
  assert.equal(land(-0.2, 0.02), 1, 'under the skyline'); assert.equal(land(0.2, 0.02), 0, 'the sky over it');
  // the land's dark in the white: green kept over red and blue (the forest's colour, COAT.hue), its share COAT.landDim on green
  const dim = [0, 1, 2].map((k) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').expr('let dim = ', { land: 1, vec3f: (...a) => (a.length === 1 ? a[0] : a[k]) }));
  assert.ok(Math.abs(dim[1] - COAT.landDim) < 1e-9 && dim[0] > dim[1] && dim[2] > dim[1] && COAT.landDim >= 0.2, `the land's band in the white: ${dim}`);
  // the canopy mirrors from the same level view
  const glassR = wgslScope(W, 'let ci = clamp(abs(dot(n, V))').lets(['ci', 'ct', 'rs', 'rp', 'fa', 'smoke', 'fr2', 'Rl'], { dot: () => 1, n: 'n', V: 2, levelView: (v) => v + 3, reflect: (a, b) => [a, b] }).Rl;
  assert.deepEqual(glassR, [-5, 'n'], 'the canopy\'s mirror along the level view');
});

test('the sun\'s streak on the wing runs along the span: the coat\'s lobe stretched along it, tight across the chord; the wing gives its span, the body none', () => {
  const D = (hx, hy) => { let k = 0; const names = ['tt', 'h'];
    return wgslScope(GLIDER_LOOK_WGSL, 'fn coatStreak(').lets(['tt', 'b', 'h', 'x', 'y', 'z', 'q', 'D'], { n: 0, V: 0, L: 0, t: 0, PI: Math.PI, normalize: () => names[k++], cross: () => 'b',
      dot: (a, b) => (b === 'tt' ? hx : b === 'b' ? hy : Math.sqrt(1 - hx * hx - hy * hy)) }).D; };
  assert.ok(D(0.15, 0) > 20 * D(0, 0.15), `along the span ${D(0.15, 0).toFixed(2)}, across the chord ${D(0, 0.15).toFixed(4)}`);
  assert.ok(COAT.streak[0] > 3 * COAT.streak[1] && COAT.streak[2] > 0);
  const glint = (span) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').expr('glint += ', { glint: 0, coatStreak: () => 2, n: 0, V: 0, s: 0, span, eSun: 1, cc: 1 });
  assert.equal(glint(1), 2 * COAT.streak[2], 'the streak in the coat\'s glint');
  const span = (wing) => wgslScope(W, 'col = gelcoat(v.world').args('gelcoat(', { wing, GI: [{ x: 'a' }, { x: 'b' }, { x: 'c' }], vec3f: (...a) => a, select: (f, t, c) => (c ? t : f), v: {}, n: 0, nm: 0, alb: 0, mix: (a) => a, max: Math.max, tape: 0, ink: 0, near: 0 }, [6])[6];
  assert.deepEqual(span(true), ['a', 'b', 'c'], 'the wing: its span axis'); assert.deepEqual(span(false), [0], 'the body and tail: none');
});

test('the review\'s survivors: the canopy body a dim grey-green glow, the vents\' holes black, the face\'s hollows in the skin\'s colour, the webbing\'s weave', () => {
  const rgb = wgslScope(W, 'let ci = clamp(abs(dot(n, V))').expr('\n    rgb = ', { n: 0, dot: () => 1, ambientAt: () => 1, smoke: 0.86, fr2: 0.2, refl: 0, PI: Math.PI, vec3f: first });
  assert.ok(Math.abs(rgb - SAIL_GLASS.tint[0] * 0.86 * 0.8 / Math.PI) < 1e-9 && rgb < 0.01, `the pane's body under the sky's light: ${rgb}`);
  assert.ok(Math.abs(wgslScope(W, `alb *= 1.0 + ${HELMET.scratch.lift.toFixed(4)} * scratch;`).expr('\n      alb = ', { alb: 0.05, hole: 1, vec3f: first }) - 0.006) < 1e-12, 'a vent\'s hole black');
  const face = (ao, skinK) => wgslScope(W, 'let ao = mix(faceAO(lp)').expr('alb *= ', { ao, skinK });
  assert.ok(Math.abs(face(0.4, 1) - (1 - FACE_AO.k * 0.6)) < 1e-9 && face(0.4, 0) === 1, 'the skin darker in its hollows, the hair and the shirt not');
  const rib = (wAlong, aa) => wgslScope(W, 'let wAlong = ').expr('let wRib = ', { wAlong, aa });
  assert.ok(Math.abs(rib(WEB.ribM / 4, 1e-4) - 1) < 1e-6 && Math.abs(rib(3 * WEB.ribM / 4, 1e-4)) < 1e-6, 'the weave\'s ribs up close');
  assert.equal(rib(WEB.ribM / 4, 0.01), 0.5, 'their mean once a pixel spans them');
});

test('the pilot: an ear with a rolled helix round its dished bowl, a slouched cap\'s crown, creased cotton, a quiet tan', () => {
  // the outer face across the ear's top: the bowl low, the helix proud near the rim
  const x = (j) => earAt(0.25, j, 1)[0] - EAR.c[0];
  assert.ok(x(0.3) - x(0.05) > 0.003, `the helix ${(x(0.3) * 1000).toFixed(1)} mm over the bowl's ${(x(0.05) * 1000).toFixed(1)} mm`);
  assert.ok(Math.abs(earAt(0.75, 0.3, 1)[2] - EAR.c[2]) < Math.abs(earAt(0.25, 0.3, 1)[2] - EAR.c[2]) + 1e-3, 'the lobe no deeper than the top');
  // the crown's cloth hangs off one side more than the other: never a turned dome
  const r = (i) => { const p = capAt(i, 0.5); return Math.hypot(p[0], p[2] - CAP_FORM.c[2]); };
  let side = 0; for (let k = 1; k < 48; k++) side += (r(k / 96) - r(1 - k / 96)) / 47;
  assert.ok(Math.abs(side) > 0.001, `one side's cloth ${(side * 1000).toFixed(2)} mm off the other's on average`);
  const bump = (wr, aa) => wgslScope(W, 'let wr = gn(').args('n = bumpN(', { wr, puck: 0, crown: 1, aa, smoothstep: (a, b, x) => (x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a)) }, [2])[2];
  assert.ok(Math.abs(bump(0.5, 1e-4) - HEAD_LOOK.crumple.m * 0.5) < 1e-9 && bump(0.5, 0.01) === 0, 'the creases up close, gone once a pixel spans them');
  const chroma = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
  assert.ok(chroma(HEAD_LOOK.skin) < 0.4 && HEAD_LOOK.skin[0] > HEAD_LOOK.skin[2], `a tan, never an orange mannequin (${chroma(HEAD_LOOK.skin).toFixed(2)})`);
});

test('the hang glider\'s straps: black webbing under the pod\'s Cordura, the bag in its shade either side where it cinches it', () => {
  assert.ok(lum(WEB.nylon) < 0.8 * lum(POD_SIDE.side), 'darker than the pod: webbing, never a pale band');
  const sh = (legEdge) => wgslScope(W, 'let legEdge = ').expr('alb *= ', { legEdge, nw: { y: 0.5 } });
  assert.ok(Math.abs(sh(0.0005) - (1 - WEB.shade * (1 - (0.0005 / WEB.shadeM) ** 2 * (3 - 2 * 0.0005 / WEB.shadeM)))) < 1e-9 && sh(0.0005) < 0.7, `beside the strap ${sh(0.0005)}`);
  assert.equal(sh(WEB.shadeM + 0.01), 1, 'clear of it'); assert.equal(sh(-0.005), 1, 'the strap itself');
});
