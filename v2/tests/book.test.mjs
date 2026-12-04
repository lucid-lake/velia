// The Logbook as a bound book (v2/ui/book.js): one book per activity, the common sections in both, one navy look over the live lake,
// sized from the window (a spread, or one page when the window is narrow or short) and placed in Setup's place, the keys. The browser half:
// v2/tests/pages/logbook.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { bookLayout, BOOK, sectionsFor, COMMON, resolveShow, sketchSvg, summaryLine, createLogBook } from '../ui/book.js';
import { activityFor, cardUp } from '../ui/logbook.js';
import { pagePlace, lakeShift } from '../ui/lakePage.js';
import { createServices } from '../../src/sim/core/services.js';

test('the size comes from the window: at most 70 % by 80 % and 760 × 520 px, the page\'s proportion; one page when narrow or short', () => {
  for (const [vw, vh] of [[1280, 720], [1920, 1080], [1440, 900], [2560, 1440], [1200, 760]]) {
    const L = bookLayout({ vw, vh });
    assert.equal(L.one, false, `${vw}×${vh}: a spread`);
    assert.ok(L.W <= BOOK.maxW + 1 && L.H <= BOOK.maxH + 1, `${vw}×${vh}: capped (${L.W}×${L.H})`);
    assert.ok(L.W <= vw * BOOK.wFrac + 1 && L.H <= vh * BOOK.hFrac + 1, `${vw}×${vh}: inside 70 % × 80 % (${L.W}×${L.H})`);
    assert.ok(Math.abs(L.W / L.H - BOOK.ratio) < 0.01, `${vw}×${vh}: the page's proportion`);
    assert.ok(L.x >= 0 && L.x + L.W + BOOK.tabW * L.s <= vw && L.y >= 0 && L.y + L.H <= vh, `${vw}×${vh}: on screen with its tabs`);
  }
  for (const [vw, vh] of [[800, 600], [1024, 640], [700, 900], [1280, 460], [844, 390], [390, 844]]) {
    const L = bookLayout({ vw, vh });
    assert.equal(L.one, true, `${vw}×${vh}: one page`);
    assert.ok(L.x + L.W + BOOK.tabWOne * L.s <= vw + 1 && L.y + L.H <= vh, `${vw}×${vh}: fits (${JSON.stringify(L)})`);
  }
  assert.equal(bookLayout({ vw: 1920, vh: 1080, narrow: true }).one, true, 'a phone\'s screen: one page');
  const a = bookLayout({ vw: 1920, vh: 1080 }), b = bookLayout({ vw: 1200, vh: 760 });
  assert.ok(b.W <= a.W && b.s < a.s, 'a smaller window: a smaller book, smaller type');
});

test('over the live lake: the book in Setup\'s place, its tabs left of the lake\'s share, so the boat shows on the right', () => {
  for (const [vw, vh, spread] of [[1280, 720, true], [1440, 900, true], [1920, 1080, true], [1024, 768, false], [800, 600, false]]) {
    const P = pagePlace(vw), L = bookLayout({ vw, vh, place: P }), right = L.x + L.W + (L.one ? BOOK.tabWOne : BOOK.tabW) * L.s;
    assert.equal(L.one, !spread, `${vw}×${vh}: ${spread ? 'a spread' : 'one page'}`);
    assert.equal(L.x, P.x, `${vw}×${vh}: its left edge is Setup's card's (${L.x})`);
    assert.ok(right <= P.right + 1 && lakeShift(right, vw) > 0, `${vw}×${vh}: the tabs end at ${Math.round(right)} px, the lake framed right of them`);
    assert.ok(L.y >= 0 && L.y + L.H <= vh, `${vw}×${vh}: inside the height`);
  }
  const ph = bookLayout({ vw: 844, vh: 390, narrow: true, place: pagePlace(844) });
  assert.deepEqual(ph, bookLayout({ vw: 844, vh: 390, narrow: true }), 'a phone: its own full-screen book, the place ignored');
});

test('each activity sees its own book and the common sections, never the other\'s', () => {
  const sail = sectionsFor('boat'), tessie = sectionsFor('tessie');
  assert.deepEqual(sail, ['voyages', 'moments', 'seamanship', 'words', ...COMMON]);
  assert.deepEqual(tessie, ['bounty', 'boats', 'skills', ...COMMON]);   // Bounty · Boats · Skills, then Places · Corners · The lake
  assert.deepEqual(COMMON, ['places', 'corners', 'lake']);
  for (const id of ['bounty', 'boats', 'skills']) assert.ok(!sail.includes(id), `Sail has no ${id}`);
  for (const id of ['voyages', 'moments', 'seamanship', 'words']) assert.ok(!tessie.includes(id), `Tessie has no ${id}`);
  assert.deepEqual(resolveShow('tessie'), { book: 'tessie', section: 'bounty' }, 'her door opens her book');
  assert.deepEqual(resolveShow('sea'), { book: 'boat', section: 'seamanship' }, 'the old page names still open their section');
  assert.deepEqual(resolveShow('corners'), { book: null, section: 'corners' }, 'a common section opens in either book');
  assert.deepEqual(resolveShow('tessie', { tessie: false }), { book: 'boat', section: 'voyages' }, 'no Tessie here: the Sail book');
});

