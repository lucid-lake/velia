// The glider's entry is a cut under the veil (engine/activitySwitch.js, engine/activities.js veiled): once the boat is off the screen
// after a Glider pick, no frame shows her camera or the sail HUD (the cockpit, the coach dial) before the glider's own view is drawn.
//   desktop, the first visit's start (Off Fannette): Glider picked on the first card and Launch at once, the glider's chunk held 1.5 s
//            (a cold fetch): the card goes, the veil covers the boat, the glider's first frame comes before the veil lifts
//   iPad, Zephyr Cove: the same with taps and the chunk as it comes; as the veil lifts the first card is gone, never seen again
//   desktop, Zephyr Cove, in play: Tessie, then Glider (the cut through the boat waits under the veil), T back to Sail (the boat's
//            view under a lifted veil), then Glider from the top bar's activity menu (a click on the control, a click on its row)
//   desktop, a start on another level picked in flight (Off Fannette to Zephyr Cove, the menu card's Start row): the page reloads with
//            the glider carried (main.js reloadForPick); from the new page's first frame, the loading card and the veil cover the boat
// Each case steps the page one frame of 1/30 s at a time (the test clock) and reads what that frame and the display frames since show.
// Run by `npm run test:pages:v2 -- gliderVeil` (LAKESHORE_BASE set), or node v2/tests/pages/gliderVeil.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0';
const HOLD_MS = 1500;   // the glider's chunk held this long: a first fetch on a real network
// what one frame shows: the boat's camera (the eye within 60 m of her, under 30 m up), the sail HUD, and whether the scene and the HUD
// are covered (the card up, or the veil and a fading card at 90 % or more as drawn: their computed opacity, never the veil's target,
// which is set as it starts to fall). The HUD is two layers: under the card (the cockpit, the coach dial: the card and the raised veil
// cover them) and over it (the keys panel and its buttons: only the raised veil covers them)
const INSTALL = () => { window.__gliderVeilSnap = () => {
  const V = window.__velia, g = V.played.get('glider')?.stats?.() ?? null, e = V.camera.eye, b = V.boat.state;
  const shown = (q) => { const el = document.querySelector(q); if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && el.getBoundingClientRect().width > 0; };
  const L = document.getElementById('lk-load'), st = L?.dataset.state, veil = document.querySelector('body > div[data-veil="page"]');
  const cardUp = (st === 'home' || st === 'menu' || st === 'company') && !L.hasAttribute('data-off');
  const cardOp = st === 'home' || st === 'menu' || st === 'company' || st === 'out' ? +getComputedStyle(L).opacity : 0;
  const vOp = veil ? +getComputedStyle(veil).opacity : 0, over = +(veil?.style.zIndex || 9) > 12;
  const boatCam = Math.hypot(e[0] - b.x, e[2] - b.z) < 60 && e[1] < 30;
  const keysOver = shown('.lk-help:not([hidden])') || shown('button.lk-help-tab');
  return { as: V.played.as, boatCam, hud: shown('.lk-cp') || shown('.lk-cv'), keys: keysOver,
    scene: cardUp || 1 - (1 - vOp) * (1 - cardOp) >= 0.9, hudCov: cardUp || 1 - (1 - (over ? vOp : 0)) * (1 - cardOp) >= 0.9,
    keysCov: over && vOp >= 0.9,
    drawn: !!(g?.active && g.craft && g.state !== 'launch') && !boatCam, vOp: +vOp.toFixed(2), card: +cardOp.toFixed(2) };
};
// every display frame's snap while on: the CSS fades (the veil, the card) run on the wall clock between the test clock's frames, so
// a layer shown before the veil is dark is seen on the display frames in between; on from a page's first frame when the page before
// it was recording (a reload)
const rows = window.__gliderVeilRows = { on: (() => { try { return sessionStorage.getItem('gliderVeilRows') === '1'; } catch { return false; } })(), list: [] };
const tick = () => { if (rows.on) try { rows.list.push(window.__gliderVeilSnap()); } catch { /* the page not up yet */ } requestAnimationFrame(tick); };
requestAnimationFrame(tick);
};
const SNAP = () => window.__gliderVeilSnap();
// frames from a pick (go()) until the glider's view is drawn: the boat counts as seen on a frame showing her camera or the sail HUD
// uncovered; once she was off the screen (covered, or another camera), every such frame is a leak. Each test-clock frame's snap and
// the display frames' since (the pick's own included) are read in order. reload: the pick reloads the page; read from the new page's
// first frame once it is booted
async function frames(t, what, go, { max = 900, reload = null } = {}) {
  let gone = false, leak = 0, first = null, n = 0, s = null, shown = 0, row = null;
  // the frame before the pick first: whether the boat is already off the screen never waits on a display frame landing before it
  await t.eval(() => {
    const r = window.__gliderVeilRows; r.list.length = 0; r.list.push(window.__gliderVeilSnap()); r.on = true;
    try { sessionStorage.setItem('gliderVeilRows', '1'); } catch { /* no session storage: the reload's case fails on its first frames */ }
  }, null, `${what}: rows on`);
  await go();
  try {
    await reload?.();
    for (; n < max; n++) {
      await t.sailFor(1 / 30);
      const all = await t.eval(() => [...window.__gliderVeilRows.list.splice(0), window.__gliderVeilSnap()], null, `${what}: frame ${n}`);
      for (s of all) {
        if (s.drawn) break;
        shown++;
        const seen = (s.boatCam && !s.scene) || (s.hud && !s.hudCov) || (s.keys && !s.keysCov);
        if (!seen) gone = true; else if (gone) { leak++; first ??= n; row ??= s; }
      }
      if (s?.drawn) break;
    }
  } finally { await t.eval(() => { window.__gliderVeilRows.on = false; sessionStorage.removeItem('gliderVeilRows'); }, null, `${what}: rows off`); }
  return { leak, first, row, n, shown, drawn: !!s?.drawn, veilAtFirst: s?.vOp };
}
// frames from the glider's first until the veil is up: how many show the first card again
async function cardBack(t, what, max = 300) {
  let n = 0;
  for (let i = 0; i < max; i++) { await t.sailFor(1 / 30); const s = await t.eval(SNAP, null, `${what}: lift ${i}`); if (s.card > 0.05) n++; if (s.vOp < 0.05) break; }
  return n;
}
const lifted = (t, what) => t.until(() => { const v = document.querySelector('body > div[data-veil="page"]'); return !!v && +getComputedStyle(v).opacity < 0.05; }, null, { what: `${what}: the veil lifted`, within: 5, alsoWall: true });
// the glider's chunk held HOLD_MS (only its first request: a later pick finds it made)
const holdChunk = (page) => page.route(/gliderPlay[^/]*\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, HOLD_MS)); await r.continue(); }, { times: 1 });

