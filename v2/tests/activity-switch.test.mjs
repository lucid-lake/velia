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
  assert.ok(keyTable({ tessie: true }).groups.some((g) => g.rows.includes(KEY_SWITCH)));
});

// a page stand-in: window's keydown and keyup in the capture phase, a clock the test moves
function rig({ feature = desk, race = false, card = false } = {}) {
  const L = { keydown: [], keyup: [], blur: [] }, win = { addEventListener: (t, f) => L[t].push(f), removeEventListener() {} };
  const fire = (type, code, o = {}) => { const e = { code, repeat: false, ...o, stopped: false, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; } }; for (const f of L[type]) f(e); return e; };
  let t = 0, loads = 0, lines = [];
  const player = createPlayer({ boat: () => ({ x: 0, z: 0 }) });
  const her = { active: false, swap(entry) { her.active = true; her.entry = entry; return { ok: true, entry }; }, back() { her.active = false; return true; } };
  const usedKeys = [];
  const S = createActivitySwitch({ player, feature, win, race: () => race, card: () => card, say: (x) => lines.push(x), used: (c) => usedKeys.push(c), now: () => t });
  S.maker('tessie', (mod) => { assert.equal(mod.chunk, 'tessie'); return her; });
  const real = activityRow('tessie').chunk;
  activityRow('tessie').chunk = async () => { loads++; return { chunk: 'tessie' }; };   // a stub chunk (the real one is the browser's)
  const restore = () => { activityRow('tessie').chunk = real; };
  return { S, player, her, fire, step: (s) => { t += s; S.step(); }, get loads() { return loads; }, lines, usedKeys, restore };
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

test('hold T: the list on the skipper\'s line; 1–5 while T is held pick by place (and never reach the activity); T let go alone picks nothing', async () => {
  const R = rig();
  try {
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS / 2);
    assert.equal(R.lines.length, 0, 'a tap shows nothing');
    R.fire('keydown', 'KeyT', { repeat: true }); R.step(SWITCH.holdS);
    assert.equal(R.S.open, true);
    assert.equal(R.lines.at(-1), '[T] + [1] Sail (now) · [2] Tessie');
    const k = R.fire('keydown', 'Digit2');
    assert.equal(k.stopped, true, 'the number is the switch\'s while T is held');
    await tick(); await tick();
    assert.equal(R.S.current, 'tessie');
    assert.equal(R.lines.at(-1), null, 'the list goes');
    R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'tessie', 'letting T go after a pick does not switch again');
    // held and let go with no number: nothing
    R.fire('keydown', 'KeyT'); R.step(SWITCH.holdS + 0.1); R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'tessie');
    // 1–5 without T: not the switch's
    assert.equal(R.fire('keydown', 'Digit1').stopped, false);
    // a number with no activity in its place: nothing
    R.fire('keydown', 'KeyT'); R.fire('keydown', 'Digit5'); R.fire('keyup', 'KeyT'); await tick();
    assert.equal(R.S.current, 'tessie');
  } finally { R.restore(); }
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

test('the hold-T list and a point of sail are MUST lines (shown at once, as the answer to a press)', () => {
  assert.equal(classOf('act.pick'), MUST); assert.equal(classOf('helm.point'), MUST);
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
