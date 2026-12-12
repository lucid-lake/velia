// The load's device quirks, each from this GPU's own measurements, never from the browser's name (src/core/profile.js setQuirk; the
// policies that read them are in src/core/features.js):
//   slow-compiler     the last load's first-frame pipelines took over RETRY_SLOW_MS (iPhone WebKit compiles one at a time): PIPE_STORE
//   msaa-per-sample   4x MSAA shades every sample here (engine/msaaProbe.js: the stored verdict, else probed now) → sceneMsaa
//   held-compiler     this load's pipeline compiles hold the page's thread (WebKit with a cold shader cache: a batch of four froze
//                     every frame for 1 to 4 s), seen in its frames (createHeldWatch) → compileCover
//   const q = await loadQuirks({ profile, storage, key, device, ask });   q.lastBuildMs, q.msaa ({ ratio, ms1, ms4 } | null), q.fresh
//   writeLastBuild(storage, key, ms, n)   after the first frame's build
//   const w = createHeldWatch({ building: () => …, onHeld: (ms) => … });   w.tick(now, visible) once a frame; w.seen
//   coverGroups(tier, { order, view, extra })   the deferred groups the home card waits for (compileCover's tier)
//   coverCount(reg, groups, has)   those groups' pipelines built now of all: the card's shader count ({ done, total, unit })
import { RETRY_SLOW_MS } from './quality.js';
import { probeMsaa, perSample, readProbe, writeProbe } from './msaaProbe.js';
import { lmFact } from './loadMarks.js';

export const PIPE_STORE = 'velia.v2.pipes';
export const HELD_MS = 600;   // a frame interval this long while pipelines compile: the compiles hold the page's thread
export const HELD_CARD_MS = 120000;   // a held-compiler load's card ceiling (main.js): the whole build under the card

export function readLastBuild(storage, key) {
  try { const o = JSON.parse(storage?.getItem?.(PIPE_STORE) ?? 'null'); return o?.gpu === key && Number.isFinite(o.ms) ? o.ms : null; } catch { return null; }
}
export function writeLastBuild(storage, key, ms, n) {
  try { storage?.setItem?.(PIPE_STORE, JSON.stringify({ gpu: key, ms: Math.round(ms), n })); } catch { /* storage blocked */ }
}

// ask: probe the MSAA cost on this load (not in a capture, not on a phone, which starts at 1x, not with the URL's ?msaa=).
// fresh: the verdict was measured now (a level stored before it was settled without it)
export async function loadQuirks({ profile, storage, key, device, ask = true, probe = probeMsaa, nowMs = Date.now() }) {
  const lastBuildMs = readLastBuild(storage, key);
  profile.setQuirk('slow-compiler', lastBuildMs > RETRY_SLOW_MS);
  let msaa = ask ? readProbe(storage, key, nowMs) : null, fresh = false;
  if (ask && !msaa) { msaa = await probe(device); fresh = !!msaa; writeProbe(storage, key, msaa, nowMs); }
  profile.setQuirk('msaa-per-sample', perSample(msaa));
  if (msaa) lmFact('msaaProbe', { ...msaa, fresh, perSample: perSample(msaa) });   // the load report's line
  return { lastBuildMs, msaa, fresh };
}

// building(): the deferred pipelines are still compiling. A frame interval over heldMs then, with the page visible at both ends of
// it (a hidden tab's frames stop), is the compiles holding the page's thread: onHeld(ms) once
export function createHeldWatch({ building, onHeld, heldMs = HELD_MS }) {
  let last = null, seen = false;
  return {
    get seen() { return seen; },
    tick(now, visible = true) {
      if (!seen && visible && last?.visible && now - last.t > heldMs && building()) { seen = true; onHeld(now - last.t); }
      last = { t: now, visible };
    },
  };
}

// the deferred groups the home card waits for: 'card' (held-compiler) the whole build order and the groups built under the card
// beside it (extra: the glider's), 'view' the first view's groups. The card's need and its shader count read this one list
export function coverGroups(tier, { order = [], view = [], extra = [] } = {}) {
  return tier === 'card' ? [...new Set([...order, ...extra])] : [...view];
}

// the pipelines of 'core' and those groups built now, of all declared. A group with no pipeline declared yet (the glider's before
// its chunk lands) and not ready (has(g)) counts as one pipeline not built, so the count never reads done while the wait is not
export function coverCount(reg, groups, has = () => false) {
  const gs = new Set(['core', ...groups]), seen = new Set();
  let done = 0, total = 0;
  for (const n of reg.names()) { const g = reg.groupOf(n); if (!gs.has(g)) continue; seen.add(g); total++; if (reg.has(n)) done++; }
  for (const g of groups) if (!seen.has(g) && !has(g)) total++;
  return { done, total, unit: 'compiled' };
}

