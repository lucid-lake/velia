// The spray blown off a storm's breaking crests (v2/sim/crestSpray.js, render/crestSpray.js): none in a fair breeze, from a
// strong wind's onset and under the storm's outflow; thrown only from a cap the foam map holds as breaking now (fresh and
// dense, the chop undamped); a puff lifts off the crest, is carried a few metres downwind and is back in the sea within a
// second or two, before its slot is thrown again; a cell keeps its slots as the eye moves; none on the lite water or under
// Reduced Motion; a phone builds none; the toss reads the foam map's last write; nothing run or drawn under the onset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CREST_SPRAY, crestSprayWeight, capSource, throwOf, puffAt, emitterGrid, slotCell, crestSprayLevel } from '../sim/crestSpray.js';
import { CREST_SPRAY_WGSL, CREST_TOSS_WGSL, createCrestSpray } from '../render/crestSpray.js';
import { STORM_WATER } from '../render/water.js';
import { FOAM_MAP } from '../render/web-ocean/foamMap.js';
import { wgslStruct } from '../engine/uniforms.js';
import { lintWgsl } from '../engine/wgsl-lint.js';
import { POLICIES } from '../../src/core/features.js';

test('the weight: none in a fair breeze, from Beaufort 7 with no storm, under the outflow from 8 m/s of the sea\'s wind, full by 12', () => {
  assert.equal(crestSprayWeight(8, 0), 0);
  assert.equal(crestSprayWeight(13.9, 0), 0);
  assert.ok(crestSprayWeight(16, 0) > 0.2 && crestSprayWeight(16, 0) < 0.8);
  assert.equal(crestSprayWeight(19, 0), 1);
  assert.equal(crestSprayWeight(7, 1), 0, 'a lull ahead of the line throws none');
  assert.equal(crestSprayWeight(12.8, 1), 1, 'the default storm');
  assert.ok(crestSprayWeight(10, 0.5) < crestSprayWeight(10, 1), 'a weaker outflow, less spray');
});

test('the source: a cap breaking now throws; old foam, thin foam and the bed\'s calm do not', () => {
  assert.equal(capSource(1, 1), 1, 'a held fold: fresh 1, dense foam');
  // a cap a second after its fold let go: its freshness decayed at the map's rate, its foam still dense (the water still draws it)
  assert.equal(capSource(1, Math.exp(-FOAM_MAP.freshDecay * 1)), 0, 'the cap fading on the water throws none');
  // the foam the water draws no cap from (render/water.js capMem: under 0.2 / 1.2) throws none, however fresh
  assert.equal(capSource(STORM_WATER.capMem[1] / STORM_WATER.capMem[0], 1), 0, 'foam too thin to draw');
  assert.equal(capSource(1, 1, 0), 0, 'the chop the bed damps');
  let prev = -1;
  for (let f = 0; f <= 1.0001; f += 0.05) { const s = capSource(1, f); assert.ok(s >= prev, 'fresher, more'); prev = s; }
});

