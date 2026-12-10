// The water at Halcyon's hull (render/boat/hullRim.js): one plan and one height law read by the water's vertex and fragment stages,
// the hull's waterAt and her contact quad, so they agree where the water meets her; the water's own band and lace at her side;
// her rings from her own motion (render/heroContact.js createRings) and the idle bob that drives them (sim/idleBob.js). The
// generated WGSL's own lines run in JS (tests/helpers/wgslEval.mjs) against the JS twins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wgslScope } from './helpers/wgslEval.mjs';
import { HULL_RIM, HERO_PLAN, HULL_BAND, HULL_RIM_WGSL, HULL_BAND_WGSL, planDist, rimAt, rimDer, lipSlope, bandAt, laceAt, laceGate, heroHalfL, heroCentre } from '../render/boat/hullRim.js';
import { WATERLINE_WGSL } from '../render/boat/waterline.js';
import { WATER_DRAW_WGSL } from '../render/water.js';
import { RINGS, createRings, createHeroContact, HERO_CONTACT } from '../render/heroContact.js';
import { IDLE_BOB, bobAt, applyBob } from '../sim/idleBob.js';
import { FRAME_FIELDS, makeLayout, wgslStruct } from '../engine/uniforms.js';
import { readFileSync } from 'node:fs';

globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const near = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg}: ${a} vs ${b}`);
const hl = heroHalfL();
const REC = { x: 100, z: -40, heading: 0.7 };
const F = { hero: { xy: [REC.x, REC.z], z: REC.heading, w: 1 } };
const RIM = HULL_RIM_WGSL();
// the plan's and the rim's WGSL, run in JS at a world point
const env = (xz) => ({ F, xz, vec2f: (a, b) => [a, b] });
const dotV = (a, b) => a[0] * b[0] + a[1] * b[1];
const vecEnv = { dot: dotV, length: (v) => Math.hypot(...v), cos: Math.cos, sin: Math.sin };
// the plan's WGSL (heroPlanG) run in JS: (d, gradient x, z)
function planG(xz) {
  const W = wgslScope(RIM, 'fn heroPlanG(');
  const heroW = (t) => wgslScope(RIM, 'fn heroW(').expr('return ', { t });
  const e = { ...vecEnv, F, heroW, d: { x: xz[0] - F.hero.xy[0], y: xz[1] - F.hero.xy[1] } };   // d (a vector): given
  const r = W.lets(['h', 'c', 's', 'x', 'z', 't', 'w', 'ez'], e);
  let gx = Math.sign(r.x), gz = 0, dd = Math.abs(r.x) - r.w;
  if (r.ez > 0) {   // past an end: the shader's own lines (q, its length, the gradient's two parts)
    const v2 = (a, b) => Object.assign([a, b], { x: a, y: b });
    const { q } = W.lets(['q'], { ...e, ...r, vec2f: v2 });
    near(q.y, r.ez, 1e-12, 'the end\'s offset');
    dd = W.expr('dd = ', { ...e, ...r, q, length: (v) => Math.hypot(v.x, v.y) });
    gx = W.expr('gx = ', { ...e, ...r, q, dd }); gz = W.expr('gz = ', { ...e, ...r, q, dd });
  } else gz = W.expr('} else {\n    gz = ', { ...e, ...r });
  return W.args('return vec3f(', { dd, gx, gz, c: r.c, s: r.s });
}
const planD = (xz) => planG(xz)[0];

// the rim law's WGSL (heroRimOf): its first return over her side, its second under her
const rimOf = (d) => { const W = wgslScope(RIM, 'fn heroRimOf('); const out = W.expr('{ return ', { d }); return d >= 0 ? out : W.expr('return ', { d }); };

test('her plan in the shader is planDist, and the rim law is rimAt: flat at the lift either side of her side, a dip under her middle', () => {
  // points round her: across at several stations, past each end
  const pts = [];
  for (const a of [-4.2, -3, -1, 0, 1.5, 3, 4.1]) for (const c of [-2.6, -1.4, -1.2, -0.6, 0, 0.9, 1.3, 2.4]) pts.push([a, c]);
  for (const [a, c] of pts) {
    const h = REC.heading, x = REC.x + Math.cos(h) * c + Math.sin(h) * a, z = REC.z + Math.sin(h) * c - Math.cos(h) * a;   // a ahead, c to starboard
    const d = planD([x, z]);
    near(d, planDist(x, z, REC, hl), 2e-3, `plan at ${a} ahead, ${c} across`);
    near(rimOf(d), rimAt(d), 1e-4, `rim at d ${d.toFixed(2)}`);
    // its gradient against planDist's own, by central differences (off the plan's creases)
    const e = 1e-4, g = planG([x, z]), gx = (planDist(x + e, z, REC, hl) - planDist(x - e, z, REC, hl)) / (2 * e), gz = (planDist(x, z + e, REC, hl) - planDist(x, z - e, REC, hl)) / (2 * e);
    if (Math.abs(c) > 0.05 && Math.abs(Math.abs(a) - hl) > 0.05) { near(g[1], gx, 0.01, `gradient x at ${a}, ${c}`); near(g[2], gz, 0.01, `gradient z at ${a}, ${c}`); }
  }
  for (const d of [-0.5, -0.15, 0, 0.1, HULL_RIM.flat]) near(rimAt(d), HULL_RIM.lift, 1e-9, `held at the lift at ${d} m: the cut on her side stays on one height`);
  assert.ok(HULL_RIM.lift >= 0.02 && HULL_RIM.lift <= 0.04, 'a 2-4 cm rim');
  assert.ok(rimAt(-1.2) < -0.03 && rimAt(HULL_RIM.out + 0.01) === 0, 'pushed down under her middle; back on the sea past out');
});

test('the rim is read only near her and only while she is on (F.hero.w): elsewhere the water and every other hull are as before', () => {
  // dot(xz - centre, xz - centre): the squared distance r² (a stub: the helper's vectors are per component)
  const W = (w, r) => wgslScope(RIM, 'fn heroNear(').expr('return ', { F: { hero: { xy: F.hero.xy, w } }, xz: 0, dot: () => r * r });
  assert.equal(W(1, 1), true);
  assert.equal(W(0, 1), false, 'off: never');
  assert.equal(W(1, hl + HULL_RIM.reach + 0.2), false, 'past reach');
  assert.equal(W(1, hl + HULL_RIM.reach - 0.2), true, 'within reach');
});

test('the hull and the water read the same height at her side: waterAt adds heroRim, the water\'s vertex adds heroRim, her quad rides the lift', () => {
  // the hull's waterAt: the patch's bilinear height plus the rim at the point
  const wa = wgslScope(WATERLINE_WGSL, 'fn waterAt(').expr('return ', {
    mix: (a, b, t) => a + (b - a) * t, wpAt: () => 0.2, i0: 0, i1: 3, tb: 0.5, ta: 0.5, xz: [1, 2], heroRim: () => HULL_RIM.lift,
  });
  near(wa, 0.2 + HULL_RIM.lift, 1e-9, 'waterAt = the patch + the rim');
  // the water's vertex stage: the drawn point lifted by the same rim
  const fs = wgslStruct();
  const src = WATER_DRAW_WGSL(fs, null, false);
  const lift = wgslScope(src, '@vertex fn vs(').expr('p.y += ', { p: { xz: [1, 2] }, heroRim: () => HULL_RIM.lift });
  near(lift, HULL_RIM.lift, 1e-9, 'the water\'s vertex: + heroRim at its own point');
  const lite = wgslScope(WATER_DRAW_WGSL(fs, null, true), '@vertex fn vs(').expr('p.y += ', { p: { xz: [1, 2] }, heroRim: () => 0.01 });
  near(lite, 0.01, 1e-9, 'the phone\'s lite water too');
  // her contact quad: the eye's ray meets the water at her waterline's height plus the lift
  const codes = {};
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  createHeroContact({ device, reg: { shader: (l, code) => { codes[l] = code; return {}; }, add() {}, get: () => ({}) }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' } });
  const W = wgslScope(codes['boat-contact'], '@fragment fn fs(');
  const P = W.lets(['D'], { normalize: (v) => v, v: { world: [0, -1, 0] }, F: { cam: { xyz: [0, 3, 0] } } });
  assert.ok(P);
  const t = W.text('let P = ');
  const y = Function('a', 'F', 'D', `return (${t.slice(t.indexOf('((') + 1, t.indexOf('/ D.y)'))});`)({ y: 0.25 }, { cam: { y: 3 } }, { y: -1 });
  near(y, 0.25 + HULL_RIM.lift - 3, 1e-6, 'the plane at her waterline + the lift');
});

test('the water\'s fragment bends its normal by the rim and the lip, darkens its band and draws the lace in its own foam', () => {
  const src = WATER_DRAW_WGSL(wgslStruct(), null, false);
  const W = wgslScope(src, '@fragment fn fs(');
  const g = W.expr('let hRS = ', { heroRimSlope: () => [0.1, -0.2], hG: 0 });
  assert.deepEqual(g, [0.1, -0.2]);
  near(W.expr('sl += ', { hRS: 0.3 }), 0.3, 1e-12, 'into the normal\'s slope'); near(W.expr('slC += ', { hRS: 0.3 }), 0.3, 1e-12, 'and the mirror\'s ray');
  // the lace and the band at her side, by distance
  const r = W.lets(['hD', 'hLace'], { hG: { x: 0.05 }, v: { world: { xz: [0, 0] } }, heroLace: (xz, d, t, gt) => laceAt(d, 0.7, gt), heroLaceGate: laceGate, F: { cam: { w: 0 }, wind: { x: 0.3 } } });
  near(r.hLace, laceAt(0.05, 0.7, laceGate(0.3)), 1e-9, 'the lace at 5 cm');
  near(W.expr('let wakeH = ', { wakeF: 0.1, hLace: 0.4 }), 0.4, 1e-12, 'the lace joins the wake\'s foam (it keeps the keep)');
  assert.ok(r.hLace > 0, 'calm: faint, never off');
  const r0 = W.expr('let r0 = ', { mix: (a, b, t) => a + (b - a) * t, fres: 0.5, skyR: 1, deep: 1, body: 1, sss: 0, crestC: 0, crestB: 0, heroBand: bandAt, hD: 0 });
  near(r0, 1 - HULL_BAND.dark, 1e-9, 'darker against her side');
  // the slope: the plan's gradient × (the rim's slope + the lip's), each against its twin
  for (const d of [-0.8, -0.3, 0.05, 0.4, 1.0]) {
    const D = wgslScope(HULL_RIM_WGSL(), 'fn heroRimDer('), ev = { d, heroSsd: (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return 6 * k * (1 - k) / (b - a); } };
    const first = D.expr('{ return ', ev);
    near(d >= 0 ? first : D.expr('return ', ev), rimDer(d), 1e-4, `rim slope at ${d}`);
    near(rimDer(d), (rimAt(d + 1e-5) - rimAt(d - 1e-5)) / 2e-5, 1e-3, `rimDer is rimAt's slope at ${d}`);
  }
  const dl = lipSlope(0.05);
  const sl = wgslScope(HULL_RIM_WGSL(), 'fn heroRimSlope(');
  const L = sl.lets(['dl'], { g: { x: 0.05 } });
  near(L.dl, dl, 1e-4, 'the lip\'s slope (it falls away from her: negative)');
  const out = sl.expr('return ', { g: { x: 0.05, yz: 2 }, heroRimDer: rimDer, dl: L.dl });
  near(out, 2 * (rimDer(0.05) + dl), 1e-4, 'along the gradient');
  assert.ok(dl < -0.1, 'the lip is steeper than the rim: a meniscus the eye reads at her side');
});

