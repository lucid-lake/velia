// The Tessie RPG's level badge and XP bar (the action-bar pattern: a thin bar over the skills row, a level badge at its left, the
// points waiting on the badge), and the sonar's glyph per boat type (shape and size, never colour; a hover key with each one's XP).
import test from 'node:test';
import assert from 'node:assert/strict';
import { HUD, hudLayout, xpLayout, xpBar, SONAR_GLYPH, BLIP_SHAPE, blipGlyph, blipLabel, blipPath, sonarKey, pingBlips } from '../ui/tessieHud.js';
import { createTessieBounty, BOUNTY } from '../sim/tessieBounty.js';

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('the XP bar\'s reading from the bounty: the share inside the level, "have / need XP", the points, MAX at the top', () => {
  const T = createTessieBounty({ storage: memStore({ [BOUNTY.key]: JSON.stringify({ _v: 2, xp: 52, ranks: { dash: 2 } }) }) });
  const L = T.legend();
  assert.equal(L.level, 4); assert.equal(L.points, 2, 'level 4: three points earned, one on Dash rank 2');
  const X = xpBar(L);
  assert.deepEqual({ level: X.level, have: X.have, need: X.need, text: X.text, points: X.points, max: X.max }, { level: 4, have: 7, need: 25, text: '7 / 25 XP', points: 2, max: false });
  assert.ok(Math.abs(X.k - 7 / 25) < 1e-9);
  assert.equal(X.label, 'Level 4, 7 / 25 XP, 2 points to spend');
  assert.equal(xpBar({ ...L, points: 1 }).label, 'Level 4, 7 / 25 XP, 1 point to spend');
  assert.equal(xpBar({ ...L, points: 0 }).label, 'Level 4, 7 / 25 XP');
  const top = xpBar(createTessieBounty({ storage: memStore({ [BOUNTY.key]: JSON.stringify({ _v: 2, xp: 5000 }) }) }).legend());
  assert.deepEqual({ level: top.level, k: top.k, text: top.text, max: top.max }, { level: 20, k: 1, text: 'MAX', max: true });
  const fresh = xpBar(createTessieBounty({ storage: memStore() }).legend());
  assert.deepEqual({ level: fresh.level, k: fresh.k, text: fresh.text, points: fresh.points }, { level: 1, k: 0, text: '0 / 10 XP', points: 0 });
  assert.equal(xpBar({ level: 2, k: 7, xp: 99, at: 10, next: 25 }).k, 1, 'the share clamps');
});

test('a wreck scored moves the bar: more XP inside the level, then a new level starts the bar again with a point waiting', () => {
  const T = createTessieBounty({ storage: memStore({ [BOUNTY.key]: JSON.stringify({ _v: 3, xp: 66, ranks: { dash: 1, sonar: 1, lure: 1, nimble: 1 } }) }) });
  const a = xpBar(T.legend()); assert.equal(a.level, 4); assert.equal(a.points, 0); assert.equal(a.have, 21);
  const r = T.score({ kind: 'glass', depthM: 2 }, { day: '2026-07-04' });
  assert.ok(r && r.levels.length >= 1, 'a first glass boat wreck crosses level 5');
  const b = xpBar(T.legend()); assert.equal(b.level, a.level + r.levels.length); assert.ok(b.points >= 1); assert.ok(b.k < 1);
});

test('the badge and the bar sit over the skills row at every layout: the bar the row\'s width tucked under the badge, the badge left of the slots, the chevrons above the bar', () => {
  for (const [w, tablet, h] of [[1280, false, 720], [1180, false, 720], [1024, false, 700], [1180, true, 820], [844, true, 390]]) {
    const L = hudLayout({ w, h, tablet, slots: 5 }), S = L.skills, X = L.xp;
    const tag = `${w}${tablet ? ' tablet' : ''}`;
    assert.ok(X, tag);
    assert.equal(X.bar.left + X.bar.width, S.left + S.width, `${tag}: the bar ends with the row`);
    assert.ok(X.bar.left < S.left && X.bar.left > X.badge.left, `${tag}: the bar starts under the badge`);
    assert.ok(X.badge.left + X.badge.size <= S.left - 6, `${tag}: the badge clear left of the first slot`);
    assert.ok(X.bar.bottom >= S.bottom + S.slot + 6, `${tag}: the bar clear above the slots`);
    const mid = X.bar.bottom + X.bar.h / 2, bmid = X.badge.bottom + X.badge.size / 2;
    assert.ok(Math.abs(mid - bmid) <= 1, `${tag}: the bar runs through the badge's middle`);
    assert.ok(X.growBottom >= X.bar.bottom + X.bar.h + 4, `${tag}: the chevrons above the bar`);
    if (!tablet) assert.ok(X.badge.left > L.sonar.left + L.sonar.size, `${tag}: the badge clear of the left dial (the sonar)`);
  }
  assert.deepEqual(xpLayout({ left: 456, bottom: 22, slot: 64, width: 368 }), { badge: { left: 410, bottom: 80, size: 36 }, bar: { left: 442, bottom: 95, width: 382, h: 6 }, growBottom: 106 });
  assert.equal(HUD.xp.badge, 36);
});

