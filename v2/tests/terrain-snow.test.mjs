// The summer snow rule (v2/terrain/snow.js): early July at Tahoe, snow only in patches above about 2,750 m, held by
// north faces and gullies; bare granite, forest and brush below; none on cliffs. June's line (?day=normal) a bit lower.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snowCover, SNOW } from '../terrain/snow.js';
import { pickDay } from '../../src/sim/day.js';

const waters = JSON.parse(readFileSync(new URL('../../src/waters/tahoe-emerald.json', import.meta.url)));
const july = pickDay(waters, 'highlight').season, june = pickDay(waters, 'normal').season;
const face = (dir, slope1) => { const ny = 1 - slope1, h = Math.sqrt(1 - ny * ny); return dir === 'north' ? [0, ny, -h] : dir === 'south' ? [0, ny, h] : [h, ny, 0]; };
const at = (elev, dir, slope1, season = july, extra = {}) => snowCover({ elev, n: face(dir, slope1), ...extra }, season);

test('July: the day is the highlight, its line 3,000 m, the floor 2,750 m', () => {
  assert.equal(july.snowLine, 3000);
  assert.equal(july.snowLine - SNOW.aspectM, 2750);
});

test('July: no snow below 2,750 m on any face, in any gully, at any noise', () => {
  for (const dir of ['north', 'south', 'east']) for (const s of [0, 0.1, 0.2, 0.3]) for (const nz of [-1, 0, 1])
    assert.equal(at(2740, dir, s, july, { cavity: -1, noise: [nz, nz, nz] }), 0, `${dir} ${s} ${nz}`);
  // the mid slopes (2,000–2,600 m) the far view shows: bare
  for (let e = 1900; e <= 2700; e += 100) assert.equal(at(e, 'north', 0.2, july, { cavity: -1, noise: [-1, -1, 0] }), 0, `${e} m`);
});

test('July: a north face holds snow from 2,750 m, full by 2,900 m; a south face only from 3,100 m', () => {
  assert.ok(at(2800, 'north', 0.2) > 0 && at(2800, 'north', 0.2) < 1);
  assert.ok(at(2900, 'north', 0.2) > 0.99);
  assert.equal(at(2900, 'south', 0.2), 0);
  assert.equal(at(3050, 'south', 0.2), 0);
  assert.ok(at(3200, 'south', 0.2) > 0.5);   // Freel's crest (3,317 m) keeps its summit patches on every side
  assert.ok(at(2950, 'north', 0.2) > 0.99);  // Mt Tallac's north face (2,955 m)
});

test('gullies hold it lower than ridges at the same height', () => {
  assert.ok(at(2980, 'east', 0.2, july, { cavity: -1 }) > at(2980, 'east', 0.2, july, { cavity: 1 }));
});

test('cliffs shed it', () => {
  assert.equal(at(3300, 'north', 0.55), 0);
  assert.ok(at(3300, 'north', 0.25) > 0.9);
});

test('mid-June (?day=normal): the same rule, a lower line (floor 2,600 m)', () => {
  assert.equal(june.snowLine - SNOW.aspectM, 2600);
  assert.equal(at(2590, 'north', 0.2, june, { cavity: -1, noise: [-1, -1, 0] }), 0);
  assert.ok(at(2800, 'north', 0.2, june) > at(2800, 'north', 0.2, july));
});
