// The other craft's contact with the lake (render/boatContact.js looks; src/core/features.js craftContact): the shared quad reaches a far
// hull's pixels (the vertex stage lays it out to that reach), the paddle-wheeler's look is as wide as her hull with a light wet line at
// her foot, the lace comes with a breeze and goes under way, a planing runabout's soft band grows and her spray sheet leaves her side,
// the kayaks' bow V is torn wavelets and fades in with the eye's height; the sloops on the rival slots (render/rivalContact.js), the
// kayaks and boards (render/paddlerContact.js) and the glass boat's logs (render/tourBoat.js) feed their own quads and their rows draw
// them; the glass boat's mirror is broken by the ripples' slope, up and down her and across the view at her posts' joints; the moored
// fleet's line and shade grow under a high sun and her topsides' image gives way to them. The kayaks' fill and draw on a live page:
// v2/tests/pages/craftContact.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POLICIES } from '../../src/core/features.js';
import { createBoatContact, BOAT_CONTACT, CONTACT_LOOKS } from '../render/boatContact.js';
import { createRivalContact, speedStep, rivalRecordInto, RIVAL_SPEED } from '../render/rivalContact.js';
import { createPaddlerContact, PADDLER_PLAN } from '../render/paddlerContact.js';
import { RIVAL_CONTACT_ROW } from '../living/plugins/rivalContact.js';
import { TOUR } from '../living/plugins/tour.js';
import { KAYAKS } from '../living/plugins/kayaks.js';
import { MAX_NEAR_RIVALS } from '../render/boat.js';
import { HERO_PLAN, laceGate } from '../render/boat/hullRim.js';
import { createTourBoatRender } from '../render/tourBoat.js';
import { PONTOON, POST_STEP_M, buildTourMeshes } from '../render/tourBoatMesh.js';
import { createPaddleRender } from '../render/paddleWheeler.js';
import { createMooredCraft } from '../render/mooredCraft.js';
import { wgslScope } from './helpers/wgslEval.mjs';

globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
globalThis.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };

// a GPU stand-in that keeps each shader's code, the pipelines declared and each buffer's last write
function gpu() {
  const obj = (label) => ({ label, createView: () => ({}) });
  const writes = new Map(), added = [], codes = {};
  const device = new Proxy({
    createBuffer: (d) => obj(d?.label),
    queue: { writeBuffer: (b, off, data, o0 = 0, n = data.length) => { if (b?.label) writes.set(b.label, Float32Array.from(data.subarray(o0, o0 + n))); } },
  }, { get: (t, k) => (k in t ? t[k] : () => obj()) });
  const reg = { shader: (l, code) => { codes[l] = code; return { l }; }, add: (name) => { added.push(name); }, get: (name) => ({ name }), group: () => null };
  return { device, reg, writes, added, codes };
}
const base = (g) => ({ device: g.device, reg: g.reg, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' },
  shadow: { view: {}, sampler: {}, buffer: {} } });
