// The near cloud march's rules (v2/sim/cloudsNear.js): the hand-over that splits the density between the near march and the far key,
// the grid's pixel cap and the march's cost cap, the 2 × 2 pattern and its jitter, and the scattering sum the key and the march share.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudHistoryCut, NEAR, handWeight, nearSize, rayBudget, phaseTexel, jitter, phaseFn, octaves, lightTaps, sunOd, wispEdge, immersion, nearStep, airStep, veilCut, insideGlow, scudLift, insideTaps, noiseShift } from '../sim/cloudsNear.js';
import { KEY, phase as keyPhase, fillParams, PARAM_FLOATS, DECK } from '../sim/clouds.js';
import { createCloudsNear, MARCH_WGSL, updateCloudLayers } from '../render/cloudsNear.js';
import { KEY_WGSL, CLOUD_SHARED_WGSL } from '../render/clouds.js';
import { createPipelineRegistry } from '../engine/pipelines.js';
import { wgslScope } from './helpers/wgslEval.mjs';

test('the seam: the near march keeps 1 − w and the key w of one density, so the two marches carry the whole ray\'s optical depth at every distance', () => {
  // the density at a point is one function D(p); the near march samples D · (1 − w(t)), the key D · w(t): the sum is D, and a ray's
  // transmittance through both is the transmittance through D alone, at 4 km and a kilometre either side
  const D = (t) => 0.02 * (1 + Math.sin(t * 0.013));   // any density along the ray
  let whole = 0, near = 0, far = 0;
  for (let t = 0; t < 8000; t += 10) { whole += D(t) * 10; near += D(t) * (1 - handWeight(t)) * 10; far += D(t) * handWeight(t) * 10; }
  assert.ok(Math.abs(near + far - whole) < 1e-9, `${near + far} vs ${whole}`);
  assert.ok(Math.abs(Math.exp(-near) * Math.exp(-far) - Math.exp(-whole)) < 1e-12);
  for (const t of [0, 1000, 3000, NEAR.handM - NEAR.blendM]) assert.equal(handWeight(t), 0, `the near march alone at ${t} m`);
  for (const t of [NEAR.handM + NEAR.blendM, 6000, 30000]) assert.equal(handWeight(t), 1, `the key alone at ${t} m`);
  assert.ok(Math.abs(handWeight(NEAR.handM) - 0.5) < 1e-12, 'half each at the hand-over');
  let last = 0; for (let t = 3000; t <= 5000; t += 25) { const w = handWeight(t); assert.ok(w >= last, 'rises with distance'); last = w; }
});

test('the seam, in the shaders: the march and the key read the one density source, and the finer octaves are gone before the blend begins', () => {
  const F = 'struct Frame { x: vec4f }';
  assert.ok(MARCH_WGSL(F).includes(CLOUD_SHARED_WGSL) && KEY_WGSL(F, KEY.desktop).includes(CLOUD_SHARED_WGSL), 'baseDensity, erode, the light: one text in both');
  assert.ok(NEAR.fine.fadeM[1] <= NEAR.handM - NEAR.blendM, `the fine tile fades out by ${NEAR.fine.fadeM[1]} m, the blend starts at ${NEAR.handM - NEAR.blendM} m`);
});

test('the hand-over distance reaches the shaders through the params record, air mode only', () => {
  const p = new Float32Array(PARAM_FLOATS);
  fillParams(p, { deck: DECK, air: { baseM: 1100, thickM: 900, cx: 0, cz: 0, weight: 1 }, near: NEAR.handM });
  assert.equal(p[30], NEAR.handM, 'air mode with the march on');
  fillParams(p, { deck: DECK, air: { baseM: 1100, thickM: 900, cx: 0, cz: 0, weight: 1 }, near: 0 });
  assert.equal(p[30], 0, 'the march off: the key holds the whole ray');
  fillParams(p, { deck: DECK, near: NEAR.handM });
  assert.equal(p[30], 0, 'Sail: never a hand-over, whatever is asked');
});

