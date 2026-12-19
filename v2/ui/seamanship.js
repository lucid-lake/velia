// The engine and the ground tackle's live half on v2 (#8, #14): what v1's src/sail/seamanship.js wires on a Sail page around
// its pure rules (v2/sim/seamanship.js): the keys (I the engine, + − the lever a notch, held a notch every 0.3 s, J the anchor,
// Y the sails: v1's KEY table, src/sail/keys.js; M the moor: the cockpit's MOOR toggle and the assisted moor, v2/sim/moorAssist.js), the dock's switches the cockpit's panel reads (SAILS, ANCHOR, the
// engine, MOOR, and DAWN at anchor after dark), the skipper's lines (src/ui/skipper.js NOTES, a finger's
// wording on a touch screen), the sunrise veil, the arrival's hand-back on any input, and the 'seamanship' service v1's logbook
// ("at anchor") and the VHF read.
//   const seaUi = mountSeamanship({ sea, services, dock, hint, icons, used });
import { KEY } from '../../src/sail/keys.js';
import { NOTES } from '../../src/ui/skipper.js';
import { ICONS as SEA_ICONS } from '../../src/sail/seamanshipRules.js';
import { forBase } from '../../src/ui/focusStack.js';

// v2's own anchor lines (src/ui/skipper.js NOTES' shape, v1's table untouched): the crew stops her for it, one line when it holds
// and one when it drags. Voiced in the old skipper's voice into their own folder (audio/skipper-v2/, tools/v2-sea-voice.py; v1's
// manifest stays v1's lines).
// status: the line is the status line's (ui/sail.js sayStatus shows it at once, as the crew's work), not a queued note
// shows: the words the skipper's row shows when the line is up (the voice waits for them); lean: its class for the lean skipper
// (v2/ui/leanSkipper.js LEAN_CLASS, feat/v2-lean-skipper: must at once, a tip once ever, chat never)
export const SEA_NOTES = Object.freeze({
  rounding: { text: 'Rounding up to {anchor}', speak: 'Rounding up to anchor.', status: true, shows: 'Rounding up to anchor', lean: 'chat' },
  holding:  { text: '{anchor|Anchor}’s holding.', speak: 'Anchor’s holding.', status: true, shows: 'Anchor’s holding', lean: 'tip' },
  dragging: { text: 'We’re dragging.', speak: 'We are dragging.', shows: 'We’re dragging', lean: 'must' },
  up:       { text: '{anchor|Anchor}’s up.', speak: 'Anchor’s up.', status: true, shows: 'Anchor’s up', lean: 'chat' },
});
// the anchor lines' kinds and their lean classes (for v2/ui/leanSkipper.js LEAN_CLASS): dragging must be acted on,
// "Anchor's holding." teaches once that it held, the rest (the crew at work, "Anchor's up.", the anchorage tap's reply) is chatter
export const SEA_KINDS = Object.freeze({ ...Object.fromEntries(Object.entries(SEA_NOTES).map(([id, n]) => [`sea.${id}`, n.lean])), 'sea.anchorage': 'chat' });
// The control hints' lines (ui/controlHints.js): the skipper names the switch to flip while its lamp glows. Text only, no clips
// (speak: null: never voiced; their own table, so the anchor lines' voice set stays whole); classed TIP with a LEAN_REPEAT row.
export const HINT_NOTES = Object.freeze({
  sailsHint:  { text: 'Clear of the harbour — flip SAILS to hoist', speak: null, lean: 'tip', hint: 'sails' },
  engineHint: { text: 'No way on — start the engine on the lever, or flip SAILS', speak: null, lean: 'tip', hint: 'engine' },
});

