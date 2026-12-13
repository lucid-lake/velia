// The panel's side plates' words and markup (v2/ui/chart/panelPlates.js): Start is an engraved list of the starts (pin, name, shore);
// the conditions are the in-game sheet's three strips under their captions; the glider's courses a list with their medals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plateHtml, KIND_OF, CAPTIONS, SHORES, COURSE_KINDS } from '../ui/chart/panelPlates.js';

const keys = (html) => [...html.matchAll(/data-pc="([^"]+)"/g)].map((m) => m[1]);

test('every ledger row opens a plate kind; one conditions row (owner, 2026-11-20)', () => {
  assert.deepEqual(KIND_OF, { place: 'start', cond: 'cond', course: 'course' });   // the vessel row has no plate (two buttons in the row)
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

test('the glider\'s courses: Free flight, then each course, its ring, its name, its kind and its medal in each flight (Arcade, Sim); one radio group', () => {
  const h = plateHtml('course', { courses: [{ id: '', name: 'Free flight', kind: COURSE_KINDS.free, medals: null },
    { id: 'narrows', name: 'The Narrows', kind: COURSE_KINDS.ring, medals: ['gold', null] }, { id: 'tea-time', name: 'Tea time', kind: 'Hang glider, Paraglider', medals: [null, 'bronze'] }] });
  assert.deepEqual(keys(h), ['course:', 'course:narrows', 'course:tea-time']);
  assert.match(h, new RegExp(`<h3 class="ch"><span>${CAPTIONS.course}</span><span class="fh" data-fm="arcade">Arcade</span><span class="fh" data-fm="pro">Sim</span></h3>`), 'the flights\' words head their columns');
  assert.match(h, /role="radiogroup" data-own-keys="arrows" aria-label="Course"/);
  assert.match(h, /data-pc="course:narrows"[^>]*aria-description="Arcade: gold medal, Sim: no medal"><i class="md" aria-hidden/);
  assert.match(h, /data-pc="course:narrows".*?<i class="mw" data-fm="arcade" data-medal="gold" aria-hidden="true"><\/i><i class="mw" data-fm="pro" aria-hidden="true"><\/i><\/button>/, 'gold won in Arcade, none yet in Sim');
  assert.match(h, /data-pc="course:tea-time".*?<i class="mw" data-fm="arcade" aria-hidden="true"><\/i><i class="mw" data-fm="pro" data-medal="bronze" aria-hidden="true"><\/i>/, 'bronze won in Sim');
  assert.match(h, /data-pc="course:"[^>]*><i class="md" data-free.*?<i class="mw" data-fm="arcade" data-none/, 'free flight: a dashed ring, no medals');
  assert.match(h, /<i class="rg">Ring run<\/i>/);
  assert.match(h, /<i class="rg">Hang glider, Paraglider<\/i>/);
});

test('names are escaped', () => {
  assert.doesNotMatch(plateHtml('start', { births: [{ id: 'x', name: '<b>' }] }), /<b>/);
});
