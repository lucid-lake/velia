// Setup on v2: one page, no tabs, with only what a player must choose: the graphics quality, larger text, and
// where Tessie is playable her invert up/down. Every other v1 row has a rule in the code instead (REMOVED_ROWS names it); v1's page
// (/classic/) keeps them all.
//   SETUP_ROWS                              the rows left on v2's page
//   REMOVED_ROWS                            v1's rows v2 takes off the page, each with what the code does instead
//   removeRows(root)                        takes them and the tab strip off the card (front.js, once); the low-window fit CSS
//   v2Settings(settings)                    the store as v2 reads it: a retired key reads as v2's value (retiredSettings.js)
//   const s = applySetup({ settings, ui: () => ui, quality, B, flags, root });   with the card (front.js); s.wire() once Sail's UI is up
//   s.dispose()
//   qualityLevel('balanced') → 1            Setup's quality → the ladder's level (engine/quality.js pinnedLevel), null for auto
import { FLAGS } from '../../src/sim/core/flags.js';
import { pinnedLevel } from '../engine/quality.js';
import { RETIRED_KEYS, v2Settings } from './retiredSettings.js';
export { RETIRED_KEYS, v2Settings };

// key: the settings key (src/ui/settings.js) or the row's own store; data: the row's buttons (homePages.js data-t / data-r prefix);
// acts: true when v2 applies it
export const SETUP_ROWS = Object.freeze([
  { key: 'quality', data: 'r:quality:', acts: true, how: 'the quality ladder: auto (it measures), high L0, low (Battery) L2 (main.js quality.pin); a stored v1 balanced reads as auto' },
  { key: 'largeText', data: 't:largeText', acts: true, how: 'the type at 1.25x (src/ui/theme.js setLargeText)' },
  { key: 'tessieInvert', data: 'ts:invert', acts: true, how: 'Tessie\'s drag direction for her camera (ui/tessieSettings.js, data-ts); the row mounts only where she is playable (src/core/features.js playTessie)' },
]);

// v1's rows that leave v2's card: another on-screen path, or a rule in the code. set: the row's data-set; key: the stored key it
// wrote (null: never stored); other: the one place the function lives on v2.
export const REMOVED_ROWS = Object.freeze([
  { set: 'wind', key: null, other: "the top bar's Conditions sheet, Wind (keys 1 to 4)" },
  { set: 'weather', key: null, other: "the top bar's Conditions sheet, Weather" },
  { set: 'sailing', key: 'proMode', other: "the cockpit's PRO switch (desktop), the Pro row of the phone's drawer; proMode stays that switch's memory" },
  { set: 'autoReef', key: 'autoReef', other: "the reef selector A 0 1 2: the cockpit's REEF, the phone's Pro drawer (ui/autoReef.js)" },
  { set: 'edgeInstruments', key: 'edgeInstruments', other: "the cockpit's PRO switch: the nav column follows Pro" },
  { set: 'steady', key: 'steadyHorizon', other: 'none: the Helm view holds the horizon steady, always on (sim/steadyCamera.js HORIZON)' },
  { set: 'kayakCam', key: 'kayakCam', other: 'none: v2 has no kayak camera notice (v1 only, at /classic/)' },
  { set: 'windlines', key: 'windLines', other: 'none: v2 has no wind lines (v1 only, at /classic/)' },
  { set: 'crewTrim', key: 'crewTrim', other: "the crew trims the main from the start; the player's first W/S takes it for the voyage, a fresh start gives it back (sim/boat.js takeOver, place)" },
  { set: 'shoalAssist', key: 'shoalAssist', other: 'always on, Pro too (?shoal= stays for tests)' },
  { set: 'assists', key: 'hints', other: 'steady hands on except in Pro and a race (ui/steadyHands.js); hints always shown, the skill model quiets a learned line' },
  { set: 'profile', key: 'profile', other: 'the skill model learns the player; the PRO switch is "I race"' },
  { set: 'words', key: 'words', other: "always plain + sailor's; the plain gloss fades with skill (?words= stays)" },
  { set: 'keyHints', key: 'keyHints', other: 'the key legend, until the H help panel replaces it' },
  { set: 'tips', key: 'tips', other: 'always on; a tip shows only on a hover or a long-press' },
  { set: 'sound', key: 'sound', other: "Conditions › Sound: mute (saved), play, next, volume; music shuffles, effects and the music bus always on, the boat's radio off" },
  { set: 'skipperVoice', key: 'skipperVoice', other: "always on; each line is spoken once, and the Conditions mute silences it" },
  { set: 'display', key: 'display', other: 'always auto (red after sunset)' },
  { set: 'hud', key: 'hud', other: 'always auto: Calm in Sail and Cruise, Full in Regatta and School' },
  { set: 'lang', key: 'lang', other: 'English only' },
  // rows v2 had added to the card and no longer mounts
  { set: 'gennaker', key: 'gennaker', other: 'always auto (the crew flies it; Pro flies it by hand)' },
  { set: 'wake', key: null, other: 'the chart keeps the last 3 voyages (ui/chart/mapUx.js wake store); no Forget' },
  { set: 'boatCam', key: null, other: 'always close; ?boatcam=far stays' },
  { set: 'perfHud', key: null, other: 'off; ?perfhud=1 shows it for a load' },
  { set: 'raceLevel', key: null, other: "the race hub's aids dial" },
  { set: 'musicPick', key: null, other: 'always shuffle' },
]);
// the rows that stay on the page (data-set); the Tessie row mounts itself (ui/tessieSettings.js)
const KEPT_SETS = ['quality', 'text', 'tessie'];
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
  const q = page?.querySelector?.('.set[data-set="quality"]');
  if (q && page.firstChild && page.firstChild !== q) page.insertBefore?.(q, page.firstChild);   // quality first, then text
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