test('the grid: a texel covers at least 2 × 2 pixels and the grid never passes the pixel cap, from a phone to 8K', () => {
  for (const [w, h] of [[390, 844], [1280, 720], [1920, 1080], [2560, 1600], [3840, 2160], [5120, 2880], [7680, 4320]]) {
    const [qw, qh, s] = nearSize(w, h);
    assert.ok(s >= NEAR.scaleMin, `${w} × ${h}: s ${s}`);
    assert.ok(qw * qh <= NEAR.pxCap, `${w} × ${h}: ${qw * qh} texels`);
    assert.ok(qw * s >= w && qh * s >= h, 'the grid covers the frame');
    assert.ok(s === NEAR.scaleMin || (qw - 1) * (qh - 1) * (s - 1) ** 2 <= w * h || (Math.ceil(w / (s - 1)) * Math.ceil(h / (s - 1))) > NEAR.pxCap, 'the finest grid under the cap');
  }
  assert.deepEqual(nearSize(1280, 720), [640, 360, 2], 'a quarter of the pixels where the cap allows');
});

test('the laptop margin: a 2x laptop window (the 3.4 Mpx backing store) draws 3 x 3 blocks under 0.4 Mpx, a 1x one 2 x 2; the budget the go bar was measured on', () => {
  const [qw, qh, s] = nearSize(2332, 1458);
  assert.equal(s, 3, '2332 x 1458: 3 x 3 pixels a texel');
  assert.ok(qw * qh < 4e5, `${qw * qh} texels`);
  assert.deepEqual(nearSize(1440, 900), [720, 450, 2], 'a 1x laptop keeps the quarter of the pixels');
  assert.equal(NEAR.pxCap, 5e5, 'half a megapixel: the lever the 2026-12-13 review asked for');
});

test('the modelling reaches a kilometre: the fine octaves are whole at 1 km (the old fade left a smooth cloud there) and gone by the blend', () => {
  const [a, b] = NEAR.fine.fadeM;
  assert.ok(a >= 1000, `the fade starts at ${a} m: full detail at 1 km`);
  assert.ok(b <= NEAR.handM - NEAR.blendM, 'gone before the blend');
  assert.ok(NEAR.fine.edge > 0 && NEAR.fine.edge < 1 && NEAR.fine.amp > 0.3, 'the edge remap and the stronger erosion are set');
  const wgsl = MARCH_WGSL('struct Frame { x: vec4f }');
  assert.ok(wgsl.includes(`${NEAR.fine.edge} * k)`) && wgsl.includes(`* ${NEAR.fine.amp} * k`), 'the shader reads them');
});

test('the march\'s cost cap: at most a quarter of the capped grid\'s rays a frame, each with a bounded number of density samples', () => {
  const [qw, qh] = nearSize(7680, 4320), b = rayBudget(qw, qh);
  assert.ok(b.rays <= NEAR.pxCap / 4 + qw + qh, `${b.rays} rays`);
  const per = b.steps / b.rays;
  assert.ok(per <= NEAR.maxIter + NEAR.maxCloudSteps * 5, `${per} samples a ray`);
  assert.ok(NEAR.maxCloudSteps < NEAR.maxIter, 'the in-coverage steps are capped below the loop');
  assert.ok(b.steps <= (NEAR.pxCap / 4 + qw + qh) * per, `${b.steps} density samples a frame at the worst: the cap's, whatever the frame`);
  const small = rayBudget(...nearSize(1280, 720));
  assert.ok(b.steps > small.steps, 'a bigger frame draws more rays, up to the cap');
});

