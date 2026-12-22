// The paddle-wheeler (South Lake's birthplace, phase C part 1; v2/sim/paddleWheeler.js, v2/render/paddleWheelerMesh.js,
// v2/render/paddleWheeler.js, v2/living/paddleWheeler.js, src/core/features.js paddleWheeler): the model builds (its size, the
// triangles per LOD, one draw while steady), a step between levels cross-fades (two draws for half a second), the wheel turns with her speed, she floats at the waterline, the LODs and the lite tier's reach,
// on her route in play (?paddle= places her for review), her wake in the vessels' map (yielding it to the glass boat), unnamed. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lodDither } from '../render/lodCut.js';
import { createPaddleWheeler, parsePaddle, wheelRate, PADDLE, TRAIL_DT } from '../sim/paddleWheeler.js';
import { lodFade, lodFadeState } from '../render/lodCut.js';
import { buildPaddle, buildPaddleMeshes, lodFor, LOD_FADE, hullHalfBeam, hullSheer, SLOT, VF, LOD_M, DRAW_M, PROMENADE, SHAPE } from '../render/paddleWheelerMesh.js';
import { createPaddleRender } from '../render/paddleWheeler.js';
import { createPaddlePlugin } from '../living/paddleWheeler.js';
import { sources, createVesselWake, VESSEL } from '../render/vesselWake.js';
import { createWakeFx } from '../render/wake.js';
import { createPipelineRegistry } from '../engine/pipelines.js';
import { createFeatures, POLICIES } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';
import { parseV2Flags, V2_ROWS } from '../engine/flags.js';
import { GLOW_FLOATS } from '../sim/night.js';

const KN = 0.514444;
// a fake GPU (the glass boat's test's): the calls recorded, nothing drawn
function fakeGpu() {
  const calls = { writes: [], buffers: [], data: {} };
  const device = {
    createBuffer: (d) => { calls.buffers.push(d); return { size: d.size, label: d.label }; }, createTexture: (d) => ({ ...d, createView: () => ({}) }), createSampler: () => ({}),
    createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d,
    createShaderModule: ({ label, code }) => ({ label, code, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d) => ({ label: d.label }), createRenderPipelineAsync: async (d) => ({ label: d.label }),
    queue: { writeBuffer: (buf, o, d, dOff = 0, n = d?.length) => { calls.writes.push(buf.label); if (d instanceof Float32Array) calls.data[buf.label] = d.slice(dOff, dOff + n); } }, pushErrorScope() {}, popErrorScope: async () => null,
  };
  globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 }; globalThis.GPUBufferUsage ??= { COPY_DST: 8, UNIFORM: 64, STORAGE: 128, VERTEX: 32 };
  globalThis.GPUBufferUsage.VERTEX ??= 32;
  const errors = [], reg = createPipelineRegistry(device, { errors });
  const base = { device, reg, frameBGL: {}, frameBG: {}, U: { byteOffset: 0 }, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' },
    shadow: { view: {}, sampler: {}, buffer: {} }, depthFormat: 'depth32float', msaa: 4 };
  return { device, reg, errors, calls, base };
}
const passRec = () => { const draws = []; return { draws, setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, draw: (...a) => draws.push(a), dispatchWorkgroups() {} }; };
const bbox = (a) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += VF) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[i + k]); hi[k] = Math.max(hi[k], a[i + k]); } return { lo, hi }; };

