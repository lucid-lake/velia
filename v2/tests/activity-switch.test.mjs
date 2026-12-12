// The activity table and its switch (v2/engine/activities.js, v2/engine/activitySwitch.js), T reserved for the switch, and no number
// keys in Sail (the points of sail went). Behaviour only: the modules are called and their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { activityRows, activityRow, addActivity, checkActivity, listed, lensOf, homeActivity, activityOf, NUMBER_KEYS, SWITCH_KEY } from '../engine/activities.js';
import { createActivitySwitch, SWITCH } from '../engine/activitySwitch.js';
import { createPlayer } from '../engine/player.js';
import { ALL_KEY_ROWS, KEY_SWITCH, keyTable } from '../ui/keyMap.js';
import { keyAction } from '../ui/keys.js';
import { seaKey } from '../ui/seamanship.js';
import { keysToAxes, keysToTrim } from '../sim/controls.js';
import { cruiseKind } from '../../src/sail/keys.js';
import { TESSIE_KEYS } from '../living/tessiePlayer.js';
import { GLIDER_KEYS, GLIDER_INERT } from '../living/gliderPlayer.js';
import { helpModel } from '../ui/keyHelp.js';
import { SKILLS } from '../sim/tessieSkills.js';
import { classOf } from '../ui/leanSkipper.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';

const own = (id, code) => activityRow(id)?.keys?.[code] ?? null;   // an activity's own number key
const desk = (n) => ({ on: n === 'playTessie' }), phone = () => ({ on: false });

test('the table: Sail (no chunk, every device), Tessie and the glider (their own chunks and policies); a phone lists Sail alone; lenses for the chart', () => {
  assert.deepEqual(activityRows().map((r) => r.id), ['sail', 'tessie', 'glider']);
  assert.equal(homeActivity().id, 'sail');
  assert.equal(activityRow('sail').chunk, null);
  assert.equal(typeof activityRow('tessie').chunk, 'function');
  assert.equal(activityRow('tessie').label, 'Tessie'); assert.equal(activityRow('tessie').sub, 'the lake monster');
  assert.deepEqual(listed(desk).map((r) => r.id), ['sail', 'tessie']);
  assert.deepEqual(listed(phone).map((r) => r.id), ['sail'], 'phones: Sail only (no Tessie code fetched)');
  assert.equal(lensOf('tessie'), 'tessie'); assert.equal(lensOf('glider'), 'glider'); assert.equal(lensOf('sail'), 'sail'); assert.equal(lensOf('nope'), 'sail');
  assert.equal(activityOf('regatta'), activityRow('sail')); assert.equal(activityOf('cruise'), activityRow('sail'));
  assert.deepEqual(activityRow('sail').keys, {}, 'Sail has no number keys (the points of sail went)'); assert.equal(own('tessie', 'Digit2'), 'sonar');
  assert.equal(own('tessie', 'Digit6'), null);
  for (const r of activityRows()) assert.ok(r.dials?.left && (r.dials?.right || r.id === 'glider'), `${r.id}: the top-corner dials (the glider: the chart alone)`);
});

test('a malformed row throws: an unknown key, a key on T or off 1–5, a duplicate id or played id', () => {
  const ok = { id: 'kayak', label: 'Kayak', played: 'kayak', chunk: null, feature: 'nope', keys: {}, modes: [], pipes: [] };
  assert.equal(checkActivity(ok, [...activityRows(), ok]).id, 'kayak');
  assert.throws(() => checkActivity({ ...ok, keys: { KeyT: 'x' } }), /1–5 only/);
  assert.throws(() => checkActivity({ ...ok, keys: { KeyQ: 'x' } }), /1–5 only/);
  assert.throws(() => checkActivity({ ...ok, colour: 1 }), /unknown key/);
  assert.throws(() => addActivity({ ...ok, id: 'sail' }), /duplicate id/);
  assert.throws(() => addActivity({ ...ok, played: 'tessie' }), /played id/);
});

