// Halcyon's waterline, the shaders against their JS twins: the generated WGSL's own lines run in JS (tests/helpers/wgslEval.mjs) and
// compared with the twins the other tests check (render/boatModels.js hullWaterlineK and hullFilm, render/boatContact.js planHalfBeam,
// render/wake.js bowHalfBreadth and bowWhite), so a shader edit cannot drift from what the tests hold. Also the slow lace's, the peel's
// and the lee lanes' water frame (v2/sim/wake.js createTravel): a tuft stays put in the water while she speeds up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wgslScope } from './helpers/wgslEval.mjs';
import { GLB_WGSL, hullWaterlineK, hullFilm } from '../render/boatModels.js';
import { planHalfBeam } from '../render/boatContact.js';
import { HERO_CONTACT, createHeroContact } from '../render/heroContact.js';
import { createWakeFx, bowHalfBreadth, bowWhite, BOW_LOW, WAKE_READ_WGSL } from '../render/wake.js';
import { createTravel, WAKE, WAKE_SIZES } from '../sim/wake.js';
import { lapAt, lapAmp, MENISCUS, MENISCUS_WGSL } from '../render/boat/meniscus.js';
import { createPipelineRegistry } from '../engine/pipelines.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const GLB = GLB_WGSL('', 'opaque');
const near = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg}: ${a.toFixed(4)} vs ${b.toFixed(4)}`);

test('the livery\'s waterline in the shader is its twin: the wet band, the contact tone and shade on the live line, the wet strip, the film', () => {
  const F = { cam: { w: 0 } };
  for (const k of [0.1, 0.5, 0.9]) for (const amp of [0, MENISCUS.idle, 0.08]) for (const lapH of [0, -0.01, 0.03]) for (const aaY of [0.004, 0.03]) for (const nyT of [0, -0.9]) {
    for (let y = -0.04; y <= 0.26; y += 0.01) {
      const hw = y - 0.002, W = wgslScope(GLB, 'fn livery(');
      const env = { lp: { y, z: 1.3 }, nl: { y: nyT }, nyT, hw, aaY, lapH, amp, F, n01: () => k };
      W.lets(['y', 'side', 'notUp', 'boot', 'tops', 'lap', 'wl', 'un', 'hm', 'ct', 'sh', 'top', 'ws'], env);
      const tag = `y ${y.toFixed(2)} amp ${amp} lap ${lapH} aa ${aaY} k ${k} ny ${nyT}`;
      near(W.expr('(*s).alb *= ', env), hullWaterlineK(y, hw, aaY, k, lapH, amp, k), 2e-3, `albedo ${tag}`);
      near(W.expr("(*s).film = ", env), hullFilm(hw, lapH, aaY, amp, env.nyT), 1e-3, `film ${tag}`);
    }
  }
});

test('the livery reads her height over the drawn water (world y over the patch), and her counter\'s faces are topsides from either side', () => {
  const hw = wgslScope(GLB, 'let hw = v.world.y').lets(['hw'], { v: { world: { y: 0.31, xz: [0, 0] }, lp: { y: 0.52 } }, M: { q: { y: 0.4 } }, waterAt: () => 0.27, wpOn: () => true }).hw;
  near(hw, 0.04, 1e-9, 'over the drawn water');
  // a counter face under the transom (its own normal down), seen from below and, at her silhouette, from behind (flipped to the eye)
  for (const nlY of [-0.95, 0.95]) {
    const t = wgslScope(GLB, 'fn livery(').lets(['y', 'side', 'notUp', 'boot', 'tops'], { lp: { y: 0.3 }, nl: { y: nlY }, nyT: -0.95 });
    assert.ok(t.tops > 0.99, `the counter is navy (nl.y ${nlY}): ${t.tops}`);
  }
  const up = wgslScope(GLB, 'fn livery(').lets(['y', 'side', 'notUp', 'boot', 'tops'], { lp: { y: 0.3 }, nl: { y: 0.95 }, nyT: 0.95 });
  assert.ok(up.tops < 0.01, 'an upward face keeps the gelcoat');
});

test('the live line\'s lap in the shader is its twin, a few cm, and it breaks along her (never a straight edge); calm keeps it small', () => {
  for (const w of [0, 0.2, 1, 4, 8, 12]) near(wgslScope(MENISCUS_WGSL, 'fn heroLapAmp(').expr('return ', { w }), lapAmp(w), 1e-3, `amp at ${w} m/s`);
  assert.ok(lapAmp(0.2) >= 0.02 && lapAmp(0.2) <= 0.035 && lapAmp(10) <= 0.09, 'an idle lap at rest, a few cm in a breeze');
  // the WGSL sum against lapAt (the sines' arguments as one dot product: the same numbers)
  const sum = (x, z, t, amp) => { let s = 0; for (const [kx, kz, w, a] of MENISCUS.waves) s += Number(a.toFixed(3)) * Math.sin(kx * x + kz * z - w * t); return s; };
  for (const [x, z, t] of [[0.3, -1.2, 0], [5.1, 2.2, 3.7], [-2, 7, 11.2]]) {
    const amp = 0.03, ref = lapAt(x, z, t, amp);
    assert.ok(Math.abs(ref - amp * (MENISCUS.bias + sum(x, z, t) * (0.75 + 0.25 * Math.sin(MENISCUS.beat[0] * t + MENISCUS.beat[1] * x + MENISCUS.beat[2] * z)))) < 1e-9);
  }
  // along a hull on any heading the line rises and falls by at least half its amp within 2 m
  for (let h = 0; h < Math.PI; h += Math.PI / 12) {
    let lo = Infinity, hi = -Infinity;
    for (let s = 0; s <= 2; s += 0.05) { const v = lapAt(Math.sin(h) * s, Math.cos(h) * s, 1.3, 1); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    assert.ok(hi - lo > 0.5, `heading ${(h * 57.3).toFixed(0)}°: ${(hi - lo).toFixed(2)}`);
  }
});

test('her contact plan in the shader is planHalfBeam with the taper at the transom; her line and shade are the hero\'s', () => {
  const codes = {};
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  createHeroContact({ device, reg: { shader: (l, code) => { codes[l] = code; return {}; }, add() {}, get: () => ({}) }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' } });
  const hl = 3.48, hb = HERO_CONTACT.halfB;
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const W = wgslScope(codes['boat-contact'], '@fragment fn fs(');
    const r = W.lets(['t', 'w'], { z: (2 * t - 1) * hl, hl, hb });
    near(r.w / hb, planHalfBeam(t, HERO_CONTACT.stern), 2e-3, `plan at ${t.toFixed(2)}`);
  }
  const L = HERO_CONTACT.look;
  const W = wgslScope(codes['boat-contact'], '@fragment fn fs(');
  near(W.lets(['ao'], { away: 0, dist: 0 }).ao, L.ao, 1e-3, 'her shade at the hull');
  const far = wgslScope(codes['boat-contact'], '@fragment fn fs(').lets(['ao'], { away: 1, dist: L.aoM }).ao;
  near(far, L.ao * (1 + L.sunSide) / Math.E, 1e-3, 'her side away from the sun, aoM out');
  assert.ok(L.ao > 0.42 && L.aoM > 0.7, 'darker and wider than the fleet\'s');
});

test('the bow\'s plan and the slow lace in the shader are their twins (BOW_FIT, BOW_LOW), and the lace is drawn', () => {
  const src = WAKE_READ_WGSL(4, { ...WAKE_SIZES.full, broken: true });
  const L = 7.26, Bm = DEFAULT_DIMS.HULL.beam;
  for (const a of [0.1, 0.5, 1, 2, 3, 4.5]) {
    const W = wgslScope(src, 'fn wakeAt(');
    const r = W.lets(['xf', 'hb'], { a, L, Bm });
    near(r.hb, bowHalfBreadth(a, L, Bm, WAKE.bwl), 1e-3, `plan ${a} m aft`);
  }
  for (const U of [0.5, 0.8, 1.0, 1.2, 1.6, 2.5]) {
    const W = wgslScope(src, 'fn wakeAt(');
    const { lk } = W.lets(['lk'], { U });
    near(BOW_LOW.gain * lk, bowWhite(U).lace, 1e-3, `lace at ${U} m/s`);
    if (lk <= 0) continue;
    assert.equal(W.cond('lk > 0.0', { lk, a: 0.5, L }), true, `the lace's guard lets her bow in at ${U} m/s`);
    W.lets(['sl', 'bw', 'band'], { a: 0.5, L, off: 0.05 });
    const v = W.expr('o.roll = ', { o: { roll: 0 }, lk, band: 1, tn: 1, wakeAir: () => 1, xz: [0, 0], fp: 0 });
    near(v, bowWhite(U).lace, 1e-3, `the lace's white at ${U} m/s`);
  }
});

