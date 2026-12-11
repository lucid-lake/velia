// The crash's word: one large word across the screen while the replay runs (living/gliderCrash.js), naming what happened: "In the
// pines", "Splashdown", "Stalled", "Hard landing", "Sink behind the ridge" (ui/endCard.js CRASH_WORDS). Velia's own type (the brand's
// Jost, small caps' tracking) in cream over a soft navy fall at the foot of the frame; no red, no border, no glow, nothing to press.
// Always one line: a long word ("Sink behind the ridge") sizes down to the screen's width (Jost's capitals with the tracking run at
// most 0.8 em a letter), so it never wraps up over the pilot.
//   const w = createCrashWord({ doc });   w.show(word); w.hide(); w.text (the word shown, or null); w.el
const CSS = `
#lk-crashword{position:fixed;inset:0;z-index:29;display:flex;align-items:flex-end;justify-content:center;pointer-events:none;opacity:0;transition:opacity .45s var(--lk-ease,ease)}
#lk-crashword[data-on]{opacity:1}
#lk-crashword[hidden]{display:none}
#lk-crashword::before{content:"";position:absolute;inset:auto 0 0 0;height:46%;background:linear-gradient(180deg,rgb(var(--lk-brand-navy) / 0),rgb(var(--lk-brand-navy) / .42))}
#lk-crashword span{position:relative;margin:0 16px 13vh;font-family:var(--lk-font);font-weight:500;font-size:min(clamp(40px,8.4vw,128px),calc((100vw - 32px) / (var(--n,12) * .8)));
  line-height:1;letter-spacing:.08em;white-space:nowrap;text-transform:uppercase;text-align:center;color:rgb(var(--lk-cream))}
@media (prefers-reduced-motion: reduce){#lk-crashword{transition:none}}
`;

export function createCrashWord({ doc = globalThis.document } = {}) {
  if (!doc.getElementById('lk-crashword-css')) { const s = doc.createElement('style'); s.id = 'lk-crashword-css'; s.textContent = CSS; doc.head.appendChild(s); }
  const el = doc.createElement('div');
  el.id = 'lk-crashword'; el.hidden = true; el.setAttribute('role', 'status'); el.innerHTML = '<span></span>';
  doc.body.appendChild(el);
  let text = null;
  return {
    el,
    get text() { return text; },
    show(word) {
      text = word; el.firstChild.textContent = word; el.firstChild.style.setProperty('--n', String(word.length)); el.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (text) el.dataset.on = ''; }));
    },
    hide() { if (text == null) return; text = null; delete el.dataset.on; setTimeout(() => { if (text == null) el.hidden = true; }, 450); },
  };
}
