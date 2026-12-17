// The air scenes' frames (v2/living/airScene.js, ?airscene=): once a scene flies and its load has settled, no frame of its scripted
// path takes over 100 ms (the air budget's hard line: LLD "no frame over 100 ms after the veil lifts"). Each frame is one step of the
// test clock (1/30 s), timed in the page from the step's start until its GPU work is done; the median and the 95th percentile are
// logged for the record (tools/air-budget.mjs measures the real cadence on the build).
// Run by `npm run test:pages:v2 -- airFrames` (LAKESHORE_BASE set), or node v2/tests/pages/airFrames.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';
import { AIR_SCENES, airQuery } from '../../living/airScene.js';
import { frameReport } from '../../../tools/lib/airBudget.mjs';

const h = await harness();
const { check } = h;
const FRAMES = 90, LIMIT_MS = 100;
// a player whose last pick was a course: a scene still flies its own free air at its own hour (a course's steady air has no thermal
// cumulus, and its hour relights the ground)
const LAST_PICK = { ...SEEN, gliderCourse: 'narrows' };

try {
  for (const id of Object.keys(AIR_SCENES)) {
    const t = await h.boot({ viewport: [1280, 720], query: `${airQuery(id)}&attract=0&mute=1`, settings: LAST_PICK,
      ready: () => {   // the first card's go, then the scene flying
        const L = document.getElementById('lk-load');
        if (L?.dataset.state === 'home') L.querySelector('.lk-links .lk-go')?.click();
        return !!window.__velia.air?.()?.flying;
      } });
    await t.sailFor(3);   // the veil up, the start's streams in
    const ms = await t.eval(async (n) => {
      const out = [];
      for (let i = 0; i < n; i++) { const a = performance.now(); await window.__velia.advance(1 / 30); out.push(performance.now() - a); }
      return out;
    }, FRAMES, `${id}: ${FRAMES} frames`, { ms: 180000 });
    const r = frameReport(ms), air = await t.eval(() => window.__velia.air(), null, `${id}: the path`);
    console.log(`${id}: ${r.n} frames, median ${r.median} ms, p95 ${r.p95} ms, over 33 ms ${r.over33}, max ${r.max} ms (the path at ${air.t.toFixed(1)} s)`);
    check(air.flying && air.t > 2, `${id}: the glider flies the scene's path (${air.t.toFixed(1)} s along it)`);
    const g = await t.eval(() => { const s = window.__velia.played.get('glider').stats(); return { course: s.course?.id ?? null, hour: s.hour }; }, null, `${id}: the flight`);
    check(g.course === null && Math.abs(g.hour - AIR_SCENES[id].hour) < 0.1, `${id}: a free flight at the scene's hour after a course pick (course ${g.course}, hour ${g.hour})`);
    h.ceiling(r.max, LIMIT_MS, `${id}: the slowest frame after loading`);
    check(t.errors.length === 0, `${id}: no page errors (${t.errors[0] ?? 'none'})`);
    await t.close();
  }
} catch (e) { check(false, `${e?.stack ?? e}`); }
await h.done();
