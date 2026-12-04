// The live chart's ground bake (Phase 2a): v2/ui/chart/ground.js run over the game's own terrain (v1's heightAt: the
// lidar land, the multibeam bed with the carved entrance channel, the full grid set, identical to v2's height field once its full grids
// are in) at the phones' size, in the one palette (ground.js PALETTE: sunlit). Writes
//   v2/assets/chart/emerald-bay-sunlit.webp                       the phones' ground (and every device's first paint), GROUND.shipW wide
//   v2/ui/chart/groundData.js                                       GROUND_BAKE: the box, the size, each palette's raw-pixel sha-256 and
//                                                                   its WebP's sha-256 and bytes, the soundings
//   v2/assets/chart/<sheet>-sunlit.webp                             the sheets past the bay (ground.js SHEETS: lake, south), over the
//                                                                   lake-wide grids with South Lake's own level (terrain/south) in them
//   v2/ui/chart/sheetData.js                                        SHEET_BAKE: each sheet's box, size, shas and bytes (the south's soundings)
//   v2/assets/chart/wide-phone-sunlit.webp                          the phones' far ground past the extent (ground.js WIDE): the lake grid
//                                                                   muted, faded into the paper, box-filtered to WIDE.phoneMpp (WIDE_BAKE)
//   v2/assets/chart/far-sunlit.webp, far-tablet-sunlit.webp         the far ground to a 32:9 window's edge (ground.js FAR) from the grids
//                                                                   tools/terrain/build_far.py writes into .cache/terrain/far/ (git-ignored;
//                                                                   FAR_BAKE). Without them the bake keeps the files and --check checks
//                                                                   the files against FAR_BAKE only
// The bay's ground is baked from the game's terrain as before (its pixels and WebPs unchanged); the sheets from a sampler with the
// south level added (it lies east of the bay's box, so the bay's heights are the same either way).
// Deterministic: the same terrain and code give the same pixels (the raw sha); the WebP is cwebp's encoding of them.
//   node tools/v2-chart-bake.mjs            bake, encode (cwebp), write
//   node tools/v2-chart-bake.mjs --check    exit 1 if the committed bake is stale (pixels, WebPs or soundings); no encoder needed
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GROUND, SHEETS, WIDE, FAR, EXTENT, PALETTE, bakeGround, smoothShelf, bakeFar, groundSize, soundings, muteFar, shrink, seamBand, finishPatch } from '../v2/ui/chart/ground.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = resolve(ROOT, 'v2/ui/chart/groundData.js');
export const WEBP = (p, sheet = 'emerald-bay') => resolve(ROOT, `v2/assets/chart/${sheet}-${p}.webp`);
export const SHEET_DATA = resolve(ROOT, 'v2/ui/chart/sheetData.js');
export const SHIP_MPP = (GROUND.box.x1 - GROUND.box.x0) / GROUND.shipW;
const QUALITY = 72;   // cwebp -q
const FAR_QUALITY = 56;   // the far ground's: seen, never visited (smooths the cover's speckle; 130 kB at 48 m)
export const FAR_DIR = resolve(ROOT, '.cache/terrain/far');
const PALETTES = [PALETTE];
const sha = (b) => createHash('sha256').update(b).digest('hex');

// the raw bake of the palette and the soundings (the check's half: no encoder)
export async function bakeRaw() {
  const { heightAt } = await import('../src/sim/terrain.js');
  const out = {};
  for (const p of PALETTES) { const g = bakeGround({ heightAt, mpp: SHIP_MPP, palette: p }); out[p] = { ...g, sha: sha(g.data) }; }
  return { ...out, soundings: soundings(heightAt) };
}

