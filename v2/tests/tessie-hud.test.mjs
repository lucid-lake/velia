// Play as Tessie, phase 2d step 4: the HUD family's pure parts: the layout (1280 × 720, a narrow desktop, a tablet),
// the sonar's blips about her heading, a skill slot's ring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HUD, hudLayout, slotBox, sonarBlips, slotLook, capLine } from '../ui/tessieHud.js';
import { createSkills, SKILLS, SLOT_COUNT, skillOfCode, slotLabel } from '../sim/tessieSkills.js';
import { dialSpotsPx } from '../ui/activityDials.js';

test('the layout at 1280 × 720: SONAR and DEPTH in every activity\'s two top-corner spots (the sonar where Sail\'s Chart is, the depth where its Coach is), the four slots bottom centre', () => {
  const L = hudLayout({ w: 1280, h: 720 }), D = dialSpotsPx({ w: 1280, h: 720, capTop: 58 });
  assert.deepEqual(L.sonar, { spot: 'left', left: 16, top: 54, size: 176 }, 'the left spot: 16 px in, under the bar, 0.8 x --lk-d (176 px)');
  assert.deepEqual(L.depth, { spot: 'right', left: 1280 - 16 - 176, top: 54, size: 176 });
  assert.deepEqual([L.sonar.left, L.sonar.top, L.sonar.size, L.depth.left], [D.left.x, D.left.y, D.size, D.right.x], 'the shared spots (ui/activityDials.js)');
  assert.equal(L.skills.width, 4 * 64 + 3 * 12); assert.equal(L.skills.left, (1280 - 292) / 2); assert.equal(L.skills.bottom, 22);
  assert.ok(L.depth.top + L.depth.size < 720 - (L.xp.growBottom + 22 + 40), 'the dials stand well above the slots, the XP bar and the chevrons');
  const n = hudLayout({ w: 1024, h: 700 });
  assert.equal(n.depth.size, Math.round(0.306 * 700 * 0.8)); assert.equal(n.skills.slot, 56);
});

test('the layout on a tablet (1180 × 820): the dials stacked in the top-left spot as Sail\'s (the sonar on top), the slots bottom centre in the free band', () => {
  const L = hudLayout({ w: 1180, h: 820, tablet: true, barB: 58 });
  assert.equal(L.sonar.spot, 'left'); assert.equal(L.depth.spot, 'right');
  assert.deepEqual([L.sonar.left, L.sonar.top, L.sonar.size], [16, 54, 160]); assert.equal(L.depth.left, 16); assert.ok(L.depth.top > L.sonar.top + L.sonar.size, 'the depth dial under the sonar');
  assert.equal(L.skills.slot, 72);
  const lead = HUD.xp.tablet.badge + HUD.xp.tablet.gap, mid = (L.skills.left - lead + L.skills.left + L.skills.width) / 2;
  assert.ok(Math.abs(mid - 708) < 2, `the block (the level badge and the slots) centred in the free band (${mid})`);
  assert.ok(L.xp.badge.left >= L.stick && L.skills.left + L.skills.width <= 1180 - HUD.tablet.buttonsW, 'clear of the stick and the buttons');
  assert.equal(L.stick, Math.round(1180 * HUD.tablet.stickShare), 'the stick keeps its 40 %');
});

for (const [w, h] of [[1180, 820], [1133, 744], [1024, 768]]) {
  test(`a tablet at ${w} × ${h}: the badge and every slot clear of the stick's zone and of the buttons`, () => {
    const L = hudLayout({ w, h, tablet: true, barB: 58, slots: 5 }), right = slotBox(L.skills, 4);
    assert.ok(L.xp.badge.left >= L.stick + HUD.gap, `the badge a gap past the stick's zone (${L.xp.badge.left} px, the zone ${L.stick} px)`);
    assert.ok(right.left + right.size <= w - HUD.tablet.buttonsW, `the last slot short of the buttons (${right.left + right.size} px, the buttons from ${w - HUD.tablet.buttonsW} px)`);
    assert.ok(L.stick >= w * 0.3, `the stick keeps 30 % of the width or more (${L.stick} px)`);
  });
}