test('T is reserved: no key table binds KeyT but the activity switch, and 1–5 are only ever an activity\'s own', () => {
  const tRows = ALL_KEY_ROWS.filter((r) => r.codes.includes(SWITCH_KEY));
  assert.deepEqual(tRows, [KEY_SWITCH], 'the Keys page: T is the switch row alone');
  for (const r of ALL_KEY_ROWS) if (r.codes.some((c) => NUMBER_KEYS.includes(c))) {
    assert.ok(r.act, `${r.id}: a number key belongs to an activity`);
    for (const c of r.codes.filter((x) => NUMBER_KEYS.includes(x))) assert.ok(own(r.act, c), `${r.id}: ${c} is in ${r.act}'s own keys`);
  }
  assert.ok(!TESSIE_KEYS.has(SWITCH_KEY), 'her hands do not take T');
  assert.ok(!GLIDER_KEYS.has(SWITCH_KEY) && !GLIDER_INERT.has(SWITCH_KEY), 'the glider\'s hands do not take T');
  assert.deepEqual(helpModel(['base', 'glider'], { played: 'glider' }).rows.filter((r) => r.codes.includes(SWITCH_KEY)).map((r) => r.id), ['switch'], 'the glider\'s keys panel: T is the switch\'s row alone');
  assert.deepEqual(helpModel(['base', 'tessie'], { played: 'tessie' }).rows.filter((r) => r.codes.includes(SWITCH_KEY)).map((r) => r.id), ['switch'], 'her keys panel: T is the switch\'s row alone');
  for (const s of Object.values(SKILLS)) assert.ok(!(s.keys ?? []).includes(SWITCH_KEY), `skill ${s.id}`);
  for (const shift of [false, true]) {
    assert.equal(keyAction({ code: SWITCH_KEY, shiftKey: shift }), null, 'Sail\'s own keys');
    assert.equal(cruiseKind(SWITCH_KEY, shift, true), 'none', 'Cruise\'s');
  }
  assert.equal(seaKey({ code: SWITCH_KEY }), null, 'the seamanship\'s');
  assert.deepEqual(keysToAxes(new Set([SWITCH_KEY])), { steer: 0, pull: 0 }, 'the helm and the sheets');
  assert.ok(Object.values(keysToTrim(new Set([SWITCH_KEY]))).every((v) => !v), 'the trims');
  // the page level: no Sail handler takes a number key (1–5 are Tessie's own)
  for (const c of NUMBER_KEYS) { assert.equal(keyAction({ code: c }), null, `Sail: ${c}`); assert.equal(seaKey({ code: c }), null, `the seamanship: ${c}`); }
  assert.ok(keyTable({ tessie: true }).foot.includes(KEY_SWITCH), 'T in the Keys page\'s foot where Tessie is playable');
  assert.ok(!keyTable({ tessie: false }).foot.includes(KEY_SWITCH), 'one activity: no T');
});