test('the band and the lace in the shader are their twins; calm keeps the lace faint and grey, never a white collar, never off', () => {
  const B = HULL_BAND_WGSL();
  for (const d of [0, 0.1, 0.3, 0.8, 2]) near(wgslScope(B, 'fn heroBand(').expr('return ', { d }), bandAt(d), 1e-4, `band at ${d}`);
  for (const w of [0, 0.5, 3, 8]) near(wgslScope(B, 'fn heroLaceGate(').expr('return ', { w }), laceGate(w), 1e-4, `gate at ${w}`);
  for (const d of [0, 0.1, 0.25, 0.45]) for (const n of [0.3, 0.6, 0.9]) {
    const W = wgslScope(B, 'fn heroLace(');
    assert.equal(W.cond('d < 0.0', { d }), false, 'in range');
    const v = W.expr('  return g * ', { g: 0.5, d, n });
    near(0.5 * v,   // the marker takes the gate g (0.5) itself
      laceAt(d, n, 0.5), 1e-4, `lace at ${d} m, noise ${n}`);
  }
  assert.ok(laceGate(0) > 0 && laceGate(0) <= 0.2, 'glassy: a faint lace');
  assert.ok(laceGate(8) > laceGate(0) * 2, 'more in a breeze');
  assert.equal(laceAt(0.7, 1, 1), 0, 'gone 0.7 m off her side');
});