const codeOf = (name, look) => { const g = gpu(); createBoatContact({ ...base(g), name, max: 2, look }); return g.codes[`${name}-contact`]; };
const near = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg}: ${a} vs ${b}`);
// a render pass stand-in that counts the draws
const passOf = () => { const p = { draws: 0, setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, draw() { p.draws++; } }; return p; };

test('the policy: the other craft\'s contact on a desktop or a tablet, a capture too; none on a live phone; ?craftcontact= overrides', () => {
  const tier = (p, headless = false, flags = {}) => POLICIES.craftContact.tier(p, { headless, flags });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'on');
  assert.equal(tier({ form: 'tablet', gpu: 2 }), 'on');
  assert.equal(tier({ form: 'phone', gpu: 2 }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 2 }, true), 'on', 'a capture: the same frame on every machine');
  assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { craftcontact: '0' }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 2 }, false, { craftcontact: '1' }), 'on');
  const ctx = (on) => ({ boatOn: true, feature: (n) => ({ on: n === 'craftContact' && on }) });
  assert.equal(RIVAL_CONTACT_ROW.on(ctx(true)), true); assert.equal(RIVAL_CONTACT_ROW.on(ctx(false)), false);
});

test('the quad reaches a far hull\'s pixels: floorPx pixels of the water out from her plan when the look\'s metres are under them', () => {
  const src = codeOf('craft', BOAT_CONTACT), reach = (pxm) => wgslScope(src, 'fn reachOf(').expr('return ', { pxm });
  near(reach(20), BOAT_CONTACT.reach, 1e-6, 'near: the look\'s 3 m');
  // a runabout 300 m off from a 4 m eye: about 0.15 px per metre outward on the water, so 3 m was under half a pixel
  near(reach(0.15), BOAT_CONTACT.floorPx / 0.15, 1e-3, 'far: four pixels of water');
  assert.ok(reach(0.15) * 0.15 >= 4 - 1e-6 && reach(0.001) === 60, 'capped at 60 m');
  // the vertex stage lays the quad out to that reach on every side (a fixed reach left a far hull's line no quad to draw on)
  const vs = wgslScope(src, '@vertex fn vs(');
  const v = vs.lets(['k', 'rc', 'side', 'aft'], { a: { xyz: 0 }, b: { x: 3, y: 1, z: 0 }, quadReach: () => 12 });
  near(v.side, 1 + 12, 1e-6, 'across: her half beam and the reach');
  near(v.aft, 3 + 12, 1e-6, 'aft: her half length and the reach');
  assert.deepEqual(vs.expr('let l = ', { c: { x: 1, y: -1 }, b: { x: 3 } }), [13, -15], 'the bow corner: the reach ahead of her stem too');
  // an eye behind the quad's centre (w under 0.1) or over it: the look's own reach, not a projection through the eye
  const q = (env) => { const W = wgslScope(src, 'fn quadReach('); return W.cond('c0.w < 0.1', env) ? W.expr('return ', {}) : null; };
  assert.equal(q({ c0: { w: 0.05 }, c1: { w: 2 }, el: 30 }), BOAT_CONTACT.reach, 'behind the eye');
  assert.equal(q({ c0: { w: 2 }, c1: { w: 2 }, el: 0 }), BOAT_CONTACT.reach, 'right under the eye');
  assert.equal(q({ c0: { w: 2 }, c1: { w: 2 }, el: 30 }), null, 'in front: by its pixels');
});

test('the paddle-wheeler\'s look is her hull\'s size: her line, shade and lace reach farther out than a runabout\'s', () => {
  const P = codeOf('paddle', CONTACT_LOOKS.paddle), R = codeOf('craft', BOAT_CONTACT);
  const ao = (src, dist) => wgslScope(src, '@fragment fn fs(').expr('let ao = ', { dist, kp: 0 });
  assert.ok(ao(P, 1.2) > 1.5 * ao(R, 1.2), `the shade 1.2 m out: ${ao(P, 1.2).toFixed(3)} vs a runabout's ${ao(R, 1.2).toFixed(3)}`);
  // the lace: the player's laceAt as its stand-in (a band 0.56 m out at laceM 1), the gate by the wind
  const lace = (src, dist, wind, k = 0) => wgslScope(src, '@fragment fn fs(').expr('let lace = ', { dist, k, fw: 0.01, tt: 0, P: { xz: [0, 0] }, F: { wind: { x: wind } },
    heroLace: (xz, d, t, g) => (d >= 0 && d < 0.56 ? g : 0), heroLaceGate: (w) => laceGate(w) });
  assert.ok(lace(P, 0.8, 8) > 0.5 && lace(R, 0.8, 8) === 0, 'her lace reaches 0.8 m out; a runabout\'s does not');
  assert.equal(lace(P, 0.2, 0), 0, 'none on a glassy lake');
  assert.ok(lace(R, 0.2, 8) > 0.4, 'a runabout at rest in a breeze has hers');
  assert.equal(lace(P, 0.2, 8, 1), 0, 'under way the bow wave takes over');
  assert.ok(!wgslScope(codeOf('k', CONTACT_LOOKS.small), '@fragment fn fs(').expr('let lace = ', {}), 'a kayak: none');
  // her wet line: light, thin, at her foot (a dark line on her dark boot top over dark water read as nothing), broken by the ripples
  const wet = (src, dist, n = 1) => wgslScope(src, '@fragment fn fs(').lets(['wW', 'wet'], { dist, fw: 0.01, n }).wet;
  near(wet(P, 0), CONTACT_LOOKS.paddle.wet, 1e-6, 'at her side');
  assert.equal(wet(P, 0.2), 0, 'gone a hand out: the dark tuck beyond it');
  assert.ok(wet(P, 0, 0) < 0.6 * wet(P, 0, 1), 'broken along her');
  assert.equal(wgslScope(R, '@fragment fn fs(').expr('let wet = ', {}), 0, 'a runabout: none');
  // the foam carries the ring, the lace and the wet line whole, the bow water by the eye's height
  const foam = (env) => wgslScope(codeOf('k', CONTACT_LOOKS.small), '@fragment fn fs(').expr('let foam = ', { ring: 0, lace: 0, wet: 0, bow: 0, wash: 0, vf: 1, fw: 0.01, ...env });
  near(foam({ lace: 0.3 }), 0.3, 1e-9, 'the lace'); near(foam({ wet: 0.4 }), 0.4, 1e-9, 'the wet line');
  near(foam({ bow: 0.5, vf: 0 }), 0, 1e-9, 'the bow water seen low across the lake: none'); near(foam({ bow: 0.5, vf: 0.5 }), 0.25, 1e-9, 'half');
});

