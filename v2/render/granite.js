// The granite boulders (a shared boulder kind a region opts into; Sand Harbor first): scanned boulders (Poly Haven's CC0 Namaqualand
// boulder scans 02-06, rounded weathered granite: tools/boulders/bake_lods.py decimates each to three LODs, tools/boulders/pack.py
// packs them, v2/assets/boulders/) instanced at a region's boulder rows, each with its own scale, turn, tilt and squash, so piles
// read as stacked blocks, not repeats. The scans' colour is not used: the detail atlas carries their grain, cracks and baked
// occlusion in grey, and the shader colours them the region's granite (Sand Harbor: pale grey-white, the park's photos), with a
// contact shade at the base, a rust stain in a band above the water and the wet line at the waterline. Lit as the tea house's
// stone is (render/landmarks.js litTea: the sun through the transmittance, the terrain's shadow, the sky toward neutral, the air,
// the clouds in front). LOD by distance on the CPU (a few hundred instances: one bucket write when the eye moves). Lazy: a page
// fetches the two files only for a start on a region that opts in (graniteFor).
//   GRANITE                         the LOD distances, the colours, the sites (levelKey → its rows)
//   graniteFor(levelKey)            → the site, or null (no fetch)
//   decodeGranite(bytes)            → { variants: [{ height, lods: [{ pos, nrm, uv, idx }] }] } (pure)
//   graniteInstances(rows, nVar)    → [{ v, m: 12 floats (3x3 columns + position), tone, base, top }] (pure, deterministic)
//   createGranite({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, errors }) → G
//   G.load(site) fetch, decode and upload; G.update(eye) the LOD buckets; G.draw(pass, c) after the landmarks
import { ATMO_WGSL, SKY_READ, AP_READ } from './sky.js';
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';
import { SHORE_LIGHT_WGSL } from './towns.js';
import { MX_NOISE3_WGSL } from './landmarks.js';
import { MX_NOISE_WGSL } from './wake.js';
import { cellHash } from '../forest/scatter.js';
import { inflate } from '../terrain/decode.js';
import { WATER_K, WATER_B } from '../../src/sim/water-spectrum.js';   // the lake's absorption and backscatter (the terrain's bed uses the same)
import { BOULDERS as SAND_HARBOR_ROWS } from './places/sandHarborBoulders.js';

export const GRANITE_MESH = new URL('../assets/boulders/granite.gbm.gz', import.meta.url);
export const GRANITE_ATLAS = new URL('../assets/boulders/granite.webp', import.meta.url);
export const GRANITE = Object.freeze({
  lodM: Object.freeze([90, 240]),   // m: LOD0 nearer than the first, LOD1 to the second, LOD2 past it (a 2 m block at 240 m is 12 px: its 160 triangles hold its outline; LOD1's 600 read as cut facets on a 4 m block inside 90 m)
  moveM: 3,                         // m: the buckets are rebuilt when the eye moves this far
  tilt: 0.16,                       // rad: the most a block leans
  squash: Object.freeze([0.75, 1.15]),   // its height × this (one scan reads as several blocks)
  // the region's granite (linear): the lit face's pale grey-white and the cracks' grey (the park's photos: sunlit granite near white,
  // a cool grey in shade; no warm cast), the stain above the waterline and the wet darkening
  pale: Object.freeze([0.34, 0.336, 0.325]), dark: Object.freeze([0.075, 0.074, 0.071]),
  stain: Object.freeze([0.29, 0.235, 0.17]), wetK: 0.55,
  round: 0.65,                      // the share of the block's ellipsoid in its shading normal (the scan's facets keep the rest)
  sites: Object.freeze({ 'sand-harbor': Object.freeze({ id: 'sand-harbor', rows: SAND_HARBOR_ROWS }) }),
});
export const graniteFor = (levelKey, G = GRANITE) => G.sites[levelKey] ?? null;

