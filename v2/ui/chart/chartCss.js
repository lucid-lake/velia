// The live chart's stylesheet (liveChart.js injects it once, with routeMap.js's ROUTE_CSS): the chart box, the controls, the layers switch, the card.
export const CSS = `
.lkc{position:relative;overflow:hidden;background:rgb(228 218 198);touch-action:none;user-select:none;-webkit-user-select:none;outline:none;-webkit-tap-highlight-color:transparent}
.lkc>canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* the chart's own controls and cards in the menu card's colours, by day and by night (the night's red inks are not the chart's): the
   paper (#E4DAC6) with a navy hairline and navy ink for a control, the amber fill with navy ink for what is primary or chosen */
.lkc,:root[data-lk-theme=night] .lkc{--lk-cream:28 35 64;--lk-brand-navy:228 218 198;--lk-amber:247 192 96;--lk-ink:rgb(28 35 64 / .96);--lk-ink-soft:rgb(28 35 64 / .86);
  --lk-ink-faint:rgb(28 35 64 / .82);--lk-rest:rgb(28 35 64 / .78);--lk-hair:rgb(28 35 64 / .5);--lk-glass:rgb(228 218 198 / .92);--lk-glass-dense:rgb(228 218 198 / .96);
  --lk-glass-edge:rgb(28 35 64 / .4);--lk-shade:60 48 28}
.lkc .lkc-card .go.go,.lkc .lkc-card .go.go:hover,.lkc .lkc-card .go.go:focus-visible{color:#1c2340;background:rgb(247 192 96);border-color:rgb(28 35 64 / .55)}
.lkc .lkc-card .go.go:hover{background:rgb(236 174 66)}
.lkc .lkc-card .go.go:focus-visible{outline:2px solid #1c2340;outline-offset:2px}
.lkc .lkc-card .say.say{color:#6f4800}   /* a refusal: the amber's dark brown on the paper (5.8:1) */
.lkc .lkp-boat{--lk-cream:239 230 210;--lk-brand-navy:28 35 64}   /* the boat drawn on the water keeps her cream on a navy rim */
.lkc[data-glass]{background:transparent}
.lkc:focus-visible{box-shadow:inset 0 0 0 2px rgb(var(--lk-cream) / .42)}
.lkc .lkc-card{position:absolute;z-index:2;box-sizing:border-box;width:220px;display:flex;flex-direction:column;gap:7px;padding:12px 14px 14px;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:var(--lk-line,1px) solid var(--lk-glass-edge);border-radius:14px;box-shadow:0 6px 24px rgb(var(--lk-shade) / .5)}
.lkc .lkc-card[hidden]{display:none}
.lkc .lkc-card[data-first=startNear]{width:256px}
.lkc .lkc-card .hd{display:flex;align-items:center;gap:8px}
.lkc .lkc-card .lg{display:inline-flex;align-items:center;gap:7px;color:var(--lk-ink)}
.lkc .lkc-card .lg:empty{display:none}
.lkc .lkc-card .t{font:500 15px/1.2 var(--lk-font);letter-spacing:.02em}
.lkc .lkc-card .w{font:400 15px/1.3 var(--lk-ui);color:var(--lk-ink-soft)}
.lkc .lkc-card .w:empty{display:none}
.lkc .lkc-card .go{appearance:none;align-self:flex-start;min-height:32px;font:500 15px/1 var(--lk-ui);color:rgb(var(--lk-amber));background:none;
  border:1px solid rgb(var(--lk-amber) / .95);border-radius:999px;padding:0 1em;cursor:pointer;letter-spacing:.01em}
.lkc .lkc-card .go[hidden]{display:none}
.lkc .lkc-card .go:hover,.lkc .lkc-card .go:focus-visible{background:rgb(var(--lk-amber) / .14);outline:none}
.lkc .lkc-card .say{font:italic 400 15px/1.3 var(--lk-ui);color:rgb(var(--lk-amber))}
.lkc .lkc-card .say:empty{display:none}
.lkc[data-touch] .lkc-card .go{min-height:44px}
.lkc .lkc-card .more{display:flex;flex-wrap:wrap;gap:2px 14px}
.lkc .lkc-card .more:empty{display:none}
.lkc .lkc-card .more button{appearance:none;background:none;border:0;padding:0;min-height:28px;cursor:pointer;font:500 15px/1 var(--lk-ui);color:var(--lk-ink-soft);
  text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgb(var(--lk-cream) / .35)}
.lkc .lkc-card .more button:hover,.lkc .lkc-card .more button:focus-visible{color:var(--lk-ink);outline:none;text-decoration-color:rgb(var(--lk-cream) / .8)}
.lkc[data-touch] .lkc-card .more button{min-height:44px}
.lkc>canvas{cursor:crosshair}
.lkc[data-drag]>canvas{cursor:grabbing}
.lkc .lkc-ctl{position:absolute;z-index:1;right:16px;bottom:52px;display:flex;flex-direction:column;align-items:center;gap:8px}
.lkc .lkc-zb{width:32px;height:32px;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;font:400 20px/1 var(--lk-ui);
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:50%}
.lkc .lkc-zb:hover,.lkc .lkc-zb:focus-visible{border-color:rgb(var(--lk-cream) / .6);outline:none}
.lkc[data-touch] .lkc-zb{width:44px;height:44px;font-size:24px}
.lkc .lkc-hint{position:absolute;z-index:1;right:64px;bottom:40px;white-space:nowrap;pointer-events:none;font:italic 400 15px/1 var(--lk-font);letter-spacing:.03em;
  color:rgb(28 35 64);text-shadow:0 0 1px rgb(239 230 210),0 0 2px rgb(239 230 210),0 0 4px rgb(239 230 210 / .95),0 0 7px rgb(239 230 210 / .8);opacity:0;transition:opacity .6s var(--lk-ease)}
.lkc .lkc-hint[data-on]{opacity:1}
.lkc[data-touch] .lkc-hint{bottom:18px}
.lkc .lkc-rc{position:static;width:32px;height:32px;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:50%}
.lkc .lkc-rc[hidden]{display:none}
.lkc .lkc-rc svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6}
.lkc .lkc-rc:hover,.lkc .lkc-rc:focus-visible{border-color:rgb(var(--lk-cream) / .6);outline:none}
.lkc[data-touch] .lkc-rc{width:44px;height:44px}
/* the controls (the layers switch, + and −, the recentre chip) take the colour of what is under them: navy glass and cream over the water,
   the chart's sand and navy over the land and the paper past the chart's edge (tintCtl: a depth read under each, a few a second) */
.lkc .lkc-ctl>[data-under=water]{color:rgb(239 230 210);background:rgb(28 35 64 / .9);border-color:rgb(239 230 210 / .3)}
.lkc .lkc-ctl>button[data-under=water]:is(:hover,:focus-visible){border-color:rgb(239 230 210 / .75)}
.lkc .lkc-ctl>[data-under=land]{color:#1c2340;background:rgb(228 218 198 / .96);border-color:rgb(28 35 64 / .35)}
.lkc .lkc-ctl>button[data-under=land]:is(:hover,:focus-visible){border-color:rgb(28 35 64 / .75)}
.lkc .lkc-ctl>*{transition:color .25s,background-color .25s,border-color .25s}
/* the lit choice: the thumb takes the ink (cream on navy, navy on sand), its icon the ground's colour */
.lkc .lkc-ctl>.lkc-lsw[data-under=water] button[aria-checked=true]{color:#1c2340}
.lkc .lkc-ctl>.lkc-lsw[data-under=land] button[aria-checked=true]{color:rgb(239 230 210)}
`;
