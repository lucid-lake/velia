// Live instrument surfaces only. Keep the shared home chart and Classic untouched.
// Match the chart selector's specificity when styling the in-game chart controls.
const sheet = ':is(#lk-load,.lk-view).nb .lk-cond.cc';

export const TOP_BAR_FINISH = `
.lk-view.nb{
  --rail-ink:239 230 210;
  --rail-lit:color-mix(in srgb,rgb(var(--lk-amber)) 45%,rgb(var(--rail-ink)));
  --rail-edge:rgb(var(--rail-ink) / .24);
  --rail-face:linear-gradient(165deg,rgb(255 255 255 / .065),transparent 38%),linear-gradient(rgb(6 18 34 / .4),rgb(6 16 31 / .69));
  --rail-shadow:inset 0 1px rgb(255 255 255 / .09),inset 0 -1px rgb(0 0 0 / .25),0 4px 14px rgb(5 10 21 / .25);
}
.lk-view.nb .isl{border-radius:9px;background:var(--rail-face),rgb(25 35 54 / .84);
  border-color:var(--rail-edge);box-shadow:var(--rail-shadow)}
.lk-view.nb .lay.full>button{color:rgb(var(--rail-ink));border-radius:5px;font-weight:400;letter-spacing:.025em}
.lk-view.nb .lay.full>button svg{stroke-width:1.45px}
.lk-view.nb .lay.full>button:not(.grp) svg{color:rgb(var(--rail-ink) / .85)}
.lk-view.nb .lay.full>button:is(:hover,:focus-visible){background:rgb(var(--rail-ink) / .09)}
.lk-view.nb .lay.full>button[aria-expanded=true]{color:var(--rail-lit);background:rgb(var(--rail-ink) / .095);
  box-shadow:inset 0 -1px var(--rail-lit)}
.lk-view.nb .lay .dv{height:43%;background:var(--rail-edge)}
.lk-view.nb .lay .dv:has(+ .grp):not(.act){opacity:.42}
.lk-view.nb .lay .xt.grp .ci{opacity:1;color:var(--rail-lit)}
.lk-view.nb .lay .xt.grp .cis{width:1.25em;height:1.25em;stroke-width:1.35px}
.lk-view.nb .xt.grp .cv{width:6px;height:6px;margin:-3px .9em 0 .28em;font-size:inherit;color:inherit;
  border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(45deg);overflow:hidden;text-indent:-10em;opacity:.78}
.lk-view.nb .xt.grp[aria-expanded=true] .cv{transform:rotate(225deg);margin-top:3px}
.lk-view.nb .lay .xt[data-x=cond] .ct{color:var(--rail-lit);font-weight:500;letter-spacing:.045em}
.lk-view.nb .lay .xt[data-x=cond] .ns{opacity:.75}

/* The selected row uses a check as well as colour. Leave the leading edge
   for the existing activity, view and craft illustrations. */
.lk-view.nb .lk-timepick,.lk-view.nb .lk-cond{
  background-image:var(--rail-face);border-radius:10px;border:1px solid var(--rail-edge);box-shadow:var(--rail-shadow)}
.lk-view.nb .lk-timepick{background-color:rgb(25 35 54 / .98);min-width:10.8em;padding:5px;
  max-height:calc(100dvh - var(--lk-sat,0px) - 88px);overflow-y:auto;overscroll-behavior:contain;color:rgb(var(--rail-ink))}
.lk-view.nb .lk-timepick button{flex:none;gap:.72em;padding:0 2.35em 0 .72em;border-radius:5px;letter-spacing:.02em;font-weight:400}
.lk-view.nb .lk-timepick button svg{stroke-width:1.5px;opacity:.82}
.lk-view.nb .lk-timepick button.on{background:rgb(var(--rail-ink) / .09);color:var(--rail-lit);font-weight:500}
.lk-view.nb .lk-timepick button.on svg{opacity:1}
.lk-view.nb .lk-timepick button.on::after{content:'';position:absolute;inset:50% .95em auto auto;width:5px;height:10px;
  border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-65%) rotate(45deg);pointer-events:none}
.lk-view.nb .lk-timepick button:not(.dead):hover{background:rgb(var(--rail-ink) / .14)}
.lk-view.nb .lk-timepick button:focus-visible{outline:1px solid var(--rail-lit);outline-offset:-2px}

/* Emphasise the instrument readings. Keep the face clear around the
   unselected symbols and reserve filled buttons for the current choice. */
${sheet}{--rule:rgb(var(--ink) / .17)}
${sheet} h3>span:first-child{font:500 15px/1.12 var(--lk-font);letter-spacing:.035em}
${sheet} h3 b,${sheet} .time-step button,${sheet} .fw{color:var(--rail-lit);opacity:1}
${sheet} .time-step{align-self:center}
${sheet} .arc .sa{stroke:var(--rail-lit);stroke-opacity:.76;fill:rgb(var(--lk-amber) / .055)}
${sheet} .arc .sun{fill:var(--rail-lit);stroke:none}
${sheet} .arc .fwb,${sheet} .arc .guide{stroke:var(--rail-lit)}
${sheet} .arc .guide{stroke-width:1;stroke-dasharray:2 2;opacity:.7}
${sheet} .arc .halo{fill:none;stroke:var(--rail-lit);stroke-width:1;opacity:.4}
${sheet} .moon .rb:not([aria-checked=true]),${sheet} .snd .rb{box-shadow:inset 0 0 0 1px rgb(var(--ink) / .23)}
${sheet} :is(.snd,.moon) .rb:not(:hover):not([aria-checked=true]){background:transparent}
${sheet} .wx:not([aria-checked=true]) .rb{box-shadow:none;background:transparent}
${sheet} .wx:not([aria-checked=true]):hover .rb{background:rgb(var(--ink) / .09)}
${sheet} .wx[aria-checked=true] .rb,${sheet} .moon .rb[aria-checked=true]{
  box-shadow:inset 0 1px 1px white,inset 0 -2px 2px rgb(76 57 28 / .19),0 2px 4px rgb(0 0 0 / .22)}
${sheet} .wx .rb svg{width:22px;height:22px}
${sheet} .wx .rb{transition:none}
${sheet} .wx .nm,${sheet} .lv .nm,${sheet} .mk{font:400 14px/1 var(--lk-ui);letter-spacing:.015em}
${sheet} .lv[aria-checked=true] .rg,${sheet} .rose .wa{color:var(--rail-lit)}
${sheet} .rose{background:radial-gradient(circle at 50% 52%,rgb(6 14 27 / .62) 0 44%,transparent 46%)}
${sheet} .lv{border-radius:5px}
${sheet} .lv:hover{background:rgb(var(--ink) / .075)}
${sheet} .lv[aria-checked=true]{background:linear-gradient(90deg,transparent,rgb(var(--ink) / .07))}
@media (prefers-reduced-motion:no-preference){
  .lk-view.nb :is(.lk-timepick,.lk-cond):not([hidden]){animation:lk-rail-in .14s ease-out}
  @keyframes lk-rail-in{from{opacity:0;translate:0 -3px}}
}
`;
