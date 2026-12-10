// Tessie's hunts (v2/sim/tessieBounty.js HUNTS): four goals judged from the hit just scored, each once, + BOUNTY.hunt XP, one
// skipper line each; the save's hunts list is additive (no _v change); her Book's Hunts view (v2/ui/tessieLog.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUNTY, HUNTS, SETS, blankSave, normalise, migrate, scoreInto, createTessieBounty } from '../sim/tessieBounty.js';
import { tessiePage, huntRow } from '../ui/tessieLog.js';
import { classOf, TIP } from '../ui/leanSkipper.js';

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
// a save past every type's first (no × 3) and every set so each hit's own XP is plain
const played = () => { const s = blankSave(); for (const t of Object.keys(s.byType)) s.byType[t].splashed = 1; s.sets = SETS.map((x) => x.id); return s; };
const hunt = (id) => HUNTS.find((h) => h.id === id);

test('the four hunts, in the Book\'s order, each with a skipper line that is a TIP', () => {
  assert.deepEqual(HUNTS.map((h) => h.id), ['unseen', 'lured', 'pinged', 'roam']);
  assert.equal(BOUNTY.hunt, 15);
  for (const h of HUNTS) { assert.equal(classOf(h.kind), TIP, h.id); assert.ok(h.line.length > 0 && h.line.length <= 60, `${h.id}: "${h.line}"`); }
});

test('hunt 1: a sailboat knocked down from HIDDEN (deeper than 8 m, or hidden given); not shallow, not another type', () => {
  let s = played();
  assert.deepEqual(scoreInto(s, { kind: 'sail', depthM: 2 }).hunts, [], 'seen from above: no');
  assert.deepEqual(scoreInto(s, { kind: 'halcyon', depthM: 9.4 }).hunts, [], 'hidden, but the Halcyon: no');
  const r = scoreInto(s, { kind: 'sail', depthM: 9.4 });
  assert.deepEqual(r.hunts, ['unseen']); assert.equal(r.xp, Math.round(3 * BOUNTY.hidden) + BOUNTY.hunt);
  assert.deepEqual(s.hunts, ['unseen']);
  s = played(); assert.deepEqual(scoreInto(s, { kind: 'sail', depthM: 0, hidden: true }).hunts, ['unseen'], 'the strike\'s HIDDEN wins over its depth');
});

test('hunt 2: a kayak pair splashed after a Lure called it; not a ping, not a plain mark, not unlured', () => {
  const s = played();
  assert.deepEqual(scoreInto(s, { kind: 'kayak', splash: true }).hunts, []);
  assert.deepEqual(scoreInto(s, { kind: 'kayak', splash: true, marked: 'sonar' }).hunts, [], 'a ping found them: not this hunt');
  assert.deepEqual(scoreInto(s, { kind: 'kayak', splash: true, marked: true }).hunts, [], 'marked without the skill named: no');
  assert.deepEqual(scoreInto(s, { kind: 'sail', marked: 'lure' }).hunts, [], 'a lured sailboat: not this hunt');
  const r = scoreInto(s, { kind: 'kayak', splash: true, marked: 'lure' });
  assert.deepEqual(r.hunts, ['lured']); assert.equal(r.marked, true, 'the × 1.5 still reads the mark'); assert.equal(r.xp, Math.round(1 * BOUNTY.marked) + BOUNTY.hunt);
});

test('hunt 3: a boat wrecked that a Sonar ping found; a splash or a Lure does not count', () => {
  const s = played();
  assert.deepEqual(scoreInto(s, { kind: 'paddle', splash: true, marked: 'sonar' }).hunts, [], 'the paddle-wheeler soaked: a splash, not a wreck');
  assert.deepEqual(scoreInto(s, { kind: 'runabout', marked: 'lure' }).hunts, []);
  assert.deepEqual(scoreInto(s, { kind: 'runabout' }).hunts, []);
  assert.deepEqual(scoreInto(s, { kind: 'runabout', marked: 'sonar' }).hunts, ['pinged']);
});

