// The island and shore ground (M5c): v1's ground photo as streamed tiles and v1's detail set, on the GPU.
//   The photo (v2/terrain/photo.js): the set's two levels in one rgba8 array texture with a full mip chain (the bay
//   2816 × 1792 at 2 m on layer 0, the region 1280 × 1920 at 32 m on layer 1; a phone 4 m and 64 m). A tile lands from the
//   worker (v2/terrain/ground-worker.js: fetch + decode), queues, and the frame uploads ≤ 1 MB of tiles (four) with
//   writeTexture into the level's place; each landed tile's mips are re-baked by a compute dispatch over its own
//   256-aligned footprint (an aligned box filter never reads across a tile, so an unlanded neighbour cannot darken it;
//   the few top mips that mix tiles are re-baked as each lands). An unlanded texel is 0: the shader reads alpha as the
//   landed flag (the bay's class alpha is ≥ 64). The tiles stream nearest the eye first after the first frame (never in
//   the first load); a capture primes them all before its first frame.
//   The detail set: v1's two strips (terrain/ground/albedo.webp 512² × 6 sRGB, pack.webp 256² × 6: the normal in R, G,
//   the height in B; ambientCG CC0, ATTRIBUTION.md) decoded by the same worker into one 512² × 12 array texture with
//   mips (the pack drawn at 2×); the terrain's draw turns its grain on only once both strips and their mips are in.
//   The close rock (feat/v2-look-ponlai, owner 2026-11-20; features.js rockDetail, a desktop or a tablet at L0-L1): Poly Haven's
//   Rock Face 03 (CC0, ATTRIBUTION.md) as two more layers of the same array (12 the albedo, 13 the normal xy + height), read
//   hex-tiled by the terrain's draw inside 40 m (render/rockDetail.js); none fetched where it is off (the array keeps 12 layers).
//   Stream events only: no frame waits on a decode; the uploads ride the frame's pump after the terrain's and the forest's.
//   The air drape (air mode, a desktop: loadDrape, dropDrape; terrain/photo.js DRAPE): the glider's ground as the real aerial photo. On
//   entry a second photo array with the drape's levels as more layers (the two base layers copied in, every mip) is bound in the
//   base's place and the drape's tiles stream into it nearest the eye first, a capture primes them all; the base's own tiles land in
//   both while it lives. Air mode left binds the base again, turns the drape's records off and frees the array a second later.
import { PHOTO_SETS, LAYER, TILE, DRAPE, textureSize, streamOrder, drapeOrder, tileUrl, drapeTileUrl, withRegion, BUDGET_BYTES } from '../terrain/photo.js';

export const DETAIL = Object.freeze({ size: 512, layers: 12, files: [{ url: '/terrain/ground/albedo.webp', layer0: 0, scale: 1, count: 6 }, { url: '/terrain/ground/pack.webp', layer0: 6, scale: 2, count: 6 }] });
// the close rock's two layers (render/rockDetail.js ROCK_LAYER): the albedo at 512², the pack (normal x, y, height) at 512²
export const ROCK_FILES = Object.freeze([{ url: '/terrain/ground/rock-albedo.webp', layer0: 12, scale: 1, count: 1 }, { url: '/terrain/ground/rock-pack.webp', layer0: 13, scale: 1, count: 1 }]);
export const detailLayers = (rock) => DETAIL.layers + (rock ? ROCK_FILES.length : 0);
export const UPLOAD_BYTES = 1 << 20;
export { BUDGET_BYTES };

// one mip level of a region of one layer: the 2 × 2 box mean of the level above (clamped at the texture's edge)
export const MIP_REGION_WGSL = `
struct R { x0: u32, y0: u32, w: u32, h: u32, layer: u32, p1: u32, p2: u32, p3: u32 }
@group(0) @binding(0) var<uniform> P: R;
@group(0) @binding(1) var src: texture_2d_array<f32>;
@group(0) @binding(2) var dst: texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= P.w || g.y >= P.h) { return; }
  let d = vec2i(i32(P.x0 + g.x), i32(P.y0 + g.y));
  let ss = vec2i(textureDimensions(src)); let l = i32(P.layer);
  let s0 = d * 2;
  let v = (textureLoad(src, min(s0, ss - 1), l, 0) + textureLoad(src, min(s0 + vec2i(1, 0), ss - 1), l, 0) + textureLoad(src, min(s0 + vec2i(0, 1), ss - 1), l, 0) + textureLoad(src, min(s0 + vec2i(1, 1), ss - 1), l, 0)) * 0.25;
  textureStore(dst, d, l, v);
}`;

