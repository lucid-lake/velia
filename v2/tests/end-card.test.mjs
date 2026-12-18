// K3 the end card's words (v2/ui/endCard.js): the line from the sim's event, the one tip (reef first; reefed on a reach: ease, don't
// luff, owner 2026-11-17), the session's line in the log, and the cause field Tessie's revenge reuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endCardModel, knockdownLine, knockdownTip, logLine, windWords } from '../ui/endCard.js';

test('the line: the gust, where it was, the sail and the sheets', () => {
  assert.equal(knockdownLine({ gustKn: 30.6, twsKn: 28, twaDeg: -85, reef: 0, boomDeg: 22, mainFill: 0.9 }), 'A 31 kn gust on the beam, full sail, sheets in');
  assert.equal(knockdownLine({ gustKn: 27, twaDeg: 40, reef: 1, boomDeg: 55, mainFill: 0.4 }), 'A 27 kn gust close-hauled, one reef in, sheets eased');
  assert.deepEqual([30, 60, 90, 130, 170].map(windWords), ['close-hauled', 'forward of the beam', 'on the beam', 'on the quarter', 'from astern']);
});

test('the tip: reef first; reefed on a reach, ease and don\'t luff; else ease in the gusts', () => {
  assert.equal(knockdownTip({ reef: 0, twaDeg: 90 }), 'Reef early, or ease the main in the gusts.');
  assert.equal(knockdownTip({ reef: 1, twaDeg: -95 }), 'On a reach, ease the sheets in a gust. Don\'t luff.');
  assert.equal(knockdownTip({ reef: 2, twaDeg: 40 }), 'Ease the main in the gusts, and reef early.');
});

test('the log line and the model; the cause picks the title (Tessie reuses the card)', () => {
  assert.equal(logLine({ seconds: 1020, metres: 4445, topMs: 4.01 }, 14.2), '14:12 · 17 min · 2.4 nm · top 7.8 kn');
  assert.equal(logLine({ seconds: 20, metres: 30, topMs: 1 }), 'under a minute · 0.0 nm · top 1.9 kn');
  const m = endCardModel({ event: { gustKn: 31, twaDeg: 90, reef: 0, boomDeg: 20, mainFill: 1 }, log: { seconds: 600, metres: 1852, topMs: 3 }, hour: 15.5 });
  assert.deepEqual(Object.keys(m).sort(), ['cause', 'kicker', 'line', 'log', 'tip', 'title']);
  assert.equal(m.title, 'Knocked down'); assert.equal(m.cause, 'knockdown'); assert.equal(m.log, '15:30 · 10 min · 1.0 nm · top 5.8 kn');
  const t = endCardModel({ cause: 'tessie', log: {} });
  assert.equal(t.title, 'Tessie said no.'); assert.equal(t.cause, 'tessie');
});

test('the glider\'s end card: calm titles by the ground alone (the beach Landed, a meadow Landed out, hard or clean), the place, one tip, no log or kicker, Launch as the go word', async () => {
  const { gliderEndModel } = await import('../ui/endCard.js');
  const m = endCardModel({ cause: 'glider', event: { kind: 'sand', grade: 'clean', place: 'Sand Harbor' } });
  assert.equal(m.title, 'Landed'); assert.equal(m.log, null); assert.equal(m.kicker, null); assert.equal(m.again, 'Launch');
  assert.equal(m.line, 'On the sand near Sand Harbor.');
  for (const grade of ['clean', 'runout', 'hard']) {
    assert.equal(gliderEndModel({ kind: 'meadow', grade }).title, 'Landed out', `a meadow, ${grade}: a field away from the beach`);
    assert.equal(gliderEndModel({ kind: 'sand', grade }).title, 'Landed', `the beach, ${grade}`);
  }
  assert.equal(gliderEndModel({ kind: 'water', grade: 'water' }).title, 'Down in the lake');
  assert.equal(gliderEndModel({ kind: 'trees', grade: 'settle' }).title, 'In the trees');
  for (const kind of ['sand', 'meadow', 'trees', 'town', 'rock', 'water']) for (const grade of ['clean', 'runout', 'hard', 'settle', 'water']) {
    const g = gliderEndModel({ kind, grade, place: 'Zephyr Cove' });
    assert.ok(!/\d/.test(`${g.title} ${g.line} ${g.tip}`), `no number on the card: ${g.title} / ${g.line} / ${g.tip}`);
  }
});