// a page stand-in: window's keydown and keyup in the capture phase, a clock the test moves
function rig({ feature = desk, race = false, card = false, chunk = null, due = () => false } = {}) {
  const L = { keydown: [], keyup: [], blur: [] }, win = { addEventListener: (t, f) => L[t].push(f), removeEventListener() {} };
  const fire = (type, code, o = {}) => { const e = { code, repeat: false, ...o, stopped: false, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; } }; for (const f of L[type]) f(e); return e; };
  let t = 0, loads = 0;
  // a wheel stand-in (ui/activityWheel.js's interface): what it was opened with, the slot lit
  const wheel = { opened: [], closed: 0, lit: null, open(rows, cur) { wheel.opened.push({ ids: rows.map((r) => r.id), cur }); wheel.isOpen = true; }, close() { wheel.closed++; wheel.isOpen = false; wheel.lit = null; }, move(d) { wheel.lit = wheel.lit == null ? (d > 0 ? 0 : 1) : (wheel.lit + d + 2) % 2; } };
  const player = createPlayer({ boat: () => ({ x: 0, z: 0 }) });
  const her = { active: false, swap(entry) { her.active = true; her.entry = entry; return { ok: true, entry }; }, back() { her.active = false; return true; } };
  const S = createActivitySwitch({ player, feature, win, race: () => race, card: () => card, wheel, due, now: () => t });
  S.maker('tessie', (mod) => { assert.equal(mod.chunk, 'tessie'); return her; });
  const real = activityRow('tessie').chunk;
  activityRow('tessie').chunk = async () => { loads++; return chunk ? chunk() : { chunk: 'tessie' }; };   // a stub chunk (the real one is the browser's); chunk: one the test resolves
  const restore = () => { activityRow('tessie').chunk = real; };
  return { S, player, her, fire, step: (s) => { t += s; S.step(); }, get loads() { return loads; }, wheel, restore };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('the switch: her chunk fetched once on the first pick, the thing added to the seam; tap T back and forth; refused in a race', async () => {
  const R = rig();
  try {
    assert.equal(R.S.loaded('tessie'), null); assert.equal(R.loads, 0, 'nothing fetched at boot');
    const r = await R.S.enter('tessie');
    assert.deepEqual(r, { ok: true, entry: 'swap' });
    assert.equal(R.loads, 1); assert.equal(R.player.as, 'tessie'); assert.equal(R.S.current, 'tessie');
    // tap T: back to Sail, and again: to Tessie (the last two), no second fetch
    R.fire('keydown', 'KeyT'); R.step(0.1); R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'sail');
    const d = R.fire('keydown', 'KeyT'); R.step(0.1); R.fire('keyup', 'KeyT'); await tick(); await tick();
    assert.equal(d.stopped, true, 'T stops at the switch');
    assert.equal(R.S.current, 'tessie'); assert.equal(R.loads, 1, 'fetched once');
  } finally { R.restore(); }
  const Q = rig({ race: true });
  try {
    assert.deepEqual(await Q.S.enter('tessie'), { ok: false, why: 'race' });
    assert.equal(Q.loads, 0, 'a race fetches nothing');
  } finally { Q.restore(); }
});

test('hold T: the wheel opens; a lit slot picks on release; none lit or Esc cancels; 1–5 while held pick at once; arrows step the lit slot', async () => {
  const R = rig();
  try {
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS / 2);
    assert.equal(R.wheel.opened.length, 0, 'a tap opens nothing');
    R.fire('keydown', 'KeyT', { repeat: true }); R.step(SWITCH.holdS);
    assert.equal(R.S.open, true);
    assert.deepEqual(R.wheel.opened.at(-1), { ids: ['sail', 'tessie'], cur: 'sail' });
    // released with nothing lit: nothing, the wheel closed
    R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'sail'); assert.equal(R.wheel.isOpen, false);
    // lit by the arrows (they stop at the switch), released: picked
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS + 0.05);
    assert.equal(R.fire('keydown', 'ArrowRight').stopped, true, 'the arrows are the wheel\'s while it is up');
    R.fire('keydown', 'ArrowRight');
    assert.equal(R.wheel.lit, 1);
    R.fire('keyup', 'KeyT'); await tick(); await tick();
    assert.equal(R.S.current, 'tessie');
    // Esc cancels: the wheel goes, the release picks nothing, Esc stops at the switch
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS + 0.05); R.wheel.lit = 0;
    assert.equal(R.fire('keydown', 'Escape').stopped, true);
    assert.equal(R.wheel.isOpen, false);
    R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'tessie', 'cancelled');
    // 1 while T is held: Sail at once (never her dash), the wheel closed; the release does nothing more
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS + 0.05);
    assert.equal(R.fire('keydown', 'Digit1').stopped, true);
    await tick(); assert.equal(R.S.current, 'sail'); assert.equal(R.wheel.isOpen, false);
    R.fire('keyup', 'KeyT'); await tick(); assert.equal(R.S.current, 'sail');
    // a click on a slot (the wheel's onPick)
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS + 0.05);
    R.S.pickSlot(1); await tick(); await tick();
    assert.equal(R.S.current, 'tessie');
    R.fire('keyup', 'KeyT'); await tick(); assert.equal(R.S.current, 'tessie');
    // 1–5 without T: not the switch's; an empty place: nothing
    assert.equal(R.fire('keydown', 'Digit1').stopped, false);
    R.fire('keydown', 'KeyT'); R.fire('keydown', 'Digit5'); R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'tessie');
  } finally { R.restore(); }
});