test('a puff: lifts off the crest, is carried a few metres downwind, falls back into the sea within a second or two', () => {
  const U = 12.8;
  for (const r of [0, 0.5, 1]) {
    let lastX = -1, top = 0, topAt = 0, end = null, lastS = 0, yEnd = 1;
    for (let a = 0.002; a <= 3; a += 0.002) {
      const p = puffAt(a, r, U);
      if (!p) { end = a; break; }
      assert.ok(p.x > lastX, 'always downwind'); lastX = p.x;
      assert.ok(p.size >= lastS, 'it opens as it flies'); lastS = p.size;
      if (p.y > top) { top = p.y; topAt = a; }
      yEnd = p.y;
    }
    assert.ok(end != null && end >= 0.8 && end <= 2, `back in the sea within a second or two (r ${r}: ${end.toFixed(2)} s)`);
    assert.ok(top >= 0.98 * CREST_SPRAY.top[0] && top <= CREST_SPRAY.top[1] + 1e-9, `it lifts off the crest (r ${r}: ${top.toFixed(2)} m)`);
    assert.ok(topAt < 0.5 * end, `a quick lift, a slower fall (r ${r}: top at ${(topAt / end).toFixed(2)} of its flight)`);
    assert.ok(yEnd < 0.02, `down on the water at the end (r ${r}: ${yEnd.toFixed(3)} m)`);
    assert.ok(lastX >= 1 && lastX <= 4.5, `carried a few metres off its cap, never a streak across the sea (r ${r}: ${lastX.toFixed(2)} m)`);
  }
  assert.ok(puffAt(0.8, 0.5, 20).x > puffAt(0.8, 0.5, 10).x, 'further in a stronger wind');
  assert.ok(puffAt(0.3, 0.5, U, 0.3).y < puffAt(0.3, 0.5, U, 1).y, 'a weaker cap throws lower');
  assert.equal(puffAt(-0.01, 0.5, U), null, 'not thrown yet');
});

test('the throws: a slot is thrown once a period, after its last puff is back in the sea; slots spread over the period', () => {
  assert.ok(CREST_SPRAY.life[1] <= CREST_SPRAY.period);
  for (const j of [0, 7, CREST_SPRAY.slots - 1]) {
    const a = throwOf(10, j, 0.3), b = throwOf(10 + CREST_SPRAY.period, j, 0.3);
    assert.ok(a.t0 <= 10 && 10 - a.t0 < CREST_SPRAY.period);
    assert.equal(b.k, a.k + 1); assert.ok(Math.abs(b.t0 - a.t0 - CREST_SPRAY.period) < 1e-9);
  }
  const t0s = Array.from({ length: CREST_SPRAY.slots }, (_, j) => throwOf(10, j, 0.3).t0).sort((x, y) => x - y);
  assert.ok(t0s.at(-1) - t0s[0] > 0.9 * CREST_SPRAY.period, 'a cap keeps throwing while it breaks, not in one burst');
});

test('the emitters: one cell a slot, and a cell keeps its slot as the eye moves; the grid reaches the range', () => {
  const { side, count } = emitterGrid();
  const at = (x, z) => new Map(Array.from({ length: count }, (_, i) => [slotCell(i, x, z).join(','), i]));
  const a = at(11003.2, -19007.9), b = at(11003.2 + 3 * CREST_SPRAY.cell, -19007.9 - 2 * CREST_SPRAY.cell);
  assert.equal(a.size, count, 'one cell a slot');
  let kept = 0;
  for (const [cell, i] of b) if (a.has(cell)) { assert.equal(a.get(cell), i, `cell ${cell} kept its slot`); kept++; }
  assert.equal(kept, (side - 3) * (side - 2));
  assert.ok(side * CREST_SPRAY.cell / 2 >= CREST_SPRAY.range);
  assert.ok(count * CREST_SPRAY.slots <= CREST_SPRAY.maxInstances);
});

test('the level: none on the lite water or under Reduced Motion; the flag pins it off, or on under Reduced Motion', () => {
  assert.equal(crestSprayLevel({}), 1);
  assert.equal(crestSprayLevel({ lite: true }), 0, 'the lite water draws no foam map');
  assert.equal(crestSprayLevel({ lite: true, flag: '1' }), 0, 'nor with the flag: no caps to throw from');
  assert.equal(crestSprayLevel({ reduced: true }), 0, 'Reduced Motion');
  assert.equal(crestSprayLevel({ reduced: true, flag: '1' }), 1);
  assert.equal(crestSprayLevel({ flag: '0' }), 0);
});

test('the policy: a desktop and a tablet, never a phone', () => {
  const tier = (p, headless = false) => POLICIES.crestSpray.tier(p, { headless, flags: {} });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'on');
  assert.equal(tier({ form: 'tablet', gpu: 2 }), 'on');
  assert.equal(tier({ form: 'phone', gpu: 0 }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 0, forced: true }, true), 'off');
});

