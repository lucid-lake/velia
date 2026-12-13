// A start picked while you fly the glider (v2/living/gliderPlayer.js fromStart, ui/chart/chartLenses.js LENSES.glider, chartActions.js
// launchHere, mapScreen.js), on the real v2 page at Emerald Bay, 1280 × 720, mouse. For each craft (hang glider, paraglider, sailplane),
// picked on the menu card's crafts strip:
//   row       the menu card's Start row: its plate's pin opens the start's card on the chart, "Launch here" (the glider's mark beside
//             the pin, no water line); its press closes the menu, and under one veil the boat is at that start and the craft picked
//             flies from a fresh launch of that start's own
//   apart     the two starts' launches (Off Fannette's, the narrows') more than 1 km apart, in each craft
//   pin       the same from the chart's own pin (a click on it, its card's Launch here)
//   back      T's way back: the boat at the last start picked, the menu's chart Sail's again with its own verb (Start here)
//   far       a start on another level (Zephyr Cove) from the Start row: the page reloads into it and the glider flies from its own
//             launch there, with no Sail line on the way in (the helm line)
// Run by `npm run test:pages:v2 -- gliderStarts` (LAKESHORE_BASE set), or node v2/tests/pages/gliderStarts.page.mjs --base http://127.0.0.1:<port>
// [--shots <dir>] [--scale 2]: stills of the Start plate, the card and each arrival (the evidence's)
import { harness, SEEN } from './lib/harness.mjs';

const argv = process.argv.slice(2);
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : process.env.LAKESHORE_SHOTS ?? null;
const SCALE = argv.includes('--scale') ? +argv[argv.indexOf('--scale') + 1] : 1;
const h = await harness();
const { check } = h;
// the settings written once: the far start's reload keeps the pick it saved (the harness's own settings script runs on every load)
const once = (s) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } };
const t = await h.boot({ person: true, context: { deviceScaleFactor: SCALE }, settings: null, init: [[once, { ...SEEN, mapHintSeen: true, sailHereSeen: true }]],
  query: 'mode=sail&hour=14&seed=1&attract=0&chartground=webp&birth=fannette&mute=1&chatter=0',
  ready: () => window.__veliaLoading?.state === 'home' && window.__velia.m4?.ui?.services?.get('liveChart')?.shown, warm: 1.5 });
const { page, errors } = t;
const lc = (f, a) => page.evaluate(f, a);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}${SCALE !== 1 ? `@${SCALE}x` : ''}.png` }); };
const card = () => lc(() => window.__velia.m4.ui.services.get('liveChart').state.card);
const openMenu = async (what) => {
  await page.keyboard.press('Escape');
  await t.until(() => window.__veliaLoading?.state === 'menu' && !!window.__velia.m4.ui.services.get('liveChart').shown, null, { what, within: 15 });
  await t.until(() => !window.__velia.m4.ui.services.get('liveChart').state.gliding, null, { what: `${what}: still`, within: 15 }); await t.wait(300);
};
const glider = () => lc(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); const b = window.__velia.boat.state;
  return { as: window.__velia.played.as, g: g ? { craftId: g.craftId, state: g.state, tFlight: g.tFlight, launch: g.launch } : null, boat: { x: b.x, z: b.z },
    current: window.__velia.birthplaces.current }; });
const startOf = (id) => lc((id) => window.__velia.m4.ui.services.get('birthplace').list().find((r) => r.id === id), id);
const aloftAt = (what, id, craft) => t.until(({ id, craft }) => {
  const g = window.__velia.played.get?.('glider')?.stats?.(), r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === id), b = window.__velia.boat.state;
  return window.__veliaLoading?.state === 'gone' && window.__velia.played.as === 'glider' && window.__velia.birthplaces.current === id && Math.hypot(b.x - r.x, b.z - r.z) < 150
    && g?.craftId === craft && (g.state === 'stand' && window.__velia.played.get('glider').runNow(), g.state === 'aloft') && g.tFlight < 6;   // a ramp: its run started
}, { id, craft }, { what, within: 30, timeout: 120000, step: 0.25 });
// the craft picked on the menu card's strip (the next launch flies it)
const pickCraft = async (craft) => { const b = page.locator(`#lk-load .lk-craft[data-craft=${craft}]`); if (await b.count()) await b.first().click(); };

