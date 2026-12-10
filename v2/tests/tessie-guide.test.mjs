// Tessie's Boats tab (G1): the book's tab order, the entries, seen and met, the records moved off the Bounty rows, and no position
// for an unseen boat. Pure guide (v2/sim/tessieGuide.js, ui/tessieLog.js) plus the book on its stub DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { createTessieBounty } from '../sim/tessieBounty.js';
import { CRAFT } from './helpers/craftFacts.mjs';
import { BUSY, KAYAK_LIFE } from '../living/busyLake.js';
import { POWER } from '../living/powerTraffic.js';
import { SUP } from '../sim/sup.js';
import { HITS } from '../sim/tessieHits.js';
import { PADDLE_HIT } from '../sim/paddleWheeler.js';
import { hoursOf, clockText } from '../sim/lakeLife.js';
import { ENTRIES, SEEN_KIND, guideEntries, stateOf, stampOf } from '../sim/tessieGuide.js';
import { tessiePage } from '../ui/tessieLog.js';
import { SKETCHES } from '../ui/boatSketches.js';
import { createLogBook, sectionsFor } from '../ui/book.js';

const F = CRAFT;
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('tab order: Bounty · Boats · Skills, then Places · Corners · The lake', () => {
  assert.deepEqual(sectionsFor('tessie'), ['bounty', 'boats', 'skills', 'places', 'corners', 'lake']);
});

test('every entry has a sketch; the glass boat, the paddle-wheeler and the jet ski are dashed placeholders; no craft is a pontoon or a cruiser kit', () => {
  for (const e of ENTRIES) assert.ok(SKETCHES[e.sketch], `${e.id} has a sketch`);
  assert.deepEqual(ENTRIES.filter((e) => e.ph).map((e) => e.sketch).sort(), ['jetski', 'paddlewheel', 'pontoon']);
  for (const k of ['pontoon', 'paddlewheel', 'jetski']) assert.match(SKETCHES[k], /class="bs ph"/);
  for (const k of ['runabout', 'sailboat', 'kayak', 'sup']) assert.doesNotMatch(SKETCHES[k], /class="bs ph"/);
  assert.deepEqual(ENTRIES.map((e) => e.id), ['sail', 'halcyon', 'still', 'runabout', 'glass', 'paddle', 'kayak', 'sup', 'jetski']);
  for (const e of ENTRIES) assert.ok(e.type, `${e.id} reads a bounty type`);
  assert.equal(SEEN_KIND.pontoon, undefined); assert.equal(SEEN_KIND.sup, 'sup');
  for (const id of Object.values(SEEN_KIND)) assert.ok(ENTRIES.some((e) => e.id === id), `${id} is an entry`);
  assert.equal(guideEntries({ byType: {}, seen: [] }, undefined, F).some((e) => 'soon' in e), false);
});

