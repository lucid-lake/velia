// The air loading screen's picture (v2/ui/airLoading.js AIR_STILLS, airStill; v2/ui/airStillThumbs.js): one flight print a craft,
// each in the loading turn with its files and place, each with a small inlined copy that paints on the veil's first frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIR_STILLS, airStill } from '../ui/airLoading.js';
import { AIR_STILL_THUMBS } from '../ui/airStillThumbs.js';
import { LOAD_STILLS, PHONE_STILLS } from '../ui/loadStills.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ROWS = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')).stillRows;
const CRAFTS = ['hang', 'para', 'sailplane'];

test('a picture for each craft, each a glider print in the desktop loading turn with its three files', () => {
  assert.deepEqual(AIR_STILLS.map((a) => a.craft).sort(), CRAFTS);
  assert.equal(new Set(AIR_STILLS.map(a => a.id)).size, 3);
  for (const a of AIR_STILLS) {
    const row = ROWS.find((r) => r.id === a.id);
    assert.ok(row && row.theme === 'glider' && row.load !== false, `${a.id}: a glider row in the turn`);
    assert.ok(LOAD_STILLS.includes(a.id) && !PHONE_STILLS.includes(a.id), `${a.id}: desktop turn only`);
    for (const w of [960, 1280, 1920]) assert.ok(statSync(resolve(ROOT, `brand/stills/load-${a.id}-${w}.webp`)).size > 5000, `${a.id} ${w}`);
    assert.match(a.pos, /^\d+% \d+%$/, `${a.id}: a focal point`);
  }
});

test('airStill: the craft picked gets its own picture; no craft or an unknown one gets any of them', () => {
  for (const c of CRAFTS) for (const r of [0, 0.5, 0.999]) assert.equal(airStill(c, () => r).craft, c);
  assert.equal(airStill('sailplane').id, 'lightning');
  const seen = new Set();
  for (let k = 0; k < 30; k++) seen.add(airStill(null, () => k / 30).id);
  assert.deepEqual([...seen].sort(), [...new Set(AIR_STILLS.map((a) => a.id))].sort(), 'every picture comes up with no craft');
  assert.ok(AIR_STILLS.some((a) => a.id === airStill('kite', () => 0.2).id));
});

test('the inlined copies: a 64 x 36 webp for each picture, small enough to ride in the page', () => {
  assert.deepEqual(Object.keys(AIR_STILL_THUMBS).sort(), [...new Set(AIR_STILLS.map((a) => a.id))].sort());
  let total = 0;
  for (const [id, url] of Object.entries(AIR_STILL_THUMBS)) {
    const m = /^data:image\/webp;base64,(.+)$/.exec(url);
    assert.ok(m, `${id}: a webp data URL`);
    const b = Buffer.from(m[1], 'base64');
    assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    // VP8 (lossy): the frame's width and height at bytes 26-29 (14 bits each)
    assert.equal(b.toString('ascii', 12, 16), 'VP8 ', `${id}: lossy`);
    assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], [64, 36], `${id}: 64 x 36`);
    total += url.length;
  }
  assert.ok(total < 6000, `the inlined copies are ${total} B of text`);
});
