// The air drape's stream (render/ground.js loadDrape, steerDrape) on a stand-in device and worker, over a made-up pyramid (a fine tier
// of 40 × 40 tiles and a coarse one that fits a window): the coarse tier is asked for first; a window never holds more than its
// span² tiles; a flight moves the windows, the tiles that leave are cleared on the GPU and their places taken by the ones that enter
// (every write lands in its own tile's place); a tile that answers after its place went to another is not written; a hover asks for
// nothing; air mode left frees the array.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGround } from '../render/ground.js';
import { DRAPE, nextDrapeTile, drapeWindow, drapeTiles, PHOTO_SETS, streamOrder, tileUrl } from '../terrain/photo.js';

const BASE = 'http://velia.test/';
const N = DRAPE.span, T = DRAPE.tile;
const files = (cols, rows) => Object.fromEntries(Array.from({ length: cols * rows }, (_, k) => [`${k % cols}-${Math.floor(k / cols)}`, 1000]));
const MAN = { tile: T, x0: 0, z0: 0, tiers: [{ name: 'fine', texel: 1, cols: 40, rows: 40, files: files(40, 40) }, { name: 'far', texel: 8, cols: 5, rows: 5, files: files(5, 5) }] };

function stage(t, { hold = false, base = false } = {}) {
  const baseTiles = new Map(streamOrder(PHOTO_SETS.full, 0, 0).map((q) => [new URL(tileUrl('full', PHOTO_SETS.full[q.level], q), BASE).href, q]));
  const saved = {}, asked = [], held = [];
  const globals = {
    GPUTextureUsage: { TEXTURE_BINDING: 4, COPY_DST: 2, STORAGE_BINDING: 8, COPY_SRC: 1 }, GPUShaderStage: { COMPUTE: 4 }, GPUBufferUsage: { UNIFORM: 64, COPY_DST: 8 },
    document: { baseURI: BASE },
    fetch: async () => ({ ok: true, json: async () => MAN }),
    Worker: class {
      postMessage({ id, url }) {
        const m = /photo\/air\/(\w+)\/(\d+-\d+)\.webp$/.exec(url);
        const q = base && baseTiles.get(url);
        if (q) { queueMicrotask(() => this.onmessage({ data: { id, w: q.w, h: q.h, data: new Uint8ClampedArray(4), bytes: 1000, ms: 0 } })); return; }
        if (!m) return;   // (a base tile or a detail strip: still on the wire)
        asked.push(`${m[1]}:${m[2]}`);
        const answer = () => this.onmessage({ data: { id, w: T, h: T, data: new Uint8ClampedArray(4), bytes: 1000, ms: 0 } });
        if (hold) held.push(answer); else queueMicrotask(answer);
      }
      terminate() {}
    },
  };
  for (const [k, v] of Object.entries(globals)) { saved[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); }
  t.after(() => { for (const k of Object.keys(globals)) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; } });
  const pass = { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} };
  const writes = [], clears = [], made = [], recs = [];
  const device = {
    createTexture: (d) => { const tex = { label: d.label, size: d.size, dead: false, createView: () => ({}), destroy() { tex.dead = true; } }; made.push(tex); return tex; },
    createBuffer: () => ({}), createBindGroupLayout: () => ({}), createBindGroup: () => ({}), createPipelineLayout: () => ({}),
    createCommandEncoder: () => ({ beginComputePass: () => pass, copyTextureToTexture: (src, dst) => { if (src.texture.label === 'ground-photo-drape-blank') clears.push(dst.origin); }, finish: () => ({}) }),
    queue: { writeTexture: (dst) => { if (dst.texture.label === 'ground-photo-drape') writes.push(dst.origin); }, writeBuffer() {}, submit() {}, onSubmittedWorkDone: async () => {} },
  };
  const terrain = { setPhotoLevel() {}, setDrapeTier: (i, r) => { recs[i] = r; }, setLook() {}, attach() {} };
  const errors = [];
  const g = createGround({ device, reg: { shader: () => ({}), add() {}, get: () => ({}) }, terrain, errors });
  const settle = async () => { for (let i = 0; i < 50; i++) { await new Promise((r) => setImmediate(r)); while (g.queued) g.pump(Infinity); } };
  return { g, asked, held, writes, clears, made, recs, errors, settle, baseTiles };
}
const place = (tier, tx, ty) => [(((tx % N) + N) % N) * T, (((ty % N) + N) % N) * T, DRAPE.layer0 + tier];