test('each hint and heel line is built from the craft tables: the hours rows, POWER.rock, HITS.glassDeg, the cast\'s timetables', () => {
  const by = (id) => guideEntries({ byType: {}, seen: [] }, undefined, F).find((e) => e.id === id);
  const span = ([a, b]) => `Out ${clockText(a)}\u2013${clockText(b)}`;
  assert.ok(by('sail').hint.startsWith(span(BUSY.day)), by('sail').hint);
  assert.ok(by('kayak').hint.startsWith(span(CRAFT.kayakHours)), by('kayak').hint);   // the kayakers' sessions, first out to last home
  // the paddleboards: their cast rows' first hour out to their last in (the rows run into the evening), and where they live
  const sups = F.cast.filter((c) => c.kind === 'sup'), sw = sups.flatMap((c) => c.out.map(([a, b]) => [hoursOf(a), hoursOf(b)]));
  assert.ok(sups.length >= 3, `sup: ${sups.length} cast rows`);
  assert.ok(by('sup').hint.startsWith(span([Math.min(...sw.map((x) => x[0])), Math.max(...sw.map((x) => x[1]))])), by('sup').hint);
  for (const c of sups) assert.ok(by('sup').hint.includes(c.place), `sup: ${c.place}`);
  assert.ok(by('sup').hint.startsWith('Out 08:30\u201320:30'), by('sup').hint);
  assert.equal(guideEntries({ byType: {}, seen: [] }, undefined, { ...F, cast: [] }).find((e) => e.id === 'sup').hint.slice(0, 15), span(SUP.hours));   // no rows: the day's
  assert.equal(span(BUSY.day), 'Out 09:00\u201319:30');
  // the power craft: their cast rows' earliest and latest hours out, and where they live
  for (const [id, kind] of [['runabout', 'power'], ['jetski', 'jetski']]) {
    const rows = F.cast.filter((c) => c.kind === kind), w = rows.flatMap((c) => c.out.map(([a, b]) => [hoursOf(a), hoursOf(b)]));
    assert.ok(rows.length >= 3, `${kind}: ${rows.length} cast rows`);
    assert.ok(by(id).hint.startsWith(span([Math.min(...w.map((x) => x[0])), Math.max(...w.map((x) => x[1]))])), `${id}: ${by(id).hint}`);
    for (const c of rows) assert.ok(by(id).hint.includes(c.place), `${id}: ${c.place}`);
  }
  // the big boats: their departures, from the cast's runs
  const glass = F.cast.find((c) => c.id === 'glass');
  for (const r of glass.runs) assert.ok(by('glass').hint.includes(r.dep), `glass: ${r.dep} in ${by('glass').hint}`);
  assert.ok(by('glass').hint.includes(glass.home.name), by('glass').hint);
  for (const c of F.cast.filter((x) => x.kind === 'paddle')) for (const r of c.runs) assert.ok(by('paddle').hint.includes(r.dep), `paddle: ${c.id} ${r.dep}`);
  // a changed table changes the page
  const F2 = { ...F, cast: F.cast.map((c) => (c.id === 'glass' ? { ...c, runs: [{ dep: '10:10' }] } : c)) };
  assert.match(guideEntries({ byType: {}, seen: [] }, undefined, F2).find((e) => e.id === 'glass').hint, /10:10$/);
  assert.equal(by('runabout').can, `Rock her: she heels up to ${POWER.rock.rockDeg}\u00b0`);
  assert.match(by('glass').can, new RegExp(`up to ${HITS.glassDeg}\u00b0$`)); assert.match(by('paddle').can, new RegExp(`${PADDLE_HIT.heelDeg}\u00b0$`));
});

test('seen and met: unseen shows no story, seen shows it, a wreck makes it met with the records and its first day', () => {
  const T = createTessieBounty({ storage: memStore() });
  let list = guideEntries(T.state(), undefined, F);
  const by = (id) => list.find((e) => e.id === id);
  assert.equal(by('runabout').state, 'unseen'); assert.equal(by('runabout').story, null); assert.equal(by('halcyon').state, 'seen', 'her own boat is always seen');
  assert.equal(T.see('runabout'), true); assert.equal(T.see('runabout'), false, 'seen once');
  list = guideEntries(T.state(), undefined, F); assert.equal(by('runabout').state, 'seen'); assert.ok(by('runabout').story);
  T.score({ kind: 'runabout', depthM: 9.4, sinceS: 3.1 }, { day: '2026-12-02' });
  list = guideEntries(T.state(), undefined, F);
  const r = by('runabout'); assert.equal(r.state, 'met'); assert.equal(r.count, '1 wrecked');
  assert.deepEqual(r.records, ['deepest from 9.4 m', '1 unseen', 'fastest 3.1 s']); assert.equal(r.first, '2026-12-02'); assert.deepEqual(r.stamp, { d: '2', m: 'DEC' });
  T.score({ kind: 'kayak', splash: true }, { day: '2026-12-02' });
  assert.equal(guideEntries(T.state(), (id) => id === 'kayak', F).find((e) => e.id === 'kayak').count, '1 splashed');
  assert.equal(stampOf('nope'), null); assert.equal(stateOf(ENTRIES[3], { byType: {}, seen: [] }), 'unseen');
});

