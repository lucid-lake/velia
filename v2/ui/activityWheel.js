// The activity wheel: held T (engine/activitySwitch.js) opens it at the screen's centre, a radial of five slots (one per activity in
// the table, engine/activities.js, in its order from the top, clockwise; the free slots drawn quiet and empty). The game runs on behind
// it under a light dim and blur. A slot lights by the mouse's direction from the centre (the cursor only; the look does not move: the
// layer takes the pointer while it is up), by the arrows, or by a click on it; the switch picks the lit slot when T is let go, or by
// 1–5 while T is held. Navy glass, cream ink, the lit slot amber and lifted, a thin cream bezel as the dials have.
// Pure geometry for node (slotAt, wheelPath); the DOM only when opened.
//   const W = createActivityWheel({ doc, win, onPick, onCancel })   W.open(rows, currentId, { click })   W.close()   W.lit → slot index | null
//   click: opened by the top bar's activity button, it stays up until a slot is clicked or tapped (onPick), a click outside one or Esc
//   (onCancel); held T picks on T's release instead. A click or tap picks the slot under it, lit or not (a finger has no hover)
//   mountActivityButton({ doc, current, listed, onOpen }) → { update(), el }: the top bar's one activity button (every bar .lk-view.nb),
//   the current activity's mark and name and the wheel glyph; hidden where one activity is listed (a phone)
//   W.move(d)   (the arrows: d = ±1 through the filled slots)   W.light(i)   W.isOpen   W.el
// the card's two activity marks (ui/chart/panelPlan.js MARKS vessel, tessie; a copy so the resident wheel does not pull the panel into the
// boot bundle: v2/tests/activity-switch.test.mjs holds the two equal)
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const MARKS = Object.freeze({
  vessel: ic('<path d="M11 3v14"/><path d="M12.2 4.2c3 2.6 5.2 6.4 5.9 10.8h-5.9z"/><path d="M9.8 6.8c-1.8 2.3-3.2 5.1-3.8 8.2h3.8z"/><path d="M3.5 17.5h17c-.9 2-2.7 3.2-4.8 3.2H8.3c-2.1 0-3.9-1.2-4.8-3.2z"/>'),
  tessie: ic('<path d="M14.6 17c-.1-4 .6-7.8 2.7-10 1-1.1 2.6-1.1 3.4-.1.5.6.2 1.4-.5 1.5l-1.5.3"/><path d="M3.6 17c.6-2.7 2-4.2 3.5-4.2s2.9 1.5 3.5 4.2"/><path d="M10.6 17c.5-1.9 1.4-2.9 2.3-2.9"/><path d="M2 20c1.3 0 2-.8 3.3-.8s2 .8 3.3.8 2-.8 3.3-.8 2 .8 3.3.8 2-.8 3.3-.8 2 .8 3.3.8" stroke-width="1.2" opacity=".6"/>'),
});

export const WHEEL = Object.freeze({ slots: 5, outer: 96, inner: 36, gapDeg: 2.4, labelR: 66, lift: 5, hubDead: 0.36, sizeVmin: 44, minPx: 280, maxPx: 440, inS: 0.14 });
const DEG = Math.PI / 180;
// slot i's centre angle (rad, 0 = up, clockwise)
export const slotAngle = (i, n = WHEEL.slots) => (i * 2 * Math.PI) / n;
// the slot a direction falls in: dx, dy from the centre (px, y down), r the wheel's radius in px; null in the hub
export function slotAt(dx, dy, r, n = WHEEL.slots) {
  if (Math.hypot(dx, dy) < r * WHEEL.hubDead) return null;
  let a = Math.atan2(dx, -dy); if (a < 0) a += 2 * Math.PI;   // 0 up, clockwise
  return Math.round(a / ((2 * Math.PI) / n)) % n;
}
// one slot's ring sector (svg path, viewBox -100..100)
export function wheelPath(i, n = WHEEL.slots, R = WHEEL.outer, r = WHEEL.inner) {
  const half = Math.PI / n - (WHEEL.gapDeg * DEG) / 2, c = slotAngle(i, n), a0 = c - half, a1 = c + half;
  const p = (rad, a) => `${(rad * Math.sin(a)).toFixed(2)} ${(-rad * Math.cos(a)).toFixed(2)}`;
  return `M${p(R, a0)}A${R} ${R} 0 0 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 0 0 ${p(r, a0)}Z`;
}

