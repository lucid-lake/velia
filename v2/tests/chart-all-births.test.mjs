// The chart's default view includes every birthplace (v2/ui/chart/chartModel.js frameBirthplaces, sheetWanted; ground.js SHEETS, PAPER;
// tools/v2-chart-bake.mjs): the first view of the card's map and the desktop's map frames the birthplaces of every region row (a fake
// extra region too) inside what the panel and the buttons leave, at every landscape size the page tests use; Off Ski Run is a pin on
// the paper, an edge pin only for a place past the paper; the sheets past the bay cover Emerald Bay to South Lake and are a fresh bake;
// the south's detail is fetched only near it; the bay's own art is byte for byte as before; the south's names are on the chart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { frameBirthplaces, clampView, chartView, buildPois, sheetWanted, layoutLabels, NAMES, SIZES, FRAME } from '../ui/chart/chartModel.js';
import { GROUND, SHEETS, PAPER, EXTENT } from '../ui/chart/ground.js';
import { GROUND_BAKE } from '../ui/chart/groundData.js';
import { SHEET_BAKE } from '../ui/chart/sheetData.js';
import { birthplaceRows, regionsOf } from '../sim/regions.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WATERS = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const BIRTHS = birthplaceRows(WATERS);
const sha = (f) => createHash('sha256').update(readFileSync(resolve(ROOT, f))).digest('hex');
// a fake extra region row: a cove 5 km off the south shore, inside the paper (it widens the frame) and a far one past it (an edge pin)
const FAKE = { id: 'fake-cove', region: 'fake-east', name: 'Fake cove', x: 9000, z: -5200, why: 'A test.' };
const FAR = { id: 'fake-far', region: 'fake-north', name: 'Fake far', x: 3000, z: -40000, why: 'A test.' };   // past the north shore (Truckee's way)

// the sizes the page tests open: the desktop and the tablet beside the panel (its width: 300 px at every size), a phone's box
const panelW = () => 300;
const PANEL = [[1280, 720], [1920, 1080], [1280, 650], [1180, 820]].map(([w, h]) => ({ name: `${w}x${h}`, w, h, insets: { left: panelW(w) }, size: 'menu', card: false }));
const BOX = [[611, 228], [451, 213]].map(([w, h]) => ({ name: `box ${w}x${h}`, w, h, insets: {}, size: 'card', card: true }));

// where each birthplace lands in the first view as the chart sets it (frameBirthplaces, then the chart's own clamp to the paper)
function landed(list, s) {
  const f = frameBirthplaces(list, s);
  assert.ok(f, `${s.name}: a frame`);
  const v = clampView({ cx: f.center.x, cz: f.center.z, mpp: f.mpp }, { w: s.w, h: s.h, size: s.size, insets: s.insets, hold: true });
  const cv = chartView({ ...v, w: s.w, h: s.h });
  return { v, rows: buildPois({ birthplaces: list }, { mode: 'entrance' }).map((r) => ({ ...r, px: cv.toPx(r.x, r.z) })) };
}
// the part a pin must land in: past the panel, clear of the box's right column (layers, + and −) and of the edges by its mark
const freePart = (s) => ({ l: (s.insets.left ?? 0) + 8, r: s.w - (s.card ? 56 : 8), t: 8, b: s.h - 8 });