// ---- the model ----
test('the model builds: about 46 m long on the guards and the wheel, 10 m on the guards, the stacks about 13 m up; every LOD lighter than the last; every vertex finite, every slot known', () => {
  const known = new Set(Object.values(SLOT));
  const tris = {};
  for (const lod of ['near', 'mid', 'far']) {
    const a = buildPaddle({ lod });
    assert.equal(a.length % (VF * 3), 0, `${lod}: whole triangles`);
    for (let i = 0; i < a.length; i++) assert.ok(Number.isFinite(a[i]), `${lod}: finite at ${i}`);
    for (let i = 6; i < a.length; i += VF) assert.ok(known.has(a[i]), `${lod}: slot ${a[i]}`);
    const { lo, hi } = bbox(a);
    let hullLo = Infinity; for (let i = 0; i < a.length; i += VF) if (a[i + 6] < SLOT.wheel) hullLo = Math.min(hullLo, a[i + 1]);
    const L = hi[2] - lo[2], B = hi[0] - lo[0];
    assert.ok(L > 45 && L < 47.5, `${lod}: length ${L.toFixed(2)} m`);
    assert.ok(B > 9.8 && B < 10.3, `${lod}: beam ${B.toFixed(2)} m`);
    assert.ok(hi[1] > 12.3 && hi[1] < 13.6, `${lod}: the stacks and mast ${hi[1].toFixed(2)} m`);
    assert.ok(hullLo >= -0.31, `${lod}: nothing modelled deep under the water but the wheel (${hullLo.toFixed(2)})`);
    assert.ok(lo[1] < -0.5 && lo[1] > -1.0, `${lod}: the wheel's buckets dip into the water (${lo[1].toFixed(2)} m)`);
    tris[lod] = a.length / VF / 3;
  }
  assert.ok(tris.near > 3 * tris.mid && tris.mid > 2.5 * tris.far, JSON.stringify(tris));
  assert.ok(tris.near <= 16000, `near ${tris.near} tris`);
  assert.ok(tris.mid <= 3000, `mid ${tris.mid} tris`);
  assert.ok(tris.far <= 800, `far ${tris.far} tris`);
  const { runs } = buildPaddleMeshes();
  assert.deepEqual(Object.keys(runs), ['near', 'mid', 'far']);
  assert.equal(runs.mid.first, runs.near.count); assert.equal(runs.far.first, runs.near.count + runs.mid.count);
});

test('the bow wave hugs both sides of the near stem, vanishes at rest and adds no draw', async () => {
  for (const lod of ['near', 'mid', 'far']) {
    const a = buildPaddle({ lod });
    const sides = new Set();
    let count = 0;
    for (let i = 0; i < a.length; i += VF) {
      if (a[i + 6] !== SLOT.surge) continue;
      const x = a[i], z = a[i + 2];
      assert.ok(z >= PADDLE.bowZ && z <= PADDLE.bowZ + 9);
      assert.ok(Math.abs(Math.abs(x) - hullHalfBeam(z)) <= 0.451);
      sides.add(Math.sign(x));
      count++;
    }
    assert.equal(sides.size, lod === 'near' ? 2 : 0);
    assert.ok(count <= 300 * 3);
  }
  const G = fakeGpu(), R = createPaddleRender(G.base);
  await G.reg.buildAll();
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 0 });
  for (const [speed, home, expected] of [[0, false, 0], [2, false, 0.5], [5, false, 1], [2, true, 0]]) {
    Object.assign(S.boat, { v: speed, home });
    R.update(S, { eye: [50, 2, 0], heightAt: () => 0 });
    const pass = passRec();
    R.draw(pass, { calls: 0, triangles: 0 });
    assert.equal(G.calls.data['paddle-instance'][17], expected);
    assert.equal(pass.draws.length, 1);
  }
});

test('the model: a sheer that rises to the bow, a fine entry, the wheel aft of her transom, its buckets in every LOD', () => {
  assert.ok(hullSheer(PADDLE.bowZ) > hullSheer(0) + 0.8, 'the sheer rises forward');
  assert.ok(hullSheer(PADDLE.transomZ) > hullSheer(0), 'and a little aft');
  assert.ok(hullHalfBeam(PADDLE.bowZ) < 0.05 && Math.abs(hullHalfBeam(0) - PADDLE.hullBeam / 2) < 1e-9, 'a stem and full sections amidships');
  for (const lod of ['near', 'mid', 'far']) {
    const a = buildPaddle({ lod });
    let n = 0, zmin = Infinity;
    for (let i = 0; i < a.length; i += VF) if (a[i + 6] >= SLOT.wheel) { n++; zmin = Math.min(zmin, a[i + 2]); }
    assert.ok(n > 0, `${lod}: a wheel`);
    assert.ok(zmin > PADDLE.transomZ, `${lod}: the wheel aft of the transom (${zmin.toFixed(2)})`);
  }
});

