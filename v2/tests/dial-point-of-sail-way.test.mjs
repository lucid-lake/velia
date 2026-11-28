// The Coach's point of sail waits for way: tied up or under 0.5 kn the dial names none, and a boat creeping about the line does not
// flicker (it comes back at 0.6 kn). The words on the dial read the true wind angle as before once she moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { underWay, WAY } from '../../src/ui/pointOfSail.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';

const KN = 1852 / 3600;

test('underWay: off under 0.5 kn, back at 0.6 kn, no flicker between', () => {
  assert.equal(underWay(0.1, false), false);
  assert.equal(underWay(0.55, false), false, 'a blank dial waits for 0.6 kn');
  assert.equal(underWay(0.6, false), true);
  assert.equal(underWay(0.55, true), true, 'a shown word holds down to 0.5 kn');
  assert.equal(underWay(0.49, true), false);
  let on = false, flips = 0;
  for (let k = 0; k < 300; k++) { const n = underWay(0.5 + 0.04 * Math.sin(k), on); if (n !== on) flips++; on = n; }
  assert.ok(flips <= 1 && WAY.onKn > WAY.offKn, 'creeping about 0.5 kn changes the word at most once');
});

test('the Coach dial: no point of sail tied up at 0.1 kn, one at 3 kn, blank again under 0.5 kn', async () => {
  const dom = installDom();
  try {
    const { createCaptainView } = await import('../../src/ui/captainView.js');
    const S = { x: 0, z: 0, heading: 0, sog: 0.1 * KN, trueWind: { speed: 6, dir: 0 }, awa: 1.5, aws: 7, twa: 1.5, mainFill: 1, jibFill: 1, mainAngle: 0.5, jibAngle: 0.4 };
    const coach = { pro: () => false, race: () => false, cues: () => ({}) };
    const cv = createCaptainView({ storage: null, always: true, wedge: 'apparent', luffDeg: () => 25, coach, state: () => S });
    const word = () => cv.el.querySelector('.rw.c1').textContent.trim();
    const run = (kn) => { S.sog = kn * KN; cv.update(0.1); cv.update(0.1); return word(); };
    assert.equal(run(0.1), '', 'tied up: blank');
    assert.equal(run(0.55), '', 'under 0.6 kn from blank: still blank');
    assert.match(run(3), /\S/, 'under way: a point of sail');
    assert.match(run(0.55), /\S/, 'a little slower, the word holds');
    assert.equal(run(0.3), '', 'under 0.5 kn: blank again');
    // blank keeps the row's element (the harbour start's "no new on-screen element" counts the page's elements tied up and under way)
    const kids = () => cv.el.querySelectorAll('.rw.c1 *').length;
    const blank = kids(); run(3);
    assert.equal(kids(), blank, `the same elements blank and shown (${blank})`);
  } finally { dom.restore?.(); }
});
