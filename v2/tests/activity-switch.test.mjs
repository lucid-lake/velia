// The activity table and its switch (v2/engine/activities.js, v2/engine/activitySwitch.js), T reserved for the switch, and Sail's
// number keys (v2/ui/sailPoints.js). Behaviour only: the modules are called and their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { activityRows, activityRow, addActivity, checkActivity, listed, lensOf, numberAction, homeActivity, activityOf, NUMBER_KEYS, SWITCH_KEY } from '../engine/activities.js';
import { createActivitySwitch, SWITCH } from '../engine/activitySwitch.js';
import { createPlayer } from '../engine/player.js';
import { ALL_KEY_ROWS, KEY_SWITCH, keyTable } from '../ui/keyMap.js';
import { keyAction } from '../ui/keys.js';
import { seaKey } from '../ui/seamanship.js';
import { keysToAxes, keysToTrim } from '../sim/controls.js';
import { cruiseKind } from '../../src/sail/keys.js';
import { TESSIE_KEYS } from '../living/tessiePlayer.js';
import { LEGEND } from '../ui/tessieHud.js';
import { SKILLS } from '../sim/tessieSkills.js';
import { classOf, MUST } from '../ui/leanSkipper.js';
import { createSailPoints, PRESET } from '../ui/sailPoints.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';

const KN = 0.514444, DEG = Math.PI / 180;
const desk = (n) => ({ on: n === 'playTessie' }), phone = () => ({ on: false });

test('the table: Sail (no chunk, every device) and Tessie (her own chunk, her policy); a phone lists Sail alone; lenses for the chart', () => {
  assert.deepEqual(activityRows().map((r) => r.id), ['sail', 'tessie']);
  assert.equal(homeActivity().id, 'sail');
  assert.equal(activityRow('sail').chunk, null);
  assert.equal(typeof activityRow('tessie').chunk, 'function');
  assert.equal(activityRow('tessie').label, 'Tessie'); assert.equal(activityRow('tessie').sub, 'the lake monster');
  assert.deepEqual(listed(desk).map((r) => r.id), ['sail', 'tessie']);
  assert.deepEqual(listed(phone).map((r) => r.id), ['sail'], 'phones: Sail only (no Tessie code fetched)');
  assert.equal(lensOf('tessie'), 'tessie'); assert.equal(lensOf('sail'), 'sail'); assert.equal(lensOf('nope'), 'sail');
  assert.equal(activityOf('regatta'), activityRow('sail')); assert.equal(activityOf('cruise'), activityRow('sail'));
  assert.equal(numberAction('sail', 'Digit1'), 'close'); assert.equal(numberAction('tessie', 'Digit2'), 'sonar');
  assert.equal(numberAction('sail', 'Digit6'), null);
  for (const r of activityRows()) assert.ok(r.dials?.left && r.dials?.right, `${r.id}: the two top-corner dials`);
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
    for (const c of r.codes.filter((x) => NUMBER_KEYS.includes(x))) assert.ok(numberAction(r.act, c), `${r.id}: ${c} is in ${r.act}'s own keys`);
  }
  assert.ok(!TESSIE_KEYS.has(SWITCH_KEY), 'her hands do not take T');
  for (const l of LEGEND) if (l.codes.includes(SWITCH_KEY)) assert.equal(l.switch, true, `her legend's ${l.id}: shows the switch, binds nothing`);
  for (const s of Object.values(SKILLS)) assert.ok(!(s.keys ?? []).includes(SWITCH_KEY), `skill ${s.id}`);
  for (const shift of [false, true]) {
    assert.equal(keyAction({ code: SWITCH_KEY, shiftKey: shift }), null, 'Sail\'s own keys');
    assert.equal(cruiseKind(SWITCH_KEY, shift, true), 'none', 'Cruise\'s');
  }
  assert.equal(seaKey({ code: SWITCH_KEY }), null, 'the seamanship\'s');
  assert.deepEqual(keysToAxes(new Set([SWITCH_KEY])), { steer: 0, pull: 0 }, 'the helm and the sheets');
  assert.ok(Object.values(keysToTrim(new Set([SWITCH_KEY]), { pro: true })).every((v) => !v), 'Pro\'s trims');
  // the page level: no handler takes a number key without an activity (Sail's come from its row, through keyAction)
  for (const c of NUMBER_KEYS) assert.equal(keyAction({ code: c })?.point, numberAction('sail', c));
  assert.ok(keyTable({ tessie: true }).foot.includes(KEY_SWITCH), 'T in the Keys page\'s foot where Tessie is playable');
  assert.ok(!keyTable({ tessie: false }).foot.includes(KEY_SWITCH), 'one activity: no T');
});

