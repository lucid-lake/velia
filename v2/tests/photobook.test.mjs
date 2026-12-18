// The Photobook's catalogue (v2/ui/photobookData.js): its tabs and their order, each signature first, every picture's caption and files, the
// download names and sizes, and what the book never holds. The book itself: v2/tests/pages/photobook.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { photobookTabs, flatten, captionOf, wallpapersOf, waitingForUpload, thumbSrc, fullSrc, creditLine, TABS } from '../ui/photobookData.js';
import { LOAD_STILLS } from '../ui/loadStills.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const L = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')), ROWS = L.stillRows;
const webpSize = (f) => { const b = readFileSync(f); return b.toString('ascii', 12, 16) === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : b.toString('ascii', 12, 16) === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)]; };

test('the tabs: only places with a picture, in the book\'s order; Boats waits for its plates (no placeholder tabs)', () => {
  const t = photobookTabs(ROWS);
  const places = ['emerald', 'south', 'zephyr', 'sand', 'tahoe', 'dark'];   // every start has its signature now, so every place has a tab
  assert.deepEqual(t.map((x) => x.id), places);
  assert.deepEqual(t.map((x) => x.id), TABS.map((x) => x.id).filter((id) => places.includes(id)));
  assert.deepEqual(photobookTabs(ROWS.filter((r) => r.photobook.tab !== 'sand')).map((x) => x.id), places.filter((id) => id !== 'sand'), 'a place with no still has no tab');
  assert.ok(t.every((x) => x.stills.length > 0));
  assert.deepEqual(photobookTabs(ROWS, { boats: true }).map((x) => x.id).at(-1), 'boats');
  assert.deepEqual(photobookTabs([]).map((x) => x.id), []);
});

test('each tab shows its signature stills first; every still is in exactly one tab', () => {
  const t = photobookTabs(ROWS);
  for (const tab of t) { const sig = tab.stills.map((r) => r.signature); assert.deepEqual(sig, [...sig].sort((a, b) => b - a), `${tab.id}: signatures first`); }
  assert.deepEqual(flatten(t).map((p) => p.row.id).sort(), ROWS.map((r) => r.id).sort());
  for (const id of LOAD_STILLS) assert.ok(ROWS.some((r) => r.id === id), `${id}: every loading still is a print`);
  assert.equal(t.find((x) => x.id === 'dark').stills[0].id, 'fireworks');
  assert.equal(t.find((x) => x.id === 'emerald').stills[0].id, 'emerald');
  assert.deepEqual(t.find((x) => x.id === 'emerald').stills.map((r) => r.id), ['emerald', 'tessie', 'rainbow', 'glidecockpit', 'skyturn', 'kayakers'], 'Emerald Bay: the slope, Tessie, the rainbow, the cockpit above the bay, then the kayakers off Fannette Island');
  assert.deepEqual(t.find((x) => x.id === 'south').stills.map((r) => r.id), ['skirun', 'lakeside', 'glidepara', 'skylift'], 'South Lake: Off Ski Run, Lakeside Marina, then the paraglider over the sun');
  for (const [tab, id] of [['zephyr', 'zephyr'], ['sand', 'sandharbor'], ['tahoe', 'tahoecity']]) assert.equal(t.find((x) => x.id === tab).stills[0].id, id);
  assert.deepEqual(t.find((x) => x.id === 'zephyr').stills.map((r) => [r.id, r.photobook.title]), [['zephyr', 'The paddle-wheeler at Zephyr Cove\'s pier'], ['glidecove', 'Over Zephyr Cove'], ['skycross', 'Across the ridge at Zephyr Cove']], 'Zephyr Cove: the pier, then the glider over the cove');
});

