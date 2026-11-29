// PRO's bezel (2026-11-28): a watch bezel round a round dial. A navy ring outside the face, fine graduation (minor ticks every 5°,
// majors every 10°), numerals every 30°, and a quiet foot (140°–220°) where values run along the curve. The ring, its ticks and its
// numerals are built once per size (a static layer); only the pointer, the bugs and the foot's numbers move, written when they change.
//   kind 'wind':    numerals 30 60 90 120 each side, the bow a cream triangle at 0 (a wind instrument's scale, port and starboard)
//   kind 'compass': numerals 03 06 … 33 (tens of degrees), north an amber triangle at 0 (north-up; the face keeps its N)
//   const bz = createProBezel({ host, kind });   host: the dial's element (position fixed or absolute; the ring overflows it)
//   bz.layout(facePx)                             the face's diameter: rebuild the static layer if it changed
//   bz.set({ on, pointer: deg | null, pointerLit, bugs: [{ deg, hollow, tone: 'amber' | 'cream' }], foot: [{ k, v, u, warn }] })
//   bz.el, bz.state, bz.dispose()
// The foot holds one value centred, or two side by side (left, right). Angles: degrees clockwise from the top of the dial.
export const BEZEL = Object.freeze({
  widthPx: 22,       // the ring's width outside the face (a 15 px numeral and its margins)
  numPx: 15,         // numerals and the foot's labels (the floor for any text)
  valPx: 17,         // the foot's numbers
  foot: Object.freeze([140, 220]),   // the quiet sector: no ticks, no numerals; the values run along it
  bugPx: 8,          // a bug's height from the face's edge into the ring
});

const NS = 'http://www.w3.org/2000/svg';
let bezelIds = 0;   // each bezel's own path ids
const rad = (d) => (d * Math.PI) / 180;
const f1 = (v) => (Math.round(v * 10) / 10).toString();
const CSS = `
.lk-bz{position:absolute;pointer-events:none;overflow:visible;stroke:none;fill:none;opacity:0;transition:opacity .25s linear;z-index:2}
.lk-bz.on{opacity:1}
.lk-bz .band{fill:none;stroke:rgb(var(--lk-brand-navy) / .94)}
.lk-bz .lip{fill:none;stroke:#9AA1A8;stroke-width:1.5px}
.lk-bz .hair{fill:none;stroke:rgb(var(--lk-cream) / .32);stroke-width:1px}
.lk-bz .tk{fill:none;stroke:rgb(var(--lk-cream) / .82);stroke-width:1px;stroke-linecap:butt}
.lk-bz .tk.mj{stroke-width:1.3px;stroke:rgb(var(--lk-cream) / .92)}
.lk-bz text{stroke:none;font-family:var(--lk-ui);font-weight:var(--lk-medium);fill:rgb(var(--lk-cream) / .92);font-variant-numeric:tabular-nums}
.lk-bz text.n{letter-spacing:.02em}
.lk-bz text.north{fill:rgb(var(--lk-amber));font-weight:var(--lk-semibold,600)}
.lk-bz .bow{fill:rgb(var(--lk-cream) / .95)}
.lk-bz .bow.north{fill:rgb(var(--lk-amber))}
.lk-bz .ft .k{fill:rgb(var(--lk-cream) / .8);letter-spacing:.06em}
.lk-bz .ft .u{fill:rgb(var(--lk-cream) / .8)}
.lk-bz .ft.warn tspan{fill:rgb(var(--lk-amber))}
.lk-bz .ptr{stroke-linecap:round;fill:none}
.lk-bz .ptr.u{stroke:rgb(var(--lk-brand-navy));stroke-width:4.4px}
.lk-bz .ptr.c{stroke:rgb(var(--lk-cream));stroke-width:2px}
.lk-bz .ptr.c.lit{stroke:rgb(var(--lk-amber))}
.lk-bz .bug{stroke:rgb(var(--lk-brand-navy));stroke-width:1px;stroke-linejoin:round}
.lk-bz .bug.amber{fill:rgb(var(--lk-amber))}
.lk-bz .bug.cream{fill:rgb(var(--lk-cream))}
.lk-bz .bug.hollow{fill:none;stroke:rgb(var(--lk-amber) / .75);stroke-width:1.3px}
.lk-bz [d=""]{display:none}
@media (prefers-reduced-motion:reduce){.lk-bz{transition:none}}
`;
export function ensureBezelCss(doc = globalThis.document) {
  if (!doc.getElementById('lk-bz-css')) { const st = doc.createElement('style'); st.id = 'lk-bz-css'; st.textContent = CSS; doc.head.appendChild(st); }
}