// the sampler the sheets are baked from: the game's grids (terrain/tahoe.json) with South Lake's level (the region table's south-lake
// row: terrain/south) set in before the basin's, finest first, as the page holds it on a south start
export async function sheetHeightAt() { return (await sheetSampler()).height; }
export async function sheetSampler() {
  const { loadTerrain, makeSampler } = await import('../src/sim/terrain-data.js');
  const { CURRENT_WATERS } = await import('../src/sim/waters/current.js');
  const { regionLevels } = await import('../v2/terrain/region.js');
  const base = await loadTerrain('full', CURRENT_WATERS), levels = [...base.levels];
  for (const L of regionLevels(CURRENT_WATERS)) {
    const dir = `${CURRENT_WATERS.terrain.dir}/${L.dir}`;
    const r = await loadTerrain('full', { ...CURRENT_WATERS, terrain: { ...CURRENT_WATERS.terrain, dir, full: L.full } });
    levels.splice(levels.findIndex((q) => q.step > r.levels[0].step), 0, ...r.levels);
  }
  return { ...makeSampler({ manifest: base.manifest, levels }), levels };
}
// true where no level finer than the lake grid (32 m) holds the point: the lake grid's own bed, with the survey's filled gaps
export const coarseOnly = (levels, step = 32) => {
  const fine = levels.filter((L) => L.step < step);
  return (x, z) => !fine.some((L) => x > L.x0 && x < L.x0 + (L.w - 1) * L.step && z > L.z0 && z < L.z0 + (L.h - 1) * L.step);
};
// the detail sheets' edges: alpha ramps from 0 at the sheet's edge to 1 over px pixels (smoothstep), so no rectangle shows on the sheet under it
export const FEATHER_PX = 48;
export function featherEdges(data, w, h, px) {
  const ramp = (d) => { const t = Math.min(1, d / px); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = ramp(Math.min(x + 0.5, y + 0.5, w - x - 0.5, h - y - 0.5));
    if (a < 1) data[(y * w + x) * 4 + 3] = Math.round(255 * a);
  }
}
// the raw bake of every sheet (the south's soundings with it)
export async function bakeSheetsRaw() {
  const smp = await sheetSampler(), heightAt = smp.height, paint = smoothShelf(heightAt, coarseOnly(smp.levels)), out = {};
  for (const S of Object.values(SHEETS)) {
    out[S.id] = { soundings: S.lazy && S.soundings !== false ? soundings(heightAt, { box: S.box }) : [] };
    for (const p of PALETTES) {
      const g = bakeGround({ heightAt: paint, mpp: S.mpp, palette: p, box: S.box });   // the lake grid's filled shelf smoothed (ground.js smoothShelf)
      if (S.mpp < SHEETS.lake.mpp) featherEdges(g.data, g.w, g.h, FEATHER_PX);   // a detail sheet melts into the coarser sheet under it
      out[S.id][p] = { ...g, sha: sha(g.data) };
    }
  }
  out.wide = wideRaw(heightAt);
  out.far = farRaw();
  out.patches = patchesRaw();
  return out;
}
// the far ground from build_far.py's grids: the desktop's 48 m raster and the tablet's 96 m (the same, box-filtered); null without them
const FAR_IDS = Object.freeze({ full: 'far', mid: 'far-tablet' });
export function farRaw(dir = FAR_DIR) {
  if (!existsSync(resolve(dir, 'far.json'))) return null;
  const J = JSON.parse(readFileSync(resolve(dir, 'far.json'), 'utf8'));
  if (J.mpp !== FAR.mpp || JSON.stringify(J.box) !== JSON.stringify(FAR.box)) throw new Error(`far grids: box or mpp differ from ground.js FAR (rebuild: tools/terrain/build_far.py)`);
  const hb = readFileSync(resolve(dir, 'far-h.f32')), hgt = new Float32Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + J.w * J.h * 4));
  const cls = new Uint8Array(readFileSync(resolve(dir, 'far-c.u8')));
  const data = bakeFar({ hgt, cls, w: J.w, h: J.h });
  muteFar(data, J.w, J.h, { box: FAR.box, mpp: FAR.mpp, fadeM: FAR.fadeM });
  const seam = Object.fromEntries(['e', 'w'].map((side) => { const b = seamBand(data, cls, J.w, J.h, side); return [side, { ...b, sha: sha(b.data) }]; }));
  const n = Math.round(FAR.tabletMpp / FAR.mpp), s = shrink(data, J.w, J.h, n);
  const mbox = { x0: FAR.box.x0, z0: FAR.box.z0, x1: FAR.box.x0 + s.w * FAR.tabletMpp, z1: FAR.box.z0 + s.h * FAR.tabletMpp };
  return { full: { w: J.w, h: J.h, data, mpp: FAR.mpp, box: FAR.box, sha: sha(data) }, mid: { ...s, mpp: FAR.tabletMpp, box: mbox, sha: sha(s.data) }, seam };
}
// the ski resorts' sharp ground (build_far.py --patches): one raster a resort with grids, painted and finished; {} without them
export function patchesRaw(dir = FAR_DIR) {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((n) => /^patch-[a-z-]+\.json$/.test(n)).sort()) {
    const J = JSON.parse(readFileSync(resolve(dir, f), 'utf8')), id = J.id;
    const hb = readFileSync(resolve(dir, `patch-${id}-h.f32`)), hgt = new Float32Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + J.w * J.h * 4));
    const cls = new Uint8Array(readFileSync(resolve(dir, `patch-${id}-c.u8`)));
    const data = finishPatch(bakeFar({ hgt, cls, w: J.w, h: J.h, mpp: J.mpp, box: J.box, nearSoftM: 24 }), cls, J.w, J.h, { box: J.box, mpp: J.mpp });
    out[id] = { w: J.w, h: J.h, mpp: J.mpp, box: J.box, data, sha: sha(data) };
  }
  return out;
}
// the far ground: the desktop's raster (muted, faded) and the phone's (the same, box-filtered)
const WIDE_IDS = Object.freeze({ phone: 'wide-phone' });
// Lake Tahoe lies inside the extent; past it a height at or under the lake's surface is low land the grid clamped to 0.05 m (Carson
// Valley, Truckee), not water: it is printed as flat land 3 m up (a buff between the palette's sand and sage, no coast line round it; no water mask in phase 1)
export function wideRaw(heightAt0) {
  const E = EXTENT.box, heightAt = (x, z) => { const h = heightAt0(x, z); return x < E.x0 || x > E.x1 || z < E.z0 || z > E.z1 ? (h <= 0.1 ? 3 : h) : h; };
  const g = bakeGround({ heightAt, mpp: WIDE.mpp, palette: PALETTE, box: WIDE.box });
  muteFar(g.data, g.w, g.h);
  const n = Math.round(WIDE.phoneMpp / WIDE.mpp), s = shrink(g.data, g.w, g.h, n);
  const pbox = { x0: WIDE.box.x0, z0: WIDE.box.z0, x1: WIDE.box.x0 + s.w * WIDE.phoneMpp, z1: WIDE.box.z0 + s.h * WIDE.phoneMpp };
  return { desk: { ...g, box: WIDE.box, sha: sha(g.data) }, phone: { ...s, mpp: WIDE.phoneMpp, box: pbox, sha: sha(s.data) } };
}
export function sheetText(raw, webps) {
  const B = {};
  for (const S of Object.values(SHEETS)) {
    const { w, h } = groundSize(S.mpp, S.box), r = raw[S.id], wp = webps[S.id];
    B[S.id] = { box: S.box, w, h, mpp: S.mpp, ...Object.fromEntries(PALETTES.map((p) => [p, { sha: r[p].sha, webp: wp[p].sha, bytes: wp[p].bytes }])), soundings: r.soundings };
  }
  return `// The chart's sheets past the bay (tools/v2-chart-bake.mjs; v2/ui/chart/ground.js SHEETS over the lake-wide grids and South Lake's
// level). Do not edit by hand. Per sheet: box (world m), w × h px at mpp m a pixel, each palette's raw-pixel sha-256, its WebP's sha-256
// and bytes (v2/assets/chart/<sheet>-<palette>.webp); soundings: [x, z, depth m] for the closest zoom (a lazy sheet's, drawn once it is in).
export const SHEET_BAKE = ${JSON.stringify(B)};
// The phones' far ground past the extent (ground.js WIDE): its box, size, raw-pixel sha-256, WebP sha-256 and bytes
// (v2/assets/chart/wide-phone-sunlit.webp).
export const WIDE_BAKE = ${JSON.stringify(wideText(raw.wide, webps.wide))};
// The far ground to a 32:9 window's edge (ground.js FAR, from tools/terrain/build_far.py's grids): full (a desktop, 48 m) and mid
// (a tablet, 96 m), the same fields (v2/assets/chart/far-sunlit.webp, far-tablet-sunlit.webp).
export const FAR_BAKE = ${JSON.stringify(webps.farBake)};
// The seam bands at the extent's west and east edges (ground.js SEAM, seamBand: the far ground fading over the sheets) and the ski
// resorts' sharp ground patches (ground.js finishPatch, from build_far.py --patches; v2/assets/chart/far-seam-<e|w>-sunlit.webp,
// patch-<resort>-sunlit.webp), the same fields.
export const SEAM_BAKE = ${JSON.stringify(webps.seamBake)};
export const PATCH_BAKE = ${JSON.stringify(webps.patchBake)};
`;
}
const farText = (r, wp) => Object.fromEntries(Object.keys(FAR_IDS).map((k) => [k, { box: r[k].box, w: r[k].w, h: r[k].h, mpp: r[k].mpp, sha: r[k].sha, webp: wp[k].sha, bytes: wp[k].bytes }]));
const wideText = (r, wp) => Object.fromEntries(Object.keys(WIDE_IDS).map((k) => [k, { box: r[k].box, w: r[k].w, h: r[k].h, mpp: r[k].mpp, sha: r[k].sha, webp: wp[k].sha, bytes: wp[k].bytes }]));
export async function staleSheets(raw = null) {
  const r = raw ?? await bakeSheetsRaw();
  if (!existsSync(SHEET_DATA)) return ['sheets'];
  const { SHEET_BAKE: B } = await import(`${SHEET_DATA}?t=${Date.now()}`);
  const bad = [];
  for (const S of Object.values(SHEETS)) {
    const b = B[S.id];
    if (!b) { bad.push(`${S.id} sheet`); continue; }
    for (const p of PALETTES) {
      if (b[p]?.sha !== r[S.id][p].sha) bad.push(`${S.id} ${p} pixels`);
      const f = WEBP(p, S.id);
      if (!existsSync(f) || sha(readFileSync(f)) !== b[p]?.webp) bad.push(`${S.id} ${p} webp`);
    }
    const { w, h } = groundSize(S.mpp, S.box);
    if (b.w !== w || b.h !== h || b.mpp !== S.mpp || JSON.stringify(b.box) !== JSON.stringify(S.box)) bad.push(`${S.id} size`);
    if (JSON.stringify(b.soundings) !== JSON.stringify(r[S.id].soundings)) bad.push(`${S.id} soundings`);
  }
  const { WIDE_BAKE: Wb } = await import(`${SHEET_DATA}?t=${Date.now()}`);
  for (const [k, id] of Object.entries(WIDE_IDS)) {
    const b = Wb?.[k], q = r.wide[k];
    if (!b) { bad.push(`${id} sheet`); continue; }
    if (b.sha !== q.sha) bad.push(`${id} pixels`);
    const f = WEBP(PALETTE, id);
    if (!existsSync(f) || sha(readFileSync(f)) !== b.webp) bad.push(`${id} webp`);
    if (b.w !== q.w || b.h !== q.h || b.mpp !== q.mpp || JSON.stringify(b.box) !== JSON.stringify(q.box)) bad.push(`${id} size`);
  }
  // the far ground: its files against FAR_BAKE always; its pixels too when build_far.py's grids are here
  const { FAR_BAKE: Fb } = await import(`${SHEET_DATA}?t=${Date.now()}`);
  for (const [k, id] of Object.entries(FAR_IDS)) {
    const b = Fb?.[k];
    if (!b) { bad.push(`${id} sheet`); continue; }
    const f = WEBP(PALETTE, id);
    if (!existsSync(f) || sha(readFileSync(f)) !== b.webp) bad.push(`${id} webp`);
    if (b.mpp !== (k === 'full' ? FAR.mpp : FAR.tabletMpp) || b.box.x0 !== FAR.box.x0 || b.box.z0 !== FAR.box.z0) bad.push(`${id} size`);
    if (r.far && b.sha !== r.far[k].sha) bad.push(`${id} pixels`);
  }
  if (!r.far) console.log('far ground: no grids in .cache/terrain/far (tools/terrain/build_far.py): checked its files only');
  // the seam bands and the resorts' patches: their files against the bake; their pixels when the grids are here
  const { SEAM_BAKE: Sb, PATCH_BAKE: Pb } = await import(`${SHEET_DATA}?t=${Date.now()}`);
  for (const [k, b] of [...Object.entries(Sb ?? {}).map(([k, b]) => [`far-seam-${k}`, b, r.far?.seam?.[k]]), ...Object.entries(Pb ?? {}).map(([k, b]) => [`patch-${k}`, b, r.patches?.[k]])].map(([k, b, q]) => [k, { b, q }])) {
    const f = WEBP(PALETTE, k);
    if (!existsSync(f) || sha(readFileSync(f)) !== b.b.webp) bad.push(`${k} webp`);
    if (b.q && b.q.sha !== b.b.sha) bad.push(`${k} pixels`);
  }
  if (!Sb || !Pb) bad.push('seam or patch bake');
  return bad;
}

