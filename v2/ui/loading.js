// The front door's first module (index.html loads it before main.js, as v1's index.html loads src/ui/loading.js): v1's
// loading screen as it is (src/ui/loading.js: the mark, the voyage bar, the stage captions, the hand-off to the home card),
// installed here instead of by v1's data-auto block, with v1's own gate rule (frontPlan.js frontGate), no v1 boat prefetch
// (v2 streams its own packed models after the first frame) and no attract reel (owner, 2026-11-13: noReel.js stands in for
// it: the mark thins onto the golden still, then the live lake; no staged first minute: a first visit gets the same door,
// the card with v1's welcome). main.js tells it the stages (window.__veliaLoading: stage,
// ready, dispose); the home card's logic arrives after the first frame (front.js through ui/m4.js) and the card goes live
// then. A capture (?headless=1, ?noload=1) gets the shell's no-op api: no card.
import './landscapeBoot.js';   // first (phones are landscape-only): the turned frame before any other module reads the screen
import { installLoading } from '../../src/ui/loading.js';
import { FLAGS } from '../../src/sim/core/flags.js';
import { frontGate, RESUME_KEY } from './frontPlan.js';
import { installNoReel } from './noReel.js';
import { installLoadBar } from './loadBar.js';
import { watchHand } from '../../src/ui/hand.js';
import { installHomeScreen } from './install.js';
import { parseV2Flags, liveChartOn } from '../engine/flags.js';
import { installLoadReportDoor } from './loadReportDoor.js';
import { installLoadWords } from './loadWords.js';   // a phone's advice lines in the caption's place, and the hold until the card's layout is there
import { lineFor, viewLine, createCaption, createViewCycle, viewFraction, viewNext, VIEW_WEIGHTS, coverWeights } from './loadLines.js';   // the caption's honest lines (the real stage, live counts) and the bar's measured weights
import { lmFacts } from '../engine/loadMarks.js';
import { feature } from '../../src/core/features.js';
import { installLoadStills } from './loadStills.js';   // one still per load: a start's signature, any still on a session's first load; a slow first load rotates the rest   // the load report (?loadreport=1, a long press on the bar or the version, Setup › Screen)

// the load's marks start here (engine/loadMarks.js): the page's first module; the recorder only with ?loadreport=1
if (typeof document !== 'undefined') installLoadReportDoor();

// the hand first (src/ui/hand.js): data-hand="touch" | "keys" on <html> before the card's first words are read
if (typeof document !== 'undefined') watchHand();
// the Home Screen launch (ui/install.js): the visit counted, Android's install dialog kept, the Menu card's row, the
// iPhone's card when it is due (never on a first visit, never in the Home Screen app)
if (typeof document !== 'undefined') installHomeScreen({ flag: parseV2Flags(location.search).install });
// the first card's words by the hand and the owner's rulings (2026-11-15), on the shell's markup (tools/loading_shell.py writes it
// for v1 too, so v2 sets them here): no mode lit before a tap ("I need the enter mode gone"; home.js pickToEnter keeps it so), and
// the start failure's line names the browsers that run v2 on any device (the no-WebGPU gate's list), not "desktop" ones
export const FAIL_LINE = 'Try Chrome or Edge, Safari 26, or Firefox 141 or later.';
export function shellWords(root) {
  if (!root) return;
  for (const b of root.querySelectorAll('.lk-pick')) b.setAttribute('aria-checked', 'false');
  const fail = root.querySelector('.lk-fail');
  if (fail?.firstChild?.nodeType === 3) {   // "Your browser can't run Velia." <br> "Try desktop …" <small>
    const br = fail.querySelector('br'), t = br?.nextSibling;
    if (t?.nodeType === 3) t.textContent = FAIL_LINE;
  }
}

