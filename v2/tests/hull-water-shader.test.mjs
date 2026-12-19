// Halcyon's waterline, the shaders against their JS twins: the generated WGSL's own lines run in JS (tests/helpers/wgslEval.mjs) and
// compared with the twins the other tests check (render/boatModels.js hullWaterlineK and hullFilm, render/boatContact.js planHalfBeam,
// render/wake.js bowHalfBreadth and bowWhite), so a shader edit cannot drift from what the tests hold. Also the slow lace's, the peel's
// and the lee lanes' water frame (v2/sim/wake.js createTravel): a tuft stays put in the water while she speeds up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wgslScope } from './helpers/wgslEval.mjs';
import { GLB_WGSL, hullWaterlineK, hullFilm, HULL_WATERLINE, LIVE_OFF } from '../render/boatModels.js';
import { POLICIES } from '../../src/core/features.js';
import { KIND } from '../render/boat/models.js';
import { planHalfBeam } from '../render/boatContact.js';
import { HERO_CONTACT, createHeroContact } from '../render/heroContact.js';
import { createWakeFx, bowHalfBreadth, bowWhite, BOW_LOW, WAKE_READ_WGSL } from '../render/wake.js';
import { createTravel, WAKE, WAKE_SIZES, TRAVEL_WRAP_M } from '../sim/wake.js';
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