// the starts a first view frames: those within FRAME.nearM of the chosen one (Off Fannette: the south half's four; Off Tahoe City and Sand Harbor: each alone)
const near = (id) => BIRTHS.find((b) => b.id === id);
const framedFor = (id) => BIRTHS.filter((b) => Math.hypot(b.x - near(id).x, b.z - near(id).z) <= FRAME.nearM).map((b) => b.id);
test('the first view frames the starts near the chosen one, on the paper, at every landscape size; with none chosen, every start', () => {
  assert.equal(BIRTHS.length, 7, 'the bay\'s two (Off Fannette, the narrows), Off Ski Run and Lakeside Marina, Zephyr Cove, Off Tahoe City, Sand Harbor');
  assert.deepEqual(framedFor('fannette'), ['fannette', 'narrows', 'ski-run', 'harbour'], 'Off Fannette: the south half (Zephyr Cove, 13.9 km, past the first view)');
  assert.deepEqual(framedFor('tahoe-city'), ['tahoe-city'], 'a north start: the north shore');
  assert.deepEqual(framedFor('sand-harbor'), ['sand-harbor'], 'Sand Harbor: alone (Off Tahoe City 17 km off)');
  for (const [pick, s] of [...PANEL, ...BOX].flatMap((q) => [['fannette', q], ['tahoe-city', q], [null, q]])) {
    const list = pick ? BIRTHS.filter((b) => framedFor(pick).includes(b.id)) : BIRTHS;
    const { v, rows: all } = landed(BIRTHS, { ...s, near: pick ? near(pick) : null }), F = freePart(s);
    const rows = all.filter((r) => list.some((b) => b.id === r.ref));
    for (const r of rows) assert.ok(r.px[0] >= F.l && r.px[0] <= F.r && r.px[1] >= F.t && r.px[1] <= F.b, `${s.name}: ${r.ref} at ${r.px.map((q) => q.toFixed(0))} inside ${JSON.stringify(F)} (${v.mpp.toFixed(1)} m/px)`);
    assert.ok(v.mpp <= SIZES[s.size].maxMpp, `${s.name}: inside the size's zoom range`);
    // the free part (past the panel) stays inside the extent (the owner's crop) at every size
    const E = EXTENT.box, cv = chartView({ ...v, w: s.w, h: s.h }), [lx] = cv.toWorld(s.insets.left ?? 0, 0), [rx] = cv.toWorld(s.w, 0), hh = (s.h / 2) * v.mpp;
    const inX = lx >= E.x0 - 1e-6 && rx <= E.x1 + 1e-6, inZ = v.cz - hh >= E.z0 - 1e-6 && v.cz + hh <= E.z1 + 1e-6;
    const fitZ = 2 * hh >= E.z1 - E.z0 && Math.abs(v.cz - (E.z0 + E.z1) / 2) < 1e-6;   // the whole paper's height in view, centred (navy above and below)
    const fitX = rx - lx >= E.x1 - E.x0 && Math.abs((lx + rx) / 2 - (E.x0 + E.x1) / 2) < 1e-6;   // the whole width in the free part, centred
    assert.ok((inX || fitX) && (inZ || fitZ), `${s.name}: the free view inside the extent`);
  }
});

test('a fake extra region row is framed too: a cove inside the paper at every size; a place past the paper at its edge, beside the panel', () => {
  const add = (...rows) => birthplaceRows({ ...WATERS, regions: [...WATERS.regions, ...rows.map((b) => ({ id: b.region, name: b.name, centre: [b.x, b.z], radiusM: 500, birthplaces: [b] }))] });
  const cove = add(FAKE);
  assert.equal(cove.length, 8);
  for (const s of [...PANEL, ...BOX]) {
    const { v, rows: all } = landed(cove, { ...s, near: near('fannette') }), F = freePart(s);
    const rows = all.filter((r) => Math.hypot(r.x - near('fannette').x, r.z - near('fannette').z) <= FRAME.nearM);
    assert.ok(rows.some((r) => r.ref === 'fake-cove'), 'the cove is near Off Fannette');
    for (const r of rows) assert.ok(r.px[0] >= F.l && r.px[0] <= F.r && r.px[1] >= F.t && r.px[1] <= F.b, `${s.name}: ${r.ref} at ${r.px.map((q) => q.toFixed(0))} inside ${JSON.stringify(F)} (${v.mpp.toFixed(1)} m/px)`);
  }
  // a pin past the paper stands at its edge (40 km north: past the north shore); the desktop's and the tablet's maps frame it there,
  // with every start (none chosen)
  const far = add(FAKE, FAR);
  for (const s of PANEL) {
    const { v, rows } = landed(far, s);
    for (const r of rows) assert.ok(r.px[0] >= s.insets.left && r.px[0] <= s.w && r.px[1] >= 0 && r.px[1] <= s.h, `${s.name}: ${r.ref} at ${r.px.map((q) => q.toFixed(0))} in the view (${v.mpp.toFixed(1)} m/px)`);
  }
});

