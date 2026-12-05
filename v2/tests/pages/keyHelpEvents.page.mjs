// The keys panel runs on events (v2/ui/keyHelp.js, src/ui/focusStack.js onChange), on the real v2 page and the test clock (lib/harness.mjs):
//   - the rows follow the focus stack with no frame in between: the Menu card opens on Esc and the rows are the card's at once, Esc again and the boat's
//   - H closes and opens the panel; the panel off (a finger-only profile): H is no global, the page's own listener sees it, not prevented
//   - the panel's own cost per frame (KeyHelp.frame with nothing new), open and closed, reported
// Run by `npm run test:pages:v2 -- keyHelpEvents`, or node v2/tests/pages/keyHelpEvents.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const QUERY = 'mode=sail&hour=15&seed=1&attract=0&arrival=0&kayaks=0&birth=fannette&noload=1&once=0';
const ctxOf = (t) => t.eval(() => { const K = window.__velia.m4.ui.keyHelp; return { ctx: K.context, open: K.isOpen, stack: window.__velia.focus.stack().join('>') }; }, null, 'the panel');
try {
  const t = await h.boot({ query: QUERY, ready: () => !!window.__velia.m4?.ui?.keyHelp, warm: 1 });
  await t.sailFor(0.5);
  let s = await ctxOf(t);
  h.check(s.open && s.ctx === 'boat', `in play: open, the boat's rows (${JSON.stringify(s)})`);

  // a card opens on Esc: the rows are the card's as soon as the key has settled (a few ms of wall time, no sim frame needed)
  await t.page.keyboard.press('Escape');
  await t.until(() => window.__velia.m4.ui.keyHelp.context === 'dialog', null, { what: 'the Menu card\'s rows', within: 1, alsoWall: true });
  s = await ctxOf(t);
  h.check(s.ctx === 'dialog' && /menu/.test(s.stack), `Esc: the Menu card is up and the rows are its (${s.stack})`);
  await t.page.keyboard.press('Escape');
  await t.until(() => window.__velia.m4.ui.keyHelp.context === 'boat', null, { what: 'the boat\'s rows again', within: 1, alsoWall: true });
  h.check(true, 'Esc again: the boat\'s rows again');

  // H toggles the panel
  await t.page.keyboard.press('KeyH'); await t.sailFor(0.2);
  s = await ctxOf(t); h.check(!s.open, 'H: the panel closes');
  await t.page.keyboard.press('KeyH'); await t.sailFor(0.2);
  s = await ctxOf(t); h.check(s.open, 'H: it opens again');

  // the cost of the panel's frame step with nothing new, open and closed
  for (const open of [true, false]) {
    const us = await t.eval((o) => {
      const K = window.__velia.m4.ui.keyHelp; o ? K.open() : K.close();
      for (let i = 0; i < 200; i++) K.frame();
      const N = 3000, t0 = performance.now(); for (let i = 0; i < N; i++) K.frame(); return (performance.now() - t0) / N * 1000;
    }, open, 'time the panel');
    console.log(`keyHelp.frame, panel ${open ? 'open' : 'closed'}: ${us.toFixed(2)} us per frame`);
    h.ceiling(us / 1000, 2, `the panel's frame step, ${open ? 'open' : 'closed'}`);
  }
  await t.close();

  // the panel off: a finger-only profile has none; H is the page's like any key
  const u = await h.boot({ query: `${QUERY}&profile=input:touch`, ready: () => !!window.__velia.m4?.ui, warm: 1 });
  await u.eval(() => { window.__hSeen = []; addEventListener('keydown', (e) => { if (e.code === 'KeyH') window.__hSeen.push({ prevented: e.defaultPrevented, layer: e.focusLayer }); }); }, null, 'listen');
  await u.page.keyboard.press('KeyH'); await u.sailFor(0.2);
  const seen = await u.eval(() => window.__hSeen, null, 'what the page saw');
  h.check(seen.length === 1 && !seen[0].prevented && seen[0].layer === 'base', `the panel off: H reaches the page's listener, not prevented, the base's (${JSON.stringify(seen)})`);
  h.check(await u.eval(() => !document.getElementById('lk-help'), null, 'no plate'), 'and there is no plate in the DOM');
  await u.close();
} finally { h.done(); }
