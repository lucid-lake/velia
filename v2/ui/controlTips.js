// Every cockpit control's pill, from one table: a hover (a mouse, after 120 ms) names the control and its key ("Binoculars · B"),
// the same pill as the top bar's and the dock's (src/ui/tips.js on src/ui/nameTag.js). The cockpit is a 3D picture with an invisible
// DOM hit layer over it (src/stations/sloop/controlPanel.js, proRecess.js, throttleLever.js; ui/station.js; ui/autopilot.js), so the
// layer's own words are never what the player sees: each row here says the control's name and which key row it takes its key from.
// The key is read from the keys table (ui/keyMap.js KEY_ROWS, the Keys page's own), never written here, so the pill and the Keys page
// cannot disagree. A control with no key row shows its name alone.
//
// A row: id; sel the hit element(s) (CSS); name the pill's name (a string, or (el) → its state in words), or live: true for the element's
// own aria-label ("Reef: none", "Gybe"); a live row whose label is empty shows no pill; key a KEY_ROWS id or null; side 'up' (the
// default) or 'down'; hold: true keeps a finger's long-press (only where it was before: the panel's cells and PRO; a drag control or a
// button that does not ask consumed() has none); word: true for the panel's cells, which show their own word outside the cockpit (the
// grid form), where the old rule holds. A new control gets its pill by adding a row: no code per control. The winches' words (JIB, MAIN)
// are cut into the cap, so their pills are for the key alone ("Main · W / S"; tests/pages/cockpitNames.page.mjs).
//
//   const ct = mountControlTips();   // after the station mounts; ct.update(dt) each frame picks up controls that mount later
// Tests: v2/tests/control-tips.test.mjs (the table), v2/tests/pages/controlTips.page.mjs (a hover over each row on the page).
import { KEY_ROWS } from './keyMap.js';
import { sharedTips } from '../../src/ui/tips.js';
import { capLabel } from '../../src/ui/keyLabels.js';
import { wordShown } from '../../src/ui/nameTag.js';

export const CONTROL_TIPS = Object.freeze([
  // the switch panel (controlPanel.js, the cockpit form)
  { id: 'sails', sel: '.lk-cp .c[data-id=sails]', name: 'Sails up / down', key: 'furl', hold: true, word: true },
  { id: 'moorSwitch', sel: '.lk-cp .c[data-id=moor]', name: 'Moor / let go', key: 'moor', hold: true, word: true },   // the cockpit's MOOR toggle (M: the assisted moor)
  { id: 'anchor', sel: '.lk-cp .c[data-id=anchor]', name: 'Anchor', key: 'anchor', hold: true, word: true },
  { id: 'reef', sel: '.lk-cp .c[data-id=reef]', live: true, key: null, hold: true, word: true },
  { id: 'engine', sel: '.lk-cp .c[data-id=engine]', name: 'Engine start / stop', key: 'engine', hold: true, word: true },   // the push-button on the lever's box (2026-11-28)
  { id: 'moor', sel: '.lk-cp .c[data-id=lines]', live: true, key: null, hold: true, word: true },   // the grid's and the phone's small MOOR push, or DAWN at anchor after dark (no label while hidden: no pill)
  // the throttle lever, the wheel and its hub (throttleLever.js, station.js, autopilot.js)
  { id: 'throttle', sel: '.lk-thr .lv', name: 'Throttle', key: 'throttle' },
  { id: 'helm', sel: '.lk-helm .pad.wheel', name: 'Helm', key: 'steer' },
  { id: 'assist', sel: '.lk-helm .ap button.key', live: true, key: 'tack' },
  { id: 'nav', sel: '.lk-helm .ap button.moon', live: true, key: 'nav' },
  // the winches (station.js): MAIN and JIB cut into their caps
  { id: 'mainWinch', sel: '.lk-helm .pad.winch[data-w=main]', name: 'Main', key: 'main' },
  { id: 'jibWinch', sel: '.lk-helm .pad.winch[data-w=jib]', name: 'Jib', key: 'jib' },
  // the binoculars on deck (the lens) and the PRO recess (proRecess.js)
  { id: 'binoculars', sel: '.lk-pro .c[data-id=binoculars]', name: 'Binoculars', key: 'bino' },
  { id: 'pro', sel: '.lk-pro .c[data-id=pro]', name: (el) => `PRO: ${el?.getAttribute?.('aria-pressed') === 'true' ? 'on' : 'off'}`, key: null, hold: true },   // the state, one word PRO
  { id: 'traveller', sel: '.lk-pro .c[data-id=traveller]', name: 'Traveller', key: 'trav' },
  { id: 'jibLead', sel: '.lk-pro .c[data-id=jibLead]', name: 'Jib lead', key: 'lead' },
  { id: 'twist', sel: '.lk-pro .c[data-id=vang]', name: 'Twist', key: 'twist' },   // the recess's vang slider: it sets the twist
  { id: 'backstay', sel: '.lk-pro .c[data-id=backstay]', name: 'Backstay', key: 'backstay' },
  // the fold tabs in the cockpit's corners (foldButton.js) and the chart dial (chartplotter.js)
  { id: 'fold', sel: '.lk-helm .lk-fold', live: true, key: null },
  { id: 'chart', sel: '.lk-chart .small', name: 'Chart', key: null, side: 'down' },
]);

// the key a row names, as the Keys page shows its caps ("Q / E"); '' for a keyless row; an unknown id throws (a stale row)
export function keyText(id, rows = KEY_ROWS) {
  if (!id) return '';
  const r = rows.find((x) => x.id === id);
  if (!r) throw new Error(`control tips: no key row '${id}' in ui/keyMap.js`);
  return r.k.map(capLabel).join(' / ');
}
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
// the element's own words: its aria-label without a trailing "(K)", first letter up
export const liveName = (el) => cap((el?.getAttribute?.('aria-label') ?? '').replace(/\s*\([^()]*\)\s*$/, '').trim());
// the pill's text for a row on an element: "Name · K", or the name alone
export function tipFor(row, el, rows = KEY_ROWS) {
  const name = row.live ? liveName(el) : typeof row.name === 'function' ? row.name(el) : row.name, k = keyText(row.key, rows);
  if (!name) return '';   // a live control with no label now (the MOOR push while hidden): no pill
  return k ? `${name} · ${k}` : name;
}

export function mountControlTips({ doc = globalThis.document, tips = sharedTips(doc), table = CONTROL_TIPS, every = 0.5 } = {}) {
  const done = new WeakSet();
  for (const row of table) keyText(row.key);   // a stale key row fails at mount, not on a hover
  // a panel cell shows its own word outside the cockpit (the grid form): there the old rule (no tag for a keyless shown word) holds
  const shownOf = (row) => (row.word ? (b) => b.closest?.('[data-form]')?.dataset?.form !== 'cockpit' && wordShown(b) : () => false);
  function scan() {
    for (const row of table) {
      for (const el of doc.querySelectorAll(row.sel)) {
        if (done.has(el)) continue;
        done.add(el);
        el.removeAttribute('title');   // the pill, never the browser's own tooltip
        const k = keyText(row.key);
        if (k) el.dataset.tipKey = k; else el.dataset.tipKey = '';   // the table's key wins over a "(K)" in the label
        tips.add(el, { side: row.side ?? 'up', name: (b) => tipFor(row, b), shown: shownOf(row), hold: !!row.hold });
      }
    }
  }
  scan();
  let wait = every;
  return {
    table, scan,
    update(dt = 0) { if ((wait -= dt) <= 0) { wait = every; scan(); } },
  };
}