// The crew's lines on a press of MOOR or ANCHOR (v2/sim/seaCrew.js, v2/sim/moorAssist.js): what they do, or why not and what to do
// instead. {d}: the crew's own words for this press (the distance and bearing, the depth and the chain, the wind and her speed). Text
// only (speak: null); a refusal or a ball named far off is the answer to the press (MUST), the crew at work a status (CREW)
export const MOOR_NOTES = Object.freeze({
  moorGo:      { text: '{d}', speak: null, lean: 'crew' },   // "Sails down, rounding up to slow her. Then the ball 40 m off the port bow"
  moorPier:    { text: '{d}', speak: null, lean: 'crew' },   // "Bringing her alongside"
  moorFar:     { text: '{d}', speak: null, lean: 'must' },   // "Nearest free ball 300 m off the port bow: steer for it, then Moor again"
  moorNone:    { text: '{d}', speak: null, lean: 'must' },   // "No free ball in sight"
  moorTaken:   { text: '{d}', speak: null, lean: 'must' },   // her ball taken on the way: the next, or she is the player's
  moorBlocked: { text: 'No clear way in from here', speak: null, lean: 'must' },
  moorRace:    { text: 'No mooring in a race', speak: null, lean: 'must' },
  moorMode:    { text: 'Take the helm first', speak: null, lean: 'must' },
  moorHeld:    { text: 'Weigh the anchor first', speak: null, lean: 'must' },
  moorStopped: { text: 'Something in the way. She’s yours', speak: null, lean: 'must' },
  moorMiss:    { text: 'She won’t come up to it. She’s yours', speak: null, lean: 'must' },
});
export const ANCHOR_NOTES = Object.freeze({
  anchorGo:      { text: '{d}', speak: null, lean: 'crew' },   // "Letting go in 8 m: 27 m of chain"
  anchorDeep:    { text: '{d}', speak: null, lean: 'must' },   // "Too deep to anchor here (85 m). Try nearer shore: 9 m 400 m off the port bow"
  anchorShallow: { text: '{d}', speak: null, lean: 'must' },
  anchorRoom:    { text: '{d}', speak: null, lean: 'must' },   // the shore, other boats or a mooring field inside her swing
  anchorSteep:   { text: '{d}', speak: null, lean: 'must' },
  anchorMiss:    { text: 'She won’t slow enough to let go. She’s yours', speak: null, lean: 'must' },
});

// The anchor's voice speaks a line only once the skipper's row really shows it (a line the row drops is never spoken over another):
// say(id) arms it; each poll looks for the line's words in the row (shownText()); seen within waitS it speaks, else it is dropped.
//   const v = createShownVoice({ speak, shownText, now });   v.say(id);   v.poll()   (the page polls every 100 ms while armed)
export function createShownVoice({ speak = () => {}, shownText = () => '', now = () => 0, waitS = 2.5 } = {}) {
  let pending = null;
  return {
    say(id) { const n = SEA_NOTES[id]; if (n) pending = { n, until: now() + waitS }; return !!n; },
    poll() {
      if (!pending) return false;
      if (String(shownText() ?? '').includes(pending.n.shows)) { const n = pending.n; pending = null; speak(n.speak); return true; }
      if (now() > pending.until) pending = null;
      return false;
    },
    get pending() { return pending ? pending.n.shows : null; },
  };
}
// The harbour start's lines (docking phase 1; text first, no voice yet): the crew's "Lines off."
// at the first throttle touch, the prop walk taught once the first time astern, "Slow." inside the breakwaters over 1.5 m/s.
// lean: their class (v2/ui/leanSkipper.js LEAN_CLASS lists the same)
export const DOCK_NOTES = Object.freeze({
  castOff:  { text: 'Lines off.', lean: 'crew' },
  propWalk: { text: 'She’ll walk to port astern.', lean: 'tip' },
  slow:     { text: 'Slow.', lean: 'must' },
  // the harbour pilot (v2/sim/sailOut.js): its one line while it motors her out; the first sail's own lines follow
  pilotOut: { text: 'Heading out to open water. Take the helm any time.', lean: 'crew' },
  // the pilot pinned in the basin (a fresh wind holding her on a pier): it lets go, and the player is told she is theirs and how out
  pilotStuck: { text: 'The wind has her pinned. She’s yours: back her off, then steer for the gap.', lean: 'must' },
  // docked (the slim docking: v2/sim/berthMark.js createDockRule): stopped in a free berth, the crew makes her fast
  docked:   { text: 'Docked.', lean: 'crew' },
  // the harbour pilot bringing her home (v2/sim/sailHome.js): its one line
  pilotHome: { text: 'Bringing her in to her berth. Take the helm any time.', lean: 'crew' },
  pilotWait: { text: 'Too much wind to bring her alongside. I’ll hold her outside the gap.', lean: 'crew' },
  // its go-rounds spent: it lets go, the engine in neutral, and the player is told she is theirs
  pilotHomeMiss: { text: 'She won’t lie alongside. She’s yours, the engine in neutral.', lean: 'must' },
});
// "Sail here" to the marina when the home pilot says no (v2/sim/sailHome.js refused; main.js sailHomeStart why): the answer on the
// skipper's row (the chart card's refusal line, the hint row on a double-click), or null where another path answers ('far': NAV to the
// mouth; 'busy': it already brings her in; 'mode': not in this mode)
export const HOME_REFUSALS = Object.freeze({
  in: 'She is already in.',   // tied up in her slip or alongside
  wind: 'Too much wind in the basin for me to lay her alongside. She’s yours: motor her in, slow.',   // at the waiting spot in a fresh wind
});
export const homeRefusal = (why) => HOME_REFUSALS[why] ?? null;
const noteOf = (id) => SEA_NOTES[id] ?? DOCK_NOTES[id] ?? HINT_NOTES[id] ?? MOOR_NOTES[id] ?? ANCHOR_NOTES[id] ?? NOTES[id];
// A pilot's one line, asked for again until the row shows it: the row keeps a waiting note only 4 s, so a status line up at the
// moment (a first find's, a gust's) dropped "Bringing her in…" and the player never learned the pilot had her or why she waits
// outside. Each poll: shown, the pilot gone (live() false) or forS over → done; else the line again every everyS.
//   const k = createLineKeeper({ say, shownText, now });   k.say(id, live);   k.poll() each frame
export function createLineKeeper({ say = () => {}, shownText = () => '', now = () => 0, everyS = 1.5, forS = 20 } = {}) {
  let w = null;
  return {
    say(id, live = () => true) { const n = noteOf(id); say(id); w = n ? { id, text: n.text, live, from: now(), last: now() } : null; },
    poll() {
      if (!w) return;
      const t = now();
      if (String(shownText() ?? '').includes(w.text) || !w.live() || t - w.from > forS) { w = null; return; }
      if (t - w.last >= everyS) { w.last = t; say(w.id); }
    },
    get waiting() { return w?.id ?? null; },
  };
}