test('the sonar: boats about her heading (ahead up, right right), 160 m at the rim, the nearest 12, the target, the lock, the seen tick', () => {
  const her = { x: 0, z: 0, psi: Math.PI / 2 };   // heading east
  const boats = [
    { id: 'a', kind: 'sail', x: 80, z: 0, heading: Math.PI / 2 },   // 80 m ahead, the same heading
    { id: 'b', kind: 'kayak', x: 0, z: 40, heading: 0 },            // 40 m to her right (south when facing east)
    { id: 'far', kind: 'sail', x: 0, z: -170, heading: 0 },         // past the rim
    { id: 'h', kind: 'halcyon', x: -100, z: 0, heading: 0 },
  ];
  const B = sonarBlips(her, boats, { targetId: 'a', lockId: 'a', seen: (b, d) => d < 60 });
  assert.deepEqual(B.map((b) => b.id), ['b', 'a', 'h'], 'nearest first; past 160 m none');
  const a = B.find((b) => b.id === 'a'), b = B.find((x) => x.id === 'b'), h = B.find((x) => x.id === 'h');
  assert.ok(Math.abs(a.v - 0.5) < 1e-9 && Math.abs(a.u) < 1e-9 && Math.abs(a.rot) < 1e-9 && a.target && a.lock && !a.seen);
  assert.ok(Math.abs(b.u - 0.25) < 1e-9 && Math.abs(b.v) < 1e-9 && b.seen, 'the kayak to her right; it has seen her');
  assert.ok(h.v < -0.6 && h.kind === 'halcyon');
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, kind: 'sail', x: 5 + i, z: 0 }));
  assert.equal(sonarBlips(her, many).length, 12);
  assert.deepEqual(sonarBlips(null, boats), []);
});

test('a skill slot: the ring full and cream when ready, emptying in amber while it runs, refilling dim under a wipe as it cools', () => {
  const S = createSkills();
  assert.deepEqual(slotLook(S.state('dash')), { ring: 1, ink: 'ready', glyph: 1 });
  S.press('dash'); S.step(0.45);
  const a = slotLook(S.state('dash')); assert.equal(a.ink, 'amber'); assert.ok(Math.abs(a.ring - 0.75) < 1e-9);
  S.step(1.35 + 1.125);
  const c = slotLook(S.state('dash')); assert.equal(c.ink, 'cool'); assert.ok(Math.abs(c.ring - 0.25) < 1e-9); assert.equal(c.glyph, 0.85); assert.ok(Math.abs(c.wipe - 0.75) < 1e-9, 'the wipe covers the share still to recharge');
  assert.deepEqual(slotLook(null), { ring: 0, ink: 'empty', glyph: 0.28 });
});

test('the skills row is an RPG bar: slot 1 is the dash (1 or Shift, one cooldown), slots 2 to 4 are reserved and their keys do nothing', () => {
  assert.equal(SLOT_COUNT, 4);
  assert.deepEqual([SKILLS.dash.slot, SKILLS.dash.keys, SKILLS.dash.cooldownS, SKILLS.dash.level], [1, ['Digit1', 'ShiftLeft', 'ShiftRight'], 4.5, 1]);
  assert.equal(skillOfCode('Digit1'), 'dash'); assert.equal(skillOfCode('ShiftLeft'), 'dash'); assert.equal(skillOfCode('ShiftRight'), 'dash');
  for (const c of ['Digit2', 'Digit3', 'Digit4', 'KeyW']) assert.equal(skillOfCode(c), null, `${c} presses no skill`);
  assert.deepEqual([1, 2, 3, 4].map((n) => slotLabel(n)), ['1 · ⇧', '2', '3', '4']);
  // the key and the slot's click are one press: the cooldown applies to both
  const S = createSkills();
  assert.equal(S.press(skillOfCode('Digit1')), true, 'the 1 key dashes');
  S.step(1.8); assert.equal(S.state('dash').phase, 'cool');
  assert.equal(S.press('dash'), false, 'a click on the slot in the cooldown: nothing');
  assert.equal(S.press(skillOfCode('ShiftLeft')), false, 'and Shift too');
  S.step(4.5); assert.equal(S.state('dash').phase, 'ready');
  assert.equal(S.press('dash'), true, 'the slot dashes'); assert.equal(S.state('dash').count, 2);
});

test('a line\'s key marks become the skipper line\'s own caps: [K] → .cap, Space reads SPC, past two characters wide', () => {
  assert.equal(capLine('Hold [Q] to dive.'), 'Hold <span class="cap" data-k="Q">Q</span> to dive.');
  assert.match(capLine('[SPC] to bite'), /<span class="cap wide" data-k="SPC">SPC<\/span>/);
  assert.match(capLine('[Space]'), /data-k="SPC"/, 'Space reads SPC (the keys panel\'s cap)');
  assert.equal(capLine('Look up to see the boats.'), 'Look up to see the boats.', 'no marks, no caps');
});