test('the five starts\' picked signatures: each start\'s still, its title and its download name (a new shot changes this row on purpose)', () => {
  const PICKS = [
    ['ski-run', 'skirun', 'off-ski-run-dusk', 'Stateline\'s lights at dusk, off Ski Run'],
    ['harbour', 'lakeside', 'lakeside-marina-heavenly', 'Lakeside Marina under Heavenly\'s runs'],
    ['zephyr-cove', 'zephyr', 'zephyr-cove-pier', 'The paddle-wheeler at Zephyr Cove\'s pier'],
    ['sand-harbor', 'sandharbor', 'sand-harbor-point', 'Sand Point and the turquoise shelf'],
    ['tahoe-city', 'tahoecity', 'off-tahoe-city-evening', 'Evening sun off Tahoe City'],
  ];
  for (const [start, id, slug, title] of PICKS) {
    const r = ROWS.find((x) => x.start === start && x.signature);
    assert.deepEqual([r?.id, r?.photobook.slug, r?.photobook.title], [id, slug, title], start);
  }
});

test('every picture has a caption (title, place, coordinates), a thumb of 640 x 360 and its 1920 file on disk', () => {
  for (const r of ROWS) {
    const c = captionOf(r, L.region);
    assert.ok(c.title && c.place.endsWith(L.region) && /^\d+°\d+′ N \d+°\d+′ W$/.test(c.coords), `${r.id}: ${JSON.stringify(c)}`);
    assert.deepEqual(webpSize(resolve(ROOT, thumbSrc(r.id).slice(1))), [640, 360], `${r.id} thumb`);
    assert.ok(existsSync(resolve(ROOT, fullSrc(r.id).slice(1))), `${r.id} 1920`);
  }
});

test('the download files: the shipped 1920 until a wallpaper host is set, then the 3840 (and the phone file where one exists), each named with its size', () => {
  for (const r of ROWS) {
    const d = wallpapersOf(r).desktop;
    assert.equal(d.name, `velia-${r.photobook.slug}-1920x1080.webp`); assert.ok(d.label.includes('1920') && d.aria.includes('1920 by 1080') && d.aria.startsWith('Download '));
    assert.ok(existsSync(resolve(ROOT, d.url.slice(1))));
    const w = wallpapersOf(r, { base: 'https://w.example/dl/' });
    if (r.photobook.localOnly) { assert.deepEqual(w.desktop, d); continue; }
    assert.equal(w.desktop.url, `https://w.example/dl/velia-${r.photobook.slug}-3840x2160.jpg`);
    assert.match(w.desktop.aria, /desktop wallpaper, 3840 by 2160$/); assert.equal(w.phone, null, 'no portrait shot yet');
  }
  const p = wallpapersOf({ ...ROWS[0], photobook: { ...ROWS[0].photobook, phoneFile: true } }, { base: '/w' }).phone;
  assert.equal(p.name, `velia-${ROWS[0].photobook.slug}-phone-1290x2796.jpg`); assert.match(p.aria, /phone wallpaper, 1290 by 2796$/);
  assert.equal(wallpapersOf({ ...ROWS[0], photobook: { ...ROWS[0].photobook, phoneFile: true } }).phone, null, 'no host, no phone file');
});

test('the files waiting for the wallpaper host are named by the slug rule; no reference board or internal word is reachable', () => {
  const w = waitingForUpload(ROWS);
  assert.equal(w.length, ROWS.length); assert.ok(w.every((n) => /^velia-[a-z0-9-]+-3840x2160\.jpg$/.test(n)));
  const all = JSON.stringify(ROWS) + creditLine({ boats: true }) + w.join();
  assert.doesNotMatch(all, /research|phase|triangle|refs|\bLOD\b/i);
  assert.ok(!existsSync(resolve(ROOT, 'brand/photobook')) || readdirSync(resolve(ROOT, 'brand/photobook')).every((f) => /^thumb-[a-z]+\.webp$/.test(f)), 'brand/photobook holds thumbs only');
  assert.ok(!creditLine().includes('Boats'), 'the boats line joins with the Boats tab');
});

test('the book takes Setup\'s place on a desktop: left, the whole height, the right of the screen left to the lake; large prints', async () => {
  const { photobookLayout } = await import('../ui/photobook.js');
  for (const [vw, vh] of [[1280, 720], [1440, 900], [1920, 1080], [1024, 768], [1100, 620]]) {
    const L = photobookLayout({ vw, vh });
    assert.equal(L.one, false, `${vw}x${vh}: a desktop page`);
    assert.ok(L.x >= 24 && L.x <= 84, `${vw}x${vh}: Setup's left margin (${L.x})`);
    assert.ok((L.x + L.W) / vw <= 0.58, `${vw}x${vh}: at least 42 % of the width left to the lake (${L.x + L.W})`);
    assert.ok(L.y + L.H >= vh - 20 && L.y <= 60, `${vw}x${vh}: the whole height under the tabs (${L.y}, ${L.H})`);
    assert.equal(L.perPage, 3);
    const full = L.iw - 24 * L.s;   // a print across the page, inside its border and tilt room
    const [one] = L.plans[1].rows[0], top2 = L.plans[2].rows[0][0], top3 = L.plans[3].rows[0][0], pair = L.plans[3].rows[1];
    assert.ok(one.w >= 0.75 * full, `${vw}x${vh}: a lone print spans the page (${one.w} of ${L.iw})`);
    assert.ok(top2.w >= 0.75 * full, `${vw}x${vh}: two prints: the top one large (${top2.w} of ${L.iw})`);
    assert.ok(top3.w >= 0.62 * full && pair.length === 2 && pair.every((m) => m.w >= 0.4 * full && m.w < top3.w), `${vw}x${vh}: three prints: a large one on top, a pair beneath (${top3.w}, ${pair.map((m) => m.w)} of ${L.iw})`);
    for (const k of [1, 2, 3]) for (const r of L.plans[k].rows) {
      const used = r.reduce((a, m) => a + m.w + 14 * L.s + (m.at === 'below' ? 0 : m.cw + 16 * L.s), 0);
      assert.ok(used <= L.iw + 1, `${vw}x${vh}: plan ${k} fits the page's width (${used} of ${L.iw})`);
    }
  }
  const P = photobookLayout({ vw: 844, vh: 390, phone: true, safe: { l: 47, r: 47, t: 0, b: 21 } });
  assert.equal(P.one, true); assert.equal(P.perPage, 1);
  assert.ok(P.x >= 47 && P.x + P.W <= 844 - 47, `the phone's notch is kept clear (${P.x}, ${P.W})`);
  const [m] = P.plans[1].rows[0];
  assert.ok(m.w >= 440 && m.cw >= 165, `a phone: one large print, its caption beside it (${m.w}, ${m.cw})`);
});

test('a place\'s pictures share out over its pages with no lone print beside a full page', async () => {
  const { pagesOf } = await import('../ui/photobook.js');
  const n = (k, per = 3) => pagesOf([...Array(k).keys()], per).map((p) => p.length).join('+');
  assert.equal(n(1), '1'); assert.equal(n(2), '2'); assert.equal(n(3), '3'); assert.equal(n(4), '2+2'); assert.equal(n(5), '3+2'); assert.equal(n(7), '3+2+2');
  assert.equal(n(3, 1), '1+1+1'); assert.deepEqual(pagesOf([], 3), [[]]);
});

test('each print keeps its own small tilt, the same every time', async () => {
  const { printPose, PHOTOBOOK } = await import('../ui/photobook.js');
  const poses = ROWS.map((r) => printPose(r.id));
  assert.deepEqual(ROWS.map((r) => printPose(r.id)), poses, 'fixed by the id');
  assert.ok(poses.every((p) => Math.abs(p.tilt) <= PHOTOBOOK.maxTilt && PHOTOBOOK.maxTilt <= 1.5 && Math.abs(p.dy) <= 5));
  assert.ok(new Set(poses.map((p) => p.tilt)).size > 1, 'not one tilt for all');
});

test('the wallpaper host\'s CORS rules let the site read the files (GET and HEAD, the public origin, no wildcard origin)', () => {
  const rules = JSON.parse(readFileSync(resolve(ROOT, 'tools/stills/wallpaper-host-cors.json'), 'utf8'));
  assert.equal(rules.length, 1);
  assert.deepEqual(rules[0].AllowedMethods, ['GET', 'HEAD']);
  assert.ok(rules[0].AllowedOrigins.includes('https://velia.lucidlakelabs.com') && !rules[0].AllowedOrigins.includes('*'));
});
