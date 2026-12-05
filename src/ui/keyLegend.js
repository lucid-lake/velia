// The key legend (owner, 2026-11-07): on a desktop, in Sail, while the 3D cockpit is up, the sailor's few useful keys stand on the
// right edge in cream, like a watermark: a thin outlined cap and a short word, no panel. Each line dims after LEARN_AT uses
// and the whole legend fades out once every shown line is learned; "?" brings it back at full for RECALL_S s. Settings > Screen > key hints
// turns it off. Opacity only, 400 ms (section 6.8). The keys are the real map (src/sail/keys.js; the Keys sheet, keysContent.js).
// In Pro (owner, 2026-11-07) the pro trim keys join: traveller, twist, backstay and the jib lead, as keys.js binds them per mode.
// The legend shows what a sailor cannot guess or will not remember, when it is needed (owner ruling, 2026-11-07): always W S sheets,
// R F jib, Space tack, C view; Esc and A D are guessed and gone. Moments bring K reef (wind builds), G wing on wing (running),
// J anchor and I engine (near shore or in the harbour) and B binoculars (a landmark ahead), each with hysteresis and a 10 s minimum.
//
//   visible(facts)                    // pure: should the legend be on screen now
//   linesFor(keys)                    // pure: the always lines (plus Pro's trims) for a key mode of src/sail/keys.js MODES ('basic' | 'raw' | 'pro-basic' | 'pro-raw')
//   legendLines(facts, was)           // pure: { keys, windKn, reefed, twaDeg, shoreM, depthM, harbour, landmarkInView } -> the lines to show
//   legendLevels(counts, recalling, keys, lines)   // pure: { show, lines: [{ id, level: 'full' | 'learned' }] }
//   countUse(counts, code, shift, keys)     // pure: the counts after one key press
//   (the moments, their thresholds and the reader of the boat's facts: src/ui/moments.js, shared with v2's keys panel)
//   createKeyLegend({ services, settings, getMode, doc, storage })   // v1's shell.js; .update() each frame, .dispose()
import { profileFor } from '../core/profile.js';
import { forBase } from './focusStack.js';
import { ensureTokens } from './tokens.js';
import { ensureEdgeStyle, EDGE } from './edgeStyle.js';
import { FLAGS } from '../sim/core/flags.js';
import { MOMENT, momentFlags, stepMoments, readMoments } from './moments.js';

export const LEARN_AT = 3;        // uses of an action before its line dims
export const RECALL_S = 8;        // "?" shows the legend at full this long
export const FADE_MS = EDGE.fadeMs;   // 400 ms, the edge pair's one fade
export const MIN_WIDTH = 1100;    // a desktop window; narrower: no legend
export const OPACITY = { full: 0.6, learned: 0.15 };   // full: .6 since 2026-11-12 (owner: the edge pair's labels at 60 %; was .45)
export const STORE_KEY = 'lakeshore.keylegend.v1';

// The always lines (a sailor cannot guess them). W S is "sails in, out" as the Keys sheet says (keysContent.js) while the crew
// trims; with ?autotrim=0 it is the main sheet alone and R F the jib sheet.
const MAIN = { id: 'main', caps: ['W', 'S'], word: 'sails in, out' }, MAIN_RAW = { id: 'main', caps: ['W', 'S'], word: 'main sheet' };
const JIB = { id: 'jib', caps: ['R', 'F'], word: 'jib sheet' }, TACK = { id: 'tack', caps: ['Space'], word: 'tack' }, VIEW = { id: 'view', caps: ['C'], word: 'view' };
export const LINES = [MAIN, JIB, TACK, VIEW];
// Pro's trim lines (src/sail/keys.js PRO rows); ⇧ is Shift
const L = { traveller: { id: 'traveller', caps: ['Q', 'E'], word: 'traveller' }, twist: { id: 'twist', caps: ['Z', 'X'], word: 'twist' },
  backstay: { id: 'backstay', caps: ['⇧', 'Z', 'X'], word: 'backstay' }, lead: { id: 'lead', caps: ['R', 'F'], word: 'jib lead' },
  leadShift: { id: 'lead', caps: ['⇧', 'R', 'F'], word: 'jib lead' } };
