// A code chunk that failed to load. First the import is tried again in place (importRetry: a dropped request on a phone's line
// costs a short wait, not the whole boot); past that (a deploy switched while the page was open, or a stale cached page names
// a chunk that moved) the page reloads once with a cache-busting query instead of leaving a dead screen. One reload only: a
// sessionStorage flag stops a loop; a blocked store means no reload (the failure then shows as it did before).
import { BOOT_RETRY_MS } from './bootFetch.js';

export const KEY = 'velia.chunkReload';
export const isChunkError = (e) => /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload|Failed to fetch/i.test(String(e?.message ?? e));

// env: { storage, location } (the page's own, or stubs in a test). Returns true when it started a reload.
export function recoverFromChunkError(e, env = globalThis) {
  if (!isChunkError(e)) return false;
  try {
    const s = env.sessionStorage ?? env.storage;
    if (!s || s.getItem(KEY)) return false;
    s.setItem(KEY, String(Date.now()));
    const u = new URL(env.location.href);
    u.searchParams.set('_r', String(Date.now()));
    env.location.replace(u.toString());
    return true;
  } catch { return false; }
}

// a page that booted: forget the flag, so a later deploy can use the one try again
export function chunkRecoverOk(env = globalThis) { try { env.sessionStorage.removeItem(KEY); } catch { /* no store */ } }

// importRetry(load, { base, then, delays, wait, onRetry, fresh }) → load()'s module (then(module)'s value when given); onRetry(n)
// before the n-th retry's wait.
// A dropped line (isChunkError) is tried again after each wait in delays (the boot fetch's: 3 tries over about 6 s); any other
// error is final. A retry asks for the chunk at its own address with ?retry=<n> when base is given (the caller's import.meta.url)
// and load's text names it: a browser may keep a failed address in its module map and fail it again without asking the network,
// and WebKit's error ("Importing a module script failed.") does not name the chunk, so the address is read from load itself
// (the build's import(`./sail-<hash>.js`) inside Vite's preload call, the dev server's import("/ui/sail.js")).
const SPEC = /\bimport\(\s*[`'"]([^`'"]+\.js)[`'"]\s*\)/;
export const chunkUrl = (load, base) => { const m = base ? SPEC.exec(String(load)) : null; return m ? new URL(m[1], base) : null; };
export async function importRetry(load, { base = null, then = (m) => m, delays = BOOT_RETRY_MS, wait = (ms) => new Promise((r) => setTimeout(r, ms)), onRetry = null,
  fresh = (u) => import(/* @vite-ignore */ u) } = {}) {
  const url = chunkUrl(load, base), at = (n) => { const u = new URL(url); u.searchParams.set('retry', String(n)); return u.href; };
  let mod = null;   // once the module is in, a retry runs only then() again (the air pack's models), never a second copy of the module
  for (let n = 0; ; n++) {
    try {
      mod ??= await (n && url ? fresh(at(n)) : load());
      return await then(mod);
    } catch (e) {
      if (!isChunkError(e) || n >= delays.length) throw e;
      onRetry?.(n + 1);
      await wait(delays[n]);
    }
  }
}