const CSS = `
.lk-awheel{position:fixed;inset:0;z-index:calc(var(--lk-z-page,12) - 1);display:grid;place-items:center;pointer-events:auto;cursor:default;
  background:radial-gradient(circle at 50% 50%,rgb(16 22 44 / .42) 0,rgb(16 22 44 / .22) 32vmin,rgb(16 22 44 / 0) 60vmin);opacity:0;transition:opacity .14s cubic-bezier(.2,0,0,1)}
.lk-awheel.on{opacity:1}
.lk-awheel[hidden]{display:none}
.lk-awheel .aw{--d:clamp(${WHEEL.minPx}px,${WHEEL.sizeVmin}vmin,${WHEEL.maxPx}px);position:relative;width:var(--d);height:var(--d);transform:scale(.86);transition:transform .14s cubic-bezier(.2,0,0,1)}
.lk-awheel.on .aw{transform:none}
.lk-awheel .blur{position:absolute;inset:-4%;border-radius:50%;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.lk-awheel svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.lk-awheel .rim{fill:none;stroke:rgb(239 230 210 / .55);stroke-width:1.1}
.lk-awheel .hub{fill:rgb(22 29 56 / .86);stroke:rgb(239 230 210 / .4);stroke-width:.8}
.lk-awheel .sl{fill:rgb(22 29 56 / .78);stroke:rgb(239 230 210 / .38);stroke-width:.7;transition:transform .1s cubic-bezier(.2,0,0,1),fill .1s}
.lk-awheel .sl.free{fill:rgb(22 29 56 / .42);stroke:rgb(239 230 210 / .16);stroke-dasharray:2 2.4}
.lk-awheel .sl.lit{fill:rgb(247 192 96);stroke:rgb(28 35 64 / .55)}
.lk-awheel .lb{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:.18em;color:rgb(239 230 210);font-family:var(--lk-font,system-ui);
  font-size:calc(var(--d) * .052);line-height:1.05;text-align:center;pointer-events:none;transition:transform .1s cubic-bezier(.2,0,0,1);text-shadow:0 1px 2px rgb(10 14 30 / .6)}
.lk-awheel .lb svg{position:static;width:calc(var(--d) * .1);height:calc(var(--d) * .1);fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.lk-awheel .lb b{font-weight:var(--lk-medium,500);letter-spacing:.02em}
.lk-awheel .lb .kc{display:inline-flex;align-items:center;justify-content:center;min-width:1.35em;height:1.35em;border:1px solid currentColor;border-radius:.22em;font-size:.72em;opacity:.85}
.lk-awheel .lb .now{font-size:.62em;letter-spacing:.14em;text-transform:uppercase;opacity:.8}
.lk-awheel .lb.lit{color:rgb(28 35 64);text-shadow:none}
.lk-awheel .hb{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:.25em;color:rgb(239 230 210);font-family:var(--lk-font,system-ui);font-size:calc(var(--d) * .045);pointer-events:none;text-align:center}
.lk-awheel .hb .kc{display:inline-flex;align-items:center;justify-content:center;min-width:1.5em;height:1.5em;border:1px solid currentColor;border-radius:.22em;font-size:.95em}
.lk-awheel .hb small{font-size:.78em;opacity:.78;letter-spacing:.04em}
@media (prefers-reduced-motion:reduce){.lk-awheel,.lk-awheel .aw,.lk-awheel .sl,.lk-awheel .lb{transition:none}.lk-awheel .aw{transform:none}}
`;