// the static layer's geometry (pure: the tests read it): ticks and numerals for a face of facePx
export function bezelLayout(kind, facePx) {
  const W = BEZEL.widthPx, R = facePx / 2, S = facePx + 2 * W, c = S / 2, ro = R + W, rm = R + W / 2;
  const nums = kind === 'compass' ? [30, 60, 90, 120, 240, 270, 300, 330].map((a) => ({ a, t: String(a / 10).padStart(2, '0') }))
    : [30, 60, 90, 120, 240, 270, 300, 330].map((a) => ({ a, t: String(a > 180 ? 360 - a : a) }));
  const [f0, f1_] = BEZEL.foot, inFoot = (a) => a > f0 && a < f1_;
  const ticks = [];
  for (let a = 0; a < 360; a += 5) {
    if (inFoot(a) || a % 30 === 0) continue;   // the numerals stand where the 30° ticks would
    ticks.push({ a, major: a % 10 === 0, r0: ro - 1.5, r1: ro - 1.5 - (a % 10 === 0 ? 5 : 3) });
  }
  return { S, c, R, ro, rm, W, nums, ticks };
}

export function createProBezel({ host, kind = 'wind', doc = globalThis.document } = {}) {
  ensureBezelCss(doc);
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('class', `lk-bz ${kind}`); svg.setAttribute('aria-hidden', 'true');
  host.appendChild(svg);
  let size = 0, G = null, on = false, footKey = '', ptrKey = '', bugKey = '';
  const mk = (tag, attrs = {}, parent = svg) => { const e = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent.appendChild(e); return e; };
  const P = (a, r) => [G.c + Math.sin(rad(a)) * r, G.c - Math.cos(rad(a)) * r];
  let ptrU = null, ptrC = null, bugEls = [], footG = null, footPaths = [];
  function build(px) {
    size = px; G = bezelLayout(kind, px);
    while (svg.firstChild) svg.firstChild.remove();
    const { S, c, R, ro, rm, W } = G;
    svg.setAttribute('viewBox', `0 0 ${f1(S)} ${f1(S)}`);
    Object.assign(svg.style, { left: `${-W}px`, top: `${-W}px`, width: `${S}px`, height: `${S}px` });
    mk('circle', { class: 'band', cx: c, cy: c, r: f1(rm), 'stroke-width': W });
    mk('circle', { class: 'lip', cx: c, cy: c, r: f1(ro - 0.75) });
    mk('circle', { class: 'hair', cx: c, cy: c, r: f1(R + 0.5) });
    let dm = '', dn = '';
    for (const t of G.ticks) { const [x0, y0] = P(t.a, t.r0), [x1, y1] = P(t.a, t.r1); const s = `M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}`; if (t.major) dm += s; else dn += s; }
    mk('path', { class: 'tk', d: dn }); mk('path', { class: 'tk mj', d: dm });
    for (const n of G.nums) { const [x, y] = P(n.a, rm); const e = mk('text', { class: 'n', x: f1(x), y: f1(y + BEZEL.numPx * 0.35), 'font-size': BEZEL.numPx, 'text-anchor': 'middle' }); e.textContent = n.t; }
    { const [a1, b1] = P(0, ro - 3), [a2, b2] = P(-3.4, ro - 12), [a3, b3] = P(3.4, ro - 12); mk('path', { class: kind === 'compass' ? 'bow north' : 'bow', d: `M${f1(a1)} ${f1(b1)}L${f1(a2)} ${f1(b2)}L${f1(a3)} ${f1(b3)}Z` }); }   // the bow, or north in amber
    // the foot's paths: run counter-clockwise (right to left over the bottom) so the text stands upright; one centred, or two halves
    const rt = rm + BEZEL.valPx * 0.24, [fa, fb] = BEZEL.foot, mid = (fa + fb) / 2;
    const arc = (a0, a1, id) => { const [x0, y0] = P(a1, rt), [x1, y1] = P(a0, rt); return mk('path', { id, d: `M${f1(x0)} ${f1(y0)} A${f1(rt)} ${f1(rt)} 0 0 0 ${f1(x1)} ${f1(y1)}`, style: 'fill:none;stroke:none' }); };
    const uid = `bz${++bezelIds}`;
    footPaths = [arc(fa, fb, `${uid}c`), arc(mid, fb, `${uid}l`), arc(fa, mid, `${uid}r`)];
    footG = mk('g', { class: 'ftg' });
    ptrU = mk('path', { class: 'ptr u', d: '' }); ptrC = mk('path', { class: 'ptr c', d: '' });
    bugEls = []; footKey = ptrKey = bugKey = '';
  }
  function drawFoot(foot) {
    const key = JSON.stringify(foot ?? []);
    if (key === footKey) return; footKey = key;
    while (footG.firstChild) footG.firstChild.remove();
    const list = foot ?? [], ids = list.length === 1 ? [footPaths[0]] : [footPaths[1], footPaths[2]];
    list.slice(0, 2).forEach((v, i) => {
      const t = mk('text', { class: `ft${v.warn ? ' warn' : ''}`, 'font-size': BEZEL.numPx }, footG), tp = mk('textPath', { href: `#${ids[i].id}`, startOffset: '50%', 'text-anchor': 'middle' }, t);
      const k = mk('tspan', { class: 'k' }, tp); k.textContent = `${v.k} `;
      const b = mk('tspan', { 'font-size': BEZEL.valPx }, tp); b.textContent = v.v;
      if (v.u) { const u = mk('tspan', { class: 'u' }, tp); u.textContent = ` ${v.u}`; }
    });
  }
  function drawPointer(deg, lit) {
    ptrC.classList.toggle('lit', !!lit);
    const key = deg == null ? '' : f1(deg);
    if (key === ptrKey) return; ptrKey = key;
    const d = deg == null ? '' : (() => { const [a, b] = P(deg, G.R - 7), [x, y] = P(deg, G.ro - 1.5); return `M${f1(a)} ${f1(b)}L${f1(x)} ${f1(y)}`; })();
    ptrU.setAttribute('d', d); ptrC.setAttribute('d', d);
  }
  function drawBugs(bugs) {
    const key = JSON.stringify((bugs ?? []).map((b) => [f1(b.deg), b.hollow ?? false, b.tone ?? 'amber']));
    if (key === bugKey) return; bugKey = key;
    for (const e of bugEls) e.remove(); bugEls = [];
    for (const b of bugs ?? []) {
      const h = BEZEL.bugPx, [tx, ty] = P(b.deg, G.R + 1 + h), [ax, ay] = P(b.deg - 4.4, G.R + 1), [bx, by] = P(b.deg + 4.4, G.R + 1);
      const cls = `bug ${b.hollow ? 'hollow' : b.tone ?? 'amber'}`;
      bugEls.push(mk('path', { class: cls, d: `M${f1(ax)} ${f1(ay)}L${f1(tx)} ${f1(ty)}L${f1(bx)} ${f1(by)}Z` }));
    }
    svg.insertBefore(ptrU, null); svg.insertBefore(ptrC, null);   // the pointer over the bugs
  }
  return {
    el: svg,
    layout(px) { if (px > 0 && Math.abs(px - size) > 0.5) build(px); },
    set({ on: o = false, pointer = null, pointerLit = false, bugs = [], foot = [] } = {}) {
      if (!G) return;
      if (!!o !== on) { on = !!o; svg.classList.toggle('on', on); }
      if (!on) return;
      drawPointer(pointer, pointerLit); drawBugs(bugs); drawFoot(foot);
    },
    get state() { return { on, size, pointer: ptrKey === '' ? null : +ptrKey, lit: !!ptrC?.classList.contains('lit'), bugs: bugKey ? JSON.parse(bugKey) : [], foot: footKey ? JSON.parse(footKey) : [] }; },
    dispose() { svg.remove(); },
  };
}
