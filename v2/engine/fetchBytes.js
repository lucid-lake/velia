// A response's body read with a running byte count (the loading caption's live "0.6/1.2 MB" for the first view's big files).
// The total is the Content-Length only when the body is not re-encoded on the wire (no Content-Encoding: the browser then
// counts the decoded bytes, which the header does not describe); otherwise null, and the count says only what arrived.
//   const bytes = await readBytes(response, (got, total) => …, { everyMs: 100 })   → Uint8Array
// Pure on its inputs (a Response-like object: headers.get, body.getReader or arrayBuffer); works in a worker too.
export function bodyTotal(r) {
  const enc = r?.headers?.get?.('content-encoding');
  const len = Number(r?.headers?.get?.('content-length'));
  return !enc && len > 0 ? len : null;
}

export async function readBytes(r, onBytes = null, { everyMs = 100, now = () => performance.now() } = {}) {
  const total = bodyTotal(r);
  if (!onBytes || !r.body?.getReader) { const b = new Uint8Array(await r.arrayBuffer()); onBytes?.(b.length, total); return b; }
  const reader = r.body.getReader();
  const parts = [];
  let got = 0, last = -Infinity;
  onBytes(0, total);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    const t = now();
    if (t - last >= everyMs) { last = t; onBytes(got, total); }
  }
  onBytes(got, total);
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(got);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
