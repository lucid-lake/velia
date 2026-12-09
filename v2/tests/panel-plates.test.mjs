// The panel's side plates' words and markup (v2/ui/chart/panelPlates.js): the boats' words keep Tessie out until her flag is on; Start
// is an engraved list of the starts (pin, name, shore); the conditions are the in-game sheet's three strips under their captions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plateHtml, boatsShown, KIND_OF, CAPTIONS, SHORES } from '../ui/chart/panelPlates.js';

const keys = (html) => [...html.matchAll(/data-pc="([^"]+)"/g)].map((m) => m[1]);

test('every ledger row opens a plate kind; one conditions row (owner, 2026-11-20)', () => {
  assert.deepEqual(KIND_OF, { place: 'start', cond: 'cond' });   // the vessel row has no plate (two buttons in the row)
  const h = plateHtml('start', { births: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', disabled: true }] });
  assert.match(h, /data-pc="start:b"[^>]* disabled/, 'a shallow pin is greyed while Tessie is picked');
  assert.doesNotMatch(h, /data-pc="start:a"[^>]* disabled/);
});

test('Boat: no plate any more (the row is two buttons); the boats’ words stay, Tessie only where she may be played', () => {
  assert.equal(plateHtml('boat', { tessie: true }), '');
  assert.deepEqual(boatsShown().map((b) => b.id), ['halcyon']);
  assert.deepEqual(boatsShown({ tessie: true }).map((b) => b.id), ['halcyon', 'tessie']);
});

test('Start: one row per start, its pin, its name as on the map, its shore; no Surprise me', () => {
  const h = plateHtml('start', { births: [{ id: 'fannette', name: 'Off Fannette', mark: 'Tessie', region: 'emerald-bay' },
    { id: 'harbour', name: 'Lakeside Marina', region: 'south-lake', harbour: true }, { id: 'sand-harbor', name: 'Sand Harbor', region: 'sand-harbor' }] });
  assert.deepEqual(keys(h), ['start:fannette', 'start:harbour', 'start:sand-harbor']);
  assert.match(h, /role="radiogroup" data-own-keys="arrows" aria-label="Where she starts"/);
  assert.equal((h.match(/class="st"/g) ?? []).length, 3);
  assert.equal((h.match(/<svg class="pn"[^>]*aria-hidden="true"/g) ?? []).length, 3, 'each row wears the chart\'s start pin');
  assert.match(h, /Off Fannette <svg class="tg"[^>]*aria-label="Tessie's water"/, 'Tessie\'s tiny mark beside the name');
  assert.equal((h.match(/class="tg"/g) ?? []).length, 1); assert.doesNotMatch(h, />Tessie</, 'the mark, not the word');
  assert.match(h, /<i class="rg">Emerald Bay<\/i>/); assert.match(h, /<i class="rg">East shore<\/i>/);
  assert.equal(SHORES['zephyr-cove'], 'East shore');
  assert.doesNotMatch(h, /Surprise/);
});

test('conditions: a caption over each strip, each strip one radio group under the same name', () => {
  const h = plateHtml('cond', { times: [{ id: 'dawn', name: 'Dawn' }], weather: [{ id: 'fair', name: 'Fair' }], levels: [{ name: 'Light', range: '4–7 kn' }] });
  for (const [k, label] of [['time', 'Time of day'], ['weather', 'Weather'], ['wind', 'Wind']]) {
    assert.equal(CAPTIONS[k], label);
    assert.match(h, new RegExp(`<h3><span>${label}</span></h3>`));
    assert.match(h, new RegExp(`role="radiogroup" data-own-keys="arrows" aria-label="${label}"`));
  }
  assert.deepEqual(keys(h), ['time:dawn', 'weather:fair', 'wind:1']);
});

test('names are escaped', () => {
  assert.doesNotMatch(plateHtml('start', { births: [{ id: 'x', name: '<b>' }] }), /<b>/);
});