// ---- Sail, then the glider from the top bar's pick ----
await page.click('#lk-load .lk-links .lk-go');
await t.until(() => window.__veliaLoading?.state === 'gone' && window.__velia.m4.ui.services.get('played')?.as === 'boat', null, { what: 'sail: under way', within: 60, timeout: 120000 });
await lc(() => window.__velia.activities.pick('glider'));
await t.until(() => { const G = window.__velia.played.get?.('glider'); if (G?.stats?.()?.state === 'stand') G.runNow(); return G?.stats?.()?.state === 'aloft' && window.__velia.played.as === 'glider'; }, null,
  { what: 'glider: aloft', within: 60, timeout: 180000, step: 0.25 });

let at = 'fannette', n = 0;
const launched = {};   // craft → start → the launch's pose
for (const craft of ['hang', 'para', 'sailplane']) {
  for (const via of ['row', 'pin']) {
    const to = at === 'fannette' ? 'narrows' : 'fannette', r = await startOf(to);
    await openMenu(`${craft} ${via}: the menu`);
    await pickCraft(craft);
    if (via === 'row') {
      await page.click('#lk-load .lk-ledger [data-lr=place]');
      await page.locator(`#lk-cond [data-pc="start:${to}"]`).waitFor({ state: 'visible', timeout: 10000 });
      if (!n && SHOTS) { await t.wait(500); await shot('1-start-plate'); }
      await page.click(`#lk-cond [data-pc="start:${to}"]`);
    } else {
      await lc((r) => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: r.x, z: r.z }, mpp: 3, animate: false }), r);
      await t.wait(300);
      const p = await lc((r) => window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z), r);
      await page.mouse.click(p.x, p.y);
    }
    await t.until((name) => window.__velia.m4.ui.services.get('liveChart').state.card?.name === name, r.name, { what: `${craft} ${via}: the start's card`, within: 10 });
    await t.wait(300);
    const c = await card();
    check(c?.action === 'Launch here', `${craft} ${via}: ${r.name}'s card reads "Launch here" (${c?.action})`);
    { const look = await lc(() => { const el = document.querySelector('.lk-livechart .lkc-card');
        return { line: el?.querySelector('.w')?.textContent ?? null, glider: !!el?.querySelector('.lg svg.cg'), sloop: !!el?.querySelector('.lg svg.sg') }; });
      check(look.line === '' && look.glider && !look.sloop, `${craft} ${via}: the card shows the glider's mark and no water line (${JSON.stringify(look)})`); }
    if (!n) await shot('2-launch-here-card');
    await page.click('.lk-livechart .lkc-card .go');
    const ok = !!await h.maybe(aloftAt(`${craft} ${via}: aloft at ${to}`, to, craft), `${craft} ${via}: aloft at ${to}`);
    const s = await glider();
    check(ok, `${craft} ${via}: the menu closed, the boat at ${r.name} and the ${craft} aloft from a fresh launch there (${JSON.stringify(s)})`);
    if (s.g?.launch) (launched[craft] ??= {})[to] = s.g.launch.at;
    if (ok && (craft === 'hang' || (craft === 'sailplane' && via === 'pin'))) { await t.wait(1500); await shot(`3-arrive-${craft}-${to}`); }
    at = to; n++;
  }
}

for (const craft of ['hang', 'para', 'sailplane']) {
  const a = launched[craft]?.fannette, b = launched[craft]?.narrows, d = a && b ? Math.hypot(a.x - b.x, a.z - b.z) : null;
  check(d > 1000, `apart: the ${craft}'s launches from Off Fannette and the narrows ${d == null ? '(missing)' : `${Math.round(d)} m`} apart (over 1 km)`);
}