test('the activity: the card\'s pick while the card is up, else the one played; the voyage log rests under the card', () => {
  const D = installDom();
  try {
    const S = createServices();
    let menuOpen = false, pick = 'boat', as = 'boat';
    S.provide('menu', { get isOpen() { return menuOpen; } });
    S.provide('vesselPick', { get: () => pick });
    S.provide('played', { get as() { return as; } });
    assert.equal(cardUp(S), false, 'in play: no card');
    menuOpen = true; assert.equal(cardUp(S), true, 'the Menu card up');
    pick = 'tessie'; assert.equal(activityFor(S), 'tessie', 'over the card: the card\'s pick');
    menuOpen = false;
    assert.equal(activityFor(S), 'boat', 'in play: the played (the boat)');
    as = 'tessie'; assert.equal(activityFor(S), 'tessie', 'in play as Tessie: her book');
  } finally { D?.uninstall?.(); }
});

test('the sketch and the summary line', () => {
  const chart = { bounds: { x0: -1000, x1: 1000, z0: -1000, z1: 1000 }, shore: [[-900, -900], [900, -900], [900, 900], [-900, 900]], island: [[0, 0], [20, 0], [20, 20]], places: { island: { x: 10, z: 10 } } };
  const svg = sketchSvg({ chart, lines: [{ pts: [[0, 0], [200, 100], [400, 300]] }], names: [{ text: 'Fannette Island', x: 0, z: 0 }], found: () => true });
  assert.match(svg, /class="shore"/); assert.match(svg, /class="trk "/); assert.match(svg, /Fannette Island/); assert.match(svg, /N ↑/);
  assert.equal(summaryLine({ dur: 46 * 60, dist: 5.8 * 1852, best: 6.4 * 0.514444 }), '46 min sailed · 5.8 nm · best 6.4 kn');
});

test('the book: opens on its activity\'s tabs, Tab turns through the whole book, Esc closes', () => {
  const D = installDom({ width: 1280, height: 720 });
  try {
    let act = 'boat', opened = 0, closed = 0;
    const entries = [{ id: 'island', kind: 'place', name: 'the island', foundAt: '2026-07-04T15:00:00Z', hour: 15.1, sound: 'wind in the ruin' }, { id: 'tack', kind: 'moment', name: 'first tack', foundAt: null }];
    const tessie = { name: 'Tessie', views: () => [{ id: 'emerald', label: 'Emerald Bay<i>1 of 4</i>', lead: '<span>Level 2</span>', rows: [{ id: 'a', t: '◆ Lake sailboats', g: '1 wrecked', got: true }] }, { id: 'skills', label: 'skills<i>1 point to spend</i>', lead: '', rows: [{ id: 'dash', t: 'Dash', g: 'press to unlock', press: true }] }], press: () => true };
    const book = createLogBook({ entries: () => entries, tessie, activity: () => act, onOpen: () => opened++, onClose: () => closed++, reducedMotion: true });
    book.open();
    assert.equal(book.isOpen, true); assert.equal(opened, 1);
    assert.equal(book.el.dataset.skin, undefined, 'one look: no skin to swap');
    const tabs = () => [...book.el.querySelectorAll('[data-tab]')].map((t) => t.dataset.tab);
    assert.deepEqual(tabs(), sectionsFor('boat'), 'the Sail book\'s tabs');
    assert.equal(book.section, 'voyages', 'it opens on the voyages');
    assert.equal(book.el.querySelector('.lb-book').getAttribute('role'), 'dialog');
    assert.match(book.el.querySelector('.lb-book').getAttribute('aria-label'), /The Log of Halcyon/);
    const walked = new Set([book.section]);
    for (let i = 0; i < 30; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); walked.add(book.section); }
    assert.deepEqual([...walked].sort(), sectionsFor('boat').slice().sort(), 'Tab reaches every section and comes round');
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    assert.equal(book.isOpen, false, 'Esc closes'); assert.equal(closed, 1);
    act = 'tessie';
    book.open();
    assert.deepEqual(tabs(), sectionsFor('tessie'), 'as Tessie: her book\'s tabs only');
    assert.equal(book.section, 'bounty');
    assert.match(book.el.textContent, /Tessie’s Book/);
    book.show('places'); assert.equal(book.section, 'places', 'a common section in her book');
    assert.match(book.el.textContent, /reached 4 Jul, 15:06/, 'a reached place: the day and the time');
    book.close(); act = 'boat';
    book.show('tessie'); assert.equal(book.book, 'tessie', 'her door opens her book even from Sail');
    book.dispose();
  } finally { D?.uninstall?.(); }
});
