// The adapter and device. v2 is WebGPU only. The gate (v2/start.js, engine/gpuCheck.js) asks for the adapter before main.js
// loads and hands it over here (globalThis.__veliaGate), so the page asks once. Features asked for only when present:
// timestamp-query (the GPU timer, when the page wants timing). The device's loss is reported, never hidden. It draws no UI: a
// failure comes back as its reason, and the caller sends it down the one failure path (engine/bootFail.js fail).
// A createCommandEncoder that throws (any caller) throws the device's loss (engine/deviceLoss.js gone): the frame loop then ends at once.
//   const r = await createDevice({ canvas, timing, errors });   { ok: false, why } when the browser cannot draw
//   r.gpu.device, r.gpu.adapter, r.gpu.format, r.gpu.context, r.gpu.hasTimestamps, r.gpu.info
import { gone } from './deviceLoss.js';

export async function createDevice({ canvas, timing = false, errors = [], onLost = null } = {}) {
  const fail = (why) => { errors.push(`webgpu: ${why}`); return { ok: false, why }; };
  if (!('gpu' in navigator)) return fail('navigator.gpu is missing (no WebGPU in this browser)');
  let adapter = null;
  const gate = globalThis.__veliaGate; if (gate) delete globalThis.__veliaGate;   // the gate's adapter, used once (an adapter makes one device)
  try { adapter = gate?.adapter ?? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); } catch (e) { return fail(`requestAdapter threw: ${e?.message ?? e}`); }
  if (!adapter) return fail('requestAdapter returned null');
  const hasTimestamps = timing && adapter.features.has('timestamp-query');
  const requiredFeatures = hasTimestamps ? ['timestamp-query'] : [];
  let device;
  try { device = await adapter.requestDevice({ requiredFeatures, label: 'velia-v2' }); } catch (e) { return fail(`requestDevice threw: ${e?.message ?? e}`); }
  const mem = tallyMemory(device);   // the phone pass: the bytes v2 asked the GPU for (iOS kills a tab under memory pressure)
  const ce = device.createCommandEncoder.bind(device);
  device.createCommandEncoder = (d) => { try { return ce(d); } catch (e) { throw gone(e); } };
  device.lost.then((info) => { errors.push(`device lost: ${info.reason}: ${info.message}`); onLost?.(info); });
  device.onuncapturederror = (e) => { errors.push(`gpu error: ${e.error?.message ?? e.error}`); };
  const context = canvas.getContext('webgpu');
  if (!context) return fail('canvas.getContext("webgpu") returned null');
  const format = navigator.gpu.getPreferredCanvasFormat();
  const info = adapter.info ?? {};
  const fallback = !!(adapter.isFallbackAdapter ?? info.isFallbackAdapter);
  const facts = { vendor: info.vendor ?? '', architecture: info.architecture ?? '', description: info.description ?? '', fallback };
  return { ok: true, gpu: { adapter, device, context, format, hasTimestamps, mem, info: facts } };
}

// The GPU memory v2 asked for: every createBuffer's size and every createTexture's texels × bytes × samples (+ ⅓ with
// mips), tallied as they are made (load-time calls, never the frame). An estimate: the driver's padding and the swap chain
// are not in it. Safari shows no memory API, so this is the one memory number a phone's diag panel can carry.
const BPT = { r8unorm: 1, r8uint: 1, r16uint: 2, r16float: 2, rg8unorm: 2, r32float: 4, r32uint: 4, rg16float: 4, rgba8unorm: 4, 'rgba8unorm-srgb': 4, bgra8unorm: 4, rgb10a2unorm: 4, rg11b10ufloat: 4,
  depth24plus: 4, depth32float: 4, 'depth24plus-stencil8': 4, rg32float: 8, rgba16float: 8, rgba16uint: 8, rgba32float: 16, rgba32uint: 16 };
export function textureBytes(d) {
  const sz = Array.isArray(d.size) ? d.size : [d.size?.width ?? 1, d.size?.height ?? 1, d.size?.depthOrArrayLayers ?? 1];
  const [w, h = 1, l = 1] = sz, b = BPT[d.format] ?? 4, mips = (d.mipLevelCount ?? 1) > 1 ? 4 / 3 : 1;
  return Math.round(w * h * l * b * (d.sampleCount ?? 1) * mips);
}
function tallyMemory(device) {
  const m = { buffers: 0, textures: 0, nBuffers: 0, nTextures: 0, get mb() { return (m.buffers + m.textures) / 1048576; } };
  const cb = device.createBuffer.bind(device), ct = device.createTexture.bind(device);
  const onDestroy = (o, key, bytes) => { const d0 = o.destroy.bind(o); let done = false; o.destroy = () => { if (!done) { done = true; m[key] -= bytes; } return d0(); }; return o; };
  device.createBuffer = (d) => { const b = d?.size ?? 0; m.buffers += b; m.nBuffers++; return onDestroy(cb(d), 'buffers', b); };
  device.createTexture = (d) => { let b = 0; try { b = textureBytes(d); } catch { /* an odd descriptor: not counted */ } m.textures += b; m.nTextures++; return onDestroy(ct(d), 'textures', b); };
  return m;
}
