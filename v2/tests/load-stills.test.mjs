// The loading page's stills (v2/ui/loadStills.js, tools/loading_shell.py V2_STILL_JS): the rule that picks one per load (a start's
// signature, a random still on a session's first load, the saved start's on a later load), the shell's script run against it, the
// captions, the rotation of a slow first load, and the stills' data.
import { test } from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { LOAD_STILLS, PHONE_STILLS, SIGNATURE, STILL_ALIAS, FIRST_STILL, FIRST_START, SESSION_KEY, ROTATE, stillsFor, pickStill, rotationFrom, rotates, installLoadStills, placeFor, showPlace } from '../ui/loadStills.js';
import { BIRTH_ALIAS, BIRTH } from '../sim/birthplace.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ALL_ROWS = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')).stillRows;
const ROWS = ALL_ROWS.filter((r) => r.load !== false);   // the loading turn's rows; load: false is a Photobook print only
const SHELL = readFileSync(resolve(ROOT, 'v2/index.html'), 'utf8');

const SIGS = ['skirun', 'lakeside', 'zephyr', 'sandharbor', 'tahoecity'];   // the five starts' signatures, after the Emerald Bay six
const GLIDE = ['glidecove', 'glidepara', 'glidecockpit', 'skyturn', 'skylift', 'lightning'];   // the glider pictures: one over Zephyr Cove, the paraglider off Ski Run, the cockpit above Emerald Bay (desktop only, no start's signature)
test('the turn: the stills at the bar, a signature for every start; a phone may show the glass boat and the day and dusk signatures', () => {
  const desk = stillsFor({ fireworks: true }), phone = stillsFor({ fireworks: false });
  assert.deepEqual(desk, ['glassboat', 'emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow', ...SIGS, ...GLIDE]);
  assert.deepEqual(desk, LOAD_STILLS);
  assert.equal(FIRST_STILL, 'glassboat');
  assert.deepEqual(phone, ['glassboat', 'emerald', ...SIGS]);
  assert.deepEqual(rotationFrom('glassboat', desk), ['emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow', ...SIGS, ...GLIDE]);
  assert.deepEqual(rotationFrom('emerald', desk), ['fireworks', 'tessie', 'milkyway', 'rainbow', ...SIGS, ...GLIDE, 'glassboat']);
  for (const gone of ['marina', 'kayak', 'kayakers', 'teahouse']) assert.ok(!desk.includes(gone), `${gone} is out of the turn`);
});

test('pickStill: a start carried by the load shows its signature, with no session key, with site data blocked or not', () => {
  assert.deepEqual(pickStill({ carried: 'fannette' }), { id: 'emerald', why: 'start' });
  assert.deepEqual(pickStill({ carried: 'narrows', firstOfSession: true }), { id: 'fireworks', why: 'start' }, 'a carried start is never a first load');
  assert.equal(pickStill({ carried: 'tessie' }).id, 'emerald', 'the alias tessie reads as Off Fannette');
  for (const [start, id] of [['ski-run', 'skirun'], ['harbour', 'lakeside'], ['lakeside', 'lakeside'], ['zephyr-cove', 'zephyr'], ['incline', 'zephyr'], ['sand-harbor', 'sandharbor'], ['lake', 'sandharbor'], ['tahoe-city', 'tahoecity']]) {
    assert.equal(pickStill({ carried: start }).id, id, `${start}: its own signature`);
    assert.equal(pickStill({ carried: start, phone: true }).id, id, `${start}: its signature on a phone too`);
  }
  assert.equal(pickStill({ carried: 'nowhere' }).id, 'glassboat', 'an unknown start: the glass boat');
  assert.deepEqual(pickStill({ as: 'tessie', carried: 'ski-run' }), { id: 'tessie', why: 'start' }, 'Dive in on a far pin: the Tessie still');
  assert.equal(pickStill({ as: 'tessie', carried: 'ski-run', phone: true }).id, 'glassboat', 'a phone has no Tessie still');
  assert.equal(pickStill({ carried: 'fannette', phone: true }).id, 'emerald', 'a phone gets Emerald Bay at Off Fannette');
  assert.equal(pickStill({ carried: 'narrows', phone: true }).id, 'glassboat', 'no fireworks on a phone');
  assert.equal(pickStill({ carried: 'fannette', phone: true, slow: true }).id, 'glassboat', 'Save-Data or 2g/3g: the glass boat');
});

