// The Tessie RPG, phase 2 (?tessierpg=1): the level-up moment's rules (v2/sim/tessieLevelUp.js), the Dash's ranks
// (v2/sim/tessieSkills.js), the five slots' layout and pips (v2/ui/tessieHud.js), the South Lake runabouts and jet skis in the bounty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevelUp, LEVEL_UP, pickable } from '../sim/tessieLevelUp.js';
import { createTessieBounty, scoreInto, blankSave, normalise, BOUNTY, BOUNTY_KIND, SETS, TYPES } from '../sim/tessieBounty.js';
import { createSkills, SKILLS, DASH_RANKS, SLOT_COUNT, RPG_SLOT_COUNT } from '../sim/tessieSkills.js';
import { hudLayout, pipsOf, RPG_LEGEND, LEGEND, legendLineOf, legendLevels, HUD } from '../ui/tessieHud.js';
import { classOf, LEAN_REPEAT, TIP } from '../ui/leanSkipper.js';

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
// a store holding a save at level 4 (52 XP) with Dash at rank `dash`: 4 − 1 − (dash − 1) points to spend
const seeded = (ranks = { dash: 1 }, xp = 52) => memStore({ [BOUNTY.key]: JSON.stringify({ _v: 3, xp, ranks }) });
// the skipper's line as the lean would take it: taken unless refused
const sayer = (ok = () => true) => { const said = []; return { said, say: (text) => { const y = ok(text); if (y) said.push(text); return y; } }; };
const run = (U, s, { dt = 0.1, still = false, say, lineUp = null } = {}) => { for (let t = 0; t < s - 1e-9; t += dt) U.step(dt, { still, say, lineUp }); };

test('a level reached: the line asks at once, "Level N: click the ▲ above a skill to grow it."; the halo is every skill a point can go to', () => {
  const T = createTessieBounty({ storage: seeded() }), U = createLevelUp({ bounty: T }), S = sayer();
  assert.deepEqual(U.halo(), ['dash', 'sonar'], 'Dash can grow, Sonar can unlock; Lure waits for Sonar');
  U.levelUp(); U.step(0.1, { say: S.say });
  assert.deepEqual(S.said, ['Level 4: click the ▲ above a skill to grow it.']);
  assert.equal(U.open, true);
  assert.equal(classOf(LEVEL_UP.kind), TIP, 'a TIP on the lean skipper: the 20 s gap and the busy rule still hold');
  assert.ok(LEAN_REPEAT[LEVEL_UP.kind] && LEAN_REPEAT[LEVEL_UP.kind].max === Infinity, 'it may come back with no cap');
});

test('the line names the way to grow: the ▲ above a slot, click on a desktop, tap on a tablet', () => {
  assert.equal(LEVEL_UP.line(5), 'Level 5: click the ▲ above a skill to grow it.');
  assert.equal(LEVEL_UP.line(5, true), 'Level 5: tap the ▲ above a skill to grow it.');
  const T = createTessieBounty({ storage: seeded() }), U = createLevelUp({ bounty: T, touch: () => true }), S = sayer();
  U.levelUp(); U.step(0.1, { say: S.say });
  assert.deepEqual(S.said, ['Level 4: tap the ▲ above a skill to grow it.']);
});

test('spend (the ▲) grows a growable skill at any time, with no window; a skill that cannot grow, or no point, is refused', () => {
  const st = seeded(), T = createTessieBounty({ storage: st }), U = createLevelUp({ bounty: T }), S = sayer();
  assert.equal(typeof U.press, 'undefined', 'no overloaded slot press any more');
  assert.deepEqual(U.spend('lure'), { ok: false, why: 'not-growable' }, 'Lure waits for Sonar');
  const p = U.spend('sonar');   // no line was ever shown: still spends
  assert.deepEqual(p, { ok: true, rank: 1, points: 2 });
  assert.equal(T.state().ranks.sonar, 1, 'the point spent: Sonar unlocked');
  assert.deepEqual(U.halo(), ['dash', 'sonar', 'lure'], 'Lure can grow now');
  U.levelUp(); U.step(0.1, { say: S.say }); run(U, 8, { say: S.say });   // the line shown and gone
  assert.equal(U.spend('dash').ok, true, 'after the line: the ▲ still works');
  assert.equal(T.state().ranks.dash, 2);
  assert.deepEqual(U.halo(), ['dash', 'sonar', 'lure'], 'the halo stays while a point waits');
});

