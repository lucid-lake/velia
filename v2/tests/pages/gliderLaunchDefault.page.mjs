// The menu card's Glider with its defaults, as a player presses it on the real page (v2/ui/chart/panelPlan.js the card, living/gliderPlayer.js
// the entry): Glider, then the go button (Fly The Narrows), lands in air mode on The Narrows' course in the hang glider, never in sailing.
//   fresh      a first visit (no settings): the card's defaults, Off Fannette's level
//   returning  a Sail player's settings (the first-visit lines seen, Lakeside Marina their start): The Narrows' start is on another
//              level, so the go reloads into it with the glider carried
// The entry waits for the glider's pipelines and trees however long a cold load takes (the unit half: v2/tests/glider-player.test.mjs,
// "the menu's entry waits"); before, a menu entry waiting past 8 s was dropped and the player sailed.
// Run by `npm run test:pages:v2 -- gliderLaunchDefault` (LAKESHORE_BASE set), or node v2/tests/pages/gliderLaunchDefault.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const once = (v) => { try { if (v && !localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify(v)); } catch { /* blocked */ } };
const RETURNING = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, lastMode: 'sail', birthplace: 'harbour' };
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0';
const HOME = () => document.getElementById('lk-load')?.dataset.state === 'home';

for (const [who, settings] of [['fresh', null], ['returning', RETURNING]]) {
  try {
    const t = await h.boot({ viewport: [1440, 900], query: Q, person: true, settings: null, init: settings ? [[once, settings]] : [], ready: HOME });
    await t.pause(1200);
    await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
    const go = await t.eval(() => document.querySelector('#lk-load .lk-links .lk-go').textContent.trim(), null, 'the go word');
    check(/^Fly The Narrows$/i.test(go), `${who}: the go button reads ${go}`);
    await t.page.click('#lk-load .lk-links .lk-go');
    // a start on another level reloads the page first (the glider carried): the test clock and the wall clock both run until it flies
    let flew = null;
    for (let i = 0; i < 480 && !flew; i++) {
      try {
        flew = await t.page.evaluate(() => { const g = window.__velia?.played?.get?.('glider')?.stats?.(); return window.__velia?.played?.as === 'glider' && g?.active && g.course?.id ? { course: g.course.id, craft: g.craftId } : null; });
        if (!flew) await t.pause(250);
      } catch { await t.page.waitForTimeout(250); }
    }
    check(flew?.course === 'narrows' && flew.craft === 'hang', `${who}: Glider and the go button fly The Narrows in the hang glider, not the boat (${JSON.stringify(flew)})`);
    const as = await t.page.evaluate(() => window.__velia.played.as).catch(() => null);
    check(as === 'glider', `${who}: the player is the glider (${as})`);
    check(t.errors.length === 0, `${who}: no page errors (${t.errors[0] ?? 'none'})`);
    await t.close();
  } catch (e) {
    check(false, `${who}: the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
  }
}
await h.done();