// the packed meshes (tools/boulders/pack.py): 'GBM1', variants, lods; per variant its height, per LOD nv, ni, int16 positions / 20000,
// int8 normals (4 a vertex), uint16 UVs, uint16 indices (padded to 4 bytes)
export function decodeGranite(bytes) {
  const b = bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const dv = new DataView(b);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'GBM1') throw new Error('granite: not a GBM1 file');
  const nV = dv.getUint32(4, true), nL = dv.getUint32(8, true);
  let o = 12; const variants = [];
  for (let v = 0; v < nV; v++) {
    const height = dv.getFloat32(o, true); o += 4; const lods = [];
    for (let l = 0; l < nL; l++) {
      const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true); o += 8;
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint16Array(ni);
      for (let k = 0; k < nv * 3; k++) { pos[k] = dv.getInt16(o, true) / 20000; o += 2; }
      for (let k = 0; k < nv; k++) { for (let c = 0; c < 3; c++) nrm[3 * k + c] = dv.getInt8(o + c) / 127; o += 4; }
      for (let k = 0; k < nv * 2; k++) { uv[k] = dv.getUint16(o, true) / 65535; o += 2; }
      for (let k = 0; k < ni; k++) { idx[k] = dv.getUint16(o, true); o += 2; }
      if (ni % 2) o += 2;
      lods.push({ pos, nrm, uv, idx });
    }
    variants.push({ height, lods });
  }
  return { variants };
}

// a row [x, y (its centre, m over the lake), z, r, yaw, tone, cluster] → an instance: a variant by its hash, its radius r, its height
// squashed or stretched, a lean, turned by yaw; its base a fifth of its height into the ground the row was seated on
export function graniteInstances(rows, nVar, heights = null, G = GRANITE) {
  return rows.map(([x, y, z, r, yaw, tone], i) => {
    const k = Math.round(x * 5 + z * 11) + i;
    const v = Math.floor(cellHash(k, 1, 81) * nVar) % nVar;
    const sq = G.squash[0] + (G.squash[1] - G.squash[0]) * cellHash(k, 2, 82);
    const tx = (cellHash(k, 3, 83) * 2 - 1) * G.tilt, tz = (cellHash(k, 4, 84) * 2 - 1) * G.tilt;
    const h = (heights?.[v] ?? 1) * r * sq;
    const base = y + 0.3 * r - 0.2 * h;   // the row's ground (its centre sat 0.25-0.35 r under it), the block sunk a fifth of its height
    // R = Rz(tz) · Rx(tx) · Ry(yaw), then the scale (r, r·sq, r): columns of the 3x3
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz);
    const Ry = [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]], Rx = [[1, 0, 0], [0, cx, sx], [0, -sx, cx]], Rz = [[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]];   // column-major: [col][row]
    const mul = (A, B) => [0, 1, 2].map((c) => [0, 1, 2].map((rr) => A[0][rr] * B[c][0] + A[1][rr] * B[c][1] + A[2][rr] * B[c][2]));
    const Rm = mul(Rz, mul(Rx, Ry)), S = [r, r * sq, r];
    const m = [...Rm[0].map((q) => q * S[0]), ...Rm[1].map((q) => q * S[1]), ...Rm[2].map((q) => q * S[2]), x, base, z];
    return { v, m, tone, base, top: base + h, hv: heights?.[v] ?? 1 };
  });
}