test('the last point spent closes the line; the halo goes; a ▲ with no point is refused', () => {
  const T = createTessieBounty({ storage: seeded({ dash: 3 }) }), U = createLevelUp({ bounty: T }), S = sayer();
  U.levelUp(); U.step(0.1, { say: S.say });
  assert.equal(T.state().points, 1);
  assert.equal(U.spend('dash').ok, true);
  assert.equal(T.state().ranks.dash, 4);
  assert.equal(U.open, false); assert.deepEqual(U.halo(), []);
  assert.deepEqual(U.spend('sonar'), { ok: false, why: 'no-points' });
  assert.equal(T.state().ranks.sonar, 0);
});

test('the line closes early when the skipper line goes (another line took the row)', () => {
  const T = createTessieBounty({ storage: seeded() }), U = createLevelUp({ bounty: T }), S = sayer();
  U.levelUp(); U.step(0.1, { say: S.say });
  U.step(0.1, { say: S.say, lineUp: false });
  assert.equal(U.open, false);
});

test('a refused line asks again every second until the lean takes it; nothing asks without a point', () => {
  let open = false;
  const T = createTessieBounty({ storage: seeded() }), U = createLevelUp({ bounty: T }), S = sayer(() => open);
  let asks = 0; const say = (x) => { asks++; return S.say(x); };
  U.levelUp(); run(U, 3.3, { say, dt: 0.25 });
  assert.equal(asks, 4, 'at 0.25, 1.25, 2.25, 3.25 s'); assert.equal(U.open, false);
  open = true; run(U, 1.0, { say });
  assert.equal(S.said.length, 1); assert.equal(U.open, true);
  const none = createLevelUp({ bounty: createTessieBounty({ storage: memStore() }) }), N = sayer();
  none.levelUp(); run(none, 70, { still: true, say: N.say });
  assert.deepEqual(N.said, [], 'level 1, no point: no line'); assert.deepEqual(none.halo(), []);
});

test('the point waits: the line comes back once she is still 2 s, at most every 60 s, at most 3 times a session; a new level resets the count', () => {
  const T = createTessieBounty({ storage: seeded() }), U = createLevelUp({ bounty: T }), S = sayer();
  run(U, 1.9, { still: true, say: S.say });
  assert.equal(S.said.length, 0, 'still under 2 s: no line yet');
  run(U, 0.2, { still: true, say: S.say });
  assert.equal(S.said.length, 1, 'a waiting point (a seeded save): the line once she is still 2 s');
  run(U, 30, { still: true, say: S.say });
  assert.equal(S.said.length, 1, 'never within 60 s of the last');
  run(U, 40, { still: false, say: S.say });
  assert.equal(S.said.length, 1, 'swimming: no line, however long');
  run(U, 1.5, { still: true, say: S.say });
  assert.equal(S.said.length, 1, 'still 1.5 s: not yet');
  run(U, 0.6, { still: true, say: S.say });
  assert.equal(S.said.length, 2, 'still 2 s, 70 s after the last: again');
  run(U, 61, { still: true, say: S.say });
  assert.equal(S.said.length, 3, 'the third reminder, 61 s on');
  assert.equal(U.state.reminders, 3);
  for (let i = 0; i < 5; i++) run(U, 61, { still: true, say: S.say });
  assert.equal(S.said.length, 3, 'capped: no fourth reminder in the session, however long she rests');
  assert.equal(T.state().points, 3, 'the points never expire');
  assert.deepEqual(U.halo(), ['dash', 'sonar'], 'the halo stays: the slots still show the waiting point');
  // a new level: its own line at once, and the reminders start again (3 more)
  U.levelUp(); U.step(0.1, { say: S.say });
  assert.equal(S.said.length, 4, 'the new level\'s line at once');
  assert.equal(U.state.reminders, 0, 'the count is reset');
  for (let i = 0; i < 6; i++) run(U, 61, { still: true, say: S.say });
  assert.equal(S.said.length, 7, 'three reminders after the new level, then quiet again');
});