test('the records moved: the Bounty rows keep the count only; a save keeps seen through a reload', () => {
  const st = memStore(), T = createTessieBounty({ storage: st });
  T.score({ kind: 'sail', depthM: 9.4, sinceS: 2 }, { day: '2026-12-02' }); T.see('kayak');
  const P = tessiePage({ bounty: T, facts: F, mark: '' }), views = P.views();
  assert.deepEqual(views.map((v) => v.id), ['emerald', 'south', 'hunts', 'boats', 'skills']);
  const row = views[0].rows.find((r) => r.id === 'sail');
  assert.equal(row.g, '1 wrecked'); assert.doesNotMatch(row.g, /deepest|unseen|fastest|first/);
  assert.deepEqual(createTessieBounty({ storage: st }).state().seen, ['kayak']);
  const boats = views[3]; assert.equal(boats.entries.length, ENTRIES.length); assert.match(boats.label, /^Boats<i>/);
});

test('the book: the Boats tab opens, shows every entry; an unseen one is dashed with a timetable hint and no position', () => {
  const D = installDom({ width: 1280, height: 720 });
  try {
    const T = createTessieBounty({ storage: memStore() });
    T.score({ kind: 'runabout', depthM: 2 }, { day: '2026-12-02' }); T.see('sail');
    const book = createLogBook({ entries: () => [], tessie: tessiePage({ bounty: T, facts: F, mark: '' }), activity: () => 'tessie', skin: () => 'navy', reducedMotion: true });
    book.open(); book.show('boats');
    assert.equal(book.section, 'boats');
    const tabs = [...book.el.querySelectorAll('[data-tab]')].map((t) => t.dataset.tab);
    assert.deepEqual(tabs, sectionsFor('tessie'));
    // every entry is on some page of the section: walk the spreads
    const seenIds = new Set(), en = () => [...book.el.querySelectorAll('.lb-en')];
    for (let i = 0; i < 8; i++) { for (const e of en()) seenIds.add(e.dataset.entry); dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' })); }
    assert.equal(seenIds.size, ENTRIES.length, 'every entry is drawn: ' + [...seenIds]);
  } finally { D?.uninstall?.(); }
});

test('the entry html: unseen is dashed with its hint and "…", never a position; met carries its stamp and records', () => {
  const D = installDom({ width: 1280, height: 720 });
  try {
    const T = createTessieBounty({ storage: memStore() });
    T.score({ kind: 'runabout', depthM: 9.4, sinceS: 3.1 }, { day: '2026-12-02' });
    const book = createLogBook({ entries: () => [], tessie: tessiePage({ bounty: T, facts: F, mark: '' }), activity: () => 'tessie', skin: () => 'navy', reducedMotion: true });
    book.open(); book.show('boats');
    const html = book.el.innerHTML;
    const one = (id) => { const m = new RegExp(`<div class="lb-en [^"]*"[^>]*data-entry="${id}"[\\s\\S]*?</div></div>`).exec(html); return m?.[0] ?? ''; };
    const run = one('runabout'), cru = one('sail');
    assert.match(run, /data-state="met"/); assert.match(run, /lb-cancel/); assert.match(run, /deepest from 9\.4 m/); assert.match(run, /first 2026-12-02/);
    assert.match(cru, /data-state="unseen"/); assert.match(cru, /Out 09:00–19:30 · every start/); assert.match(cru, />…</); assert.doesNotMatch(cru, /lb-cancel/);
    assert.doesNotMatch(cru, /\bnow\b|off Stateline|position|\bx=\d/i, 'an unseen entry names a timetable, never a place on the water');
  } finally { D?.uninstall?.(); }
});