export function createActivityWheel({ doc = globalThis.document ?? null, win = globalThis.window ?? null, onPick = () => {}, onCancel = () => {} } = {}) {
  let el = null, rows = [], lit = null, open = false, hideT = null, click = false;
  const filled = () => rows.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
  function build() {
    if (el || !doc?.body) return el;
    if (!doc.getElementById('lk-awheel-css')) { const s = doc.createElement('style'); s.id = 'lk-awheel-css'; s.textContent = CSS; doc.head.appendChild(s); }
    el = doc.createElement('div'); el.className = 'lk-awheel'; el.hidden = true; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Activities');
    doc.body.appendChild(el);
    el.addEventListener('pointermove', (e) => { if (!open) return; const b = el.querySelector('.aw').getBoundingClientRect(), i = slotAt(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2), b.width / 2); self.light(i != null && rows[i] ? i : null); });
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
    el.addEventListener('click', (e) => {
      e.stopPropagation(); if (!open) return;
      const b = el.querySelector('.aw').getBoundingClientRect(), i = slotAt(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2), b.width / 2);
      const inside = Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2)) <= b.width / 2;
      if (inside && i != null && rows[i]) onPick(i); else onCancel();   // a free slot, the hub or outside the wheel: cancelled
    });
    el.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return el;
  }
  function paint(currentId) {
    const n = WHEEL.slots, path = (i) => wheelPath(i, n);
    const svg = `<svg viewBox="-100 -100 200 200" aria-hidden="true"><circle class="rim" r="${WHEEL.outer + 2.5}"/>${rows.map((r, i) => `<path class="sl${r ? '' : ' free'}" data-i="${i}" d="${path(i)}"/>`).join('')}<circle class="hub" r="${WHEEL.inner - 3}"/></svg>`;
    const labels = rows.map((r, i) => {
      if (!r) return '';
      const a = slotAngle(i, n), x = 50 + (WHEEL.labelR / 2) * Math.sin(a), y = 50 - (WHEEL.labelR / 2) * Math.cos(a);
      return `<div class="lb" data-i="${i}" role="option" aria-selected="false" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%">${MARKS[r.glyph] ?? ''}<b>${r.label}</b><span class="kc">${i + 1}</span>${r.id === currentId ? '<span class="now">now</span>' : ''}</div>`;
    }).join('');
    el.innerHTML = `<div class="aw"><div class="blur"></div>${svg}${labels}<div class="hb"><span class="kc">T</span><small>let go to pick</small></div></div>`;
  }
  const self = {
    get el() { return el; }, get isOpen() { return open; }, get lit() { return lit; }, get click() { return click; },
    open(list, currentId, { click: byClick = false } = {}) {
      if (!build()) return false;
      rows = Array.from({ length: WHEEL.slots }, (_, i) => list[i] ?? null);
      lit = null; click = !!byClick; paint(currentId);
      el.querySelector('.hb small').textContent = click ? 'pick one' : 'let go to pick';
      clearTimeout(hideT); el.hidden = false; open = true;
      win?.requestAnimationFrame ? win.requestAnimationFrame(() => el?.classList.add('on')) : el.classList.add('on');
      return true;
    },
    close() {
      if (!el) return; open = false; lit = null; el.classList.remove('on');
      clearTimeout(hideT); hideT = setTimeout(() => { if (!open && el) el.hidden = true; }, WHEEL.inS * 1000 + 20);
    },
    light(i) {
      lit = i != null && rows[i] ? i : null;
      if (!el) return lit;
      const n = WHEEL.slots;
      for (const s of el.querySelectorAll('.sl')) { const k = +s.dataset.i, on = k === lit; s.classList.toggle('lit', on); const a = slotAngle(k, n); s.setAttribute('transform', on ? `translate(${(WHEEL.lift * Math.sin(a)).toFixed(2)} ${(-WHEEL.lift * Math.cos(a)).toFixed(2)})` : ''); }
      for (const l of el.querySelectorAll('.lb')) { const k = +l.dataset.i, on = k === lit; l.classList.toggle('lit', on); l.setAttribute('aria-selected', String(on)); const a = slotAngle(k, n); l.style.transform = on ? `translate(calc(-50% + ${(WHEEL.lift / 2 * Math.sin(a)).toFixed(2)}%), calc(-50% + ${(-WHEEL.lift / 2 * Math.cos(a)).toFixed(2)}%))` : ''; }
      return lit;
    },
    move(d) { const f = filled(); if (!f.length) return null; const at = lit == null ? (d > 0 ? -1 : 0) : f.indexOf(lit); return self.light(f[(at + d + f.length) % f.length]); },
  };
  return self;
}