test('spent elsewhere (the Logbook tab): the halo clears when no point is left; the line stops', () => {
  const st = seeded({ dash: 3 }), T = createTessieBounty({ storage: st }), U = createLevelUp({ bounty: T }), S = sayer();
  U.levelUp(); U.step(0.1, { say: S.say });
  assert.deepEqual(U.halo(), ['dash', 'sonar']);
  createTessieBounty({ storage: st }).spend('sonar');   // the Logbook's own holder of the same save
  assert.deepEqual(U.halo(), []);
  U.step(0.1, { say: S.say });
  assert.equal(U.open, false);
  run(U, 200, { still: true, say: S.say });
  assert.equal(S.said.length, 1);
});

test('pickable follows the unlock order and the cap', () => {
  const s = normalise({ _v: 1, xp: 1045, ranks: { dash: 4, sonar: 4, lure: 1 } });
  assert.deepEqual(pickable(s), ['lure', 'nimble']);
  assert.deepEqual(pickable({ ...s, points: 0 }), []);
});

test('the Dash by rank: burst/cooldown 1.8/4.5 → 2.4/3.8 → 3.0/3.1 → 3.6/2.5 s, speed × 1.0 → 1.3; rank 4 bites × 1.25 (× 1.15 below)', () => {
  assert.deepEqual(DASH_RANKS.slice(1).map((r) => [r.activeS, r.cooldownS, r.bite, r.speedK]), [[1.8, 4.5, 1.15, 1.0], [2.4, 3.8, 1.15, 1.1], [3.0, 3.1, 1.15, 1.2], [3.6, 2.5, 1.25, 1.3]]);
  const S = createSkills(SKILLS);
  assert.equal(S.state('dash').bite, null, 'no rank set (the flag off): the bite keeps its own knock');
  const cycle = (rank) => {
    const K = createSkills(SKILLS); assert.equal(K.rank('dash', rank), true);
    assert.equal(K.state('dash').level, rank);
    K.press('dash'); let active = 0, cool = 0;
    for (let i = 0; i < 1000 && (K.state('dash').phase !== 'ready' || i === 0); i++) { const ph = K.state('dash').phase; K.step(0.01); if (ph === 'active') active += 0.01; else if (ph === 'cool') cool += 0.01; }
    return [+active.toFixed(1), +cool.toFixed(1), K.state('dash').bite];
  };
  assert.deepEqual(cycle(1), [1.8, 4.5, 1.15]);
  assert.deepEqual(cycle(2), [2.4, 3.8, 1.15]);
  assert.deepEqual(cycle(3), [3.0, 3.1, 1.15]);
  assert.deepEqual(cycle(4), [3.6, 2.5, 1.25]);
  assert.equal(S.rank('dash', 0), false, 'the Dash is never locked'); assert.equal(S.rank('dash', 5), false); assert.equal(S.rank('sonar', 1), false, 'Sonar has no numbers yet');
});

test('South Lake: a runabout knocked down 3 XP, the jet ski rider splashed 2 XP, both in the South Lake set', () => {
  assert.equal(BOUNTY_KIND.power, 'runabout'); assert.equal(BOUNTY_KIND.jetski, 'jetski');
  assert.deepEqual(TYPES.filter((t) => t.live).map((t) => t.id), ['sail', 'halcyon', 'glass', 'kayak', 'still', 'paddle', 'runabout', 'jetski', 'pontoon', 'sup'], 'phase 6: the boats at anchor and the paddle-wheeler too');
  assert.deepEqual(SETS.find((x) => x.id === 'south').types, ['paddle', 'still', 'kayak', 'runabout', 'jetski']);
  const s = blankSave();
  let r = scoreInto(s, { kind: 'runabout', depthM: 1 }); assert.equal(r.xp, 9, 'the first runabout: 3 × 3');
  r = scoreInto(s, { kind: 'runabout', depthM: 1 }); assert.equal(r.xp, 3);
  r = scoreInto(s, { kind: 'jetski', splash: true, depthM: 0 }); assert.equal(r.xp, 6, 'the first jet ski: 2 × 3');
  r = scoreInto(s, { kind: 'jetski', splash: true, depthM: 0 }); assert.equal(r.xp, 2);
  assert.deepEqual([s.byType.runabout.wrecked, s.byType.jetski.splashed, s.byType.jetski.wrecked], [2, 2, 0]);
  s.byType.kayak.splashed = 1;
  r = scoreInto(s, { kind: 'jetski', splash: true }); assert.equal(r.set, null, 'the set waits for the paddle-wheeler and an anchored boat');
});

