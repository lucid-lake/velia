// The packed terrain grids (.lsz): the same codes as a .lsh (v2/terrain/decode.js), lossless, about a third smaller.
// A .lsh is gzip over the 2-D predicted grid; gzip sees bytes, not the residuals' sizes. Here the same predictor's
// residuals go through an adaptive binary range coder (the LZMA coder's arithmetic: 11-bit probabilities, shift 5), each
// residual's bits in a context picked from the sizes of the residuals already decoded round it (a rough slope gives
// big residuals, a flat lake bed small ones). Cover grids (NLCD class ids) code "same as the left / the upper
// neighbour" first, a class id only when neither. The build writes them from the .lsh files (v2/vite.config.js);
// the terrain worker reads either (v2/terrain/worker.js: the first four bytes say which).
//   file: 'LSZ1', u8 kind (1 heights uint16, 2 cover uint8), u8 0, u16 0, u32 w, u32 h (little-endian), the coder's bytes
// Plain JS, no DOM: the worker, the build and node tests use it.

export const MAGIC = 0x315a534c;   // 'LSZ1' read little-endian
export const KIND_H = 1, KIND_C = 2;
export const isPacked = (b) => b.length >= 16 && b[0] === 0x4c && b[1] === 0x53 && b[2] === 0x5a && b[3] === 0x31;

const NC = 24;                     // height contexts (the neighbours' residual sizes, two steps an octave)
const P0 = 1024, BITS = 11, MOVE = 5, TOP = 1 << 24;

// the context of a height residual: s = |left| + |up| + (|up-left| + |up-right|) / 2, about 2·log2(s + 1), capped
function hctx(s) {
  if (s === 0) return 0;
  const b = 32 - Math.clz32(s);
  const c = 2 * b - 1 + (b >= 2 ? (s >>> (b - 2)) & 1 : 0);
  return c < NC ? c : NC - 1;
}

function hModel() {
  return { zero: new Uint16Array(NC * 3).fill(P0), sign: new Uint16Array(NC * 3).fill(P0), exp: new Uint16Array(NC * 16).fill(P0),
    m1: new Uint16Array(NC * 16).fill(P0), m2: new Uint16Array(16 * 2).fill(P0), mr: new Uint16Array(16 * 16).fill(P0) };
}
function cModel() {
  return { eqL: new Uint16Array(16).fill(P0), eqU: new Uint16Array(16).fill(P0), lit: new Uint16Array(256 * 256).fill(P0) };
}

class Enc {
  constructor(n) { this.buf = new Uint8Array(Math.max(1024, n)); this.n = 0; this.low = 0; this.range = 0xffffffff; this.cache = 0; this.cs = 1; }
  put(b) { if (this.n === this.buf.length) { const nb = new Uint8Array(this.buf.length * 2); nb.set(this.buf); this.buf = nb; } this.buf[this.n++] = b; }
  shift() {
    if (this.low < 0xff000000 || this.low > 0xffffffff) {
      const carry = this.low > 0xffffffff ? 1 : 0;
      let t = this.cache;
      do { this.put((t + carry) & 0xff); t = 0xff; } while (--this.cs !== 0);
      this.cache = Math.floor(this.low / TOP) & 0xff;
    }
    this.cs++;
    this.low = (this.low % TOP) * 256;
  }
  bit(P, i, b) {
    const p = P[i], bound = (this.range >>> BITS) * p;
    if (b) { this.low += bound; this.range = (this.range - bound) >>> 0; P[i] = p - (p >>> MOVE); }
    else { this.range = bound >>> 0; P[i] = p + (((1 << BITS) - p) >>> MOVE); }
    while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.shift(); }
  }
  end() { for (let k = 0; k < 5; k++) this.shift(); return this.buf.subarray(0, this.n); }
}

class Dec {
  constructor(b, o) { this.b = b; this.o = o + 1; this.range = 0xffffffff; this.code = 0; for (let k = 0; k < 4; k++) this.code = ((this.code << 8) | this.next()) >>> 0; }
  next() { return this.o < this.b.length ? this.b[this.o++] : 0; }
  bit(P, i) {
    const p = P[i], bound = (this.range >>> BITS) * p;
    let b;
    if (this.code < bound) { this.range = bound; P[i] = p + (((1 << BITS) - p) >>> MOVE); b = 0; }
    else { this.code -= bound; this.range -= bound; P[i] = p - (p >>> MOVE); b = 1; }
    while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.code = ((this.code * 256) | this.next()) >>> 0; }
    return b;
  }
}

// one residual (signed, −32768..32767) under context c and the left residual's sign class sc (0 −, 1 zero, 2 +)
function encRes(e, M, c, sc, r) {
  const k = c * 3 + sc;
  if (r === 0) { e.bit(M.zero, k, 0); return; }
  e.bit(M.zero, k, 1);
  e.bit(M.sign, k, r < 0 ? 1 : 0);
  const m = r < 0 ? -r : r, x = 31 - Math.clz32(m);
  for (let j = 0; j < 15; j++) { const more = x > j ? 1 : 0; e.bit(M.exp, c * 16 + j, more); if (!more) break; }
  if (x >= 1) {
    const b1 = (m >>> (x - 1)) & 1;
    e.bit(M.m1, c * 16 + x, b1);
    if (x >= 2) {
      e.bit(M.m2, x * 2 + b1, (m >>> (x - 2)) & 1);
      for (let j = x - 3; j >= 0; j--) e.bit(M.mr, x * 16 + j, (m >>> j) & 1);
    }
  }
}
function decRes(d, M, c, sc) {
  const k = c * 3 + sc;
  if (!d.bit(M.zero, k)) return 0;
  const neg = d.bit(M.sign, k);
  let x = 0;
  while (x < 15 && d.bit(M.exp, c * 16 + x)) x++;
  let m = 1;
  if (x >= 1) {
    const b1 = d.bit(M.m1, c * 16 + x);
    m = 2 | b1;
    if (x >= 2) {
      m = (m << 1) | d.bit(M.m2, x * 2 + b1);
      for (let j = x - 3; j >= 0; j--) m = (m << 1) | d.bit(M.mr, x * 16 + j);
    }
  }
  return neg ? -m : m;
}

