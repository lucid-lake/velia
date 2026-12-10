// The other craft's contact with the lake (render/boatContact.js looks; src/core/features.js craftContact): the shared quad reaches a far
// hull's pixels, the paddle-wheeler's look is as wide as her hull, the lace comes with a breeze and goes under way, a planing runabout's
// soft band grows and her spray sheet leaves her side, the kayaks' bow V fades in with the eye's height; the sloops on the rival slots
// (render/rivalContact.js), the kayaks and boards (render/paddlerContact.js) and the glass boat's logs (render/tourBoat.js) feed their own
// quads; the glass boat's mirror is broken by the ripples' slope; the moored fleet's line and shade grow under a high sun.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POLICIES } from '../../src/core/features.js';
import { createBoatContact, BOAT_CONTACT, CONTACT_LOOKS } from '../render/boatContact.js';
import { createRivalContact, speedStep, rivalRecordInto, RIVAL_SPEED } from '../render/rivalContact.js';
import { createPaddlerContact, PADDLER_PLAN } from '../render/paddlerContact.js';
import { RIVAL_CONTACT_ROW } from '../living/plugins/rivalContact.js';
import { MAX_NEAR_RIVALS } from '../render/boat.js';
import { HERO_PLAN, laceGate } from '../render/boat/hullRim.js';
import { createTourBoatRender } from '../render/tourBoat.js';
import { PONTOON } from '../render/tourBoatMesh.js';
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
  const armW = (sf) => wgslScope(K, '@fragment fn fs(').expr('let armW = ', { arm: 1, sf });
  assert.ok(armW(0) > 0.99 && armW(1 / (2 * CONTACT_LOOKS.small.waves)) < 0.4, 'its arms in wavelets, never one even streak');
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
  assert.equal(PC.stats.shown, 4);
  near(r[3], 0.5, 1e-6, 'a full kayak\'s heading from its yaw'); near(r[6], 1.2, 1e-6, 'its speed');
  near(r[14], 0.4, 1e-6, 'a backing kayak\'s speed (its size)');
  near(r[24 + 1], 0.05, 1e-6, 'the board on the drawn water'); near(r[24 + 4], PADDLER_PLAN.board[0], 1e-6, 'its plan');
  PC.fill(null, null, () => 0); assert.equal(PC.stats.shown, 0);
});

test('the glass boat: a contact for each log at her waterline; her mirror sent up or down by the ripples\' slope, so her name breaks', () => {
  const g = gpu(), TB = createTourBoatRender({ ...base(g), contact: true });
  assert.ok(g.added.includes('tour-logs-contact'));
  const T = { active: true, kayaks: [], wake: [], boat: { x: 0, z: 0, ox: 0, oz: 0, heading: 0, v: 0.5, home: false } };
  TB.update(T, { eye: [20, 2, 0], heightAt: () => 0.02, sunElevDeg: 40 });
  const r = g.writes.get('tour-logs-contact');
  near(Math.abs(r[0]), PONTOON.tubeX, 1e-6, 'a log each side'); near(r[0] + r[8], 0, 1e-6, 'one either side of her keel');
  near(r[1], 0.02, 1e-6, 'on the drawn water');
  assert.equal(createTourBoatRender({ ...base(gpu()) }).drawContact.length, 2);
  const src = gpu(); createTourBoatRender({ ...base(src), mirrors: true });
  // (scalar stubs: the view along x, so a slope, a direction and a gap are numbers)
  const dy = (slope, gap) => wgslScope(src.codes.tour, '@fragment fn fsMirror(').expr('let dy = ', {
    ripSlope: () => slope, F: { cam: { w: 0 } }, S: { xz: 0 }, dir: { xz: 1 }, v: { world: { xz: gap } }, vec2f: (a) => a, dot: (a, b) => a * b, normalize: Math.sign, length: Math.abs });
  near(dy(0.05, 4), 0.4, 1e-6, 'a 0.05 tilt, 4 m from the surface point to her side: 0.4 m up her (her 0.28 m letters broken)');
  assert.equal(dy(0, 4), 0, 'a mirror-flat lake: whole');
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
});
