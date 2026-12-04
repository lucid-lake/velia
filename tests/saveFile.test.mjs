// src/ui/photo.js saveFile: the share sheet when the device can share the file, else a download link (the Photobook's wallpaper buttons, Cruise's Photo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveFile } from '../src/ui/photo.js';

const fakeDoc = () => { const log = []; return { log, doc: { body: { appendChild() {} }, createElement: () => { const a = { style: {}, click() { log.push([a.download, !!a.href]); }, remove() {} }; return a; } } }; };
const blob = new Blob(['x'], { type: 'image/jpeg' });

test('share: a device that can share the file gets the share sheet, not a download', async () => {
  const { doc, log } = fakeDoc(); const shared = [];
  const nav = { canShare: () => true, share: async (d) => { shared.push(d.files[0].name); } };
  assert.deepEqual(await saveFile(blob, 'a.jpg', { share: true, doc, nav }), { how: 'share' });
  assert.deepEqual(shared, ['a.jpg']); assert.equal(log.length, 0);
});
test('a dismissed share sheet counts as shared; a failed one falls back to the download', async () => {
  let { doc, log } = fakeDoc();
  assert.deepEqual(await saveFile(blob, 'a.jpg', { share: true, doc, nav: { canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } } }), { how: 'share' });
  assert.equal(log.length, 0);
  assert.deepEqual(await saveFile(blob, 'b.jpg', { share: true, doc, nav: { canShare: () => true, share: async () => { throw new Error('no'); } } }), { how: 'download' });
  assert.deepEqual(log, [['b.jpg', true]]);
});
test('no share asked, or no sheet for this file: a download named as given', async () => {
  const { doc, log } = fakeDoc();
  assert.equal((await saveFile(blob, 'c.jpg', { doc, nav: { canShare: () => true, share: async () => {} } })).how, 'download');
  assert.equal((await saveFile(blob, 'd.jpg', { share: true, doc, nav: { canShare: () => false, share: async () => {} } })).how, 'download');
  assert.deepEqual(log.map((l) => l[0]), ['c.jpg', 'd.jpg']);
});