const FLOATS = 8, STRIDE = FLOATS * 4;   // pos 3, normal 3, uv 2
const IFLOATS = 16;                      // the 3x3 columns (with the tone, the base, the top in w) and the position
export const GRANITE_WGSL = (fs, G = GRANITE) => {
  const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`;
  return `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
@group(2) @binding(0) var tShadowT: texture_depth_2d;
@group(2) @binding(1) var sShadowT: sampler_comparison;
${SHADOW_STRUCT}
@group(2) @binding(2) var<uniform> SH: Shadow;
@group(2) @binding(3) var tDetail: texture_2d<f32>;
@group(2) @binding(4) var sDetail: sampler;
${SHADOW_READ('tShadowT', 'sShadowT')}
${MX_NOISE_WGSL}
${MX_NOISE3_WGSL}
const W_K = ${v3(WATER_K)}; const W_RINF = ${v3(WATER_K.map((k, c) => WATER_B[c] / (2 * k)))};
const G_ROUND = ${G.round.toFixed(3)}; const G_PALE = ${v3(G.pale)}; const G_DARK = ${v3(G.dark)}; const G_STAIN = ${v3(G.stain)}; const G_WET = ${G.wetK.toFixed(3)};
struct VI { @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) c0: vec4f, @location(4) c1: vec4f, @location(5) c2: vec4f, @location(6) t: vec4f }
struct VO { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) k: vec4f, @location(4) nE: vec3f }
@vertex fn vs(v: VI) -> VO {
  let M = mat3x3f(v.c0.xyz, v.c1.xyz, v.c2.xyz);
  let w = M * v.p + v.t.xyz;
  var o: VO; o.pos = F.viewProj * vec4f(w, 1.0); o.world = w;
  let s2 = vec3f(dot(v.c0.xyz, v.c0.xyz), dot(v.c1.xyz, v.c1.xyz), dot(v.c2.xyz, v.c2.xyz));
  o.n = normalize(M * (v.n / s2));   // the inverse-transpose of R·S
  // the block's own rounded body: the normal of the ellipsoid through the scan (unit radius across, its height t.w up, centred at
  // 0.45 of it), so the light rolls round the whole block as weathered granite does, not facet by facet
  let hv = max(v.t.w, 0.2); let q = (v.p - vec3f(0.0, 0.45 * hv, 0.0)) / vec3f(1.0, 0.25 * hv * hv, 1.0);
  o.nE = normalize(M * (q / s2) + vec3f(0.0, 1e-5, 0.0));
  o.uv = v.uv; o.k = vec4f(v.c0.w, v.c1.w, v.c2.w, v.p.y);   // tone, base, top, the scan's own height up its body
  return o;
}
${SHORE_LIGHT_WGSL}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = v.world; let s = normalize(F.sun.xyz); let V = normalize(F.cam.xyz - p); let n = normalize(mix(normalize(v.n), normalize(v.nE), G_ROUND));
  let d = textureSample(tDetail, sDetail, v.uv).r;
  // the granite: the scan's grain between the cracks' grey and the pale face, a block's own tone (± 8 %), a slow mottling
  let dc = pow(d, 1.5);   // the cracks and the grain read (a flat pale block read as snow)
  var A = mix(G_DARK, G_PALE, dc) * (0.9 + 0.2 * v.k.x) * (0.86 + 0.14 * (mxNoise3(p * 0.35) * 0.5 + 0.5)) * (1.0 - 0.18 * smoothstep(0.35, 0.8, mxNoise3(p * 1.3) * 0.5 + 0.5));   // its tone, a slow mottling, lichen-dark patches
  // the contact shade where a block meets the sand or its neighbour (its lowest fifth), the stain in a ragged band above the water,
  // the wet line under the lap of the water (to about 0.3 m over the surface)
  let up = (p.y - v.k.y) / max(v.k.z - v.k.y, 0.05);
  A *= mix(0.42, 1.0, smoothstep(0.0, 0.25, up));
  // weathering: the tops and the open faces stained a pale buff by the iron in the feldspar (the park's photos: grey-white with warm
  // patches), the undersides and the crevices keeping the cool grey
  A = mix(A, A * vec3f(1.1, 1.0, 0.84), smoothstep(0.35, 0.8, mxNoise3(p * 0.22 + vec3f(5.0)) * 0.5 + 0.5) * smoothstep(-0.2, 0.6, n.y) * 0.8);
  let band = (1.0 - smoothstep(0.4, 1.6, p.y)) * smoothstep(-0.6, 0.0, p.y) * smoothstep(0.2, 0.6, mxNoise3(p * vec3f(0.6, 2.5, 0.6)) * 0.5 + 0.5);
  A = mix(A, G_STAIN * (0.6 + 0.6 * d), band * 0.45);
  let wet = 1.0 - smoothstep(0.12, 0.32 + 0.08 * mxNoise3(p * 1.7), p.y);
  // Concentrate oxidation along the scan's cracks. Lichen colonises
  // exposed faces above the wash, in connected patches across UV seams.
  let grain = mxNoise3(p*5.1 + vec3f(0.0,0.0,17.0));
  let crust = mxNoise3(p*1.25) + 0.36*grain;
  let lichen = smoothstep(0.23,0.51,crust) * smoothstep(0.45,1.7,p.y) * smoothstep(-0.35,0.15,n.y);
  A = mix(A, A*vec3f(0.51,0.50,0.34),lichen*0.86);
  A *= 1.0 + grain*0.22 - smoothstep(0.5,0.86,1.0-dc)*0.21;
  let stainLine = 1.0 - smoothstep(0.27,0.69,p.y + 0.14*crust);
  A *= mix(vec3f(1.0),vec3f(0.57,0.6,0.59),stainLine);
  A *= mix(1.0, G_WET, wet);
  let rough = mix(0.88, 0.45, wet);
  let nl = max(dot(n, s), 0.0);
  var shadow = 0.0; if (nl > 0.001) { shadow = shadowAt(p, nl); }
  let eSky = LIGHT.sky.rgb + nightLand();
  let eSun = sunLand(p, s) * nl * shadow;
  // the sky a block's face sees: half the dome on a side, little under an overhang, less toward the sand it sits in and a neighbour
  let skyAo = mix(0.38, 1.0, smoothstep(-0.7, 0.6, n.y)) * mix(0.6, 1.0, smoothstep(0.0, 0.35, up)) * mix(0.7, 1.0, dc);
  let sky = (skyIrr(n) + eSky * (0.5 + 0.5 * n.y)) * SKY_K * skyAo;
  let neutral = vec3f(dot(sky, vec3f(0.2126, 0.7152, 0.0722))) * vec3f(1.0, 1.0, 0.98);
  let spec = shoreSpec(n, V, s, A, rough, 0.0, eSun);
  var lit = A * (eSun + mix(sky, neutral, 0.85)) / PI + mix(spec, vec3f(dot(spec, vec3f(0.2126, 0.7152, 0.0722))), 0.85);
  // under the surface the lake's own column (src/sim/water-spectrum.js, the bed's numbers): the light down to the stone and the view
  // back up through the water are absorbed per channel, and the column's own glow takes their place (its deep colour, lit by the sun
  // and the sky), so a block's submerged shoulders sink into the turquoise, not a dry grey seen through glass
  if (p.y < 0.0) {
    let d = -p.y;
    // the view's way back up, bent at the surface (Snell, n 1.33): never flatter than 49 degrees off the vertical, so a block's shoulder
    // seen low across the water keeps its own dark wet stone under a short column (a long straight path made it pale glass)
    let cosT = sqrt(1.0 - (1.0 - V.y * V.y) / 1.769);
    let path = d * (1.0 + 1.0 / cosT);
    lit *= mix(1.0, 0.62, smoothstep(0.0, 0.5, d));   // the algae's dark film under the waterline (the photos: the blocks' feet dark under the turquoise)
    let T = exp(-W_K * path);
    let glow = W_RINF * (sunLand(vec3f(p.x, 0.0, p.z), s) * max(s.y, 0.0) + LIGHT.sky.rgb * SKY_K) / PI;
    lit = lit * T + glow * (1.0 - T);
  }
  var out = aerial(lit, v.pos.xy, p);
  let toP = p - F.cam.xyz; let dist = length(toP);
  if (dist * 0.001 > cloudDistKm(toP / max(dist, 1e-3))) { let k = stormKeyOver(cloudAt(toP / max(dist, 1e-3)), toP / max(dist, 1e-3)); out = out * k.a + k.rgb; }
  return vec4f(out, 1.0);
}`;
};

export function createGranite({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', errors = [], G = GRANITE }) {
  const FR = GPUShaderStage.FRAGMENT;
  const bgl = device.createBindGroupLayout({ label: 'granite', entries: [{ binding: 0, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 1, visibility: FR, sampler: { type: 'comparison' } },
    { binding: 2, visibility: FR, buffer: { type: 'uniform' } }, { binding: 3, visibility: FR, texture: { sampleType: 'float' } }, { binding: 4, visibility: FR, sampler: { type: 'filtering' } }] });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const buffers = [
    { arrayStride: STRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] },
    { arrayStride: IFLOATS * 4, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }, { shaderLocation: 4, offset: 16, format: 'float32x4' }, { shaderLocation: 5, offset: 32, format: 'float32x4' }, { shaderLocation: 6, offset: 48, format: 'float32x4' }] },
  ];
  let ready = false;
  const stats = { ready: false, bytes: 0, instances: 0, triangles: 0, buckets: 0, site: null, loadMs: null };
  let vbuf = null, ibuf = null, inst = null, bg = null, ranges = null, instances = null, idata = null, lastEye = null, draws = [];
  function pipeline() {
    if (ready) return;
    const mod = reg.shader('granite', GRANITE_WGSL(frameStruct, G));
    reg.add('granite', { layout, vertex: { module: mod, entryPoint: 'vs', buffers }, fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] },
      primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
    ready = true;
  }
  pipeline();   // declared with the others (the registry builds every pipeline once, at boot)
  async function load(site) {
    if (!site) return;
    const t0 = performance.now();
    try {
      const get = (u) => fetch(u.href).catch((e) => { throw new Error(`${u.href}: ${e?.message ?? e}`); });
      const [mr, ar] = await Promise.all([get(GRANITE_MESH), get(GRANITE_ATLAS)]);
      if (!mr.ok || !ar.ok) throw new Error(`granite: ${mr.status} ${ar.status}`);
      const gz = new Uint8Array(await mr.arrayBuffer());
      const raw = gz[0] === 0x1f && gz[1] === 0x8b ? await inflate(gz) : gz;   // a host may have inflated the .gz already (Content-Encoding)
      const blob = await ar.blob(); stats.bytes = gz.byteLength + blob.size;
      const { variants } = decodeGranite(raw);
      // one vertex array and one index array, a range per (variant, LOD)
      let nv = 0, ni = 0; for (const v of variants) for (const l of v.lods) { nv += l.pos.length / 3; ni += l.idx.length; }
      const V = new Float32Array(nv * FLOATS), I = new Uint32Array(ni); ranges = [];
      let vo = 0, io = 0;
      variants.forEach((v, vi) => { ranges[vi] = v.lods.map((l) => {
        const base = vo, first = io;
        for (let k = 0; k < l.pos.length / 3; k++, vo++) { const o = vo * FLOATS; V.set(l.pos.subarray(3 * k, 3 * k + 3), o); V.set(l.nrm.subarray(3 * k, 3 * k + 3), o + 3); V[o + 6] = l.uv[2 * k]; V[o + 7] = l.uv[2 * k + 1]; }
        for (const x of l.idx) I[io++] = base + x;
        return { first, count: l.idx.length };
      }); });
      vbuf = device.createBuffer({ label: 'granite-verts', size: V.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(vbuf, 0, V);
      ibuf = device.createBuffer({ label: 'granite-index', size: I.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(ibuf, 0, I);
      const bmp = await createImageBitmap(blob);
      const tex = device.createTexture({ label: 'granite-detail', size: [bmp.width, bmp.height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
      device.queue.copyExternalImageToTexture({ source: bmp }, { texture: tex }, [bmp.width, bmp.height]);
      const smp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
      bg = device.createBindGroup({ label: 'granite', layout: bgl, entries: [{ binding: 0, resource: shadow.view }, { binding: 1, resource: shadow.sampler }, { binding: 2, resource: { buffer: shadow.buffer } }, { binding: 3, resource: tex.createView() }, { binding: 4, resource: smp }] });
      instances = graniteInstances(site.rows, variants.length, variants.map((v) => v.height), G);
      idata = new Float32Array(instances.length * IFLOATS);
      inst = device.createBuffer({ label: 'granite-instances', size: idata.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      Object.assign(stats, { ready: true, instances: instances.length, site: site.id, loadMs: +(performance.now() - t0).toFixed(1) });
    } catch (e) { errors.push(`granite: ${e?.message ?? e}`); }
  }
  // the LOD buckets: each instance to (variant, LOD) by its distance, written grouped, one draw a bucket
  function update(eye) {
    if (!instances || !eye) return;
    if (lastEye && Math.hypot(eye[0] - lastEye[0], eye[1] - lastEye[1], eye[2] - lastEye[2]) < G.moveM) return;
    lastEye = [eye[0], eye[1], eye[2]];
    const nV = ranges.length, buckets = Array.from({ length: nV * 3 }, () => []);
    for (const b of instances) {
      const d = Math.hypot(b.m[9] - eye[0], b.m[10] - eye[1], b.m[11] - eye[2]);
      buckets[b.v * 3 + (d < G.lodM[0] ? 0 : d < G.lodM[1] ? 1 : 2)].push(b);
    }
    let k = 0; draws = []; let tris = 0;
    buckets.forEach((list, bi) => {
      if (!list.length) return;
      const first = k;
      for (const b of list) {
        const o = k * IFLOATS, m = b.m;
        idata[o] = m[0]; idata[o + 1] = m[1]; idata[o + 2] = m[2]; idata[o + 3] = b.tone;
        idata[o + 4] = m[3]; idata[o + 5] = m[4]; idata[o + 6] = m[5]; idata[o + 7] = b.base;
        idata[o + 8] = m[6]; idata[o + 9] = m[7]; idata[o + 10] = m[8]; idata[o + 11] = b.top;
        idata[o + 12] = m[9]; idata[o + 13] = m[10]; idata[o + 14] = m[11]; idata[o + 15] = b.hv;
        k++;
      }
      const r = ranges[Math.floor(bi / 3)][bi % 3];
      draws.push({ first: r.first, count: r.count, inst: list.length, firstInst: first });
      tris += r.count / 3 * list.length;
    });
    device.queue.writeBuffer(inst, 0, idata);
    stats.buckets = draws.length; stats.triangles = tris;
  }
  return {
    stats, load, update,
    draw(pass, c) {
      if (!bg || !draws.length) return;
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.setPipeline(reg.get('granite')); pass.setVertexBuffer(0, vbuf); pass.setVertexBuffer(1, inst); pass.setIndexBuffer(ibuf, 'uint32');
      for (const d of draws) { pass.drawIndexed(d.count, d.inst, d.first, 0, d.firstInst); c.calls++; c.triangles += d.count / 3 * d.inst; }
    },
  };
}