// the prediction (decode.js unpredict's): left + up − up-left inside, up on the first column, left on the first row
const predict = (q, k, i, j, w) => (j && i ? q[k - 1] + q[k - w] - q[k - w - 1] : j ? q[k - w] : i ? q[k - 1] : 0);

function header(kind, w, h) {
  const b = new Uint8Array(16), dv = new DataView(b.buffer);
  dv.setUint32(0, MAGIC, true); b[4] = kind; dv.setUint32(8, w, true); dv.setUint32(12, h, true);
  return b;
}

// a uint16 height grid (row-major, w × h) → .lsz bytes
export function packHeights(q, w, h) {
  const e = new Enc(w * h), M = hModel();
  let prev = new Int32Array(w), cur = new Int32Array(w), psg = new Int8Array(w);   // |residual| of the row above / this row
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      let r = (q[k] - predict(q, k, i, j, w)) & 0xffff;
      if (r >= 32768) r -= 65536;
      const a = i ? cur[i - 1] : 0, s = a + prev[i] + ((i ? prev[i - 1] : 0) + (i + 1 < w ? prev[i + 1] : 0) >> 1);
      encRes(e, M, hctx(s), i ? psg[i - 1] : 1, r);
      cur[i] = r < 0 ? -r : r; psg[i] = r < 0 ? 0 : r ? 2 : 1;
    }
    const t = prev; prev = cur; cur = t;
  }
  return concat(header(KIND_H, w, h), e.end());
}

// the cover grid's neighbours' agreement: four bits
const cctx = (L, U, UL, UR) => (L === U ? 1 : 0) | (L === UL ? 2 : 0) | (U === UR ? 4 : 0) | (U === UL ? 8 : 0);

// a uint8 class grid → .lsz bytes
export function packCover(c, w, h) {
  const e = new Enc(w * h >> 2), M = cModel();
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      const U = j ? c[k - w] : i ? c[k - 1] : 0, L = i ? c[k - 1] : U;
      const UL = j && i ? c[k - w - 1] : U, UR = j && i + 1 < w ? c[k - w + 1] : U;
      const x = cctx(L, U, UL, UR), v = c[k];
      e.bit(M.eqL, x, v === L ? 0 : 1);
      if (v === L) continue;
      if (U !== L) { e.bit(M.eqU, x, v === U ? 0 : 1); if (v === U) continue; }
      for (let b = 7, node = 1; b >= 0; b--) { const bit = (v >>> b) & 1; e.bit(M.lit, L * 256 + node, bit); node = (node << 1) | bit; }
    }
  }
  return concat(header(KIND_C, w, h), e.end());
}

// .lsz bytes → { kind, w, h, codes } (Uint16Array heights, Uint8Array cover)
export function unpack(b) {
  if (!isPacked(b)) throw new Error('terrain: not a .lsz');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const kind = b[4], w = dv.getUint32(8, true), h = dv.getUint32(12, true);
  const d = new Dec(b, 16);
  if (kind === KIND_H) {
    const q = new Uint16Array(w * h), M = hModel();
    let prev = new Int32Array(w), cur = new Int32Array(w), psg = new Int8Array(w);
    for (let j = 0, k = 0; j < h; j++) {
      for (let i = 0; i < w; i++, k++) {
        const a = i ? cur[i - 1] : 0, s = a + prev[i] + ((i ? prev[i - 1] : 0) + (i + 1 < w ? prev[i + 1] : 0) >> 1);
        const r = decRes(d, M, hctx(s), i ? psg[i - 1] : 1);
        q[k] = (predict(q, k, i, j, w) + r) & 0xffff;
        cur[i] = r < 0 ? -r : r; psg[i] = r < 0 ? 0 : r ? 2 : 1;
      }
      const t = prev; prev = cur; cur = t;
    }
    return { kind, w, h, codes: q };
  }
  if (kind === KIND_C) {
    const c = new Uint8Array(w * h), M = cModel();
    for (let j = 0, k = 0; j < h; j++) {
      for (let i = 0; i < w; i++, k++) {
        const U = j ? c[k - w] : i ? c[k - 1] : 0, L = i ? c[k - 1] : U;
        const UL = j && i ? c[k - w - 1] : U, UR = j && i + 1 < w ? c[k - w + 1] : U;
        const x = cctx(L, U, UL, UR);
        if (!d.bit(M.eqL, x)) { c[k] = L; continue; }
        if (U !== L && !d.bit(M.eqU, x)) { c[k] = U; continue; }
        let node = 1;
        for (let b = 0; b < 8; b++) node = (node << 1) | d.bit(M.lit, L * 256 + node);
        c[k] = node & 0xff;
      }
    }
    return { kind, w, h, codes: c };
  }
  throw new Error(`terrain: .lsz kind ${kind}`);
}

function concat(a, b) { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }
