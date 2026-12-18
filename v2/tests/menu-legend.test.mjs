// The menu card's activity legend (v2/ui/chart/panelPlan.js legendHtml, v2/ui/activityArt.js): built from engine/activities.js alone,
// in the table's fixed order, each row an engraved vignette, its name and its italic line; a row the card has never seen (a future
// activity) appears with no card code, in a fallback cartouche. The browser half (keys, the strip under the chosen row, the fold, the go
// word, touch rows): v2/tests/pages/menuLegend.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ledgerHtml, legendHtml, pickId, pickRow, FOLD_AT } from '../ui/chart/panelPlan.js';
import { vignette, ART } from '../ui/activityArt.js';
import { MARKS } from '../ui/activityMarks.js';
import { activityRows, addActivity, activityRow } from '../engine/activities.js';
import { GO_WORDS } from '../ui/frontPlan.js';

const rowsOf = (html) => [...html.matchAll(/<button type="button" class="vb" role="radio" data-vb="([\w-]+)" aria-label="([^"]*)"(?: title="([^"]*)")? aria-checked="(\w+)" tabindex="(-?\d)">(<svg class="vg"[^]*?<\/svg>)<span class="nm"><b>([^<]+)<\/b>(?:<i>([^<]+)<\/i>)?<\/span><\/button>/g)]
  .map((m) => ({ id: m[1], label: m[2], title: m[3] ?? null, on: m[4] === 'true', tab: +m[5], svg: m[6], name: m[7], line: m[8] ?? null }));

test('the legend lists the table\'s rows in its order: Sail (the boat\'s pick id) lit and the one tab stop, each its vignette, name and line', () => {
  const rows = rowsOf(ledgerHtml());
  assert.deepEqual(rows.map((r) => r.id), activityRows().map(pickId));
  assert.deepEqual(rows.map((r) => r.id).slice(0, 3), ['halcyon', 'tessie', 'glider'], 'the fixed slots: Sail, Tessie, Glider');
  assert.deepEqual(rows.map((r) => [r.on, r.tab]), rows.map((_, i) => [i === 0, i === 0 ? 0 : -1]));
  for (const [i, r] of activityRows().entries()) {
    assert.equal(rows[i].name, r.label); assert.equal(rows[i].line, r.sub); assert.equal(rows[i].label, `${r.label}, ${r.sub}`);
    assert.equal(rows[i].title, r.sub, `${r.id}: its line on a hover (the one row of columns shows the name alone)`);
    assert.equal(rows[i].svg, vignette(r), `${r.id}: its vignette`);
    assert.ok(ART[r.id], `${r.id}: an engraved scene of its own`);
    assert.equal(pickRow(pickId(r)), r);
  }
  assert.deepEqual(rowsOf(legendHtml(activityRows(), 'glider')).map((r) => r.on), [false, false, true], 'the chosen one is lit');
});

test('each vignette: the oval cartouche, its own clip, and two cuts of one scene (the fine one for a dense screen, the bold one for 1x)', () => {
  const ids = new Set();
  for (const r of activityRows()) {
    const v = vignette(r), clip = /<clipPath id="([\w-]+)">/.exec(v)?.[1];
    assert.ok(clip && !ids.has(clip), `${r.id}: a clip id of its own`); ids.add(clip);
    assert.match(v, /<ellipse class="cart" /); assert.match(v, new RegExp(`clip-path="url\\(#${clip}\\)"`));
    assert.match(v, /<g class="f">[^]+<\/g><g class="b">[^]+<\/g>/, `${r.id}: both cuts`);
    assert.notEqual(ART[r.id].fine, ART[r.id].bold, `${r.id}: the 1x cut is its own drawing`);
    assert.doesNotMatch(ART[r.id].bold, /class="k"/, `${r.id}: no hatching at 1x`);
  }
});

test('captions and go words come from the rows: Sail\'s modes keep theirs, another activity reads its own', () => {
  for (const r of activityRows().filter((x) => !x.home)) {
    assert.ok(r.caption && r.go, `${r.id}: a caption and a go word`);
    assert.equal(GO_WORDS[r.id], undefined, `${r.id}: no second copy of its go word`);
  }
  assert.deepEqual(Object.keys(GO_WORDS), ['sail', 'cruise', 'regatta']);
  assert.equal(FOLD_AT, 4, 'one row of columns up to three activities (a fourth column would cut a long name), two folded columns from four');
});

// last: it adds rows to the table for the rest of this file
test('a new activity row appears in the legend with no card code: appended after the others, its glyph or initial in the cartouche', () => {
  const before = activityRows().map(pickId);
  const kayak = addActivity({ id: 'kayak-test', label: 'Kayak', sub: 'paddle the clear shallows', caption: 'Starts from the nearest beach.', go: 'Paddle out', glyph: 'glider', feature: null, chunk: null, played: 'kayak-test', pipes: [], modes: [] });
  addActivity({ id: 'ski-test', label: 'Ski', sub: 'the slopes above the lake', feature: null, chunk: null, played: 'ski-test', pipes: [], modes: [] });
  const rows = rowsOf(ledgerHtml());
  assert.deepEqual(rows.map((r) => r.id), [...before, 'kayak-test', 'ski-test'], 'appended: nothing a player knows moves');
  const k = rows.find((r) => r.id === 'kayak-test'), s = rows.find((r) => r.id === 'ski-test');
  assert.equal(k.name, 'Kayak'); assert.equal(k.line, 'paddle the clear shallows');
  assert.ok(k.svg.includes(/^<svg[^>]*>([^]*)<\/svg>$/.exec(MARKS.glider)[1]), 'no scene: its glyph in the cartouche');
  assert.match(s.svg, /<text class="ini"[^>]*>S<\/text>/, 'no scene and no glyph: its initial');
  assert.equal(pickRow('kayak-test'), activityRow('kayak-test'));
  assert.equal(pickRow('kayak-test').go, 'Paddle out');
  const own = addActivity({ id: 'heli-test', label: 'Helicopter', sub: 'the whole lake from above', art: { fine: '<path class="s" d="M1 1h2"/>', bold: '<path class="s" d="M1 1h3"/>' }, feature: null, chunk: null, played: 'heli-test', pipes: [], modes: [] });
  assert.match(vignette(own), /<g class="f"><path class="s" d="M1 1h2"\/><\/g><g class="b"><path class="s" d="M1 1h3"\/><\/g>/, 'a row may bring its own scene');
});

test('the glider\'s crafts: a radio per craft in the crafts\' order (the chosen one lit and the tab stop), and the Glider cartouche drawn as the craft picked', async () => {
  const { craftsHtml } = await import('../ui/chart/panelPlan.js');
  const { CRAFTS } = await import('../ui/crafts.js');
  const { craftArt, CRAFT_ART } = await import('../ui/activityArt.js');
  const { CRAFT_ICONS, MODE_ICONS, optionIcon } = await import('../ui/activityArt.js');
  const bs = [...craftsHtml('para').matchAll(/data-craft="(\w+)" aria-checked="(\w+)" tabindex="(-?\d)">(<svg class="vg op"[^]*?<\/svg>)<span>([^<]+)<\/span><\/button>/g)]
    .map((m) => [m[1], m[2], m[3], m[5], m[4]]);
  assert.deepEqual(bs.map((b) => b.slice(0, 4)), CRAFTS.map(([id, word]) => [id, String(id === 'para'), id === 'para' ? '0' : '-1', word]));
  // each craft its own small icon over its name, borderless (an option, not an activity: no cartouche)
  for (const [id, , , , svg] of bs) {
    assert.equal(svg, optionIcon(CRAFT_ICONS[id]), `${id}: its icon`);
    assert.doesNotMatch(svg, /class="cart/, `${id}: no cartouche`);
    assert.notEqual(CRAFT_ICONS[id].fine, CRAFT_ICONS[id].bold, `${id}: a 1x cut of its own`);
  }
  assert.equal(new Set(Object.values(CRAFT_ICONS).map((a) => a.bold)).size, 3, 'three different silhouettes');
  // Sail's modes in the same hand: Just sail, Cruise, Regatta each their own
  assert.deepEqual(Object.keys(MODE_ICONS), ['sail', 'cruise', 'regatta']);
  assert.equal(new Set(Object.values(MODE_ICONS).map((a) => a.bold)).size, 3);
  assert.doesNotMatch(optionIcon(MODE_ICONS.cruise), /class="cart/);
  assert.equal(craftArt('hang'), ART.glider, 'the hang glider: the row\'s own scene');
  assert.equal(craftArt('para'), CRAFT_ART.para, 'the paraglider: its canopy');
  assert.equal(craftArt('sailplane'), CRAFT_ART.sailplane, 'the sailplane: its long wing');
  assert.equal(craftArt('glider-test'), ART.glider, 'a craft with no scene keeps the hang glider\'s');
  const g = activityRow('glider'), para = vignette({ ...g, art: craftArt('para') });
  assert.ok(para.includes(CRAFT_ART.para.bold) && para.includes(CRAFT_ART.para.fine) && !para.includes(ART.glider.bold), 'both cuts of the canopy, not the delta');
});

test('the glider\'s strip: the crafts\' radio group, the two heroes first (Hang glider, Sailplane, then Paraglider), the chosen one lit and the tab stop', async () => {
  const { gliderStripHtml } = await import('../ui/chart/panelPlan.js');
  const { CRAFTS, FLIGHT_MODES, flightOf } = await import('../ui/crafts.js');
  const h = gliderStripHtml('para');
  assert.match(h, /^<div class="crs" role="radiogroup" data-own-keys="arrows" aria-label="Craft">.*<\/div>$/);
  assert.deepEqual(CRAFTS.map((r) => r[0]), ['hang', 'sailplane', 'para']);
  assert.deepEqual([...h.matchAll(/data-craft="(\w+)"/g)].map((m) => m[1]), ['hang', 'sailplane', 'para']);
  assert.doesNotMatch(h, /data-fm=/, 'the flights live in the course list\'s head, not the strip');
  assert.deepEqual(FLIGHT_MODES.map((r) => r[0]), ['arcade', 'pro']);
  assert.equal(flightOf(true), 'pro'); assert.equal(flightOf(false), 'arcade');
  assert.match(h, /data-craft="para" aria-checked="true"/);
});

test('the ledger\'s first paint carries an empty course list (filled with the glider picked) and no course row or plate', () => {
  const h = ledgerHtml();
  assert.match(h, /<div class="lr cl" data-lr="course" role="group" aria-label="Courses" hidden><\/div>/);
  assert.doesNotMatch(h, /<button[^>]*data-lr="course"/);
});
