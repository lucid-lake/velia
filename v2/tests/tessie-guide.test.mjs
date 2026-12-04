// Tessie's Boats tab (G1): the book's tab order, the entries, seen and met, the records moved off the Bounty rows, and no position
// for an unseen boat. Pure guide (v2/sim/tessieGuide.js, ui/tessieLog.js) plus the book on its stub DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { createTessieBounty } from '../sim/tessieBounty.js';
import { ENTRIES, SEEN_KIND, guideEntries, stateOf, stampOf } from '../sim/tessieGuide.js';
import { tessiePage } from '../ui/tessieLog.js';
import { SKETCHES } from '../ui/boatSketches.js';
import { createLogBook, sectionsFor } from '../ui/book.js';

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('tab order: Bounty · Boats · Skills, then Places · Corners · The lake', () => {
  assert.deepEqual(sectionsFor('tessie'), ['bounty', 'boats', 'skills', 'places', 'corners', 'lake']);
});

test('every entry has a sketch; pontoon, paddle-wheeler and jet ski are dashed placeholders; the cruiser has no craft yet', () => {
  for (const e of ENTRIES) assert.ok(SKETCHES[e.sketch], `${e.id} has a sketch`);
  assert.deepEqual(ENTRIES.filter((e) => e.ph).map((e) => e.sketch).sort(), ['jetski', 'paddlewheel', 'pontoon', 'pontoon']);
  for (const k of ['pontoon', 'paddlewheel', 'jetski']) assert.match(SKETCHES[k], /class="bs ph"/);
  for (const k of ['runabout', 'cruiser', 'sailboat', 'kayak']) assert.doesNotMatch(SKETCHES[k], /class="bs ph"/);
  assert.equal(ENTRIES.find((e) => e.id === 'cruiser').type, null);
  assert.equal(ENTRIES.find((e) => e.id === 'pontoon').type, 'pontoon'); assert.equal(ENTRIES.find((e) => e.id === 'sup').type, 'sup');
  assert.equal(SEEN_KIND.pontoon, 'pontoon'); assert.equal(SEEN_KIND.sup, 'sup'); assert.doesNotMatch(SKETCHES.sup, /class="bs ph"/);
  assert.equal(guideEntries({ byType: {}, seen: [] }).find((e) => e.id === 'pontoon').soon, false, 'the pontoon is a live type, not soon');
  for (const id of Object.values(SEEN_KIND)) assert.ok(ENTRIES.some((e) => e.id === id), `${id} is an entry`);
});

test('seen and met: unseen shows no story, seen shows it, a wreck makes it met with the records and its first day', () => {
  const T = createTessieBounty({ storage: memStore() });
  let list = guideEntries(T.state());
  const by = (id) => list.find((e) => e.id === id);
  assert.equal(by('runabout').state, 'unseen'); assert.equal(by('runabout').story, null); assert.equal(by('halcyon').state, 'seen', 'her own boat is always seen');
  assert.equal(T.see('runabout'), true); assert.equal(T.see('runabout'), false, 'seen once');
  list = guideEntries(T.state()); assert.equal(by('runabout').state, 'seen'); assert.ok(by('runabout').story);
  T.score({ kind: 'runabout', depthM: 9.4, sinceS: 3.1 }, { day: '2026-12-02' });
  list = guideEntries(T.state());
  const r = by('runabout'); assert.equal(r.state, 'met'); assert.equal(r.count, '1 wrecked');
  assert.deepEqual(r.records, ['deepest from 9.4 m', '1 unseen', 'fastest 3.1 s']); assert.equal(r.first, '2026-12-02'); assert.deepEqual(r.stamp, { d: '2', m: 'DEC' });
  T.score({ kind: 'kayak', splash: true }, { day: '2026-12-02' });
  assert.equal(guideEntries(T.state(), (id) => id === 'kayak').find((e) => e.id === 'kayak').count, '1 splashed');
  assert.equal(stampOf('nope'), null); assert.equal(stateOf(ENTRIES[3], { byType: {}, seen: [] }), 'unseen');
});

test('the records moved: the Bounty rows keep the count only; a save keeps seen through a reload', () => {
  const st = memStore(), T = createTessieBounty({ storage: st });
  T.score({ kind: 'sail', depthM: 9.4, sinceS: 2 }, { day: '2026-12-02' }); T.see('kayak');
  const P = tessiePage({ bounty: T, mark: '' }), views = P.views();
  assert.deepEqual(views.map((v) => v.id), ['emerald', 'south', 'boats', 'skills']);
  const row = views[0].rows.find((r) => r.id === 'sail');
  assert.equal(row.g, '1 wrecked'); assert.doesNotMatch(row.g, /deepest|unseen|fastest|first/);
  assert.deepEqual(createTessieBounty({ storage: st }).state().seen, ['kayak']);
  const boats = views[2]; assert.equal(boats.entries.length, ENTRIES.length); assert.match(boats.label, /^Boats<i>/);
});

test('the book: the Boats tab opens, shows every entry; an unseen one is dashed with a timetable hint and no position', () => {
  const D = installDom({ width: 1280, height: 720 });
  try {
    const T = createTessieBounty({ storage: memStore() });
    T.score({ kind: 'runabout', depthM: 2 }, { day: '2026-12-02' }); T.see('sail');
    const book = createLogBook({ entries: () => [], tessie: tessiePage({ bounty: T, mark: '' }), activity: () => 'tessie', skin: () => 'navy', reducedMotion: true });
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
    const book = createLogBook({ entries: () => [], tessie: tessiePage({ bounty: T, mark: '' }), activity: () => 'tessie', skin: () => 'navy', reducedMotion: true });
    book.open(); book.show('boats');
    const html = book.el.innerHTML;
    const one = (id) => { const m = new RegExp(`<div class="lb-en [^"]*"[^>]*data-entry="${id}"[\\s\\S]*?</div></div>`).exec(html); return m?.[0] ?? ''; };
    const run = one('runabout'), cru = one('cruiser');
    assert.match(run, /data-state="met"/); assert.match(run, /lb-cancel/); assert.match(run, /deepest from 9\.4 m/); assert.match(run, /first 2026-12-02/);
    assert.match(cru, /data-state="unseen"/); assert.match(cru, /Out 06:00–20:30 · Ski Run/); assert.match(cru, />…</); assert.doesNotMatch(cru, /lb-cancel/);
    assert.doesNotMatch(cru, /\bnow\b|off Stateline|position|\bx=\d/i, 'an unseen entry names a timetable, never a place on the water');
  } finally { D?.uninstall?.(); }
});
