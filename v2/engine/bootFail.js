// v2's one failure path: the launch gate (start.js), the engine's chunk (start.js), the card's UI chunks (ui/m4.js), the
// device and the boot (main.js) and the frame loop (main.js, engine/plugins.js guardFrames) all end here. One table says, for each
// kind of failure, which card the visitor gets, what load_fail counts (v1's event: src/metrics.js EVENTS, functions/api/e.js,
// tools/velia_report.py) and whether the voyage is saved for the reload. A slow driver is not a failure: the gate keeps waiting
// (engine/gpuCheck.js GATE_SLOW_MS shows the "starting graphics" line) and only its give-up comes here, as 'timeout'.
//   fail({ stage, kind, err, line, save, level })   → { card, why, reload }
//     stage: load_fail's stage ('gpu:no-api', 'main', 'ui:front', 'start:device', 'frame'; startStage() for the boot's open span)
//     kind:  a FAIL_KINDS row; err: the error (load_fail's err, scrubbed); line: the card's small print (default: err's message)
//     save:  the voyage's resume (main.js saveResume: the pick, mode and hour through the start's reload keys), run when the row says
//     level: the quality level the page ran at (a lost device's reload comes back one lower: engine/deviceLoss.js)
import { recoverFromChunkError, KEY } from './chunkRecover.js';
import { relaunchLower } from './deviceLoss.js';
import { track, errText } from '../../src/metrics.js';   // v1's events and its error scrub
import { lmOpen, lmFacts, lmPoint } from './loadMarks.js';

// card: 'nogpu' (this browser or device has no WebGPU: the browsers that work, the classic link), 'failed' (it has, but v2 could
// not start: Reload and the classic link), 'load' (the menu card stands with its Couldn't-load line and Reload), null (no card).
// why: load_fail's why (src/metrics.js LOAD_WHY); null sends no load_fail. resume: the voyage is saved for the reload.
// count: an event sent in load_fail's place (gpu_lost: reason, backend). relaunch: one reload with a new device, a level lower.
// Only no API and a null adapter are 'nogpu': a driver that threw, or never answered by the give-up, has WebGPU.
export const FAIL_KINDS = Object.freeze({
  'no-api':     Object.freeze({ card: 'nogpu', why: 'unsupported', resume: false }),
  'no-adapter': Object.freeze({ card: 'nogpu', why: 'unsupported', resume: false }),
  timeout:      Object.freeze({ card: 'failed', why: 'timeout', resume: false }),   // the gate's give-up (GATE_GIVE_UP_MS)
  error:        Object.freeze({ card: 'failed', why: 'error', resume: false }),     // requestAdapter threw; the device, a pipeline or the boot failed
  chunk:        Object.freeze({ card: 'load', why: 'error', resume: false, reload: true }),   // a code chunk: one cache-busting reload first (why 'reload')
  frame:        Object.freeze({ card: 'failed', why: 'error', resume: true }),      // FRAME_FAIL_LIMIT throwing frames in a row
  lost:         Object.freeze({ card: 'failed', why: null, resume: true, count: 'gpu_lost', relaunch: true }),   // the device lost after the first frame
});

// the boot's stage for load_fail: the load-mark span open when it failed (engine/loadMarks.js)
export const startStage = () => `start:${lmOpen() ?? 'boot'}`;

// load_fail's fields: the stage, why, the error (none for 'unsupported': not a failure of ours), ms, and the probe the gate took
// before anything could throw ({ device, gpu }); backend 'webgpu' once the gate has passed (stages past 'gpu:')
export function failProps({ stage = 'start', why = 'error', err = null, probe = null, ms = 0 } = {}) {
  const p = { stage, why, ms };
  if (!stage.startsWith('gpu:')) p.backend = 'webgpu';
  if (why !== 'unsupported') p.err = errText(err);
  if (probe?.device) p.device = probe.device;
  if (probe?.gpu) p.gpu = probe.gpu;
  return p;
}

const now = () => globalThis.performance?.now?.() ?? 0;
const defaultIo = () => ({ send: track, recover: recoverFromChunkError, relaunch: relaunchLower, gate: showGate, load: showLoadFailed, probe: lmFacts().probe ?? null, ms: now(),
  mark: () => lmPoint('fail'), loading: globalThis.window?.__veliaLoading ?? null });

