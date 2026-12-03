// The map screen (Phase 2b): the live chart (liveChart.js) is the page behind the card, at the voyage start and in the
// in-game menu: one screen. It mounts the chart in the shell (#lk-load), under the card, and follows the shell's state:
//   home      the entrance: every birthplace (the bay's five and Off Ski Run: chartModel.js frameBirthplaces) in what the panel leaves; a pin tapped is the pick (the voyage line names it,
//             the lit mode starts from the card's Sail from here); the chart is opaque on the shell
//   out       a mode was pressed: the map zooms into the chosen pin (0.9 s) as the shell fades and the lake shows through; with
//             reduced motion it is a cut (the chart's own glide)
//   menu      Esc, the bar's Menu or Chart, N: the same chart centred on the boat (the panel's width kept clear on the left, so the panel
//             never covers her), her track behind her; the ground is glass over the live lake on a desktop and a tablet (90 %, a 14 px
//             blur), opaque with the lake paused on a phone; a pin's one action is Sail from here (a move under the veil, then the menu closes)
//   gone      the chart stops (no frame loop)
// Setup over the live lake (feature setupScene, a desktop and a tablet): while Setup is the page on the card, at home or in the menu,
// the chart fades out and stops, and <html data-setup-scene> is set: the lake shows unblurred beside the card (ui/setupView.js turns the
// camera so the boat sits there), so a change in Setup is seen at once. Its other pages and the card keep the chart. A phone's card
// fills the screen, so it keeps the paused lake (setupScene off).
// Desktop and tablet (data-map-card=panel): the host fills the shell and the card is the slim left panel (PANEL_CSS). A phone
// (data-map-card=box): the approved phone card (layout A, ui/phoneCard.js) stays; the chart takes the left box where its mini chart was.
//   const screen = mountMapScreen({ host, root, services, sources, ground, touch, reduced, box, glass, setupScene, home, ux, showTessie, deepAt, edgePan });   ux: the cursor's reading, layers and wake (liveChart.js); edgePan: the map moves at its edge (a mouse)
// factDate: () => the Date whose lake fact the chart shows (chartFact.js; null on a deterministic page: the first)
//   screen.chart, screen.fact, screen.showAll() (the card's CHART: the whole bay at the entrance, the boat in the menu), screen.panelWidth(), screen.destroy()
import { createChart, chartActions, CHART_TIMING } from './liveChart.js';
import { centreFor, zoomRange, frameBirthplaces } from './chartModel.js';
import { mountPanelPlan, DEEP_M } from './panelPlan.js';
import { LENSES, lensOf, frameBox } from './chartLenses.js';   // the activity's lens: picking one glides the chart to its frame
import { mountChartFact } from './chartFact.js';

const PANEL_W = '300px';   // the narrow panel at every window size (was clamp(300px, 26vw, 360px): 300 px was its narrow-window floor)
const DEST_KEY = 'velia.destOnLoad';   // sessionStorage: the map's pending destination across a start's reload (main.js writes it)
const ZOOM_IN_S = 0.9;       // the entrance's zoom into the pin
const ZOOM_IN_MPP = 1.6;     // how close it ends (the pin's cove)
const LENS_S = 0.9;          // the glide to an activity's frame when it is picked (a cut with reduced motion; never on load)
const ZOOM_IN_SMOOTHING = 'medium';   // the ground's image filtering during that zoom (the shell fades over it); 'high' once it settles
const MENU_MPP = 3.2;        // the menu's first zoom: the bay about the boat
const MENU_MPP_BOX = 5;      // a phone's small box: more of the bay

