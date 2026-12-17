// The glider game's words on screen (sim/glider/game.js plays the course): the HUD, top centre and only during a course, and the
// course's end card (ui/endCard.js, the glider's own card: its title the result, its line the medal and the best, Retry (R) and Next).
//   const hud = createCourseHud({ doc });   hud.show(course); hud.paint(view, goal); hud.hide(); hud.el
//   courseEndModel({ course, view, best, fresh, mode, free }) → the end card's model (endCard.js createEndCard show): course, its result, the
//     own tip (sim/flightCourses.js tip), the medal with the flight it was flown in (mode: 'arcade' or 'pro', said Arcade or Sim; bests are kept per flight) and the best (fresh:
//     this run set it), Retry (R), Next (the next course; free: a course begun through its start ring in free flight, back to free flight)
//   hudWords(course, view, goal) → { big, small, note }   pure: the HUD's three lines
//   clockWords(s) → '1:12.4' (under a minute: '48.2')      bestKey(course, craft, mode) → the settings' gliderBests key
//   resultWords(course, v) → '1:12.4' or '860 pts'
// The HUD: the clock (a ring run) or the score with its chain (×3, a proximity run), the gate count ("4 / 8"), and the next medal's
// mark to beat ("Gold 1:19.7"); a missed gate's line under it until it is flown through. The countdown's 3, 2, 1 in its place. No plate:
// cream type on the scene with a navy shadow, as the crash's word (ui/crashWord.js).
import { flightWord } from './crafts.js';

export const MEDAL_WORDS = Object.freeze({ gold: 'Gold', silver: 'Silver', bronze: 'Bronze', best: 'Best' });
export const clockWords = (s) => { const t = Math.max(0, s ?? 0), m = Math.floor(t / 60), r = t - 60 * m; return m ? `${m}:${r.toFixed(1).padStart(4, '0')}` : r.toFixed(1); };
export const bestKey = (course, craft, mode = 'arcade') => `${course}:${craft}:${mode}`;
const scoreWords = (n) => Math.round(n ?? 0).toLocaleString('en-US');
const valueWords = (course, v) => (course.type === 'ring' ? clockWords(v) : scoreWords(v));
// a result in a few words: a ring run's time, else its points ('1:12.4', '860 pts'; the menu card's course tiles)
export const resultWords = (course, v) => (course.type === 'ring' ? clockWords(v) : `${scoreWords(v)} pts`);

export function hudWords(course, view, goal) {
  const aim = goal ? `${MEDAL_WORDS[goal.medal]} ${valueWords(course, goal.value)}` : '';
  if (view.state === 'countdown') return { big: String(Math.max(1, Math.ceil(view.wait))), small: course.name, note: aim };
  if (course.type === 'ring') {
    return { big: clockWords(view.clock), small: `${Math.min(view.next + (view.state === 'end' ? 0 : 1), view.count)} / ${view.count}`, note: view.missed != null ? `Missed gate ${view.missed + 1}. Go back through it.` : aim };
  }
  if (course.type === 'prox') return { big: `${scoreWords(view.score)}${view.mult > 1 ? ` ×${view.mult}` : ''}`, small: view.next === 0 ? 'To the start banner' : 'Low and close', note: aim };
  return { big: clockWords(view.clock), small: 'Land on the rings', note: aim };
}

const CSS = `#lk-ghud{position:fixed;z-index:6;left:50%;top:var(--lk-cap-top,60px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;
  pointer-events:none;color:rgb(var(--lk-cream));text-shadow:0 1px 2px rgb(var(--lk-brand-navy) / .9),0 0 10px rgb(var(--lk-brand-navy) / .55);opacity:0;transition:opacity .3s var(--lk-ease,ease)}
#lk-ghud[data-on]{opacity:1}
#lk-ghud[hidden]{display:none}
#lk-ghud .b{font:500 var(--lk-fs-num,26px)/1 var(--lk-font);font-variant-numeric:tabular-nums;letter-spacing:.02em}
#lk-ghud .s{font:500 var(--lk-fs-caption,15px)/1.2 var(--lk-ui);letter-spacing:.08em;font-variant-numeric:tabular-nums}
#lk-ghud .n{font:400 var(--lk-fs-caption,15px)/1.2 var(--lk-ui);font-variant-numeric:tabular-nums;opacity:.85}
#lk-ghud .n:empty{display:none}`;

export function createCourseHud({ doc = globalThis.document } = {}) {
  if (!doc.getElementById('lk-ghud-css')) { const st = doc.createElement('style'); st.id = 'lk-ghud-css'; st.textContent = CSS; doc.head.appendChild(st); }
  const el = doc.createElement('div');
  el.id = 'lk-ghud'; el.hidden = true; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'off');
  el.innerHTML = '<div class="b"></div><div class="s"></div><div class="n"></div>';
  doc.body.appendChild(el);
  const [b, s, n] = el.children, last = { big: null, small: null, note: null };
  let course = null;
  const set = (node, k, v) => { if (last[k] !== v) { last[k] = v; node.textContent = v; } };
  return {
    el,
    show(c) { course = c; el.hidden = false; el.dataset.course = c.id; requestAnimationFrame(() => { if (course) el.dataset.on = ''; }); },
    paint(view, goal) { if (!course) return; const w = hudWords(course, view, goal); set(b, 'big', w.big); set(s, 'small', w.small); set(n, 'note', w.note); },
    hide() { course = null; delete el.dataset.on; el.hidden = true; last.big = last.small = last.note = null; },
  };
}

export function courseEndModel({ course, view, best = null, fresh = false, mode = 'arcade', free = false }) {
  const done = view.ended === 'finish', medal = view.medal;
  const title = course.type === 'ring' ? (done ? clockWords(view.result) : 'Down') : course.type === 'prox' ? `${scoreWords(view.result)} points` : view.result ? `${scoreWords(view.result)} points` : 'Missed the rings';
  const bestLine = best == null ? '' : fresh ? ' New best.' : ` Best ${valueWords(course, best)}.`;
  const fw = flightWord(mode), line = `${medal ? `${MEDAL_WORDS[medal]} medal, ${fw}.` : `No ${fw} medal yet.`}${bestLine}`;
  return { cause: 'glider', course: course.id, kicker: course.name, title, line, tip: course.tip, log: null, again: 'Retry (R)', others: [{ id: 'next', word: 'Next', label: free ? 'Free flight' : 'Next course' }] };
}
