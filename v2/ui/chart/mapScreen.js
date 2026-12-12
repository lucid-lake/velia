// The map screen (Phase 2b): the live chart (liveChart.js) is the page behind the card, at the voyage start and in the
// in-game menu: one screen. It mounts the chart in the shell (#lk-load), under the card, and follows the shell's state:
//   home      the entrance: every birthplace (the bay's five and Off Ski Run: chartModel.js frameBirthplaces) in what the panel leaves; a pin tapped is the pick (the voyage line names it,
//             the lit mode starts from the card's Sail from here); the chart is opaque on the shell
//   out       a mode was pressed: the map zooms into the chosen pin (0.9 s) as the shell fades and the lake shows through; with
//             reduced motion it is a cut (the chart's own glide)
//   menu      Esc, the bar's Menu or Chart, N: the same chart centred on the boat (the panel's width kept clear on the left, so the panel
//             never covers her), her track behind her; the ground is glass over the live lake on a desktop and a tablet (90 %, a 14 px
//             blur), opaque with the lake paused on a phone; a pin's one action is Sail from here (a move under the veil, then the menu closes;
//             flying the glider, Launch here: the menu closes and the craft launches there)
//   gone      the chart stops (no frame loop)
// A page over the live lake (feature setupScene, a desktop and a tablet: ui/lakePage.js): while a Help page (Setup, Keys, What's new,
// Credits, About) is on the card at home or in the menu, or a book (the Photobook, the Logbook) sits in its place, the chart fades out
// and stops and <html data-lake-page> is set: the lake shows unblurred beside the page, the boat framed there (main.js turns the
// camera), so a change in Setup is seen at once. A phone's card fills the screen, so it keeps the paused lake (setupScene off).
// Desktop and tablet (data-map-card=panel): the host fills the shell and the card is the slim left panel (panelCss.js PANEL_CSS, in the page's first paint: tools/loading_shell.py). A phone
// (data-map-card=box): the approved phone card (layout A, ui/phoneCard.js) stays; the chart takes the left box where its mini chart was.
//   const screen = mountMapScreen({ host, root, services, sources, ground, touch, reduced, box, glass, setupScene, home, ux, offers, deepAt, edgePan });   ux: the cursor's reading, layers and wake (liveChart.js); edgePan: the map moves at its edge (a mouse)
// factDate: () => the Date whose lake fact the chart shows (chartFact.js; null on a deterministic page: the first)
//   screen.chart, screen.fact, screen.showAll() (the card's CHART: the whole bay at the entrance, the boat in the menu), screen.panelWidth(), screen.destroy()
import { createChart, chartActions, CHART_TIMING } from './liveChart.js';
import { centreFor, frameBirthplaces, wholeLakeView } from './chartModel.js';
import { mountPanelPlan, DEEP_M } from './panelPlan.js';
import { LENSES, lensOf, lensStarts } from './chartLenses.js';   // the activity's lens: picking one glides the chart to its frame

const DEST_KEY = 'velia.destOnLoad';   // sessionStorage: the map's pending destination across a start's reload (main.js writes it)
const ZOOM_IN_S = 0.9;       // the entrance's zoom into the pin
const ZOOM_IN_MPP = 1.6;     // how close it ends (the pin's cove)
const LENS_S = 0.9;          // the glide to an activity's frame when it is picked (a cut with reduced motion; never on load)
const ZOOM_IN_SMOOTHING = 'medium';   // the ground's image filtering during that zoom (the shell fades over it); 'high' once it settles
const MENU_MPP = 3.2;        // the menu's first zoom: the bay about the boat
const MENU_MPP_BOX = 5;      // a phone's small box: more of the bay

import { clampT as clamp } from '../../../src/sim/core/math.js';
import { LAKE_ATTR, LAKE_PAGE_CSS, lakePageWanted } from '../lakePage.js';   // a page over the live lake: the chart out