test('hunt 4: three kinds of boat wrecked; splashed kinds do not count; its row counts them', () => {
  const s = blankSave();
  scoreInto(s, { kind: 'kayak', splash: true }); scoreInto(s, { kind: 'jetski', splash: true }); scoreInto(s, { kind: 'paddle', splash: true });
  assert.deepEqual(s.hunts, [], 'three splashes: no wreck yet');
  assert.equal(scoreInto(s, { kind: 'sail' }).hunts.length, 0);
  assert.equal(huntRow(s, hunt('roam')).g, '1 of 3 · +15 XP');
  assert.equal(scoreInto(s, { kind: 'sail' }).hunts.length, 0, 'the same kind again: still one');
  assert.equal(scoreInto(s, { kind: 'glass' }).hunts.length, 0);
  const r = scoreInto(s, { kind: 'still' });
  assert.deepEqual(r.hunts, ['roam']); assert.equal(r.xp, 2 * BOUNTY.first + BOUNTY.hunt, 'the first boat at anchor (× 3) and the hunt');
  // a save from before the hunts with four kinds wrecked and the hunt not yet judged: the row stops at 3 of 3
  const old = normalise({ _v: BOUNTY.v, xp: 90, byType: Object.fromEntries(['sail', 'glass', 'runabout', 'still'].map((k) => [k, { wrecked: 1, splashed: 0 }])) });
  assert.deepEqual(old.hunts, []); assert.equal(hunt('roam').count(old), 4);
  assert.equal(huntRow(old, hunt('roam')).g, '3 of 3 · +15 XP', 'never "4 of 3"');
});

test('each hunt completes once: the same hit again pays no hunt; two at once pay both', () => {
  const s = played();
  scoreInto(s, { kind: 'sail', depthM: 9.4 });
  const xp0 = s.xp, r = scoreInto(s, { kind: 'sail', depthM: 9.4 });
  assert.deepEqual(r.hunts, []); assert.equal(s.xp - xp0, Math.round(3 * BOUNTY.hidden));
  const t = played(); t.byType.halcyon.wrecked = 1; t.byType.glass.wrecked = 1;
  const both = scoreInto(t, { kind: 'sail', depthM: 9.4, marked: 'sonar' });
  assert.deepEqual(both.hunts, ['unseen', 'pinged', 'roam']); assert.equal(both.xp, Math.round(3 * BOUNTY.hidden * BOUNTY.marked) + 3 * BOUNTY.hunt);
});

test('the save: hunts is additive (no _v change); an older save reads with none and is not rewritten; unknown ids are dropped', () => {
  assert.equal(BOUNTY.v, 4);
  const old = { _v: 4, xp: 30, byType: { sail: { wrecked: 2, splashed: 0 } }, ranks: { dash: 1 }, sets: [], seen: [] };
  const raw = JSON.stringify(old), st = memStore({ [BOUNTY.key]: raw });
  const m = migrate(raw, null);
  assert.equal(m.migrated, false, 'the same _v: never migrated'); assert.deepEqual(m.save.hunts, []);
  const T = createTessieBounty({ storage: st });
  assert.deepEqual(T.state().hunts, []); assert.equal(st.map.get(BOUNTY.key), raw, 'read only: the stored save as it was');
  T.score({ kind: 'sail', depthM: 9.4 });
  const saved = JSON.parse(st.map.get(BOUNTY.key));
  assert.equal(saved._v, 4); assert.deepEqual(saved.hunts, ['unseen']); assert.equal(saved.byType.sail.wrecked, 3);
  assert.deepEqual(createTessieBounty({ storage: st }).state().hunts, ['unseen'], 'a fresh holder reads it back');
  assert.deepEqual(normalise({ ...old, hunts: ['roam', 'nope', 'unseen', 'roam', 7] }).hunts, ['unseen', 'roam'], 'known ids once each, in the Book\'s order');
  assert.deepEqual(normalise({ ...old, hunts: 'unseen' }).hunts, []);
});

test('her Book: the Hunts view after the sets, a ◇ row per hunt, a ◆ row with its line once done', () => {
  const T = createTessieBounty({ storage: memStore() }), P = tessiePage({ bounty: T, mark: '' });
  let v = P.views().find((x) => x.id === 'hunts');
  assert.deepEqual(P.views().map((x) => x.id).slice(0, 3), ['emerald', 'south', 'hunts']);
  assert.equal(v.label, 'Hunts<i>0 of 4</i>');
  assert.deepEqual(v.rows.map((r) => [r.id, r.t, r.g, r.got]), [
    ['unseen', '◇ Knock a sailboat down from HIDDEN', '+15 XP', false],
    ['lured', '◇ Splash a kayak pair a Lure called', '+15 XP', false],
    ['pinged', '◇ Wreck a boat a Sonar ping found', '+15 XP', false],
    ['roam', '◇ Wreck three kinds of boat', '0 of 3 · +15 XP', false],
  ]);
  T.score({ kind: 'sail', depthM: 9.4 });
  v = P.views().find((x) => x.id === 'hunts');
  assert.equal(v.label, 'Hunts<i>1 of 4</i>');
  assert.deepEqual(v.rows[0], { id: 'unseen', t: '◆ Knock a sailboat down from HIDDEN', g: hunt('unseen').line, got: true });
  assert.equal(v.rows[3].g, '1 of 3 · +15 XP');
});
