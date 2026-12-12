// A boot fetch that rides out a short network drop: the files the first frame cannot start without (the terrain's manifests,
// the terrain worker's grids) are tried again after a short wait when the browser says "Failed to fetch", the server answers 5xx
// or a try's response has not started in BOOT_TRY_MS (the body's read has no limit: a big grid on a slow link is not cut off).
// Any other status (a 404, a 403) is final at once: no retry can make a missing file appear. The last error says how many
// retries it took, so load_fail's `err` carries the count (src/metrics.js errText).
//   const text = await bootFetch(url, (r) => r.text(), { label: 'terrain manifest tahoe.json', onSlow })
//     read(response) → the value; it runs inside the try (a body cut off mid-read is a network error too, tried again)
//     onSlow(on): true once the retries have run BOOT_SLOW_MS since the first failure (the loading caption's quiet line), false
//     when that fetch settles after it. Never called for a fetch that succeeds first time or fails fast.
//   fetchManifests(files, base, { tell, ...bootFetch's options }) → [[json, its length] per file]: the terrain's manifests (main.js);
//     tell('netWait', { on }) (the loading caption's) is on while any of them retries past BOOT_SLOW_MS
// Plain JS, no DOM: the page and the workers.
export const BOOT_RETRY_MS = Object.freeze([500, 1500, 4000]);   // the waits before each retry: 3 retries, about 6 s in all
const BOOT_TRY_MS = 15000;   // a try whose response has not started by then is given up and tried again (4 tries stay inside the 90 s load timeout)
const BOOT_SLOW_MS = 3000;   // retrying this long since the first failure: the caption says so

class HttpStatusError extends Error {
  constructor(label, status) { super(`${label}: ${status}`); this.status = status; }
}

// a failure worth another try: the network's TypeError, a 5xx, a try that timed out
const transient = (e) => e?.name === 'TypeError' || e?.name === 'TimeoutError' || (e instanceof HttpStatusError && e.status >= 500);

export async function bootFetch(url, read, { label = String(url), fetchFn = globalThis.fetch, delays = BOOT_RETRY_MS, tryMs = BOOT_TRY_MS, slowMs = BOOT_SLOW_MS,
  onSlow = null, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let slowT = null, slow = false;
  const once = async () => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), tryMs);
    try {
      const r = await fetchFn(url, { signal: ac.signal });
      clearTimeout(t);
      if (!r.ok) throw new HttpStatusError(label, r.status);
      return await read(r);
    } catch (e) {
      if (ac.signal.aborted) { const te = new Error(`${label}: no answer in ${Math.round(tryMs / 1000)} s`); te.name = 'TimeoutError'; throw te; }
      throw e;
    } finally { clearTimeout(t); }
  };
  try {
    for (let n = 0; ; n++) {
      try { return await once(); } catch (e) {
        if (!transient(e) || n >= delays.length) {
          if (n === 0) throw e;
          const out = new Error(`${e instanceof HttpStatusError || e.name === 'TimeoutError' ? e.message : `${label}: ${e.message}`} (${n} retries)`);
          out.name = e.name;
          throw out;
        }
        if (n === 0 && onSlow) slowT = setTimeout(() => { slow = true; onSlow(true); }, slowMs);
        await wait(delays[n]);
      }
    }
  } finally {
    clearTimeout(slowT);
    if (slow) onSlow(false);
  }
}

export function fetchManifests(files, base, { tell = () => {}, ...opts } = {}) {
  let slow = 0;
  const onSlow = (on) => { slow += on ? 1 : -1; tell('netWait', { on: slow > 0 }); };
  return Promise.all(files.map(async (f) => {
    const t = await bootFetch(new URL(f, base), (r) => r.text(), { ...opts, label: `terrain manifest ${f}`, onSlow });
    return [JSON.parse(t), t.length];
  }));
}
