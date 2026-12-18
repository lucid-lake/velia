import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanopyRain } from '../sim/glider/canopyRain.js';

const level = [1,0,0,0, 0,1,0,0, 0,0,1,0];
const squall = { on: 1, rain: 1 };
const calm = { on: 0, rain: 0 };
function run(fps, speed = 25) {
  const film = createCanopyRain();
  const frame = (i, weather, craft = 'sailplane', cut = 0) => {
    const t = i / fps;
    return film.step({ x: 0, y: 410, z: -speed * t, craft, t }, level, weather, { vx: 4, vz: 0 }, cut);
  };
  for (let i = 0; i <= fps * 3; i++) frame(i, squall);
  return { film, frame };
}

test('apparent flow runs aft under a crosswind and film retention is frame rate independent', () => {
  const a = run(30), b = run(60);
  const { wet, side, aft } = a.film.out;
  assert.ok(wet > 0.7 && wet < 1 && Math.abs(side - 4) < 0.01 && Math.abs(aft - 25) < 0.01);
  assert.ok(Math.abs(wet - b.film.out.wet) < 1e-6);
  for (let i = 91; i <= 150; i++) a.frame(i, calm);
  assert.ok(a.film.out.wet > 0 && a.film.out.wet < wet);
  for (let i = 151; i <= 600; i++) a.frame(i, calm);
  assert.equal(a.film.out.wet, 0);
});

test('a frozen pose holds its film, leaving glass or cutting time clears it', () => {
  const { film, frame } = run(30);
  const before = { ...film.out };
  assert.deepEqual(frame(90, squall), before);
  assert.equal(frame(91, squall, 'sailplane', 1).wet, 0);
  for (const craft of ['hang', 'para']) assert.equal(run(30).frame(91, squall, craft).wet, 0);
  assert.equal(run(30).frame(91, null).wet, 0);
  assert.equal(run(30).film.clear().wet, 0);
});