test('five slots fit at the foot under the top-corner dials: 1280, 1180 and 1100 px wide, and a tablet; flag off keeps four', () => {
  assert.equal(SLOT_COUNT, 4); assert.equal(RPG_SLOT_COUNT, 5); assert.equal(HUD.slots, 4);
  for (const w of [1280, 1180, 1100, 1000]) {
    const L = hudLayout({ w, h: 720, slots: 5 }), r = L.skills, right = r.left + r.width;
    assert.equal(r.width, 5 * r.slot + 4 * r.gap + (HUD.groupGap - HUD.gap), 'skills v2: a wider gap before the passives');
    assert.ok(r.left >= 24 && right <= w - 24, `${w}: inside the frame (${r.left}, ${right})`);
    const rowTop = 720 - L.xp.growBottom - 22;   // the chevrons' top over the bar and the slots
    assert.ok(L.depth.top + L.depth.size < rowTop && L.sonar.top + L.sonar.size < rowTop, `${w}: the dials up in their top corners, above the row (${L.depth.top + L.depth.size} < ${rowTop})`);
  }
  assert.equal(hudLayout({ w: 1280, slots: 5 }).skills.width, 378, '3 × 64 + 2 × 64 + 3 × 12 + 22');
  const T = hudLayout({ w: 1180, h: 820, tablet: true, slots: 5 }).skills;
  assert.ok(T.left >= 1180 * 0.4 && T.left + T.width <= 1180 - 236, 'a tablet: inside the free band');
  assert.equal(hudLayout({ w: 1280 }).skills.width, 4 * 64 + 3 * 12, 'four slots by default');
});

test('the pips: four by rank, none on a locked skill; the legend has no skill lines (their keys are on the slots)', () => {
  assert.deepEqual(pipsOf(0), []); assert.deepEqual(pipsOf(1), [true, false, false, false]); assert.deepEqual(pipsOf(4), [true, true, true, true]);
  assert.deepEqual(RPG_LEGEND.map((l) => l.id), ['swim', 'bite', 'updown', 'view', 'boat'], 'no skill lines: each number key is on its slot');
  assert.equal(legendLineOf('Digit3', RPG_LEGEND), null); assert.equal(legendLineOf('Digit1', RPG_LEGEND), null);
  assert.equal(legendLevels({ view: 3 }, RPG_LEGEND).find((l) => l.id === 'view').level, 'learned');
  assert.equal(LEGEND.length, 5);
});

// ---- the free trials (v2/sim/tessieTrials.js, the bounty's trials) ----
import { useSkill, TRIALS, TRIAL_KINDS } from '../sim/tessieTrials.js';
import { migrate, trialInto, trialsLeft, TRIAL_SKILLS } from '../sim/tessieBounty.js';
import { slotState, slotGlyph } from '../ui/tessieHud.js';
import { skillRow } from '../ui/tessieLog.js';

test('the trials: 5 free uses of each locked skill but the Dash; a _v 1 save migrates with 5 each, everything else kept', () => {
  assert.deepEqual(TRIAL_SKILLS, ['sonar', 'lure', 'pounce'], 'Nimble (a passive stat) has none');
  assert.deepEqual(blankSave().trials, { sonar: 5, lure: 5, pounce: 5 });
  const v1 = { _v: 1, xp: 52, ranks: { dash: 2 }, byType: { sail: { wrecked: 9 } }, sets: [] };
  const m = migrate(JSON.stringify(v1), null);
  assert.equal(m.migrated, true); assert.equal(m.save._v, 4);
  assert.deepEqual(m.save.trials, { sonar: 5, lure: 5, pounce: 5 });
  assert.deepEqual([m.save.xp, m.save.ranks.dash, m.save.byType.sail.wrecked, m.save.points], [52, 2, 9, 2]);
  const st = memStore({ [BOUNTY.key]: JSON.stringify(v1) }), T = createTessieBounty({ storage: st });
  T.state();
  assert.equal(JSON.parse(st.getItem(BOUNTY.key))._v, 4, 'the first read writes the migrated save');
  assert.deepEqual(normalise({ _v: 3, trials: { sonar: 9, lure: -3, pounce: 'x' } }).trials, { sonar: 5, lure: 0, pounce: 5 }, 'clamped 0 … 5');
});