test('her plan follows her heel to lee (the hull mesh\'s waterline), and the frame record is her plan\'s centre', () => {
  const c = heroCentre({}, { x: 0, z: 0, heading: 0, heel: 0.2 });
  near(c.x, HERO_PLAN.heelShift * Math.sin(0.2), 1e-9, 'starboard to lee for a positive heel');
  near(c.z, 0, 1e-9, 'no shift along her');
});

test('rings: a front each time her waterline\'s speed against the water peaks, by its strength; none at a dead stop or under way', () => {
  const R = createRings(RINGS, hl);
  let out = null, n = 0;
  for (let i = 0; i <= 600; i++) { const t = i / 60, b = bobAt(t, 0); out = R.step(t, b.heave, b.pitch, 0); }
  n = R.events.length;
  assert.equal(n, RINGS.n, `kept: ${n}`);
  assert.ok(out[0] >= 0 && out[0] < 3 && out[1] > 0.3 && out[1] <= 1.5, `the newest: age ${out[0].toFixed(2)} s, strength ${out[1].toFixed(2)}`);
  for (let k = 1; k < RINGS.n; k++) assert.ok(out[2 * k] > out[2 * (k - 1)], 'newest first');
  const still = createRings(RINGS, hl); let o2;
  for (let i = 0; i <= 300; i++) o2 = still.step(i / 60, 0.01, 0, 0);
  assert.ok(o2.every((x) => x === 0), 'a hull dead still sends none');
  const fast = createRings(RINGS, hl); let o3;
  for (let i = 0; i <= 600; i++) { const t = i / 60, b = bobAt(t, 0); o3 = fast.step(t, b.heave, b.pitch, 1.2); }
  assert.ok([1, 3, 5, 7].every((k) => o3[k] === 0), 'under way at 1.2 m/s: none (the wake map draws her side)');
  // a new start (the clock goes back): no stale fronts
  const re = createRings(RINGS, hl);
  for (let i = 0; i <= 400; i++) { const b = bobAt(i / 60, 0); re.step(i / 60, b.heave, b.pitch, 0); }
  re.step(0, 0, 0, 0);
  assert.equal(re.events.length, 0);
});

