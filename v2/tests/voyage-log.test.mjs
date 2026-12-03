// The voyage log (v2/ui/voyageLog.js): each voyage written as it happens. Cast off where she makes way, the places she passes, the
// finds and the corners as remarks, a tack, the anchor; the wind and the course on each row; the line, the distance, the best speed;
// kept in the logbook's save, capped; a jump of the boat or another activity ends it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoyageLog, placeName, windOf, courseOf, capList, VOYAGE, compass8 } from '../ui/voyageLog.js';

const NAMES = [{ text: 'Fannette Island', x: 0, z: 0, cls: 'B' }, { text: 'Eagle Falls', x: -1000, z: 0, cls: 'B' }, { text: 'Emerald Bay', x: -300, z: 0, cls: 'A', kind: 'water' }];
const store = () => { let d = {}; return { data: (k) => d[k] ?? null, setData: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); }, get raw() { return d; } }; };

test('a place as written: "off" a name on land, a water\'s own name inside it, the region past that', () => {
  assert.equal(placeName(100, 0, NAMES), 'off Fannette Island');
  assert.equal(placeName(0, 1200, NAMES), '1.2 km off Fannette Island');
  assert.equal(placeName(1000, -880, [{ text: 'The narrows', x: 1010, z: -900, cls: 'B', kind: 'water' }]), 'The narrows');
  assert.equal(placeName(1000, -1800, [{ text: 'The narrows', x: 1010, z: -900, cls: 'B', kind: 'water' }]), 'near The narrows');
  assert.equal(placeName(0, 9000, NAMES), 'Emerald Bay');
  assert.equal(placeName(0, 9000, []), 'open water');
  assert.equal(compass8(180), 'S'); assert.equal(compass8(225), 'SW');
  const s = { heading: Math.PI / 2, trueWind: { speed: 17 * 0.514444, angle: Math.PI / 2 } };   // heading east, the wind on the starboard beam: from the south
  assert.equal(windOf(s).from, 'S');
  assert.equal(Math.round(windOf(s).kn), 17);
  assert.equal(courseOf(s), 90);
});

test('a voyage, row by row: cast off, a place, a find, a tack, the anchor; the summary; saved and read back', () => {
  const st = store();
  const s = { x: 120, z: 0, heading: Math.PI / 2, sog: 0, trueWind: { speed: 6, angle: 0.8 } };
  let t = 0, hour = 15, on = true, anchored = false, paused = false;
  const finds = [{ id: 'island', kind: 'place', name: 'the island', foundAt: null }, { id: 'tack', kind: 'moment', name: 'first tack', foundAt: null }];
  const corners = [{ id: 'bay', rows: [{ id: 'c1', name: 'the tea house', foundAt: null }] }];
  const log = createVoyageLog({ store: st, state: () => s, simT: () => t, hour: () => hour, date: () => '2026-07-04', active: () => on, paused: () => paused, names: NAMES, entries: () => finds, corners: () => corners, anchored: () => anchored });
  const run = (secs, f = () => {}) => { for (let i = 0; i < secs * 10; i++) { t += 0.1; hour += 0.1 / 3600; f(); s.x += Math.sin(s.heading) * s.sog * 0.1; s.z -= Math.cos(s.heading) * s.sog * 0.1; log.update(); } };
  run(2);
  assert.equal(log.list().length, 0, 'not under way: no voyage');
  s.sog = 3; run(1);
  let v = log.current;
  assert.ok(v && v.rows.length === 1 && v.rows[0].rm === 'Cast off.' && v.rows[0].place === 'off Fannette Island' && v.rows[0].course === null && v.rows[0].from, `cast off (${JSON.stringify(v?.rows)})`);
  s.heading = -Math.PI / 2; run(5);   // west, toward Eagle Falls
  run(320);   // ≈ 960 m west: past "off" into Eagle Falls' water
  v = log.current;
  assert.ok(v.rows.some((r) => /Eagle Falls$/.test(r.place) && r.rm === ''), `a place passed (${JSON.stringify(v.rows.map((r) => r.place))})`);
  finds[0].foundAt = '2026-07-04T15:10:00Z'; run(2);
  assert.ok(log.current.rows.some((r) => r.rm === 'Reached the island.'), 'a find: the remark');
  assert.deepEqual(log.current.finds, ['the island']);
  corners[0].rows[0].foundAt = '4 Jul'; run(2);
  assert.ok(log.current.rows.some((r) => r.rm === 'Found a corner: the tea house.'), 'a corner');
  s.trueWind.angle = -0.8; run(6);
  assert.ok(!log.current.rows.some((r) => r.rm === 'Tacked.'), 'no tack written before the logbook has her first');
  finds[1].foundAt = '2026-07-04T15:20:00Z'; run(2);
  assert.ok(log.current.rows.some((r) => r.rm === 'First tack.'), 'the first tack: the find\'s own row');
  t += 100; s.trueWind.angle = 0.8; run(6);
  assert.ok(log.current.rows.some((r) => r.rm === 'Tacked.'), 'a later tack, held 4 s');
  anchored = true; run(1);
  assert.equal(log.current.rows.at(-1).rm, 'Anchored.');
  v = log.current;
  assert.ok(v.dur > 300 && v.dist > 800 && v.best > 2.5 && v.track.length > 10, `the summary's numbers (${JSON.stringify({ dur: v.dur, dist: v.dist, best: v.best, n: v.track.length })})`);
  // a card over the lake: the voyage waits (no end however long), then goes on
  const before = log.current.rows.length;
  paused = true; run(40); paused = false; run(1);
  assert.ok(log.current && log.current.n === 1 && log.current.rows.length >= before, 'paused under a card: the same voyage goes on');
  // another activity takes over: the voyage ends, kept in the save; a new log reads it back
  on = false; run(25);
  assert.equal(log.current, null);
  const saved = st.raw[VOYAGE.key];
  assert.ok(saved?.v === 1 && saved.list.length === 1 && saved.list[0].n === 1, 'saved under the logbook\'s save, versioned');
  const again = createVoyageLog({ store: st, state: () => s, simT: () => t, active: () => false, names: NAMES });
  assert.equal(again.list()[0].rows[0].rm, 'Cast off.', 'read back on the next visit');
  log.dispose(); again.dispose();
});

test('a jump of the boat ends the voyage and begins the next; a short one with no rows is not kept; the list is capped', () => {
  const st = store(), s = { x: 0, z: 0, heading: 0, sog: 3, trueWind: { speed: 5, angle: 1 } };
  let t = 0;
  const log = createVoyageLog({ store: st, state: () => s, simT: () => t, hour: () => 12, active: () => true, names: NAMES });
  for (let i = 0; i < 900; i++) { t += 0.1; s.z -= 0.3; log.update(); }
  s.x = 5000; s.z = 5000; t += 0.1; log.update();
  const l = log.list();
  assert.equal(l.length, 2, 'the first kept, the second under way');
  assert.ok(l[1].live && l[1].n === 2 && l[1].rows[0].rm === 'Cast off.');
  const many = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, rows: Array.from({ length: 80 }, () => ({ rm: '' })), track: Array.from({ length: 600 }, (_, j) => [j, j]) }));
  const c = capList(many);
  assert.equal(c.length, VOYAGE.maxVoyages); assert.equal(c[0].n, 40 - VOYAGE.maxVoyages + 1, 'the newest kept');
  assert.ok(c.every((v) => v.rows.length <= VOYAGE.maxRows && v.track.length <= VOYAGE.maxTrack + 1), 'rows and line capped');
  log.dispose();
});