// The moments' lines (keys.js words: reef, wing on wing, the anchor, the engine, the binoculars)
const C = { reef: { id: 'reef', caps: ['K'], word: 'reef', ctx: true }, shake: { id: 'shake', caps: ['K'], word: 'shake out', ctx: true },
  wing: { id: 'wing', caps: ['G'], word: 'wing on wing', ctx: true }, anchor: { id: 'anchor', caps: ['J'], word: 'anchor', ctx: true },
  engine: { id: 'engine', caps: ['I'], word: 'engine', ctx: true }, bino: { id: 'bino', caps: ['B'], word: 'binoculars', ctx: true } };
const MODE_LINES = {
  basic: [MAIN, JIB, TACK, VIEW], raw: [MAIN_RAW, JIB, TACK, VIEW],
  'pro-basic': [MAIN, L.lead, TACK, VIEW, L.traveller, L.twist, L.backstay],                 // R/F move the lead; the crew has the jib sheet
  'pro-raw': [MAIN_RAW, JIB, TACK, VIEW, L.leadShift, L.traveller, L.twist, L.backstay],     // R/F stay the jib sheet; the lead on Shift
};
export const linesFor = (keys = 'basic') => MODE_LINES[keys] ?? LINES;
export const CONTEXT_LINES = Object.values(C);
export const ALL_LINES = [...new Map([...Object.values(MODE_LINES).flat(), ...CONTEXT_LINES].map((l) => [`${l.id}|${l.caps.join('')}`, l])).values()];
// KeyboardEvent.code -> the line it teaches
export const LINE_OF = {
  KeyW: 'main', KeyS: 'main', ArrowUp: 'main', ArrowDown: 'main',
  KeyR: 'jib', KeyF: 'jib', Space: 'tack', KeyC: 'view',
  KeyK: 'reef', KeyG: 'wing', KeyJ: 'anchor', KeyI: 'engine', KeyB: 'bino',
};
const COUNT_OF = { shake: 'reef' };   // "shake out" is the same K the sailor learned for the reef

// the lines to show: the always lines, then the moments (at most MOMENT.maxContext, the order a sailor needs them), then Pro's trims
function assembleLines(keys, on = {}) {
  const base = linesFor(keys), nPro = keys.startsWith('pro') ? (keys.endsWith('raw') ? 4 : 3) : 0, cut = base.length - nPro;
  const ctx = [on.reef && C.reef, on.shake && C.shake, on.shore && C.anchor, on.shore && C.engine, on.wing && C.wing, on.bino && C.bino]
    .filter(Boolean).slice(0, MOMENT.maxContext);
  return [...base.slice(0, cut), ...ctx, ...base.slice(cut)];
}
export const legendLines = (f = {}, was = {}) => assembleLines(f.keys ?? 'basic', momentFlags(f, was));

// facts: { setting, flag ('0' | '1' | null), fine, width, mode, cockpit, helm, blocked, loading }
// The flag 1 stands in for the device facts (a test or a capture at any size); every other rule still holds.
export function visible(f) {
  if (f.flag === '0') return false;
  if (f.mode !== 'sail') return false;
  if (!f.cockpit || f.helm || f.blocked || f.loading) return false;
  if (f.flag === '1') return true;
  return !!f.setting && !!f.fine && (f.width ?? 0) >= MIN_WIDTH;
}