test('the top bar\'s activity menu: a pick switches to a listed activity, as a slot of the wheel; refused in a race, under the card, while T is held and on a phone', async () => {
  const R = rig();
  try {
    assert.equal(R.S.canPick(), true);
    assert.equal(R.S.pick('tessie'), true); await tick(); await tick();
    assert.equal(R.S.current, 'tessie'); assert.equal(R.wheel.opened.length, 0, 'no wheel: the menu picked');
    assert.equal(R.S.pick('sail'), true); await tick(); await tick();
    assert.equal(R.S.current, 'sail', 'back to Sail from the menu');
    assert.equal(R.S.pick('nope'), false, 'an unknown activity: nothing');
    R.fire('keydown', 'KeyT');
    assert.equal(R.S.canPick(), false, 'T held: the wheel\'s, not the menu\'s');
    assert.equal(R.S.pick('tessie'), false);
    R.fire('keydown', 'Escape'); R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'sail');
  } finally { R.restore(); }
  for (const [o, why] of [[{ race: true }, 'a race'], [{ card: true }, 'the card up'], [{ feature: phone }, 'a phone: one activity']]) {
    const Q = rig(o);
    try { assert.equal(Q.S.canPick(), false, why); assert.equal(Q.S.pick('tessie'), false, why); await tick(); assert.equal(Q.S.current, 'sail', why); } finally { Q.restore(); }
  }
});

test('the wheel\'s geometry: five slots from the top clockwise; the mouse\'s direction lights one, the hub none', async () => {
  const { slotAt, wheelPath, WHEEL } = await import('../ui/activityWheel.js');
  const r = 150;
  assert.equal(slotAt(0, -100, r), 0, 'up: slot 1');
  assert.equal(slotAt(100, -30, r), 1, 'right: slot 2');
  assert.equal(slotAt(-100, -30, r), 4, 'left: slot 5');
  assert.equal(slotAt(5, 5, r), null, 'the hub');
  assert.equal(WHEEL.slots, 5);
  assert.match(wheelPath(0), /^M.*Z$/);
  const { MARKS } = await import('../ui/activityWheel.js'), shared = (await import('../ui/activityMarks.js')).MARKS;
  for (const r of activityRows()) assert.ok(MARKS[r.glyph] && MARKS[r.glyph] === shared[r.glyph], `${r.id}: the wheel's mark is the shared one (the top bar's)`);
});

test('T does nothing on a phone (one activity), with the card up, or in a text field; the card\'s pick applies as it closes', async () => {
  const P = rig({ feature: phone });
  try {
    const e = P.fire('keydown', 'KeyT'); P.step(1); P.fire('keyup', 'KeyT'); await tick();
    assert.equal(e.stopped, false); assert.equal(P.loads, 0, 'no Tessie code on a phone'); assert.equal(P.S.current, 'sail');
    assert.deepEqual(await P.S.enter('tessie'), { ok: false, why: 'off' });
    assert.equal(await P.S.load('tessie'), null); assert.equal(P.loads, 0);
  } finally { P.restore(); }
  let card = true, pick = 'tessie';
  const player = createPlayer({ boat: () => null }), her = { active: false, swap(e) { her.active = true; her.entry = e; return { ok: true }; }, back() { her.active = false; return true; } };
  const L = [], win = { addEventListener: (t, f) => t === 'keydown' && L.push(f), removeEventListener() {} };
  const S = createActivitySwitch({ player, feature: desk, win, card: () => card, pick: () => pick });
  S.maker('tessie', () => her);
  const real = activityRow('tessie').chunk; activityRow('tessie').chunk = async () => ({});
  try {
    const e = { code: 'KeyT', stopped: false, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; } };
    for (const f of L) f(e);
    assert.equal(e.stopped, false, 'the card has the keys');
    S.step(); card = false; S.step(); await tick(); await tick();
    assert.equal(player.as, 'tessie'); assert.equal(her.entry, 'menu', 'the menu\'s Dive in');
  } finally { activityRow('tessie').chunk = real; }
});

