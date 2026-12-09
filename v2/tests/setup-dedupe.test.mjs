// Setup on v2 is one page with no tabs and one row: the graphics quality.
//   the old cause   a stored edgeInstruments 'off' (v1's Setup › Aids row) hid the nav column while the cockpit's PRO was on
//   the fix         v2 takes every other row and the tab strip off its card (setup.js removeRows) and reads a retired key
//                   as v2's value (retiredSettings.js v2Settings), so no old stored value can switch a rule off; v1's page and store are untouched
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettings } from '../../src/ui/settings.js';
import { pagesHtml } from '../../src/ui/homePages.js';
import { featureSettings } from '../../src/features/setup.js';
import { WATERS, WATERS_SOON } from '../../src/sim/waters/index.js';
import { VESSELS, VESSELS_SOON } from '../../src/sim/vessels/index.js';
import { removeRows } from '../ui/setup.js';
import { RETIRED_KEYS, v2Settings } from '../ui/retiredSettings.js';
import { feature } from '../../src/core/features.js';
import { createNavColumn } from '../../src/ui/navColumn.js';
import { createPassage } from '../../src/ui/passage.js';
import { createServices } from '../../src/sim/core/services.js';

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const page = () => pagesHtml({ waters: WATERS, vessels: VESSELS, wChosen: WATERS[0].id, vChosen: VESSELS[0].id, wSoon: WATERS_SOON, vSoon: VESSELS_SOON, features: featureSettings({ fireworks: true, kayaks: '1' }) });
const setupPanel = (html) => html.slice(html.indexOf('data-page="settings"'), html.indexOf('data-page="about"'));
// a card root over v1's Setup html: its tab strip, its panels (id tp-set-*) and their .set rows, with the few queries removeRows makes
function fakeRoot(html) {
  const panel = setupPanel(html);
  const mk = (o) => ({ children: [], hidden: false, attrs: new Map(), ...o, remove() { const p = this.parent; if (p) p.children.splice(p.children.indexOf(this), 1); }, removeAttribute(k) { this.attrs.delete(k); } });
  const pg = mk({ kind: 'pg' }), tabs = mk({ kind: 'tablist', parent: pg }); pg.children.push(tabs);
  for (const m of panel.matchAll(/id="tp-set-(\w+)"[^>]*>/g)) {
    const end = panel.indexOf('id="tp-set-', m.index + 5), body = panel.slice(m.index, end < 0 ? undefined : end);
    const tp = mk({ kind: 'tp', id: `tp-set-${m[1]}`, parent: pg, hidden: / hidden/.test(m[0]) });
    for (const r of body.matchAll(/class="set[^"]*" data-set="([^"]+)"/g)) tp.children.push(mk({ kind: 'set', set: r[1], parent: tp }));
    pg.children.push(tp);
  }
  const all = (n) => n.children.flatMap((c) => [c, ...all(c)]);
  const q = (n, sel) => {
    if (sel === '.set[data-set]') return all(n).filter((x) => x.kind === 'set');
    if (sel === '[role=tablist]') return all(n).filter((x) => x.kind === 'tablist');
    if (sel === '.tp:not(#tp-set-screen)') return all(n).filter((x) => x.kind === 'tp' && x.id !== 'tp-set-screen');
    if (sel === '#tp-set-screen') return all(n).filter((x) => x.id === 'tp-set-screen');
    return [];
  };
  for (const n of all(pg)) if (n.kind === 'set') n.dataset = { set: n.set };
  const wrap = (n) => ({ querySelectorAll: (sel) => q(n, sel), querySelector: (sel) => q(n, sel)[0] ?? null });
  const root = { pg, querySelectorAll: () => [], querySelector: (sel) => (sel === '.pg[data-page=settings]' ? { ...wrap(pg) } : null) };
  return root;
}
const setsLeft = (root) => root.pg.children.filter((c) => c.kind === 'tp').flatMap((t) => t.children.map((r) => r.set));

test('the card: v2 keeps the quality row, takes every other row, the tab strip and the other panels off; v1\'s page still has them all', () => {
  const html = page(), root = fakeRoot(html);
  const before = setsLeft(root);
  assert.ok(before.length >= 20 && before.includes('text') && before.includes('crewTrim'), `v1's page has ${before.length} rows (v1 at /classic/ unchanged)`);
  assert.ok(root.pg.children.some((c) => c.kind === 'tablist') && root.pg.children.filter((c) => c.kind === 'tp').length === 4, 'v1: a tab strip over four panels');
  const removed = removeRows(root);
  assert.ok(removed.includes('tabs'), 'the strip goes');
  assert.deepEqual(setsLeft(root), ['quality'], 'one panel (Screen) with the one row');
  assert.deepEqual(root.pg.children.map((c) => c.kind), ['tp'], 'no strip, one panel');
  assert.equal(root.pg.children[0].hidden, false, 'the panel shows');
  assert.deepEqual(removeRows(root), [], 'a second call is a no-op');
});

test('the store as v2 reads it: a retired key reads as v2\'s value whatever is stored; quality passes through; v1\'s value is left alone', () => {
  const stored = { _v: 2, edgeInstruments: 'off', crewTrim: false, music: false, keyHints: false, hud: 'full', profile: 'race', sound: false, quality: 'high', proMode: true };
  const st = memStore({ 'lakeshore.settings.v1': JSON.stringify(stored) });
  const raw = createSettings({ storage: st }), s = v2Settings(raw);
  assert.equal(raw.get('crewTrim'), false, 'v1 still reads its choice'); assert.equal(raw.get('music'), false);
  for (const [k, v] of Object.entries(RETIRED_KEYS)) assert.equal(s.get(k), v, `${k} reads as ${v} on v2`);
  assert.deepEqual([s.get('crewTrim'), s.get('music'), s.get('keyHints')], [true, true, true], 'the traps: an old "off" cannot silence v2 or switch a rule off');
  assert.equal(s.get('sound'), false, 'sound is still read as stored: Conditions\' mute writes it');
  assert.equal(s.get('quality'), 'high'); assert.equal(s.get('proMode'), true, 'kept keys pass through');
  let heard = null; const off = s.on((k, v) => { heard = [k, v]; });
  s.set('proMode', false); assert.deepEqual(heard, ['proMode', false], 'set and on are the store\'s own'); off();
  assert.equal(JSON.parse(st.m.get('lakeshore.settings.v1')).crewTrim, false, 'nothing clears v1\'s stored value');
  assert.equal(v2Settings(null), null);
  assert.equal(v2Settings(s), s, 'wrapping twice is one wrap');
  // v1's Balanced card: v2 has none, so it reads as Auto
  const b = v2Settings(createSettings({ storage: memStore({ 'lakeshore.settings.v1': JSON.stringify({ _v: 2, quality: 'balanced' }) }) }));
  assert.equal(b.get('quality'), 'auto');
  for (const q of ['auto', 'high', 'low']) assert.equal(v2Settings(createSettings({ storage: memStore({ 'lakeshore.settings.v1': JSON.stringify({ _v: 2, quality: q }) }) })).get('quality'), q);
  // none saved: the device's default (src/core/features.js qualityDefault: Battery on a phone or a tablet, owner 2026-12-08); this node page is a desktop
  const fresh = createSettings({ storage: memStore({}) });
  assert.equal(fresh.chosen('quality'), false); assert.equal(v2Settings(fresh).get('quality'), feature('qualityDefault').tier);
  assert.equal(feature('qualityDefault').tier, 'auto', 'a desktop page: Auto');
  fresh.set('quality', 'high'); assert.equal(fresh.chosen('quality'), true); assert.equal(v2Settings(fresh).get('quality'), 'high', 'a saved choice wins');
});

// the column's show rule, on the services ui/sail.js gives it (no boat needed for on/off: a still boat state)
function column(stored, { pro }) {
  const services = createServices();
  const state = { cog: 0, sog: 2, trueWind: { speed: 5, angle: 0.8 }, heel: 0.1, rudderAngle: 0, x: 0, z: 0 };
  services.provide('player', { phys: { state } });
  services.provide('controls', { hint: { current: 'none' }, get tools() { return { bino: { k: 0 } }; }, get pro() { return pro; } });
  services.provide('calm', { mode: 'calm' });
  services.provide('chart', { chart: { toggle: { big: false, pinned: false } }, get state() { return { waypoint: null, dest: null }; } });
  const settings = createSettings({ storage: memStore({ 'lakeshore.settings.v1': JSON.stringify({ _v: 2, ...stored }) }) });
  let t = 0; const win = { performance: { now: () => (t += 1100) }, innerHeight: 1080, setTimeout: (f) => f(), clearTimeout() {} };
  const doc = { head: { children: [], appendChild(c) { this.children.push(c); } }, body: { children: [], appendChild(c) { this.children.push(c); } }, documentElement: { classList: { contains: () => false } },
    getElementById: () => null,
    createElement: () => { const set = new Set(); const n = { children: [], style: {}, dataset: {}, textContent: '', setAttribute() {}, appendChild(c) { n.children.push(c); return c; }, remove() {},
      classList: { add: (c) => set.add(c), remove: (c) => set.delete(c), toggle: (c, on) => ((on ?? !set.has(c)) ? set.add(c) : set.delete(c)), contains: (c) => set.has(c) } };
      Object.defineProperty(n, 'className', { get: () => [...set].join(' '), set: (v) => { set.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) set.add(c); } }); return n; } };
  const v1 = createNavColumn({ services: { get: (k) => services.get(k), provide() {} }, settings, getMode: () => 'sail', passage: createPassage({ services }), doc, win });
  v1.update(); v1.update();
  return { v1: v1.el.classList.contains('on') };
}

// v2 has no nav column since 2026-11-25 (PRO's numbers live on the dials since 2026-11-28; no Setup row): v1 keeps its row
test('v1 (/classic/) still honours its edge instruments row', () => {
  assert.equal(column({ edgeInstruments: 'off' }, { pro: true }).v1, false, 'v1 (/classic/) keeps its row: off hides it there');
});