// region: a region's photo level (v2/terrain/region.js regionPhotoLevel: the page starts in a region with its own level): layer 0
// holds it in place of the bay's photo, whose tiles are then never fetched
export function createGround({ device, reg, terrain, variant = 'full', photo = true, detail = true, rock = false, errors = [], region = null }) {
  const LAYERS = detailLayers(detail && rock), FILES = detail && rock ? [...DETAIL.files, ...ROCK_FILES] : DETAIL.files;
  const set = withRegion(PHOTO_SETS[variant], region);
  const [PW, PH] = textureSize(set);
  const pmips = Math.floor(Math.log2(Math.max(PW, PH))) + 1;
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.STORAGE_BINDING;
  const photoUsage = usage | GPUTextureUsage.COPY_SRC;   // (copied into the air drape's array)
  const photoTex = device.createTexture({ label: `ground-photo-${variant}`, size: [PW, PH, 2], format: 'rgba8unorm', mipLevelCount: pmips, usage: photoUsage });
  const dmips = Math.log2(DETAIL.size) + 1;
  const detailTex = device.createTexture({ label: 'ground-detail', size: [DETAIL.size, DETAIL.size, LAYERS], format: 'rgba8unorm', mipLevelCount: dmips, usage });
  const view = (t, base, count) => t.createView({ dimension: '2d-array', baseMipLevel: base, mipLevelCount: count });
  // the mip bake: a bind group per (texture, level): the level above as the source, this level as the target; the region
  // record in a dynamic-offset uniform (one slot a level, written before each dispatch: the queue keeps the order)
  const C = GPUShaderStage.COMPUTE;
  const bgl = device.createBindGroupLayout({ label: 'ground-mip', entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } }, { binding: 1, visibility: C, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array' } }, { binding: 2, visibility: C, storageTexture: { access: 'write-only', format: 'rgba8unorm', viewDimension: '2d-array' } }] });
  const SLOTS = 16;
  const pbuf = device.createBuffer({ label: 'ground-mip-params', size: 256 * SLOTS, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const mipBG = (t, mips) => Array.from({ length: mips - 1 }, (_, k) => device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: pbuf, size: 32 } }, { binding: 1, resource: view(t, k, 1) }, { binding: 2, resource: view(t, k + 1, 1) }] }));
  const photoBG = mipBG(photoTex, pmips), detailBG = mipBG(detailTex, dmips);
  let drape = null;   // the air drape while it lives: { tex, bgs, levels, gen }
  const mod = reg.shader('ground-mip', MIP_REGION_WGSL);
  reg.add('ground-mip', { layout: device.createPipelineLayout({ bindGroupLayouts: [bgl] }), compute: { module: mod, entryPoint: 'main' } });
  // the terrain's level records (the shader's extents) and the switches
  for (const name of ['bay', 'region']) { const L = set[name]; terrain.setPhotoLevel(LAYER[name], { x0: L.x0, z0: L.z0, texel: L.texel, w: L.w, h: L.h, tile: TILE, layer: LAYER[name], on: photo ? 1 : 0 }); }
  terrain.setLook({ photo: photo ? 1 : 0, detail: 0 });

  // --- the worker and the queue ---
  const stats = { drape: null, variant, region: region?.name ?? null, rock: detail && rock, layers: LAYERS, bytes: 0, photoBytes: 0, detailBytes: 0, files: 0, tiles: 0, tilesTotal: 0, decodeMs: 0, uploads: 0, bakes: 0, detailReady: false, done: false, landMsMax: 0, log: [] };
  let worker = null, nextId = 1;
  const pending = new Map();
  const ensureWorker = () => {
    if (worker) return worker;
    worker = new Worker(new URL('../terrain/ground-worker.js', import.meta.url), { type: 'module', name: 'velia-ground' });
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data); };
    worker.onerror = (e) => { errors.push(`ground worker: ${e.message}`); };
    return worker;
  };
  const fetchImage = (url, scale = 1) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ensureWorker().postMessage({ id, url, scale }); });
  const queue = [];   // { kind: 'tile' | 'detail' | 'drape' | 'copy', tex, x, y, layer, w, h, data, done }
  let detailLanded = 0;
  function landTile(t, msg) {
    const t0 = performance.now();
    if (msg.w !== t.w || msg.h !== t.h) throw new Error(`photo tile ${t.level} ${t.tx}-${t.ty}: ${msg.w}×${msg.h}, expected ${t.w}×${t.h}`);
    stats.bytes += msg.bytes; stats.photoBytes += msg.bytes; stats.files++; stats.decodeMs += msg.ms;
    queue.push({ kind: 'tile', tex: photoTex, bgs: photoBG, mips: pmips, x: t.px, y: t.py, layer: t.layer, w: t.w, h: t.h, data: msg.data });
    if (drape) queue.push({ kind: 'copy', drape: drape.gen, tex: drape.tex, bgs: drape.bgs, mips: drape.mips, x: t.px, y: t.py, layer: t.layer, w: t.w, h: t.h, data: msg.data });   // (the drape's copy of the base)
    stats.landMsMax = Math.max(stats.landMsMax, performance.now() - t0);
  }
  function landStrip(f, msg) {
    const S = DETAIL.size;
    if (msg.w !== S || msg.h !== S * f.count) throw new Error(`detail strip ${f.url}: ${msg.w}×${msg.h}, expected ${S}×${S * f.count}`);
    stats.bytes += msg.bytes; stats.detailBytes += msg.bytes; stats.files++; stats.decodeMs += msg.ms;
    for (let l = 0; l < f.count; l++) queue.push({ kind: 'detail', tex: detailTex, bgs: detailBG, mips: dmips, x: 0, y: 0, layer: f.layer0 + l, w: S, h: S, data: msg.data.subarray(l * S * S * 4, (l + 1) * S * S * 4) });
  }
  // the mips of a landed region: level by level over its 2^m footprint (aligned: never across a tile at the levels inside one)
  function bakeMips(j) {
    const enc = device.createCommandEncoder({ label: 'ground-mip' });
    const pass = enc.beginComputePass({ label: 'ground-mip' });
    pass.setPipeline(reg.get('ground-mip'));
    const P = new Uint32Array(8);
    for (let m = 1; m < j.mips; m++) {
      const x0 = j.x >> m, y0 = j.y >> m, x1 = Math.ceil((j.x + j.w) / 2 ** m), y1 = Math.ceil((j.y + j.h) / 2 ** m);
      const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
      P[0] = x0; P[1] = y0; P[2] = w; P[3] = h; P[4] = j.layer;
      const slot = (m - 1) % SLOTS;
      device.queue.writeBuffer(pbuf, 256 * slot, P);
      pass.setBindGroup(0, j.bgs[m - 1], [256 * slot]);
      pass.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
    }
    pass.end();
    device.queue.submit([enc.finish()]);
    stats.bakes++;
  }
  // the frame's slice: ≤ budget bytes of landed images into their textures, their mips as each completes
  function pump(budget = UPLOAD_BYTES) {
    let done = 0;
    while (queue.length && done < budget) {
      const j = queue.shift();
      if (j.drape != null && j.drape !== drape?.gen) continue;   // a drape tile after its array was dropped
      device.queue.writeTexture({ texture: j.tex, origin: [j.x, j.y, j.layer] }, j.data, { bytesPerRow: j.w * 4, rowsPerImage: j.h }, [j.w, j.h, 1]);
      done += j.w * j.h * 4; stats.uploads++;
      bakeMips(j);
      if (j.kind === 'drape') stats.drape.tiles++;
      else if (j.kind === 'tile') stats.tiles++;
      else if (j.kind === 'detail' && ++detailLanded === LAYERS) { stats.detailReady = true; terrain.setLook({ detail: detail ? 1 : 0 }); }   // (a 'copy' is the drape's copy of a base tile: no detail layer)
    }
    return done;
  }
  async function loadDetail() {
    if (!detail) return;
    await Promise.all(FILES.map(async (f) => landStrip(f, await fetchImage(new URL(f.url, document.baseURI).href, f.scale))));
  }
  // the tiles in the stream order (nearest the eye first), `lanes` fetches in flight
  async function loadPhoto(eye, lanes = 6) {
    if (!photo) return;
    const order = streamOrder(set, eye[0], eye[2]);
    stats.tilesTotal = order.length;
    let i = 0;
    const lane = async () => { while (i < order.length) { const t = order[i++]; landTile(t, await fetchImage(new URL(tileUrl(variant, set[t.level], t), document.baseURI).href)); } };
    await Promise.all(Array.from({ length: lanes }, lane));
  }
  // --- the air drape ---
  let drapeAsk = 0, drapeMan = null, drapeP = null;
  function drapeOn(levels, on) {
    levels.forEach((L, i) => terrain.setPhotoLevel(DRAPE.layer0 + i, { x0: L.x0, z0: L.z0, texel: L.texel, w: L.w, h: L.h, tile: TILE, layer: DRAPE.layer0 + i, on: on ? 1 : 0 }));
    terrain.setLook({ drape: on ? 1 : 0 });
  }
  // the array with the drape's layers, the base's two copied in (their top level, then every mip baked), bound in the base's place;
  // as large as the larger of a drape level and the base (a region's level makes the base narrower); its records on (an unlanded tile
  // reads 0: the base shows through until it lands)
  function makeDrape(levels, ask) {
    const W = Math.max(PW, ...levels.map((L) => L.w)), H = Math.max(PH, ...levels.map((L) => L.h)), mips = Math.floor(Math.log2(Math.max(W, H))) + 1;
    const tex = device.createTexture({ label: 'ground-photo-drape', size: [W, H, DRAPE.layer0 + levels.length], format: 'rgba8unorm', mipLevelCount: mips, usage });
    const enc = device.createCommandEncoder({ label: 'ground-drape-copy' });
    enc.copyTextureToTexture({ texture: photoTex }, { texture: tex }, [PW, PH, DRAPE.layer0]);
    device.queue.submit([enc.finish()]);
    drape = { tex, bgs: mipBG(tex, mips), mips, levels, gen: ask };
    for (let l = 0; l < DRAPE.layer0; l++) bakeMips({ x: 0, y: 0, w: PW, h: PH, layer: l, mips, bgs: drape.bgs });
    terrain.attach({ photo: view(tex, 0, mips) });
    drapeOn(levels, true);
    return drape;
  }
  // air mode entered (a desktop's full set): the drape's array made and its tiles streamed, nearest the eye first, six in flight
  function loadDrape(eye) {
    if (variant !== 'full' || !photo) return Promise.resolve();
    if (drapeP) return drapeP;
    const ask = ++drapeAsk, t0 = performance.now();
    return (drapeP = (async () => {
      drapeMan ??= await fetch(new URL(DRAPE.manifest, document.baseURI).href).then((r) => { if (!r.ok) throw new Error(`${DRAPE.manifest}: ${r.status}`); return r.json(); });
      if (ask !== drapeAsk) return;
      const D = makeDrape(drapeMan.levels.slice(0, DRAPE.levels), ask), order = drapeOrder(D.levels, eye[0], eye[2]);
      stats.drape = { on: true, levels: D.levels.length, tiles: 0, tilesTotal: order.length, bytes: 0, loadMs: null };
      let i = 0;
      const lane = async () => {
        while (i < order.length && drape === D) {
          const t = order[i++], L = D.levels[t.layer - DRAPE.layer0], msg = await fetchImage(new URL(drapeTileUrl(L, t), document.baseURI).href);
          if (drape !== D) return;
          if (msg.w !== t.w || msg.h !== t.h) throw new Error(`drape tile ${L.name} ${t.tx}-${t.ty}: ${msg.w}×${msg.h}, expected ${t.w}×${t.h}`);
          stats.drape.bytes += msg.bytes;
          queue.push({ kind: 'drape', drape: D.gen, tex: D.tex, bgs: D.bgs, mips: D.mips, x: t.px, y: t.py, layer: t.layer, w: t.w, h: t.h, data: msg.data });
        }
      };
      await Promise.all(Array.from({ length: 6 }, lane));
      if (drape === D) stats.drape.loadMs = +(performance.now() - t0).toFixed(1);
    })().catch((e) => { if (ask === drapeAsk) drapeP = null; errors.push(`ground drape: ${e?.message ?? e}`); }));
  }
  // air mode left: the base bound again, the drape's records off, its array freed a second later (the frame being encoded still reads it)
  function dropDrape() {
    drapeAsk++; drapeP = null;
    if (!drape) return;
    const old = drape;
    drape = null;
    drapeOn(old.levels, false);
    terrain.attach({ photo: view(photoTex, 0, pmips) });
    stats.drape.on = false;
    setTimeout(() => old.tex.destroy(), 1000);
  }
  let loading = null;
  return {
    loadDrape, dropDrape,
    stats, set, photoView: view(photoTex, 0, pmips), detailView: view(detailTex, 0, dmips), photoTex, detailTex,
    get queued() { return queue.length; },
    pump,
    // a live page: after the first frame; the frame's pump uploads the slices
    load(eye) { return loading ??= Promise.all([loadDetail(), loadPhoto(eye)]).then(() => { stats.done = true; }); },
    // a capture: everything in, uploaded and baked before the first frame
    async prime(eye) {
      await this.load(eye);
      while (queue.length) pump(Infinity);
      await device.queue.onSubmittedWorkDone();
    },
    stop() { worker?.terminate(); worker = null; },
  };
}