test('one solid pipeline, one draw a frame while steady: the LOD for her distance (near within 330 m on the full tier), nothing past the draw distance; the lite tier never takes near and stops at half the distance', async () => {
  for (const tier of ['full', 'lite']) {
    const G = fakeGpu();
    const R = createPaddleRender({ ...G.base, tier });
    const names = tier === 'full' ? ['paddle-solid', 'paddle-contact'] : ['paddle-solid'];   // the full tier: her contact with the water too (render/boatContact.js)
    assert.equal(await G.reg.buildAll(), names.length); assert.deepEqual([...G.reg.names()].sort(), [...names].sort()); assert.deepEqual(G.errors, []);
    const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 0 });
    const seen = {};
    for (const d of [60, 300, 400, 1400, 1600, 3400, 3600, 6900, 7100]) {
      R.update(S, { eye: [d, 2, 0], heightAt: () => 0 });
      const p = passRec(), c = { calls: 0, triangles: 0 };
      R.draw(p, c);
      seen[d] = R.stats.lod;
      if (R.stats.lod) { assert.equal(p.draws.length, 1, `${tier} ${d} m: one draw`); assert.equal(c.calls, 1); assert.equal(c.triangles, R.mesh.runs[R.stats.lod].count / 3); }
      else assert.equal(p.draws.length, 0, `${tier} ${d} m: none`);
    }
    if (tier === 'full') assert.deepEqual(seen, { 60: 'near', 300: 'near', 400: 'mid', 1400: 'mid', 1600: 'far', 3400: 'far', 3600: 'far', 6900: 'far', 7100: null });
    else assert.deepEqual(seen, { 60: 'mid', 300: 'mid', 400: 'mid', 1400: 'mid', 1600: 'far', 3400: 'far', 3600: null, 6900: null, 7100: null });
  }
  // hysteresis: she holds her LOD a few per cent past the band's edge
  assert.equal(lodFor(LOD_M.near * 1.03, 'near'), 'near'); assert.equal(lodFor(LOD_M.near * 0.97, 'mid'), 'mid'); assert.equal(lodFor(LOD_M.near * 0.9, 'mid'), 'near');
  assert.equal(DRAW_M.lite * 2, DRAW_M.full);
});

// the shader's screen door (render/lodCut.js LOD_CUT_WGSL): true = this pixel, of noise g, is cut from the level with code c
const cutAt = (g, c) => (c <= 0 ? false : c >= 2 ? g >= c - 2 : g < c);

test('a step between levels cross-fades: both levels drawn for half a second, their screen doors covering each pixel once; a fade asked back reverses where it is; a cut, the first frame or her jump takes the level at once', () => {
  const st = lodFadeState(), dt = 1 / 60, nearIn = LOD_M.near * (1 - LOD_M.hyst);
  lodFade(st, nearIn + 20, { pick: lodFor, dt });
  assert.deepEqual(st, { band: 'mid', from: null, k: 1 }, 'the first frame: her level at once');
  lodFade(st, nearIn - 1, { pick: lodFor, dt });
  assert.deepEqual([st.band, st.from, st.k], ['near', 'mid', 0], 'closing past the near edge: near arrives, mid leaves');
  let frames = 0;
  while (st.from) { lodFade(st, nearIn - 2, { pick: lodFor, dt }); frames++; }
  assert.ok(Math.abs(frames * dt - LOD_FADE.fadeS) <= dt, `the fade lasts ${(frames * dt).toFixed(3)} s`);
  assert.equal(lodDither(st, 'near'), 0, 'steady: drawn whole'); assert.equal(lodDither(st, 'mid'), -1, 'the old level gone');
  // half way into a fade back out, she turns and closes again: the fade reverses where it is
  lodFade(st, LOD_M.near * 1.1, { pick: lodFor, dt });
  assert.deepEqual([st.band, st.from], ['mid', 'near']);
  for (let i = 0; i < 15; i++) lodFade(st, LOD_M.near * 1.1, { pick: lodFor, dt });
  const k = st.k;
  lodFade(st, nearIn - 5, { pick: lodFor, dt });
  assert.deepEqual([st.band, st.from], ['near', 'mid']); assert.ok(Math.abs(st.k - (1 - (k + dt / LOD_FADE.fadeS))) < 1e-9, `the share reversed (after this frame's step): ${k.toFixed(3)} → ${st.k.toFixed(3)}`);
  // every pixel is drawn by exactly one level at every share
  for (const kk of [0, 0.01, 0.25, 0.5, 0.75, 0.99]) {
    const f = { band: 'near', from: 'mid', k: kk };
    for (let g = 0; g < 1; g += 1 / 256) assert.equal(Number(!cutAt(g, lodDither(f, 'near'))) + Number(!cutAt(g, lodDither(f, 'mid'))), 1, `k ${kk}, g ${g}`);
  }
  // a new step while she fades waits for the fade to end: the leaving level is never dropped part way
  const k0 = st.k;
  lodFade(st, LOD_M.mid * 1.2, { pick: lodFor, dt });
  assert.deepEqual([st.band, st.from], ['near', 'mid'], 'far asked mid-fade: the near-mid fade goes on');
  assert.ok(Math.abs(st.k - k0 - dt / LOD_FADE.fadeS) < 1e-9, 'its share keeps growing');
  while (st.from === 'mid') lodFade(st, LOD_M.mid * 1.2, { pick: lodFor, dt });
  assert.deepEqual([st.band, st.from, st.k], ['far', 'near', 0], 'once near is whole, the step to far starts its own fade');
  // a cut bands afresh
  lodFade(st, LOD_M.mid * 1.2, { pick: lodFor, dt, cut: true });
  assert.deepEqual(st, { band: 'far', from: null, k: 1 });
});

