// The panel's rules (desktop and tablet: the card is the slim left panel over the live chart) and the phone box's, in one pure module:
// tools/loading_shell.py writes them into v2/index.html's first paint (<style id="lk-mapscreen-css">), so the card's first frame is
// already the panel, before or without any module.
// PANEL_ON: the panel's selector. Every page that is not a phone's card (data-map-card=box, data-f-phone-card=on) is the panel, so the
// first paint, a page whose map never mounted and a failed load all show it; mapScreen.js still sets data-map-card for its own logic.
export const PANEL_ON = 'html:not([data-map-card=box],[data-f-phone-card=on])';   // the specificity of html[data-map-card=panel], its old form
export const PANEL_W = '300px';   // the narrow panel at every window size (was clamp(300px, 26vw, 360px): 300 px was its narrow-window floor)

const P = `${PANEL_ON} #lk-load:not([data-pg])`;
// The first-paint shell owns the paper and masthead. Keep the panel layout independent of its paint.
export const PANEL_CSS = `#lk-load .lk-livechart{display:none;position:absolute;inset:0;z-index:1;pointer-events:auto}
#lk-load .lk-livechart:not([hidden]){display:block}
#lk-load[data-state=menu] .lk-livechart{opacity:0;transition:opacity .4s var(--lk-ease)}
#lk-load[data-state=menu][data-on] .lk-livechart{opacity:1}
#lk-load[data-state=menu][data-off] .lk-livechart{opacity:0;transition-duration:.45s}
#lk-load:is([data-state=out],[data-state=menu][data-off]) :is(.lk-livechart,.lk-livechart *){pointer-events:none!important}   /* the card on its way out: a press or a drag is the player's on the lake, not the fading map's */
#lk-load .lk-livechart[data-glass]{backdrop-filter:blur(14px) saturate(.8);-webkit-backdrop-filter:blur(14px) saturate(.8)}
${PANEL_ON} #lk-load .lk-card{z-index:3}   /* the pages (Keys, Setup, About) open on the big card: it stays above the map */
${PANEL_ON} #lk-load[data-pg] .lk-livechart :is(.lkc-ctl,.lkc-hint){visibility:hidden}
${P}{--lk-panel:${PANEL_W}}
${PANEL_ON} #lk-load{--lk-panel:${PANEL_W}}
${P} .lk-card{--cw:var(--lk-panel);--F:calc(var(--lk-panel) / 23.5);left:0;top:0;bottom:0;width:var(--lk-panel);height:auto;min-height:0;display:flex;flex-direction:column;border-radius:0;transform:none;z-index:3;
  border:0;box-shadow:none;background:var(--ivory);animation:lk-panelin .4s cubic-bezier(.2,0,0,1) both}
/* Keep the in-play scrim over the 3D world, below the chart and its lettering. */
${P}[data-state=menu]:has(> .lk-livechart:not([hidden])) .lk-veil{z-index:0}
/* The canvas already spans the left inset. A single wash on the chart keeps the relief
   registered as it moves. Leave ordinary paper when there is no map behind the type. */
${P} .lk-livechart:not([hidden]) ~ .lk-card{background:transparent}
${P} .lk-livechart::after{content:'';position:absolute;pointer-events:none;inset:0 auto 0 0;width:calc(var(--lk-panel) + 52px);
  background:
    radial-gradient(ellipse 100% 37% at 0 18%,#f4efdfab 68%,transparent),
    radial-gradient(ellipse 100% 42% at 0 92%,#f4efdfb8 70%,transparent),
    linear-gradient(90deg,#f4efdfdf,#f4efdfc9 46%,#f4efdf9e 64%,#f4efdf45 78%,transparent)}
${P} .lk-livechart:not([hidden]) ~ .lk-card::after{display:none}
${P} .lk-card .lk-word{color:#172844}
${P} .lk-card .lk-hero .hs2{color:#264366;opacity:1}
@keyframes lk-panelin{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
${P}[data-state=menu] .lk-card{animation:none;transform:translateX(-24px);transition:opacity .4s var(--lk-ease),transform .4s cubic-bezier(.2,0,0,1)}
${P}[data-state=menu][data-on] .lk-card{transform:none}
${P}[data-state=out] .lk-card{animation:none;transform:translateX(-24px);transition:opacity .4s var(--lk-ease),transform .4s cubic-bezier(.2,0,0,1)}
${P}[data-state=out][data-out-from=card]:not([data-strip=on]) .lk-card{animation:none}
${P} .lk-bp{display:none!important}
${P} .lk-card::before,${P} .lk-card::after{display:none}
${P} .lk-links{background:none}
${P} .lk-sheet{position:relative!important;inset:auto!important;flex:none;padding:1.5em 1.5em 0!important}
${P} .lk-word{font-size:2.5em}
${P} .lk-by{flex-wrap:wrap;gap:.4em .7em;white-space:normal;letter-spacing:.2em}
${P} .lk-row.lk-sum{order:3;margin-top:1.8em!important;padding:.45em .5em;justify-content:flex-start;text-align:left;font-size:max(1em,15px)}
${P} .lk-row.lk-sum .v{white-space:normal;overflow:visible}
${P} .lk-row.plan{order:4;margin-top:.8em}
${P} .lk-foot{margin:.25em 0 0;padding:.35em 0 .05em;gap:.4em}
${P} .lk-sup{padding:0 .6em 0 .45em!important;font-size:14px!important;gap:.3em;white-space:nowrap}
${P} .lk-foot .lk-gh,${P} .lk-card .lk-news .t{font-size:14px!important;letter-spacing:.03em!important}
${P} .lk-ver::before,${P} .lk-card .lk-news::before{margin:0 .22em!important}
${P} .lk-foot .lk-gh{padding:0 .2em!important}
${P} .lk-card .lk-news{padding:0!important}
${P} .lk-row .v.picks{width:100%}
${P} .lk-card .lk-pick{flex:1 1 0;justify-content:center;padding-left:.3em;padding-right:.3em}
${P} .lk-links{position:static!important;flex:1 1 auto;margin:0!important;padding:.9em 1.2em 1em;display:grid;grid-template-columns:repeat(4,auto);grid-template-rows:auto 1fr;justify-content:space-between;align-content:stretch;background:none}
${P} .lk-links .lk-foot{grid-column:1 / -1;align-self:end}
${P} .lk-card .lk-link{font-size:max(.9em,13px);letter-spacing:.12em;padding-left:.4em;padding-right:.4em}
${P} .lk-card .lk-link + .lk-link{padding-left:.4em}
@media (prefers-reduced-motion:reduce){${P} .lk-card,${P}[data-state=menu] .lk-card,${P}[data-state=out] .lk-card{animation:none;transform:none;transition:opacity .2s}}`;

// the box on a phone: the chart where the card's mini chart was (ui/phoneCard.js .lk-bp: left 12 px, top 100 px, the left of the thumb's column)
const PHONE = ':root[data-f-phone-card=on] #lk-load';
export const BOX_CSS = `html[data-map-card=box] #lk-load .lk-livechart{display:none;position:absolute;z-index:3;left:12px;right:auto;top:100px;bottom:12px;width:calc(100% - var(--lk-rc,34%) - 40px);border-radius:12px;overflow:hidden;
  border:1px solid rgb(var(--lk-cream) / .28);pointer-events:auto}
html[data-map-card=box] #lk-load .lk-livechart:not([hidden]){display:block}
${PHONE} .lk-card .lk-bp{display:none!important}
/* the map fades in over 0.3 s when it appears on the phone's card (the card's engraving is off there: ui/phoneCard.js, one chart on the card) */
html[data-map-card=box] #lk-load[data-state=home] .lk-livechart:not([hidden]){animation:lk-boxin .3s var(--lk-ease) both}
@keyframes lk-boxin{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){html[data-map-card=box] #lk-load[data-state=home] .lk-livechart:not([hidden]){animation:none}}`;