test('planing: the soft band beside her widens with her speed, the line keeps its width, the spray sheet leaves her side a hand out', () => {
  const R = codeOf('craft', BOAT_CONTACT);
  const lets = (k, dist) => wgslScope(R, '@fragment fn fs(').lets(['kp', 'line', 'ao'], { k, dist, fw: 0.01 });
  assert.ok(lets(1, 0.8).ao > 1.4 * lets(0, 0.8).ao, `the band 0.8 m out at full plane: ${lets(1, 0.8).ao.toFixed(3)} vs ${lets(0, 0.8).ao.toFixed(3)}`);
  near(lets(1, 0.05).line, lets(0, 0.05).line, 1e-9, 'the line');
  const rollG = (dist) => wgslScope(R, '@fragment fn fs(').expr('let rollG = ', { kp: 1, grain: 0.9, st: 0.9, dist });
  assert.equal(rollG(0), 0, 'nothing ruling her wetted plan\'s edge');
  assert.ok(rollG(0.4) > 0.5, 'torn white a little out');
  assert.equal(wgslScope(codeOf('p', CONTACT_LOOKS.paddle), '@fragment fn fs(').expr('let rollG = ', { grain: 0.1 }), 0, 'a displacement hull keeps her roll\'s grain');
});

test('the kayaks\' bow V: v1\'s 38° arms from a cruise\'s pace, faded in with the eye\'s height (none seen low across the water)', () => {
  const K = codeOf('paddler', CONTACT_LOOKS.small), R0 = codeOf('craft', BOAT_CONTACT);
  near(Math.atan(CONTACT_LOOKS.small.spread) * 180 / Math.PI, 38, 0.1, 'the half angle');
  const k = (sp) => wgslScope(K, '@fragment fn fs(').expr('let k = ', { sp });
  assert.ok(k(1.3) > 0.99 && k(0.3) === 0, 'full at 1.3 m/s, nothing at rest');
  const vf = (camY, far) => wgslScope(K, '@fragment fn fs(').lets(['el', 'vf'], { F: { cam: { y: camY, xz: 0 } }, a: { y: 0 }, P: { xz: -far },
    length: Math.abs, atan2: Math.atan2, degrees: (r) => r * 180 / Math.PI }).vf;   // (xz as a distance along the view: the stubs are scalar)
  const sp = CONTACT_LOOKS.small.spread, wl = 1 / CONTACT_LOOKS.small.waves;
  const arm = (sf, off = 0, brk = 1) => {
    const W = wgslScope(K, '@fragment fn fs('); const { crest } = W.lets(['crest'], { sf, dist: sp * sf + off });
    return W.expr('let armW = ', { arm: 1, crest, brk });
  };
  near(arm(0), 1, 1e-6, 'a crest at the stem');
  assert.ok(arm(wl / 2) < 1e-6 && arm(wl) > 0.99, 'apart along the arm, a wavelet a wavelength');
  assert.ok(arm(0, wl / 8) < 1e-6, 'each crest tipped back off the arm\'s line (in echelon, never one even streak)');
  assert.equal(arm(0, 0, 0), 0, 'torn by its own grain');
  assert.equal(wgslScope(R0, '@fragment fn fs(').expr('let armW = ', { arm: 0.7, sf: 0.3 }), 0.7, 'a power craft\'s arms: their grain only');
  assert.equal(vf(1.6, 15), 0, 'a camera on the water, 6° down: none');
  assert.equal(vf(4.5, 12), 1, 'the follow camera, 20° down: all of it');
});