test('the drawing: her step to the near level as she closes is two draws for half a second (the near level, then the mid on its own record, complementary codes), then the near one alone; a camera cut is one draw at once', async () => {
  for (const variant of ['3deck', '2deck']) {
    const G = fakeGpu();
    const R = createPaddleRender({ ...G.base, variant });
    await G.reg.buildAll();
    const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 0 });
    const near = variant === '3deck' ? LOD_M.near : 140, dt = 1 / 60;
    let d = near * 1.02, fading = 0, last = null;
    const frame = () => { R.update(S, { eye: [d, 2, 0], heightAt: () => 0, dt }); const p = passRec(), c = { calls: 0, triangles: 0 }; R.draw(p, c); return { p, c, inst: G.calls.data['paddle-instance'] }; };
    frame();
    assert.equal(R.stats.lod, 'mid', `${variant}: mid outside the near edge`);
    for (let i = 0; i < 120; i++) {
      d -= 0.5;   // 30 m/s of closing (her 8 kn and the player's 9 kn head on, and more)
      const { p, c, inst } = frame();
      if (R.stats.from) {
        fading++;
        assert.equal(p.draws.length, 2, `${variant}: both levels while she fades`);
        assert.deepEqual(p.draws.map((a) => a[3]), [0, 1], 'record 0 the new level, record 1 the old');
        assert.equal(p.draws[0][0], R.mesh.runs.near.count); assert.equal(p.draws[1][0], R.mesh.runs.mid.count);
        assert.equal(c.triangles, (R.mesh.runs.near.count + R.mesh.runs.mid.count) / 3);
        const cNew = inst[16], cOld = inst[5 * 4 + 16];
        assert.ok(cNew >= 2 && cNew <= 3 && cOld >= 0 && cOld <= 1 && Math.abs(cNew - 2 - cOld) < 1e-6, `${variant}: complementary codes ${cNew} ${cOld}`);
        assert.deepEqual([...inst.slice(0, 12)], [...inst.slice(20, 32)], 'one pose on both records');
      } else if (last) assert.equal(p.draws.length, 1);
      last = R.stats.lod;
    }
    assert.equal(R.stats.lod, 'near');
    assert.ok(Math.abs(fading * dt - LOD_FADE.fadeS) <= dt * 1.01, `${variant}: faded over ${fading} frames`);
    // a camera cut (the eye jumps): the level at once, one draw
    d = near * 3; const { p } = frame();
    assert.equal(R.stats.lod, 'mid'); assert.equal(R.stats.from, null); assert.equal(p.draws.length, 1);
  }
});