const root = typeof document !== 'undefined' ? document.getElementById('lk-load') : null;
if (root) {
  let resumeAt = NaN;
  try { resumeAt = parseFloat(sessionStorage.getItem(RESUME_KEY) ?? ''); sessionStorage.removeItem(RESUME_KEY); } catch { /* no storage */ }
  const webdriver = !!navigator.webdriver;
  const off = document.documentElement.classList.contains('lk-nol');
  shellWords(root);
  const reel = off ? null : installNoReel({ root });   // a first visit and a returning one alike: no staged minute in v2
  const gate = frontGate({ flags: FLAGS, webdriver, resumeAt, now: Date.now() });
  const L = installLoading({ gate, home: true, prefetch: false, stageLines: false, reel });
  L.waitsForEntry = gate && !off;
  if (!off) {
    installLoadStills({ root, fireworks: feature('loadStillFireworks').on, automated: webdriver,
      reducedMotion: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches });
  }
  // the voyage bar's motion (loadBar.js: compositor-driven, a creep between the real milestones): the boot's stages and
  // ready reach it through the same api main.js already calls; start.js marks the gate (api.bar)
  if (!off && L && !L.off) {
    // the words under the line and the hold (loadWords.js): the old big card never paints before the panel or the phone card
    const phone = feature('loadPhoneAdvice').on;   // the form policy: a phone's advice lines first, and the phone's weights for the bar
    L.words = installLoadWords({ root, phone, waitMap: liveChartOn(location.search, true),
      standalone: () => document.documentElement.classList.contains('lk-standalone') || navigator.standalone === true });
    const bar = installLoadBar({ root, table: phone ? 'phone' : 'desk' });
    const { stage, ready, dispose } = L;
    // the caption (loadLines.js): each stage's line, its counters in place; a phone's advice holds the slot first (the lines
    // wait in data-cap, loadWords.js gives the newest back)
    const psay = root.querySelector('.lk-psay');
    // the caption's own swap (its fade, as src/ui/loading.js line()); a counter that lands during the fade waits for it, so a
    // stale line never comes back over a newer count
    const rm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let latest = null, fadeT = null;
    const put = (t, { fade }) => {
      latest = t;
      if (!psay) return;
      if (psay.dataset.lent) { psay.dataset.cap = t; return; }
      if (fadeT != null) return;
      if (!fade || rm) { psay.textContent = t; psay.classList.remove('off'); return; }
      psay.classList.add('off');
      fadeT = setTimeout(() => { fadeT = null; if (psay.dataset.lent) psay.dataset.cap = latest; else { psay.textContent = latest; psay.classList.remove('off'); } }, 250);
    };
    const cap = createCaption({ put });
    const counts = {};
    let at = null;
    const facts = () => ({ ...lmFacts(), ...counts });
    const mark0 = bar.mark;
    bar.mark = (name) => { mark0(name); const t = lineFor(name, facts()); if (t) { at = name; cap.show(t, name); } };   // start.js marks the gate here too
    { at = 'js'; cap.show(lineFor('js', {}), 'js'); }   // over the shell's first words (tools/loading_shell.py writes v1's)
    L.bar = bar;
    L.stage = (name, f) => { stage(name, f); bar.mark(name); };
    // main.js's live counts: tell('pipes', { built, n }), tell('terrain', { files, bytes }); the stage's line updates in place
    L.tell = (k, v) => { counts[k] = { ...counts[k], ...v }; if (at) { const t = lineFor(at, facts()); if (t && cap.key === at) cap.show(t, at); } };
    L.ready = () => { clearInterval(cycleT); cycleT = null; cap.dispose(); clearTimeout(fadeT); fadeT = null; ready(); bar.ready(); };
    // the first view's wait after the first frame (engine/firstView.js): the line sits at the share done (each check its measured
    // weight, a pending one's own count inside it: loadLines.js viewFraction) and glides toward the next real landing; the
    // caption takes the pending checks in turn, each with its live count ("The ground photo · 34/80 tiles · 8/11")
    // info: { landed, total, names, items: [{ name, done, total, unit }], cover } (main.js viewInfo; cover: compileCover's tier)
    const vw = VIEW_WEIGHTS[phone ? 'phone' : 'desk'];
    const cycle = createViewCycle();
    let vInfo = null, lastF = -1, lastNext = -1, cycleT = null;
    const viewCap = () => {
      if (!vInfo) return;
      const it = cycle.pick(vInfo.items ?? []);
      at = 'view'; cap.show(viewLine({ landed: vInfo.landed, total: vInfo.total, item: it }), it ? `view:${it.name}` : 'view');
    };
    L.view = (f, leftMs, info) => {
      if (info?.names) {
        vInfo = info; cycle.setOrder(info.names);
        const w = coverWeights(vw, info.cover), fr = viewFraction(info, w), nx = viewNext(fr, info, w);
        if (Math.abs(fr - lastF) > 1e-3 || Math.abs(nx - lastNext) > 1e-3) { lastF = fr; lastNext = nx; bar.view(fr, leftMs, nx); }
        viewCap();
        cycleT ??= setInterval(viewCap, 400);   // the turn moves on even when no count does
        return;
      }
      bar.view(f, leftMs, info?.total ? Math.min(1, (info.landed + 1) / info.total) : null);
      if (info) { at = 'view'; cap.show(viewLine(info), 'view'); }
    };
    L.dispose = () => { clearInterval(cycleT); cycleT = null; cap.dispose(); clearTimeout(fadeT); bar.stop(); L.words?.dispose(); return dispose(); };
  }
}