// a page stand-in: window's keydown and keyup in the capture phase, a clock the test moves
function rig({ feature = desk, race = false, card = false, chunk = null } = {}) {
  const L = { keydown: [], keyup: [], blur: [] }, win = { addEventListener: (t, f) => L[t].push(f), removeEventListener() {} };
  const fire = (type, code, o = {}) => { const e = { code, repeat: false, ...o, stopped: false, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; } }; for (const f of L[type]) f(e); return e; };
  let t = 0, loads = 0;
  // a wheel stand-in (ui/activityWheel.js's interface): what it was opened with, the slot lit
  const wheel = { opened: [], closed: 0, lit: null, open(rows, cur, o = {}) { wheel.opened.push({ ids: rows.map((r) => r.id), cur, ...(o.click ? { click: true } : {}) }); wheel.isOpen = true; }, close() { wheel.closed++; wheel.isOpen = false; wheel.lit = null; }, move(d) { wheel.lit = wheel.lit == null ? (d > 0 ? 0 : 1) : (wheel.lit + d + 2) % 2; } };
  const player = createPlayer({ boat: () => ({ x: 0, z: 0 }) });
  const her = { active: false, swap(entry) { her.active = true; her.entry = entry; return { ok: true, entry }; }, back() { her.active = false; return true; } };
  const usedKeys = [];
  const S = createActivitySwitch({ player, feature, win, race: () => race, card: () => card, wheel, used: (c) => usedKeys.push(c), now: () => t });
  S.maker('tessie', (mod) => { assert.equal(mod.chunk, 'tessie'); return her; });
  const real = activityRow('tessie').chunk;
  activityRow('tessie').chunk = async () => { loads++; return chunk ? chunk() : { chunk: 'tessie' }; };   // a stub chunk (the real one is the browser's); chunk: one the test resolves
  const restore = () => { activityRow('tessie').chunk = real; };
  return { S, player, her, fire, step: (s) => { t += s; S.step(); }, get loads() { return loads; }, wheel, usedKeys, restore };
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
    assert.deepEqual(R.usedKeys, ['KeyT', 'KeyT'], 'each switch by T counted (her legend\'s T line learns)');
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