test('a swap made with the card down is never undone by the pick the card left behind (only the card\'s close applies it)', async () => {
  let card = false; const pick = 'sail';   // the card's pick lags: still Sail
  const player = createPlayer({ boat: () => null }), her = { active: false, swap() { her.active = true; return { ok: true }; }, back() { her.active = false; return true; } };
  player.add('tessie', her);
  const S = createActivitySwitch({ player, feature: desk, win: null, card: () => card, pick: () => pick });
  player.swap('tessie');   // she became Tessie by another path (a hook, T, the wheel)
  for (let i = 0; i < 5; i++) S.step();
  assert.equal(player.as, 'tessie', 'no card close: the stale pick does nothing');
  card = true; S.step(); card = false; S.step(); await tick();
  assert.equal(player.as, 'boat', 'a real close applies the card\'s pick (Sail)');
});

// a chunk that loads only when the test says: like a slow first fetch (page tests run warm)
function slowChunk() {
  const c = { calls: 0, resolve: null };
  c.fn = () => { c.calls++; return new Promise((r) => { c.resolve = () => r({ chunk: 'tessie' }); }); };
  return c;
}

test('one generation: a pick made while her chunk loads wins; T back to Sail during the load cancels the entry', async () => {
  const c = slowChunk(), R = rig({ chunk: c.fn });
  try {
    const first = R.S.enter('tessie');   // the first pick: her chunk fetching
    await tick();
    assert.equal(c.calls, 1);
    assert.deepEqual(await R.S.enter('sail'), { ok: false, why: 'already' }, 'then Sail picked (the wheel) while it loads');
    c.resolve();
    assert.deepEqual(await first, { ok: false, why: 'superseded' });
    assert.equal(R.player.as, 'boat', 'the later pick won: still on the boat');
    assert.equal(R.her.active, false);
    // T pressed twice in a row: one fetch, the second enter wins and lands
    const a = R.S.quick(), b = R.S.quick();
    assert.deepEqual(await Promise.all([a, b]), [{ ok: false, why: 'superseded' }, { ok: true, entry: 'swap' }]);
    assert.equal(R.player.as, 'tessie'); assert.equal(R.loads, 1);
    assert.deepEqual(R.S.stats().log.refused.map((x) => x.why), ['superseded', 'superseded']);
  } finally { R.restore(); }
  const d = slowChunk(), Q = rig({ chunk: d.fn });
  try {
    const p = Q.S.enter('tessie'); await tick();
    Q.S.leave();   // back to Sail (tap T) while her chunk loads
    d.resolve();
    assert.deepEqual(await p, { ok: false, why: 'superseded' });
    assert.equal(Q.player.as, 'boat');
    assert.ok(Q.S.loaded('tessie'), 'the chunk is kept: the next pick needs no fetch');
    assert.deepEqual(await Q.S.enter('tessie'), { ok: true, entry: 'swap' });
    assert.equal(Q.loads, 1);
  } finally { Q.restore(); }
});

