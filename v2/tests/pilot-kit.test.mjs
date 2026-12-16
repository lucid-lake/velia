// The glider pilots' flying kit (v2/assets/gliders/pilot-kit.bin, built by tools/gliders/build_kit.py over the figure; render/gliderPilot.js
// KIT_FILE): the jacket stands off the torso and the arms as cloth, never painted on the skin; its collar stands up round the neck; the
// gloves close over the hands with gauntlets over the cuffs; every kit point rides the bones of the body point under it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset, CLASSES } from '../render/kayak/asset.js';
import { parseKit, KIT_FILE, PILOT_LOOK, GLOVE } from '../render/gliderPilot.js';
import { craftFile } from './helpers/crafts.mjs';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { pilotTargets } from '../render/gliderPilot.js';
import { seatedTargets } from '../render/paraMesh.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const part = asset.json.parts.find((p) => p.name === PILOT_LOOK.o.sex), R = asset.json.posRange;
const kit = parseKit(craftFile('kit')), dv = new DataView(kit.vertexBytes.buffer);
const kv = (i) => { const o = i * 24, s = (c) => dv.getInt16(o + c * 2, true) / 32767 * R; return { p: [s(0), s(1), s(2)], j: [0, 1, 2, 3].map((c) => dv.getUint8(o + 12 + c)), w: [0, 1, 2, 3].map((c) => dv.getUint8(o + 16 + c)), cls: dv.getUint8(o + 20), top: dv.getUint8(o + 21) }; };
const K = Array.from({ length: kit.vertexCount }, (_, i) => kv(i));
const body = []; for (let i = 0; i < part.vertexCount; i++) { const v = asset.vertices.vertex(part.firstVertex + i); if (v.cls === CLASSES.paddler_body) body.push(v); }
const cuff = PILOT_LOOK.cut.cuff, neckY = (x) => KIT_FILE.neck.y + KIT_FILE.neck.rise * Math.max(Math.abs(x) - KIT_FILE.neck.x0, 0);
// how far out along n from p (bind frame) the ray first meets the kit (the triangles pick keeps; Möller–Trumbore), or Infinity
const TRI = []; for (let t = 0; t < kit.indexCount; t += 3) TRI.push([K[kit.indices[t]], K[kit.indices[t + 1]], K[kit.indices[t + 2]]]);
function hit(p, n, pick) {
  let best = Infinity;
  for (const [A, B, C] of TRI) {
    if (!pick(A)) continue;
    const e1 = [B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]], e2 = [C.p[0] - A.p[0], C.p[1] - A.p[1], C.p[2] - A.p[2]];
    const h = [n[1] * e2[2] - n[2] * e2[1], n[2] * e2[0] - n[0] * e2[2], n[0] * e2[1] - n[1] * e2[0]], a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(a) < 1e-12) continue;
    const s = [p[0] - A.p[0], p[1] - A.p[1], p[2] - A.p[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a; if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (n[0] * q[0] + n[1] * q[1] + n[2] * q[2]) / a; if (v < 0 || u + v > 1) continue;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / a; if (t > 0 && t < best) best = t;
  }
  return best;
}

test('the kit file: its triangles index its points; the jacket and the gloves on the figure\'s skin class', () => {
  assert.ok(kit.vertexCount > 1000 && kit.indexCount % 3 === 0 && kit.indexCount / 3 < 0.2 * part.indexCount, `${kit.vertexCount} points, ${kit.indexCount / 3} triangles (the figure ${part.indexCount / 3})`);
  for (const i of kit.indices) assert.ok(i < kit.vertexCount);
  assert.ok(K.every((k) => k.cls === CLASSES.paddler_body), 'the figure\'s cloth and glove rules shade it');
});