// the hero contact shader's generated text (the stand-in GPU of the plan test above)
function heroContactCode() {
  const codes = {};
  const device = new Proxy({ createBuffer: (d) => ({ label: d?.label }), queue: { writeBuffer() {} } }, { get: (t, k) => (k in t ? t[k] : () => ({})) });
  createHeroContact({ device, reg: { shader: (l, code) => { codes[l] = code; return {}; }, add() {}, get: () => ({}) }, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' } });
  return codes['boat-contact'];
}
const twinLap = (xz, t, a) => lapAt(xz[0], xz[1], t, a);

test('surfaceOf hands the livery her live line: the lap at her world point and the wind\'s amp (never a flat or absent line)', () => {
  for (const [wind, x, z, t] of [[0.2, 1.3, -2.2, 3.1], [6, -4.1, 0.7, 11.9]]) {
    const W = wgslScope(GLB, `else if (kind == ${KIND.livery}) {`);
    const env = { v: { world: { y: 0.3, xz: [x, z] }, lp: { y: 0.3 }, nl: [0, 0, 1], uv: { x: 0.4 } }, M: { q: { y: 0 }, p: { w: 0 } }, mt: { ex: { y: 1 } }, F: { wind: { x: wind }, cam: { w: t } },
      waterAt: () => 0.27, wpOn: () => true, heroLapAmp: lapAmp, heroLap: twinLap, dpx: { y: 0.01 }, dpy: { y: 0.01 }, nl0: [0, 0, 1], normalize: (n) => n, s: {} };
    const { amp } = W.lets(['hw', 'amp'], env);
    near(amp, lapAmp(wind), 1e-9, `the amp at ${wind} m/s`);
    const a = W.args('livery(', { ...env, amp }, [8, 9]);
    near(a[8], lapAt(x, z, t, amp), 1e-9, 'the live line: the lap at her world point and the frame\'s time');
    assert.ok(Math.abs(a[8]) > 1e-3, 'the line moves off the drawn water');
    near(a[9], amp, 1e-9, 'its half height');
  }
});

test('shadeSurf draws the film: the lake\'s colour up to her live line, in her shade (filmShade), only where the film is', () => {
  const cond = (film) => wgslScope(GLB, 'fn shadeSurf(').cond('s.film', { s: { film } });
  const W = wgslScope(GLB, 'fn shadeSurf('); W.cond('s.film', { s: { film: 1 } });
  assert.equal(cond(0.5), true, 'a film of 0.5 draws'); assert.equal(cond(0), false, 'no film, no draw');
  const lw = W.lets(['Rw', 'lakeW'], { V: { x: 0, y: 0.2, z: -1 }, normalize: (v) => v, skyMirror: () => 1, pow: Math.pow, WUP: 0, LIGHT: { sun: { rgb: 0 }, sky: { rgb: 0 } }, PI: Math.PI, RINF: 1 });
  const mixAt = (col, film) => { const X = wgslScope(GLB, 'fn shadeSurf('); X.cond('s.film', { s: { film: 1 } }); return X.expr('col = ', { col, s: { film }, lakeW: 1 }); };
  near(mixAt(0, 1), HULL_WATERLINE.filmShade, 1e-9, 'all film: the lake × filmShade');
  near(mixAt(0.8, 0.5), 0.4 + 0.5 * HULL_WATERLINE.filmShade, 1e-9, 'half film');
  assert.ok(Number.isFinite(lw.lakeW));
});

test('shadeSurf bends a gloss face\'s normal back to grazing at her silhouette (the counter\'s corner), and leaves a face toward the eye', () => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const V = [0, 0.2, -0.98].map((x, _, a) => x / Math.hypot(...a));
  for (const [n0, lake, bend] of [[[0.1, -0.6, 0.79], 1, true], [[0, 0.3, -0.95], 1, false], [[0.1, -0.6, 0.79], 0, false]]) {
    const n = n0.map((x) => x / Math.hypot(...n0));
    const W = wgslScope(GLB, 'fn shadeSurf(');
    const env = { V, nW0: n, cW0: n, s: { lake }, dot: () => dot(n, V) };
    for (const m of ['let nW = ', 'let cW = ']) {
      const r = W.vec(m, env, ['nW0', 'cW0', 'V']);
      if (bend) near(dot(r, V), 0.05 / Math.hypot(...n.map((x, k) => x + V[k] * (0.05 - dot(n, V)))), 1e-6, `${m} turned back to grazing`);
      else near(dot(r, V), dot(n, V), 1e-9, `${m} as it was (lake ${lake}, n·V ${dot(n, V).toFixed(2)})`);
    }
  }
});

test('the wet strip mirrors the lake (s.lake), and its ragged top moves with time in both its grains', () => {
  const base = { y: 0.06, hw: 0.05, aaY: 0.004, lapH: 0.01, amp: 0.04, nyT: 0 };
  const env = (t, seed) => ({ lp: { y: base.y, z: 1.3 }, nl: { y: 0 }, ...base, F: { cam: { w: t } }, n01: (v) => (v[2] === seed ? 0.5 + 0.45 * Math.sin(3 * v[1]) : 0.5) });
  const names = ['y', 'side', 'notUp', 'boot', 'tops', 'lap', 'wl', 'un', 'hm', 'ct', 'sh', 'top', 'ws'];
  for (const seed of [3.1, 7.3]) {
    const tops = [0, 2.3, 5.1].map((t) => wgslScope(GLB, 'fn livery(').lets(names, env(t, seed)).top);
    assert.ok(Math.max(...tops) - Math.min(...tops) > 1e-3, `the grain seeded ${seed} moves with the frame's time: ${tops.map((x) => x.toFixed(4))}`);
  }
  const W = wgslScope(GLB, 'fn livery(');
  const r = W.lets(names, env(0, 0));
  assert.ok(r.ws > 0.5, `the strip is there: ${r.ws}`);
  near(W.expr('(*s).lake = ', { s: { lake: 0 }, ws: r.ws }), r.ws, 1e-9, 'the strip mirrors the lake by its share');
});

test('her contact line wavers with her live lap, and her shade is lighter on the sun\'s side', () => {
  const src = heroContactCode(), L = HERO_CONTACT.look;
  const lineAt = (lap) => {
    const W = wgslScope(src, '@fragment fn fs(');
    const env = { F: { wind: { x: 0.2 }, sun: { xz: 1, xyz: 2 } }, P: { xz: [0, 0] }, tt: 0, heroLapAmp: lapAmp, heroLap: (xz, t, a) => lap * a, x: 1, A: [1, 1], dot: () => 0, length: (v) => v, dist: 0.04, fw: 1e-4 };
    return W.lets(['la', 'lw', 'sdh', 'sl', 'away', 'line'], env);
  };
  const hi = lineAt(1.25), lo = lineAt(-0.75);
  assert.ok(hi.lw > 1.25 && lo.lw < 0.75, `the waver's width share: ${lo.lw.toFixed(2)} to ${hi.lw.toFixed(2)}`);
  assert.ok(hi.line - lo.line > 0.05, `wider where the lap climbs her: ${lo.line.toFixed(3)} to ${hi.line.toFixed(3)}`);
  // the sun on her starboard beam (A[0] · sun = 1): her starboard side (x > 0) is the sun's, her port side the one away from it
  const away = (x) => wgslScope(src, '@fragment fn fs(').lets(['la', 'lw', 'sdh', 'sl', 'away'], { F: { wind: { x: 0.2 }, sun: { xz: 1, xyz: 1.2 } }, P: { xz: [0, 0] }, tt: 0, heroLapAmp: lapAmp, heroLap: () => 0, x, A: [1, 1], dot: () => 1, length: (v) => v }).away;
  assert.ok(away(1) < -0.5 && away(-1) > 0.5, `starboard ${away(1).toFixed(2)}, port ${away(-1).toFixed(2)}`);
  const ao = (a) => wgslScope(src, '@fragment fn fs(').lets(['ao'], { away: a, dist: 0 }).ao;
  assert.ok(ao(away(1)) < L.ao && ao(away(-1)) > L.ao, 'less shade on the sun\'s side, more away from it');
});

test('the travel sum wraps into half its period either way, so its f32 keeps millimetres on a long sail', () => {
  const tr = createTravel(); let x = 0;
  tr.step(x, 0, 1, 0);
  let maxAbs = 0, sum = 0, prev = 0;
  for (let i = 0; i < 2000; i++) { x += 9.5; const s = tr.step(x, 0, 1, 0); maxAbs = Math.max(maxAbs, Math.abs(s)); const d = s - prev; sum += Math.abs(d) > 100 ? d + TRAVEL_WRAP_M * Math.sign(-d) : d; prev = s; }
  assert.ok(maxAbs <= TRAVEL_WRAP_M / 2, `bounded: ${maxAbs.toFixed(1)} m`);
  assert.ok(Math.abs(sum - 19000) < 1e-6, `every metre counted across the wraps: ${sum.toFixed(3)}`);
  assert.ok(Math.fround(TRAVEL_WRAP_M / 2 + 0.0005) !== Math.fround(TRAVEL_WRAP_M / 2), 'an f32 at the bound resolves 0.5 mm');
  const back = createTravel(); back.step(0, 0, 1, 0); let y = 0; for (let i = 0; i < 1000; i++) { y -= 9.5; back.step(y, 0, 1, 0); }
  assert.ok(Math.abs(back.s) <= TRAVEL_WRAP_M / 2, 'astern too');
});

test('her live waterline is a desktop\'s and a tablet\'s (src/core/features.js heroLap): a phone\'s hull reads no lap, strip noise or film', () => {
  const tier = (p, headless = false, flags = {}) => POLICIES.heroLap.tier(p, { headless, flags });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'on'); assert.equal(tier({ form: 'tablet', gpu: 2 }), 'on');
  assert.equal(tier({ form: 'phone', gpu: 0 }), 'off'); assert.equal(tier({ form: 'phone', gpu: 0, forced: true }, true), 'off', 'a capture forced to a phone');
  assert.equal(tier({ form: 'phone', gpu: 0 }, false, { lap: '1' }), 'on'); assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { lap: '0' }), 'off');
  const off = GLB_WGSL('', 'opaque', false);
  assert.ok(!/heroLap\(v\.world/.test(off) && /let amp = 0\.0;/.test(off) && /let top = 0\.0;/.test(off), 'no lap, no strip noise');
  assert.equal(LIVE_OFF.length, 3);
  // with no live line the livery is the contact tone on the drawn water: the strip and the film are gone, the tone stays
  const F = { cam: { w: 0 } };
  for (const y of [-0.02, 0, 0.01, 0.05]) {
    const W = wgslScope(off, 'fn livery(');
    const env = { lp: { y, z: 1.3 }, nl: { y: 0 }, nyT: 0, hw: y - 0.002, aaY: 0.004, lapH: 0, amp: 0, F, n01: () => 0.5 };
    W.lets(['y', 'side', 'notUp', 'boot', 'tops', 'lap', 'wl', 'un', 'hm', 'ct', 'sh', 'top', 'ws'], env);
    near(W.expr('(*s).alb *= ', env), hullWaterlineK(y, y - 0.002, 0.004, 0.5, 0, 0, 0.5), 2e-3, `the tone at ${y}`);
    near(W.expr('(*s).film = ', env), 0, 1e-12, 'no film');
  }
  assert.match(GLB_WGSL('', 'opaque'), /heroLap\(v\.world/, 'on by default');
});

test('rain tightens stainless highlights only on exposed, resolved surfaces', () => {
  function rough(rain, up, footprint, dry = 0.23) {
    const w = wgslScope(GLB, 'fn railRoughness(');
    const env = { rain, up, footprint, dry };
    w.lets(['wet', 'detail'], env);
    return w.expr('return ', env);
  }
  assert.equal(rough(0, 1, 0.001), 0.23);
  assert.equal(rough(1, -1, 0.001), 0.23);
  assert.equal(rough(1, 1, 0.02), 0.23);
  assert.ok(rough(1, 1, 0.001) < rough(0.5, 1, 0.001));
  assert.ok(rough(1, 1, 0.001) < rough(1, 0, 0.001));
  near(rough(1, 1, 0.001, 0.15), 0.12, 1e-6, 'polish limit');
});