export const learned = (counts, id) => (counts?.[COUNT_OF[id] ?? id] ?? 0) >= LEARN_AT;
// lines: the legend's lines now (assembleLines). A learned moment line is hidden (its moment passes without it: the sailor knows
// the key); a learned always line stands dimmed. Recalling ("?") shows every current line at full.
export function legendLevels(counts, recalling = false, keys = 'basic', lines = linesFor(keys)) {
  const out = lines.filter((l) => recalling || !l.ctx || !learned(counts, l.id))
    .map(({ id }) => ({ id, level: !recalling && learned(counts, id) ? 'learned' : 'full' }));
  return { show: recalling || out.some((l) => l.level === 'full'), lines: out };
}
// the line a press teaches in a key mode (src/sail/keys.js): Q E traveller, Z X twist, Shift+Z X backstay; R F the sheet or the lead
export function lineOf(code, shift = false, keys = 'basic') {
  const pro = keys.startsWith('pro'), raw = keys.endsWith('raw');
  if (pro && (code === 'KeyQ' || code === 'KeyE')) return 'traveller';
  if (pro && (code === 'KeyZ' || code === 'KeyX')) return shift ? 'backstay' : 'twist';
  if (code === 'KeyR' || code === 'KeyF') return pro && shift === raw ? 'lead' : shift ? null : 'jib';
  return LINE_OF[code] ?? null;
}
export function countUse(counts, code, shift = false, keys = 'basic') {
  const id = lineOf(code, shift, keys);
  if (!id) return counts;
  return { ...counts, [id]: Math.min(99, (counts?.[id] ?? 0) + 1) };
}
const IDS = [...new Set(ALL_LINES.map((l) => COUNT_OF[l.id] ?? l.id))];
const zero = () => Object.fromEntries(IDS.map((id) => [id, 0]));
export const loadCounts = (storage) => {
  try {
    const o = JSON.parse(storage?.getItem(STORE_KEY) ?? '{}') ?? {};
    return Object.fromEntries(IDS.map((id) => [id, Number.isFinite(o[id]) ? Math.max(0, Math.min(99, o[id] | 0)) : 0]));
  } catch { return zero(); }
};

// the one key cap
const CAP_RULE = 'display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:1.9em;height:1.9em;padding:0 .45em;border:var(--lk-line) solid currentColor;border-radius:var(--lk-radius)';
// the block itself (anchor, foot, type, shadow, the 400 ms fade) is the edge pair's shared style (edgeStyle.js); here only the
// legend's own: the .5 em row gap (a 1.9 em cap + .5 em = the 36 px edge row), the lines, the caps and their levels
const CSS = `
.lk-keys{row-gap:.5em}
.lk-keys .kl{display:grid;grid-column:1 / -1;grid-template-columns:subgrid;align-items:center;justify-items:start;opacity:${OPACITY.full};transition:opacity ${FADE_MS}ms var(--lk-ease)}
.lk-keys .kl.learned{opacity:${OPACITY.learned}}
.lk-keys .kl.off{display:none}
.lk-keys .kl.fade{opacity:0}   /* a line eases in and out; it leaves the layout only once faded */
.lk-keys .caps{display:inline-flex;gap:.35em}   /* the block keeps the right margin; inside it two columns, both left-aligned (owner, 2026-11-07: align left, each line the same length) */
.lk-keys .cap{${CAP_RULE};font-size:15px}
.lk-keys .cap.wide{padding:0 .6em}
@media (prefers-reduced-motion:reduce){.lk-keys,.lk-keys .kl{transition:none}}`;