test('the jacket stands off the torso and the arms as cloth (a centimetre or more out, never on the skin), its collar up round the neck', () => {
  const jacket = (k) => k.top === 255;
  let n = 0, low = Infinity, high = 0;
  for (const v of body) {
    const [x, y] = v.p;
    if (y < KIT_FILE.hem + 0.04 || y > neckY(x) - 0.05 || Math.abs(x) > cuff - 0.04) continue;
    if (n++ % 7) continue;   // a sample of the covered skin
    const t = hit(v.p, v.n, jacket); low = Math.min(low, t); high = Math.max(high, t);
  }
  assert.ok(n > 500 && low > 0.003 && high < 0.05, `${n} covered points; the jacket ${(low * 1000).toFixed(1)} to ${(high * 1000).toFixed(1)} mm off the skin`);
  const top = Math.max(...K.filter((k) => jacket(k) && Math.abs(k.p[0]) < 0.08).map((k) => k.p[1]));
  assert.ok(top > KIT_FILE.neck.y + 0.025, `the collar stands ${((top - KIT_FILE.neck.y) * 1000).toFixed(0)} mm over the neckline`);
});

test('the gloves close over the hands (a few millimetres out), their gauntlets over the jacket\'s cuffs', () => {
  const glove = (k) => k.top !== 255;
  const t = [];
  for (const v of body) { if (v.p[1] < GLOVE.y || Math.abs(v.p[0]) < cuff + 0.03) continue; if (body.indexOf(v) % 5 === 0) t.push(hit(v.p, v.n, glove)); }
  t.sort((a, b) => a - b);
  // (in the thumb's web the leather's two sides meet: a ray from there crosses to the next finger's)
  assert.ok(t.length > 100 && t[0] > 0.0001 && t.at(-1) < 0.045 && t[Math.floor(t.length * 0.98)] < 0.008,
    `${t.length} hand points under their gloves: ${(t[0] * 1000).toFixed(1)} mm, 98 % within ${(t[Math.floor(t.length * 0.98)] * 1000).toFixed(1)} mm, all within ${(t.at(-1) * 1000).toFixed(1)} mm`);
  const reach = Math.min(...K.filter(glove).map((k) => Math.abs(k.p[0])));
  assert.ok(reach < cuff - 0.03, `the gauntlet reaches ${(reach).toFixed(3)} m out, over the cuff at ${cuff}`);
});

test('each kit point rides the bones of the body point under it: posed prone and seated, it keeps its place off the body', () => {
  const rig = createFigureRig(asset.json, createClips(asset)), sex = PILOT_LOOK.o.sex, pal = new Float32Array(67 * 12);
  const skin = (p, j, w) => { const o = [0, 0, 0]; for (let q = 0; q < 4; q++) { if (!w[q]) continue; const b = j[q] * 12; for (let r = 0; r < 3; r++) o[r] += w[q] * (pal[b + r * 4] * p[0] + pal[b + r * 4 + 1] * p[1] + pal[b + r * 4 + 2] * p[2] + pal[b + r * 4 + 3]); } return o; };
  // (the collar left out: it stands up off the torso's bones round the neck, which turns with the head)
  const near = K.filter((k, i) => i % 11 === 0 && k.p[1] < neckY(k.p[0]) - 0.02).map((k) => { let best = null, bd = Infinity; for (const v of body) { const d = Math.hypot(v.p[0] - k.p[0], v.p[1] - k.p[1], v.p[2] - k.p[2]); if (d < bd) { bd = d; best = v; } } return [k, best, bd]; });
  for (const tg of [pilotTargets(0), seatedTargets(0)]) {
    rig.pose(sex, tg, pal, 0);
    const moved = near.map(([k, v, d0]) => { const a = skin(k.p, k.j, k.w.map((x) => x / 255)), b = skin(v.p, v.j, v.w); return Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - d0); }).sort((a, b) => a - b);
    const p98 = moved[Math.floor(moved.length * 0.98)];
    assert.ok(p98 < 0.008 && moved.at(-1) < 0.025, `the kit points against the body under them: 98 % within ${(p98 * 1000).toFixed(1)} mm, all within ${(moved.at(-1) * 1000).toFixed(1)} mm`);
  }
});