test('pickStill: the first load of a session is random over the device\'s set, a later one is the saved start\'s signature', () => {
  const seen = new Set();
  for (let k = 0; k < 30; k++) seen.add(pickStill({ firstOfSession: true, rand: () => k / 30 }).id);
  assert.deepEqual([...seen].sort(), [...LOAD_STILLS].sort(), 'every still comes up on some first load');
  assert.equal(pickStill({ firstOfSession: true, rand: () => 0.9999 }).why, 'first');
  const ph = new Set();
  for (let k = 0; k < 14; k++) ph.add(pickStill({ firstOfSession: true, phone: true, rand: () => k / 14 }).id);
  assert.deepEqual([...ph].sort(), [...PHONE_STILLS].sort());
  assert.deepEqual([...new Set(Array.from({ length: 6 }, (_, k) => pickStill({ firstOfSession: true, phone: true, slow: true, rand: () => k / 6 }).id))], ['glassboat']);
  assert.deepEqual(pickStill({ saved: 'narrows' }), { id: 'fireworks', why: 'later' });
  assert.deepEqual(pickStill({ saved: '' }), { id: 'emerald', why: 'later' }, 'no saved start: the first visit\'s row, Off Fannette');
  assert.equal(pickStill({ saved: 'harbour' }).id, 'lakeside', 'a plain reload at Lakeside Marina: its signature');
  assert.equal(pickStill({ saved: 'nowhere' }).id, 'glassboat', 'a start with no signature shows the glass boat');
});

test('pickStill: ?still= wins, an unknown id is ignored, an automated browser keeps the glass boat', () => {
  assert.deepEqual(pickStill({ override: 'rainbow', carried: 'fannette' }), { id: 'rainbow', why: 'override' });
  assert.deepEqual(pickStill({ override: 'rainbow', automated: true }), { id: 'rainbow', why: 'override' });
  assert.deepEqual(pickStill({ override: 'nope', carried: 'narrows' }), { id: 'fireworks', why: 'start' });
  assert.deepEqual(pickStill({ automated: true, carried: 'narrows' }), { id: 'glassboat', why: 'auto' });
  assert.deepEqual(pickStill({ automated: true, firstOfSession: true }), { id: 'glassboat', why: 'auto' });
  assert.deepEqual(pickStill({ automated: true, override: 'pick', carried: 'narrows' }), { id: 'fireworks', why: 'start' }, '?still=pick runs the real rule in a test browser');
});