test('Off Ski Run is a normal pin on the paper; the edge pin only for a place past it', () => {
  const rows = buildPois({ birthplaces: [...BIRTHS, FAR] }, { mode: 'entrance' });
  for (const r of rows.filter((q) => q.ref !== 'fake-far')) {
    assert.ok(!r.far && !/›/.test(r.name), `${r.ref}: a plain pin (${r.name})`);
    const b = BIRTHS.find((q) => q.id === r.ref);
    assert.deepEqual([r.x, r.z], [b.x, b.z], `${r.ref} at its own place`);
  }
  const ski = rows.find((r) => r.ref === 'ski-run');
  assert.equal(ski.name, 'Off Ski Run');
  const far = rows.find((r) => r.ref === 'fake-far');
  assert.ok(far.far && far.name === 'Fake far ›' && /past the chart's edge/.test(far.line), `the far pin: ${far.name} · ${far.line}`);
  assert.ok(far.x >= PAPER.x0 && far.x <= PAPER.x1 && far.z >= PAPER.z0 && far.z <= PAPER.z1, 'at the paper\'s edge');
});

test('the sheets cover Emerald Bay to South Lake: every birthplace, x 14,500 and the south level\'s box; the bay\'s ground inside the paper', () => {
  const south = JSON.parse(readFileSync(resolve(ROOT, 'terrain/south/south.json'), 'utf8')).box;
  const inside = (B, x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  for (const b of BIRTHS) assert.ok(inside(b.z < SHEETS.lake.box.z0 ? EXTENT.box : SHEETS.lake.box, b.x, b.z), `${b.id} on the lake's sheet (a north start: on the extent)`);
  assert.ok(SHEETS.lake.box.x1 >= 14500 && SHEETS.south.box.x1 >= 14500, 'east to x 14,500 at least');
  for (const S of [SHEETS.lake, SHEETS.south]) assert.ok(S.box.x0 <= south.x0 && S.box.x1 >= south.x1 && S.box.z0 <= south.z0 && S.box.z1 >= south.z1, `${S.id} covers the south level's box`);
  const G = GROUND.box;
  assert.ok(G.x0 >= PAPER.x0 && G.x1 <= PAPER.x1 && G.z0 >= PAPER.z0 && G.z1 <= PAPER.z1, 'the bay\'s ground lies on the paper');
  // the art's size: the lake's sheet ships with the bay's (small), the south's detail is lazy
  for (const id of ['lake', 'south', 'rubicon']) {
    const B = SHEET_BAKE[id].sunlit;
    assert.equal(sha(`v2/assets/chart/${id}-sunlit.webp`), B.webp, `${id}: the committed WebP`);
    assert.ok(B.bytes < 100 * 1024, `${id}: ${B.bytes} B`);
    assert.ok(!SHEET_BAKE[id].day && !SHEET_BAKE[id].night, `${id}: one palette`);
  }
  assert.ok(SHEET_BAKE.south.soundings.length > 100 && SHEET_BAKE.lake.soundings.length === 0, 'the south\'s soundings with its lazy sheet');
});

test('the bay\'s art: its box, size, pixels and WebP (the sunlit palette; tools/v2-chart-bake.mjs)', () => {
  assert.deepEqual(GROUND.box, { x0: -2400, z0: -3000, x1: 4000, z1: 1400 });
  assert.equal(GROUND_BAKE.w, 1024); assert.equal(GROUND_BAKE.h, 704); assert.equal(GROUND_BAKE.mpp, 6.25);
  assert.equal(GROUND_BAKE.sunlit.sha, '14dbc1d0d82905505af9f7e31d95808baf5b14de7ea2678ab31ef0f853d51b82', 'sunlit pixels');
  assert.equal(sha('v2/assets/chart/emerald-bay-sunlit.webp'), GROUND_BAKE.sunlit.webp, 'sunlit WebP');
  assert.ok(!GROUND_BAKE.day && !GROUND_BAKE.night, 'one palette');
  assert.equal(statSync(resolve(ROOT, 'v2/assets/chart/emerald-bay-sunlit.webp')).size, GROUND_BAKE.sunlit.bytes, 'sunlit WebP bytes');
});

test('the bay\'s ground is a fresh bake: its pixels, WebP, soundings and size (a hand edit to groundData.js fails)', async () => {
  const { staleParts } = await import('../../tools/v2-chart-bake.mjs');
  assert.deepEqual(await staleParts(), [], 'run node tools/v2-chart-bake.mjs');
});

test('the sheets are a fresh bake of today\'s grids with the south level in them', async () => {
  const { staleSheets } = await import('../../tools/v2-chart-bake.mjs');
  assert.deepEqual(await staleSheets(), [], 'run node tools/v2-chart-bake.mjs');
});

test('the south\'s detail sheet loads only near it: close up on South Lake or a start there, never for the first view', () => {
  const S = SHEETS.south, lake = SHEETS.lake;
  assert.ok(!S.lazy === false && lake.lazy === false);
  assert.equal(sheetWanted(lake, { cx: 0, cz: 0, mpp: 40 }, { w: 1280, h: 720 }), true, 'the lake\'s sheet always');
  const desk = PANEL[0], f = frameBirthplaces(BIRTHS, { ...desk, near: near('fannette') });
  assert.equal(sheetWanted(S, { cx: f.center.x, cz: f.center.z, mpp: f.mpp }, { w: desk.w, h: desk.h, lit: { x: 460, z: -50 } }), false, `not for the 1280 x 720 first view (${f.mpp.toFixed(1)} m/px)`);
  assert.equal(sheetWanted(S, { cx: 11800, cz: -500, mpp: 4 }, { w: 1280, h: 720 }), true, 'close up on Ski Run');
  assert.equal(sheetWanted(S, { cx: 400, cz: -200, mpp: 3 }, { w: 1280, h: 720, lit: { x: 460, z: -50 } }), false, 'a bay start in the bay');
  assert.equal(sheetWanted(S, { cx: 400, cz: -200, mpp: 30 }, { w: 1280, h: 720, lit: { x: 11800, z: -875 } }), true, 'a start at Off Ski Run');
});

test('the south\'s names from the region table are on the chart\'s paper and shown close up', () => {
  const want = ['South Lake Tahoe', 'Ski Run', 'Tahoe Keys', 'Camp Richardson'];
  const south = regionsOf(WATERS).find((r) => r.id === 'south-lake');
  for (const t of want) {
    const n = NAMES.find((q) => q.text === t);
    assert.ok(n, `${t} in the chart's names`);
    assert.ok([south.label, ...(south.names ?? [])].some((q) => q.id === n.id), `${t}: the region table's`);
    assert.ok(n.x >= SHEETS.south.box.x0 && n.x <= SHEETS.south.box.x1 && n.z >= SHEETS.south.box.z0 && n.z <= SHEETS.south.box.z1, `${t} on the south's sheet`);
    // a view centred on it at 4 m a pixel (the menu's names A to C): laid out and shown
    const v = chartView({ cx: n.x, cz: n.z, mpp: 4, w: 1280, h: 720 });
    const L = layoutLabels(NAMES, (x, z, o) => v.toPx(x, z, o), (q) => ({ w: q.text.length * 9.2, h: 20 }), { w: 1280, h: 720, mpp: 4, maxClass: 'C', cx: n.x, cz: n.z });
    assert.ok(L.find((l) => l.id === n.id).shown, `${t} shown at 4 m/px`);
  }
  assert.equal(FRAME.k, 1.12);
});