// ---- back to the boat: at the last start picked; Sail's chart and verb again ----
await page.keyboard.press('KeyT');
check(!!await h.maybe(t.until(() => window.__velia.played.as === 'boat', null, { what: 'back: the boat', within: 15 }), 'back: the boat'), 'back: T brings the boat back');
{ const s = await glider(), r = await startOf(at);
  check(s.current === at && Math.hypot(s.boat.x - r.x, s.boat.z - r.z) < 600, `back: the boat at ${r.name}, the start last picked (${JSON.stringify(s.boat)})`); }
await openMenu('back: the menu');
{ const other = await startOf(at === 'fannette' ? 'narrows' : 'fannette');
  await lc((id) => window.__velia.m4.ui.services.get('liveChart').focus(id), other.id);
  await t.until(() => !!window.__velia.m4.ui.services.get('liveChart').state.card, null, { what: 'back: a start\'s card', within: 10 });
  const c = await card();
  check(c?.action === 'Start here', `back: Sail's start card unchanged, "Start here" (${c?.action})`);
  await lc(() => window.__velia.m4.ui.services.get('liveChart').select(null)); }
await lc(() => window.__velia.m4.ui.services.get('menu').close());
await t.until(() => window.__veliaLoading?.state === 'gone', null, { what: 'back: the menu shut', within: 10 });

// ---- another level: Zephyr Cove from the Start row reloads into it, the glider flying there ----
await lc(() => window.__velia.activities.pick('glider'));
if (await h.maybe(t.until(() => { const G = window.__velia.played.get?.('glider'); if (G?.stats?.()?.state === 'stand') G.runNow(); return G?.stats?.()?.state === 'aloft'; }, null, { what: 'far: aloft', within: 60, timeout: 180000, step: 0.25 }), 'far: aloft')) {
  await openMenu('far: the menu');
  await page.click('#lk-load .lk-ledger [data-lr=place]');
  await page.click('#lk-cond [data-pc="start:zephyr-cove"]');
  await t.until(() => window.__velia.m4.ui.services.get('liveChart').state.card?.action === 'Launch here', null, { what: 'far: Zephyr Cove\'s card', within: 10 });
  let navs = 0; page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs++; });
  await page.click('.lk-livechart .lkc-card .go');
  for (let i = 0; i < 100 && !navs; i++) { try { await t.wait(100); } catch { /* the page went */ } }   // the veil falls on the test clock, then the reload
  check(navs > 0, 'far: the page reloads into Zephyr Cove\'s level');
  await t.booted('far: the reload', () => !!window.__velia?.m4?.ui && window.__velia.birthplaces?.current === 'zephyr-cove');
  // until aloft, every step: the line on the skipper's row (Sail's helm line must not greet a flyer on the way in)
  const said = new Set();
  const ok = !!await h.maybe(t.until(() => {
    for (const r of document.querySelectorAll('.lk-hint .row.in')) (window.__said ??= new Set()).add(r.textContent);
    return window.__velia.played?.as === 'glider' && window.__velia.played.get?.('glider')?.stats?.()?.state === 'aloft' && window.__veliaLoading?.state === 'gone';
  }, null, { what: 'far: the glider at Zephyr Cove', within: 60, timeout: 240000, step: 0.25 }), 'far: the glider at Zephyr Cove');
  for (const l of await lc(() => [...(window.__said ?? [])])) said.add(l);
  const s = await glider().catch(() => null), z = await startOf('zephyr-cove'), L = s?.g?.launch;
  check(ok && L && Math.hypot(L.at.x - z.x, L.at.z - z.z) < 3500, `far: the glider flies from Zephyr Cove's own launch after the reload (${JSON.stringify(s)})`);
  check(![...said].some((l) => /Halcyon/.test(l)), `far: no Sail line on the way in (${JSON.stringify([...said])})`);
  if (ok) { await t.wait(1500); await shot('4-arrive-zephyr-cove'); }
}
check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await h.done();