test('the pattern draws all four texels of a 2 × 2 block in four frames, and the jitter never repeats in a block', () => {
  const seen = new Set(); for (let n = 0; n < 4; n++) seen.add(phaseTexel(n).join(','));
  assert.equal(seen.size, 4);
  assert.deepEqual(phaseTexel(5), phaseTexel(1), 'a cycle of four');
  const js = Array.from({ length: 64 }, (_, n) => jitter(n));
  assert.ok(js.every((j) => j >= 0 && j < 1));
  assert.equal(new Set(js.map((j) => j.toFixed(6))).size, 64, 'no frame repeats an offset');
  // a low-discrepancy sequence: every tenth of the ray is visited within 12 frames
  assert.equal(new Set(js.slice(0, 12).map((j) => Math.floor(j * 10))).size, 10);
  assert.equal(jitter(7), jitter(7), 'determined by the frame number alone');
  // the per-texel noise's pattern: the same for the four frames that draw a block's four texels, a new one for the next four
  assert.equal(new Set([0, 1, 2, 3].map(noiseShift)).size, 1, 'one pattern a pass over the block');
  assert.equal(new Set(Array.from({ length: 64 }, (_, k) => noiseShift(4 * k))).size, 64, '64 patterns before one repeats');
  assert.equal(noiseShift(4 * 64), noiseShift(0));
});

test('the scattering sum the key and the march share: forward-lobed, dimmer with depth but never black, and the key\'s old brightness on average', () => {
  assert.ok(phaseFn(0.95) > 3 * phaseFn(0), 'a silver lining: forward light is the brightest');
  assert.ok(phaseFn(-0.7) > phaseFn(0) * 0.5, 'a back lobe');
  for (const c of [-0.5, 0, 0.8]) {
    let last = Infinity;
    for (const od of [0, 0.5, 1, 2, 4, 8]) { const v = octaves(od, c); assert.ok(v < last, `darker with depth at c ${c}`); last = v; }
    assert.ok(octaves(8, c) > 0.02 * octaves(0, c), 'the reduced-extinction octaves keep the depths lit: a single Beer term would be 0.0003 of the surface');
  }
  // the key's own sun term (sim/clouds.js phase, Beer with its soft floor): the ratio's geometric mean over the grid of depths and angles is 1
  let s = 0, n = 0;
  for (const c of [-0.9, -0.5, 0, 0.5, 0.8, 0.95]) for (const od of [0, 0.25, 0.5, 1, 2, 4, 8]) {
    s += Math.log(octaves(od, c) / (Math.max(Math.exp(-od), Math.exp(-od * 0.12) * 0.25) * keyPhase(c))); n++;
  }
  assert.ok(Math.abs(Math.exp(s / n) - 1) < 0.1, `the mean ratio ${Math.exp(s / n).toFixed(2)}`);
});

