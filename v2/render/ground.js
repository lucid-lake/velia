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
//   The air drape (air mode, a desktop: loadDrape, steerDrape, dropDrape; terrain/photo.js DRAPE): the glider's ground as the real aerial
//   photo. On entry a second photo array (a window's size, the two base layers copied in, every mip) is bound in the base's place with
//   a layer for each of the drape's tiers; a tier's layer is a window of tiles round the eye's aim, a tile's place its index modulo the
//   window (terrain/photo.js). The coarsest tier's tiles are fetched first (the whole basin), then the windows' tiles ring by ring from
//   the aim; as the flight moves, a window follows by whole tiles: a tile that leaves is cleared on the GPU (a copy from a blank tile,
//   its mips re-baked) and its place taken by the one that enters, so the array's bytes never grow. A tile holds its colour
//   premultiplied by its alpha (the tier's own soft edge), so a cleared or unlanded neighbour never darkens it in a mip or a bilinear
//   read. A capture primes the windows round its eye. Air mode left binds the base again and frees the array a second later.
import { PHOTO_SETS, LAYER, TILE, DRAPE, textureSize, streamOrder, drapeWindow, drapeTiles, drapeOrder, nextDrapeTile, drapeRecord, drapeGpuBytes, tileUrl, drapeTileUrl, withRegion, BUDGET_BYTES } from '../terrain/photo.js';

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
  let drape = null;   // the air drape while it lives (makeDrape)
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
  const fetchImage = (url, scale = 1, premul = false) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ensureWorker().postMessage({ id, url, scale, premul }); });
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
  // (while the air drape lives a frame takes two of its 1 MB tiles: its windows fill in half the time, the frame still far under a millisecond of copies)
  function pump(budget = drape ? 2 * UPLOAD_BYTES : UPLOAD_BYTES) {
    let done = 0;
    while (queue.length && done < budget) {
      const j = queue.shift();
      if (j.drape != null && (j.drape !== drape?.gen || (j.slot && j.slot.key !== j.key))) continue;   // a drape tile after its array was dropped, or after its place went to another
      device.queue.writeTexture({ texture: j.tex, origin: [j.x, j.y, j.layer] }, j.data, { bytesPerRow: j.w * 4, rowsPerImage: j.h }, [j.w, j.h, 1]);
      done += j.w * j.h * 4; stats.uploads++;
      bakeMips(j);
      if (j.kind === 'drape') { j.slot.state = 'landed'; stats.drape.tiles++; drapeSettled(); }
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
  const DW = DRAPE.tile * DRAPE.span, dmipsDrape = Math.floor(Math.log2(DW)) + 1;
  const slotAt = (D, i, k) => (D.slots[i][k] ??= { key: null, state: 'empty' });
  // the array with the drape's layers, the base's two copied in (their top level, then every mip baked), bound in the base's place;
  // a blank tile beside it (a cleared place's source)
  function makeDrape(man, ask) {
    if (PW > DW || PH > DW) throw new Error(`the base photo (${PW} × ${PH}) is larger than a drape window (${DW})`);
    const tex = device.createTexture({ label: 'ground-photo-drape', size: [DW, DW, DRAPE.layer0 + man.tiers.length], format: 'rgba8unorm', mipLevelCount: dmipsDrape, usage });
    const blank = device.createTexture({ label: 'ground-photo-drape-blank', size: [DRAPE.tile, DRAPE.tile], format: 'rgba8unorm', usage: GPUTextureUsage.COPY_SRC });
    const enc = device.createCommandEncoder({ label: 'ground-drape-copy' });
    enc.copyTextureToTexture({ texture: photoTex }, { texture: tex }, [PW, PH, DRAPE.layer0]);
    device.queue.submit([enc.finish()]);
    drape = { tex, blank, bgs: mipBG(tex, dmipsDrape), mips: dmipsDrape, man, gen: ask, wins: man.tiers.map(() => null), slots: man.tiers.map(() => []), order: [], flying: 0, generation: 0, requests: 0, lead: [0, 0] };
    // a base tile landed but not yet written is not in the copy: it goes to the drape's base layers too when the pump reaches it
    for (const j of queue.slice()) if (j.kind === 'tile') queue.push({ ...j, kind: 'copy', drape: ask, tex, bgs: drape.bgs, mips: dmipsDrape });
    for (let l = 0; l < DRAPE.layer0; l++) bakeMips({ x: 0, y: 0, w: PW, h: PH, layer: l, mips: dmipsDrape, bgs: drape.bgs });
    terrain.attach({ photo: view(tex, 0, dmipsDrape) });
    terrain.setLook({ drape: 1 });
    return drape;
  }
  // Clear all stale slots in a tier before deriving its mip chain. A
  // relocation can evict the whole 8 × 8 window. Submitting an encoder
  // and rebuilding shared mips after each tile stalls the first frame.
  function clearSlots(D, i, stale) {
    if (!stale.length) return;
    const layer = DRAPE.layer0 + i, size = DRAPE.tile;
    const enc = device.createCommandEncoder({ label: 'ground-drape-clear' });
    let x = DW, y = DW, right = 0, bottom = 0;
    for (const k of stale) {
      const px = (k % DRAPE.span) * size, py = Math.floor(k / DRAPE.span) * size;
      enc.copyTextureToTexture({ texture: D.blank }, { texture: D.tex, origin: [px, py, layer] }, [size, size, 1]);
      x = Math.min(x, px); y = Math.min(y, py);
      right = Math.max(right, px + size); bottom = Math.max(bottom, py + size);
    }
    device.queue.submit([enc.finish()]);
    // Slots between the cleared strips keep their base pixels. Rebuilding
    // from that base also fixes the shared levels past one texel per tile.
    bakeMips({ x, y, w: right - x, h: bottom - y, layer, mips: D.mips, bgs: D.bgs });
    stats.drape.cleared += stale.length;
  }
  // the windows put round the aim, the eye moved by the lead (m; in a tier at most DRAPE.leadMax of its window's span): each tier's that
  // moved gives the places of the tiles that left to the ones that entered (cleared first where they held one), its record follows,
  // and the stream's order is made again from the finest tier's aim
  function aimDrape(D, eye, lead = [0, 0]) {
    let moved = false;
    const len = Math.hypot(lead[0], lead[1]);
    const aim = (T) => { const k = len > 0 ? Math.min(1, DRAPE.leadMax * DRAPE.span * D.man.tile * T.texel / len) : 0; return [eye[0] + lead[0] * k, eye[2] + lead[1] * k]; };
    D.man.tiers.forEach((T, i) => {
      const win = drapeWindow(D.man, T, ...aim(T), D.wins[i]), was = D.wins[i];
      if (was && was.tx0 === win.tx0 && was.ty0 === win.ty0) return;
      moved = true; D.wins[i] = win;
      const stale = [], n = DRAPE.span, held = new Map(drapeTiles(D.man, T, win).map((t) => [t.slot, t]));
      for (let k = 0; k < n * n; k++) {
        const sl = slotAt(D, i, k), t = held.get(k), key = t?.key ?? null;
        if (sl.key === key) continue;
        if (sl.state === 'landed') { stale.push(k); stats.drape.tiles--; }
        sl.since = D.generation; sl.key = key; sl.state = key ? 'wanted' : 'empty';
      }
      clearSlots(D, i, stale);
      terrain.setDrapeTier(i, drapeRecord(D.man, T, i, win, held.size > 0));
    });
    if (!moved) return;
    D.generation++;
    D.order = drapeOrder(D.man, D.wins, ...aim(D.man.tiers[0])).filter((t) => D.slots[t.tier][t.slot].state === 'wanted');
    for (const t of D.order) t.since = D.slots[t.tier][t.slot].since;
    stats.drape.tilesTotal = D.slots.reduce((s, L) => s + L.filter((sl) => sl?.key).length, 0);
    stats.drape.loadMs = null; D.t0 ??= performance.now();
    kickDrape(D);
    drapeSettled();   // (a move that asked for no new tile)
  }
  // the fetches: DRAPE.lanes in flight, the next wanted tile of the order each time one ends
  function kickDrape(D) {
    while (drape === D && D.flying < DRAPE.lanes && D.order.length) {
      const pick = nextDrapeTile(D.order, D.eye, D.fwd, ++D.requests % DRAPE.lanes === 0);
      const [t] = D.order.splice(pick, 1), sl = D.slots[t.tier][t.slot];
      if (sl.key !== t.key || sl.state !== 'wanted') continue;
      sl.state = 'flying'; D.flying++;
      fetchImage(new URL(drapeTileUrl(D.man.tiers[t.tier], t), document.baseURI).href, 1, D.man.alpha === 'straight').then((msg) => {   // (straight colour: premultiplied as it decodes)
        if (drape !== D) return;
        if (msg.w !== DRAPE.tile || msg.h !== DRAPE.tile) throw new Error(`drape tile ${D.man.tiers[t.tier].name} ${t.key}: ${msg.w}×${msg.h}, expected ${DRAPE.tile}²`);
        stats.drape.bytes += msg.bytes;
        if (sl.key !== t.key) return;   // (its place went to another tile while it flew)
        sl.state = 'queued';
        queue.push({ kind: 'drape', drape: D.gen, slot: sl, key: t.key, tex: D.tex, bgs: D.bgs, mips: D.mips, x: t.px, y: t.py, layer: DRAPE.layer0 + t.tier, w: msg.w, h: msg.h, data: msg.data });
      }).catch((e) => { errors.push(`ground drape: ${e?.message ?? e}`); if (sl.key === t.key) sl.state = 'empty'; }).finally(() => { D.flying--; if (drape === D) { kickDrape(D); drapeSettled(); } });
    }
  }
  // every tile of the windows landed: the stream's time from the entry (or from the windows' first move since they were last whole)
  function drapeSettled() {
    const D = drape;
    if (!D || D.flying || D.order.length || D.slots.some((L) => L.some((sl) => sl?.state === 'queued' || sl?.state === 'flying' || sl?.state === 'wanted'))) return;
    if (stats.drape.loadMs == null) { stats.drape.loadMs = +(performance.now() - D.t0).toFixed(1); D.t0 = null; }
  }
  // air mode entered (a desktop's full set): the drape's array made, its windows round the eye, their tiles streaming; resolves when the
  // windows' tiles are all fetched (a capture then pumps them in). Asked again while it lives (a capture, once its flight has a place):
  // the windows put round that eye, and the same wait
  const drapeFetched = (D) => new Promise((ok) => { const tick = () => { if (drape !== D || (!D.flying && !D.order.length)) ok(); else setTimeout(tick, 8); }; tick(); });
  function loadDrape(eye) {
    if (variant !== 'full' || !photo) return Promise.resolve();
    if (drapeP) return drapeP.then(() => { const D = drape; if (!D) return null; aimDrape(D, eye); return drapeFetched(D); });
    const ask = ++drapeAsk, t0 = performance.now();
    return (drapeP = (async () => {
      drapeMan ??= await fetch(new URL(DRAPE.manifest, document.baseURI).href).then((r) => { if (!r.ok) throw new Error(`${DRAPE.manifest}: ${r.status}`); return r.json(); });
      if (ask !== drapeAsk) return;
      stats.drape = { on: true, tiers: drapeMan.tiers.length, tiles: 0, tilesTotal: 0, bytes: 0, loadMs: null, cleared: 0, gpuBytes: drapeGpuBytes(drapeMan.tiers.length) };
      const D = makeDrape(drapeMan, ask);
      D.t0 = t0;
      aimDrape(D, eye);
      await drapeFetched(D);
    })().catch((e) => { if (ask === drapeAsk) drapeP = null; errors.push(`ground drape: ${e?.message ?? e}`); }));
  }
  // the flight's frame at the clock's t (s): the aim moved ahead of the eye by the mean of its velocity (over DRAPE.tauS s: a
  // thermal's circles average to the eye itself; a cut to another place starts the mean again), and the windows after it
  function steerDrape(eye, t, fwd) {
    const D = drape;
    if (!D) return;
    const dt = t - (D.t ?? t), dx = eye[0] - (D.eye?.[0] ?? eye[0]), dz = eye[2] - (D.eye?.[2] ?? eye[2]);
    D.t = t; D.fwd = fwd; D.eye = [eye[0], 0, eye[2]];
    if (dt > 0 && dt < 1 && Math.hypot(dx, dz) < DRAPE.cutM) { const k = 1 - Math.exp(-dt / DRAPE.tauS); D.lead[0] += (dx / dt - D.lead[0]) * k; D.lead[1] += (dz / dt - D.lead[1]) * k; }
    else if (dt !== 0) D.lead = [0, 0];
    aimDrape(D, eye, [D.lead[0] * DRAPE.leadS, D.lead[1] * DRAPE.leadS]);
  }
  // air mode left: the base bound again, the drape's records off, its array freed a second later (the frame being encoded still reads it)
  function dropDrape() {
    drapeAsk++; drapeP = null;
    if (!drape) return;
    const old = drape;
    drape = null;
    old.man.tiers.forEach((T, i) => terrain.setDrapeTier(i, drapeRecord(old.man, T, i, old.wins[i], false)));
    terrain.setLook({ drape: 0 });
    terrain.attach({ photo: view(photoTex, 0, pmips) });
    stats.drape.on = false;
    setTimeout(() => { old.tex.destroy(); old.blank.destroy(); }, 1000);
  }
  let loading = null;
  return {
    loadDrape, steerDrape, dropDrape,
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