export function mountMapScreen({ host, root = globalThis.document?.getElementById('lk-load'), services, sources = {}, ground = {}, touch = () => false, reduced = () => false,
  box = false, glass = true, setupScene = false, mapHint = null, ux = null, edgePan = () => false, home = () => services?.get?.('menu') ?? null, offers = () => false, deepAt = null, factDate = () => new Date() } = {}) {
  if (!host || !root) return null;
  const doc = root.getRootNode?.() ?? globalThis.document, html = doc.documentElement, win = doc.defaultView ?? globalThis;
  html.dataset.mapCard = box ? 'box' : 'panel';
  const card = () => root.querySelector('.lk-card');
  if (box) { const c = card(); c?.insertBefore(host, c.firstChild); } else root.insertBefore(host, card() ?? null);
  const st = () => root.dataset.state, off = () => root.hasAttribute('data-off');
  const bp = () => services?.get?.('birthplace') ?? null;
  const rawBoat = () => { try { return sources.boat?.() ?? null; } catch { return null; } };
  const rawPlayer = () => { try { const p = sources.player?.() ?? null; return p && Number.isFinite(p.x) ? p : null; } catch { return null; } };   // the played thing ({ as, x, z, … }: Tessie, the glider), null on the boat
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
    // the glider's "Launch near here" (the entrance only): the pick and the go button (Launch), as Start here
    launchNear(row) { return actions.sail(row); },
  };
  const chart = createChart({ hint: mapHint, el: host, size: box ? 'card' : 'menu', mode: 'entrance', services, actions, ground, touch, reduced, ux, edgePan,   // ux: the cursor's reading, layers and wake (?mapux=0 none); the Layers button over + and − on desktop and phone alike
    panKeys: () => (st() === 'home' || st() === 'menu') && !off(),   // the keys pan the map only while the card is up: from Set sail (out) or a closing menu they steer
    sources: { ...sources, boat: () => (entrance ? null : rawBoat()), player: () => (entrance ? null : rawPlayer()), depth: deepAt, deepM: () => DEEP_M } });
  host.hidden = true;
  // a start on another level reloads the page (main.js reloadForPick): the map's pending destination rides across it (main.js DEST_KEY)
  try { const ss = win.sessionStorage, v = JSON.parse(ss?.getItem(DEST_KEY) ?? 'null'); ss?.removeItem(DEST_KEY); if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) chart.carryDest?.({ x: v.x, z: v.z, name: String(v.name ?? '') }); } catch { /* blocked */ }
  // the panel's float plan: the ledger rows, the conditions plate, the art (desktop and tablet; the phone card keeps layout A)
  const plan = box ? null : mountPanelPlan({ root, services, chart, offers, deepAt, onLens: (b, o) => pickLens(b, o) });   // offers(id): the activity row's tabs; deepAt: Tessie's deep pins

  // the day's lake fact: the chart's quiet caption at the entrance (chartFact.js); a phone's goes under its box, on the card
  const fact = null;   // the lake fact left the map: nothing prints over the pins

  const panelPx = () => (box ? 0 : (card()?.offsetWidth ?? 0));
  const insets = () => ({ left: panelPx(), right: 0, top: 0, bottom: 0 });
  const syncInsets = () => { const l = panelPx(); host.style.setProperty('--lk-panel-in', `${l}px`); chart.setInsets({ left: l }); return l; };

  // the activity picked: the chart takes its lens; at the entrance it glides to the lens's frame (0.9 s; a cut with reduced motion, the
  // chart's own glide). The page opens on Sail and nothing glides on load; a quiet pick (the play's swap) only sets the lens
  let lensId = LENSES.sail.id;
  function pickLens(activity, { quiet = false } = {}) {
    if (box) return;   // a phone has Sail alone: its box keeps Sail's lens
    const L = lensOf(activity);
    if (!entrance) { chart.setLens(L); lensId = L.id; return; }   // in play the lens is the panel's pick: who you are, or who the card makes you as it closes (its cards never offer a Sail verb once Tessie is picked)
    if (L.id === lensId) return;
    lensId = L.id; chart.setLens(L);
    if (quiet || host.hidden || st() !== 'home') return;
    const v = fitPins(L); if (v) chart.setView({ ...v, animate: true, duration: LENS_S });
  }
  // the lens's frame, one rule for every lens: the padded box of the lens's starts near the chosen one (Sail's every start, Tessie's her dive
  // spots; chartModel.js frameBirthplaces, FRAME.nearM), in what the panel leaves. A lake with no dive spot frames every start
  function fitPins(L = chart.lens) {
    const { w, h, size } = chart.state, all = bp()?.list?.() ?? [];
    const dive = lensStarts(all, L, { depth: deepAt, deepM: DEEP_M }), list = dive.length ? dive : all;
    const cur = all.find((r) => r.id === bp()?.current) ?? all.find((r) => r.id === bp()?.chosen) ?? null;
    return frameBirthplaces(list, { w, h, insets: insets(), size, card: box, near: cur, nearM: L?.nearM, range: chart.range() });
  }
  // the opening view: the whole lake centred in the free part (desktop and tablet), never on the chosen start; a phone's card keeps fitPins
  function openView() {
    const { w, h, size } = chart.state, v = box ? null : wholeLakeView({ w, h, insets: insets(), size, range: chart.range() });
    return v ?? fitPins();
  }
  function toEntrance() {
    entrance = true;
    chart.setMode('entrance'); chart.setSize(box ? 'card' : 'menu'); chart.setGlass(1);
    { const b = plan?.boat ?? 'halcyon', L = box ? LENSES.sail : lensOf(b); lensId = L.id; chart.setLens(L); }
    syncInsets(); host.hidden = false; chart.show(true); fact?.show(true);
    const v = openView(); if (v) chart.setView({ ...v, animate: false });
    lake(false);
  }
  let lastMpp = box ? MENU_MPP_BOX : MENU_MPP;
  function toMenu() {
    entrance = false;
    chart.setMode('play'); chart.setSize(box ? 'card' : 'menu'); chart.setGlass(glass ? 0.9 : 1);
    { const L = box ? LENSES.sail : lensOf(rawPlayer()?.as); lensId = L.id; chart.setLens(L); }   // in play the lens is who you are: Tessie's or the glider's while one is played
    syncInsets(); host.hidden = false; chart.show(true); fact?.show(false);
    centreOnBoat(false);
    lake(!glass);
  }
  function centreOnBoat(animate) {
    const b = me(), w = chart.state.w, h = chart.state.h;
    if (!b || !w) { const v = fitPins(); if (v) chart.setView({ ...v, animate: false }); return; }
    const { min, max } = chart.range(), mpp = clamp(chart.lens?.menuMpp ?? lastMpp, min ?? 1.2, max ?? 6.5), c = centreFor(b.x, b.z, mpp, insets());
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

  // a page over the live lake (ui/lakePage.js): the chart out and stopped, the lake drawn
  { const d = html.parentNode; if (setupScene && d?.head && !d.getElementById('lk-lake-page-css')) { const css = d.createElement('style'); css.id = 'lk-lake-page-css'; css.textContent = LAKE_PAGE_CSS; d.head.appendChild(css); } }
  let sceneUp = false;
  function behind(s) {
    const want = !!setupScene && lakePageWanted(root);
    if (want && (s === 'home' || s === 'menu')) { chart.show(false); lake(false); }   // again after toMenu or toEntrance (each shows the chart)
    if (want === sceneUp) return;
    sceneUp = want;
    html.toggleAttribute(LAKE_ATTR, want);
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
  mo?.observe(root, { attributes: true, attributeFilter: ['data-state', 'data-off', 'data-pg', 'data-over'] });
  const ro = win.ResizeObserver ? new win.ResizeObserver(() => { if (!host.hidden) { chart.resize(); syncInsets(); } }) : null;
  ro?.observe(root); { const c = card(); if (c && !box) ro?.observe(c); }

  // events: a pin tapped at the entrance is the pick; a move in the menu closes it so the veil is seen; the card's Esc goes to the chart's card first
  const offSel = chart.on('select', (row) => { if (entrance && st() === 'home' && row?.kind === 'birthplace' && row.via !== 'chip') bp()?.pick?.(row.ref); });   // a pin tapped is the pick; a chip only shows the card (its Sail from here picks)
  const offAct = chart.on('action', (e) => { if (!entrance && (e.action === 'sail' || e.action === 'swim' || e.action === 'launchHere' || e.action === 'backToBoat') && e.result?.ok) home()?.close?.(); });
  // a press on the boat on the map resumes sailing from where she is: the same close as Esc or Resume (NAV is kept as it is)
  const offBoat = chart.on('boat', () => { if (!entrance && st() === 'menu') home()?.close?.(); });
  // a tap on the water no longer closes the menu (owner, 2026-11-18): in play it opens the water's card (Set as target, Add waypoint);
  // the menu closes by its ×, Esc or Resume only
  const offView = chart.on('view', (v) => { if (!entrance && st() === 'menu') lastMpp = v.mpp; });

  sync();   // the shell may be home already
  const api = {
    chart, host, actions,
    get entrance() { return entrance; },
    get lakePage() { return sceneUp; },   // a page is up over the live lake (the chart out)
    panelWidth: panelPx,
    // true when the chart took Esc (its Layers popover folded, else its open card closed); home.js menuEsc
    escTaken() { if (chart.layersEsc?.()) return true; if (plan?.escTaken()) return true; if (chart.state.card) { chart.select(null); return true; } return false; },
    // the card's CHART: every birthplace at the entrance, the boat in the menu
    showAll() {
      if (host.hidden) return;
      if (entrance) { const v = fitPins(); if (v) chart.setView({ ...v, animate: true, duration: CHART_TIMING.glideS }); } else centreOnBoat(true);
    },
    plan, fact,
    get lens() { return chart.lens?.id ?? LENSES.sail.id; },
    pickLens,
    insideHost: (t) => host.contains(t) || !!plan?.contains(t),
    destroy() { plan?.dispose(); fact?.dispose(); mo?.disconnect(); ro?.disconnect(); offSel(); offAct(); offBoat(); offView(); chart.destroy(); lake(false); html.removeAttribute(LAKE_ATTR); host.remove(); delete html.dataset.mapCard; },
  };
  if (chart.keyLayer) chart.keyLayer.onEsc = () => api.escTaken();   // the map's layer (focus stack): its card or popover takes Esc before the menu
  return api;
}