test('the ring term in her contact shader: dark on the front\'s crest, fading with age and distance, over the line\'s darkening', () => {
  const codes = {};
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  createHeroContact({ device, reg: { shader: (l, code) => { codes[l] = code; return {}; }, add() {}, get: () => ({}) }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' } });
  const src = codes['boat-contact'];
  const at = (ag, dist) => wgslScope(src, 'for (var i = 0u; i < 4u; i++) {').lets(['ag', 'st', 'fr', 'wr', 'fd', 'q0', 'q1'], { ev: [{ x: ag, y: 1 }], i: 0, dist });
  const crest = at(1.5, RINGS.speed * 1.5);
  near(crest.fr, RINGS.speed * 1.5, 1e-9, 'the front at speed × age');
  assert.ok(crest.fd > 0.2 && Math.abs(crest.q0) < 1e-9, `on its crest: ${crest.fd.toFixed(3)}`);
  assert.ok(at(3.3, RINGS.speed * 3.3).fd < crest.fd * 0.3, 'faded late in its life');
  const W = wgslScope(src, 'let rb = ');
  const r = W.lets(['ringD', 'ringL', 'aR'], { rD: 1, rL: 1, rb: 1, aD: 0.2 });
  near(r.ringD, RINGS.dark, 1e-9, 'its darkening'); near(r.aR, 0.2 + RINGS.dark * 0.8, 1e-9, 'over the line and shade');
  assert.ok(RINGS.light > 0 && RINGS.light <= 0.3, 'its light face faint (no white collar)');
  assert.equal(HERO_CONTACT.look.rings, RINGS);
});

test('the idle bob: a few cm and a fraction of a degree, slow, gone under way; added to the drawn pose, never the physics', () => {
  let hMax = 0, pMax = 0, vMax = 0, prev = bobAt(0).heave;
  for (let i = 1; i < 60 * 60; i++) { const b = bobAt(i / 60, 0); hMax = Math.max(hMax, Math.abs(b.heave)); pMax = Math.max(pMax, Math.abs(b.pitch)); vMax = Math.max(vMax, Math.abs(b.heave - prev) * 60); prev = b.heave; }
  assert.ok(hMax > 0.015 && hMax < 0.04, `heave ${hMax.toFixed(3)} m`);
  assert.ok(pMax > 0.002 && pMax < 0.01, `pitch ${(pMax * 57.3).toFixed(2)}°`);
  assert.ok(vMax < 0.06, `slow: ${vMax.toFixed(3)} m/s at most`);
  for (const [, p] of IDLE_BOB.heave.concat(IDLE_BOB.pitch)) assert.ok(p >= 2.5, 'every period 2.5 s or longer');
  const fast = bobAt(3.1, 3); near(fast.heave, 0, 0, 'gone at 3 m/s'); near(fast.pitch, 0, 0, 'gone');
  const pose = { heave: 0.1, pitch: 0.01, sog: 0 }, b = bobAt(7.7, 0);
  applyBob(pose, 7.7);
  near(pose.heave, 0.1 + b.heave, 1e-12, 'added to her heave'); near(pose.pitch, 0.01 + b.pitch, 1e-12, 'and pitch');
});

test('the frame block carries her record and still fits one 512 B slot', () => {
  assert.ok(FRAME_FIELDS.some(([n, t]) => n === 'hero' && t === 'vec4f'));
  assert.equal(makeLayout().stride, 512);
});

test('her drawn pose bobs on a glassy lake while her physics stays put', async () => {
  const { createBoatSim, waterFor } = await import('../sim/boat.js');
  const wind = { sample: () => ({ vx: 0, vz: 0 }) };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, headless: true, start: { x: 0, z: 0, headingDeg: 90, speed: 0 } });
  let lo = Infinity, hi = -Infinity, physLo = Infinity, physHi = -Infinity;
  for (let i = 0; i < 600; i++) {
    const p = B.step(1 / 60);
    const lean = p.heave - bobAt(B.t, p.sog ?? 0).heave;   // the float's own heave under the bob
    lo = Math.min(lo, p.heave); hi = Math.max(hi, p.heave); physLo = Math.min(physLo, lean); physHi = Math.max(physHi, lean);
  }
  assert.ok(hi - lo > 0.02, `her drawn heave moves ${(100 * (hi - lo)).toFixed(1)} cm in 10 s`);
  assert.ok(physHi - physLo < 0.01, `the float under it holds still: ${(100 * (physHi - physLo)).toFixed(2)} cm`);
});

