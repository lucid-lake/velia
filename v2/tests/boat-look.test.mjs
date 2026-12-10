// The lake's boats in one look (render/boatLook.js, render/boatContact.js): every boat pipeline builds its shader with the shared
// materials, the wear comes from a boat's row and place (never the camera), the waterline's bands are sized to read at their
// ranges, and the contact pass draws one instanced quad per hull after the water.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOAT_LOOK, BOAT_LOOK_WGSL, BOAT_WEAR, gelcoatColour, wearAt, wearOfRow } from '../render/boatLook.js';
import { BOAT_CONTACT, createBoatContact } from '../render/boatContact.js';
import { createPipelineRegistry } from '../engine/pipelines.js';
import { createPaddleRender, PADDLE_WEAR } from '../render/paddleWheeler.js';
import { createSmallCraftRender } from '../render/smallCraft.js';
import { createMooredCraft } from '../render/mooredCraft.js';
import { trafficOf } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

function fakeGpu() {
  const modules = [];
  const device = {
    createBuffer: (d) => ({ size: d.size, label: d.label }), createTexture: (d) => ({ ...d, createView: () => ({}) }), createSampler: () => ({}),
    createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d,
    createShaderModule: ({ label, code }) => { modules.push({ label, code }); return { label, code, getCompilationInfo: async () => ({ messages: [] }) }; },
    createComputePipelineAsync: async (d) => ({ label: d.label }), createRenderPipelineAsync: async (d) => ({ label: d.label }),
    queue: { writeBuffer() {} }, pushErrorScope() {}, popErrorScope: async () => null,
  };
  globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 }; globalThis.GPUBufferUsage ??= { COPY_DST: 8, UNIFORM: 64, STORAGE: 128, VERTEX: 32 };
  globalThis.GPUBufferUsage.VERTEX ??= 32;
  const reg = createPipelineRegistry(device, { errors: [] });
  const base = { device, reg, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' },
    shadow: { view: {}, sampler: {}, buffer: {} }, depthFormat: 'depth32float', msaa: 4, tier: 'full' };
  return { reg, modules, base };
}
const pass = () => { const draws = []; return { draws, setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, draw: (...a) => draws.push(a) }; };

