// The panel's side plates' words and markup (v2/ui/chart/panelPlates.js): Start is an engraved list of the starts (pin, name, shore);
// the conditions are the in-game sheet's three strips under their captions; the glider's courses are no plate but a list on the card itself
// (coursesHtml: the flight switch, then a tile per course with its medal and best, Free flight last).
import test from 'node:test';
import assert from 'node:assert/strict';
import { plateHtml, coursesHtml, KIND_OF, CAPTIONS, SHORES, COURSE_KINDS } from '../ui/chart/panelPlates.js';

const keys = (html) => [...html.matchAll(/data-pc="([^"]+)"/g)].map((m) => m[1]);

test('every ledger row opens a plate kind; one conditions row (owner, 2026-11-20)', () => {
  assert.deepEqual(KIND_OF, { place: 'start', cond: 'cond' });   // the vessel row has no plate (two buttons in the row); the courses are on the card
  const h = plateHtml('start', { births: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', disabled: true }] });
  assert.match(h, /data-pc="start:b"[^>]* disabled/, 'a shallow pin is greyed while Tessie is picked');
  assert.doesNotMatch(h, /data-pc="start:a"[^>]* disabled/);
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

test('the glider\'s courses: the flight switch (Arcade · Sim, one radio group) at the head, then a tile per course (its ring, name, kind and shore, best and medal in the flight lit), Free flight last; one radio group', () => {
  const rows = [{ id: 'narrows', name: 'The Narrows', line: `${COURSE_KINDS.ring} · Emerald Bay`, medal: 'gold', best: '1:12.4' },
    { id: 'tea-time', name: 'Tea time', line: 'Hang glider, Paraglider', medal: '', best: '', off: true },
    { id: 'free', name: 'Free flight', line: COURSE_KINDS.free, medal: null, best: '' }];
  const h = coursesHtml({ flight: 'pro', chosen: 'narrows', rows });
  assert.match(h, new RegExp(`^<div class="ct"><span class="cap">${CAPTIONS.courses}</span><div class="fms" role="radiogroup" data-own-keys="arrows" aria-label="Flight">`));
  assert.deepEqual([...h.matchAll(/data-fm="(\w+)" aria-checked="(\w+)" tabindex="(-?\d)">([^<]+)</g)].map((m) => m.slice(1)),
    [['arcade', 'false', '-1', 'Arcade'], ['pro', 'true', '0', 'Sim']], 'Sim lit, the tab stop; said Sim, not PRO');
  assert.match(h, /<div class="css" role="radiogroup" data-own-keys="arrows" aria-label="Course">/);
  assert.deepEqual([...h.matchAll(/data-cs="([\w-]+)" aria-checked="(\w+)" tabindex="(-?\d)"/g)].map((m) => m.slice(1)),
    [['narrows', 'true', '0'], ['tea-time', 'false', '-1'], ['free', 'false', '-1']], 'the courses in order, Free flight last; the chosen one lit and the tab stop');
  assert.match(h, /data-cs="narrows"[^>]*aria-label="The Narrows, Ring run · Emerald Bay" aria-description="Sim: gold medal, best 1:12.4">/);
  assert.match(h, /data-cs="narrows".*?<b>The Narrows<\/b><i>Ring run · Emerald Bay<\/i>.*?<span class="bt">1:12.4<\/span><i class="mw" data-medal="gold"><\/i>/, 'its kind and shore, its best and medal');
  assert.match(h, /data-cs="tea-time"[^>]* data-off [^>]*aria-description="Sim: no medal yet">.*?<i>Hang glider, Paraglider<\/i>.*?<span class="bt"><\/span><\/span><\/button>/, 'a craft it does not allow: the crafts it does, no medal yet (no disc)');
  assert.match(h, /data-cs="free"[^>]*aria-label="Free flight, Fly anywhere">(?!.*aria-description)<i class="md" data-free aria-hidden="true"><\/i>.*?<span class="rs" aria-hidden="true"><\/span><\/button>/, 'free flight: a dashed ring, no medal, no best');
  assert.doesNotMatch(coursesHtml({ rows: [{ id: 'x', name: '<b>', line: '', medal: '', best: '' }] }), /<b><b>/, 'names escaped');
});

test('names are escaped', () => {
  assert.doesNotMatch(plateHtml('start', { births: [{ id: 'x', name: '<b>' }] }), /<b>/);
});
