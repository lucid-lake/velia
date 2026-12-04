// The skipper's row (src/ui/controlsHint.js on v2's lean skipper): a note with onTap is its own tap target, run once; drop(kind) takes
// a line down. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { install } from '../../tests/helpers/dom-stub.mjs';
import { createLeanSkipper } from '../ui/leanSkipper.js';
import { createSkills } from '../../src/sail/skills.js';
import { createWords } from '../../src/ui/words.js';

test('the skipper\'s row: a note with onTap is its own tap target (data-tap, a button), one tap runs it once', async () => {
  install();
  const { createControlsHint } = await import('../../src/ui/controlsHint.js');
  const sk = createSkills({ storage: null }), lean = createLeanSkipper({ storage: null });
  const st = { x: 0, z: 1600, heading: 0, sog: 2.6, furl: 0, held: false, mainFill: 1, mainStall: 0, groove: 1, trueWind: { angle: Math.PI / 2, speed: 5 }, apparentWind: { angle: 1.2, speed: 6 } };
  const hint = createControlsHint({ state: () => st, skills: sk, words: createWords({ skills: sk }), once: false, storage: null, touch: () => true, modality: () => 'touch', phoneQuiet: lean });
  let taps = 0;
  hint.note('Mark set. Tap here to sail there.', '', null, { kind: 'mark.set', onTap: () => { taps++; } });
  for (let i = 0; i < 60; i++) { lean.update(1 / 30); hint.update(1 / 30); }
  const row = hint.el.querySelectorAll('.row')[0];
  assert.ok(row, 'the line is up');
  assert.equal(hint.current, 'note');
  assert.equal(row.dataset.tap, '', 'data-tap: the 44 px tap rule');
  assert.equal(row.getAttribute('role'), 'button');
  row.fire('click'); row.fire('click');
  assert.equal(taps, 1, 'one tap, once');
  assert.equal(hint.current, 'none', 'the line goes');
  // a plain note carries no tap; a refusal (a MUST) shows and drop() takes it down
  hint.note('No mooring ball near.', '', null, { kind: 'refuse.mark' });
  for (let i = 0; i < 60; i++) { lean.update(1 / 30); hint.update(1 / 30); }
  const plain = hint.el.querySelectorAll('.row').at(-1);
  assert.match(plain?.innerHTML ?? '', /No mooring ball near/);
  assert.equal(plain.dataset.tap, undefined);
  assert.equal(hint.drop('refuse.mark'), true, 'drop(kind) takes a line of that kind down');
  assert.equal(hint.current, 'none');
});