test('the sloops on the rival slots: one quad for every near rival, her record on her own water patch and plan, her speed from her moves', () => {
  const g = gpu(), RC = createRivalContact({ ...base(g) });
  assert.ok(g.added.includes('rival-contact'));
  const W = new Float32Array(20).fill(0.05); W[4] = 0.2;   // 15 heights at 4..18: their mean
  const poses = [{ x: 100, heave: 0, z: -50, heading: 0, heel: 0.2 }, { x: 10, heave: 0, z: 5, heading: 1.0, heel: 0 }];
  const boatR = { eachRival: (fn) => poses.forEach((p, i) => fn(p, W, i)) };
  RC.fill(boatR, 0); poses[0].z -= 0.3; RC.fill(boatR, 0.1);
  const rec = g.writes.get('rival-contact');
  assert.equal(RC.stats.shown, 2); assert.equal(rec.length, 2 * 8);
  near(rec[1], (0.2 + 14 * 0.05) / 15, 1e-6, 'y: her patch\'s mean');
  assert.ok(rec[0] > 100, 'heeled to starboard: her plan to lee');
  near(rec[5], HERO_PLAN.halfB, 1e-6, 'the player\'s plan (the same hull)');
  assert.ok(rec[6] > 0.3 && rec[6] < 3, `her speed from 0.3 m in 0.1 s, settling toward 3 m/s: ${rec[6].toFixed(2)} m/s`);
  near(rec[14], 0, 1e-9, 'the one that sat still: none');
  // its row draws the quad after the water (a pass: one draw for all of them)
  const ctx = { L: { boat: true, water: true }, PG: { boatfx: true } }, pass = passOf();
  RIVAL_CONTACT_ROW.at['scene.water'](RC, ctx, pass, { calls: 0, triangles: 0 }, { uw: false });
  assert.equal(pass.draws, 1, 'the row draws them');
  RC.fill({ eachRival: () => {} }, 0.2); assert.equal(RC.stats.shown, 0, 'none near: nothing drawn');
  // a slot that takes a new boat (a jump) starts her at rest; the clock going back too
  const s = { x: null, z: 0, t: 0, v: 0 };
  speedStep(s, 0, 0, 0); speedStep(s, 0, 1, 1);
  assert.ok(s.v > 0.5); speedStep(s, 50, 1, 1.1); assert.equal(s.v, 0, `a move over ${RIVAL_SPEED.jumpM} m`);
  assert.equal(MAX_NEAR_RIVALS, 5);
  const r = rivalRecordInto({}, { x: 0, z: 0, heading: Math.PI / 2, heel: 0 }, W, 3.5, 2);
  assert.equal(r.v, 2); assert.equal(r.halfL, 3.5);
});