const P = 'html[data-map-card=panel] #lk-load:not([data-pg])';
// the panel: solid navy, the chart's frame (no map through it: three colours, the navy, the warm neutral and the amber)
const PANEL_CSS = `#lk-load .lk-livechart{display:none;position:absolute;inset:0;z-index:1;pointer-events:auto}
#lk-load .lk-livechart:not([hidden]){display:block}
#lk-load[data-state=menu] .lk-livechart{opacity:0;transition:opacity .4s var(--lk-ease)}
#lk-load[data-state=menu][data-on] .lk-livechart{opacity:1}
#lk-load[data-state=menu][data-off] .lk-livechart{opacity:0;transition-duration:.45s}
#lk-load .lk-livechart[data-glass]{backdrop-filter:blur(14px) saturate(.8);-webkit-backdrop-filter:blur(14px) saturate(.8)}
html[data-map-card=panel] #lk-load .lk-card{z-index:3}   /* the pages (Keys, Setup, About) open on the big card: it stays above the map */
html[data-map-card=panel] #lk-load[data-pg] .lk-livechart :is(.lkc-ctl,.lkc-hint){visibility:hidden}
${P}{--lk-panel:${PANEL_W}}
html[data-map-card=panel] #lk-load{--lk-panel:${PANEL_W}}
${P} .lk-card{--cw:var(--lk-panel);--F:calc(var(--lk-panel) / 23.5);left:0;top:0;bottom:0;width:var(--lk-panel);height:auto;min-height:0;display:flex;flex-direction:column;border-radius:0;transform:none;z-index:3;
  background:rgb(var(--pan));border-right:1px solid rgb(var(--ink3) / .34);box-shadow:6px 0 28px rgb(var(--lk-shade) / .4);animation:lk-panelin .4s cubic-bezier(.2,0,0,1) both}
@keyframes lk-panelin{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
${P}[data-state=menu] .lk-card{animation:none;transform:translateX(-24px);transition:opacity .4s var(--lk-ease),transform .4s cubic-bezier(.2,0,0,1)}
${P}[data-state=menu][data-on] .lk-card{transform:none}
${P}[data-state=out] .lk-card{animation:none;transform:translateX(-24px);transition:opacity .4s var(--lk-ease),transform .4s cubic-bezier(.2,0,0,1)}
${P}[data-state=out][data-out-from=card]:not([data-strip=on]) .lk-card{animation:none}
${P} .lk-card > .lk-art-n,${P} .lk-card > .lk-art,${P} .lk-card .lk-map,${P} .lk-light,${P} .lk-rose,${P} .lk-bp{display:none!important}
${P} .lk-card::before,${P} .lk-card::after{display:none}
${P} .lk-links{background:none}
${P} .lk-sheet{position:relative!important;inset:auto!important;flex:none;padding:1.5em 1.5em 0!important}
${P} .lk-word{font-size:2.5em}
${P} .lk-by{flex-wrap:wrap;gap:.4em .7em;white-space:normal;letter-spacing:.2em}
${P} .lk-row.lk-sum{order:3;margin-top:1.8em!important;padding:.45em .5em;justify-content:flex-start;text-align:left;font-size:max(1em,15px)}
${P} .lk-row.lk-sum .v{white-space:normal;overflow:visible}
${P} .lk-row.plan{order:4;margin-top:.8em}
${P} .lk-foot{margin:.25em 0 0;padding:.35em 0 .05em;gap:.4em}
${P} .lk-sup{padding:0 .6em 0 .45em!important;font-size:14px!important;gap:.3em;white-space:nowrap}
${P} .lk-foot .lk-gh,${P} .lk-card .lk-news .t{font-size:14px!important;letter-spacing:.03em!important}
${P} .lk-ver::before,${P} .lk-card .lk-news::before{margin:0 .22em!important}
${P} .lk-foot .lk-gh{padding:0 .2em!important}
${P} .lk-card .lk-news{padding:0!important}
${P} .lk-row .v.picks{width:100%}
${P} .lk-card .lk-pick{flex:1 1 0;justify-content:center;padding-left:.3em;padding-right:.3em}
${P} .lk-links{position:static!important;flex:1 1 auto;margin:0!important;padding:.9em 1.2em 1em;display:grid;grid-template-columns:repeat(4,auto);grid-template-rows:auto 1fr;justify-content:space-between;align-content:stretch;background:none}
${P} .lk-links .lk-foot{grid-column:1 / -1;align-self:end}
${P} .lk-card .lk-link{font-size:max(.9em,13px);letter-spacing:.12em;padding-left:.4em;padding-right:.4em}
${P} .lk-card .lk-link + .lk-link{padding-left:.4em}
@media (prefers-reduced-motion:reduce){${P} .lk-card,${P}[data-state=menu] .lk-card,${P}[data-state=out] .lk-card{animation:none;transform:none;transition:opacity .2s}}
/* Setup over the live lake: the chart fades and goes inert while Setup is the page (setupScene) */
html[data-setup-scene] #lk-load .lk-livechart{opacity:0!important;visibility:hidden;pointer-events:none;transition:opacity .35s var(--lk-ease),visibility 0s .35s}
@media (prefers-reduced-motion:reduce){html[data-setup-scene] #lk-load .lk-livechart{transition:none}}`;

