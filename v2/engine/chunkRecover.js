// A failed fetch of a code chunk (a deploy switched while the page was open, or a stale cached page names a chunk that moved)
// reloads the page once with a cache-busting query instead of leaving a dead screen. One try only: a sessionStorage flag
// stops a loop; a blocked store means no reload (the failure then shows as it did before).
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

export function watchPreloadErrors(env = globalThis) {   // Vite fires this when a chunk's preload fails
  env.addEventListener?.('vite:preloadError', (ev) => { if (recoverFromChunkError(ev.payload ?? ev)) ev.preventDefault?.(); });
}