test('a trial is spent only by a real use, never below 0, and survives a reload', () => {
  const st = memStore(), T = createTessieBounty({ storage: st });
  let ran = [];
  const stub = (id, rank) => { ran.push([id, rank]); return true; };
  // no behaviour yet: the press does nothing and spends nothing
  let r = useSkill({ bounty: T, id: 'lure', run: () => false });
  assert.equal(r.used, false); assert.equal(r.why, 'no-behaviour'); assert.equal(T.trialsLeft('lure'), 5);
  r = useSkill({ bounty: T, id: 'lure' }); assert.equal(T.trialsLeft('lure'), 5, 'no run given: nothing spent');
  // a real use: rank 1, one spent; trials ignore the unlock order (Lure before Sonar)
  r = useSkill({ bounty: T, id: 'lure', run: stub });
  assert.deepEqual([r.used, r.trial, r.rank, r.left], [true, true, 1, 4]); assert.deepEqual(ran, [['lure', 1]]);
  assert.equal(T.state().ranks.lure, 0, 'still locked: a trial is not an unlock');
  assert.equal(createTessieBounty({ storage: st }).trialsLeft('lure'), 4, 'a reload reads 4');
  for (let i = 0; i < 6; i++) useSkill({ bounty: T, id: 'lure', run: stub });
  assert.equal(T.trialsLeft('lure'), 0, 'never below 0');
  assert.equal(ran.length, 5, 'the sixth and seventh presses ran nothing');
  r = useSkill({ bounty: T, id: 'lure', run: stub }); assert.equal(r.why, 'locked');
  assert.deepEqual(trialInto(T.state(), 'dash'), { ok: false, why: 'unknown', left: 0 }, 'the Dash has no trials');
  assert.equal(trialsLeft(T.state(), 'sonar'), 5, 'each skill its own');
});

test('an unlocked skill runs at its rank and spends no trial; a locked one with trials runs at rank 1', () => {
  const T = createTessieBounty({ storage: seeded({ dash: 1, sonar: 2 }, 270) }), ran = [];
  const r = useSkill({ bounty: T, id: 'sonar', run: (id, rank) => { ran.push(rank); return true; } });
  assert.deepEqual([r.used, r.trial, r.rank], [true, false, 2]); assert.deepEqual(ran, [2]);
  assert.equal(T.trialsLeft('sonar'), 5);
  const s = T.state(); s.ranks.sonar = 0; assert.equal(trialInto(s, 'sonar').ok, true);
});

test('the trial lines: "Free try: 5 Lures. …" on the first, "That was your last free Lure." after the last; TIP kinds, once ever each', () => {
  const T = createTessieBounty({ storage: memStore() }), lines = [];
  for (let i = 0; i < 5; i++) lines.push(useSkill({ bounty: T, id: 'lure', run: () => true }).line);
  assert.deepEqual(lines[0], { kind: 'tip.tessie.try.lure', text: 'Free try: 5 Lures. Like it? Spend a point to keep it.' });
  assert.deepEqual(lines.slice(1, 4), [null, null, null]);
  assert.deepEqual(lines[4], { kind: 'tip.tessie.tried.lure', text: 'That was your last free Lure.' });
  assert.equal(TRIALS.last('pounce'), 'That was your last free Pounce.'); assert.equal(TRIALS.first('pounce'), 'Free try: 5 Pounces. Like it? Spend a point to keep it.');
  for (const k of TRIAL_KINDS) { assert.equal(classOf(k), TIP, k); assert.equal(LEAN_REPEAT[k], undefined, `${k}: once ever`); }
});

test('the display: trial (glyph 60 %, the count) vs locked (25 %) vs unlocked (pips); the Logbook row says the tries left', () => {
  assert.equal(slotState(0, 5), 'trial'); assert.equal(slotState(0, 0), 'locked'); assert.equal(slotState(2, 5), 'unlocked');
  assert.deepEqual(['trial', 'locked', 'unlocked'].map(slotGlyph), [0.6, 0.25, 1]);
  const s = normalise({ _v: 3, xp: 52, ranks: { dash: 2 }, trials: { sonar: 4, lure: 1, pounce: 0 } });
  assert.match(skillRow(s, 'sonar').g, /^press to unlock · 4 free tries left · its boats pay \+50 %$/);
  assert.match(skillRow(s, 'lure').g, /after Sonar · 1 free try left · its boats pay \+50 %$/);
  assert.doesNotMatch(skillRow(s, 'pounce').g, /free/); assert.doesNotMatch(skillRow(s, 'nimble').g, /free/);
  assert.doesNotMatch(skillRow(s, 'dash').g, /free/);
});
