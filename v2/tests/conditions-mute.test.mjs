// Conditions' mute is saved (Setup's sound rows are gone, so the sheet's switch is the only one): toggling it writes the store's
// `sound`, a reload starts muted, one more tap undoes it; and an old stored `music: false` or `effects: false` (a v1 or retired Setup choice)
// cannot silence v2, because v2 reads both as on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettings } from '../../src/ui/settings.js';
import { v2Settings } from '../ui/retiredSettings.js';
import { saveMute } from '../ui/settingsStore.js';
import { createMusic } from '../audio/music.js';

const KEY = 'lakeshore.settings.v1';
const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const music = (settings) => createMusic({ audio: { ready: new Promise(() => {}), start() {} }, settings, base: '/audio/', stream: false, pickStore: null });

test('the sheet\'s mute saves: a reload starts muted, a second tap unmutes and saves it', () => {
  const st = memStore();
  let S = v2Settings(createSettings({ storage: st })), m = music(S);
  assert.equal(m.core.muted, false);
  assert.equal(saveMute(m.core.toggleMute(), S), true, 'the switch reaches muted');
  assert.equal(m.core.muted, true); assert.equal(JSON.parse(st.m.get(KEY)).sound, false, 'saved');
  S = v2Settings(createSettings({ storage: st })); m = music(S);
  assert.equal(m.core.muted, true, 'a reload starts muted');
  assert.equal(saveMute(m.core.toggleMute(), S), false);
  assert.equal(m.core.muted, false); assert.equal(JSON.parse(st.m.get(KEY)).sound, true, 'unmuted and saved');
});

test('a stored music off or effects off cannot silence v2', () => {
  const st = memStore({ [KEY]: JSON.stringify({ _v: 2, music: false, effects: false, sound: true }) });
  const raw = createSettings({ storage: st }), S = v2Settings(raw);
  assert.deepEqual([raw.get('music'), raw.get('effects')], [false, false], 'v1 still reads them');
  assert.deepEqual([S.get('music'), S.get('effects'), S.get('sound')], [true, true, true], 'v2 reads them on');
  assert.equal(music(S).core.muted, false);
});
