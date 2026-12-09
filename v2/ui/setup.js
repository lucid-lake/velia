// Setup on v2: one page, no tabs, with the one thing a player chooses: the graphics quality (Auto, High, Battery). Every other v1 row
// is a rule in the code; v1's page (/classic/) keeps them all.
//   removeRows(root)                        takes the other rows and the tab strip off the card (front.js, once); the low-window fit CSS
//   applySetup({ settings, quality, changed })   a quality change, from Setup or the stats panel, acts at once (main.js quality.pin); .dispose()
//   qualityLevel('balanced') → 1            Setup's quality → the ladder's level (engine/quality.js pinnedLevel), null for auto
//   qualityStatus(quality, settings)        the card's "Now: …" line and its Auto card's reset
//   statsQuality(settings, state)           the stats panel's quality buttons on this row (perfHud.js createPerfHud quality)
import { pinnedLevel } from '../engine/quality.js';
import { v2Settings } from './retiredSettings.js';
import { qualityCard } from '../../src/ui/qualityCards.js';

// the rows that stay on the page (data-set)
const KEPT_SETS = ['quality'];
const PAGE = '.pg[data-page=settings]';
// Aids' "show the welcome again" button: v2 asks no skill question, so it goes (it sits in a removed row too)
const WELCOME_AGAIN = `${PAGE} [data-act=welcome-again]`;
// One page with no tabs: the Screen panel (it holds the text and quality rows) becomes the page, every other panel and the strip go.
export function removeRows(root, doc = globalThis.document) {
  const out = [];
  const pg = root?.querySelector?.(PAGE);
  for (const n of pg?.querySelectorAll?.('.set[data-set]') ?? []) { if (KEPT_SETS.includes(n.dataset.set)) continue; out.push(n.dataset.set); n.remove(); }
  for (const n of root?.querySelectorAll?.(WELCOME_AGAIN) ?? []) { n.remove(); out.push('welcome-again'); }
  for (const n of pg?.querySelectorAll?.('[role=tablist]') ?? []) { n.remove(); out.push('tabs'); }
  for (const n of pg?.querySelectorAll?.('.tp:not(#tp-set-screen)') ?? []) n.remove();
  const page = pg?.querySelector?.('#tp-set-screen');
  if (page) { page.hidden = false; page.removeAttribute('role'); page.removeAttribute('aria-labelledby'); }
  fitCss(doc);
  return out;
}

// Setup fits a low window with no scroll (owner, 2026-11-09: menu cards do not scroll; 2026-11-17: at 1280 x 720 and 844 x 390). A
// low layout (data-screen~=low: a sideways phone, a short desktop window) has about 254 px of page body at 844 x 390 and a row is a
// 44 px finger target, so each row is one line there: its label beside its choices (the narrow rule of homePages.js, here for low),
// and the quality cards one line of three, the "Now:" status under the label. v1's page keeps its own CSS.
export const SETUP_FIT_CSS = `
:where(:root[data-screen~=low]) #lk-load[data-help] .pg[data-page=settings] .set{grid-template-columns:5.4em minmax(0,1fr);align-items:center;column-gap:.5em;row-gap:0;padding:.1em 0}
:where(:root[data-screen~=low]) #lk-load[data-help] .pg[data-page=settings] .set .v{flex-wrap:wrap}
:where(:root[data-screen~=low]) #lk-load[data-help] .pg[data-page=settings] .set .k{letter-spacing:.06em}
:where(:root[data-screen~=low]) #lk-load[data-help] .pg[data-page=settings] .set .opt{padding-left:10px;padding-right:10px}
:where(:root[data-screen~=low]) #lk-load .pg[data-page=settings] .qset .qcs{grid-column:2;grid-row:1 / span 2}
:where(:root[data-screen~=low]) #lk-load .pg[data-page=settings] .qset .qnow{grid-column:1;grid-row:2;margin:0;font-size:.72em}
:where(:root[data-screen~=low]) #lk-load .pg[data-page=settings] .qc{flex-direction:row;min-height:44px;padding:.2em .4em;gap:.35em}
:where(:root[data-screen~=low]) #lk-load .pg[data-page=settings] .qc .ic{width:1.2em;height:1.2em}
`;
function fitCss(doc) {
  if (!doc?.getElementById || doc.getElementById('lk-setup-fit-css')) return;
  const st = doc.createElement('style'); st.id = 'lk-setup-fit-css'; st.textContent = SETUP_FIT_CSS; doc.head.appendChild(st);
}

// Setup's quality → the ladder's level: high L0, balanced L1, low L2 (engine/quality.js pinnedLevel, v1's words); auto → null
export const qualityLevel = (q) => (q === 'auto' ? null : pinnedLevel(q));

// quality: { pin(k) } (main.js): a change of the row, here or in the stats panel (perfHud.js: the same setting), holds that level
// (the ladder waits); auto lets it measure again. changed(): the card repaints its cards and "Now:" line (home.js paint)
export function applySetup({ settings: raw, quality = null, changed = null } = {}) {
  if (!raw) return null;
  const settings = v2Settings(raw);   // a stored v1 "balanced" reads as auto
  const off = raw.on?.((k) => { if (k === 'quality') { quality?.pin?.(qualityLevel(settings.get('quality'))); changed?.(); } });
  return { dispose: () => off?.() };
}

// the home card's quality status ("Now: …") and its Auto card's reset (home.js createHome quality: { active, reset })
// the ladder's rungs in plain words for Setup's "Now:" line (owner 2026-11-15: no engine jargon such as "L0 full (cloud key full
// on reload)"); a rung's parts that wait for a reload are one plain clause
export const QUALITY_WORDS = ['High', 'Balanced', 'Light', 'Lightest'];
const rungWord = (s) => QUALITY_WORDS[s.id ?? +String(s.name ?? '').match(/^L(\d)/)?.[1]] ?? 'Auto';
export function qualityStatus(quality, settings) {
  return {
    active: () => { const s = quality?.state?.(); if (!s) return ''; return `${settings?.get('quality') === 'auto' ? 'auto: ' : ''}${rungWord(s)}${s.pending?.length ? ', more after a reload' : ''}`; },
    reset: () => { settings?.set('quality', 'auto'); },
  };
}

// the stats panel's quality buttons (perfHud.js) on Setup's row: the same saved setting (applySetup's listener pins the level and
// repaints Setup) and the same "Now:" words. state(): the ladder's state (main.js hook.quality.state)
export function statsQuality(settings, state) {
  const status = qualityStatus({ state }, settings);
  return { get: () => qualityCard(settings.get('quality')), set: (k) => settings.set('quality', k), now: () => status.active().replace(/^auto: /, '') };
}
