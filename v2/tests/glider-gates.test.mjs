// The glider course's gates (render/gates.js), calm: every line a metric ribbon (its width in metres, no glow, no pulse); the ring run
// draws the next gate and the one after as the same thin ring, the one after fainter; a passed gate fades out in GATES.fadeS on the
// course's steps, while a retry or a respawn cuts at once; the proximity banners and the landing's rings in the same calm ink; the
// segments' buffer held only during a course.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateSegments, createGates, GATES, MAX_GATE_SEGMENTS } from '../render/gates.js';
import { SEG_FLOATS, LINE_METRIC } from '../render/raceLines.js';
import { courseOf } from '../sim/flightCourses.js';

const ground = () => 0;
// the segments as records: width (m), glow, flags, alpha (0–255), and the gate whose ring holds both its ends (−1: none)
function read(out, n, gates = []) {
  const u32 = new Uint32Array(out.buffer);
  const on = (g, o) => Math.abs(Math.hypot(out[o] - g.at[0], out[o + 1] - g.at[1], out[o + 2] - g.at[2]) - g.r) < 0.01;
  return Array.from({ length: n }, (_, i) => {
    const o = i * SEG_FLOATS;
    return { w: out[o + 3], glow: out[o + 7], flags: out[o + 11], alpha: u32[o + 8] >>> 24, gate: gates.findIndex((g) => on(g, o) && on(g, o + 4)) };
  });
}

test('the ring run: the next gate and the one after, one thin metric ring each, the one after fainter; quiet chevrons; no glow, no pulse', () => {
  const C = courseOf('narrows'), out = new Float32Array(MAX_GATE_SEGMENTS * SEG_FLOATS);
  const segs = read(out, gateSegments(C, 3, ground, out), C.gates);
  assert.ok(segs.every((s) => s.flags === LINE_METRIC && s.glow === 0), 'every segment metric, no glow, no pulse bit');
  const next = segs.filter((s) => s.gate === 3), after = segs.filter((s) => s.gate === 4), chev = segs.filter((s) => s.gate < 0);
  assert.equal(next.length, GATES.ringSegs); assert.equal(after.length, GATES.ringSegs);
  assert.equal(segs.length, 2 * GATES.ringSegs + 2 * GATES.chevrons, 'no other gate drawn');
  assert.ok([...next, ...after].every((s) => s.w === Math.fround(GATES.w.ring)), `both rings ${GATES.w.ring} m wide`);
  assert.ok(after[0].alpha < next[0].alpha, `the one after fainter (${after[0].alpha} < ${next[0].alpha})`);
  assert.ok(chev.every((s) => s.w <= GATES.w.ring && s.alpha <= after[0].alpha), 'the chevrons as quiet as the faint ring');
});

test('a passed gate fades out over GATES.fadeS on the course steps; a retry cuts at once; the last gate fades after the finish', () => {
  const C = courseOf('narrows'), writes = [];
  const device = { createBuffer: (d) => d, createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d, queue: { writeBuffer: (b, o, data, off, n) => writes.push(new Float32Array(data.slice(off, off + n))) } };
  const reg = { shader: (n, code) => ({ n, code }), add() {}, get() {} };
  const G = createGates({ device, reg, frameBGL: {}, frameStruct: 'struct Frame { cam: vec4f }', hdrTarget: { format: 'rgba16float' }, height: ground });
  G.setCourse(C);
  const rings = () => G.stats.count;
  const base = rings(), dt = 1 / 30;
  G.setNext(0, dt); assert.equal(G.stats.uploads, 1, 'no rewrite while the next gate holds');
  G.setNext(1, dt);
  assert.deepEqual(G.stats.passed, { i: 0, k: 1 }); assert.equal(rings(), base + GATES.ringSegs, 'the passed gate still drawn');
  const fadeSteps = [];
  for (let i = 0; i < 30 && G.stats.passed; i++) { G.setNext(1, dt); fadeSteps.push(G.stats.passed?.k ?? 0); }
  assert.ok(fadeSteps.every((k, i) => i === 0 || k < fadeSteps[i - 1]), 'the fade falls every step');
  assert.ok(Math.abs(fadeSteps.length * dt - GATES.fadeS) <= dt + 1e-9, `gone in ${(fadeSteps.length * dt).toFixed(2)} s (GATES.fadeS ${GATES.fadeS})`);
  assert.equal(rings(), base, 'then only the next and the one after');
  const up = G.stats.uploads; G.setNext(1, dt); assert.equal(G.stats.uploads, up, 'no rewrite once it has faded');
  G.setNext(2, dt); G.setNext(0, dt);
  assert.equal(G.stats.passed, null, 'a retry: no fade'); assert.equal(rings(), base);
  for (let i = 1; i < C.gates.length; i++) G.setNext(i, dt);
  G.setNext(-1, dt);
  assert.deepEqual(G.stats.passed, { i: C.gates.length - 1, k: 1 }); assert.equal(rings(), GATES.ringSegs, 'the run over: the last gate fading, nothing else');
  for (let i = 0; i < 30; i++) G.setNext(-1, dt);
  assert.equal(rings(), 0, 'then nothing');
});

