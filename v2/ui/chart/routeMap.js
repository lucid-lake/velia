// The route on the live chart (liveChart.js owns the canvas and the layout; this draws and keeps the route's part): the stops' pins and
// badges, each leg's label in the chart's quiet name style, and the route's slim pill at the bottom middle of the map. The layout
// rules are routeLabels.js's.
//   const R = createRouteLayer({ el, rgba, uiFont, nameSprite, sprites, dpr, inkForBox, ctlKeep, reduced, onPill })
//   per draw:   R.pins(g, v, rt, I, bg) → the pins' and badges' boxes
//               R.pill(rt, boat, { on, sc, ins, W, H, touch }) → the pill's box (chart px) or null
//               R.next(legs, opts, keep), R.rest(legs, opts, keep, lay, nById, labelBox) (hides the minor names a label covers)
//               R.draw(g, v, dt) → true while a label fades
//   R.stops, R.legs (the last draw's), R.state(), R.legAt(px, py) → a leg label's key, R.badgeAt(px, py, hit) → its group
import { ROUTE_UI, routeTotals, totalsText, clusterStops, layoutLegLabels } from './routeLabels.js';
import { fadeTo, INK } from './chartModel.js';

// the pill: the chart's paper with a navy hairline, Sail route the amber primary
export const ROUTE_CSS = `
.lkc .lkc-rt{position:absolute;z-index:1;display:flex;align-items:center;gap:8px;box-sizing:border-box;height:40px;padding:0 4px 0 14px;white-space:nowrap;
  color:#1c2340;background:rgb(228 218 198 / .96);border:1px solid rgb(28 35 64 / .4);border-radius:999px;box-shadow:0 4px 16px rgb(60 48 28 / .35);
  font:400 14px/1 var(--lk-ui);font-variant-numeric:tabular-nums;transform:translateX(-50%)}
.lkc .lkc-rt[hidden]{display:none}
.lkc .lkc-rt .t{margin-right:4px}
.lkc .lkc-rt button{appearance:none;min-height:30px;padding:0 12px;cursor:pointer;font:500 14px/1 var(--lk-ui);color:#1c2340;background:none;border:1px solid rgb(28 35 64 / .42);border-radius:999px}
.lkc .lkc-rt button[hidden]{display:none}
.lkc .lkc-rt button:hover{background:rgb(28 35 64 / .08)}
.lkc .lkc-rt button.go{background:rgb(247 192 96);border-color:rgb(28 35 64 / .55)}
.lkc .lkc-rt button.go:hover{background:rgb(236 174 66)}
.lkc .lkc-rt button:focus-visible{outline:2px solid #1c2340;outline-offset:2px}
.lkc[data-touch] .lkc-rt{height:48px;padding-left:12px;gap:6px}
.lkc[data-touch] .lkc-rt button{min-height:40px}
`;

const NAVY_REF = [28, 35, 64], CREAM_REF = [239, 230, 210];   // the measure's inks (any pair: the size is the same)

