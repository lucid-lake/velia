// The v2 golden set (v2/golden): frames.json and the reference files name the same frames. A frame with no reference is "pending"
// (captured, never a failure); a reference with no frame is an orphan the run never reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../golden/', import.meta.url));
const frames = JSON.parse(readFileSync(`${DIR}frames.json`, 'utf8')).frames;
const files = readdirSync(DIR).filter((f) => f !== 'frames.json');
const stems = (ext) => files.filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length));

test('every reference image and its sidecar belong to a frame in frames.json', () => {
  const named = new Set(frames.map((f) => f.name));
  assert.equal(named.size, frames.length, 'frame names are unique');
  assert.deepEqual(stems('.png').filter((n) => !named.has(n)), [], 'PNGs with no frame');
  assert.deepEqual(stems('.json').filter((n) => !named.has(n)), [], 'sidecars with no frame');
});

test('every frame has its reference, unless it is pending', () => {
  const have = new Set(stems('.png'));
  assert.deepEqual(frames.filter((f) => !f.pending && !have.has(f.name)).map((f) => f.name), [], 'frames with no PNG');
  assert.deepEqual(frames.filter((f) => f.pending && have.has(f.name)).map((f) => f.name), [], 'a reference makes a frame ordinary: drop "pending"');
});
