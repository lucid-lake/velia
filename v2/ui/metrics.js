// v2's play counts: v1's own src/metrics.js (the same events, fields, endpoint /api/e and rules: nothing from a headless page,
// an automated browser, Do Not Track, Global Privacy Control, ?notrack, ?metrics=0 or a local host), so the owner's Velia
// numbers keep counting once v2 is the main page. No new event, no new field, no key. v1's DOM modules that v2 runs already
// call track() (home.js set_sail and support_click, viewSwitch.js music_next); they were no-ops until startMetrics() ran.
// v2's own engagement events (2026-11-19, v2/ui/engagement.js): sailed_2min and race_finished, the funnel's last two steps.
// goal_reached (firstSailGuide.js) never fires on v2: v2 sets no island goal (2026-11-16); the event stays in the schema
// (src/metrics.js, functions/api/e.js, tools/velia_report.py's funnel) because v1 at /classic/ still sends it. Here: the mapping from v2's facts to v1's coarse labels.
//   startPageMetrics()                       v2/start.js, first thing (js_error, session_end come with it)
//   track(name, props)                       v1's
//   sessionProps({ mode, signals, level, firstVisit, lang, display })   → session_start's fields (display: displayOf())
export { startMetrics as startPageMetrics, track, gpuClass, errText } from '../../src/metrics.js';
import { gpuClass, errText } from '../../src/metrics.js';
import { formOf } from '../../src/core/profile.js';
import { track } from '../../src/metrics.js';
import { lmOpen, lmFacts } from '../engine/loadMarks.js';

// v2's quality level → v1's tier labels (the server's enum: auto | high | balanced | low)
export const tierOf = (level) => (level == null ? 'auto' : level <= 0 ? 'high' : level === 1 ? 'balanced' : 'low');
// engine/quality.js readSignals' phone / tablet → v1's device labels (phone | tablet | desktop)
export const deviceOf = (s = {}) => (s.phone ? 'phone' : s.tablet ? 'tablet' : 'desktop');
// the device profile's form rule (src/core/profile.js formOf) from loose facts (the page itself reads profile.get().form)
export function guessDevice({ ua = '', touch = 0, coarse = false, w = 1280, h = 720, platform = '' } = {}) {
  return formOf({ ua, platform, touchPoints: touch, coarse, screenW: w, screenH: h });
}
// how the page was opened (session_start's display): a Home Screen launch in full screen or standalone (iOS:
// navigator.standalone), else a browser tab
export function displayOf({ win = globalThis } = {}) {
  const mm = (q) => { try { return !!win.matchMedia?.(q)?.matches; } catch { return false; } };
  if (mm('(display-mode: fullscreen)')) return 'fullscreen';
  if (mm('(display-mode: standalone)') || win.navigator?.standalone === true) return 'standalone';
  return 'browser';
}
export function sessionProps({ mode = 'sail', signals = {}, level = null, firstVisit = false, lang = 'en', display = 'browser' } = {}) {
  return { mode, device: deviceOf(signals), backend: 'webgpu', tier: tierOf(level), first_visit: !!firstVisit, lang, display,
    gpu: gpuClass({ vendor: signals.vendor ?? '', renderer: `${signals.architecture ?? ''} ${signals.description ?? ''}`, fallback: !!signals.fallback }) };
}

// --- load_fail (fix/load-fail): what failed, where, on what, taken before anything that can throw ---------------------------
// the GPU's coarse class from the gate's adapter (start.js reads it the moment the adapter answers, before main.js is fetched,
// so a boot that throws later still says which GPU it ran on). adapter.info is a plain attribute (Chrome 127+, Safari 26,
// Firefox 141); an older browser without it gives ''.
export function adapterGpu(adapter) {
  try {
    const info = adapter?.info ?? {};
    return gpuClass({ vendor: info.vendor ?? '', renderer: `${info.architecture ?? ''} ${info.description ?? ''}`, fallback: !!(adapter?.isFallbackAdapter ?? info.isFallbackAdapter) });
  } catch { return ''; }
}
// the gate's verdict as load_fail's why: a browser with no WebGPU API or no adapter is 'unsupported' (it gets the friendly card and
// the classic link: not a failure of ours); a driver that never answered is 'timeout'; requestAdapter throwing is a real 'error'
export const gateWhy = (kind) => (kind === 'no-api' || kind === 'no-adapter' ? 'unsupported' : kind === 'timeout' ? 'timeout' : 'error');
export function gateFailProps(r = {}, { device = '', ms = 0 } = {}) {
  const why = gateWhy(r.kind);
  const p = { stage: `gpu:${r.kind ?? 'error'}`, why, ms, device };
  if (why !== 'unsupported') p.err = errText(r.why ?? '');
  return p;
}
// a load that failed after the gate passed: the stage it was in, the error, and the probe the gate took ({ device, gpu })
export function bootFailProps({ stage = 'start', err = null, probe = null, why = 'error', ms = 0 } = {}) {
  const p = { stage, why, backend: 'webgpu', ms, err: errText(err) };
  if (probe?.device) p.device = probe.device;
  if (probe?.gpu) p.gpu = probe.gpu;
  return p;
}
// main.js: a start that failed after the gate passed, counted with the stage the boot was in (the open load-mark span), the error and
// the gate's probe (lmFact 'probe', start.js). Never throws: the counts never break the card.
export function trackStartFail(err, { send = track } = {}) {
  try { return send('load_fail', bootFailProps({ stage: `start:${lmOpen() ?? 'boot'}`, err, probe: lmFacts().probe, ms: globalThis.performance?.now?.() ?? 0 })); } catch { return false; }
}