export const patchAsset = (id) => `patch-${id}-${PALETTE}.webp`;   // a resort's patch file in v2/assets/chart
// one raster with alpha (a seam band, a patch) to its WebP: { box, w, h, mpp, sha, webp, bytes }
function encodeRaw(g, id, PNG, tmp) {
  const png = new PNG({ width: g.w, height: g.h });
  png.data = Buffer.from(g.data.buffer, g.data.byteOffset, g.data.byteLength);
  const src = resolve(tmp, `${id}.png`);
  writeFileSync(src, PNG.sync.write(png));
  execFileSync('cwebp', ['-quiet', '-q', String(FAR_QUALITY + 4), '-alpha_q', '70', '-m', '6', '-metadata', 'none', src, '-o', WEBP(PALETTE, id)]);
  const b = readFileSync(WEBP(PALETTE, id));
  console.log(`${id}: ${g.w} × ${g.h}, ${(b.length / 1024).toFixed(1)} kB`);
  return { box: g.box, w: g.w, h: g.h, mpp: g.mpp, sha: g.sha, webp: sha(b), bytes: b.length };
}

export function dataText(raw, webps) {
  const { w, h } = groundSize(SHIP_MPP);
  const B = { box: GROUND.box, w, h, mpp: SHIP_MPP,
    ...Object.fromEntries(PALETTES.map((p) => [p, { sha: raw[p].sha, webp: webps[p].sha, bytes: webps[p].bytes }])),
    soundings: raw.soundings };
  return `// The live chart's baked ground (tools/v2-chart-bake.mjs; v2/ui/chart/ground.js over the game's terrain). Do not edit by hand.
// box: world m (x east, z south, Fannette Island's summit 0, 0); w × h px at mpp m a pixel; each palette's raw-pixel sha-256, its WebP's
// sha-256 and bytes (v2/assets/chart/emerald-bay-sunlit.webp); soundings: [x, z, depth m] for the closest zoom.
export const GROUND_BAKE = ${JSON.stringify(B)};
`;
}