// the box on a phone: the chart where the card's mini chart was (ui/phoneCard.js .lk-bp: left 12 px, top 100 px, the left of the thumb's column)
const PHONE = ':root[data-f-phone-card=on] #lk-load';
const BOX_CSS = `html[data-map-card=box] #lk-load .lk-livechart{display:none;position:absolute;z-index:3;left:12px;right:auto;top:100px;bottom:12px;width:calc(100% - var(--lk-rc,34%) - 40px);border-radius:12px;overflow:hidden;
  border:1px solid rgb(var(--lk-cream) / .28);pointer-events:auto}
html[data-map-card=box] #lk-load .lk-livechart:not([hidden]){display:block}
${PHONE} .lk-card .lk-bp{display:none!important}
/* the map fades in over 0.3 s when it appears on the phone's card (the card's engraving is off there: ui/phoneCard.js, one chart on the card) */
html[data-map-card=box] #lk-load[data-state=home] .lk-livechart:not([hidden]){animation:lk-boxin .3s var(--lk-ease) both}
@keyframes lk-boxin{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){html[data-map-card=box] #lk-load[data-state=home] .lk-livechart:not([hidden]){animation:none}}`;

import { clampT as clamp } from '../../../src/sim/core/math.js';

export function mountMapScreen({ host, root = globalThis.document?.getElementById('lk-load'), services, sources = {}, ground = {}, touch = () => false, reduced = () => false,
  box = false, glass = true, setupScene = false, mapHint = null, ux = null, edgePan = () => false, home = () => services?.get?.('menu') ?? null, showTessie = () => false, deepAt = null, factDate = () => new Date() } = {}) {
  if (!host || !root) return null;
  const doc = root.getRootNode?.() ?? globalThis.document, html = doc.documentElement, win = doc.defaultView ?? globalThis;
  if (!doc.getElementById('lk-mapscreen-css')) { const s = doc.createElement('style'); s.id = 'lk-mapscreen-css'; s.textContent = PANEL_CSS + '\n' + BOX_CSS; doc.head.appendChild(s); }
  html.dataset.mapCard = box ? 'box' : 'panel';
  const card = () => root.querySelector('.lk-card');
  if (box) { const c = card(); c?.insertBefore(host, c.firstChild); } else root.insertBefore(host, card() ?? null);
  const st = () => root.dataset.state, off = () => root.hasAttribute('data-off');
  const bp = () => services?.get?.('birthplace') ?? null;
  const rawBoat = () => { try { return sources.boat?.() ?? null; } catch { return null; } };
  const rawPlayer = () => { try { const p = sources.player?.() ?? null; return p && Number.isFinite(p.x) ? p : null; } catch { return null; } };   // the played thing (Tessie), null on the boat
  const me = () => rawPlayer() ?? rawBoat();
  let entrance = true;   // the entrance (home, and the zoom-in that leaves it): no boat of her own on the map, the pins say where she starts

  // the entrance's "Sail from here" picks the pin and starts the lit mode from the card; in the menu it is the move (the default)
  // the panel's mode press only selects (Set sail starts it), so press Set sail when it is there; the phone card's pick enters on a tap
  const enterLit = () => {
    const go = root.querySelector('.lk-links .lk-go');
    if (html.dataset.mapCard === 'panel' && go?.getClientRects().length) { go.click(); return; }
    (root.querySelector('.lk-pick[aria-checked=true]') ?? root.querySelector('.lk-pick[data-mode=sail]'))?.click?.();
  };
  const actions = {
    async sail(row) {
      const s = bp();
      if (!s) return { ok: false, why: 'unknown' };
      if (entrance) { if (!s.pick(row.ref)) return { ok: false, why: 'unknown' }; setTimeout(enterLit, 0); return { ok: true, picked: row.ref }; }
      return (await s.moveTo(row.ref)) ?? { ok: false, why: 'unknown' };
    },
    // Tessie's "Dive in here": at the entrance the pick and the go button (Dive in), as Start here; in play her way in from the chart
    async swim(row) {
      if (entrance) return actions.sail(row);
      return chartActions(services).swim(row);
    },
  };
  const chart = createChart({ hint: mapHint, el: host, size: box ? 'card' : 'menu', mode: 'entrance', services, actions, ground, touch, reduced, ux, edgePan,   // ux: the cursor's reading, layers and wake (?mapux=0 none); the Layers button over + and − on desktop and phone alike
    sources: { ...sources, boat: () => (entrance ? null : rawBoat()), player: () => (entrance ? null : rawPlayer()), depth: deepAt, deepM: () => DEEP_M } });
  // the overview's discs: one per listed activity (Sail, and Tessie where she is playable); a phone's box has Sail alone (no discs)
  const listed = () => (!box && showTessie() ? [LENSES.sail, LENSES.tessie] : []);
  chart.setHubs(listed());
  host.hidden = true;
  // a start on another level reloads the page (main.js reloadForPick): the map's pending destination rides across it (main.js DEST_KEY)
  try { const ss = win.sessionStorage, v = JSON.parse(ss?.getItem(DEST_KEY) ?? 'null'); ss?.removeItem(DEST_KEY); if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) chart.carryDest?.({ x: v.x, z: v.z, name: String(v.name ?? '') }); } catch { /* blocked */ }
  // the panel's float plan: the ledger rows, the conditions plate, the art (desktop and tablet; the phone card keeps layout A)
  const plan = box ? null : mountPanelPlan({ root, services, chart, showTessie, deepAt, onLens: (b, o) => pickLens(b, o), route: () => sources.route?.() ?? null, boatAt: rawBoat });   // showTessie: feature('playTessie').on; deepAt: her deep pins
  chart.on?.('action', () => plan?.paint?.());   // a card's route action shows in the panel's list at once

  // the day's lake fact: the chart's quiet caption at the entrance (chartFact.js); a phone's goes under its box, on the card
  const fact = mountChartFact(box ? (card() ?? host) : host, { doc, date: factDate });

  const panelPx = () => (box ? 0 : (card()?.offsetWidth ?? 0));
  const insets = () => ({ left: panelPx(), right: 0, top: 0, bottom: 0 });
  const syncInsets = () => { const l = panelPx(); host.style.setProperty('--lk-panel-in', `${l}px`); chart.setInsets({ left: l }); return l; };

  // the starts near the chosen one inside what the panel leaves (the entrance's first view; chartModel.js FRAME.nearM): the region table's
  // the lens's frame: Sail's the starts near the chosen one (today's first view), Tessie's Emerald Bay, in what the panel leaves
  function frameOf(L = chart.lens) {
    if (!L?.frame) return fitPins();
    const { w, h, size } = chart.state;
    return frameBox(L.frame, { w, h, insets: insets(), range: zoomRange(w, h, size, undefined, insets()) });
  }
  // the activity picked: the chart takes its lens; at the entrance it glides to the lens's frame (0.9 s; a cut with reduced motion, the
  // chart's own glide). The page opens on Sail and nothing glides on load; a quiet pick (the play's swap) only sets the lens
  let lensId = LENSES.sail.id;
  function pickLens(activity, { quiet = false } = {}) {
    if (box) return;   // a phone has Sail alone: its box keeps Sail's lens
    const L = lensOf(activity);
    if (!entrance) { chart.setLens(L); lensId = L.id; return; }   // in play the lens is the panel's pick: who you are, or who the card makes you as it closes (its cards never offer a Sail verb once Tessie is picked)
    if (L.id === lensId) return;
    lensId = L.id; chart.setLens(L); chart.setHubs(listed());
    if (quiet || host.hidden || st() !== 'home') return;
    const v = frameOf(L); if (v) chart.setView({ ...v, animate: true, duration: LENS_S });
  }
  function fitPins() {
    const { w, h, size } = chart.state, list = bp()?.list?.() ?? [], cur = list.find((r) => r.id === bp()?.current) ?? list.find((r) => r.id === bp()?.chosen) ?? null;
    return frameBirthplaces(list, { w, h, insets: insets(), size, card: box, near: cur });
  }
  function toEntrance() {
    entrance = true;
    chart.setMode('entrance'); chart.setSize(box ? 'card' : 'menu'); chart.setGlass(1);
    { const b = plan?.boat ?? 'halcyon', L = box ? LENSES.sail : lensOf(b); lensId = L.id; chart.setLens(L); chart.setHubs(listed()); }
    syncInsets(); host.hidden = false; chart.show(true); fact?.show(true);
    const v = frameOf(); if (v) chart.setView({ ...v, animate: false });
    lake(false);
  }
  let lastMpp = box ? MENU_MPP_BOX : MENU_MPP;
  function toMenu() {
    entrance = false;
    chart.setMode('play'); chart.setSize(box ? 'card' : 'menu'); chart.setGlass(glass ? 0.9 : 1);
    { const L = !box && rawPlayer() ? LENSES.tessie : LENSES.sail; lensId = L.id; chart.setLens(L); chart.setHubs(listed()); }   // in play the lens is who you are: Tessie's while she is played
    syncInsets(); host.hidden = false; chart.show(true); fact?.show(false);
    centreOnBoat(false);
    lake(!glass);
  }
  function centreOnBoat(animate) {
    const b = me(), w = chart.state.w, h = chart.state.h;
    if (!b || !w) { const v = frameOf(); if (v) chart.setView({ ...v, animate: false }); return; }
    const { min, max } = zoomRange(w, h, chart.state.size), mpp = clamp(lastMpp, min ?? 1.2, max ?? 6.5), c = centreFor(b.x, b.z, mpp, insets());
    chart.setView({ center: { x: c.cx, z: c.cz }, mpp, animate: false });
    chart.recentre();   // follows her from here (the chip returns after a pan); she is already where the glide ends: nothing moves
  }
  // a mode pressed: zoom into the pin as the shell fades; the chart's glide is a cut under reduced motion
  function zoomIn() {
    const b = rawBoat(), pin = bp()?.list?.().find((r) => r.id === bp()?.current);
    const at = pin && Number.isFinite(pin.x) ? pin : b;
    if (!at) return;
    chart.select(null);
    chart.setView({ center: { x: at.x, z: at.z }, mpp: ZOOM_IN_MPP, animate: true, duration: ZOOM_IN_S, smoothing: ZOOM_IN_SMOOTHING });
  }
  // the entrance's pending destination (an anchorage's or a place's card, then a start): once she is in play, Sail here to it
  function sailToPending() {
    const d = chart.takeDest?.(); if (!d) return;
    setTimeout(() => { const ct = services?.get?.('chartTarget'); try { ct?.sailHere?.(d); } catch (e) { console.error(e); } }, 0);
  }
  // a phone: the lake sleeps under the opaque menu (the render loop reads the attribute; main.js)
  function lake(paused) { html.toggleAttribute('data-lake-paused', !!paused); }

  // Setup over the live lake: the chart out and stopped, the lake drawn, while Setup is the card's page at home or in the menu
  let sceneUp = false;
  function behind(s) {
    const want = !!setupScene && root.dataset.pg === 'settings' && (s === 'home' || (s === 'menu' && !off()));
    if (want) { chart.show(false); lake(false); }   // again after toMenu or toEntrance (each shows the chart)
    if (want === sceneUp) return;
    sceneUp = want;
    html.toggleAttribute('data-setup-scene', want);
    if (!want && !host.hidden && (s === 'home' || s === 'menu')) { chart.show(true); lake(s === 'menu' && !entrance && !glass); }
  }

  let prev = st();
  function sync() {
    const s = st();
    if (s === 'home' && (prev !== 'home' || host.hidden)) toEntrance();
    else if (s === 'menu' && !off() && (prev !== 'menu' || host.hidden)) toMenu();
    else if (s === 'out' && prev === 'home') zoomIn();
    else if (s === 'gone' || s === 'company' || s === 'attract' || s === 'fail') { if (!host.hidden) { chart.show(false); host.hidden = true; } fact?.show(false); lake(false); }
    if (s === 'gone' && prev !== 'gone') sailToPending();
    behind(s);
    prev = s;
  }
  const mo = win.MutationObserver ? new win.MutationObserver(sync) : null;
  mo?.observe(root, { attributes: true, attributeFilter: ['data-state', 'data-off', 'data-pg'] });
  const ro = win.ResizeObserver ? new win.ResizeObserver(() => { if (!host.hidden) { chart.resize(); syncInsets(); } }) : null;
  ro?.observe(root); { const c = card(); if (c && !box) ro?.observe(c); }

  // events: a pin tapped at the entrance is the pick; a move in the menu closes it so the veil is seen; the card's Esc goes to the chart's card first
  const offSel = chart.on('select', (row) => { if (entrance && st() === 'home' && row?.kind === 'birthplace' && row.via !== 'chip') bp()?.pick?.(row.ref); });   // a pin tapped is the pick; a chip only shows the card (its Sail from here picks)
  const offAct = chart.on('action', (e) => { if (!entrance && (e.action === 'sail' || e.action === 'swim' || e.action === 'backToBoat') && e.result?.ok) home()?.close?.(); });
  // a press on the boat on the map resumes sailing from where she is: the same close as Esc or Resume (NAV is kept as it is)
  const offBoat = chart.on('boat', () => { if (!entrance && st() === 'menu') home()?.close?.(); });
  // a tap on the water no longer closes the menu (owner, 2026-11-18): in play it opens the water's card (Set as target, Add waypoint);
  // the menu closes by its ×, Esc or Resume only
  const offView = chart.on('view', (v) => { if (!entrance && st() === 'menu') lastMpp = v.mpp; });

  sync();   // the shell may be home already
  const api = {
    chart, host, actions,
    get entrance() { return entrance; },
    get setupScene() { return sceneUp; },   // Setup is up over the live lake (the chart out)
    panelWidth: panelPx,
    // true when the chart took Esc (its Layers popover folded, else its open card closed); home.js menuEsc
    escTaken() { if (chart.layersEsc?.()) return true; if (plan?.escTaken()) return true; if (chart.state.card) { chart.select(null); return true; } return false; },
    // the card's CHART: every birthplace at the entrance, the boat in the menu
    showAll() {
      if (host.hidden) return;
      if (entrance) { const v = frameOf(); if (v) chart.setView({ ...v, animate: true, duration: CHART_TIMING.glideS }); } else centreOnBoat(true);
    },
    plan, fact,
    get lens() { return chart.lens?.id ?? LENSES.sail.id; },
    pickLens,
    insideHost: (t) => host.contains(t) || !!plan?.contains(t),
    destroy() { plan?.dispose(); fact?.dispose(); mo?.disconnect(); ro?.disconnect(); offSel(); offAct(); offBoat(); offView(); chart.destroy(); lake(false); html.removeAttribute('data-setup-scene'); host.remove(); delete html.dataset.mapCard; },
  };
  return api;
}
