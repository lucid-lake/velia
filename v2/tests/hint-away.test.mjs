// The skipper's row while another activity is played (Tessie): Sail's lines (skill hints, notes, status flashes) never show, none queue for
// the swap back, her own 'tessie' kinds do, and a menu close's hush(false) cannot lift it. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { install } from '../../tests/helpers/dom-stub.mjs';
import { createSkills } from '../../src/sail/skills.js';
import { createWords } from '../../src/ui/words.js';

const own = (k) => /(^|\.)tessie(\.|$)/.test(k ?? '');
async function make() {
  install();
  const { createControlsHint } = await import('../../src/ui/controlsHint.js');
  const sk = createSkills({ storage: null });
  // sails shaking: luffing hard on a close reach, the boat moving
  const st = { x: 0, z: 1600, heading: 0, sog: 2.6, furl: 0, held: false, mainFill: 0.2, mainStall: 0.9, groove: 0.3, heel: 0, trueWind: { angle: 0.9, speed: 6 }, apparentWind: { angle: 0.7, speed: 6 } };
  const hint = createControlsHint({ state: () => st, skills: sk, words: createWords({ skills: sk }), once: false, storage: null });
  const run = (n = 600) => { for (let i = 0; i < n; i++) { sk.update(1 / 30, { twa: st.trueWind.angle, tws: 6, awa: st.apparentWind.angle, sog: st.sog, heading: 0, heel: 0, mainFill: st.mainFill, mainStall: st.mainStall, boomAngle: 0.3, surf: 0, roundUp: 0, groove: st.groove, steer: 0, pull: 0, crew: false, gust: null }); hint.update(1 / 30); } };
  const text = () => [...hint.el.querySelectorAll('.row')].map((r) => `${r.textContent ?? ''}${r.innerHTML ?? ''}`).join(' ');
  return { hint, run, text, sk, st };
}

test('away: no Sail skill hint, note or flash shows while Tessie is played; a menu close cannot lift it', async () => {
  const { hint, run, text } = await make();
  hint.away(true, own);
  run(); assert.equal(hint.current, 'none', `no skill hint: ${text()}`);
  hint.hush(true); hint.hush(false);   // the menu card's open and close
  hint.note('Anchor is holding', '', null, { kind: 'sea.holding' });
  hint.flash('Reefed', { secs: 4, kind: 'status' });
  hint.keep(1);
  run(); assert.equal(hint.current, 'none', `still nothing: ${text()}`);
  assert.equal(text().includes('Sails shaking'), false);
});

test('away: her own lines show; the swap back clears the row and no Sail line was queued', async () => {
  const { hint, run, text } = await make();
  hint.away(true, own);
  hint.note('Dash at a boat and she pounces.', '', null, { kind: 'tip.tessie.pounce' });
  hint.note('Sail note', '', null, { kind: 'sea.holding' });
  run(60); assert.match(text(), /pounces/);
  assert.equal(text().includes('Sail note'), false);
  hint.keep(0);
  hint.away(false);
  assert.equal(hint.current, 'none', 'her line is gone at the swap back');
  run(60); assert.equal(text().includes('Sail note'), false, 'no stale Sail note dumped');
});

test('away: a Sail hint already up clears at the swap, and Sail hints resume after swapping back', async () => {
  const { hint, run, text } = await make();
  run();
  assert.equal(hint.current, 'pull', 'the leak\'s trigger: Sails shaking is up');
  hint.away(true, own);
  assert.equal(hint.current, 'none', 'cleared at the swap');
  run(); assert.equal(hint.current, 'none');
  hint.away(false);
  run(); assert.ok(hint.current !== 'none', `Sail hints resume: ${hint.current}`);
});