test('the kayaks and boards share one quad: every kayak (full, mid and far) and every board out, each on her plan, heading and speed', () => {
  const g = gpu(), PC = createPaddlerContact({ ...base(g) });
  const draws = { full: [{ x: 1, z: 2, water: 0.1, yaw: -0.5, v: 1.2 }], mid: [{ x: 3, z: 4, water: 0.2, heading: 0.3, v: -0.4 }], far: [{ x: 5, z: 6, water: 0, heading: 1, v: 0.9 }] };
  PC.fill(draws, [{ x: 7, z: 8, heading: 2, v: 0.85, out: true }, { x: 0, z: 0, heading: 0, v: 0, out: false }], () => 0.05);
  const r = g.writes.get('paddler-contact');
  assert.equal(PC.stats.shown, 4); assert.equal(PC.stats.kayaks, 3); assert.equal(PC.stats.boards, 1, 'the one out');
  near(r[3], 0.5, 1e-6, 'a full kayak\'s heading from its yaw'); near(r[6], 1.2, 1e-6, 'its speed');
  near(r[14], 0.4, 1e-6, 'a backing kayak\'s speed (its size)');
  near(r[24 + 1], 0.05, 1e-6, 'the board on the drawn water'); near(r[24 + 4], PADDLER_PLAN.board[0], 1e-6, 'its plan');
  PC.fill(null, null, () => 0); assert.equal(PC.stats.shown, 0);
  // their plan draws in aft (a full-beam tail drew the line in the water off a kayak's quarters)
  near(wgslScope(g.codes['paddler-contact'], '@fragment fn fs(').expr('let w = ', { hb: 1, t: 1 }), PADDLER_PLAN.stern, 1e-6, 'the tail\'s half beam');
  // the kayaks' row makes the quad where the policy has it (src/core/features.js craftContact), none where it does not
  const made = (on) => { const k = gpu(); KAYAKS.create({ ...base(k), P: { msaa: 1, seed: 1 }, depthFormat: 'depth32float', errors: [], flags: {}, under: false, levelKey: null,
    feature: (n) => ({ on: n === 'craftContact' && on, tier: n === 'kayaksTier' ? 'full' : 'off' }) }); return k.added.includes('paddler-contact'); };
  assert.equal(made(true), true); assert.equal(made(false), false);
});

