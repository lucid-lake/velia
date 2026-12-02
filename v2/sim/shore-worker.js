// The shore grids' worker (v2/sim/lake.js): inflate + unpredict one of v1's -d.lsh grids off the main thread (the bay's
// 1.26 M texels take a few ms), the codes back transferred.
//   post { id, bytes (Uint8Array, transferred), w, h } → { id, codes (Uint16Array) } | { id, error }
import { decodeGrid16 } from '../terrain/decode.js';   // a .lsz or a .lsh

self.onmessage = async (e) => {
  const { id, bytes, w, h } = e.data;
  try {
    const codes = await decodeGrid16(bytes, w, h);
    self.postMessage({ id, codes }, [codes.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