test('the slow lace, the peel and the lee lanes read the water\'s own frame: a tuft stays put while she speeds up from rest', async () => {
  const src = WAKE_READ_WGSL(4, { ...WAKE_SIZES.full, broken: true });
  const al = wgslScope(src, 'fn wakeAt(').every('let along = ', { a: 3, U: 1.2, WAKEU: { dims: { w: 5 }, lee: { w: 1.2 } } }, 'fn wakeLanes(');
  assert.equal(al.length, 3, 'the lace, the lee lanes, the peel');
  for (const v of al) near(v, -2, 1e-9, 'a - the distance she has moved (never a speed × a time)');
  // the uniform: the distance summed from her moves; a jump adds nothing
  const dev = {
    createBuffer: (d) => ({ size: d.size, label: d.label }), createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d,
    createShaderModule: ({ label, code }) => ({ label, code, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d) => ({ label: d.label }), createRenderPipelineAsync: async (d) => ({ label: d.label }),
    queue: { writeBuffer() {} }, pushErrorScope() {}, popErrorScope: async () => null,
  };
  const reg = createPipelineRegistry(dev, { errors: [] });
  const fx = createWakeFx({ device: dev, reg, frameBGL: {}, frameBG: {}, U: { byteOffset: 0 }, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' }, broken: true });
  await reg.buildAll();
  const pass = { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {} }, c = { dispatches: 0 };
  const st = { x: 14222.9, z: -27195.9, heading: 3.4, u: 0 }, fw = [Math.sin(st.heading), -Math.cos(st.heading)];
  const P = [st.x + fw[0] * 6, st.z + fw[1] * 6];   // a tuft of water 6 m ahead of her centre
  const along = [];
  for (let i = 0; i < 300; i++) {   // 0 to 1.3 m/s in 5 s
    st.u = Math.min(1.3, i / 60 * 0.26); st.x += fw[0] * st.u / 60; st.z += fw[1] * st.u / 60;
    fx.track.update(null, st, 1 / 60); fx.run(pass, c);
    const b = fx.track.boat, rb = [P[0] - b.x - b.fx * 0.5 * fx.track.length, P[1] - b.z - b.fz * 0.5 * fx.track.length];
    along.push(-(rb[0] * b.fx + rb[1] * b.fz) - fx.uniforms[15]);
  }
  const live = along.slice(5);
  assert.ok(Math.max(...live) - Math.min(...live) < 1e-3, `the tuft's place in the water: ${(Math.max(...live) - Math.min(...live)).toFixed(5)} m`);
  const tr = createTravel(); tr.step(0, 0, 0, -1); tr.step(0, -2, 0, -1); tr.step(500, 0, 0, -1);
  assert.equal(tr.s, 2, 'a jump adds nothing');
});