// ---- the motion ----
test('under way: she runs along her heading at the set speed; the wheel turns with her speed (about 15 rpm at 8 kn, none stopped), its buckets sweeping aft under her', () => {
  const S = createPaddleWheeler({ x: 100, z: 200, headingDeg: 90, kn: 8 });
  const dt = 1 / 30;
  const a0 = S.boat.wheel;
  for (let i = 0; i < 60 / dt; i++) S.post(dt);
  assert.ok(Math.abs(S.boat.x - (100 + 8 * KN * 60)) < 0.5, `east ${S.boat.x.toFixed(1)}`); assert.ok(Math.abs(S.boat.z - 200) < 1e-6);
  const rpm = S.boat.wheelRate * 60 / (2 * Math.PI);
  assert.ok(rpm > 13 && rpm < 18, `${rpm.toFixed(1)} rpm`);
  assert.ok(Math.abs(wheelRate(8 * KN) * 2 - wheelRate(16 * KN)) < 1e-9, 'the rate in proportion to the speed');
  // the buckets' speed through the water is her speed plus the slip (aft under her: the vertex shader turns them by -angle)
  assert.ok(S.boat.wheelRate * PADDLE.wheel.r > 8 * KN, 'the buckets move faster than she does');
  assert.notEqual(S.boat.wheel, a0);
  const stopped = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 0 });
  for (let i = 0; i < 100; i++) stopped.post(dt);
  assert.equal(stopped.boat.wheelRate, 0); assert.equal(stopped.boat.wheel, 0); assert.equal(stopped.boat.v, 0);
  // the trail: a sample every TRAIL_DT s, newest first
  assert.ok(Math.abs(S.trail.length - Math.ceil(40 / TRAIL_DT)) <= 2, `${S.trail.length} samples`);
  assert.ok(S.trail[0].age < S.trail[1].age);
});

test('she eases up from rest like a 300 t hull, and stops short of shoal water ahead', () => {
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 8, settled: false });
  for (let i = 0; i < 300; i++) S.post(0.1);
  assert.ok(S.boat.v > 0.4 * 8 * KN && S.boat.v < 0.6 * 8 * KN, `30 s from rest: ${S.boat.v.toFixed(2)} m/s`);
  // a shore 400 m north: deep water until z -400
  const depthAt = (x, z) => (z < -400 ? 1 : 30);
  const T = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 8, depthAt });
  for (let i = 0; i < 3000; i++) T.post(0.1);
  assert.ok(T.boat.stopped, 'stopped');
  assert.ok(T.boat.z > -400 + PADDLE.length / 2, `her bow short of the shoal: ${T.boat.z.toFixed(1)}`);
});

test('floating at the waterline: her pose rides the drawn water\'s mean under her ends and guards, a 46 m hull\'s pitch and roll only a share of its slope; her mesh crosses y 0 all round', () => {
  const G = fakeGpu();
  const R = createPaddleRender({ ...G.base, tier: 'full' });
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 0 });
  R.update(S, { eye: [50, 3, 0], heightAt: () => 0.4 });
  assert.equal(R.stats.y, 0.4);
  const flat = R.pose; assert.ok(Math.abs(flat[5] - 1) < 1e-6 && Math.abs(flat[7] - 0.4) < 1e-6, 'level, at the water');
  // a 1 m swell along her (bow up): pitch a share of the slope
  R.update(S, { eye: [50, 3, 0], heightAt: (x, z) => -z / 34 });
  const pitch = Math.asin(-R.pose[6]);   // row 1, column z (her aft axis's rise)
  assert.ok(Math.abs(pitch) > 0 && Math.abs(pitch) < Math.atan(1 / 34), `pitch ${(pitch * 180 / Math.PI).toFixed(2)}°`);
  // the hull's sheets cross the waterline at every station (nothing floats above it, nothing sinks)
  const a = buildPaddle({ lod: 'mid' });
  let below = 0, above = 0;
  for (let i = 0; i < a.length; i += VF) if (a[i + 6] === SLOT.hull) { if (a[i + 1] < 0) below++; else if (a[i + 1] > 1.5) above++; }
  assert.ok(below > 20 && above > 20, `${below} under, ${above} over`);
});

