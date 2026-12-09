// The shore trains' WGSL (v2/render/shore.js shoreWaves) on the GPU at the trough: every displacement and slope is finite. The
// water's vertex adds the trains' displacement; a NaN there drops every triangle round the vertex, and the lake bed shows
// through the hole as a dark, flat patch for a frame. The points put the phase on and next to odd multiples of pi, where a
// GPU's cos may pass -1 (on an M-series Mac by about 3e-8, at about 4 in 10 of these points; the message counts them). The heave stays inside the
// trains' own bound: the main train's trough is 0.78 a with a <= 0.42 d, the second's 0.78 a with a <= 0.21 d (0.49 d in all).
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/shoreTrough.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { SHORE_READ_WGSL, P } from '../../render/shore.js';
import { PARAM_WORDS, shoreParams } from '../../sim/shoreField.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };

// the frame's params at a light and a fresh breeze (the trains' two periods), both trains and the plunging lean on
const WINDS = [4.1, 7.5];
const params = (U) => {
  const p = shoreParams({ U, travelRad: 0.4 }), w = new Uint32Array(PARAM_WORDS), f = new Float32Array(w.buffer);
  w[P.on] = 1; f[P.w0] = p.w0; f[P.w1] = p.w1; f[P.f0] = p.f0; f[P.f1] = p.f1; f[P.dirX] = p.dirX; f[P.dirZ] = p.dirZ; f[P.white] = 1; w[P.parts] = 7;
  return { p, w };
};
// points: x, z, d (m of water), the target phase (rad), tau (s); the travel times t0 = t1 = tau. The shader solves the clock t
// for the main train's phase w0 (tau + t) + shPhase(x, z) to land on the target: odd multiples of pi to 2,500 rad (travel
// times to 900 s) stepped across ±4e-4 rad in 1e-5 rad steps
const N = 131072;
function points() {
  const out = [];
  for (let i = 0; i < N; i++) {
    const x = 12880 + (i % 61) * 1.7, z = -560 + ((i * 7) % 53) * 1.3, d = 0.4 + (i % 11) * 0.28, tau = ((i * 13) % 97) * 9.3;
    const target = (2 * (i % 400) + 1) * Math.PI + ((Math.floor(i / 400) % 81) - 40) * 1e-5;
    out.push([x, z, d, target, tau]);
  }
  return out;
}
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage();
  await page.goto(`${BASE}/sim/shoreField.js`, { waitUntil: 'load' });   // a plain file on the page's origin: WebGPU, no game booting
  for (const U of WINDS) {
    const { p, w } = params(U);
    const pts = points();
    const got = await page.evaluate(async ([wgsl, words, pts, iw0]) => {
      const ad = await navigator.gpu.requestAdapter(), dev = await ad.requestDevice();
      const code = `const PI = 3.14159265359;
${wgsl}
@group(2) @binding(1) var<storage, read> Q: array<vec4f>;
@group(2) @binding(2) var<storage, read> TAU: array<f32>;
@group(2) @binding(3) var<storage, read_write> O: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= arrayLength(&O)) { return; }
  let q = Q[i];
  var tx: ShTex; tx.t0 = TAU[i]; tx.t1 = TAU[i]; tx.dir = vec2f(1.0, 0.0); tx.rt = 1.6; tx.beta = 0.12; tx.fade = 1.0;
  let t = (q.w - shPhase(q.xy)) / shF(${iw0}u) - TAU[i];
  let s = shoreWaves(q.xy, q.z, 0.45, t, tx);
  let ph = shF(${iw0}u) * (TAU[i] + t) + shPhase(q.xy);   // the main train's phase as the trains compute it: its cosine and its miss read back
  O[i] = vec4f(s.disp.y, 0.5 + 0.5 * cos(ph), ph - q.w, s.foam);
}`;
      const mod = dev.createShaderModule({ code });
      const errs = (await mod.getCompilationInfo()).messages.filter((m) => m.type === 'error').map((m) => m.message);
      if (errs.length) return { errs };
      const n = pts.length, S = GPUBufferUsage.STORAGE;
      const mk = (arr) => {
        const b = dev.createBuffer({ size: Math.max(16, arr.byteLength), usage: S, mappedAtCreation: true });
        new Uint8Array(b.getMappedRange()).set(new Uint8Array(arr.buffer)); b.unmap(); return b;
      };
      const Q = new Float32Array(n * 4), T = new Float32Array(n);
      pts.forEach(([x, z, d, target, tau], i) => { Q.set([x, z, d, target], i * 4); T[i] = tau; });
      const bSH = mk(new Uint32Array(words)), bQ = mk(Q), bT = mk(T);
      const bO = dev.createBuffer({ size: n * 16, usage: S | GPUBufferUsage.COPY_SRC });
      const bR = dev.createBuffer({ size: n * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const pipe = dev.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
      const entries = [bSH, bQ, bT, bO].map((buffer, binding) => ({ binding, resource: { buffer } }));
      const bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(2), entries });
      const enc = dev.createCommandEncoder(); const pass = enc.beginComputePass(); pass.setPipeline(pipe); pass.setBindGroup(2, bg); pass.dispatchWorkgroups(Math.ceil(n / 64)); pass.end();
      enc.copyBufferToBuffer(bO, 0, bR, 0, n * 16); dev.queue.submit([enc.finish()]);
      await bR.mapAsync(GPUMapMode.READ); const out = Array.from(new Float32Array(bR.getMappedRange())); bR.unmap();
      return { out };
    }, [SHORE_READ_WGSL(0), Array.from(w), pts, P.w0]);
    if (got.errs) { check(false, `${U} m/s: the WGSL compiles (${got.errs.join(' | ')})`); continue; }
    let bad = 0, deepest = 0, under = 0;
    for (let i = 0; i < pts.length; i++) {
      const v = got.out.slice(i * 4, i * 4 + 4);
      if (v[1] < 0) under++;
      if (!v.every(Number.isFinite)) { bad++; continue; }
      deepest = Math.min(deepest, v[0] / pts[i][2]);
    }
    check(bad === 0, `${U} m/s: every trough heave and foam is finite on the GPU (${bad} of ${pts.length} not; this GPU's cos passed -1 at ${under})`);
    check(deepest >= -0.495, `${U} m/s: the trough stays inside the trains' bound, 0.49 of the depth (deepest ${deepest.toFixed(3)} d)`);
  }
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
