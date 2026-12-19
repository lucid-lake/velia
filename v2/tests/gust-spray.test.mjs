import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpraySim, FEEL_SPRAY } from '../sim/spray.js';
import { HullFloat } from '../../src/sim/boat/float.js';
import { createGust } from '../sim/gust.js';

function burst({ gust = 1, bow = 1, heel = 0.43, u = 3.5, height = 0.05, closing = 0.35, chop = false } = {}) {
  const spray = createSpraySim();
  Object.assign(spray.gain, { gust, bow });
  const s = { x: 0, z: 0, u, sog: 3.5, heel, heading: 0 };
  for (let i = 0; i < 60; i++) spray.update(s, { pitch: chop ? -i / 60 : 0, bowRel: height, bowRelVel: closing });
  return spray;
}

test('a gust needs way on, heel, a wet bow and rising water, and respects spray quality', () => {
  for (const opts of [{ gust: 0 }, { bow: 0 }, { u: 0 }, { u: -2 }, { heel: 0 }, { heel: 1 }, { height: -0.1 }, { closing: 0 }]) {
    assert.equal(burst(opts).fed.bow, 0, JSON.stringify(opts));
  }
  assert.equal(burst({ bow: 0.5 }).fed.bow, FEEL_SPRAY.bowRate / 2);
  assert.equal(burst({ chop: true }).fed.bow, FEEL_SPRAY.bowRate);
  const partial = burst({ u: 2.5, heel: 0.35 }).fed.bow;
  assert.ok(partial > 0 && partial < FEEL_SPRAY.bowRate);
});

test('gust spray crosses with the tack and leaves the droplet budget unchanged', () => {
  for (const sign of [-1, 1]) {
    const { fed, core, alive } = burst({ heel: sign * 0.43 });
    assert.equal(fed.bow, FEEL_SPRAY.bowRate);
    assert.ok(alive > 0);
    for (let i = 0; i < core.count; i++) if (core.alpha[i]) assert.ok(core.pos[i * 3] * sign < 0);
  }
});

test('a measured gust drives a short burst through the float probes then decays', () => {
  const gust = createGust(), spray = createSpraySim();
  const s = { x: 0, z: 0, u: 3.4, heel: 0.43, heading: 0, trueWind: { speed: 5, angle: 1 } };
  const hull = new HullFloat({ surface: { heightAt: (x, z, t) => 0.08 * Math.sin(0.7 * z + 4 * t) } });
  let peak = 0;
  for (let i = 0; i < 40 * 60; i++) {
    const t = i / 60;
    s.trueWind.speed = 5 + 1.4 * Math.max(0, Math.min(1, t - 30));
    spray.gain.gust = gust.last.spray;
    spray.update(s, hull.update(s, t, 1 / 60));
    gust.update(1 / 60, s);
    if (t === 30) assert.equal(spray.fed.bow, 0);
    if (t === 34) peak = spray.fed.bow;
  }
  assert.ok(peak > 0 && spray.fed.bow - peak < peak);
});
