// The launch gate's WebGPU check: runs in v2/start.js before main.js (the engine, ≈ 290 kB gzip) is even
// fetched, so a browser that cannot draw v2 downloads no engine and no asset. Two steps: the API (navigator.gpu), then a
// real adapter (requestAdapter). A slow answer is "still waiting", not "no WebGPU": at GATE_SLOW_MS onSlow() runs (start.js shows
// the "starting graphics" line) and the gate keeps waiting; only at GATE_GIVE_UP_MS does it stop ('timeout': the failed card with
// Reload, engine/bootFail.js), so a driver that never answers never leaves a blank page. Pure: the caller passes the navigator and
// a timer; v2/tests/launch-gate.test.mjs drives every case.
//   const r = await checkGpu({ nav: navigator, onSlow });
//   r.ok, r.kind ('ok' | 'no-api' | 'no-adapter' | 'timeout' | 'error': engine/bootFail.js FAIL_KINDS), r.adapter (ok only), r.why (one line)
// The adapter is handed to main.js (start.js: globalThis.__veliaGate), so the page asks once.
export const GATE_SLOW_MS = 5000;        // Chrome and Safari answer in ≈ 5–50 ms; past this the loading card says it is starting graphics
export const GATE_GIVE_UP_MS = 30000;    // a driver still silent here is hung: the failed card, with Reload
export const ADAPTER_OPTIONS = Object.freeze({ powerPreference: 'high-performance' });   // engine/device.js asks the same

export async function checkGpu({ nav = globalThis.navigator, slowMs = GATE_SLOW_MS, giveUpMs = GATE_GIVE_UP_MS, onSlow = null,
  setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout } = {}) {
  const gpu = nav?.gpu;
  if (!gpu || typeof gpu.requestAdapter !== 'function') return { ok: false, kind: 'no-api', adapter: null, why: 'navigator.gpu is missing (no WebGPU in this browser)' };
  let slowT = null, giveUpT = null;
  const late = new Promise((done) => { giveUpT = setTimer(() => done('timeout'), giveUpMs); });
  slowT = setTimer(() => { try { onSlow?.(); } catch { /* the line is a nicety */ } }, slowMs);
  let adapter;
  try {
    adapter = await Promise.race([Promise.resolve().then(() => gpu.requestAdapter(ADAPTER_OPTIONS)), late]);
  } catch (e) {
    return { ok: false, kind: 'error', adapter: null, why: `requestAdapter threw: ${e?.message ?? e}` };
  } finally { clearTimer?.(slowT); clearTimer?.(giveUpT); }
  if (adapter === 'timeout') return { ok: false, kind: 'timeout', adapter: null, why: `requestAdapter did not answer in ${giveUpMs / 1000} s` };
  if (!adapter) return { ok: false, kind: 'no-adapter', adapter: null, why: 'requestAdapter returned null (no usable GPU)' };
  return { ok: true, kind: 'ok', adapter, why: '' };
}