// the committed bake against a fresh one: [] when current, else the stale parts
export async function staleParts(raw = null) {
  const r = raw ?? await bakeRaw();
  const { GROUND_BAKE: B } = await import(`${DATA}?t=${Date.now()}`);
  const bad = [];
  for (const p of PALETTES) {
    if (B[p]?.sha !== r[p].sha) bad.push(`${p} pixels`);
    const f = WEBP(p);
    if (!existsSync(f) || sha(readFileSync(f)) !== B[p]?.webp) bad.push(`${p} webp`);
  }
  if (JSON.stringify(B.soundings) !== JSON.stringify(r.soundings)) bad.push('soundings');
  const { w, h } = groundSize(SHIP_MPP);
  if (B.w !== w || B.h !== h || JSON.stringify(B.box) !== JSON.stringify(GROUND.box)) bad.push('size');
  return bad;
}

async function main() {
  if (process.argv.includes('--check')) {
    const bad = [...await staleParts(), ...await staleSheets()];
    if (bad.length) { console.error(`the chart's ground is stale (${bad.join(', ')}): node tools/v2-chart-bake.mjs`); process.exit(1); }
    console.log('chart ground current');
    return;
  }
  const { PNG } = await import('pngjs');
  const raw = await bakeRaw();
  const tmp = resolve(ROOT, 'renders/live-chart/tmp');
  mkdirSync(tmp, { recursive: true }); mkdirSync(dirname(WEBP(PALETTE)), { recursive: true });
  // the bay's ground: re-encoded only when its pixels or files changed (a current bake keeps its WebPs' bytes as they are)
  if ((await staleParts(raw)).length) {
  const webps = {};
  for (const p of PALETTES) {
    const g = raw[p], png = new PNG({ width: g.w, height: g.h });
    png.data = Buffer.from(g.data.buffer, g.data.byteOffset, g.data.byteLength);
    const src = resolve(tmp, `ground-${p}.png`);
    writeFileSync(src, PNG.sync.write(png));
    execFileSync('cwebp', ['-quiet', '-q', String(QUALITY), '-m', '6', '-metadata', 'none', src, '-o', WEBP(p)]);
    const b = readFileSync(WEBP(p));
    webps[p] = { sha: sha(b), bytes: b.length };
    console.log(`bay ${p}: ${g.w} × ${g.h}, ${(b.length / 1024).toFixed(1)} kB`);
  }
  writeFileSync(DATA, dataText(raw, webps));
  console.log(`wrote ${DATA}: ${raw.soundings.length} soundings`);
  } else console.log('the bay\'s ground is current: its WebPs and data kept');
  // the sheets past the bay
  const sraw = await bakeSheetsRaw(), swebps = {};
  for (const S of Object.values(SHEETS)) {
    swebps[S.id] = {};
    for (const p of PALETTES) {
      const g = sraw[S.id][p], png = new PNG({ width: g.w, height: g.h });
      png.data = Buffer.from(g.data.buffer, g.data.byteOffset, g.data.byteLength);
      const src = resolve(tmp, `${S.id}-${p}.png`);
      writeFileSync(src, PNG.sync.write(png));
      execFileSync('cwebp', ['-quiet', '-q', String(QUALITY), '-m', '6', '-metadata', 'none', src, '-o', WEBP(p, S.id)]);
      const b = readFileSync(WEBP(p, S.id));
      swebps[S.id][p] = { sha: sha(b), bytes: b.length };
      console.log(`${S.id} ${p}: ${g.w} × ${g.h}, ${(b.length / 1024).toFixed(1)} kB`);
    }
  }
  // the far ground, desk and phone
  swebps.wide = {};
  for (const [k, id] of Object.entries(WIDE_IDS)) {
    const g = sraw.wide[k], png = new PNG({ width: g.w, height: g.h });
    png.data = Buffer.from(g.data.buffer, g.data.byteOffset, g.data.byteLength);
    const src = resolve(tmp, `${id}.png`);
    writeFileSync(src, PNG.sync.write(png));
    execFileSync('cwebp', ['-quiet', '-q', String(QUALITY), '-m', '6', '-metadata', 'none', src, '-o', WEBP(PALETTE, id)]);
    const b = readFileSync(WEBP(PALETTE, id));
    swebps.wide[k] = { sha: sha(b), bytes: b.length };
    console.log(`${id}: ${g.w} × ${g.h}, ${(b.length / 1024).toFixed(1)} kB`);
  }
  // the far ground (only with build_far.py's grids; else its files and FAR_BAKE stay as they are)
  if (sraw.far) {
    const fw = {};
    for (const [k, id] of Object.entries(FAR_IDS)) {
      const g = sraw.far[k], png = new PNG({ width: g.w, height: g.h });
      png.data = Buffer.from(g.data.buffer, g.data.byteOffset, g.data.byteLength);
      const src = resolve(tmp, `${id}.png`);
      writeFileSync(src, PNG.sync.write(png));
      execFileSync('cwebp', ['-quiet', '-q', String(FAR_QUALITY), '-m', '6', '-metadata', 'none', src, '-o', WEBP(PALETTE, id)]);
      const b = readFileSync(WEBP(PALETTE, id));
      fw[k] = { sha: sha(b), bytes: b.length };
      console.log(`${id}: ${g.w} × ${g.h}, ${(b.length / 1024).toFixed(1)} kB`);
    }
    swebps.farBake = farText(sraw.far, fw);
    swebps.seamBake = {};
    for (const side of ['e', 'w']) swebps.seamBake[side] = encodeRaw(sraw.far.seam[side], `far-seam-${side}`, PNG, tmp);
  } else {
    swebps.farBake = (await import(`${SHEET_DATA}?t=${Date.now()}`)).FAR_BAKE ?? null;
    swebps.seamBake = (await import(`${SHEET_DATA}?t=${Date.now()}`)).SEAM_BAKE ?? null;
    console.log('far ground: no grids in .cache/terrain/far: its files and FAR_BAKE kept');
  }
  // the resorts' patches (only those with grids; the others keep their files and rows)
  const prev = (await import(`${SHEET_DATA}?t=${Date.now()}`)).PATCH_BAKE ?? {};
  swebps.patchBake = Object.fromEntries(Object.entries(prev).map(([id, b]) => [id, { ...b, asset: patchAsset(id) }]));   // asset: its file (liveChart.js loads it by the row)
  for (const [id, g] of Object.entries(sraw.patches)) swebps.patchBake[id] = { ...encodeRaw(g, `patch-${id}`, PNG, tmp), asset: patchAsset(id) };
  if (process.argv.includes('--keep-png')) console.log(`PNGs kept in ${tmp}`); else rmSync(tmp, { recursive: true, force: true });
  writeFileSync(SHEET_DATA, sheetText(sraw, swebps));
  console.log(`wrote ${SHEET_DATA}: ${Object.keys(sraw).join(', ')}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