// a fake device: enough of WebGPU for createCloudsNear to declare its resources and pipelines without a GPU
function nearOn(msaa = [1, 4]) {
  const view = () => ({}), dev = {
    createTexture: (d) => ({ ...d, createView: view, destroy() {} }), createSampler: () => ({}), createBuffer: (d) => ({ size: d.size }),
    createBindGroupLayout: (d) => ({ entries: d.entries }), createBindGroup: (d) => ({ entries: d.entries }), createPipelineLayout: (d) => d,
    createShaderModule: ({ label, code }) => ({ label, code, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d) => ({ label: d.label }), createRenderPipelineAsync: async (d) => ({ label: d.label }),
    queue: { writeBuffer() {}, writeTexture() {}, submit() {} }, pushErrorScope() {}, popErrorScope: async () => null,
  };
  const reg = createPipelineRegistry(dev, { errors: [] }), passes = [];
  const graph = { hdrFormat: 'rgba16float', msaa: 1, targets: {}, onResize() {}, addPass: (p) => passes.push(p) };
  const clouds = { paramsBuf: {}, textures: { noise: { createView: view }, weather: { createView: view } }, sRep: {}, therm: { createView: view }, on: true, stats: { air: { weight: 1 } } };
  const sky = { textures: { tT: { createView: view }, tV: { createView: view } }, samplers: { sLin: {}, sView: {} }, lightBuf: {} };
  const near = createCloudsNear({ device: dev, reg, frameBGL: {}, frameBG: {}, U: { byteOffset: 0 }, frameStruct: 'struct Frame { x: vec4f }', sky, clouds, graph, counts: msaa });
  return { near, reg, passes, clouds };
}

test('the near march declares seven pipelines in its own group and one graph pass after the scene, and builds nothing after seal', async () => {
  const { near, reg, passes } = nearOn();
  assert.deepEqual(passes.map((p) => p.name), ['cloud-near'], 'one pass of its own');
  assert.equal(await reg.buildAll(), 7);
  assert.deepEqual(reg.names().filter((n) => n.startsWith('cloud-')).sort(), ['cloud-fine', 'cloud-near-comp@1x', 'cloud-near-comp@4x', 'cloud-near-depth@1x', 'cloud-near-depth@4x', 'cloud-near-march', 'cloud-near-resolve']);
  reg.seal();
  assert.equal(reg.late, 0);
  assert.equal(near.active, false, 'nothing runs before a frame asks');
});

test('frame: the hand-over distance in air mode with a cloud to draw; 0 in Sail, with the layer off, or with no cloud', () => {
  const { near, clouds } = nearOn();
  const a = { layer: true, air: { n: 4 }, clouds, storm: { on: 0 }, hand: 0, eye: [0, 1300, 0], viewProj: new Float32Array(16) };
  assert.equal(near.frame(a), NEAR.handM, 'air mode: the hand-over');
  assert.equal(near.frame({ ...a, hand: 2200 }), 2200, '?nearhand= moves it');
  assert.equal(near.frame({ ...a, air: null }), 0, 'Sail: never');
  assert.equal(near.frame({ ...a, layer: false }), 0, 'the layer switch');
  assert.equal(near.frame({ ...a, air: { n: 0 } }), 0, 'an air sky with no cloud');
  assert.equal(near.frame({ ...a, air: { n: 0 }, storm: { on: 1 } }), NEAR.handM, 'a storm cell counts as a cloud');
  assert.equal(near.frame({ ...a, clouds: { on: false, stats: clouds.stats } }), 0, 'the key off: no march');
  assert.equal(near.frame({ ...a, clouds: { on: true, stats: { air: { weight: 0 } } } }), 0, 'the thermal clouds weighted out');
});

test('the light through the volume: a lobe a few metres toward the sun shades the sample, and the sun\'s ray reaches through the tallest cloud', () => {
  const taps = lightTaps();
  assert.ok(taps[0].at - taps[0].len / 2 === 0 && taps[0].at < 20, `the first tap starts at the sample and centres ${taps[0].at} m out`);
  for (let k = 1; k < taps.length; k++) {
    const gap = taps[k].at - taps[k].len / 2 - (taps[k - 1].at + taps[k - 1].len / 2);
    assert.ok(taps[k].len > taps[k - 1].len && Math.abs(gap) < 1e-9, 'each tap longer than the last, end to end');
  }
  const reach = taps.at(-1).at + taps.at(-1).len / 2;
  assert.ok(reach >= 800, `the sun-ward ray covers ${reach.toFixed(0)} m: a 900 m cumulus\'s base is in its own shade at noon`);
  assert.ok(taps.slice(0, NEAR.light.fineTaps).every((t) => t.fine) && taps.slice(NEAR.light.fineTaps).every((t) => !t.fine), 'the near taps read the eroded density');
  // a 25 m lobe 10 to 35 m toward the sun, in the eroded density only (the coarse density is the same smooth dome either side): the
  // lobe darkens the sample behind it, so the cloud's sunlit side shows its lobes, not a flat wash
  const lobe = (x, fine) => (fine && x > 10 && x < 35 ? 0.8 : 0) + 0.05;
  const open = (x) => 0.05;
  const shade = sunOd(lobe, taps) * DECK.density - sunOd(open, taps) * DECK.density;
  assert.ok(shade > 0.3, `the lobe adds ${shade.toFixed(2)} of optical depth toward the sun (e^-od: ${(1 - Math.exp(-shade)).toFixed(2)} darker)`);
});

test('the rim: soft frayed wisps low in the cloud, firm lobes on the crown, and the detail gone where the fine tile is', () => {
  // a thin rim (r 0.05 .. 0.25): the base keeps it as a wisp, the crown cuts it toward a firm edge; a thick part the crown fills
  for (const r of [0.05, 0.1, 0.2, 0.25]) assert.ok(wispEdge(r, 0.05) > wispEdge(r, 0.9), `r ${r}: ${wispEdge(r, 0.05).toFixed(3)} low vs ${wispEdge(r, 0.9).toFixed(3)} on the crown`);
  assert.equal(wispEdge(0.1, 0), 0.1, 'a wisp at the base keeps its own density');
  assert.ok(wispEdge(0.6, 0.9) > 0.6, 'a thick lobe on the crown reads solid');
  assert.equal(wispEdge(0.1, 0.9), 0.1 + (0 - 0.1) * NEAR.fine.edge, 'the crown cuts a thin rim away (the firm remap)');
  // no step: the rule is continuous in the density and the height
  for (let r = 0; r <= 1; r += 0.01) for (let h = 0; h <= 1; h += 0.05) assert.ok(Math.abs(wispEdge(r + 0.01, h) - wispEdge(r, h)) < 0.04, `no step at r ${r.toFixed(2)}, h ${h.toFixed(2)}`);
  for (const [r, h] of [[0.2, 0.1], [0.5, 0.9]]) assert.equal(wispEdge(r, h, 0), r, 'past the fine tile the key\'s own erosion stands');
});

test('inside a cloud: the eye\'s immersion, veils with lanes of clear air round it, and a cloud seen from outside left whole', () => {
  const I = NEAR.inside;
  assert.equal(immersion(0), 0, 'clear air');
  assert.equal(immersion(I.eyeD[1]), 1, 'in the cloud');
  for (const n of [0, 0.3, 0.6, 1]) assert.equal(veilCut(n, 0), 1, `outside, or past the range, the density is its own (noise ${n})`);
  assert.equal(veilCut(I.veil[0], 1), 0, 'a lane: clear air');
  assert.ok(Math.abs(veilCut(I.veil[1], 1) - I.thin) < 1e-12, 'a veil: the thin share');
  const mfp = 1 / (DECK.density * veilCut(1, 1));
  assert.ok(mfp >= 60 && mfp <= 150, `a veil's mean free path ${mfp.toFixed(0)} m: wisps the craft sees past, not a wall 25 m off`);
  assert.ok(I.clearM[1] < 20, 'the veils reach inside the chase camera\'s 20 m, so one can pass between it and the craft');
});

test('the light inside: bright deep in the cloud where the octaves alone leave it dark, brighter toward the sun, and dimmer from outside', () => {
  const deep = 20, side = 0;   // an optical depth of 20 toward the sun, the view square to it
  const g = insideGlow(deep, side, 1, 50);
  assert.ok(g.sun > 4 * octaves(deep, side), `the glow ${g.sun.toFixed(3)} against the octaves' ${octaves(deep, side).toFixed(3)} of the sun's light`);
  assert.ok(g.sun > 0.3 * insideGlow(0, side, 1, 50).sun, 'it falls off slowly with depth: no Beer\'s law');
  assert.ok(insideGlow(deep, 0.9, 1, 50).sun > 2 * g.sun, 'brighter toward the sun');
  assert.equal(insideGlow(deep, -0.5, 1, 50).sun, g.sun, 'no lobe away from it');
  assert.ok(g.sky > 0, 'the sky\'s share');
  const far = insideGlow(deep, side, 1, 2 * NEAR.inside.rangeM[1]), out = insideGlow(deep, side, 0, 500);
  assert.ok(far.sun < g.sun && far.sun > 0, 'the far wall of the cloud is dimmer than the veils round the eye: they read against it');
  assert.ok(out.sun < g.sun && out.sun > 0, 'a cloud seen from outside takes a share: its shaded side is not dark');
  assert.deepEqual(insideGlow(deep, side, 0, NEAR.fine.fadeM[1]), { sun: 0, sky: 0 }, 'gone with the fine tile, before the hand-over: the far key\'s cloud is lit the same');
});

test('the steps near the eye: short in a cloud and in the air before one, the usual ones past the range, inside the march\'s caps', () => {
  const I = NEAR.inside;
  assert.equal(nearStep(0), I.firstM, 'a few metres at the eye');
  assert.ok(Math.abs(nearStep(100) - (I.stepM + 100 * NEAR.cloudStepGrow)) < 1e-9, 'the inside step by 100 m');
  assert.ok(Math.abs(nearStep(I.rangeM[1]) - (NEAR.cloudStepM + I.rangeM[1] * NEAR.cloudStepGrow)) < 1e-9, 'the cloud step past the range');
  assert.ok(airStep(0) === 2 * I.firstM && airStep(I.rangeM[1]) === NEAR.emptyStepM, 'the air step too');
  // the steps a ray from the eye takes through the range, all in cloud: they leave most of the cap for the cloud beyond
  let t = 0, n = 0; while (t < I.rangeM[1]) { t += nearStep(t); n++; }
  assert.ok(n <= NEAR.maxCloudSteps / 2, `${n} of ${NEAR.maxCloudSteps} steps to ${I.rangeM[1]} m`);
  // and each of those samples is cheap: its sun-ward ray is two coarse taps over the whole of the usual ray's length
  const full = lightTaps(), cheap = insideTaps();
  assert.equal(cheap.taps.length, 2);
  assert.ok(Math.abs(cheap.own + cheap.taps[0].len + cheap.taps[1].len - full.reduce((a, tp) => a + tp.len, 0)) < 1e-9, 'the same reach toward the sun');
  assert.ok(Math.abs(cheap.taps[0].at - cheap.taps[0].len / 2 - cheap.own) < 1e-9 && Math.abs(cheap.taps[1].at - cheap.taps[1].len / 2 - (cheap.own + cheap.taps[0].len)) < 1e-9, 'end to end from the sample\'s own span');
  let reach = t; for (let k = n; k < NEAR.maxCloudSteps; k++) reach += nearStep(reach);
  assert.ok(reach > 1500, `the rest reach ${reach.toFixed(0)} m through solid cloud`);
});

test('the ragged base: scud hangs under it, bays cut into it, nothing above the band or past the fine tile', () => {
  const S = NEAR.scud;
  assert.equal(scudLift(1), S.dropM, 'a hanging shred: the density of dropM above');
  assert.equal(scudLift(0), -S.up * S.dropM, 'a bay: the density of below (none under the base)');
  assert.equal(scudLift(S.bias), 0, 'between them the base keeps its level');
  assert.equal(scudLift(1, 0), 0, 'no lift over the band, nor where the fine tile has faded');
  assert.ok(S.dropM <= 80 && S.cellM < 200, 'shreds, not a funnel: tens of metres deep, a hundred wide');
});

// the shaders against their JS twins, by what each line computes (tests/helpers/wgslEval.mjs): a change to a WGSL line its twin does
// not follow fails here
const MARCH = MARCH_WGSL('struct Frame { x: vec4f }');
const xy = (v) => ({ x: v[0], y: v[1] });
const NV = { IN_R: xy(NEAR.inside.rangeM), IN_FIRST: xy([NEAR.inside.firstM, NEAR.inside.stepGrow]), IN_EYE: xy(NEAR.inside.eyeD), IN_VEIL: xy(NEAR.inside.veil),
  FINE_FADE: xy(NEAR.fine.fadeM), GLOW_W: xy([NEAR.inside.glow.far, NEAR.inside.glow.out]), CROWN: xy([NEAR.wisp.crownFrom, NEAR.wisp.crownTo]), PI: Math.PI,
  GLOW: { x: NEAR.inside.glow.sun, y: NEAR.inside.glow.toSun, z: NEAR.inside.glow.depth, w: NEAR.inside.glow.sky }, SCUD: { x: NEAR.scud.dropM, y: NEAR.scud.bandM, z: NEAR.scud.cellM } };
const close = (a, b, what, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${what}: the shader's ${a} vs the twin's ${b}`);

test('the twins are the shaders: the hand-over, the steps, the immersion, the veils, the glow, the scud and the rim compute as the WGSL does', () => {
  const SH = CLOUD_SHARED_WGSL;
  for (const t of [0, 3700, 3900, 4000, 4180, 4300, 9000]) close(wgslScope(SH, 'fn handW(').expr('return ', { t, CL: { h: { z: NEAR.handM } } }), handWeight(t), `handW at ${t} m`);
  for (const t of [0, 10, 60, 150, 300, 450, 700]) {
    const W = wgslScope(MARCH, 'let far = smoothstep(IN_R.x'), { inStep } = W.lets(['far', 'inStep'], { ...NV, t });
    close(W.expr('t += ', NV), airStep(t), `the air step at ${t} m`);
    close(W.lets(['inK', 'dt'], { ...NV, eyeIn: 1, t }).dt, nearStep(t), `the cloud step at ${t} m`);
    assert.ok(inStep > 0);
  }
  for (const d of [0, 0.01, 0.02, 0.04, 0.2]) close(wgslScope(MARCH, 'let eyeIn = ').expr('let eyeIn = ', { ...NV, ro: 0, baseDensity: () => ({ d }) }), immersion(d), `the immersion at ${d}`);
  for (const n of [0, 0.4, 0.5, 0.55, 0.7, 1]) for (const inK of [0, 0.3, 1]) close(wgslScope(MARCH, 'd *= mix(').expr('d *= ', { ...NV, d: 1, veilN: n, inK }), veilCut(n, inK), `the veil cut (${n}, ${inK})`);
  for (const [tau, c, eyeIn, t] of [[0, 0.2, 1, 50], [40, -0.5, 1, 50], [40, 0.9, 1, 600], [10, 0.3, 0, 500], [10, 0.3, 0, 3000], [5, 0.6, 0.4, 200]]) {
    const W = wgslScope(MARCH, 'let gw = '), { gw } = W.lets(['gw'], { ...NV, eyeIn, t }), g = insideGlow(tau, c, eyeIn, t);
    const glow = (li) => wgslScope(MARCH, 'let gw = ').lets(['gw', 'glow'], { ...NV, eyeIn, t, c, od: tau, dens: 1, li }).glow;
    close(glow({ sun: 1, top: 0 }), g.sun, `the glow's sun (${tau}, ${c}, ${eyeIn}, ${t})`); close(glow({ sun: 0, top: 1 }), g.sky, `the glow's sky (${tau}, ${c}, ${eyeIn}, ${t})`);
    assert.ok(gw >= 0);
  }
  for (const v of [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1]) for (const k of [0, 0.5, 1]) close(wgslScope(MARCH, 'let v = n.r').expr('return ', { ...NV, v, k }), scudLift(v, k), `the scud lift (${v}, ${k})`);
  // the rim above the base's scud band (its fray and firm stage, low 0, leave r0 as it is): the edge rule
  for (const r of [0, 0.1, 0.2, 0.5, 0.9]) for (const he of [0, 0.4, 0.6, 1]) for (const k of [0, 0.5, 1]) {
    const W = wgslScope(MARCH, 'let crown = smoothstep(CROWN.x'), env = { ...NV, b: { he }, k, r };
    W.lets(['crown'], env);
    close(W.expr('return ', env), wispEdge(r, he, k), `the rim (${r}, ${he}, ${k})`);
  }
});

test('the light\'s twins are the shaders: the sun-ward taps, the phase and the scattering octaves', () => {
  const dens = (x, fine) => (fine ? 0.4 : 0.1) * (1 + Math.sin(x / 50));
  const env = { p: 0, s: 1, t: 0, baseDensity: (x) => ({ x, d: dens(x, false) }), erodeNear: (b) => dens(b.x, true) };
  const body = MARCH.slice(MARCH.indexOf('fn sunOdNear('), MARCH.indexOf('fn ign('));
  assert.equal(body.match(/baseDensity\(/g).length, 1, 'a single light loop density call site');
  for (const immersed of [false, true]) {
    const W = wgslScope(body), d0 = 0.27;
    const params = { ...env, immersed, d0, array: (...a) => a, vec3f: (x, y, z) => ({ x, y, z }) };
    const { taps, first, end } = W.lets(['taps', 'first', 'end'], params);
    let od = W.expr('var od = ', params);
    for (let i = first; i < end; i++) {
      const loop = wgslScope(body);
      const { tap, b } = loop.lets(['tap', 'b'], { ...env, i, taps });
      const e = { ...env, b, tap };
      const density = loop.cond('tap.z > 0.0', e) ? loop.expr(') { density = ', e) : b.d;
      od += loop.expr('od += ', { density, tap });
    }
    const inner = insideTaps();
    close(od, immersed ? d0 * inner.own + sunOd(dens, inner.taps) : sunOd(dens), 'sun optical depth at 0.01 m tap precision', 1e-4);
  }
  const SH = CLOUD_SHARED_WGSL, hg = (c, g) => wgslScope(SH, 'fn hg(').expr('return ', { c, g, PI: Math.PI });
  const phaseN = (c, e) => wgslScope(SH, 'fn phaseN(').expr('return ', { c, e, hg, PI: Math.PI });
  const O = NEAR.octaves;
  for (const c of [-0.9, -0.3, 0, 0.5, 0.95]) {
    for (const e of [1, 0.5, 0.25]) close(phaseN(c, e), phaseFn(c, e), `the phase at ${c}, ${e}`);
    for (const od of [0, 1, 4, 8]) {
      let ms = 0;
      for (let n = 0; n < 3; n++) ms += wgslScope(SH, 'fn sunScatter(').expr('ms += ', { od, dens: 1, c, n, phaseN, OCT_A: O.a, OCT_B: O.b, OCT_C: O.c });
      close(ms, octaves(od, c), `the octaves at od ${od}, c ${c}`);
    }
  }
});

test('near history follows a gentle bank and drops a look-back, teleport or wind discontinuity', () => {
  const forward = new Float32Array(16);
  forward[11] = -1;
  const cut = (degrees, travel, drift) => {
    const turned = forward.slice();
    turned[3] = Math.sin(degrees * Math.PI / 180);
    turned[11] = -Math.cos(degrees * Math.PI / 180);
    return cloudHistoryCut(forward, turned, [0, 1200, 0], [travel, 1200, 0], drift, 0);
  };
  assert.equal(cut(5, 3, 0.5), false);
  assert.equal(cut(180, 0, 0), true);
  assert.equal(cut(0, 200, 0), true);
  assert.equal(cut(0, 0, 25), true);
});

test('detached banks render without thermals and leave the far sky to the key', () => {
  const { near, clouds } = nearOn();
  const a = { layer: true, air: { n: 0 }, clouds, storm: { on: 0 }, eye: [600, 680, -500],
    viewProj: new Float32Array(16), seed: 1, drift: [0, 0], cover: DECK.coverage };
  assert.equal(near.frame(a), 0);
  assert.equal(near.stats.banks, 1);
  for (const patch of [{ air: null }, { cover: undefined }, { layer: false }, { clouds: { on: false } }]) {
    near.frame({ ...a, ...patch });
    assert.equal(near.stats.banks, 0);
  }
  assert.equal(near.frame({ ...a, storm: { on: 1 } }), NEAR.handM);
  assert.equal(near.stats.banks, 1);
});

test('free flight admits banks, courses retain only the original cloud layers', () => {
  const { near, clouds } = nearOn();
  const opts = {
    airPlayer: { view: () => ({ view: 'eye' }) }, airSky: { n: 0 }, weather: { on: 0 }, clock: { t: 0, cuts: 0 },
    eye: [600, 680, -500], drift: [0, 0], seed: 1, coverNow: DECK.coverage, sunElevDeg: 30,
  };
  const sky = { ...clouds, update({ near }) { assert.equal(near, 0); } };
  assert.equal(updateCloudLayers(sky, near, opts), 'eye');
  assert.equal(near.stats.banks, 1);
  opts.airPlayer.inCourse = true;
  updateCloudLayers(sky, near, opts);
  assert.equal(near.stats.banks, 0);
});
