// The loading page's words and its hold (owner, 2026-11-21: "a flash of the old menu card"; "the user always has text to read";
// on a phone, "add Velia to the Home Screen, or use a computer"). Installed by ui/loading.js, the
// page's first module, on the shell's progress line (#lk-load .lk-prog). The stage caption over the line is the text to read
// (ui/loading.js); the lake facts that ran under it left on 2026-11-24 (owner: nobody had the time to read a second line there) for the
// chart, one a visit (ui/chart/chartFact.js).
//   the advice     a phone (feature loadPhoneAdvice: the device profile's form) gets it as lines in the stage caption's own place
//                  under the bar, never a plate: the advice first, each line ADVICE_MIN_MS once with the caption's own fade (Add to
//                  Home Screen, then a computer; in the Home Screen app the computer line alone), then the stage caption's own
//                  lines (the load's real work, ui/loadLines.js). Meanwhile the slot is lent (psay data-lent: src/ui/loading.js keeps the
//                  stage captions in data-cap meanwhile). The hold waits until every line has had its turn once
//   the hold       the shell turns to data-state=home at the first frame, but the card's own layout (the desktop panel on the live
//                  map, the phone's card in its box: ui/chart/mapScreen.js sets data-map-card) arrives with Sail's UI chunk after it.
//                  Until then v1's big home card would paint (the old card's flash on a cold load: 11 s at 12 Mbit/s and 150 ms latency, no cache). While
//                  <html data-lk-hold> is set the card, its credits and the place label stay hidden, the golden still, the brand,
//                  the line, its caption (HOLD_LINE; a phone's advice lines instead) stay; the hold lifts when data-map-card is set (or at once with
//                  ?livechart=0, where no map comes), when the shell leaves home (a mode entered, a failure), or after HOLD_MAX_MS
//   const w = installLoadWords({ root, phone, waitMap });   w.release(why), w.dispose(), w.state()
export const ADVICE_MIN_MS = 3000;    // each advice line stands this long; the card may cover them only after every line had its turn
export const FADE_MS = 250;           // the caption's own swap (src/ui/loading.js line())
export const HOLD_MAX_MS = 20000;     // the hold never outlasts this from the first frame (a map that never comes)
export const HOLD_LINE = 'The chart · map and controls';   // the hold waits on Sail's UI chunk and the map's layout (ui/loadLines.js tone)
// each 60 characters or fewer a line (two lines at most on a sideways phone)
export const ADVICE = Object.freeze({
  tab: ['Add Velia to your Home Screen.', 'A demo. The full game is on a computer.'],   // short sentences; the second is the phone card's own line
  app: ['A demo. The full game is on a computer.'],
});
export const adviceLines = ({ standalone = false } = {}) => (standalone ? ADVICE.app : ADVICE.tab);

// when the hold may lift (pure): the map's layout is there (or none will come), every advice line has had its turn
// (adviceAt: when the first line took the slot, lines: how many)
export function holdDone({ mapSet = false, waitMap = true, adviceAt = null, lines = 1, now = 0, homeAt = null } = {}) {
  if (homeAt != null && now - homeAt >= HOLD_MAX_MS) return true;
  const advised = adviceAt == null || now - adviceAt >= lines * ADVICE_MIN_MS;
  return (mapSet || !waitMap) && advised;
}

const CSS = `#lk-load .lk-prog .lk-psay{width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;margin-left:auto;margin-right:auto;padding:.2em .75em;border-radius:8px;background:rgb(var(--lk-brand-navy) / .5)}   /* legible over the still's white sail */
html[data-lk-hold] #lk-load[data-state=home] .lk-prog{opacity:1}
html[data-lk-hold] #lk-load[data-state=home] .lk-brand{opacity:1}
html[data-lk-hold] #lk-load[data-state=home] .lk-bg{opacity:1!important}
html[data-lk-hold] #lk-load[data-state=home] :is(.lk-card,.lk-osm,.lk-plabel,.lk-tab,.lk-veil){visibility:hidden!important;opacity:0!important;animation:none!important}`;