test('entering: a reload\'s activity due, then its chunk loading, then its thing\'s waiting entry; not once it is played, or left', async () => {
  let due = false;
  const c = slowChunk(), R = rig({ chunk: c.fn, due: () => due });
  try {
    assert.equal(R.S.entering, false, 'on the boat, nothing picked');
    due = true; assert.equal(R.S.entering, true, 'a reload carried an activity: on its way in before any pick');
    due = false;
    R.her.swap = () => { R.her.entering = true; return { ok: false, why: 'loading' }; };   // her entry waits on her pipelines
    const p = R.S.enter('tessie'); await tick();
    assert.equal(R.S.entering, true, 'her chunk fetching');
    c.resolve(); assert.deepEqual(await p, { ok: false, why: 'loading' });
    assert.equal(R.S.entering, true, 'her entry waiting');
    R.her.entering = false; R.her.active = true;
    assert.equal(R.S.entering, false, 'played: in');
  } finally { R.restore(); }
  const d = slowChunk(), Q = rig({ chunk: d.fn });
  try {
    const p = Q.S.enter('tessie'); await tick();
    Q.S.leave(); d.resolve(); await p;
    assert.equal(Q.S.entering, false, 'left while her chunk loaded: nothing on its way');
  } finally { Q.restore(); }
});

test('a leave drops the entry a made thing holds while not played (her model loading); an enter that throws is logged', async () => {
  // a played thing that holds a menu entry while its model loads (as her player does) and lets it go on back()
  const player = createPlayer({ boat: () => null }), errors = [];
  const her = { active: false, ready: false, pending: null, backs: 0,
    swap(e) { if (!her.ready) { her.pending = e; return { ok: false, why: 'loading' }; } her.active = true; return { ok: true, entry: e }; },
    back() { her.backs++; her.pending = null; if (!her.active) return false; her.active = false; return true; },
    step() { if (her.pending && her.ready) { const e = her.pending; her.pending = null; her.swap(e); } } };
  player.add('tessie', her);
  let card = true, pick = 'tessie';
  const S = createActivitySwitch({ player, feature: desk, win: null, card: () => card, pick: () => pick, errors });
  S.maker('tessie', () => her);
  const real = activityRow('tessie').chunk; activityRow('tessie').chunk = async () => ({});
  try {
    S.step(); card = false; S.step(); await tick(); await tick();
    assert.equal(her.pending, 'menu', 'the menu\'s Dive in waits for her model');
    assert.ok(S.leave() === false && her.pending === null, 'back to Sail: the waiting entry is dropped');
    her.ready = true; player.step(1 / 30);
    assert.equal(player.as, 'boat', 'her model ready later: no entry over the Sail pick');
    // an enter that throws: in errors, a refusal (never an unhandled rejection)
    her.swap = () => { throw new Error('boom'); };
    card = true; S.step(); card = false; S.step(); await tick(); await tick();
    assert.deepEqual(errors, ['activity switch: tessie: boom']);
    assert.deepEqual(S.stats().log.errors, errors);
  } finally { activityRow('tessie').chunk = real; }
});

test('her player\'s back() drops a waiting entry even when she is not played (the menu\'s, while her model loads)', async () => {
  const { createTessiePlayer } = await import('../living/tessiePlayer.js');
  const { createTessie } = await import('../sim/tessie.js');
  const mk = () => {
    const wind = { pattern: null, base: { dirDeg: 200, speedMs: 6 }, setLevel() { return 1; }, sample(x, z, t) { const v = steadyWind(6, 200)(x, z, t); return { vx: v.vx, vz: v.vz }; } };
    const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, headless: true });
    const plugin = { sim: createTessie({ seed: 1, depthAt: () => 40 }), render: { ready: false }, playing: false, revenge: null, boatFor: null, playDip: 1 };
    return { plugin, P: createTessiePlayer({ plugin, B, depthAt: () => 40, headless: true, veil: () => {}, storage: null }) };
  };
  const ctl = mk();   // the control: the waiting entry lands once her model is ready (so the test can fail)
  assert.equal(ctl.P.become('menu').why, 'loading');
  ctl.plugin.render.ready = true; ctl.P.step(1 / 30);
  assert.equal(ctl.P.active, true);
  const t = mk();
  assert.equal(t.P.become('menu').why, 'loading');
  assert.equal(t.P.back(), false, 'not played: back() answers false');
  t.plugin.render.ready = true; t.P.step(1 / 30);
  assert.equal(t.P.active, false, 'dropped: no entry later');
});