function ensureLegendStyle(doc) {
  ensureTokens(); ensureEdgeStyle(doc);   // the tokens on the page document (as before)
  if (doc?.head && !doc.getElementById('lk-keys-css')) { const st = doc.createElement('style'); st.id = 'lk-keys-css'; st.textContent = CSS; doc.head.appendChild(st); }
}
export function createKeyLegend({ services, settings, getMode, doc = globalThis.document, storage, win = globalThis } = {}) {
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  ensureLegendStyle(doc);
  const el = doc.createElement('div'); el.className = 'lk-keys lk-edgepair right'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = ALL_LINES.map((l) => `<div class="kl off fade" data-id="${l.id}" data-caps="${l.caps.join('')}"><span class="caps">${l.caps.map((k) => `<span class="cap${k.length > 2 ? ' wide' : ''}">${k}</span>`).join('')}</span><span class="w">${l.word}</span></div>`).join('');
  doc.body.appendChild(el);
  const rows = [...el.querySelectorAll('.kl')];
  const keyMode = () => { const c = services.get('controls'); return `${c?.pro ? 'pro-' : ''}${c?.ctl?.autoTrim === false ? 'raw' : 'basic'}`; };
  let counts = loadCounts(storage), recallUntil = 0, last = '', moments = { on: {}, since: {} }, factsAt = -1e9;
  const now = () => (win.performance?.now?.() ?? Date.now());
  const loadingUp = () => { const l = doc.getElementById('lk-load'); return !!l && l.isConnected && l.dataset.state !== 'gone' && !doc.documentElement.classList.contains('lk-nol'); };
  const menuOpen = () => !!services.get('menu')?.isOpen;
  // (a logbook find is the subtitle line at the top now, never a panel over the legend: nothing to step aside for)
  const blocked = () => menuOpen() || !!services.get('logbook')?.logbook?.isOpen || !!services.get('chart')?.chart?.toggle?.big || !!services.get('chart')?.chart?.toggle?.pinned
    || services.get('controls')?.hint?.current === 'keys' || (services.get('controls')?.tools?.bino?.k ?? 0) > 0.02;
  const facts = () => {
    const st = services.get('station'), calm = services.get('calm');
    return {
      setting: settings?.get?.('keyHints') !== false, flag: FLAGS.keylegend ?? null,
      fine: profileFor(win).input !== 'touch', width: win.innerWidth,   // keys or mixed (src/core/profile.js): an iPad with a keyboard and trackpad too
      mode: getMode(), cockpit: !!st?.cockpit && st.el?.isConnected !== false && !calm?.folded, helm: !!st?.helmView, blocked: blocked(), loading: loadingUp(),
    };
  };
  const sailFacts = readMoments(services);   // 4 times a second
  const onKey = (e) => {
    if (e.key === '?' && !e.repeat) { if (settings?.get?.('keyHints') !== false) recallUntil = now() + RECALL_S * 1000; return; }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !lineOf(e.code, e.shiftKey, keyMode())) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(doc.activeElement?.tagName ?? '')) return;
    if (getMode() !== 'sail' || loadingUp() || !forBase(e) || (menuOpen() && e.code !== 'Escape')) return;
    counts = countUse(counts, e.code, e.shiftKey, keyMode());
    try { storage?.setItem(STORE_KEY, JSON.stringify(counts)); } catch { /* memory only */ }
  };
  win.addEventListener('keydown', onKey, true);
  const api = { el, update, get counts() { return { ...counts }; }, recall: () => { recallUntil = now() + RECALL_S * 1000; },
    // a test or a capture may stand in for the live sailing facts (windKn, reefed, twaDeg, shoreM, depthM, harbour, landmarkInView); null clears
    override: null,
    dispose() { win.removeEventListener('keydown', onKey, true); el.remove(); doc.getElementById('lk-keys-css')?.remove(); } };
  function update() {
    const keys = keyMode(), recalling = now() < recallUntil, vis = visible(facts());
    if (vis) {
      const t = now() / 1000;
      if (api.override) { factsAt = t; moments = stepMoments(moments, api.override, t); }
      else if (t - factsAt >= 0.25) { factsAt = t; const f = sailFacts(); if (f) moments = stepMoments(moments, f, t); }
    } else moments = { on: {}, since: {} };
    const lines = assembleLines(keys, moments.on), lv = legendLevels(counts, recalling, keys, lines);
    const on = vis && lv.show;
    const key = `${keys}|${on}|${lv.lines.map((l) => l.id + l.level[0]).join('')}`;
    if (key === last) return;
    last = key;
    el.classList.toggle('on', on);
    const pos = new Map(lv.lines.map((l, i) => [l.id, i])), level = Object.fromEntries(lv.lines.map((l) => [l.id, l.level]));
    const shown = new Set(lines.filter((l) => pos.has(l.id)).map((l) => `${l.id}|${l.caps.join('')}`));
    for (const r of rows) {
      const id = r.dataset.id, k = `${id}|${r.dataset.caps}`;
      r.classList.toggle('learned', level[id] === 'learned');
      if (shown.has(k)) {
        r.style.order = String(pos.get(id));
        win.clearTimeout?.(r._t);
        if (r.classList.contains('off')) { r.classList.remove('off'); void r.offsetWidth; }
        r.classList.remove('fade');
      } else if (!r.classList.contains('fade')) {
        r.classList.add('fade'); r._t = win.setTimeout?.(() => r.classList.add('off'), FADE_MS);
      }
    }
  }
  return api;
}