// ---- the top bar's activity button ----
const WHEEL_GLYPH = '<svg class="awg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v5.5M20.1 9.4l-5.2 1.7M17 18.9l-3.2-4.4M7 18.9l3.2-4.4M3.9 9.4l5.2 1.7"/></svg>';
export const activityButtonHtml = (row) => `<button type="button" class="xt" data-x="act" aria-haspopup="listbox" aria-label="Activity: ${row.label}. Switch activity (hold T)" data-tip="Switch activity (hold T)">${MARKS[row.glyph] ?? ''}<span class="w">${row.label}</span>${WHEEL_GLYPH}</button>`;
const BTN_CSS = `.lk-view.nb .xt[data-x=act]{gap:.4em}
.lk-view.nb .xt[data-x=act] svg{width:1.15em;height:1.15em;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.lk-view.nb .xt[data-x=act] .awg{width:.95em;height:.95em;opacity:.75;stroke-width:1.6}
.lk-view.nb .xt[data-x=act][hidden],.lk-view.nb .dv.act[hidden]{display:none!important}
html[data-tessie-play] .lk-view.nb .lay.full > .dv:not(.act):not(:has(+ .xt[data-x=cond])){display:none!important}   /* as her the mode and view buttons go: one rule between the activity and the conditions */`;
export function mountActivityButton({ doc = globalThis.document ?? null, current = () => null, listed = () => [], onOpen = () => {} } = {}) {
  const made = new WeakSet();
  let key = '';
  const self = {
    get el() { return doc?.querySelector?.('.lk-view.nb .xt[data-x=act]') ?? null; },
    update() {
      if (!doc?.querySelectorAll) return;
      if (!doc.getElementById('lk-actbtn-css')) { const st = doc.createElement('style'); st.id = 'lk-actbtn-css'; st.textContent = BTN_CSS; doc.head?.appendChild(st); }
      const row = current(), many = listed().length > 1;
      for (const bar of doc.querySelectorAll('.lk-view.nb .lay.full')) {
        if (made.has(bar)) continue;
        const fs = bar.querySelector('.xt[data-x=photo]') ?? bar.querySelector('.xt[data-x=fullscreen]') ?? bar.querySelector('.mn'); if (!fs || !row) continue;   // after Full (Cruise: after Photo)
        made.add(bar);
        const t = doc.createElement('span'); t.innerHTML = `<span class="dv act"></span>${activityButtonHtml(row)}`;
        const [dvEl, btn] = [...t.children];
        fs.after(dvEl, btn);
        btn.addEventListener('pointerdown', (e) => e.stopPropagation());
        btn.addEventListener('click', (e) => { e.stopPropagation(); btn.blur(); onOpen(); });
        key = '';
      }
      const k = `${row?.id}|${many}`;
      if (k === key) return;
      key = k;
      for (const btn of doc.querySelectorAll('.lk-view.nb .xt[data-x=act]')) {
        btn.hidden = !many; btn.previousElementSibling?.classList.contains('act') && (btn.previousElementSibling.hidden = !many);
        if (row) { const t = doc.createElement('span'); t.innerHTML = activityButtonHtml(row); const n = t.firstElementChild; btn.innerHTML = n.innerHTML; btn.setAttribute('aria-label', n.getAttribute('aria-label')); btn.dataset.act = row.id; }
      }
    },
  };
  return self;
}
