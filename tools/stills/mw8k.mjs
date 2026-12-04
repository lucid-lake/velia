// stills: the Milky Way's 8K map for 4K stills (the game ships the 4K: data/sky/milkyway-4k.webp). Source: NASA SVS
// "Deep Star Maps 2020" (ID 4851) milkyway_2020_8k.exr, public domain (ATTRIBUTION.md, the Milky Way row), from
// https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_8k.exr. The same encoding as the 4K (the log
// curve, rows top first), normalised by the 4K's maximum (the brightest 2 x 2 mean), so the band's level is unchanged.
//   node tools/stills/mw8k.mjs <milkyway_2020_8k.exr> <out.png> [gain]   (lossless 8-bit grey; untracked, read under ?mwmap=8k)
import fs from 'node:fs';
import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { PNG } from 'pngjs';
import { encodeLum } from '../../src/core/milkyway-math.js';
const [src, out, gainS = '1'] = process.argv.slice(2), gain = +gainS;   // gain: matched to the shipped 4K by measure (4.45: the 8K's units read 4.4x lower)
const buf = fs.readFileSync(src);
const loader = new EXRLoader(); loader.setDataType(THREE.FloatType);
const t = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const W = t.width, H = t.height, C = t.data.length / (W * H), d = t.data;
if (W !== 8192 || H !== 4096) throw new Error(`expected 8192 x 4096, got ${W} x ${H}`);
const lum = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((H - 1 - y) * W + x) * C; lum[y * W + x] = 0.2126 * Math.max(0, d[i]) + 0.7152 * Math.max(0, d[i + 1]) + 0.0722 * Math.max(0, d[i + 2]); }
let max4 = 0;
for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const m = (lum[y * W + x] + lum[y * W + x + 1] + lum[(y + 1) * W + x] + lum[(y + 1) * W + x + 1]) / 4; if (m > max4) max4 = m; }
const png = new PNG({ width: W, height: H, colorType: 0, inputColorType: 0, inputHasAlpha: false, bitDepth: 8 });
const bytes = Buffer.alloc(W * H); let clip = 0;
for (let i = 0; i < W * H; i++) { const x = lum[i] / max4 * gain; if (x > 1) clip++; bytes[i] = Math.round(Math.min(1, encodeLum(Math.min(1, x))) * 255); }
png.data = bytes;
fs.writeFileSync(out, PNG.sync.write(png, { colorType: 0, inputColorType: 0, inputHasAlpha: false, deflateLevel: 6 }));
console.log(`max (4K) ${max4.toFixed(4)}; ${clip} texels over it, clipped; wrote ${out}`);
