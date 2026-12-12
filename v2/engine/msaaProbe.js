// The MSAA cost probe: does this browser's GPU path shade every sample at 4x MSAA? Safari 27 (WebKit's Metal path) runs the
// fragment stage once per sample at a sample count of 4, so a 4x scene costs about 4 times the fragment work of a 1x one
// (measured on an M5 Pro: a blended full-screen draw 12 ms at 1x, 44 to 53 ms at 4x; Chrome on the same Mac 10 and 9.4 ms).
// There the scene's water pass alone took 118 ms a frame at L0 with MSAA 4 and 17 ms with MSAA 1. The probe times the same
// small blended draw at 1x and 4x on this device (submit to onSubmittedWorkDone, the fastest of a few runs: other GPU work queued
// ahead of a run adds the same wait to both counts and pulls the ratio toward 1) and returns the ratio; the page sets the profile's
// msaa-per-sample quirk from it (src/core/features.js sceneMsaa). A clear verdict is stored per GPU so a returning page does not
// probe again: per-sample for PROBE_DAYS, per-pixel for PIXEL_DAYS (a reading pulled down by a busy GPU is measured again soon);
// a reading between the two (CLEAR_BELOW to CLEAR_FROM) is used for this load only. By measured behaviour, never by the browser's name.
//   const r = await probeMsaa(device);   // { ratio, ms1, ms4 } or null (the probe failed: no verdict)
//   perSample(r) → true when 4x costs at least PER_SAMPLE_RATIO times 1x;   clearVerdict(r) → the reading may be stored
export const PROBE = Object.freeze({ size: 512, draws: 24, runs: 3, loop: 48 });
export const PER_SAMPLE_RATIO = 2;   // per-pixel shading measures 0.9 to 1.2; per-sample 3.4 to 4.4
export const PROBE_KEY = 'velia.v2.msaaProbe';
export const PROBE_DAYS = 14;
export const PIXEL_DAYS = 1;
export const CLEAR_BELOW = 1.5, CLEAR_FROM = 3;   // the stored readings: per-pixel under 1.5, per-sample from 3

const WGSL = `struct O { @builtin(position) p: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> O {
  var o: O; let x = f32((i << 1u) & 2u); let y = f32(i & 2u);
  o.p = vec4f(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.5, 1.0); o.uv = vec2f(x, y); return o;
}
@fragment fn fs(v: O) -> @location(0) vec4f {
  var a = vec3f(0.0); var q = v.uv * 7.0;
  for (var k = 0; k < ${PROBE.loop}; k++) { q = vec2f(sin(q.x * 1.3 + q.y), cos(q.y * 1.1 - q.x)) + v.uv; a += vec3f(q, q.x * q.y) * 0.01; }
  return vec4f(a * 0.01, 0.02);
}`;

export const perSample = (r) => !!r && Number.isFinite(r.ratio) && r.ratio >= PER_SAMPLE_RATIO;
export const clearVerdict = (r) => !!r && Number.isFinite(r.ratio) && (r.ratio < CLEAR_BELOW || r.ratio >= CLEAR_FROM);

// the probe's GPU time: 2 runs to warm, then `runs` alternating 1x and 4x; about 60 ms on an M5 Pro in Safari, 15 ms in Chrome
export async function probeMsaa(device, { size = PROBE.size, draws = PROBE.draws, runs = PROBE.runs, now = () => performance.now() } = {}) {
  const made = [];
  try {
    const mod = device.createShaderModule({ label: 'msaa-probe', code: WGSL });
    const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
    const sets = await Promise.all([1, 4].map(async (n) => {
      const pipe = await device.createRenderPipelineAsync({ label: `msaa-probe@${n}x`, layout: 'auto', vertex: { module: mod, entryPoint: 'vs' },
        fragment: { module: mod, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend }] }, primitive: { topology: 'triangle-list' }, multisample: { count: n } });
      const tex = device.createTexture({ label: `msaa-probe@${n}x`, size: [size, size], format: 'rgba16float', sampleCount: n, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      const res = n > 1 ? device.createTexture({ label: 'msaa-probe-resolve', size: [size, size], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT }) : null;
      made.push(tex); if (res) made.push(res);
      return { n, pipe, view: tex.createView(), resolve: res?.createView() };
    }));
    const once = async ({ n, pipe, view, resolve }) => {
      const enc = device.createCommandEncoder({ label: 'msaa-probe' });
      const pass = enc.beginRenderPass({ colorAttachments: [{ view, resolveTarget: resolve, loadOp: 'clear', storeOp: n > 1 ? 'discard' : 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      pass.setPipeline(pipe);
      for (let k = 0; k < draws; k++) pass.draw(3);
      pass.end();
      const t = now(); device.queue.submit([enc.finish()]); await device.queue.onSubmittedWorkDone(); return now() - t;
    };
    await once(sets[0]); await once(sets[1]);
    const t1 = [], t4 = [];
    for (let i = 0; i < runs; i++) { t1.push(await once(sets[0])); t4.push(await once(sets[1])); }
    const ms1 = Math.min(...t1), ms4 = Math.min(...t4);
    return { ratio: +(ms4 / Math.max(ms1, 0.5)).toFixed(2), ms1: +ms1.toFixed(2), ms4: +ms4.toFixed(2) };
  } catch {
    return null;
  } finally {
    for (const t of made) t.destroy();
  }
}

// the stored verdict for this GPU (key: quality.js gpuKey), or null (none, another GPU, older than PROBE_DAYS for a per-sample
// verdict or PIXEL_DAYS for a per-pixel one, unreadable)
export function readProbe(storage, key, nowMs = Date.now()) {
  try {
    const o = JSON.parse(storage?.getItem?.(PROBE_KEY) ?? 'null');
    if (!o || o.gpu !== key || !Number.isFinite(o.ratio) || !(nowMs - o.at < (perSample(o) ? PROBE_DAYS : PIXEL_DAYS) * 864e5)) return null;
    return { ratio: o.ratio, ms1: o.ms1 ?? null, ms4: o.ms4 ?? null, at: o.at };
  } catch { return null; }
}
export function writeProbe(storage, key, r, nowMs = Date.now()) {
  if (!clearVerdict(r) || typeof storage?.setItem !== 'function') return false;
  try { storage.setItem(PROBE_KEY, JSON.stringify({ gpu: key, ratio: r.ratio, ms1: r.ms1, ms4: r.ms4, at: nowMs })); return true; } catch { return false; }
}