test('the glass boat: a contact for each log at her waterline; her mirror sent up or down by the ripples\' slope, so her name breaks', () => {
  const g = gpu(), TB = createTourBoatRender({ ...base(g), contact: true });
  assert.ok(g.added.includes('tour-logs-contact'));
  const T = { active: true, kayaks: [], wake: [], boat: { x: 0, z: 0, ox: 0, oz: 0, heading: 0, v: 0.5, home: false } };
  TB.update(T, { eye: [20, 2, 0], heightAt: () => 0.02, sunElevDeg: 40 });
  const r = g.writes.get('tour-logs-contact');
  near(Math.abs(r[0]), PONTOON.tubeX, 1e-6, 'a log each side'); near(r[0] + r[8], 0, 1e-6, 'one either side of her keel');
  near(r[1], 0.02, 1e-6, 'on the drawn water');
  // each centred on the logs' own middle, a few cm off her deck's (headed north, aft is +z)
  const zc = (PONTOON.deckZ[0] + 0.1 + PONTOON.deckZ[1] + 0.35) / 2;
  near(r[2], zc, 1e-6, 'the port log\'s middle'); near(r[10], zc, 1e-6, 'the starboard log\'s');
  // turned with her: headed east the logs lie fore and aft along x
  TB.update({ ...T, boat: { ...T.boat, heading: Math.PI / 2 } }, { eye: [20, 2, 0], heightAt: () => 0.02, sunElevDeg: 40 });
  const re = g.writes.get('tour-logs-contact');
  near(Math.abs(re[2]), PONTOON.tubeX, 1e-6, 'a log each side, now across z'); near(re[0], -zc, 1e-6, 'the logs\' middle along her keel');
  // drawn after the water, before her mirror, by her row (a pass: one draw for both logs)
  const pass = passOf(); TB.drawContact(pass, { calls: 0, triangles: 0 }); assert.equal(pass.draws, 1, 'her logs\' quad drawn');
  const seen = [], t = { drawContact: () => seen.push('contact'), drawMirror: () => seen.push('mirror') };
  TOUR.at['scene.water'](t, { PG: { boatfx: true }, L: { water: true }, regatta: { glassRace: false } }, pass, {}, { race: false, uw: false });
  assert.deepEqual(seen, ['contact', 'mirror'], 'her row: the contact, then the mirror');
  assert.equal(createTourBoatRender({ ...base(gpu()) }).drawContact.length, 2);
  const src = gpu(); createTourBoatRender({ ...base(src), mirrors: true });
  // (scalar stubs: the view along x, so a slope, a direction and a gap are numbers)
  const dy = (slope, gap) => wgslScope(src.codes.tour, '@fragment fn fsMirror(').expr('let dy = ', {
    ripSlope: () => slope, F: { cam: { w: 0 } }, S: { xz: 0 }, dir: { xz: 1 }, v: { world: { xz: gap } }, vec2f: (a) => a, dot: (a, b) => a * b, normalize: Math.sign, length: Math.abs });
  near(dy(0.05, 4), 0.4, 1e-6, 'a 0.05 tilt, 4 m from the surface point to her side: 0.4 m up her (her 0.28 m letters broken)');
  assert.equal(dy(0, 4), 0, 'a mirror-flat lake: whole');
  // the shift is what she is shaded at: the point and her own frame's height both move (an unmoved one kept her name whole)
  const W = wgslScope(src.codes.tour, '@fragment fn fsMirror(');
  W.expr('let dy = ', { ripSlope: () => 0, F: { cam: { w: 0 } }, S: { xz: 0 }, dir: { xz: 1 }, v: { world: { xz: 1 } }, vec2f: (a) => a, dot: (a, b) => a * b, normalize: Math.sign, length: Math.abs });
  const world = { y: 1 }, lp = { y: 1 }; W.every('src.', { world, lp, dy: 0.25 }, 'if (src.lp.y');
  near(world.y, 1.25, 1e-9, 'the point she is shaded at'); near(lp.y, 1.25, 1e-9, 'her frame\'s height (her name, her bands)');
  // across the view: a facet's sideways slope sends her image sideways by twice it times the ray's elevation there, over the gap
  const rs = wgslScope(src.codes.tour, 'fn ripLat(');
  const { sinE } = rs.lets(['sinE'], { eye: { x: 0, y: 4.12, z: 0 }, S: { x: 4, y: 0 }, vec3f: (...a) => a, length: (a) => Math.hypot(...a) });
  near(sinE, Math.SQRT1_2, 1e-6, 'a 45° ray');
  near(rs.expr('return ', { ripAcross: () => 1, ripSlope: () => 0.05, F: { cam: { w: 0 } }, S: 0, sinE: 0.2, wp: { xz: 5 }, dot: (a, b) => a * b, length: Math.abs }), 0.1, 1e-9,
    'a 0.05 sideways tilt under a 0.2 ray, 5 m short of her: 0.1 m across');
  const vm = wgslScope(src.codes.tour, '@vertex fn vsMirror(');
  assert.deepEqual(vm.expr('o.world = ', { wp: { x: 1, y: -2, z: 3 }, ac: { x: 0.6, y: -0.8 }, lat: 0.5 }), [1.3, -2, 2.6], 'each mirrored point moved by it, across the view');
  assert.equal(vm.expr('o.lat = ', { lat: 0.5 }), 0.5, 'its shift handed on');
  assert.equal(vm.args('vec4f(', { o: { world: 'moved' } }, [0])[0], 'moved', 'and drawn where it moved to');
  // between the joints a post's image breaks into dashes: where a point's own shift parts from its joints' by a few radii it is gone
  const pb = (d) => wgslScope(src.codes.tour, 'fn postBreak(').expr('return ', { d });
  assert.equal(pb(PONTOON.postR), 1, 'within a radius: whole'); assert.equal(pb(-0.3), 0, '0.3 m off: gone');
  const onPost = (lp) => { const W = wgslScope(src.codes.tour, 'fn onPost('); const { dz } = W.lets(['dz'], { lp }); return W.expr('return ', { lp, dz }); };
  const mid = (PONTOON.postY[0] + PONTOON.postY[1]) / 2;
  assert.equal(onPost({ x: -PONTOON.postX, y: mid, z: PONTOON.posts[2] }), true, 'a post');
  assert.equal(onPost({ x: PONTOON.postX, y: mid, z: (PONTOON.posts[2] + PONTOON.posts[3]) / 2 }), false, 'the window between two');
  assert.equal(onPost({ x: PONTOON.postX, y: PONTOON.postY[1] + 0.1, z: PONTOON.posts[2] }), false, 'the header over it');
  // a post's fragment takes it: its own shift, at the point it stood before its joints moved it, against theirs
  const fm = wgslScope(src.codes.tour, '@fragment fn fsMirror(');
  assert.ok(fm.cond('onPost(v.lp)', { onPost: () => true, v: { lp: 0 } }), 'a post\'s fragment is checked');
  let at = null;
  const fe = { v: { world: { x: 2, y: -1, z: 0 }, lat: 0.1 }, ac: { x: 1, y: 0 }, ripLat: (p) => { at = p; return 0.4; }, postBreak: (d) => d, vec3f: (...a) => a };
  near(fm.expr('a *= ', fe), 0.3, 1e-9, 'its shift past its joints\'');
  assert.deepEqual(at, [1.9, -1, 0], 'read where it stood');
  // her posts in POST_STEP_M lengths, so the mirror bends each joint (a post in one length stayed a straight rule)
  const M = buildTourMeshes(), VF = 7, ys = new Set(), { first, count } = M.runs.hi;
  for (let i = first; i < first + count; i++) {
    const o = i * VF, x = M.data[o], y = M.data[o + 1], z = M.data[o + 2];
    if (Math.hypot(Math.abs(x) - PONTOON.postX, z - PONTOON.posts[3]) <= PONTOON.postR * 1.5) ys.add(y.toFixed(3));
  }
  assert.ok(ys.size >= Math.floor(1.0 / POST_STEP_M), `her middle post's joints: ${ys.size} heights (over a metre in ${POST_STEP_M} m lengths)`);
});