export function createRouteLayer({ el, rgba, uiFont, nameSprite, sprites, dpr, inkForBox, ctlKeep, reduced, onPill }) {
  // the pill (bottom middle, while a route exists): the totals, Sail route while planned, Clear
  const pillEl = el.ownerDocument.createElement('div'); pillEl.className = 'lkc-rt'; pillEl.hidden = true; pillEl.setAttribute('role', 'group'); pillEl.setAttribute('aria-label', 'Route');
  pillEl.innerHTML = '<span class="t" role="status"></span><button type="button" class="go" data-ra="go">Sail route</button><button type="button" data-ra="clear">Clear</button>';
  el.appendChild(pillEl);
  const pillT = pillEl.querySelector('.t'), pillGo = pillEl.querySelector('.go');
  pillEl.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (!b) return; e.stopPropagation(); onPill(b.dataset.ra === 'go' ? 'sailRoute' : 'endRoute'); });
  for (const ty of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) pillEl.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' });

  // the frame-to-frame state: the legs' last labels by key (hysteresis, side), the labels fading out, each one's alpha, the merged pairs
  let prev = new Map(), lay = [], groups = [], pillBox = null, pillText = '', pillW = 0, pillAt = '';
  const last = new Map(), alpha = new Map(), links = new Set();
  function sprite(text, ink, halo) {
    const key = `leg|${text}|${dpr()}|${ink.join(',')}|${halo.join(',')}`;
    let s = sprites.get(key);
    if (!s) { s = nameSprite(text, { fs: ROUTE_UI.fs, ink, dpr: dpr(), halo }); sprites.set(key, s); if (sprites.size > 200) sprites.delete(sprites.keys().next().value); }
    return s;
  }
  const measure = (t) => { const s = sprite(t, NAVY_REF, CREAM_REF); return { w: s.w, h: s.h }; };

  // the pins: a sailed stop dim; a lone stop ahead its numbered pin; stops whose pins would overlap one badge ("3–5")
  function pins(g, v, rt, I, bg) {
    const keep = [], P = [0, 0];
    groups = [];
    if (!rt?.pts?.length) return keep;
    const pts = rt.pts, from = rt.active ? Math.max(0, rt.leg ?? 0) : 0, r = ROUTE_UI.pinR;
    g.font = `500 11px ${uiFont}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const pin = (x, y, i, past) => {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = rgba(bg, past ? 0.5 : 0.85); g.fill(); g.lineWidth = 1.2; g.strokeStyle = I(past ? 0.4 : 0.9); g.stroke();
      g.fillStyle = I(past ? 0.5 : 0.95); g.fillText(String(i + 1), x, y + 0.5);
    };
    for (let i = 0; i < from; i++) { v.toPx(pts[i].x, pts[i].z, P); pin(P[0], P[1], i, true); }
    groups = clusterStops(pts, from, (x, z, o) => v.toPx(x, z, o), links);
    for (const sg of groups) {
      if (sg.n === 1) { pin(sg.x, sg.y, sg.first, false); keep.push([sg.x - r - 2, sg.y - r - 2, sg.x + r + 2, sg.y + r + 2]); continue; }
      const bw = Math.ceil(g.measureText(sg.label).width) + 14, bh = 16, x0 = sg.x - bw / 2, y0 = sg.y - bh / 2;
      g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, bw, bh, bh / 2); else g.rect(x0, y0, bw, bh);
      g.fillStyle = rgba(bg, 0.88); g.fill(); g.lineWidth = 1.2; g.strokeStyle = I(0.9); g.stroke();
      g.fillStyle = I(0.95); g.fillText(sg.label, sg.x, sg.y + 0.5);
      sg.w = bw; keep.push([x0 - 2, y0 - 2, x0 + bw + 2, y0 + bh + 2]);
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    return keep;
  }

  // the pill: bottom middle of the free map, moved left of the scale and north where they would meet (raised over them where
  // there is no room), its right edge clear of the control column → its box
  function pill(rt, boat, { on, sc, ins, W, H, touch }) {
    const tot = on && rt?.pts?.length ? routeTotals(rt, boat) : null;
    if (!tot) { if (!pillEl.hidden) { pillEl.hidden = true; pillText = ''; pillAt = ''; } pillBox = null; return null; }
    const txt = totalsText(tot), goOn = !tot.active;
    if (pillEl.hidden || txt !== pillText || pillGo.hidden === goOn) { pillT.textContent = txt; pillGo.hidden = !goOn; pillEl.hidden = false; pillText = txt; pillW = pillEl.offsetWidth || 260; }
    const ph = touch ? 48 : 40;
    let bottom = 14 + (ins.bottom ?? 0), cx = (ins.left + W - ins.right) / 2;
    if (cx + pillW / 2 > sc.nx - 12) {   // the scale and north at the foot: left of them where it fits, else over them
      if (sc.nx - 12 - pillW >= ins.left + 8) cx = sc.nx - 12 - pillW / 2; else bottom = Math.max(bottom, H - (sc.y - 32) + 6);
    }
    const y0 = H - bottom - ph, y1 = H - bottom;
    const right = Math.min(W - ins.right - 8, ...ctlKeep().filter((c) => c[1] < y1 && c[3] > y0).map((c) => c[0] - 4));
    if (cx + pillW / 2 > right) cx = right - pillW / 2;
    cx = Math.max(cx, ins.left + 8 + pillW / 2);
    const at = `${Math.round(cx)}|${Math.round(bottom)}`;
    if (at !== pillAt) { pillAt = at; pillEl.style.left = `${Math.round(cx)}px`; pillEl.style.bottom = `${Math.round(bottom)}px`; }
    pillBox = [cx - pillW / 2 - 4, y0 - 4, cx + pillW / 2 + 4, y1 + 4];
    return pillBox;
  }

  // the next leg's label, before the names (a start's name finds another of its spots, a lesser name gives way); then the rest,
  // longest first: never over a start's name, a major name or the lake's; a minor name under one is hidden
  function next(legs, opts, keep) {
    lay = layoutLegLabels(legs, { ...opts, measure, prev, hard: keep, only: 'next' });
    for (const l of lay) if (l.parts) keep.push(...l.parts);
  }
  function rest(legs, opts, keep, names, nById, labelBox) {
    if (legs.length > 1) {
      const hard = [], soft = [];
      for (const L of names) {
        if (!L.shown || !Number.isFinite(L.x)) continue;
        const n = nById.get(L.id); if (!n) continue;
        const b = labelBox(L, n);
        if (!n.must && !n.lake && !n.note && (n.cls !== 'A' || n.far || n.resort)) soft.push({ id: L.id, box: b }); else hard.push(b);
      }
      const more = layoutLegLabels(legs, { ...opts, measure, prev, hard: [...keep, ...hard], soft, only: 'rest' });
      const gone = new Set(more.flatMap((l) => l.covers ?? []));
      if (gone.size) for (const L of names) if (gone.has(L.id)) L.shown = false;
      for (const l of more) if (l.parts) keep.push(...l.parts);
      lay = [...lay, ...more];
    }
    prev = new Map(lay.map((l) => [l.key, l]));
  }
  // the labels: small caps in one ink with a faint rim of the other, the ink by the ground under each, fading over ROUTE_UI.fadeS; a
  // label going out is drawn where it last stood
  function draw(g, v, dt) {
    let fading = false;
    for (const l of lay) if (l.kind !== 'none') last.set(l.key, l);
    for (const [k, l] of last) {
      const on = !!prev.get(k) && prev.get(k).kind !== 'none', want = on ? 1 : 0, a = reduced() ? want : fadeTo(alpha.get(k) ?? 0, want, dt, ROUTE_UI.fadeS);
      if (a !== want) fading = true;
      if (a <= 0 && !on) { last.delete(k); alpha.delete(k); continue; }
      alpha.set(k, a);
      const [wx, wz] = v.toWorld(l.x, l.y), ink = inkForBox({ x: l.x, y: l.y, w: l.w, h: l.h, align: 'center' }, { id: `leg-${k}`, x: wx, z: wz, angle: (l.angle * 180) / Math.PI }, v), s = sprite(l.text, ink.ink, ink.halo);
      g.save(); g.globalAlpha = a * INK.water; g.translate(l.x, l.y); if (l.angle) g.rotate(l.angle); g.drawImage(s.cv, -s.w / 2, -s.h / 2, s.w, s.h); g.restore();
    }
    return fading;
  }
  const r1 = (q) => +q.toFixed(1);
  const boxOf = (ps) => [Math.min(...ps.map((b) => b[0])), Math.min(...ps.map((b) => b[1])), Math.max(...ps.map((b) => b[2])), Math.max(...ps.map((b) => b[3]))].map(r1);
  return {
    pins, pill, next, rest, draw,
    get stops() { return groups; },
    get legs() { return lay; },
    reset() { lay = []; groups = []; },
    legAt: (px, py) => lay.find((l) => l.parts?.some((b) => px >= b[0] && px <= b[2] && py >= b[1] && py <= b[3]))?.key ?? null,
    badgeAt: (px, py, hit) => groups.find((sg) => sg.n > 1 && Math.abs(sg.x - px) <= sg.w / 2 + 4 && Math.abs(sg.y - py) <= hit) ?? null,
    at: (px, py, hit) => groups.some((sg) => (sg.n > 1 ? Math.abs(sg.x - px) <= sg.w / 2 + 4 && Math.abs(sg.y - py) <= hit : Math.hypot(sg.x - px, sg.y - py) <= hit)),   // a stop ahead or a badge
    merged: (i) => groups.some((sg) => sg.n > 1 && i >= sg.first && i <= sg.last),
    state: () => ({
      legs: lay.map((l) => ({ key: l.key, i: l.i, next: l.next, kind: l.kind, ...(l.kind === 'none' ? {} : { text: l.text, x: r1(l.x), y: r1(l.y), w: Math.round(l.w), h: Math.round(l.h), angle: r1((l.angle * 180) / Math.PI), side: l.side, box: boxOf(l.parts), alpha: +(alpha.get(l.key) ?? 0).toFixed(3) }) })),
      stops: groups.map((sg) => ({ first: sg.first, last: sg.last, n: sg.n, label: sg.label, x: r1(sg.x), y: r1(sg.y) })),
      pill: pillEl.hidden ? null : { text: pillT.textContent, go: !pillGo.hidden, box: pillBox ? pillBox.map(r1) : null },
    }),
    destroy() { pillEl.remove(); },
  };
}