export function installLoadWords({ root, phone = false, waitMap = true, standalone = () => false, doc = globalThis.document, reducedMotion = null,
  clock = { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t), now: () => performance.now() } } = {}) {
  const prog = root?.querySelector?.('.lk-prog');
  if (!prog || !doc) return null;
  const H = doc.documentElement;
  if (!doc.getElementById('lk-loadwords-css')) { const s = doc.createElement('style'); s.id = 'lk-loadwords-css'; s.textContent = CSS; doc.head.appendChild(s); }
  const say = root.querySelector('.lk-psay');
  const rm = reducedMotion ?? !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const fade = rm ? 0 : FADE_MS;
  let lines = [], turn = -1, adviceAt = null, homeAt = null, held = true, done = false, swapT = null;
  const timers = new Set();
  const later = (f, ms) => { const t = clock.set(() => { timers.delete(t); f(); }, ms); timers.add(t); return t; };
  H.dataset.lkHold = '1';
  H.dataset.lkWords = phone ? 'phone' : 'on';   // the caption slot may show (v2/index.html hides it on a touch screen until now)

  // the caption slot's swap, at the caption's own pace: fade out, the new words, fade in
  function swap(put) {
    if (swapT != null) { clock.clear(swapT); timers.delete(swapT); }
    say.classList.add('off');
    swapT = later(() => { swapT = null; put(); say.classList.remove('off'); }, fade);
  }
  function lend(text, { now = false } = {}) {
    if (!say.dataset.lent) { say.dataset.cap = say.textContent; say.dataset.lent = '1'; }
    if (now) { say.textContent = text; say.classList.remove('off'); } else swap(() => { say.textContent = text; });
  }
  function giveBack() {   // at the end: the caption's own words back in its place (the line has faded with the card)
    if (!say?.dataset.lent) return;
    if (swapT != null) { clock.clear(swapT); timers.delete(swapT); swapT = null; }
    const cap = say.dataset.cap ?? say.textContent;
    delete say.dataset.lent; delete say.dataset.cap; say.textContent = cap; say.classList.remove('off');
  }
  // the turns: each line ADVICE_MIN_MS, once; then the slot goes back to the stage caption (its newest line, kept in data-cap:
  // the load's real work, ui/loadLines.js), so a phone reads the advice first, then what the load is doing
  function step() {
    if (!held || done) return;
    turn += 1;
    if (turn >= lines.length) { if (say?.dataset.lent) swap(() => { const c = say.dataset.cap ?? say.textContent; delete say.dataset.lent; delete say.dataset.cap; say.textContent = c; }); return; }
    lend(lines[turn]);
    later(step, ADVICE_MIN_MS);
  }
  if (phone && say) {
    lines = adviceLines({ standalone: !!standalone() });
    turn = 0; lend(lines[0], { now: true });   // from the first line: the stage caption never shows on a phone
    adviceAt = clock.now();
    later(step, ADVICE_MIN_MS);
    later(check, lines.length * ADVICE_MIN_MS + 50);
  }

  function check() {
    if (!held || done) return;
    const st = root.dataset.state;
    if (st !== 'company' && st !== 'home') { release(st); return; }
    if (st !== 'home') return;
    if (homeAt == null) {
      homeAt = clock.now();
      holdSay();
      if (say) sayMo?.observe(say, { childList: true, characterData: true, subtree: true });   // the card's "Pick a mode" waits for the card
      later(check, HOLD_MAX_MS + 50);
    }
    if (holdDone({ mapSet: !!H.dataset.mapCard, waitMap, adviceAt, lines: lines.length, now: clock.now(), homeAt })) release('ready');
  }
  // the hold line: the caption's own slot (a phone's slot while still lent to the advice keeps it)
  function holdSay() { if (held && !done && say && !say.dataset.lent && say.textContent !== HOLD_LINE) { say.textContent = HOLD_LINE; say.classList.remove('off'); } }
  function release(why) {
    if (!held) return;
    sayMo?.disconnect();
    held = false; delete H.dataset.lkHold; api.why = why;
    later(dispose, 900);   // the words fade with the line (the shell's .lk-prog transition), then go
  }
  function dispose() {
    if (done) return;
    giveBack();
    done = true; held = false; delete H.dataset.lkHold;
    for (const t of timers) clock.clear(t); timers.clear();
    mo?.disconnect(); sayMo?.disconnect();
  }
  const mo = typeof MutationObserver === 'function' ? new MutationObserver(check) : null;
  const sayMo = typeof MutationObserver === 'function' ? new MutationObserver(holdSay) : null;
  mo?.observe(root, { attributes: true, attributeFilter: ['data-state'] });
  mo?.observe(H, { attributes: true, attributeFilter: ['data-map-card'] });
  const api = { why: null, release, dispose, check,
    state: () => ({ held, done, advice: say?.dataset.lent ? say.textContent : null, lines: [...lines], adviceAt, homeAt }) };
  return api;
}
