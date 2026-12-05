// The layer switch through the lenses (v2/ui/chart/mapUx.js mountMapUx, layerIcons.js LAYERS): what a lens hides or adds comes from the
// layer table, so a trip through Tessie's lens and back leaves Sail as it was (Marks, Wind and Regatta's Races chip). A small stand-in
// for the DOM: the switch only builds buttons, sets attributes and listens.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mountMapUx, readSailorRows, SAILOR_KEY } from '../ui/chart/mapUx.js';
import { LAYERS } from '../ui/chart/layerIcons.js';

class El {
  constructor(tag) { this.tag = tag; this.kids = []; this.attrs = new Map(); this.dataset = {}; this.style = { setProperty() {} }; this.listeners = {}; this.hidden = false; this.parent = null; this.innerHTML = ''; this.textContent = ''; }
  get firstChild() { return this.kids[0] ?? null; }
  appendChild(k) { k.remove(); k.parent = this; this.kids.push(k); return k; }
  insertBefore(k, ref) { k.parent = this; this.kids.splice(Math.max(0, this.kids.indexOf(ref)), 0, k); return k; }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  contains(n) { return n === this || this.kids.some((k) => k.contains(n)); }
  all() { return this.kids.flatMap((k) => [k, ...k.all()]); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  removeAttribute(k) { this.attrs.delete(k); }
  hasAttribute(k) { return this.attrs.has(k); }
  toggleAttribute(k, on) { if (on) this.attrs.set(k, ''); else this.attrs.delete(k); }
  addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
  removeEventListener() {}
  after() {}
  querySelector(sel) { return sel === 'canvas' ? (this.canvas ??= new El('canvas')) : null; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  getContext() { return null; }
  click() { const e = { target: { closest: () => this }, stopPropagation() {} }; for (let n = this; n; n = n.parent) for (const f of n.listeners.click ?? []) f(e); }   // bubbles
}
const memStore = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

const had = globalThis.document;   // the switch reads `document` when it re-fills: one stand-in for the whole file
globalThis.document = { getElementById: () => null, createElement: (t) => new El(t), head: new El('head'), activeElement: null };
after(() => { if (had === undefined) delete globalThis.document; else globalThis.document = had; });

function mount({ storage = memStore() } = {}) {
  {
    const el = new El('div'), ctl = new El('div');
    const redraws = [];
    const ux = mountMapUx({ el, ctl, touch: () => false, redraw: () => redraws.push(1), ink: () => '', insets: () => ({}) }, { storage, cursor: false });
    const words = (sel) => ctl.all().filter((b) => b.tag === 'button' && sel(b)).map((b) => b.dataset.word);
    const button = (id) => ctl.all().find((b) => b.tag === 'button' && (b.dataset.layer === id || b.dataset.sailor === id));
    return { ux, storage, chips: () => words((b) => b.dataset.layer), toggles: () => words((b) => b.dataset.sailor && !b.hidden), button };
  }
}

test('the switch starts as Sail: Starts · Anchorages, then Depth · Marks · Wind · Services', () => {
  const m = mount();
  assert.deepEqual(m.chips(), ['Starts', 'Anchorages']);
  assert.deepEqual(m.toggles(), ['Depth', 'Marks', 'Wind', 'Services']);
  assert.deepEqual(m.ux.sailor, { depth: true, marks: true, wind: true, services: false });
});

test('Sail to Tessie to Sail: Marks, Wind and (in Regatta) the Races chip come back', () => {
  const m = mount();
  m.ux.setRaces(true);
  m.ux.setLens('tessie');
  assert.deepEqual(m.chips(), ['Dive spots', 'Sightings'], 'Tessie: her two chips, no Races');
  assert.deepEqual(m.toggles(), ['Depth'], 'Tessie hides Marks, Wind and Services');
  assert.deepEqual(m.ux.sailor, { depth: true, marks: false, wind: false, services: false });
  m.ux.setLens('boat');
  assert.deepEqual(m.chips(), ['Starts', 'Anchorages', 'Races'], 'back on Sail in Regatta: Races is back');
  assert.deepEqual(m.toggles(), ['Depth', 'Marks', 'Wind', 'Services']);
  assert.deepEqual(m.ux.sailor, { depth: true, marks: true, wind: true, services: false });
  assert.deepEqual(m.ux.bar, ['birthplaces', 'anchorages', 'races']);
});

test('a toggle turned off in Sail stays off through Tessie\'s lens and in storage; a lens that hides it keeps its state', () => {
  const m = mount();
  m.button('wind').click();
  assert.equal(m.ux.sailor.wind, false);
  m.ux.setLens('tessie'); m.ux.setLens('boat');
  assert.equal(m.ux.sailor.wind, false, 'still off');
  assert.equal(m.ux.sailor.marks, true);
  m.button('services').click();
  m.ux.setLens('tessie');
  assert.equal(m.ux.sailor.services, false, 'Tessie\'s lens draws no Services');
  m.ux.setLens('boat');
  assert.equal(m.ux.sailor.services, true, 'Services turned on in Sail comes back on');
  assert.deepEqual(readSailorRows(m.storage), { depth: true, marks: true, wind: false, services: true });
});

test('a stored toggle state survives a reload: a new switch on the same storage reads it back', () => {
  const m = mount();
  m.button('services').click(); m.button('wind').click();
  const again = mount({ storage: m.storage });
  assert.equal(again.ux.sailor.services, true);
  assert.equal(again.ux.sailor.wind, false);
  assert.equal(again.ux.sailor.depth, true);
});

test('the chips and toggles come from the table: every layer shows in at least one lens, and a choice opens a card only where the table says', () => {
  for (const l of LAYERS) assert.ok(l.lenses.length > 0, l.id);
  const m = mount();
  assert.equal(JSON.parse(m.storage.getItem(SAILOR_KEY) ?? 'null'), null, 'nothing stored until a toggle is touched');
  assert.deepEqual(LAYERS.filter((l) => l.kind === 'choice' && !l.opensCard).map((l) => l.id), ['seen']);
});
