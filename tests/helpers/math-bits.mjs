// Which bits a golden can hold this runtime to. V8's Math functions are not bit-identical across builds: on Node 26,
// macOS arm64 and Linux x64 give different last bits for sin, cos, tan, exp, atan2, sinh … (Linux arm64 differs from the
// Mac in pow alone), and arm64 Node 24 and 26 differ in tan, atan and log. Plain + − × ÷ and sqrt are IEEE and agree.
// The goldens kept as hashes of exact doubles (tests/fixtures/sim-*.json, sim-snapshots.json, wind-modifiers.json, B3's
// FNV hash) were recorded on a Mac. On a runtime whose Math functions give that Mac's bits (RECORDED below) they compare
// bit for bit. On any other runtime they compare the numbers within NEAR_REL of each (tools/near.mjs), and the test says
// so in a diagnostic: measured on Linux x64 Node 26, the 120 s Sail, Cruise and Regatta runs sit within 1.4e-14 of the
// Mac's, so 1e-8 leaves six orders of margin, while a real change (a rule, a constant, a step) moves them by far more.
//   node tests/helpers/math-bits.mjs --print   → this runtime's bits (paste into RECORDED after re-recording the goldens)
import { pathToFileURL } from 'node:url';

export const NEAR_REL = 1e-8;

const FNS = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'exp', 'expm1',
  'log', 'log1p', 'log2', 'log10', 'cbrt', 'sqrt', 'hypot', 'atan2', 'pow'];

// FNV-1a of each function's float64 bits over a fixed sweep of in-domain arguments (no NaN: its sign bit varies by CPU)
export function mathBits() {
  const f64 = new Float64Array(1), u8 = new Uint8Array(f64.buffer);
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0) >>> 0) / 4294967296;
  const xs = Array.from({ length: 20000 }, (_, i) => (rnd() - 0.5) * [2, 20, 2000][i % 3]);
  const arg = {
    asin: (x) => x % 1, acos: (x) => x % 1, atanh: (x) => x % 1, acosh: (x) => Math.abs(x) + 1,
    log: Math.abs, log1p: Math.abs, log2: Math.abs, log10: Math.abs, sqrt: Math.abs, exp: (x) => x % 700, expm1: (x) => x % 700,
    sinh: (x) => x % 700, cosh: (x) => x % 700,
  };
  const two = { hypot: (a, b) => Math.hypot(a, b), atan2: (a, b) => Math.atan2(a, b), pow: (a, b) => Math.pow(Math.abs(a), b % 5) };
  const out = {};
  for (const fn of FNS) {
    let h = 0x811c9dc5;
    for (let i = 0; i < xs.length; i++) {
      f64[0] = two[fn] ? two[fn](xs[i], xs[(i + 1) % xs.length]) : Math[fn]((arg[fn] ?? ((x) => x))(xs[i]));
      for (let k = 0; k < 8; k++) { h ^= u8[k]; h = Math.imul(h, 0x01000193) >>> 0; }
    }
    out[fn] = h.toString(16).padStart(8, '0');
  }
  return out;
}

// the recording Mac's bits (darwin arm64, Node 26.12.0), on which every bit-for-bit golden in tests/ passes
export const RECORDED = {
  sin: '4969ab27', cos: 'cf6679de', tan: '7974a66c', asin: 'd81f1063', acos: 'f1b9a3e5', atan: '099c8f30',
  sinh: '1e61c558', cosh: '1dd60670', tanh: '3c76e283', asinh: 'f65e0a56', acosh: 'ed044f47', atanh: '39b1be1c',
  exp: 'a52d924a', expm1: 'e4e33fda', log: '64f7e82f', log1p: '1aeb1724', log2: 'e17707b9', log10: '99ce72b4',
  cbrt: '844d32ca', sqrt: 'ebe4e62f', hypot: '9f83366a', atan2: '7439fbd2', pow: '7e4845d9',
};

const BITS = mathBits();
// the Math functions whose bits differ from the recording Mac's ([] on a runtime that gives its bits)
export const DIFFERING = FNS.filter((fn) => BITS[fn] !== RECORDED[fn]);
// MATH_BITS_NEAR=1 takes the numbers' path on the recording Mac too (to run the cross-machine compares where they are written)
export const SAME_BITS = DIFFERING.length === 0 && process.env.MATH_BITS_NEAR !== '1';
export const RUNTIME = `${process.platform} ${process.arch}, Node ${process.versions.node}`;

// one line for a test that fell back to the numbers
export const nearNote = (what, how = `within ${NEAR_REL} of each number`) => `${what}: compared ${how}, not bit for bit `
  + `(${RUNTIME}: ${DIFFERING.length ? `Math.${DIFFERING.join(', Math.')} differ from the recording Mac's` : 'MATH_BITS_NEAR=1'})`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href && process.argv.includes('--print')) {
  console.log(RUNTIME, SAME_BITS ? '(the recording bits)' : `(differs: ${DIFFERING.join(' ')})`);
  console.log(JSON.stringify(BITS));
}
