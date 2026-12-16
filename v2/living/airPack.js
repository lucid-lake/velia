// The air pack: everything air mode needs and Sail never fetches (the glider's chunk, living/gliderPlay.js, and the files it imports:
// the flight, the camera, the wing's drawing, the launch sites' cover table; and the sailplane's model, render/sailplaneMesh.js). Fetched on the first glider pick, behind the loading
// screen (ui/airLoading.js), and cached by the browser after; a phone never fetches it (src/core/features.js playGlider).
//   AIR_PACK                    the contract: its size (the target and the ceiling, bytes) and its load time on a 50 Mbit/s line
//   loadAirPack({ importer, delays, wait, state }) → the chunk's module, its models loaded: the import tried again after a short wait when the
//                               network dropped it (the boot fetch's waits, engine/bootFetch.js BOOT_RETRY_MS); any other error is final.
//                               state (PACK by default): { retrying, retries } while it runs
//   airStage(s) → { f, next, line }   the loading screen's share of the bar and its caption for a stage of the load
//   groupBuilt(reg, group) → { done, total }   a pipeline group's compiles so far (the screen's count)
import { BOOT_RETRY_MS } from '../engine/bootFetch.js';
import { isChunkError } from '../engine/chunkRecover.js';

export const AIR_PACK = Object.freeze({ targetBytes: 12e6, ceilingBytes: 25e6, lineMbps: 50, firstS: 6, cachedS: 2 });

// the page's own pack load: retrying (a retry's wait is running) and retries (how many so far), read by the loading screen
export const PACK = { retrying: false, retries: 0 };
export async function loadAirPack({ importer = () => import('./gliderPlay.js').then((m) => m.loadSailplane().then(() => m)), delays = BOOT_RETRY_MS, wait = (ms) => new Promise((r) => setTimeout(r, ms)), state = PACK } = {}) {
  try {
    for (let n = 0; ; n++) {
      try { return await importer(); } catch (e) {
        if (!isChunkError(e) || n >= delays.length) throw e;
        state.retrying = true; state.retries++;
        await wait(delays[n]);
      }
    }
  } finally { state.retrying = false; }
}

// the load's stages in order, each with its share of the bar (f: where the line stands as it starts, next: where it stands as it
// ends) and the caption's words; the compile's share moves with its count
const STAGES = Object.freeze({
  fetch: Object.freeze({ f: 0, next: 0.35, line: 'Rigging the glider' }),
  build: Object.freeze({ f: 0.35, next: 0.8, line: 'Tuning the wing' }),
  trees: Object.freeze({ f: 0.8, next: 0.9, line: 'Reading the treetops' }),
  launch: Object.freeze({ f: 0.9, next: 1, line: 'Finding the lift' }),
});
// s: { stage, done, total, retry }: the compile's count moves the line inside its share; a retry says so in the caption
export function airStage(s) {
  const st = STAGES[s?.stage] ?? STAGES.fetch;
  let f = st.f, line = st.line;
  if (s?.stage === 'build' && s.total > 0) {
    const k = Math.min(1, Math.max(0, s.done / s.total));
    f = st.f + (st.next - st.f) * k;
    line = `${st.line} · ${s.done}/${s.total}`;
  }
  if (s?.retry) line = 'The line dropped. Trying again';
  return { f, next: st.next, line };
}

export function groupBuilt(reg, group) {
  let done = 0, total = 0;
  for (const n of reg.names()) if (reg.groupOf(n) === group) { total++; if (reg.has(n)) done++; }
  return { done, total };
}