test('every boat pipeline builds its shader with the shared look; no shader reads the camera for her paint', async () => {
  const all = [];
  for (const make of [(g) => createPaddleRender({ ...g.base, variant: '3deck' }), (g) => createPaddleRender({ ...g.base, variant: '2deck' }), (g) => createSmallCraftRender({ ...g.base }), (g) => createMooredCraft({ ...g.base, rows: [] })]) {
    const G = fakeGpu(); make(G); await G.reg.buildAll?.(); all.push(...G.modules);
  }
  const boats = all.filter((m) => /^(paddle|paddle-2deck|craft|moored)$/.test(m.label ?? ''));
  assert.ok(boats.length >= 4, `the boat shaders: ${all.map((m) => m.label).join(', ')}`);
  for (const m of boats) assert.ok(m.code.includes(BOAT_LOOK_WGSL), `${m.label}: the shared materials`);
  for (const m of boats.filter((x) => x.label.startsWith('paddle'))) assert.ok(!/distance\(F\.cam\.xz/.test(m.code), `${m.label}: her white from her wear, not the eye's place`);
  const contacts = all.filter((m) => /-contact$/.test(m.label ?? ''));
  assert.ok(contacts.some((m) => m.label === 'craft-contact') && contacts.some((m) => m.label === 'paddle-contact'), 'the power craft and the paddle-wheelers draw their contact');
});

test('wear: from the boat\'s row and place, the old fleets older, the hire craft hard-used, never a showroom boat', () => {
  const tc = wearAt({ x: -3000, z: -24000, phase: 0.5, kind: 'bowrider' }), south = wearAt({ x: 11000, z: -500, phase: 0.5, kind: 'bowrider' });
  assert.ok(tc > south, `Tahoe City ${tc} older than the south shore's ${south}`);
  assert.equal(wearAt({ x: 0, z: 0, phase: 0.5, kind: 'ball' }), 0);
  const rows = trafficOf(CURRENT_WATERS).filter((r) => r.kind === 'power' || r.kind === 'jetski');
  for (const r of rows) {
    const w = wearOfRow(r, { rental: r.kind === 'jetski' || r.kit === 'pontoon' });
    assert.ok(w >= BOAT_WEAR.light[0] && w <= 1, `${r.id}: ${w}`);
    assert.equal(w, wearOfRow(r, { rental: r.kind === 'jetski' || r.kit === 'pontoon' }), `${r.id}: the same every time`);
    if (r.kind === 'jetski') assert.ok(w >= 0.5 && w <= 0.8, `${r.id}: a hire ski's ${w}`);
  }
  assert.ok(PADDLE_WEAR['3deck'] >= 0.5 && PADDLE_WEAR['2deck'] >= 0.5, 'the excursion boats: working boats');
});

test('the waterline reads at its ranges: the scum line 3-5 cm (two pixels at 15 m), the contact tone at least two pixels, the gelcoat never toy white', () => {
  const pxPerM = (d) => 989 / d;   // 1280×720, fov 40°
  assert.ok(BOAT_LOOK.scumM[0] * pxPerM(15) >= 1.9 && BOAT_LOOK.scumM[1] <= 0.05, `the scum line ${BOAT_LOOK.scumM}`);
  assert.ok(BOAT_LOOK.contactPx >= 2, 'the contact tone never under two pixels');
  assert.deepEqual([...BOAT_LOOK.gelcoatMax], [0.74, 0.62]);
  assert.ok(Math.abs(BOAT_LOOK.canvas.reduce((a, [, s]) => a + s, 0) - 1) < 1e-9, 'the canvas shares sum to 1');
  assert.equal(BOAT_LOOK.canvas[0][1], 0.4, 'navy leads the canvas');
});

test('the gelcoat under the cap: the clean white never toy white, and the marks of her years still read on it', () => {
  const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.substr(i, 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const L = (a) => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  // the brightest paints the fleets carry (a moored runabout's whites, the paddle-wheeler's white) across the fleets' wear
  const paints = [lin('#E4E1D8'), lin('#E8E4D9'), lin(BOAT_LOOK.gelcoat), [0.8, 0.795, 0.77]];
  for (const alb0 of paints) for (const wear of [0, 0.28, 0.4, 0.55, 0.6, 0.8, 0.99]) for (const own of [0.05, 0.37, 0.81]) {
    const cap = BOAT_LOOK.gelcoatMax[0] + (BOAT_LOOK.gelcoatMax[1] - BOAT_LOOK.gelcoatMax[0]) * wear;
    const clean = L(gelcoatColour(alb0, wear, own)), at = `paint ${alb0.map((c) => c.toFixed(2))} wear ${wear} own ${own}`;
    assert.ok(clean <= cap + 1e-6, `${at}: the clean white ${clean.toFixed(3)} at most the cap ${cap.toFixed(3)}`);
    assert.ok(clean >= (1 - BOAT_LOOK.ownWhite) * cap - 1e-6, `${at}: the clean white ${clean.toFixed(3)} a light grey, at most ${BOAT_LOOK.ownWhite * 100} % under the cap`);
    if (wear === 0) continue;
    // a run of grime or a blot darkens her a fifth at wear 1, whatever the cap took off the clean white; the film more
    for (const [mark, k] of [['streak', BOAT_LOOK.marks.streak], ['blot', BOAT_LOOK.marks.blot]]) {
      const c = 1 - L(gelcoatColour(alb0, wear, own, { [mark]: 1 })) / clean;
      assert.ok(c >= k * wear - 1e-6 && c >= 0.2 * wear - 1e-6, `${at}: a ${mark} ${(100 * c).toFixed(1)} % darker (at least ${(20 * wear).toFixed(1)} %)`);
    }
    const film = 1 - L(gelcoatColour(alb0, wear, own, { film: 1 })) / clean;
    assert.ok(film >= 0.3 * wear, `${at}: the film at her waterline ${(100 * film).toFixed(1)} % darker (at least ${(30 * wear).toFixed(1)} %)`);
  }
});

test('the contact pass: one instanced quad per hull, after the water; none when nothing is set', async () => {
  const G = fakeGpu();
  const C = createBoatContact({ ...G.base, name: 'test', max: 4 });
  await G.reg.buildAll?.();
  const p0 = pass(), c0 = { calls: 0, triangles: 0 };
  C.commit(0); C.draw(p0, c0); assert.equal(p0.draws.length, 0);
  for (let i = 0; i < 6; i++) C.set(i, { x: i, y: 0, z: 0, heading: 0, halfL: 3, halfB: 1.2, v: 2 });
  C.commit(6);
  const p = pass(), c = { calls: 0, triangles: 0 }; C.draw(p, c);
  assert.deepEqual(p.draws, [[6, 4, 0, 0]], 'capped at max: one draw of four quads');
  assert.equal(c.calls, 1); assert.equal(c.triangles, 8);
  assert.ok(BOAT_CONTACT.px >= 2 && BOAT_CONTACT.spread > 0.35 && BOAT_CONTACT.spread < 0.36, 'the line two pixels; the arms at the Kelvin angle');
});