test('the sonar\'s glyphs: every boat kind on the water has one; the types differ by shape (never colour alone) and size by the vessel', () => {
  for (const k of ['sail', 'halcyon', 'glass', 'kayak', 'sup', 'power', 'paddle', 'jetski', 'anchored', 'rival']) { assert.ok(SONAR_GLYPH[k], k); assert.match(blipPath(SONAR_GLYPH[k].shape), /^M[-\d. ]+/, k); }
  assert.deepEqual(Object.fromEntries(['sail', 'power', 'jetski', 'kayak', 'glass', 'paddle', 'halcyon'].map((k) => [k, BLIP_SHAPE[k]])),
    { sail: 'tri', power: 'arrow', jetski: 'chev', kayak: 'lens', glass: 'bar', paddle: 'block', halcyon: 'ring' });
  assert.equal(new Set(['sail', 'power', 'jetski', 'kayak', 'glass', 'paddle', 'halcyon'].map((k) => BLIP_SHAPE[k])).size, 7, 'seven types, seven shapes');
  assert.ok(blipGlyph('paddle').s > blipGlyph('glass').s && blipGlyph('glass').s > blipGlyph('sail').s && blipGlyph('sail').s > blipGlyph('kayak').s && blipGlyph('kayak').s > blipGlyph('sup').s, 'bigger vessels, bigger glyphs');
  assert.equal(blipGlyph('halcyon').hollow, true); assert.equal(blipGlyph('jetski').hollow, true); assert.equal(blipGlyph('sail').hollow, false);
  assert.equal(blipGlyph('mystery').shape, 'tri', 'an unknown kind reads as a sailboat');
});

test('the sonar\'s hover labels carry the bounty\'s XP in the RPG (a runabout is a power kind, a boat at anchor an anchored one)', () => {
  assert.equal(blipLabel('sail', true), `Sailboat · ${BOUNTY.xp.sail} XP`);
  assert.equal(blipLabel('power', true), `Runabout · ${BOUNTY.xp.runabout} XP`);
  assert.equal(blipLabel('anchored', true), `Boat at anchor · ${BOUNTY.xp.still} XP`);
  assert.equal(blipLabel('paddle', true), `Paddle-wheeler · ${BOUNTY.xp.paddle} XP`);
  assert.equal(blipLabel('sup', true), 'Paddleboard · 1 XP', 'a board is a 1 XP splash bounty');
  assert.equal(blipLabel('sail', false), 'Sailboat', 'no RPG: the name only');
});

test('the sonar\'s key lists one row per glyph on the dial, in a fixed order, a sailboat and a rival sharing one', () => {
  const K = sonarKey(['kayak', 'sail', 'power', 'sail', 'rival', 'halcyon'], true);
  assert.deepEqual(K.map((r) => r.kind), ['sail', 'halcyon', 'power', 'kayak']);
  assert.equal(K[0].label, `Sailboat · ${BOUNTY.xp.sail} XP`);
  assert.deepEqual(sonarKey([]), []);
});

test('the ping\'s dial draws each marked boat with its type\'s glyph and size', () => {
  const her = { x: 0, z: 0, psi: 0 }, ping = { rangeM: 300, at: 0, until: 10, has: () => true };
  const B = pingBlips(her, [{ id: 'p', kind: 'paddle', x: 0, z: -100 }, { id: 'j', kind: 'jetski', x: 100, z: 0 }, { id: 'h', kind: 'halcyon', x: -100, z: 0 }], ping, 5);
  assert.deepEqual(Object.fromEntries(B.map((b) => [b.id, [b.shape, b.s]])), { p: ['block', 1.25], j: ['chev', 0.85], h: ['ring', 1] });
});