// ---- the shell's own script, run as the browser runs it, against pickStill ----
const JS = (() => {
  const a = SHELL.indexOf("var S = 'glassboat', W = 'first'"), b = SHELL.indexOf("H.dataset.still = S; H.dataset.stillWhy = W;", a);
  assert.ok(a > 0 && b > a, 'the still script is in v2/index.html');
  return SHELL.slice(a, b + "H.dataset.still = S; H.dataset.stillWhy = W;".length);
})();
const DESK_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17 Safari/605.1.15';
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17 Mobile/15E148 Safari/604.1';
function shell({ search = '', session = {}, local = {}, ua = DESK_UA, webdriver = false, conn = {}, rand = 0, blocked = false, width = 1440 } = {}) {
  const mem = (o) => { const m = new Map(Object.entries(o)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
  const ss = mem(session), ls = mem(local), H = { dataset: {} };
  const M = Object.create(Math); M.random = () => rand;
  const sb = { q: search, H, Math: M, decodeURIComponent, JSON, navigator: { userAgent: ua, webdriver, connection: conn, maxTouchPoints: ua === PHONE_UA ? 5 : 0 },
    window: { screen: { width, height: ua === PHONE_UA ? 390 : 900 } }, matchMedia: () => ({ matches: ua === PHONE_UA }), localStorage: ls,
    document: { createElement: () => ({ setAttribute() {} }), head: { appendChild() {} } } };
  if (blocked) { Object.defineProperty(sb, 'sessionStorage', { get() { throw new Error('blocked'); } }); Object.defineProperty(sb, 'localStorage', { get() { throw new Error('blocked'); } }); } else sb.sessionStorage = ss;
  vm.runInNewContext(JS, sb);
  return { id: H.dataset.still, why: H.dataset.stillWhy, key: ss.m.get(SESSION_KEY) ?? null };
}
const same = (shellOpts, pickOpts) => { const a = shell(shellOpts), b = pickStill(pickOpts); assert.deepEqual({ id: a.id, why: a.why }, b, JSON.stringify(shellOpts)); return a; };

test('the shell\'s script and pickStill agree on every case, and the session key is set at the pick', () => {
  const rand = 0.34, r = () => rand;
  const pick = { rand: r };
  // a plain first load: random; the key is set at first paint
  const first = same({ rand }, { ...pick, firstOfSession: true });
  assert.equal(first.why, 'first'); assert.equal(first.key, '1', 'the key is set by the head script, right after the pick');
  for (const rr of [0, 0.2, 0.5, 0.7, 0.99]) assert.equal(shell({ rand: rr }).id, pickStill({ firstOfSession: true, rand: () => rr }).id);
  // a plain later load: the saved start's signature, the first visit's row when none is saved
  same({ session: { [SESSION_KEY]: '1' }, local: { 'lakeshore.settings.v1': JSON.stringify({ birthplace: 'narrows' }) } }, { saved: 'narrows' });
  same({ session: { [SESSION_KEY]: '1' } }, { saved: '' });
  same({ session: { [SESSION_KEY]: '1' }, local: { 'lakeshore.settings.v1': JSON.stringify({ birthplace: 'ski-run' }) } }, { saved: 'ski-run' });
  same({ session: { [SESSION_KEY]: '1' }, local: { 'lakeshore.settings.v1': '{bad json' } }, { saved: '' });
  // the far-start reload: velia.pickOnLoad carries the start (and the activity)
  same({ session: { [SESSION_KEY]: '1', 'velia.pickOnLoad': JSON.stringify({ pick: 'narrows', go: 'narrows' }) } }, { carried: 'narrows' });
  same({ session: { 'velia.pickOnLoad': JSON.stringify({ pick: 'fannette' }) } }, { carried: 'fannette', firstOfSession: true });
  same({ session: { [SESSION_KEY]: '1', 'velia.pickOnLoad': JSON.stringify({ pick: 'ski-run', as: 'tessie' }) } }, { carried: 'ski-run', as: 'tessie' });
  same({ session: { 'velia.pickOnLoad': JSON.stringify({ pick: 'ski-run', as: 'tessie' }) }, ua: PHONE_UA }, { carried: 'ski-run', as: 'tessie', phone: true });
  // site data blocked: the reload carries ?birth= in the address; a plain load is always a first one
  const blocked = same({ search: '?birth=narrows', blocked: true }, { carried: 'narrows' });
  assert.equal(blocked.id, 'fireworks'); assert.equal(blocked.key, null);
  same({ search: '?birth=fannette&x=1', blocked: true }, { carried: 'fannette' });
  same({ search: '?birth=lakeside', blocked: true }, { carried: 'lakeside' });
  same({ blocked: true, rand: 0.8 }, { firstOfSession: true, rand: () => 0.8 });
  // a phone: its own set, Save-Data and a slow link keep the glass boat
  same({ ua: PHONE_UA, rand: 0.9 }, { phone: true, firstOfSession: true, rand: () => 0.9 });
  same({ ua: PHONE_UA, rand: 0.9, conn: { saveData: true } }, { phone: true, slow: true, firstOfSession: true, rand: () => 0.9 });
  same({ ua: PHONE_UA, conn: { effectiveType: '3g' }, session: { [SESSION_KEY]: '1', 'velia.pickOnLoad': JSON.stringify({ pick: 'fannette' }) } }, { phone: true, slow: true, carried: 'fannette' });
  same({ ua: PHONE_UA, session: { 'velia.pickOnLoad': JSON.stringify({ pick: 'fannette' }) } }, { phone: true, carried: 'fannette' });
  // ?still=, an unknown id, the automated guard and ?still=pick
  same({ search: '?still=milkyway&birth=narrows' }, { override: 'milkyway', carried: 'narrows' });
  same({ search: '?still=nope&birth=narrows' }, { override: 'nope', carried: 'narrows' });
  same({ webdriver: true, search: '?birth=narrows' }, { automated: true, carried: 'narrows' });
  same({ webdriver: true, search: '?birth=narrows&still=pick' }, { automated: true, override: 'pick', carried: 'narrows' });
  assert.equal(shell({ webdriver: true }).key, null, 'an automated load and a ?still= preview leave no session key');
  assert.equal(shell({ search: '?still=rainbow' }).key, null);
});

test('a duplicated tab copies the session key (a later load); a bfcache restore runs no head script (nothing picked)', () => {
  // a duplicated tab: sessionStorage is copied, the key is there: the saved start's signature, never a second random still
  const dup = shell({ session: { [SESSION_KEY]: '1' }, local: { 'lakeshore.settings.v1': JSON.stringify({ birthplace: 'fannette' }) }, rand: 0.9 });
  assert.deepEqual({ id: dup.id, why: dup.why }, { id: 'emerald', why: 'later' });
  // the script sets the key at the pick, so a bounce before the load ends still counts as the session's first load
  const bounced = shell({ rand: 0.1 });
  assert.equal(shell({ session: { [SESSION_KEY]: bounced.key } }).why, 'later');
  assert.ok(!/pageshow|persisted/.test(JS), 'a back/forward-cache restore: the head script has no pageshow hook, so nothing is picked on it');
});

test('the shell\'s data: the ids, the start map, the phone set and the aliases are the descriptor\'s and the module\'s', () => {
  const R = JSON.parse(/R = (\{"ids".*?\});\n/.exec(SHELL)[1]);
  assert.deepEqual(R.ids, ROWS.map((r) => r.id));
  assert.deepEqual(R.ids, [...LOAD_STILLS]);
  assert.deepEqual(R.ph, [...PHONE_STILLS]);
  assert.deepEqual(R.sig, { ...SIGNATURE });
  assert.deepEqual(R.al, { ...STILL_ALIAS });
  assert.deepEqual({ ...STILL_ALIAS }, { ...BIRTH_ALIAS }, 'v2/sim/birthplace.js BIRTH_ALIAS');
  assert.equal(R.first, FIRST_START); assert.equal(FIRST_START, BIRTH.first);
  assert.ok(SHELL.length - SHELL.indexOf('"ids"') > 0 && JS.length < 3000, `the pick is a small script (${JS.length} B)`);
});

// a small DOM: <html data-still, data-still-why>, #lk-load with .lk-bg > img.lk-still
function page(still, why = 'first') {
  const mk = (tag) => {
    const cls = new Set(); const attrs = {};
    return { tag, style: {}, dataset: {}, alt: '', decoding: '', src: '', complete: true, naturalWidth: 1920, children: [],
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      get className() { return [...cls].join(' '); }, set className(v) { cls.clear(); for (const c of v.split(' ')) cls.add(c); },
      setAttribute(k, v) { attrs[k] = v; }, getAttribute(k) { return attrs[k] ?? null; },
      appendChild(c) { this.children.push(c); return c; } };
  };
  const first = mk('img'); first.className = 'lk-still on'; first.setAttribute('sizes', '100vw');
  const bg = mk('div'); bg.children.push(first);
  bg.querySelector = (s) => (s === '.lk-still' ? first : null);
  const label = { dataset: { places: JSON.stringify({ glassboat: ['Emerald Bay \u00b7 Lake Tahoe', '38\u00b057\u2032 N 120\u00b006\u2032 W'], emerald: ['Test Cove \u00b7 Lake Tahoe', '39\u00b000\u2032 N 120\u00b000\u2032 W'] }) } };
  const b = { textContent: '' }, span = { textContent: '' };
  label.querySelector = (s) => (s === 'b' ? b : s === 'span' ? span : null);
  const root = { dataset: { state: 'company' }, querySelector: (s) => (s === '.lk-bg' ? bg : s === '.lk-plabel' ? label : null) };
  const doc = { documentElement: { dataset: still ? { still, stillWhy: why } : {} }, createElement: mk };
  const q = []; let now = 0;
  const clock = (f, ms) => { q.push({ at: now + ms, f }); return q.length; };
  const run = (ms) => { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; q.shift(); now = n.at; n.f(); } now = end; };
  const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  return { root, doc, bg, first, clock, run, store, mem, b, span };
}


test('install: captions the first still with its own words, nothing else fetched on a fast load', () => {
  const P = page('emerald', 'start');
  const S = installLoadStills({ root: P.root, doc: P.doc, clock: P.clock, conn: {} });
  assert.equal(S.current, 'emerald');
  assert.equal(P.b.textContent, 'Test Cove \u00b7 Lake Tahoe', 'the first still is captioned at install, not only on a rotation');
  assert.match(P.span.textContent, /39/);
  P.root.dataset.state = 'home';
  P.run(30000);
  assert.equal(P.bg.children.length, 1, 'a fast load never fetches the others');
});

test('install: only a random first load rotates; a load into a start holds its signature', () => {
  for (const why of ['start', 'later', 'override', 'auto']) {
    const P = page('emerald', why);
    const S = installLoadStills({ root: P.root, doc: P.doc, clock: P.clock, conn: {} });
    assert.equal(S.rotating, false, why);
    P.run(60000);
    assert.equal(P.bg.children.length, 1, `${why}: nothing more fetched`);
  }
  const P = page('emerald', 'first');
  assert.equal(installLoadStills({ root: P.root, doc: P.doc, clock: P.clock, conn: {} }).rotating, true);
});

test('install: a slow first load on a desktop brings the others in after 6 s and cross-fades every 8 s, then comes back', () => {
  const P = page('glassboat', 'first');
  installLoadStills({ root: P.root, doc: P.doc, clock: P.clock, conn: {} });
  P.run(ROTATE.afterMs - 1);
  assert.equal(P.bg.children.length, 1);
  P.run(1);
  assert.deepEqual(P.bg.children.slice(1).map((i) => i.src), ['emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow', ...SIGS, ...GLIDE].map((id) => `/brand/stills/load-${id}-1920.webp`), 'the others, in turn');
  P.run(ROTATE.everyMs - ROTATE.afterMs);
  assert.ok(P.bg.children[1].classList.contains('on'), 'the first cross-fade at 8 s');
  assert.equal(P.b.textContent, 'Test Cove \u00b7 Lake Tahoe', 'the caption follows the picture');
  P.run(ROTATE.fadeMs + 100);
  assert.ok(!P.first.classList.contains('on'));
  for (let k = 2; k < LOAD_STILLS.length; k++) { P.run(ROTATE.everyMs); assert.ok(P.bg.children[k].classList.contains('on'), `still ${k}`); }
  P.run(ROTATE.everyMs);
  assert.ok(P.first.classList.contains('on'), 'then the first still comes back');
  P.root.dataset.state = 'home';
  P.run(ROTATE.everyMs * 3);
  assert.ok(P.first.classList.contains('on') && P.bg.children.length === LOAD_STILLS.length, 'the turn stops when the card goes live');
});

test('install: a phone never rotates, Save-Data and a slow link keep one still', () => {
  const P = page('emerald', 'first');
  const S = installLoadStills({ root: P.root, doc: P.doc, clock: P.clock, conn: {}, fireworks: false });
  assert.equal(S.current, 'emerald'); assert.equal(S.rotating, false);
  P.run(60000); assert.equal(P.bg.children.length, 1);
  const P2 = page('fireworks', 'start');   // a phone handed a desktop still by a forced profile: the glass boat
  assert.equal(installLoadStills({ root: P2.root, doc: P2.doc, clock: P2.clock, conn: {}, fireworks: false }).current, 'glassboat');
  assert.equal(rotates({}), true);
  for (const o of [{ saveData: true }, { effectiveType: '3g' }, { effectiveType: 'slow-2g' }, { reducedMotion: true }, { automated: true }]) assert.equal(rotates(o), false, JSON.stringify(o));
});

test('the rows: a name, a camera lat/lon inside the lake, three webp files on disk, one signature per start, the ids the module and the shell know', () => {
  assert.deepEqual(ROWS.map((r) => r.id), [...LOAD_STILLS]);
  for (const r of ALL_ROWS) {   // a print only needs its files too: the Photobook shows them
    assert.ok(r.name && !/\s$/.test(r.name), `${r.id} has a name`);
    assert.ok(r.lat > 38.85 && r.lat < 39.3 && r.lon > -120.25 && r.lon < -119.85, `${r.id} lat/lon ${r.lat},${r.lon} is on Lake Tahoe`);
    for (const w of [960, 1280, 1920]) { const n = statSync(resolve(ROOT, `brand/stills/load-${r.id}-${w}.webp`)).size; assert.ok(n > 5_000 && n < 260_000, `load-${r.id}-${w}.webp is ${n} B`); }
    assert.equal(!!r.signature, !!r.start, `${r.id}: a signature names its start`);
  }
  assert.deepEqual(ROWS.filter((r) => r.signature).map((r) => [r.start, r.id]), Object.entries(SIGNATURE));
  assert.deepEqual(ROWS.filter((r) => r.phone).map((r) => r.id), [...PHONE_STILLS]);
  const py = readFileSync(resolve(ROOT, 'tools/loading_shell.py'), 'utf8');
  assert.match(py, /STILL_IDS = tuple\(r\["id"\] for r in STILL_ROWS\)/, 'the shell\'s ids come from the rows');
  assert.deepEqual(ALL_ROWS.filter((r) => r.load === false).map((r) => r.id), ['skycross', 'kayakers'], 'the R44 and kayakers are Photobook prints only');
});

test('the captions: every still has its own place over its own camera coordinates, whole minutes', () => {
  const places = JSON.parse(/data-places="([^"]*)"/.exec(SHELL)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  const dm = (v, p, n) => { const a = Math.abs(v); let d = Math.floor(a), m = Math.round((a - d) * 60); if (m === 60) { d += 1; m = 0; } return `${d}\u00b0${String(m).padStart(2, '0')}\u2032 ${v >= 0 ? p : n}`; };
  assert.deepEqual(Object.keys(places), ROWS.map((r) => r.id), 'a caption for each still in the turn, none for a print only');
  for (const r of ROWS) assert.deepEqual(places[r.id], [`${r.name} \u00b7 Lake Tahoe`, `${dm(r.lat, 'N', 'S')} ${dm(r.lon, 'E', 'W')}`], r.id);
  assert.equal(places.tessie[0], 'Off Baldwin Beach \u00b7 Lake Tahoe');
  assert.equal(places.fireworks[0], 'The narrows \u00b7 Lake Tahoe');
  assert.equal(places.glassboat[0], 'Velia Travel \u00b7 Lake Tahoe');
  assert.notDeepEqual(places.rainbow[1], places.milkyway[1], 'each still has its own coordinates, not the lake\'s');
  assert.match(SHELL, /<div class="lk-plabel"[^\n]*<\/div><script>\(function \(\) \{ try \{ var l = document\.currentScript\.previousElementSibling/, 'the first paint prints the picked still\'s caption');
});

test('place captions: data-driven by still id; an id with no entry changes nothing', () => {
  const P = page('glassboat');
  assert.equal(placeFor(P.root, 'emerald').name, 'Test Cove \u00b7 Lake Tahoe');
  assert.equal(placeFor(P.root, 'fireworks'), null);
  assert.equal(showPlace(P.root, 'fireworks'), false);
  assert.equal(showPlace(P.root, 'emerald'), true);
  assert.equal(P.b.textContent, 'Test Cove \u00b7 Lake Tahoe');
  assert.equal(placeFor({ querySelector: () => null }, 'glassboat'), null);
});