test('the entry: the coarse tier asked first, then the fine window; every tile written in its own place; the array a window\'s size', async (t) => {
  const S = stage(t), eye = [10000, 0, 10000];
  await S.g.loadDrape(eye); await S.settle();
  assert.deepEqual(S.errors, []);
  assert.ok(S.asked.slice(0, 25).every((a) => a.startsWith('far:')) && S.asked.slice(25).every((a) => a.startsWith('fine:')), 'the whole coarse tier before any fine tile');
  assert.equal(S.asked.length, 25 + N * N); assert.equal(new Set(S.asked).size, S.asked.length);
  const d = S.g.stats.drape;
  assert.equal(d.tiles, 25 + N * N); assert.equal(d.tilesTotal, d.tiles); assert.ok(d.loadMs != null, 'the windows are whole');
  const win = drapeWindow(MAN, MAN.tiers[0], eye[0], eye[2]);
  const want = [...drapeTiles(MAN, MAN.tiers[0], win).map((q) => place(0, q.tx, q.ty)), ...drapeTiles(MAN, MAN.tiers[1], drapeWindow(MAN, MAN.tiers[1], 0, 0)).map((q) => place(1, q.tx, q.ty))];
  assert.deepEqual(S.writes.map(String).sort(), want.map(String).sort());
  const tex = S.made.find((x) => x.label === 'ground-photo-drape');
  assert.deepEqual(tex.size, [T * N, T * N, DRAPE.layer0 + 2], 'the base\'s layers and a window a tier');
  assert.ok(S.recs[0][6] - S.recs[0][4] === N * T && S.recs[1][6] > S.recs[1][4], 'both tiers\' records on');
});

test('a jump clears every departed slot but rebuilds the fine tier only once', async (t) => {
  const S = stage(t);
  await S.g.loadDrape([5000, 0, 5000]); await S.settle();
  const before = S.g.stats.bakes;
  S.g.steerDrape([14000, 0, 14000], 1, [1, 0, 0]);
  assert.equal(S.clears.length, N * N);
  assert.equal(new Set(S.clears.map((p) => p.join())).size, N * N);
  assert.equal(S.g.stats.bakes - before, 1);
  await S.settle();
  assert.equal(S.g.stats.drape.tiles, 25 + N * N);
  assert.deepEqual(S.errors, []);
});

test('a flight: the window follows by whole tiles, what leaves is cleared and its place reused; the landed count never passes a window', async (t) => {
  const S = stage(t);
  await S.g.loadDrape([10000, 0, 10000]); await S.settle();
  const w0 = S.writes.length;
  let clock = 0, x = 10000;
  for (let k = 0; k < 440; k++) {   // 30 m/s east for 220 s: 6.6 km, 13 tiles of 512 m
    clock += 1 / 2; x += 15; S.g.steerDrape([x, 0, 10000], clock);
    if (k % 40 === 39) await S.settle();
    assert.ok(S.g.stats.drape.tiles <= 25 + N * N, `${S.g.stats.drape.tiles} tiles landed`);
  }
  await S.settle();
  assert.deepEqual(S.errors, []);
  const moved = S.clears.length / N;
  assert.ok(moved >= 12 && moved <= 16, `${S.clears.length} places cleared: a column of ${N} for each of the 13 tiles flown and the lead's two`);
  assert.ok(S.clears.every((o) => o[2] === DRAPE.layer0), 'only the fine tier\'s places: the coarse tier never moves');
  assert.equal(S.writes.length - w0, S.clears.length, 'a tile entered for each that left');
  assert.equal(S.g.stats.drape.tiles, 25 + N * N); assert.ok(S.g.stats.drape.loadMs != null);
  // the window leads the flight: its middle ahead of the eye, the eye still inside it
  const mid = (S.recs[0][4] + S.recs[0][6]) / 2;
  assert.ok(mid > x && mid - x <= DRAPE.leadMax * N * T + DRAPE.hold * T, `the window's middle ${(mid - x).toFixed(0)} m ahead of the eye`);
  assert.ok(x > S.recs[0][4] + T, 'the eye inside its window, a tile and more behind it');
});