// ui: () => Sail's UI (sail.js) or null; quality: { pin(k), state() } (main.js); B: the boat sim. Sound, music and effects are the
// music's and the beds' own listeners (v2/audio/music.js, bedsLive.js); tips and Pro are front.js's.
export function applySetup({ settings: raw, ui: getUi = () => null, quality = null, B = null, flags = FLAGS, doc = globalThis.document } = {}) {
  if (!raw) return null;
  const settings = v2Settings(raw);   // a retired key reads v2's value, whatever the store holds
  let ui = getUi();
  // the URL's own flags win at the start of a page (v1's shell urlSays): ?hand= for the crew trim (sim/boat.js reads it), ?shoal=, ?words=
  const urlSays = { words: flags.words != null, shoal: flags.shoal != null };
  const applied = {};
  const set = (k, fn) => { try { applied[k] = fn(settings.get(k)); } catch (e) { applied[k] = `error: ${e?.message ?? e}`; } };
  const H = doc?.documentElement;
  const apply = {
    shoalAssist: (v) => ui?.grounding?.setAssist(!!v) ?? null,
    hints: (v) => { if (ui?.hint?.el) ui.hint.el.style.display = v ? '' : 'none'; return !!v; },
    words: (v) => { if (ui?.words) ui.words.mode = v; return ui?.words?.mode ?? null; },
    skipperVoice: (v) => ui?.voice?.setEnabled?.(v !== false) ?? null,
    display: (v) => { ui?.theme?.set?.(v); return v; },
    largeText: (v) => { if (ui?.theme?.setLargeText) ui.theme.setLargeText(!!v); else if (H) { if (v) H.dataset.lkText = 'large'; else delete H.dataset.lkText; } return !!v; },
    quality: (v) => quality?.pin?.(qualityLevel(v)) ?? null,
  };
  // the two rows the player still chooses act the moment they change; the rest are the code's own rules, applied at a mode's start
  const LIVE = ['quality', 'largeText'];
  function wire() {
    ui = getUi();
    for (const k of ['hints', 'skipperVoice', 'display', 'largeText']) set(k, apply[k]);
    if (!urlSays.shoal) set('shoalAssist', apply.shoalAssist);
    if (!urlSays.words) set('words', apply.words);
    return applied;
  }
  set('largeText', apply.largeText);   // the card's own type too, before Sail's UI
  const off = raw.on?.((k) => { ui = getUi() ?? ui; if (LIVE.includes(k)) set(k, apply[k]); });
  return { applied, rows: SETUP_ROWS, wire, dispose: () => off?.() };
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