test('the paddle-wheeler\'s full tier draws her own look\'s contact; the moored fleet\'s line and shade grow under a high sun', () => {
  const g = gpu(); createPaddleRender({ ...base(g), tier: 'full' });
  const ao = wgslScope(g.codes['paddle-contact'], '@fragment fn fs(').expr('let ao = ', { dist: 1.2, kp: 0 });
  near(ao, CONTACT_LOOKS.paddle.ao * Math.exp(-1.2 / CONTACT_LOOKS.paddle.aoM), 1e-4, 'her look, not the runabout\'s');
  const m = gpu(); createMooredCraft({ ...base(m), tier: 'full', rows: [] });
  const src = Object.entries(m.codes).find(([, c]) => c.includes('fn fsContact('))?.[1];
  const at = (sinE, dist = 0.5) => wgslScope(src, '@fragment fn fsContact(').lets(['hi', 'line', 'ao'], { F: { sun: { w: sinE } }, dist, fw: 0.01 });
  assert.ok(at(0.95).ao > 1.3 * at(0.3).ao, `the shade 0.5 m out at noon: ${at(0.95).ao.toFixed(3)} vs ${at(0.3).ao.toFixed(3)}`);
  assert.ok(at(0.95, 0.15).line > 1.5 * at(0.3, 0.15).line, 'the line 15 cm out too');
  assert.ok(at(0.95, 0).line > 1.4 * at(0.3, 0).line && at(0.95, 0).ao > 1.7 * at(0.3, 0).ao, 'both deeper at her side');
  assert.ok(at(0.95, 0.4).line > 0.1, 'the line still there 0.4 m out (seen from above her flare hides the water at her side)');
  // her topsides' image gives way to the line, and at noon to her shade (her white image over them washed the contact out)
  const img = (sinE, dist) => {
    const W = wgslScope(src, '@fragment fn fsContact('); W.lets(['hi', 'line', 'ao', 'aD'], { F: { sun: { w: sinE } }, dist, fw: 0.01 });
    return W.lets(['aRl'], { aR: 0.5 }).aRl;
  };
  assert.ok(img(0.3, 0) < 0.25 && img(0.3, 2) > 0.45, 'past the line, whole');
  assert.ok(img(0.95, 0.5) < 0.6 * img(0.3, 0.5), `noon, half a metre out: ${img(0.95, 0.5).toFixed(3)} vs ${img(0.3, 0.5).toFixed(3)}`);
});