test('her contact record carries the ring events her bob sends', () => {
  const writes = new Map();
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer: (b, o, data, o0 = 0, n = data.length) => { writes.set(b.label, Float32Array.from(data.subarray(o0, o0 + n))); } } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  const H = createHeroContact({ device, reg: { shader: () => ({}), add() {}, get: () => ({}) }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' }, heightAt: () => 0 });
  for (let i = 0; i <= 600; i++) { const t = i / 60, b = bobAt(t, 0); H.fill({ x: 0, z: 0, heading: 0, heel: 0, u: 0, v: 0, heave: b.heave, pitch: b.pitch, trueWind: { speed: 0 } }, t); }
  const rec = writes.get('boat-contact');
  assert.ok(rec[9] > 0.3 && rec[8] >= 0 && rec[8] < 3, `the newest ring: age ${rec[8].toFixed(2)} s, strength ${rec[9].toFixed(2)}`);
});

test('far from her the water reads no plan: its default distance puts no band, no lace and no slope on the lake', () => {
  for (const lite of [false, true]) {
    const W = wgslScope(WATER_DRAW_WGSL(wgslStruct(), null, lite), '@fragment fn fs(');
    const hG = W.expr('var hG = ', { vec3f: (...a) => a });
    assert.ok(bandAt(hG[0]) < 1e-4, `${lite ? 'lite' : 'full'}: no darkening far off (${bandAt(hG[0])})`);
    assert.equal(wgslScope(HULL_BAND_WGSL(), 'fn heroLace(').cond('d < 0.0', { d: hG[0] }), true, 'no lace far off');
    const sl = wgslScope(HULL_RIM_WGSL(), 'fn heroRimSlope(');
    const dl = sl.lets(['dl'], { g: { x: hG[0] } }).dl;
    assert.ok(Math.abs(rimDer(hG[0]) + dl) < 1e-9 && Math.abs(lipSlope(hG[0])) < 1e-9, 'and no slope');
    assert.ok(hG[0] > HULL_RIM.reach, 'past her reach');
  }
});

test('the frame carries her record: f4 is her plan\'s centre x, z, her heading and on, and the water\'s plan read from it is planDist', () => {
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  const H = createHeroContact({ device, reg: { shader: () => ({}), add() {}, get: () => ({}) }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' }, heightAt: () => 0 });
  assert.deepEqual([...H.f4], [0, 0, 0, 0], 'nothing filled: off');
  const pose = { x: 100, z: -40, heading: 0.7, heel: 0.2, u: 0, v: 0, heave: 0, pitch: 0, trueWind: { speed: 2 } };
  H.fill(pose, 1);
  const c = heroCentre({}, pose), f4 = [...H.f4];
  near(f4[0], c.x, 1e-9, 'x'); near(f4[1], c.z, 1e-9, 'z'); near(f4[2], 0.7, 1e-9, 'heading'); assert.equal(f4[3], 1, 'on');
  const Fr = { hero: { xy: [f4[0], f4[1]], z: f4[2], w: f4[3] } };
  for (const [px, pz] of [[101.5, -39.2], [97.8, -43.1], [102.2, -37.5]]) {
    const W = wgslScope(RIM, 'fn heroPlanG(');
    const r = W.lets(['h', 'c', 's', 'x', 'z', 't', 'w', 'ez'], { ...vecEnv, F: Fr, heroW: (t) => wgslScope(RIM, 'fn heroW(').expr('return ', { t }), d: { x: px - f4[0], y: pz - f4[1] } });
    if (r.ez <= 0) near(Math.abs(r.x) - r.w, planDist(px, pz, c, hl), 2e-3, `the water's plan at ${px}, ${pz}`);
  }
  H.fill(null);
  assert.equal(H.f4[3], 0, 'no pose: off');
});

test('main.js writes her record into the frame block (F.hero) with the frame\'s other fields, off without her contact', () => {
  const src = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  const at = src.indexOf("U.set('hero', ");
  assert.ok(at > 0 && src.indexOf("U.set('hero', ", at + 1) < 0, 'one write');
  const arg = src.slice(at + "U.set('hero', ".length, src.indexOf(');', at));
  const val = (hook) => Function('hook', `return (${arg});`)(hook);
  assert.deepEqual(val({ heroContact: { f4: [1, 2, 3, 1] } }), [1, 2, 3, 1], 'her contact\'s f4');
  assert.deepEqual(val({}), [0, 0, 0, 0], 'none: off');
  const up = src.indexOf('U.upload(device.queue, ubuf)', at);
  assert.ok(up > at && up - at < 400 && src.lastIndexOf('U.upload(', at) < src.lastIndexOf("U.set4('underK'", at), 'before the frame block goes up, beside the frame\'s fields');
  assert.ok(FRAME_FIELDS.some(([n]) => n === 'hero'));
});

test('the lace is drawn in its own grey, not the whitecaps\' or the wake\'s light, and never as a whitecap', () => {
  const src = WATER_DRAW_WGSL(wgslStruct(), null, false);
  const env = (capF, wakeF, lace) => ({ hG: { x: 0.05 }, v: { world: { xz: [0, 0] } }, heroLace: () => lace, heroLaceGate: () => 1, F: { cam: { w: 0 }, wind: { x: 3 } },
    capF, wakeF, capCol: 5, wakeFoamColour: () => 7, n: 0, s: 0, eSky: 0.9, eSun: 2.1, PI: Math.PI, vec3f: (x) => x });
  const lace = wgslScope(src, '@fragment fn fs(').lets(['hD', 'hLace', 'wakeH', 'foam', 'foamCol'], env(0.1, 0.05, 0.4));
  near(lace.foamCol, HULL_BAND.albedo * 3 / Math.PI, 1e-9, 'the lace on top: its own grey in the sky\'s and sun\'s light');
  const wake = wgslScope(src, '@fragment fn fs(').lets(['hD', 'hLace', 'wakeH', 'foam', 'foamCol'], env(0.1, 0.3, 0.2));
  near(wake.foamCol, 5 + (7 - 5) * 0.3 / 0.3, 1e-9, 'the wake on top: its colour as before');
  const caps = { Tair: 1, capCol: 1, soft: 1, sfo: 1, suOn: () => true, select: (f, t, c) => (c ? t : f), vec3f: (x) => x };
  for (const m of ['let capPart = ', 'let capS = ']) {
    const W = wgslScope(src, '@fragment fn fs(');
    near(W.expr(m, { ...caps, foam: lace.foam, wakeH: lace.wakeH, wakeF: 0.05 }), 0, 1e-12, `${m}none of the lace kept as a whitecap`);
    near(wgslScope(src, '@fragment fn fs(').expr(m, { ...caps, foam: 0.5, wakeH: 0.2, wakeF: 0.2 }), 0.3, 1e-12, `${m}the caps above the wake as before`);
  }
});

test('the lace moves with the water\'s time in both its grains (never a frozen pattern)', () => {
  for (const oct of [0, 1]) {
    // a noise that moves with its time only in one grain (its xz offset tells them apart: 0 the first grain, 7.3 the second)
    const noise = (p) => ((p[0] > 1) === (oct === 1) ? 0.5 + 0.4 * Math.sin(3 * p[1]) : 0.5);
    const ns = [0, 1.7, 4.2].map((t) => wgslScope(HULL_BAND_WGSL(), 'fn heroLace(').lets(['n'], { xz: 0, t, heroNoise: noise, vec3f: (...a) => a }).n);
    assert.ok(Math.max(...ns) - Math.min(...ns) > 0.02, `grain ${oct + 1} moves: ${ns.map((x) => x.toFixed(3))}`);
  }
});