// M: the moor (v2 only; v1's M is its sound): the crew looks round and brings her in to a ball or a pier; moored or alongside, it lets go
export const MOOR_KEY = 'KeyM';
export const VEIL_OVER_Z = 23;   // the veil over the HUD (its top layers: the keys panel and the name tags, z-index 22) and the card (#lk-load, 20)
const LEVER_KEYS = { [KEY.ahead]: 1, NumpadAdd: 1, [KEY.astern]: -1, NumpadSubtract: -1 };

// the keys (pure): e → an action name or null (v1's seamanship keydown, the codes from src/sail/keys.js KEY); Shift is the trims' chord
// alone, so a shifted key here does nothing
export function seaKey({ code, repeat = false, ctrlKey = false, metaKey = false, shiftKey = false, typing = false } = {}) {
  if (ctrlKey || metaKey || shiftKey || typing || repeat) return null;
  if (code === KEY.engine) return { engine: true };
  if (LEVER_KEYS[code]) return { lever: LEVER_KEYS[code] };
  if (code === KEY.anchor) return { anchor: true };
  if (code === KEY.sails) return { sails: true };
  if (code === MOOR_KEY) return { moor: true };
  return null;
}
export const isLeverKey = (code) => !!LEVER_KEYS[code];

// MOOR's one spec (pure: the seamanship only): lit() while the crew brings her in (sea.moorAssist) or she is made fast (on a ball,
// alongside, berthed in her slip); press() the crew's MOOR (sea.actions.lines: the look round, let go, cast off, or stop the crew)
const moorSpecOf = (sea) => ({
  lit: () => sea.tackle.mode === 'moored' || sea.tackle.mode === 'docked' || !!sea.berthed || !!sea.moorAssist?.running,
  press: () => sea.actions.lines(),
});
export function mountSeamanship({ sea, services, dock, hint = null, icons = {}, used = () => {}, doc = globalThis.document, statusLine = false, speak = null, moorSwitch = () => true }) {
  // v2's own clips (audio/skipper-v2/: tools/v2-sea-voice.py), spoken only once the row shows the line
  const win = doc?.defaultView ?? globalThis, clockS = () => (win.performance?.now?.() ?? 0) / 1000;
  const voice = speak ? createShownVoice({ speak, shownText: () => hint?.el?.textContent ?? '', now: clockS }) : null;
  let polling = false;
  const pollVoice = () => { if (!voice?.pending) { polling = false; return; } voice.poll(); win.setTimeout?.(pollVoice, 100); };
  const arm = (id) => { if (voice?.say(id) && !polling) { polling = true; win.setTimeout?.(pollVoice, 50); } };
  const say = (id, key = '', d = '') => {
    const N = noteOf(id); if (!N) return;
    arm(id);
    if (N.status && statusLine) return;   // the status line says it (ui/sail.js)
    const touch = !!services.get('modality')?.touch;
    const f = touch && N.touch;
    const fl = touch && !!N.flat && !!doc?.documentElement?.classList?.contains('lk-flat');   // the phone's flat controls (flat.js)
    const kind = { kind: `sea.${id}` };   // a phone keeps only the ones src/ui/phoneQuiet.js lists
    if (fl) { hint?.note?.(N.flat.replace('{d}', d), '', N.flatSpeak ?? N.flat, kind); return; }
    hint?.note?.((f ? N.touch : N.text).replace('{d}', d), f ? '' : key, f ? N.touchSpeak ?? N.touch : N.speak, kind);
  };
  // the pure half's voice, the controls' click and the sunrise veil go through this page
  const veilEl = doc?.createElement?.('div');
  if (veilEl) { veilEl.dataset.veil = 'page'; veilEl.style.cssText = 'position:fixed;inset:0;background:#05080b;opacity:0;pointer-events:none;z-index:9;transition:opacity 1.6s cubic-bezier(.4,0,.6,1)'; doc.body.appendChild(veilEl); }
  // the camera pick's dip (ui/camDip.js): the veil's twin on the same layer, so a dip never cuts short a sunrise or a birthplace
  // fade (two dark layers only add up, never reveal); written by the frame with no transition
  const dipEl = veilEl ? doc.createElement('div') : null;
  if (dipEl) { dipEl.dataset.veil = 'dip'; dipEl.style.cssText = 'position:fixed;inset:0;background:#05080b;opacity:0;pointer-events:none;z-index:9'; doc.body.appendChild(dipEl); }
  const api = sea;
  // veil(op, s, over): over (a veiled activity's entry, engine/activitySwitch.js) raises it above the HUD and the card until it has next
  // lifted, so the boat's dials and cockpit go with the scene and the new HUD fades in with the new view; the first card fading out
  // (#lk-load 'out') is gone once it is dark, so it never shows again as the veil lifts. dark(): it is down (opacity 1 reached; no veil: true)
  const veilTo = { op: 0, at: 0 }, nowMs = () => globalThis.performance?.now?.() ?? 0;
  let veilZT = 0, cardT = 0;
  Object.assign(sea.hooks, { say, layer: veilEl ?? null,   // layer: the veil's element (a veiled entry's loading screen sits in it: ui/airLoading.js)
    veil: (op, s, over = false) => {
      if (!veilEl) return;
      clearTimeout(veilZT);
      if (over) {
        veilEl.style.zIndex = String(VEIL_OVER_Z);
        clearTimeout(cardT);
        cardT = setTimeout(() => {
          const L = doc.getElementById('lk-load');
          if (veilTo.op < 1 || L?.dataset.state !== 'out') return;
          // A CSS transition can start a frame after this timer. Finish it before
          // removing the card, or the boat shows through the last few percent.
          veilEl.style.transition = 'none';
          L.style.transition = 'none'; L.style.opacity = '0';
        }, s * 1000);
      } else if (!(op > 0)) veilZT = setTimeout(() => { veilEl.style.zIndex = '9'; }, s * 1000);
      veilEl.style.transition = `opacity ${s}s cubic-bezier(.4,0,.6,1)`; veilEl.style.opacity = String(op);
      veilTo.op = op; veilTo.at = nowMs() + s * 1000;
    },
    dark: () => !veilEl || (veilTo.op >= 1 && nowMs() >= veilTo.at),
    dip: dipEl ? (op) => { dipEl.style.opacity = String(op); } : null });
  const icon = (k) => icons[k] ?? SEA_ICONS[k] ?? icons.pro;
  const eng = sea.engine;
  // v1's dock rows (seamanship.js): the panel's rockers and push-buttons read them (controlPanel.js), the key legend their keys
  dock.register({ id: 'sails', key: 'Y', name: 'sails up / down', icon: icon('sails'), order: 30, action: () => { sea.actions.sails(); used(); }, lit: () => (sea.ctl.furl ?? 0) < 0.5 });
  dock.register({ id: 'anchor', key: 'J', name: 'anchor', icon: icon('anchor'), order: 31, action: () => { sea.actions.anchor(); used(); }, lit: () => (sea.tackle.mode === 'anchor' && sea.tackle.state.anchor.phase !== 'stowed') || sea.tackle.mode === 'moored' });   // on a ball picked up with J: lit too, J lets it go
  dock.register({ id: 'engine', key: 'I', name: 'engine', icon: icon('engine'), order: 33, action: () => { sea.actions.engine(); used(); }, lit: () => eng.on, badge: () => (eng.on ? (eng.gear > 0 ? '▲' : eng.gear < 0 ? '▼' : '·') : '') });
  // MOOR, always there, from one spec (moorSpec): lit while the crew brings her in and while she is made fast (on a ball, alongside,
  // berthed). The cockpit's toggle (controlPanel.js COCKPIT_ONLY: DOWN moors to a ball or a pier, UP lets go or casts off) where
  // moorSwitch() (the desktop cockpit), else the grid's small MOOR push under the shared panel's id 'lines'; the flat pill and the
  // phone's Moor cell read the same spec (v2/ui/sail.js)
  const moorSpec = moorSpecOf(sea), moorRow = { key: 'M', name: 'moor / let go', icon: icon('lines'), action: () => { moorSpec.press(); used(); }, lit: moorSpec.lit };
  dock.register({ ...moorRow, id: 'lines', order: 46, visible: () => !moorSwitch() });
  dock.register({ ...moorRow, id: 'moor', order: 31.5, visible: () => !!moorSwitch() });
  dock.register({ id: 'dawn', key: '', name: 'wait for dawn', icon: icon('dawn'), order: 45.5, action: () => { sea.actions.sunrise(); used(); }, visible: () => sea.dawnUp() });
  const typing = () => /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(doc?.activeElement?.tagName ?? '');
  addEventListener('keydown', (e) => {
    if (e.lkVirtual || e.lkDock || !forBase(e)) return;   // a key a card or the map took or swallowed (the focus stack) is not the boat's; nor a bar button's stand-in key (the old Music menu's mute pressed M)
    sea.touched();
    const a = seaKey({ code: e.code, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, typing: typing() });
    if (!a) return;
    if (a.engine) sea.actions.engine();
    else if (a.lever) sea.hold(a.lever);
    else if (a.anchor) sea.actions.anchor();
    else if (a.sails) sea.actions.sails();
    else if (a.moor) sea.actions.lines();
    used();
  });
  addEventListener('keyup', (e) => { if (isLeverKey(e.code)) sea.release(); });
  addEventListener('blur', () => sea.release());
  for (const ev of ['pointerdown', 'wheel']) addEventListener(ev, (e) => { if (!e.lkVirtual && !e.lkDock) sea.touched(); }, { passive: true });   // the bow look hands back only on a real look (v2/sim/boat.js camera() calls sea.looked()): a click on the cockpit or the water is not one
  services.provide('seamanship', api);   // v1's service: the logbook's anchoredNow ("at anchor"), the VHF's anchored
  return {
    // the cockpit's states (v1's stations/sloop/index.js cockpitStates): the ANCHOR rocker, MOOR (or DAWN) on the cap
    toggles: () => ({ sails: (sea.furlWant ?? sea.ctl.furl ?? 0) < 0.5, moor: moorSpec.lit(),
      anchor: (sea.tackle.mode === 'anchor' && sea.tackle.state.anchor.phase !== 'stowed') || sea.tackle.mode === 'moored' }),
    moorSpec,   // MOOR's one spec: { lit(), press() } (the flat pill, the phone's Moor cell)
    // the Moor cell's push: DAWN at anchor after dark (MOOR does nothing there), else the lines
    moor: () => (dock.spec?.('dawn') && dock.visible?.('dawn') ? 'dawn' : dock.spec?.('lines') && dock.visible?.('lines') ? 'lines' : null),
    // the panel's rocker progress (v1's anP): the chain out (or in) of its target
    anchorProgress: () => { const a = sea.tackle.state.anchor; if (['falling', 'down'].includes(a.phase)) return Math.min(1, a.out / Math.max(1, a.target)); if (['weighing', 'up'].includes(a.phase)) return 1 - Math.min(1, a.out / Math.max(1, a.target)); return null; },
    say, armVoice: arm,   // armVoice(id): the voice waits again for the row to show the line (ui/sail.js: the holding line's retry)
    dispose() { clearTimeout(veilZT); clearTimeout(cardT); veilEl?.remove(); dipEl?.remove(); services.remove?.('seamanship'); },
  };
}