// ---- the wake and the lights ----
test('her wake: the wheel\'s wide wash, a V and the stem\'s foam while she makes way; nothing at rest', () => {
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 8 });
  for (let i = 0; i < 20 / 0.05; i++) S.post(0.05);
  const focus = { x: S.boat.x, z: S.boat.z, fx: 1, fz: 0 };
  const src = sources(S.emitters(), focus);
  assert.ok(src.kelvin.length > 10 && src.strips.length > 10 && src.noses.length === 1, JSON.stringify({ k: src.kelvin.length, s: src.strips.length, n: src.noses.length }));
  assert.ok(src.strips.some((s) => s[6] >= 7), 'the wheel\'s wash 7 m wide');
  const R = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 0 });
  for (let i = 0; i < 100; i++) R.post(0.05);
  const r = sources(R.emitters(), { x: 0, z: 0, fx: 1, fz: 0 });
  assert.equal(r.kelvin.length + r.strips.length + r.noses.length, 0);
});

test('one vessels\' map on the page: hers yields to the glass boat\'s, never clears it, and holds the map between its half-rate runs', async () => {
  const G = fakeGpu();
  const wake = createWakeFx({ ...G.base, creature: 128, vessel: VESSEL.size });
  const tour = createVesselWake({ device: G.device, reg: G.reg, wake });
  const mine = createVesselWake({ device: G.device, reg: G.reg, wake, name: 'paddle-wake' });
  await G.reg.buildAll(); assert.deepEqual(G.errors, []);
  assert.ok(G.reg.names().includes('vessel-wake') && G.reg.names().includes('paddle-wake'));
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 8 });
  for (let i = 0; i < 200; i++) S.post(0.05);
  const focus = { x: S.boat.x, z: S.boat.z, fx: 1, fz: 0 };
  // the glass boat far (her map off every frame), the paddle-wheeler's on: the map stays on through her skipped frames
  for (let f = 0; f < 6; f++) { tour.update(null, null); mine.update(S.emitters(), focus, f); assert.equal(wake.vessel.on, 1, `frame ${f}`); }
  // the glass boat's map live: hers pauses and leaves the switch alone
  wake.vessel.on = 1; mine.pause();
  assert.equal(wake.vessel.on, 1); assert.equal(mine.stats.on, false);
  const p = passRec(), c = { dispatches: 0 }; mine.run(p, c); assert.equal(c.dispatches, 0, 'no dispatch while paused');
});

test('her nav lights at night (masthead, sidelights by sector, stern), none by day', () => {
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 0 });
  const out = new Float32Array(8 * GLOW_FLOATS);
  assert.equal(S.lights(out, 0, { sunElevDeg: 30, eye: [0, 2, -200] }), 0);
  const n = S.lights(out, 0, { sunElevDeg: -12, eye: [0, 2, -200] });   // seen dead ahead: masthead, red and green; not the stern light
  assert.equal(n, 4);
  const rad = Array.from({ length: n }, (_, i) => out[i * GLOW_FLOATS + 7]);
  assert.ok(rad[0] > 0 && rad[1] > 0 && rad[2] > 0, 'masthead and both sidelights ahead'); assert.ok(rad[3] < rad[0] * 0.05, 'no stern light from ahead');
  S.lights(out, 0, { sunElevDeg: -12, eye: [0, 2, 200] });
  assert.ok(out[3 * GLOW_FLOATS + 7] > 0 && out[0 * GLOW_FLOATS + 7] < 1e-3, 'from astern: the stern light, not the masthead');
});

// ---- the policy and the review row ----
const fakeProfile = (win, gpu) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu }), on: () => () => {} });
const tierOf = (dev, gpu, flags = {}, headless = false, search = '') => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search } }, gpu), doc: null }).configure({ headless, flags }).feature('paddleWheeler').tier;

test('on in play (her route): full on a desktop or a tablet at L0-L1, lite at L2-L3, none on a phone (placed for review: lite); a capture full; ?paddle=0 off', () => {
  for (const [dev, g, want, placed] of [['desktop', 0, 'full'], ['desktop', 1, 'full'], ['desktop', 2, 'lite'], ['ipadPro', 3, 'lite'], ['iphoneTurned', 1, 'off', 'lite'], ['androidSideways', 2, 'off', 'lite']]) {
    assert.equal(tierOf(dev, g), want, `${dev} L${g}`);
    assert.equal(tierOf(dev, g, { paddle: '11800,-875,95' }), placed ?? want, `${dev} L${g} placed`);
  }
  assert.equal(tierOf('iphoneTurned', 1, {}, true), 'full', 'a capture: the same frame on every machine');
  assert.equal(tierOf('desktop', 0, {}, true, '?profile=form:phone,gpu:2'), 'off', 'a forced phone capture: none');
  assert.equal(tierOf('desktop', 0, { paddle: '0' }), 'off');
  assert.ok(POLICIES.paddleWheeler.why.length > 20);
});