test('the top bar\'s button: the wheel in click mode, up until a slot is picked, Esc or a click outside; Enter picks the lit slot', async () => {
  const R = rig();
  try {
    assert.equal(R.S.openWheel(), true);
    assert.deepEqual(R.wheel.opened.at(-1), { ids: ['sail', 'tessie'], cur: 'sail', click: true });
    R.step(1); assert.equal(R.wheel.isOpen, true, 'it stays up (no release to wait for)');
    R.S.pickSlot(1); await tick(); await tick();
    assert.equal(R.S.current, 'tessie'); assert.equal(R.wheel.isOpen, false);
    R.S.openWheel();
    assert.equal(R.fire('keydown', 'Escape').stopped, true);
    assert.equal(R.wheel.isOpen, false); assert.equal(R.S.current, 'tessie', 'Esc: cancelled');
    R.S.openWheel(); R.S.cancelWheel();   // a click outside
    assert.equal(R.wheel.isOpen, false); assert.equal(R.S.open, false);
    R.S.openWheel(); R.fire('keydown', 'ArrowLeft'); assert.equal(R.wheel.lit, 1);
    R.fire('keydown', 'ArrowLeft'); assert.equal(R.wheel.lit, 0);
    R.fire('keydown', 'Enter'); await tick(); await tick();
    assert.equal(R.S.current, 'sail', 'Enter picks the lit slot');
  } finally { R.restore(); }
  const P = rig({ feature: phone });
  try { assert.equal(P.S.openWheel(), false, 'a phone: one activity, no wheel'); } finally { P.restore(); }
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
  const { MARKS } = await import('../ui/activityWheel.js'), card = (await import('../ui/chart/panelPlan.js')).MARKS;
  for (const r of activityRows()) assert.equal(MARKS[r.glyph], card[r.glyph], `${r.id}: the wheel's mark is the card's`);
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

test('a point of sail is a MUST line (shown at once, as the answer to a press)', () => {
  assert.equal(classOf('helm.point'), MUST);
  assert.equal(classOf('tip.tessie.be'), 'chat', 'the old "Tessie\'s up." line is gone');
});

// Sail's number keys on the real boat: a steady 12 kn breeze from the north
function boat(headingDeg) {
  return createBoatSim({ water: waterFor(() => 0), heightAt: () => -30, wind: { sample: (px, pz, t) => steadyWind(12 * KN, 0)(px, pz, t) }, start: { x: 0, z: 0, headingDeg, speed: 2.5 } });
}
const twaDeg = (B) => (B.phys.state.trueWind?.angle ?? 0) / DEG;
const sail = (B, S, secs, inp = null) => { for (let i = 0; i < secs * 60; i++) { S.update(1 / 60); B.step(1 / 60, inp, 1 / 60); } };

test('1 close-hauled, 2 beam reach, 3 broad reach: the angle off the wind held on her tack; never past 150° (no gybe by accident)', () => {
  const B = boat(100), said = [], S = createSailPoints({ B, say: (t) => said.push(t) });   // a reach on starboard tack (wind from her left: heading 100°, wind from 0°)
  sail(B, S, 2);
  const side = Math.sign(twaDeg(B));
  for (const [id, want] of [['close', PRESET.closeDeg], ['beam', PRESET.beamDeg], ['broad', PRESET.broadDeg]]) {
    assert.equal(S.press(id).ok, true);
    sail(B, S, 40);
    const a = twaDeg(B);
    assert.equal(Math.sign(a), side, `${id}: the same tack`);
    assert.ok(Math.abs(Math.abs(a) - want) < 8, `${id}: |TWA| ${Math.abs(a).toFixed(1)}° near ${want}°`);
  }
  assert.deepEqual(said, ['Close-hauled', 'Beam reach', 'Broad reach']);
  // 5: the angle she is on now
  assert.equal(S.press('holdAngle').ok, true);
  const a0 = Math.abs(twaDeg(B)); sail(B, S, 20);
  assert.ok(Math.abs(Math.abs(twaDeg(B)) - Math.min(PRESET.maxDeg, a0)) < 8);
  // a hand on the helm takes over at once
  sail(B, S, 0.2, { steer: 1 });
  assert.equal(S.active, null);
});

test('4 heave to: both sheets let fly, the helm keeps her across the wind, she drifts (from a reach and a broad reach); a hand on the helm sheets them in again', () => {
  for (const h of [60, 130]) {
    const B = boat(h), S = createSailPoints({ B });
    sail(B, S, 20);
    const u0 = B.phys.state.u;
    assert.equal(S.press('heaveTo').ok, true);
    sail(B, S, 90);
    assert.deepEqual(B.free, { main: true, jib: true });
    assert.ok(B.phys.state.u < 0.3 * u0, `${h}°: a drift, ${B.phys.state.u.toFixed(2)} m/s from ${u0.toFixed(2)}`);
    const a = Math.abs(twaDeg(B));
    assert.ok(a > 45 && a < 110, `${h}°: across the wind, never bearing away (|TWA| ${a.toFixed(0)}°)`);
  }
  const B = boat(90), S = createSailPoints({ B });
  sail(B, S, 5); S.press('heaveTo'); sail(B, S, 10);
  sail(B, S, 0.2, { steer: 0.5 });
  assert.equal(S.heave, false);
  sail(B, S, 1);
  assert.deepEqual(B.free, { main: false, jib: false });
});
