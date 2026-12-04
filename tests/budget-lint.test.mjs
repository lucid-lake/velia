// A new test may not assert a wall-clock budget without the strict switch (tests/helpers/budget.mjs, LAKESHORE_STRICT=1).
// A line that reads the clock (performance.now, Date.now, hrtime) and asserts in the same statement fails here: time it,
// then call budget(value, limit, what). A file that times with bestOf must import budget(). A count of work (box tests,
// steps) is asserted with assert, always, no switch.
// The page files (*.page.mjs) are scanned too: there check() is the assert, and budget() reports unless the page suite runs --strict.
// A page file may not swallow a wait (waitForFunction(...).catch(() => {}): the run goes on blind and the real fault shows later,
// elsewhere) nor pass a frame time to check() (a wall-clock ms on a loaded machine): use the harness (v2/tests/pages/lib/harness.mjs:
// until, maybe, budget, ceiling) and work counts. The files not yet moved onto the harness are listed in NOT_MOVED.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// file → why a clock-reading assert is fine there
const ALLOW = {
  'v2/tests/pipelines.test.mjs': 'a lower bound on a delay: load only makes it longer',
  'tests/helmStepClock.test.mjs': 'drives the clock itself',
  'tests/pages/menu.page.mjs': 'a lower bound on a delay: load only makes it longer',
};
// a line that reads the clock without asserting a budget: a page file's until() polls until its own time-out
const ALLOW_LINE = [/^\s*(const|async function) until\b/];
// page files that still wait on the wall clock: each moves onto the harness with the next branch that touches it, and leaves
// this list in the same commit (v2/notes/page-harness.md); a new page file starts on the harness
const NOT_MOVED = new Set([
  'v2/tests/pages/autoTarget.page.mjs', 'v2/tests/pages/activityWheel.page.mjs', 'v2/tests/pages/beaconTarget.page.mjs', 'v2/tests/pages/calmHud.page.mjs',
  'v2/tests/pages/captain.page.mjs', 'v2/tests/pages/cruise.page.mjs', 'v2/tests/pages/cockpitDrawn.page.mjs', 'v2/tests/pages/diagQuality.page.mjs',
  'v2/tests/pages/firstHints.page.mjs', 'v2/tests/pages/focusStack.page.mjs', 'v2/tests/pages/foldTab.page.mjs', 'v2/tests/pages/iosAudio.page.mjs',
  'v2/tests/pages/keyHelp.page.mjs', 'v2/tests/pages/keysHelp.page.mjs', 'v2/tests/pages/modeSwitch.page.mjs', 'v2/tests/pages/nightPages.page.mjs',
  'v2/tests/pages/menuCard.page.mjs', 'v2/tests/pages/perfHud.page.mjs', 'v2/tests/pages/logbook.page.mjs', 'v2/tests/pages/msaaLive.page.mjs',
  'v2/tests/pages/phoneScreen.page.mjs', 'v2/tests/pages/phoneControls.page.mjs', 'v2/tests/pages/phoneBuildFirst.page.mjs', 'v2/tests/pages/regattaPlaces.page.mjs',
  'v2/tests/pages/routeCold.page.mjs', 'v2/tests/pages/regatta.page.mjs', 'v2/tests/pages/setup.page.mjs', 'v2/tests/pages/regattaHub.page.mjs',
  'v2/tests/pages/southStart.page.mjs', 'v2/tests/pages/regionMove.page.mjs', 'v2/tests/pages/sailHere.page.mjs', 'v2/tests/pages/tessiePlay.page.mjs',
  'v2/tests/pages/tessie.page.mjs', 'v2/tests/pages/throttleWord.page.mjs', 'v2/tests/pages/tessieRpg.page.mjs', 'tests/pages/barWords.page.mjs',
  'tests/pages/edgePair.page.mjs',
]);
const SWALLOWED = /\bwaitForFunction\(.*\)\.catch\(\(\) => \{\}\)/;
const FRAME_FIELD = /\b(drawMs\w*|cpuMs|gpuMs|dtMs|frameMs|worstFrameMs)\b/;
// the page-file lines that break the two rules above (the message strings left out: a time may be printed)
function pageWaitFaults(text) {
  const bad = [];
  text.split('\n').forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return;
    if (SWALLOWED.test(l)) bad.push(`${i + 1}: a swallowed wait`);
    const code = l.replace(/`(?:[^`\\]|\\.)*`|'(?:[^'\\]|\\.)*'/g, '""');
    for (const m of code.matchAll(/\bcheck\(/g)) if (FRAME_FIELD.test(code.slice(m.index))) { bad.push(`${i + 1}: a frame time in check()`); break; }
  });
  return bad;
}
const list = (dirs, ext) => dirs.flatMap((d) => { let n = []; try { n = readdirSync(root + d).filter((x) => x.endsWith(ext)); } catch { /* no such folder */ } return n.map((x) => `${d}/${x}`); })
  .filter((rel) => !ALLOW[rel] && !rel.endsWith('budget-lint.test.mjs'));
const files = () => list(['tests', 'v2/tests', 'classic/tests'], '.test.mjs');
const pages = () => list(['tests/pages', 'v2/tests/pages'], '.page.mjs');

test('no test asserts a wall-clock budget without budget()', () => {
  const bad = [];
  for (const rel of [...files(), ...pages()]) {
    const asserts = rel.endsWith('.page.mjs') ? /\b(assert[\w.]*|check)\(/ : /\bassert[\w.]*\(/;
    readFileSync(root + rel, 'utf8').split('\n').forEach((l, i) => {
      if (/^\s*\/\//.test(l) || /\bbudget\(/.test(l) || ALLOW_LINE.some((re) => re.test(l))) return;
      if (asserts.test(l.replace(/\bbudget\([^;]*;?/, '')) && /(performance\.now|Date\.now|hrtime)\s*\(/.test(l)) bad.push(`${rel}:${i + 1}: ${l.trim().slice(0, 100)}`);
    });
  }
  assert.deepEqual(bad, [], 'time it, then budget(value, limit, what) from tests/helpers/budget.mjs');
});

test('a file that times with bestOf imports budget()', () => {
  const bad = files().filter((rel) => { const s = readFileSync(root + rel, 'utf8'); return /\b(bestOf|bestOfEach)\(/.test(s) && !/helpers\/budget\.mjs/.test(s); });
  assert.deepEqual(bad, []);
});

test('page files: no swallowed wait, no frame time in check() (the files not yet on the harness excepted)', () => {
  const bad = pages().filter((rel) => !NOT_MOVED.has(rel)).flatMap((rel) => pageWaitFaults(readFileSync(root + rel, 'utf8')).map((b) => `${rel}:${b}`));
  assert.deepEqual(bad, [], 'wait with until() (it throws, named) or maybe() (it logs a WARN); gate frame cost on work counts, budget() or ceiling()');
});

test('the page-file rule catches both faults and passes the harness forms', () => {
  assert.deepEqual(pageWaitFaults("await page.waitForFunction(() => x, null, { timeout: 5000 }).catch(() => {});"), ['1: a swallowed wait']);
  assert.deepEqual(pageWaitFaults('check(stats.drawMsP95 < 1.5, `cost: ${stats.drawMsP95} ms`);'), ['1: a frame time in check()']);
  assert.deepEqual(pageWaitFaults('h.budget(stats.drawMsP95, 1.5, `p95`); check(stats.draws > 10, `${stats.drawMsP95} ms`);'), []);
  assert.deepEqual(pageWaitFaults("await h.maybe(t.until(() => x, null, { what: 'x', within: 5 }), 'x');"), []);
});

test('NOT_MOVED names only files that still break a rule', () => {
  const clean = [...NOT_MOVED].filter((rel) => { try { return !pageWaitFaults(readFileSync(root + rel, 'utf8')).length; } catch { return true; } });
  assert.deepEqual(clean, [], 'these files are on the harness now (or gone): take them off NOT_MOVED');
});