test('the glider\'s end card offers each craft not flown beside Launch (the crafts\' order, named by their word), none when it has none', async () => {
  const { gliderEndModel } = await import('../ui/endCard.js');
  const { CRAFTS } = await import('../ui/crafts.js');
  const m = endCardModel({ cause: 'glider', event: { kind: 'sand', grade: 'clean', others: CRAFTS.filter(([id]) => id !== 'hang') } });
  assert.deepEqual(m.others.map((o) => [o.id, o.word]), [['sailplane', 'Sailplane'], ['para', 'Paraglider']]);
  assert.equal(m.others[0].label, 'Launch the sailplane');
  assert.deepEqual(gliderEndModel({ kind: 'sand' }).others, []);
});

test('the glider\'s crash card: its word by the cause (never a game-over word), one line with the sim\'s numbers, one tip; Try again first, then Launch', async () => {
  const { crashEndModel, CRASH_WORDS } = await import('../ui/endCard.js');
  const m = (e) => endCardModel({ cause: 'glider', event: { grade: 'crash', ...e } });
  assert.deepEqual(Object.values(CRASH_WORDS), ['In the pines', 'Splashdown', 'Stalled', 'Hard landing', 'Sink behind the ridge']);
  const rows = [
    [{ cause: 'trees', speedMs: 17.8 }, 'In the pines', 'You clipped the crowns at 64 km/h.', /15 m over the crowns/],
    [{ cause: 'water', speedMs: 12 }, 'Splashdown', 'You met the water at 43 km/h.', /Skim at 4 m/],
    [{ cause: 'stall', stallH: 10.6 }, 'Stalled', 'The wing stalled 11 m up.', /keep your speed/],
    [{ cause: 'ground', vDown: 6.2 }, 'Hard landing', 'You came down at 6.2 m/s.', /Flare/],
    [{ cause: 'ground', vNormal: 7.04, slope: true }, 'Hard landing', 'You met the slope at 7.0 m/s.', /turn away from the slope/],
    [{ cause: 'ground', vNormal: 3.1, rock: true }, 'Hard landing', 'You met the rocks at 3.1 m/s.', /never on rock/],
    [{ cause: 'lee', leeH: 20.4, leeSink: 2.04 }, 'Sink behind the ridge', 'You crossed the ridge 20 m up into 2.0 m/s of sink.', /Cross a ridge high/],
  ];
  for (const [e, word, line, tip] of rows) {
    const g = m(e);
    assert.equal(g.title, word); assert.equal(g.word, word); assert.equal(g.line, line); assert.match(g.tip, tip);
    assert.equal(g.crash, true); assert.equal(g.again, 'Try again'); assert.deepEqual(g.others.map((o) => o.id), ['launch']); assert.equal(g.log, null);
    assert.ok(!/wasted|game over|dead|died/i.test(`${g.title} ${g.line} ${g.tip}`));
  }
  assert.equal(crashEndModel({ cause: 'water' }).title, 'Splashdown');
  assert.equal(m({ grade: 'clean', kind: 'sand' }).title, 'Landed', 'a calm end keeps its card');
});

test('a course\'s card names its medal and the best; one set of bests per course and craft (bestKey)', async () => {
  const { courseEndModel, bestKey } = await import('../ui/gliderGame.js');
  const { courseOf } = await import('../sim/flightCourses.js');
  const course = courseOf('narrows');
  const won = courseEndModel({ course, view: { ended: 'finish', medal: 'gold', result: 70 }, best: 70, fresh: true });
  assert.equal(won.line, 'Gold medal. New best.');
  const none = courseEndModel({ course, view: { ended: 'finish', medal: null, result: 99 }, best: 95 });
  assert.equal(none.line, 'No medal yet. Best 1:35.0.');
  assert.equal(bestKey('narrows', 'hang'), 'narrows:hang');
  assert.notEqual(bestKey('narrows', 'hang'), bestKey('narrows', 'para'));
});

test('each course\'s end card carries its own tip: Runway 18\'s speaks of the runway, never of Tea time\'s slope', async () => {
  const { courseEndModel } = await import('../ui/gliderGame.js');
  const { COURSES, courseOf } = await import('../sim/flightCourses.js');
  const tipOf = (id) => courseEndModel({ course: courseOf(id), view: { ended: 'finish', medal: null, result: 500 } }).tip;
  for (const c of COURSES) assert.ok(tipOf(c.id)?.length > 10, `${c.id}: a tip`);
  assert.equal(new Set(COURSES.map((c) => tipOf(c.id))).size, COURSES.length, 'no two courses share a tip');
  assert.match(tipOf('runway-18'), /runway/); assert.doesNotMatch(tipOf('runway-18'), /slope/);
  assert.match(tipOf('tea-time'), /slope/);
});