test('the segments\' buffer lives only during a course: none made outside one, given back when the course ends (air mode left)', () => {
  const live = new Set(), made = [];
  const device = { createBuffer: (d) => { const b = { ...d, destroy: () => live.delete(b) }; live.add(b); made.push(b); return b; }, createBindGroupLayout: (d) => d,
    createBindGroup: (d) => d, createPipelineLayout: (d) => d, queue: { writeBuffer() {} } };
  const reg = { shader: (n, code) => ({ n, code }), add() {}, get() {} };
  const G = createGates({ device, reg, frameBGL: {}, frameStruct: 'struct Frame { cam: vec4f }', hdrTarget: { format: 'rgba16float' }, height: ground });
  assert.equal(live.size, 0, 'free flight: no buffer held');
  G.setCourse(courseOf('narrows')); G.setCourse(courseOf('pine-skim'));
  assert.equal(made.length, 1, 'one buffer for a course, kept across a course change'); assert.equal(live.size, 1);
  G.setCourse(null);
  assert.equal(live.size, 0, 'the course dropped: the buffer given back');
  G.setCourse(courseOf('narrows'));
  const bound = [];
  G.draw({ setPipeline() {}, setBindGroup: (i, b) => bound.push(b), draw() {} }, { calls: 0, triangles: 0 });
  assert.equal(bound[0].entries[0].resource.buffer, made.at(-1), 'a course again: a fresh buffer, bound in its draw');
  assert.equal(live.size, 1);
});

test('the proximity banners and the landing\'s rings: the same calm metric lines', () => {
  for (const id of ['pine-skim', 'tea-time']) {
    const out = new Float32Array(MAX_GATE_SEGMENTS * SEG_FLOATS), segs = read(out, gateSegments(courseOf(id), 0, ground, out));
    assert.ok(segs.length > 0 && segs.every((s) => s.flags === LINE_METRIC && s.glow === 0 && s.w > 0 && s.w <= 0.5), `${id}: ${segs.length} metric lines, none over 0.5 m`);
  }
});

test('the landing\'s rings: slim (a third of a gate\'s ring or less), calm, and laid over the ground they cross in a smooth line, never one flat disc over a slope', () => {
  const C = courseOf('tea-time'), out = new Float32Array(MAX_GATE_SEGMENTS * SEG_FLOATS), [cx, cz] = C.target.at;
  // a slope of 0.3 with a 1 m boulder on the outer ring's east side
  const slope = (x, z) => 20 + 0.3 * (z - cz) + (Math.hypot(x - cx - 12, z - cz) < 1 ? 1 : 0);
  const n = gateSegments(C, 0, slope, out), segs = read(out, n);
  assert.equal(n, 3 * GATES.targetSegs);
  assert.ok(segs.every((s) => s.w <= GATES.w.ring / 3 + 1e-6), `each ${GATES.w.paint} m wide against a gate's ${GATES.w.ring} m`);
  assert.ok(segs.every((s) => s.alpha <= 0.6 * 255 + 1), 'no ring over 0.6 of the ink');
  let under = Infinity, over = 0, lo = Infinity, hi = -Infinity, step = 0;
  for (let i = 0; i < n; i++) {
    const o = i * SEG_FLOATS;
    for (const q of [o, o + 4]) { const d = out[q + 1] - slope(out[q], out[q + 2]); under = Math.min(under, d); over = Math.max(over, d); lo = Math.min(lo, out[q + 1]); hi = Math.max(hi, out[q + 1]); }
    step = Math.max(step, Math.abs(out[o + 5] - out[o + 1]) / Math.hypot(out[o + 4] - out[o], out[o + 6] - out[o + 2]));
  }
  assert.ok(under >= GATES.layM - 1e-3, `no point under its ground (${under.toFixed(3)} m over it at the least)`);
  assert.ok(over < 2.5, `none far over it (${over.toFixed(2)} m at the most, on a 0.3 slope with a boulder)`);
  assert.ok(hi - lo > 5, `the outer ring follows the slope (${(hi - lo).toFixed(1)} m from its low side to its high side)`);
  assert.ok(step < 0.5, `a smooth line: no span steeper than 0.5 (${step.toFixed(2)}), the boulder's 1 m step spread out`);
});
