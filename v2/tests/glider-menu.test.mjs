// The glider's picks on the menu card as the settings keep them (src/ui/settings.js; the card: v2/ui/chart/panelPlan.js, its page test
// v2/tests/pages/gliderMenu.page.mjs): a first visit flies The Narrows' ring run in the hang glider in Arcade; a returning player's last
// pick wins, Free flight ('') too; the course list's order puts The Narrows first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettings } from '../../src/ui/settings.js';
import { COURSES, courseOf } from '../sim/flightCourses.js';
import { CRAFTS, flightOf } from '../ui/crafts.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('a first visit: the hang glider, Arcade, The Narrows\' ring run over Emerald Bay\'s start', () => {
  const s = createSettings({ storage: memory() });
  assert.equal(s.get('glider'), 'hang');
  assert.equal(CRAFTS[0][0], 'hang', 'the hang glider leads the crafts');
  assert.equal(flightOf(s.get('proMode')), 'arcade');
  const c = courseOf(s.get('gliderCourse'));
  assert.equal(c?.id, 'narrows'); assert.equal(c.type, 'ring'); assert.equal(c.birth, 'fannette');
  assert.ok(c.crafts.includes('hang'), 'the first visit\'s craft flies it');
  assert.equal(COURSES[0].id, 'narrows', 'the first tile');
  assert.equal(s.chosen('gliderCourse'), false);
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