test('a far pin\'s reload: its activity is kept through an \'unloaded\' refusal and applied on the next card close', async () => {
  // the page's carriedAs, as main.js keeps it: peeked by pick(), dropped once an enter answers anything but 'unloaded', or she is played
  let carriedAs = 'tessie', card = true;
  const player = createPlayer({ boat: () => null }), her = { active: false, swap(e) { her.active = true; her.entry = e; return { ok: true, entry: e }; }, back() { const was = her.active; her.active = false; return was; } };
  let up = false;   // her plug-in not up yet: no maker, so the chunk makes nothing
  const S = createActivitySwitch({ player, feature: desk, win: null, card: () => card,
    pick: () => { if (carriedAs && (S.current === carriedAs || S.stats().last === carriedAs)) carriedAs = null; return carriedAs ?? 'sail'; },
    picked: (id, res) => { if (id === carriedAs && res?.why !== 'unloaded') carriedAs = null; } });
  const real = activityRow('tessie').chunk; activityRow('tessie').chunk = async () => ({});
  try {
    S.step(); card = false; S.step(); await tick(); await tick(); await tick();
    assert.deepEqual(S.stats().log.refused.at(-1), { id: 'tessie', why: 'unloaded' });
    assert.equal(carriedAs, 'tessie', 'kept through the refusal');
    S.maker('tessie', () => her); up = true;
    card = true; S.step(); card = false; S.step(); await tick(); await tick(); await tick();
    assert.ok(up && player.as === 'tessie' && her.entry === 'menu', 'the next close enters her');
    assert.equal(carriedAs, null, 'used once she is in');
  } finally { activityRow('tessie').chunk = real; }
});

test('the old "Tessie\'s up." line is gone', () => {
  assert.equal(classOf('tip.tessie.be'), 'chat');
});

