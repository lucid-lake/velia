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

test('far away a pixel takes the snow\'s share of its ground: past a 30 m footprint the cover converges to the mean over the gullies, the noise and the slope\'s rise', () => {
  let worst = 0, where = '';
  for (const dir of ['north', 'east', 'south']) for (const s1 of [0.1, 0.2, 0.3, 0.4]) for (let e = 2700; e <= 3300; e += 50) for (const fp of [30, 60, 120]) {
    const n = face(dir, s1), rise = fp * Math.hypot(n[0], n[2]) / n[1];
    let m = 0, N = 0;   // the mean of the fine rule over the footprint: the gully (cavity), the 30 m and 4 m noise, the ground's rise across it
    for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) for (let c = 0; c < 5; c++) for (let d = 0; d < 7; d++) {
      m += snowCover({ elev: e + (d / 6 - 0.5) * rise, n, cavity: a / 4 - 1, noise: [0, b / 4 - 1, c / 2 - 1] }, july); N++;
    }
    m /= N;
    for (const cav of [-1, 0, 1]) {
      const v = snowCover({ elev: e, n, cavity: cav, noise: [0, cav, -cav], fp }, july);
      if (Math.abs(v - m) > worst) { worst = Math.abs(v - m); where = `${dir} ${s1} ${e} m, ${fp} m footprint: ${v.toFixed(2)} against ${m.toFixed(2)}`; }
    }
  }
  assert.ok(worst < 0.1, `the far cover within 0.1 of the mean (worst ${where})`);
});

test('no hairline: a sub-pixel gully at a 30 m footprint reads as its ridge does (no 1 px white streak); near, the gully still holds it lower', () => {
  let far = 0, close = 0;
  for (let e = 2750; e <= 3300; e += 10) for (const dir of ['north', 'east']) {
    far = Math.max(far, Math.abs(at(e, dir, 0.2, july, { cavity: -1, fp: 30 }) - at(e, dir, 0.2, july, { cavity: 1, fp: 30 })));
    close = Math.max(close, at(e, dir, 0.2, july, { cavity: -1, fp: 2 }) - at(e, dir, 0.2, july, { cavity: 1, fp: 2 }));
  }
  assert.ok(far < 0.02, `the gully against its ridge at 30 m: ${far.toFixed(3)}`);
  assert.ok(close > 0.5, `at 2 m the gully keeps its own snow: ${close.toFixed(2)}`);
  assert.equal(at(2740, 'north', 0.2, july, { cavity: -1, noise: [-1, -1, -1], fp: 200 }), 0, 'never under the floor, however far');
});