test('a hover and a thermal\'s circles ask for nothing; a cut to another place starts the lead again', async (t) => {
  const S = stage(t);
  await S.g.loadDrape([10000, 0, 10000]); await S.settle();
  const n0 = S.asked.length;
  let clock = 0;
  for (let k = 0; k < 600; k++) { clock += 1 / 30; S.g.steerDrape([10000, 0, 10000], clock); }
  for (let k = 0; k < 3600; k++) { clock += 1 / 30; const a = 14 * clock / 80; S.g.steerDrape([10000 + 80 * Math.cos(a), 0, 10000 + 80 * Math.sin(a)], clock); }   // 14 m/s round an 80 m circle, 2 minutes
  await S.settle();
  assert.equal(S.asked.length, n0, 'no tile asked for'); assert.equal(S.clears.length, 0);
  for (let k = 0; k < 300; k++) { clock += 1 / 30; S.g.steerDrape([10000 + k, 0, 10000], clock); }   // 30 m/s east: a lead builds
  S.g.steerDrape([3000, 0, 15000], clock + 1 / 30); await S.settle();   // a cut
  const mid = [(S.recs[0][4] + S.recs[0][6]) / 2, (S.recs[0][5] + S.recs[0][7]) / 2];
  assert.ok(Math.abs(mid[0] - 3000) <= 0.5 * T + 1e-6 && Math.abs(mid[1] - 15000) <= 0.5 * T + 1e-6, `the window centred on the new place (${mid})`);
});

test('a tile that answers after its place went to another is not written; air mode left frees the array', async (t) => {
  const S = stage(t, { hold: true });
  const p = S.g.loadDrape([10000, 0, 10000]);
  // the coarse tier answered, the first fine tiles in flight
  for (let i = 0; i < 200 && S.asked.length < 25 + DRAPE.lanes; i++) { for (const a of S.held.splice(0)) a(); await new Promise((r) => setImmediate(r)); }
  assert.ok(S.held.length === DRAPE.lanes && S.asked.slice(-DRAPE.lanes).every((a) => a.startsWith('fine:')), 'six fine tiles in flight');
  S.g.steerDrape([10000, 0, 10000], 0); S.g.steerDrape([10000 + 12 * T, 0, 10000], 10);   // a cut 12 tiles east while they fly
  const stale = S.held.length;
  // every answer from here on: the stale ones first
  const pumpAll = async () => { for (let i = 0; i < 400; i++) { for (const a of S.held.splice(0)) a(); await new Promise((r) => setImmediate(r)); while (S.g.queued) S.g.pump(Infinity); } };
  await pumpAll(); await p;
  assert.deepEqual(S.errors, []);
  const win = drapeWindow(MAN, MAN.tiers[0], 10000 + 12 * T, 10000);
  const fine = S.writes.filter((o) => o[2] === DRAPE.layer0).map(String).sort();
  assert.deepEqual(fine, drapeTiles(MAN, MAN.tiers[0], win).map((q) => place(0, q.tx, q.ty)).map(String).sort(), 'only the new window\'s tiles were written');
  assert.ok(stale > 0 && S.g.stats.drape.tiles === 25 + N * N);
  S.g.dropDrape();
  await new Promise((r) => setTimeout(r, 1100));
  assert.ok(S.made.filter((x) => x.label.startsWith('ground-photo-drape')).every((x) => x.dead), 'the array and the blank tile destroyed');
  assert.equal(S.g.stats.drape.on, false);
  S.g.stop();
});

test('the base tiles still queued when air mode is entered reach the drape\'s copy of the base: none left blank under the flight', async (t) => {
  const S = stage(t, { base: true });
  S.g.load([0, 0, 0]);   // (the detail strips stay on the wire)
  for (let i = 0; i < 200 && S.g.queued < S.baseTiles.size; i++) await new Promise((r) => setImmediate(r));
  assert.equal(S.g.queued, S.baseTiles.size, 'every base tile landed, none pumped yet (a flight started while the photo streams)');
  await S.g.loadDrape([10000, 0, 10000]); await S.settle();
  assert.deepEqual(S.errors, []);
  const baseWrites = S.writes.filter((o) => o[2] < DRAPE.layer0).map(String);
  const want = [...S.baseTiles.values()].map((q) => String([q.px, q.py, q.layer]));
  assert.deepEqual(baseWrites.sort(), want.sort(), 'each queued base tile written into the drape\'s base layers in its own place');
});

test('a turn redirects the next open lane without losing older ground or the basin', () => {
  const eye = [0, 900, 0], east = [1, 0, 0], west = [-1, 0, 0];
  const tile = { x0: -200, x1: -100, z0: -50, z1: 50, tier: 0, ring: 1, d2: 10000, since: 3 };
  const q = [tile, { ...tile, x0: 100, x1: 200 }, { ...tile, ring: 2, since: 1 }];
  assert.equal(nextDrapeTile(q, eye, east, false), 1);
  assert.equal(nextDrapeTile(q, eye, west, false), 0);
  assert.equal(nextDrapeTile(q, eye, east, true), 2);
  assert.equal(nextDrapeTile(q, eye, [0, -1, 0], false), 0);
  q.unshift({ ...tile, ring: -1 });
  assert.equal(nextDrapeTile(q, eye, east, true), 0);
});
