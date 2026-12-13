// The Fireworks pick as a player makes it, on the real v2 page (v2/ui/topBar.js, v2/ui/chart/condChart.js sunDrag, v2/ui/dayClock.js):
//   the burst     the Conditions sheet's sun arc draws the show's burst at its hour; a click (a tap on a tablet) on the burst cuts the
//                 clock to 10 game s before the show, closes the sheet, and the show plays (its clock runs, shells in the air). It
//                 never lands on the Night mark beyond it
//   the label     "Fireworks 21:44" above the arc is the same pick
//   Night         keeps its own hour (22:30, full dark): a pick there lands after the show, so no show
// Run by `npm run test:pages:v2 -- fireworksPick`, or node v2/tests/pages/fireworksPick.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const QUERY = 'seed=1&attract=0&arrival=0&kayaks=0&birth=fannette&noload=1&once=0&chatter=0&music=0&fwsound=0';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const SHOW0 = 21 + 44 / 60, LEAD = 10 / 3600;
const PILL = '.lk-view:not(.off) .xt[data-x=cond]', SHEET = 'div[role=dialog].lk-cond';
const READ = () => {
  const V = window.__velia, c = V.clock, f = V.stats().fireworks ?? {};
  return { hour: c.hour, cuts: c.cuts, showT: f.showT ?? null, spawned: f.spawned ?? 0, open: !document.querySelector('div[role=dialog].lk-cond').hidden };
};

async function playerCase({ label, ipad }) {
  const t = await h.boot({ viewport: ipad ? [1180, 820] : [1280, 720], query: QUERY, person: true,
    context: ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {},
    ready: () => !!window.__velia.m4?.ui?.viewSwitch && !!document.querySelector('.lk-view:not(.off) .xt[data-x=cond]') });
  const press = (sel) => (ipad ? t.page.tap(sel) : t.page.click(sel));
  const at = async (x, y) => (ipad ? t.page.touchscreen.tap(x, y) : t.page.mouse.click(x, y));
  const openSheet = async () => {
    if (!(await t.eval(READ, null, `${label}: read`)).open) {
      // the bar fades when the player is idle (src/ui/calmHud.js): a mouse move, or a tap on the water, brings it back, as a player does
      if (ipad) await t.page.touchscreen.tap(590, 560); else { await t.page.mouse.move(600, 400); await t.page.mouse.move(620, 410); }
      const shown = (sel) => {
        const b = document.querySelector(sel);
        return !!b && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && +getComputedStyle(b.closest('.lk-view')).opacity > 0.9;
      };
      await t.until(shown, PILL, { what: `${label}: the bar back`, within: 3, alsoWall: true });
      await press(PILL);
    }
    const up = (sel) => !document.querySelector(sel).hidden && !!document.querySelector(`${sel} .arc .fwb`);
    await t.until(up, SHEET, { what: `${label}: the sheet open`, within: 3, alsoWall: true });
  };
  // the show after a pick: the cut lands 10 game s before it, the sheet closes, the show's clock runs and shells go up
  const showAfterPick = async (what, h0) => {
    await t.until((c) => window.__velia.clock.cuts > c, h0.cuts, { what: `${what}: the cut`, within: 5, alsoWall: true });
    const a = await t.eval(READ, null, `${what}: after the cut`);
    h.check(Math.abs(a.hour - (SHOW0 - LEAD)) < 0.004, `${what}: the clock lands 10 game s before the show (${a.hour.toFixed(4)} h, want ${(SHOW0 - LEAD).toFixed(4)})`);
    h.check(!a.open, `${what}: the sheet closes on the pick`);
    const plays = () => { const f = window.__velia.stats().fireworks ?? {}; return f.showT != null && f.showT > 2 && f.spawned > 0; };
    const b = await t.until(plays, null, { what: `${what}: the show plays`, within: 8, alsoWall: true })
      .then(() => true, (e) => { console.log(String(e.message).slice(0, 300)); return false; });
    const s = await t.eval(READ, null, `${what}: the show`);
    h.check(b, `${what}: the show plays (show clock ${s.showT}, ${s.spawned} shells)`);
  };

  await t.sailFor(2);
  // 1. the burst on the arc, clicked where it is drawn
  await openSheet();
  const box = await t.page.locator(`${SHEET} .arc .fwb`).boundingBox();
  const h0 = await t.eval(READ, null, `${label}: before`);
  await at(box.x + box.width / 2, box.y + box.height / 2);
  await showAfterPick(`${label}: a ${ipad ? 'tap' : 'click'} on the arc's fireworks burst`, h0);
  h.check(Math.abs((await t.eval(READ, null, `${label}: after`)).hour - 22.5) > 0.3, `${label}: the burst never lands on Night`);

  // 2. Night keeps its hour (after the show: no show), then 3. the label above the arc, after sailing on
  await t.sailFor(4);
  await openSheet();
  const h1 = await t.eval(READ, null, `${label}: before Night`);
  await press(`${SHEET} [data-t=night]`);
  await t.until((c) => window.__velia.clock.cuts > c, h1.cuts, { what: `${label}: Night's cut`, within: 5, alsoWall: true });
  await t.sailFor(1);
  const n = await t.eval(READ, null, `${label}: Night`);
  h.check(n.hour >= 22.5 && n.hour < 22.6 && n.showT == null, `${label}: Night lands at 22:30, past the show (${n.hour.toFixed(3)} h, show ${n.showT})`);
  await openSheet();
  const h2 = await t.eval(READ, null, `${label}: before the label`);
  await press(`${SHEET} .fw`);
  await showAfterPick(`${label}: the "Fireworks 21:44" label, the next evening`, h2);

  h.check(t.errors.length === 0, `${label}: no page errors (${t.errors[0] ?? 'none'})`);
  await t.close();
}

for (const c of [{ label: 'desktop', ipad: false }, { label: 'iPad', ipad: true }]) {
  try { await playerCase(c); } catch (e) { h.check(false, `${c.label}: the run: ${e?.stack ?? e}`); }
}
h.done();