test('the review row: ?paddle=x,z,heading[,kn] parses to a pose (8 kn by default, capped), junk and 0 to none; the plug-in makes nothing without it or a route', async () => {
  assert.deepEqual(parsePaddle('11800,-875,95'), { x: 11800, z: -875, headingDeg: 95, kn: 8 });
  assert.deepEqual(parsePaddle('1,2,3,4.5'), { x: 1, z: 2, headingDeg: 3, kn: 4.5 });
  assert.equal(parsePaddle('1,2,3,99').kn, 14);
  for (const v of [null, '', '0', 'off', 'abc', '5']) assert.equal(parsePaddle(v), null, String(v));
  assert.equal(parseV2Flags('?paddle=11800,-875,95').paddle, '11800,-875,95');
  assert.equal(parseV2Flags('').paddle, null);
  const G = fakeGpu();
  assert.equal(createPaddlePlugin({ ...G.base, flags: {} }), null, 'no pose, no route row: nothing');
  const P = createPaddlePlugin({ ...G.base, flags: { paddle: '0,0,90,8' }, tier: 'lite' });
  await G.reg.buildAll();
  P.attach({});
  for (let i = 0; i < 30; i++) P.post(1 / 30);
  P.fill([100, 2, 0], 40, { heightAt: () => 0 });
  const p = passRec(), c = { calls: 0, triangles: 0 }; P.draw(p, c);
  assert.equal(p.draws.length, 1); assert.equal(P.stats().render.lod, 'mid', 'lite: the mid LOD near the eye');
  P.fill([100, 2, 0], 40, { heightAt: () => 0, race: true }); const p2 = passRec(); P.draw(p2, { calls: 0, triangles: 0 });
  assert.equal(p2.draws.length, 0, 'a race: not drawn');
});

test('the two-deck boat: the review row\'s fifth field or the row\'s variant; the 46 m boat otherwise', async () => {
  const G = fakeGpu();
  const on = createPaddlePlugin({ ...G.base, flags: { paddle: '0,0,90,8,2deck' } });
  const off = createPaddlePlugin({ ...fakeGpu().base, flags: { paddle: '0,0,90,8' } });
  assert.equal(on.variant, '2deck'); assert.equal(off.variant, '3deck');
  await G.reg.buildAll();
  on.attach({}); for (let i = 0; i < 30; i++) on.post(1 / 30);
  assert.ok(Math.abs(on.sim.targets()[0].L - 19.6) < 0.01, 'her own hit box');
  on.fill([60, 2, 0], 40, { heightAt: () => 0 }); const p = passRec(), c = { calls: 0, triangles: 0 }; on.draw(p, c);
  assert.equal(p.draws.length, 1); assert.equal(on.stats().render.lod, 'near'); assert.ok(c.triangles < 7500, `${c.triangles} triangles`);
  const W = (await import('../../src/waters/tahoe-emerald.json', { with: { type: 'json' } })).default;
  const tc = W.regions.flatMap((r) => r.traffic ?? []).find((r) => r.id === 'paddle-tc'), zc = W.regions.flatMap((r) => r.traffic ?? []).find((r) => r.id === 'paddle-zephyr');
  assert.equal(tc.variant, '2deck'); assert.equal(zc.variant, undefined, 'Zephyr Cove keeps the 46 m boat');
  assert.equal(createPaddlePlugin({ ...fakeGpu().base, flags: {}, row: tc }).variant, '2deck');
  assert.equal(createPaddlePlugin({ ...fakeGpu().base, flags: {}, row: zc }).variant, '3deck');
});