async function cardCase({ label, birth, ipad, hold }) {
  const t = await h.boot({ viewport: ipad ? [1180, 820] : [1280, 720], query: `${Q}&birth=${birth}`, person: true, init: [[INSTALL]],
    context: ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {},
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' && !!document.querySelector('#lk-load .lk-ledger [data-vb=glider]') });
  const press = (sel) => (ipad ? t.page.tap(sel) : t.page.click(sel));
  if (hold) await holdChunk(t.page);
  await press('#lk-load .lk-ledger [data-vb=glider]');
  const f = await frames(t, label, () => press('#lk-load .lk-links .lk-go'));
  check(f.drawn, `${label}: the glider's view drawn after ${f.n} frames`);
  const at = f.first != null ? `, first at frame ${f.first}: ${JSON.stringify(f.row)}` : '';
  check(f.leak === 0, `${label}: no frame of the boat or the sail HUD between the card and the glider (${f.leak} of ${f.shown}${at})`);
  check(f.veilAtFirst >= 0.9, `${label}: the veil still down on the glider's first frame (${f.veilAtFirst})`);
  const again = await cardBack(t, label);
  check(again === 0, `${label}: the first card never shows again as the veil lifts (${again} frames)`);
  await lifted(t, label);
  check(t.errors.length === 0, `${label}: no page errors (${t.errors[0] ?? 'none'})`);
  await t.close();
}

try {
  await cardCase({ label: 'desktop, Off Fannette, first card', birth: 'fannette', ipad: false, hold: true });
  await cardCase({ label: 'iPad, Zephyr Cove, first card', birth: 'zephyr-cove', ipad: true, hold: false });
  {
    const label = 'desktop, Zephyr Cove, in play';
    const t = await h.boot({ viewport: [1280, 720], query: `${Q}&birth=zephyr-cove`, person: true, init: [[INSTALL]], ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
    await t.page.click('#lk-load .lk-links .lk-go');
    await t.until(() => document.getElementById('lk-load')?.dataset.state === 'gone', null, { what: 'sailing', within: 10, alsoWall: true });
    await t.eval(() => { window.__velia.activities.enter('tessie'); }, null, 'Tessie picked');
    await t.until(() => window.__velia.played.as === 'tessie' && !!window.__velia.played.get('tessie')?.active, null, { what: 'Tessie played', within: 20, timeout: 120000 });
    await t.sailFor(3);
    await holdChunk(t.page);
    let f = await frames(t, 'Tessie to Glider', () => t.eval(() => { window.__velia.activities.enter('glider'); }, null, 'Glider picked as Tessie'));
    check(f.drawn && f.leak === 0, `Tessie to Glider: the glider drawn, no frame of the boat in between (${f.leak}${f.first != null ? `, first at frame ${f.first}` : ''})`);
    await lifted(t, 'Tessie to Glider');
    await t.sailFor(2);
    await t.page.keyboard.press('KeyT');
    // the glider's last view held under the veil, then the boat's under it lifting
    await t.until(() => { const s = window.__gliderVeilSnap(); return s.as === 'boat' && s.boatCam && s.vOp < 0.05; }, null, { what: 'T: the boat\'s view under a lifted veil', within: 5, alsoWall: true });
    const back = await t.eval(SNAP, null, 'back on the boat');
    check(back.boatCam && back.hud, `Glider to Sail: the boat's view and the sail HUD back under a lifted veil (${JSON.stringify(back)})`);
    await t.sailFor(2);
    // the top bar's activity control: a click opens its menu, a click on the Glider row picks it
    await t.page.click('.lk-view:not(.off) .xt[data-x=act]');
    const row = '.lk-timepick[aria-label=Activity] button[data-id=glider]';
    await t.until((q) => !!document.querySelector(q)?.checkVisibility(), row, { what: 'the activity menu open', within: 3, alsoWall: true });
    f = await frames(t, 'Sail to Glider', () => t.page.click(row));
    check(f.drawn && f.leak === 0, `Sail to Glider from the top bar: the glider drawn, no frame of the boat once the veil covered her (${f.leak})`);
    await lifted(t, 'Sail to Glider');
    check(t.errors.length === 0, `${label}: no page errors (${t.errors[0] ?? 'none'})`);
    await t.close();
  }
  {
    const label = 'desktop, Off Fannette to Zephyr Cove in flight';
    // the settings written once: the reload keeps the pick it saved (the harness's own settings script runs on every load)
    const once = (v) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify(v)); } catch { /* blocked */ } };
    const t = await h.boot({ viewport: [1280, 720], query: `${Q}&birth=fannette`, person: true, settings: null,
      init: [[once, { ...SEEN, mapHintSeen: true, sailHereSeen: true }], [INSTALL]],
      ready: () => document.getElementById('lk-load')?.dataset.state === 'home' && !!window.__velia.m4?.ui?.services?.get('liveChart')?.shown });
    await t.page.click('#lk-load .lk-links .lk-go');
    await t.until(() => document.getElementById('lk-load')?.dataset.state === 'gone', null, { what: 'sailing', within: 10, alsoWall: true });
    await t.eval(() => { window.__velia.activities.enter('glider'); }, null, 'Glider picked');
    await t.until(() => { const G = window.__velia.played.get('glider'); if (G?.stats?.()?.state === 'stand') G.runNow(); return G?.stats?.()?.state === 'aloft'; }, null, { what: 'aloft', within: 60, timeout: 180000, step: 0.25 });
    await t.page.keyboard.press('Escape');
    await t.until(() => document.getElementById('lk-load')?.dataset.state === 'menu' && !window.__velia.m4.ui.services.get('liveChart').state.gliding, null, { what: 'the menu', within: 15 });
    await t.page.click('#lk-load .lk-ledger [data-lr=place]');
    await t.page.click('#lk-cond [data-pc="start:zephyr-cove"]');
    await t.until(() => window.__velia.m4.ui.services.get('liveChart').state.card?.action === 'Launch here', null, { what: 'Zephyr Cove\'s card', within: 10 });
    let navs = 0;
    t.page.on('framenavigated', (fr) => { if (fr === t.page.mainFrame()) navs++; });
    const f = await frames(t, label, () => t.page.click('.lk-livechart .lkc-card .go'), { reload: async () => {
      for (let i = 0; i < 100 && !navs; i++) { try { await t.wait(100); } catch { /* the page went */ } }   // the veil falls on the test clock, then the reload
      await t.booted(`${label}: the reload`, () => window.__velia?.birthplaces?.current === 'zephyr-cove');
    } });
    check(navs > 0 && f.drawn, `${label}: the page reloaded and the glider's view drawn (${navs} navigations, ${f.n} frames)`);
    const at = f.first != null ? `, first at frame ${f.first}: ${JSON.stringify(f.row)}` : '';
    check(f.leak === 0, `${label}: no frame of the boat or the sail HUD on the new page before the glider (${f.leak} of ${f.shown}${at})`);
    await lifted(t, label);
    check(t.errors.length === 0, `${label}: no page errors (${t.errors[0] ?? 'none'})`);
    await t.close();
  }
} catch (e) { check(false, `${e?.stack ?? e}`); }
await h.done();