// io (tests): { send, recover, relaunch, gate, load, probe, ms, mark, loading }; the page's own by default. Never throws.
export function fail({ stage = 'start', kind = 'error', err = null, line = null, save = null, level = null } = {}, io = defaultIo()) {
  const k = FAIL_KINDS[kind] ?? FAIL_KINDS.error;
  const reload = !!k.reload && !!io.recover?.(err);
  const why = reload ? 'reload' : k.why;
  try { if (why) io.send?.('load_fail', failProps({ stage, why, err, probe: io.probe, ms: io.ms })); else if (k.count) io.send?.(k.count, { reason: errText(err), backend: 'webgpu' }); } catch { /* the counts never break the card */ }
  if (reload) return { card: null, why, reload };   // the page is reloading
  try { io.mark?.(); } catch { /* no marks */ }
  if (k.resume) { try { save?.(); } catch { /* no session storage: the reload starts fresh */ } }
  if (k.relaunch && io.relaunch?.(level)) return { card: null, why, reload: true };   // a new device, back at the same pick
  if (k.card === 'load') io.load?.();
  else { io.gate?.(k.card, line ?? String(err?.message ?? err ?? '')); try { io.loading?.dispose?.(); } catch { /* no card */ } }   // the loading card steps aside for the gate page
  return { card: k.card, why, reload };
}

// The voyage's resume (fail's save): Cruise or a race (whole: true) through the mode key ({ mode, hour }); Sail through the pick key,
// with the weather and the wind read at the call (each may throw: null). A reload comes back at the same pick (or mode) and hour.
export function saveResume(storage, { pickKey, enterKey, mode, whole, hour, pick, weather, wind }) {
  if (whole) { storage.setItem(enterKey, JSON.stringify({ mode, hour })); return; }
  if (typeof pick !== 'string') return;
  let w = null, wd = null;
  try { w = weather(); } catch { /* none */ }
  try { wd = wind(); } catch { /* none */ }
  storage.setItem(pickKey, JSON.stringify({ pick, go: null, hour, weather: w, wind: wd, as: null }));
}

// The gate page (#nogpu in v2/index.html): navy, cream, the front door's type, the link to the classic Velia (/classic/: v1, which
// runs on WebGL2), chosen by the visitor (nothing redirects on its own). Never a black screen. 'failed' adds
// Reload (a frame-loop end saved the voyage: the reload comes back at the same pick). `why` is the small print (the diag panel has more).
export const CLASSIC_URL = '/classic/';
export const GATE_TEXT = Object.freeze({
  nogpu: Object.freeze({ head: 'This browser can’t draw the lake', msg: 'Velia draws the lake with WebGPU, the web’s new graphics engine. This browser doesn’t have it yet.' }),
  failed: Object.freeze({ head: 'Velia couldn’t start here', msg: 'Velia could not start its graphics on this device. The classic version may run better.' }),
});
export function showGate(kind, why, env = globalThis) {
  const doc = env.document, el = doc?.getElementById?.('nogpu');
  const card = GATE_TEXT[kind] ? kind : 'nogpu', t = GATE_TEXT[card];
  if (el) {
    el.hidden = false; el.dataset.kind = card;
    const w = el.querySelector('[data-why]'); if (w) w.textContent = String(why ?? '').split('\n')[0].slice(0, 200);
    const h = el.querySelector('[data-head]'); if (h) h.textContent = t.head;
    const m = el.querySelector('[data-msg]'); if (m) m.textContent = t.msg;
    const a = el.querySelector('[data-classic]'); if (a) a.setAttribute('href', CLASSIC_URL);
    const r = el.querySelector('[data-reload]');
    if (r) { r.hidden = card !== 'failed'; r.onclick = () => env.location.reload(); }
  }
  doc?.getElementById?.('veil')?.remove();
  if (doc && card !== 'failed') doc.title = 'Velia · needs a WebGPU browser';
}

// A load that cannot go on (the engine's chunk or the card's UI chunk failed, and the one reload is spent or not a chunk error): the
// page's first paint is already the menu card (tools/loading_shell.py), so it stands on its own (data-load-failed: the film and the bar
// away, its controls dimmed) with one line and a Reload button, never a half-built card. Returns true when it showed it.
export const FAILED_LINE = 'Couldn’t load Velia.';
export function showLoadFailed(env = globalThis) {
  try {
    const doc = env.document, root = doc?.getElementById?.('lk-load');
    if (!root || root.hasAttribute('data-load-failed')) return !!root;
    const p = root.querySelector('p.lk-failed[hidden]') ?? root.querySelector('.lk-status')?.appendChild(doc.createElement('p'));
    if (p) {
      p.className = 'lk-failed'; p.hidden = false; p.setAttribute('role', 'alert'); p.textContent = `${FAILED_LINE} `;
      const b = doc.createElement('button'); b.type = 'button'; b.textContent = 'Reload';
      b.addEventListener('click', () => { try { env.sessionStorage?.removeItem(KEY); } catch { /* no store */ } env.location.reload(); });
      p.appendChild(b);
    }
    root.setAttribute('data-load-failed', '');
    root.removeAttribute('aria-busy');
    return true;
  } catch { return false; }
}
