// The glider's picks on the menu card as the settings keep them (src/ui/settings.js; the card: v2/ui/chart/panelPlan.js, its page test
// v2/tests/pages/gliderMenu.page.mjs): a first visit flies the sailplane in free flight; a returning player's last pick
// wins, Free flight ('') too; the course list's order puts The Narrows first; the bests kept per flight before the one flight are
// dropped once on load.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettings } from '../../src/ui/settings.js';
import { COURSES, courseOf, flightSelection, coursesFor, nextCourse } from '../sim/flightCourses.js';
import { CRAFTS } from '../ui/crafts.js';
import { bestKey } from '../ui/gliderGame.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('first launch keeps the sailplane in free flight instead of forcing a course aircraft', () => {
  const storage = memory(), s = createSettings({ storage });
  assert.equal(s.get('glider'), 'sailplane');
  assert.ok(CRAFTS.some(([id]) => id === s.get('glider')));
  assert.equal(s.get('gliderCourse'), '');
  assert.equal(s.chosen('gliderCourse'), false);
  assert.equal(COURSES[0].id, 'narrows');
  s.set('glider', 'hang');
  assert.equal(createSettings({ storage }).get('glider'), 'hang');
});

test('a course saved without an aircraft resolves before launch and browsing preserves the save', () => {
  const storage = memory();
  storage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, gliderCourse: 'narrows' }));
  const s = createSettings({ storage }), course = courseOf(s.get('gliderCourse'));
  assert.deepEqual(flightSelection(s), { craft: 'hang', course });
  assert.equal(s.chosen('glider'), false);
});

test('a returning player\'s last pick wins: a course, Free flight, and the craft, across a reload', () => {
  const storage = memory();
  const a = createSettings({ storage });
  a.set('gliderCourse', 'tea-time'); a.set('glider', 'para');
  const b = createSettings({ storage });
  assert.equal(b.get('gliderCourse'), 'tea-time'); assert.equal(b.get('glider'), 'para');
  b.set('gliderCourse', '');
  const c = createSettings({ storage });
  assert.equal(c.get('gliderCourse'), '', 'Free flight kept, not the first visit\'s course');
  assert.equal(courseOf(c.get('gliderCourse')), null);
});

test('a fresh set of bests: the per-flight bests (course:craft:arcade, course:craft:pro) are dropped once on load and the store written without them', () => {
  const store = memory();
  store.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, glider: 'para', gliderBests: { 'narrows:hang:arcade': 51.2, 'narrows:hang:pro': 88, 'tea-time:para': 700 } }));
  const s = createSettings({ storage: store });
  assert.deepEqual(s.get('gliderBests'), { 'tea-time:para': 700 }, 'only course:craft bests kept');
  assert.deepEqual(JSON.parse(store.getItem('lakeshore.settings.v1')).gliderBests, { 'tea-time:para': 700 }, 'the store written without them');
  assert.equal(s.get('glider'), 'para', 'the rest kept');
  s.set('gliderBests', { ...s.get('gliderBests'), [bestKey('narrows', 'hang')]: 70 });
  assert.deepEqual(createSettings({ storage: store }).get('gliderBests'), { 'tea-time:para': 700, 'narrows:hang': 70 }, 'a new best kept across a reload');
});

test('aircraft selection survives stale courses, reload and Next', () => {
  for (const craft of ['hang','para','sailplane']) {
    const storage = memory(), s = createSettings({ storage });
    s.set('glider', craft);
    for (const course of COURSES) {
      s.set('gliderCourse', course.id);
      const expected = course.crafts.includes(craft) ? course : null;
      assert.deepEqual(flightSelection(createSettings({ storage })), { craft, course: expected });
      assert.equal(coursesFor(craft).includes(course), !!expected);
    }
  }
  assert.equal(nextCourse('narrows', 'para').id, 'tea-time');
  assert.equal(nextCourse('narrows', 'hang').id, 'pine-skim');
  assert.equal(nextCourse('narrows', 'sailplane'), null);
});