test('the two shaders pass the Safari lint', () => {
  assert.deepEqual(lintWgsl(CREST_SPRAY_WGSL(wgslStruct()), 'crest-spray'), []);
  assert.deepEqual(lintWgsl(CREST_TOSS_WGSL(wgslStruct()), 'crest-toss'), []);
});

// a stand-in device: records the writes, the bind groups, the dispatches and the draws
function fakeGpu() {
  const writes = [], draws = [], dispatches = [], groups = [];
  const device = {
    createBuffer: (d) => ({ ...d, getMappedRange: () => new ArrayBuffer(d.size), unmap() {} }), createBindGroupLayout: (d) => d, createSampler: (d) => d, createBindGroup: (d) => d,
    createPipelineLayout: (d) => d, queue: { writeBuffer: (b, o, data) => writes.push(Array.from(data)) },
  };
  const reg = { shader: (n, code) => ({ n, code }), add() {}, get: (n) => n };
  const pass = { setPipeline() {}, setBindGroup: (i, g) => groups.push([i, g]), draw: (v, n) => draws.push(n), dispatchWorkgroups: (n) => dispatches.push(n) };
  globalThis.GPUBufferUsage ??= { UNIFORM: 64, COPY_DST: 8, STORAGE: 128, COPY_SRC: 4, MAP_READ: 1 };
  globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  const foamMap = { parity: 0, entries: (b, p) => [{ binding: b, resource: { buffer: `foam-${p}` } }, { binding: b + 1, resource: { buffer: 'foam-u' } }] };
  const S = createCrestSpray({ device, reg, frameBGL: {}, frameStruct: wgslStruct(), sky: {}, terrainBGL: {}, hdrTarget: {}, disp: { createView: () => ({}) }, foamMap });
  return { S, writes, draws, dispatches, groups, pass, foamMap };
}

test('the pass: nothing run or drawn under the onset or at level 0; a storm tosses once and draws the grid\'s slots; off (the A/B) none', () => {
  const { S, writes, draws, dispatches, pass } = fakeGpu();
  const c = { calls: 0, dispatches: 0 };
  let framed = 0;
  const step = () => { S.toss(pass, c, () => framed++, {}); S.draw(pass, c); };
  S.update({ weight: crestSprayWeight(8, 0), level: 1 }); step();
  assert.equal(draws.length + dispatches.length + writes.length, 0, 'a fair breeze');
  S.update({ weight: 1, level: 0 }); step();
  assert.equal(draws.length + dispatches.length, 0, 'level 0');
  S.update({ weight: 0.8, level: 1 }); step();
  const { count } = emitterGrid();
  assert.deepEqual(draws, [count * CREST_SPRAY.slots]);
  assert.deepEqual(dispatches, [Math.ceil(count / 64)], 'a thread an emitter');
  assert.equal(framed, 1, 'the toss binds the frame');
  assert.deepEqual(writes.at(-1).slice(0, 2), [emitterGrid().side, CREST_SPRAY.slots]);
  assert.ok(Math.abs(writes.at(-1)[2] - 0.8) < 1e-6, 'the weight');
  S.on = false; S.update({ weight: 1, level: 1 }); step();
  assert.equal(draws.length, 1); assert.equal(dispatches.length, 1);
});

test('the toss reads the foam map\'s buffer its last run wrote', () => {
  const { S, groups, pass, foamMap } = fakeGpu();
  const c = { calls: 0, dispatches: 0 };
  const foamOf = () => groups.filter(([i]) => i === 2).at(-1)[1].entries.find((e) => e.binding === 4).resource.buffer;
  S.update({ weight: 1, level: 1 });
  for (const p of [0, 1, 0]) { foamMap.parity = p; S.toss(pass, c, () => {}, {}); assert.equal(foamOf(), `foam-${p}`); }
});