test('a veiled row (the glider): the veil down over the HUD at the pick, before its chunk; the thing\'s once it plays; kept while its entry waits; lifted when the entry ends without it, at once on a leave; from Tessie the cut waits for the dark', async () => {
  const feature = (n) => ({ on: n === 'playTessie' || n === 'playGlider' });
  const real = { glider: activityRow('glider').chunk, tessie: activityRow('tessie').chunk };
  const mk = ({ maker = true, dark = () => true } = {}) => {
    const veil = [], player = createPlayer({ boat: () => null });
    const wing = { active: false, entering: false, wait: false,
      swap(e) { if (wing.wait) { wing.entering = true; return { ok: false, why: 'loading' }; } wing.active = true; return { ok: true, entry: e }; },
      back() { wing.entering = false; const was = wing.active; wing.active = false; return was; } };
    const her = { active: false, swap(e) { her.active = true; return { ok: true, entry: e }; }, back() { const was = her.active; her.active = false; return was; } };
    const S = createActivitySwitch({ player, feature, win: null, veil: () => ({ veil: (op, s, over = false) => veil.push([op, s, over]), dark }) });
    if (maker) S.maker('glider', () => wing);
    S.maker('tessie', () => her);
    return { S, veil, wing, her, player };
  };
  const DOWN = [1, SWITCH.coverS, true], UP = [0, SWITCH.liftS, false];
  activityRow('tessie').chunk = async () => ({});
  try {
    {   // the pick: down before the chunk comes; the glider plays: its own veil from then on
      const c = slowChunk(); activityRow('glider').chunk = c.fn;
      const R = mk(), p = R.S.enter('glider');
      assert.deepEqual(R.veil, [DOWN], 'down at the pick, over the HUD, while the chunk loads');
      assert.equal(R.S.covering, true, 'covering from the pick: the page\'s HUD stays off');
      c.resolve(); assert.equal((await p).ok, true);
      R.S.step(); R.S.step();
      assert.deepEqual(R.veil, [DOWN], 'handed to the glider: the switch never lifts it');
      assert.equal(R.S.covering, false, 'the glider plays under the dark: the HUD is its own');
    }
    {   // its entry waits (the pipelines): kept down; the wait dropped: lifted at the next step
      activityRow('glider').chunk = async () => ({});
      const R = mk(); R.wing.wait = true;
      assert.equal((await R.S.enter('glider')).why, 'loading');
      R.S.step(); assert.deepEqual(R.veil, [DOWN], 'kept while the entry waits'); assert.equal(R.S.covering, true);
      R.wing.entering = false; R.S.step();
      assert.deepEqual(R.veil, [DOWN, UP], 'lifted once the wait is dropped'); assert.equal(R.S.covering, false, 'the boat\'s HUD back with her');
    }
    {   // no thing made (its plug-in not up): refused, lifted
      const R = mk({ maker: false });
      assert.equal((await R.S.enter('glider')).why, 'unloaded');
      R.S.step(); assert.deepEqual(R.veil, [DOWN, UP]);
    }
    {   // T back to Sail while the chunk loads: lifted at once
      const c = slowChunk(); activityRow('glider').chunk = c.fn;
      const R = mk(), p = R.S.enter('glider'); await tick();
      R.S.leave(); assert.deepEqual(R.veil, [DOWN, UP], 'a leave lifts it at once'); assert.equal(R.S.covering, false);
      c.resolve(); assert.equal((await p).why, 'superseded'); R.S.step();
      assert.deepEqual(R.veil, [DOWN, UP], 'once');
    }
    {   // as Tessie: her cut through the boat waits until the veil is down
      activityRow('glider').chunk = async () => ({});
      let dark = false;
      const R = mk({ dark: () => dark });
      await R.S.enter('tessie'); assert.equal(R.player.as, 'tessie');
      const p = R.S.enter('glider'); await tick(); await tick();
      R.S.step(); await tick();
      assert.ok(R.her.active && !R.wing.active, 'still Tessie while the screen goes dark');
      dark = true; R.S.step(); await tick();
      assert.equal((await p).ok, true); assert.equal(R.player.as, 'glider');
      assert.ok(!R.her.active, 'her cut made under the dark');
    }
    {   // the menu card's Glider pick: covering from the moment the card closes
      const c = slowChunk(); activityRow('glider').chunk = c.fn;
      let up = true, dark = false;
      const veil = [], player = createPlayer({ boat: () => null });
      const wing = { active: false, entering: false, swap(e) { wing.active = true; return { ok: true, entry: e }; }, back() { wing.active = false; return true; } };
      const S = createActivitySwitch({ player, feature, win: null, card: () => up, pick: () => 'glider', veil: () => ({ veil: (op, s, over = false) => veil.push([op, s, over]), dark: () => dark }) });
      S.maker('glider', () => wing);
      S.step(); assert.equal(S.covering, false, 'the card up: nothing picked yet');
      up = false;
      assert.equal(S.covering, true, 'covering as the card closes, before the step applies the pick (the keys panel redraws on the close)'); assert.deepEqual(veil, []);
      S.step();
      assert.equal(S.covering, true, 'covering once the step applied it'); assert.deepEqual(veil, [DOWN]);
      c.resolve(); await tick(); await tick(); assert.ok(wing.active, 'the glider plays (the veil still falling)');
      S.step(); assert.equal(S.covering, true, 'still covering while the veil falls: no HUD over the boat\'s view');
      assert.deepEqual(veil, [DOWN], 'nor lifted');
      dark = true; S.step(); assert.equal(S.covering, false, 'the screen dark: the glider\'s HUD comes on under it');
    }
  } finally { activityRow('glider').chunk = real.glider; activityRow('tessie').chunk = real.tessie; }
});
