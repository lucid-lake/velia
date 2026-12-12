// fix/first-load: the GPU's death on iOS (InvalidStateError from createCommandEncoder, no device.lost) is recognised,
// and the tab recovers at most twice: a new device, then WebGL2, then never again (no reload loop).
// v1 only (/classic/): trimmed to its representative check(s).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextRecovery, backendWanted, resumeWanted, markBootLoss, bootLossRecent, clearBootLoss, BOOT_LOSS_DAYS } from '../src/ui/gpuRecover.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('a tab recovers twice at most: a new device, then WebGL2, then no more reloads', () => {
  const s = mem();
  assert.equal(backendWanted(s), 'gpu');
  assert.deepEqual(nextRecovery(s, 'a', 1000), { action: 'reload', n: 1 });
  assert.equal(backendWanted(s), 'gpu');
  assert.ok(resumeWanted(s, 2000)); assert.ok(!resumeWanted(s, 2000));   // once: the reloaded page skips the card
  assert.deepEqual(nextRecovery(s, 'b', 5000), { action: 'webgl', n: 2 });
  assert.equal(backendWanted(s), 'gl');
  assert.equal(nextRecovery(s, 'c', 9000).action, 'none');
  assert.equal(nextRecovery(s, 'd', 9500).action, 'none');
});

test('a GPU lost before the first frame is kept for the device for BOOT_LOSS_DAYS, then forgotten', () => {
  const s = mem(), day = 86400e3;
  assert.equal(bootLossRecent(s, 1000), false);
  markBootLoss(s, 'lut', 1000);
  assert.equal(bootLossRecent(s, 1000 + day), true);
  assert.equal(bootLossRecent(s, 1000 + BOOT_LOSS_DAYS * day), false);
  markBootLoss(s, 'warm', 2000); clearBootLoss(s);
  assert.equal(bootLossRecent(s, 2000 + day), false, 'cleared (?sky=full)');
  assert.equal(bootLossRecent({ getItem: () => { throw new Error('blocked'); } }), false, 'no storage: no quirk');
  assert.equal(bootLossRecent({ getItem: () => '{oops' }), false);
});
