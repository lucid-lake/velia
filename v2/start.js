// The launch gate: the page's second module, after v1's loading screen (ui/loading.js). It checks WebGPU (the
// API, then a real adapter: engine/gpuCheck.js; a slow driver gets the "starting graphics" line and more time, never the no-WebGPU
// card) before main.js, the engine, is fetched; a browser that cannot
// draw v2 gets the gate page (#nogpu: the front door's look, the browsers that work, the link to the classic Velia) and
// downloads no engine and no asset. The visitor chooses the classic page; nothing redirects (BACKLOG-v2: no automatic
// fallback to v1). On a pass the adapter goes to main.js (engine/device.js reads globalThis.__veliaGate once).
import { checkGpu } from './engine/gpuCheck.js';
import { fail } from './engine/bootFail.js';
import { startPageMetrics, adapterGpu } from './ui/metrics.js';
import { profile } from '../src/core/profile.js';
import { feature } from '../src/core/features.js';
import { chunkRecoverOk, watchPreloadErrors } from './engine/chunkRecover.js';
import { openAudioDoor } from './engine/audioDoor.js';
import { lmStart, lmEnd, lmFact } from './engine/loadMarks.js';   // the load report's marks (ui/loadReportDoor.js)   // v1's play counts (src/metrics.js), the same events

profile.install();   // the device profile (src/core/profile.js): data-input, data-form, data-screen, data-quirks on <html> before the engine loads
{ const t = feature('audioDoor').tier; openAudioDoor({ live: t !== 'off', session: t === 'playback' }); }   // the sound's front door: a key or tap during the load starts the sound (engine/audioDoor.js)
startPageMetrics();   // js_error and session_end from here; nothing on a headless, automated or local page (v1's rules)

// ?webgpu=0 (a V2_ROWS row): the page as a browser without WebGPU sees it, for a live check on any browser
lmStart('gate');
const onSlow = () => window.__veliaLoading?.tell?.('gpuWait', { on: true });   // the caption's "starting graphics" line (ui/loadLines.js)
const r = await checkGpu({ nav: new URLSearchParams(location.search).get('webgpu') === '0' ? {} : navigator, onSlow });
lmEnd('gate'); lmFact('gate', { ok: !!r.ok, kind: r.kind ?? '', why: r.ok ? '' : String(r.why ?? '').slice(0, 120) });
// the probe for load_fail, taken now (the device form and the adapter's GPU class), before main.js or anything else can throw
const probe = { device: profile.get().form, gpu: r.ok ? adapterGpu(r.adapter) : '' };
lmFact('probe', probe);   // engine/bootFail.js fail reads it (engine/loadMarks.js lmFacts)
if (r.ok) {
  globalThis.__veliaGate = { adapter: r.adapter, kind: r.kind, gpu: probe.gpu };
  window.__veliaLoading?.bar?.mark('gate');   // the voyage bar's milestone (ui/loadBar.js): the engine's chunk is on its way
  lmStart('main');   // the engine's chunk fetched and run (main.js ends it at its first line)
  watchPreloadErrors();
  try { await import('./main.js'); chunkRecoverOk(); }
  catch (e) {   // a chunk that failed to load: one reload with a cache-busting query; past that try (or a broken module), the card with its Reload line (engine/bootFail.js)
    if (!fail({ stage: 'main', kind: 'chunk', err: e }).reload) throw e;
  }
} else {
  globalThis.__veliaGate = { adapter: null, kind: r.kind, why: r.why };   // tests and the diag read why the gate shut
  fail({ stage: `gpu:${r.kind}`, kind: r.kind, err: r.why });   // no API or no adapter: the no-WebGPU card, counted 'unsupported'; a throw or the give-up: the failed card
}