test('unnamed: no name, no lettering slot, no real boat\'s name in her rows', () => {
  assert.equal(PADDLE.name, null);
  assert.ok(!Object.keys(SLOT).some((k) => /name|text|glyph|letter|logo|livery/i.test(k)), Object.keys(SLOT).join());
  const texts = [POLICIES.paddleWheeler.why, POLICIES.paddleWheeler.aliases, V2_ROWS.find((r) => r.name === 'paddle').doc];
  for (const t of texts) for (const w of ['Queen', 'Dixie', 'Rose', 'Zephyr', 'M.S.', 'Cruises']) assert.ok(!t.includes(w), `${w} in "${t}"`);
});

test('the stair clears the upper cabin and flag, the canopy and open wheel survive every level', () => {
  const P = PROMENADE, { deck2, deck3, cabin2, flag } = SHAPE;
  const top = deck3.zc + deck3.b, landing = top + P.run;
  assert.ok(top > cabin2.zc + cabin2.b && landing < deck2.zc + deck2.b - 0.8);
  assert.ok(landing < flag.z);
  assert.ok(P.seatX - P.halfSeat > P.stairX && P.seatX + P.halfSeat < P.awningX);
  assert.ok(P.eave >= 2 && P.front > P.rows[2] + P.seatDepth && P.back > P.rows.at(-1) + P.seatDepth);
  const { data, runs } = buildPaddleMeshes();
  assert.ok(data.byteLength <= 1097376, 'stay within the original combined mesh allocation');
  for (const [level, run] of Object.entries(runs)) {
    let roof = 0, buckets = 0;
    for (let i = run.first * VF; i < (run.first + run.count) * VF; i += VF) {
      if (data[i + 6] === SLOT.canvas) {
        assert.ok(data[i + 1] > deck3.y1 + 1.8);
        roof++;
      }
      if (data[i + 6] === SLOT.wheel) {
        const w = PADDLE.wheel;
        assert.ok(Math.hypot(data[i + 1] - w.y, data[i + 2] - w.z) > 0.20, 'no solid cap across the wheel');
        buckets++;
      }
    }
    assert.ok(roof > 0 && buckets >= PADDLE.wheel.buckets * 6, level);
  }
});

test('upper deck passengers sit on benches away from the stairs and stay below the canvas', () => {
  for (const lod of ['near', 'mid', 'far']) {
    const mesh = buildPaddle({ lod });
    const rows = new Set();
    for (let i = 0; i < mesh.length; i += VF) {
      const slot = mesh[i + 6];
      if (slot !== SLOT.coat && slot !== SLOT.skin && slot !== SLOT.cap) continue;
      assert.ok(slot < SLOT.wheel);
      const x = mesh[i], height = mesh[i + 1] - SHAPE.deck3.y1, z = mesh[i + 2];
      assert.ok(height >= 0.45 && height < PROMENADE.eave);
      assert.ok(Math.abs(Math.abs(x) - PROMENADE.seatX) < PROMENADE.halfSeat);
      const row = PROMENADE.rows.findIndex(a => z >= a - 0.22 && z < a + PROMENADE.seatDepth);
      assert.ok(row >= 0);
      rows.add(Math.sign(x) * (1 + row));
    }
    assert.equal(rows.size, lod === 'far' ? 0 : 4);
  }
});

test('the excursion boat boards in one draw and empties the decks overnight', async () => {
  const G = fakeGpu();
  const R = createPaddleRender({ ...G.base, tier: 'full' });
  await G.reg.buildAll();
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 90, kn: 0 });
  function draw(home, boarding, distance) {
    Object.assign(S.boat, { home, boarding });
    R.update(S, { eye: [distance, 4, 0], heightAt: () => 0 });
    const c = { calls: 0, triangles: 0 };
    R.draw(passRec(), c);
    assert.equal(c.calls, 1);
    return c.triangles;
  }
  for (const d of [60, 600, 2000]) {
    const empty = draw(true, false, d), full = draw(true, true, d);
    assert.equal(draw(false, false, d), full);
    assert.equal(full > empty, d < 1500);
  }
  assert.ok(SHAPE.stacks.z < SHAPE.pilot.zc - SHAPE.pilot.b);
  assert.ok(SHAPE.stacks.y1 > SHAPE.pilotRoof.y1);
});
