// The Logbook as a bound book (v2/ui/book.js): its sheet. Two skins of one look, swapped by re-pointing the tokens as the live
// chart swaps its controls to sand (ui/chart/liveChart.js): sand paper with navy ink over the Menu card and the chart, navy pages
// with cream ink over the live lake. Only the palette changes; the layout, the type and the ribbon stay. Every size is a multiple
// of --s (set by the book's layout from the window), so the book reflows when the window is resized; data type never drops below
// 13 px.
export const BOOK_CSS = `
@font-face{font-family:'Jost';font-style:normal;font-weight:300 500;font-display:swap;src:url(/fonts/jost-latin.woff2) format('woff2')}
@font-face{font-family:'Velia Sub A';font-style:normal;font-weight:400 700;font-display:swap;src:url(/fonts/sub/fraunces-soft.woff2) format('woff2')}
@font-face{font-family:'Velia Script';font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/pinyon-script-400.woff2) format('woff2')}
@font-face{font-family:'Velia SC';font-style:normal;font-weight:600;font-display:swap;src:url(/fonts/cormorant-sc-600.woff2) format('woff2')}
@font-face{font-family:'Velia Hand';font-style:italic;font-weight:400;font-display:swap;src:url(/fonts/libre-baskerville-italic-latin.woff2) format('woff2')}
.lk-log.lb{--s:1;--lb-t:.25s;position:fixed;inset:0;z-index:var(--lk-z-page);pointer-events:none;user-select:none;
  font:400 max(13px,calc(13px*var(--s)))/1.35 'Jost',var(--lk-ui,system-ui),sans-serif;letter-spacing:.01em;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
/* the skins: one set of tokens each */
.lb,.lb[data-skin=sand]{--lb-board:#E4DAC6;--lb-edge:rgb(28 35 64/.55);--lb-paper:#F6F1E7;--lb-paper2:#EFE6D2;--lb-ink:#1C2340;--lb-soft:rgb(28 35 64/.74);
  --lb-faint:rgb(28 35 64/.42);--lb-rule:rgb(46 108 178/.26);--lb-col:rgb(46 108 178/.34);--lb-margin:rgb(176 122 42/.6);--lb-stamp:#2E6CB2;--lb-stampbg:rgb(46 108 178/.07);
  --lb-tab:#E4DAC6;--lb-tabink:#1C2340;--lb-tabc:#C6E6EA;--lb-tabcink:#1C2340;--lb-shadow:0 18px 50px rgb(40 30 10/.38),0 2px 6px rgb(40 30 10/.25);--lb-gutter:rgb(60 48 28/.22);
  --lb-focus:rgb(28 35 64/.8)}
.lb[data-skin=navy]{--lb-board:#131932;--lb-edge:rgb(239 230 210/.28);--lb-paper:#1C2340;--lb-paper2:#20294A;--lb-ink:#EFE6D2;--lb-soft:rgb(239 230 210/.76);
  --lb-faint:rgb(239 230 210/.4);--lb-rule:rgb(239 230 210/.12);--lb-col:rgb(239 230 210/.2);--lb-margin:rgb(247 192 96/.45);--lb-stamp:#C6E6EA;--lb-stampbg:rgb(198 230 234/.06);
  --lb-tab:#1C2340;--lb-tabink:#EFE6D2;--lb-tabc:#214888;--lb-tabcink:#EFE6D2;--lb-shadow:0 18px 50px rgb(0 0 0/.55),0 2px 6px rgb(0 0 0/.4);--lb-gutter:rgb(0 0 0/.45);
  --lb-focus:rgb(239 230 210/.85)}
.lb-book{position:absolute;left:0;top:0;width:760px;height:520px;color:var(--lb-ink);opacity:0;transform:translateY(calc(10px*var(--s)));
  transition:opacity .32s var(--lk-ease,ease),transform .32s var(--lk-ease,ease),color var(--lb-t) ease}
.lb[data-state=open] .lb-book,.lb[data-state=opening] .lb-book{opacity:1;transform:none;pointer-events:auto}
.lb-book:focus{outline:none}
.lb-cover{position:absolute;inset:0;background:var(--lb-board);border-radius:calc(7px*var(--s));box-shadow:var(--lb-shadow),inset 0 0 0 1px var(--lb-edge);transition:background-color var(--lb-t) ease}
.lb-spread{position:absolute;inset:calc(8px*var(--s));display:flex;border-radius:calc(3px*var(--s));overflow:hidden;perspective:1800px}
.lb-page{position:relative;flex:1 1 0;min-width:0;display:flex;flex-direction:column;background:var(--lb-paper);padding:calc(14px*var(--s)) calc(14px*var(--s)) 0 calc(26px*var(--s));
  box-sizing:border-box;overflow:hidden;transition:background-color var(--lb-t) ease}
.lb-page.left{box-shadow:inset calc(-14px*var(--s)) 0 calc(18px*var(--s)) calc(-12px*var(--s)) var(--lb-gutter)}
.lb-page.right{box-shadow:inset calc(14px*var(--s)) 0 calc(18px*var(--s)) calc(-12px*var(--s)) var(--lb-gutter)}
.lb-page.one{box-shadow:inset calc(12px*var(--s)) 0 calc(14px*var(--s)) calc(-10px*var(--s)) var(--lb-gutter)}
.lb-page::after{content:'';position:absolute;top:0;bottom:0;left:calc(18px*var(--s));width:1px;background:var(--lb-margin);pointer-events:none}
.lb-page.blank{background-image:repeating-linear-gradient(to bottom,transparent 0 calc(25px*var(--s)),var(--lb-rule) calc(25px*var(--s)) calc(26px*var(--s)));background-position:0 calc(60px*var(--s))}
.lb-ph{flex:none;display:flex;align-items:baseline;gap:calc(10px*var(--s));min-height:calc(30px*var(--s));margin-bottom:calc(8px*var(--s));padding-right:max(34px,calc(36px*var(--s)))}
.lb-script{font:400 calc(28px*var(--s))/1 'Velia Script','Snell Roundhand',Georgia,serif;letter-spacing:0;white-space:nowrap}
.lb-sc{font:600 max(13px,calc(14px*var(--s)))/1 'Velia SC',Georgia,serif;letter-spacing:.08em;color:var(--lb-soft);margin-left:auto;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}.lb[data-pw=narrow] .lb-script{font-size:calc(24px*var(--s))}.lb[data-pw=narrow] .lb-sc{font-size:max(12.5px,calc(12.5px*var(--s)));letter-spacing:.04em}
.lb-h{margin:0;font:500 calc(19px*var(--s))/1.2 'Velia Sub A',Georgia,serif;letter-spacing:.005em;white-space:nowrap}
.lb-h i{font:400 max(13px,calc(13px*var(--s))) 'Jost',sans-serif;color:var(--lb-soft);font-style:normal;margin-left:calc(8px*var(--s));letter-spacing:.04em}
.lb-hand{font:italic 400 max(13px,calc(13px*var(--s)))/1.5 'Velia Hand',Georgia,serif;color:var(--lb-ink)}
.lb-body{position:relative;flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--lb-col) transparent}
.lb-foot{flex:none;display:flex;justify-content:space-between;align-items:center;gap:calc(10px*var(--s));height:calc(30px*var(--s));font-size:max(13px,calc(12.5px*var(--s)));color:var(--lb-soft);letter-spacing:.03em;white-space:nowrap}
.lb-foot > span:first-child{overflow:hidden;text-overflow:ellipsis}
.lb-pg{display:inline-flex;align-items:center;gap:calc(4px*var(--s))}
.lb-pv{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:calc(24px*var(--s));height:calc(24px*var(--s));border-radius:50%;color:var(--lb-ink);font-size:calc(17px*var(--s));line-height:1}
.lb-pv:hover{background:var(--lb-stampbg)}
.lb-pv[aria-disabled=true]{opacity:.35;cursor:default}
.lb-kh{color:var(--lb-soft)}
:root[data-hand=touch] .lb-kh{display:none}
.lb-close{all:unset;position:absolute;top:calc(14px*var(--s));right:calc(16px*var(--s));z-index:4;display:inline-flex;align-items:center;justify-content:center;
  width:calc(30px*var(--s));height:calc(30px*var(--s));border-radius:50%;color:var(--lb-soft);font:300 calc(22px*var(--s))/1 'Jost',sans-serif;cursor:pointer}
.lb-close:hover{color:var(--lb-ink);background:var(--lb-stampbg)}
:root[data-hand=touch] .lb-close{width:44px;height:44px;top:calc(6px*var(--s));right:calc(8px*var(--s))}
.lb button:focus-visible,.lb [tabindex]:not(.lb-book):focus-visible{outline:2px solid var(--lb-focus);outline-offset:2px}
/* the log table: Time · Place · Wind · Course · Remarks */
table.lb-log{width:100%;border-collapse:collapse;table-layout:fixed}
table.lb-log th{white-space:nowrap;font:600 max(12.5px,calc(12.5px*var(--s)))/1 'Velia SC',Georgia,serif;letter-spacing:.03em;color:var(--lb-soft);text-align:left;padding:0 calc(4px*var(--s)) calc(7px*var(--s));overflow:hidden;border-bottom:1.5px solid var(--lb-col)}
table.lb-log td{height:calc(30px*var(--s));padding:0 calc(4px*var(--s));border-bottom:1px solid var(--lb-rule);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
table.lb-log td+td,table.lb-log th+th{border-left:1px solid var(--lb-col)}
table.lb-log td.rm{font:italic 400 max(13px,calc(13px*var(--s)))/1 'Velia Hand',Georgia,serif}
table.lb-log col.c-t{width:max(46px,calc(44px*var(--s)))}table.lb-log col.c-p{width:28%}table.lb-log col.c-w{width:max(54px,calc(52px*var(--s)))}table.lb-log col.c-c{width:max(40px,calc(38px*var(--s)))}.lb[data-pw=wide] table.lb-log col.c-w{width:max(66px,calc(64px*var(--s)))}.lb[data-pw=wide] table.lb-log col.c-c{width:max(62px,calc(60px*var(--s)))}.lb[data-pw=wide] table.lb-log col.c-t{width:max(52px,calc(50px*var(--s)))}
table.lb-log th .u{font:400 max(12px,calc(11px*var(--s))) 'Jost',sans-serif;letter-spacing:.02em;text-transform:none}
table.lb-log td.rm,table.lb-log td:nth-child(2){white-space:normal;line-height:1.15;padding-top:calc(3px*var(--s));padding-bottom:calc(3px*var(--s));overflow-wrap:break-word}
.lb-none{color:var(--lb-soft);padding-top:calc(10px*var(--s))}
/* the chart sketch */
.lb-sketch{position:relative;border:1px solid var(--lb-col);border-radius:2px;background:var(--lb-stampbg);color:var(--lb-ink)}
.lb-sketch svg{display:block;width:100%;height:100%}
.lb-sketch .shore{stroke:currentColor;fill:none;stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round;opacity:.8;vector-effect:non-scaling-stroke}
.lb-sketch .isle{stroke:currentColor;fill:none;stroke-width:1.1;vector-effect:non-scaling-stroke}
.lb-sketch .trk{stroke:var(--lb-stamp);fill:none;stroke-width:2;stroke-dasharray:5 4;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.lb-sketch .trk.old{stroke:currentColor;opacity:.32;stroke-width:1.2;stroke-dasharray:2 4}
.lb-sketch .trk.other{opacity:.5;stroke-width:1.4}
.lb-sketch .pl{fill:var(--lb-ink)}
.lb-sketch .pl.no{fill:none;stroke:var(--lb-ink);stroke-width:1;opacity:.5;vector-effect:non-scaling-stroke}
.lb-sketch .boat{fill:var(--lb-stamp)}
.lb-sketch text{font:italic 400 11px 'Velia Hand',Georgia,serif;fill:currentColor}
.lb-sketch text.sc{font:600 11px 'Velia SC',Georgia,serif;opacity:.75;font-style:normal}
.lb-note{margin-top:calc(12px*var(--s));border-left:2px solid var(--lb-margin);padding-left:calc(10px*var(--s))}
.lb-moved{margin-top:calc(10px*var(--s));color:var(--lb-soft)}
.lb-sig{font:400 calc(22px*var(--s))/1 'Velia Script','Snell Roundhand',Georgia,serif;color:var(--lb-soft);margin-top:calc(2px*var(--s))}
/* the stamps: places and moments */
.lb-stamps{display:grid;grid-template-columns:repeat(var(--cols,1),minmax(0,1fr));gap:calc(12px*var(--s)) calc(16px*var(--s));padding:calc(4px*var(--s)) calc(8px*var(--s)) calc(4px*var(--s)) 0}
.lb-st{display:flex;gap:calc(12px*var(--s));align-items:center;min-width:0}
.lb-stamp{position:relative;flex:0 0 calc(104px*var(--s));height:calc(70px*var(--s));box-sizing:border-box;padding:calc(8px*var(--s));background:var(--lb-paper2);
  border:2px dotted var(--lb-paper);box-shadow:0 0 0 1px var(--lb-col);outline:1.5px solid var(--lb-stamp);outline-offset:calc(-6px*var(--s));transition:background-color var(--lb-t) ease}
.lb-stamp svg{width:100%;height:100%;display:block}
.lb-stamp path{stroke:var(--lb-stamp);fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.lb-stamp img{position:absolute;inset:calc(6px*var(--s));width:calc(100% - 12px*var(--s));height:calc(100% - 12px*var(--s));object-fit:cover;display:block;border-radius:1px}
.lb-st.no .lb-stamp{outline:1.5px dashed var(--lb-faint);background:transparent}
.lb-st.no .lb-stamp path{stroke:var(--lb-faint);stroke-width:2.2}
.lb-cancel{position:absolute;right:calc(-8px*var(--s));top:calc(-10px*var(--s));width:calc(48px*var(--s));height:calc(48px*var(--s));border-radius:50%;border:1.6px solid var(--lb-stamp);color:var(--lb-stamp);
  display:flex;flex-direction:column;align-items:center;justify-content:center;font:600 calc(10.5px*var(--s))/1.05 'Velia SC',Georgia,serif;letter-spacing:.06em;transform:rotate(-14deg);opacity:.9;pointer-events:none}
.lb-cancel b{font:600 calc(15px*var(--s))/1 'Velia SC',Georgia,serif}
.lb-stx{min-width:0}
.lb-stx .n{font:500 calc(15px*var(--s))/1.2 'Velia Sub A',Georgia,serif}
.lb-stx .w,.lb-sk .w{display:block;margin-top:calc(2px*var(--s));color:var(--lb-soft);line-height:1.3}
.lb-stx .s{margin-top:calc(3px*var(--s));color:var(--lb-soft)}
.lb-stx .s.lb-hand{color:var(--lb-soft)}
.lb-st.no .lb-stx .n{color:var(--lb-soft)}
.lb-snd{display:inline-flex;gap:calc(5px*var(--s));align-items:center;margin-top:calc(4px*var(--s));font-weight:500;color:var(--lb-ink);border:1px solid var(--lb-col);border-radius:calc(10px*var(--s));padding:calc(1px*var(--s)) calc(8px*var(--s))}
/* seamanship: a small drawing, the name, the skipper's pencilled note */
.lb-sea{display:flex;flex-direction:column;gap:calc(8px*var(--s));padding-right:calc(6px*var(--s))}
.lb-sk{display:grid;grid-template-columns:calc(70px*var(--s)) minmax(0,1fr);column-gap:calc(12px*var(--s));align-items:center;min-height:calc(48px*var(--s));border-bottom:1px solid var(--lb-rule);padding-bottom:calc(6px*var(--s))}
.lb-sk svg{width:calc(70px*var(--s));height:calc(44px*var(--s));display:block}
.lb-sk path{stroke:var(--lb-stamp);fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.lb-sk.no path{stroke:var(--lb-faint);stroke-width:2.4}
.lb-sk .n{font:500 calc(15px*var(--s))/1.2 'Velia Sub A',Georgia,serif}
.lb-sk.no .n{color:var(--lb-soft)}
.lb-sk .lb-hand{display:block;margin-top:calc(1px*var(--s))}
.lb-sk .sg{font-family:'Velia Script',Georgia,serif;font-style:normal;font-size:calc(17px*var(--s));color:var(--lb-soft);margin-left:.4em}
.lb-chip{display:inline-block;font-weight:500;letter-spacing:.04em;color:var(--lb-soft);border:1px solid var(--lb-col);border-radius:calc(9px*var(--s));padding:0 calc(7px*var(--s));margin-left:calc(6px*var(--s))}
/* rows: words, corners, bounty, skills, facts */
.lb-rows{display:flex;flex-direction:column;padding-right:calc(6px*var(--s))}
/* the Boats tab: an entry is a side sketch (dashed until seen, and while its sheet is a placeholder) beside its lines */
.lb-ens{display:flex;flex-direction:column;padding-right:calc(6px*var(--s))}
.lb-en{display:flex;gap:calc(10px*var(--s));align-items:flex-start;padding:calc(6px*var(--s)) 0;border-bottom:1px solid var(--lb-rule);min-height:calc(100px*var(--s));box-sizing:border-box}
.lb-es{position:relative;flex:0 0 calc(104px*var(--s));padding-top:calc(4px*var(--s))}
.lb-es .bs{width:100%;height:auto;display:block;color:var(--lb-ink);overflow:visible}
.bs path,.bs circle{fill:none;stroke:currentColor;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.bs .wl{stroke:var(--lb-stamp);stroke-width:1;opacity:.45}
.bs .hull{fill:var(--lb-paper2)}.bs .cv{fill:var(--lb-soft);stroke-width:1}.bs .stripe{stroke:var(--lb-stamp);stroke-width:2}
.lb-en.unseen .bs path:not(.wl),.lb-en.unseen .bs circle,.bs.ph path:not(.wl),.bs.ph circle{stroke-dasharray:4 3}
.lb-en.unseen .bs path:not(.wl),.lb-en.unseen .bs circle{fill:none;opacity:.5}
.bs.ph .hull,.bs.ph .cv{fill:none}
.lb-es .lb-cancel{right:calc(-4px*var(--s));top:calc(-6px*var(--s));width:calc(40px*var(--s));height:calc(40px*var(--s))}
.lb-et{min-width:0;display:flex;flex-direction:column;gap:calc(1px*var(--s))}
.lb-et .n{font:500 calc(15px*var(--s))/1.2 'Velia Sub A',Georgia,serif}
.lb-et .k,.lb-et .h,.lb-et .c,.lb-et .m{color:var(--lb-soft);line-height:1.3}
.lb-et .h{color:var(--lb-faint);color:var(--lb-soft)}
.lb-et .m{color:var(--lb-stamp)}
.lb-en.unseen .n{color:var(--lb-soft)}
.lb-r{display:flex;align-items:baseline;gap:calc(10px*var(--s));min-height:calc(26px*var(--s));padding:calc(5px*var(--s)) 0 calc(4px*var(--s));border-bottom:1px solid var(--lb-rule);line-height:1.25}
.lb-r .t{flex:0 0 46%;font-weight:500;min-width:0}
.lb-r .g{flex:1;min-width:0;color:var(--lb-soft)}
.lb-r .g.lb-hand{color:var(--lb-soft)}
.lb-r.no .t{color:var(--lb-soft);font-weight:400}
.lb-r[data-press]{cursor:pointer}
.lb-r[data-press] .g{flex:0 0 auto;color:#1C2340;background:#F7C060;border-radius:calc(9px*var(--s));padding:calc(1px*var(--s)) calc(8px*var(--s));font-weight:500}
.lb-r[data-press]:hover .t{text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--lb-col)}
.lb-w{display:grid;grid-template-columns:minmax(0,34%) minmax(0,1fr);column-gap:calc(12px*var(--s));row-gap:calc(2px*var(--s));padding:calc(6px*var(--s)) 0;border-bottom:1px solid var(--lb-rule)}
.lb-w .t{font:500 calc(15px*var(--s))/1.25 'Velia Sub A',Georgia,serif}
.lb-w .g{color:var(--lb-ink)}
.lb-w .y{grid-column:2;color:var(--lb-soft)}
.lb-fact{padding:calc(6px*var(--s)) 0;border-bottom:1px solid var(--lb-rule)}
.lb .pips{display:inline-flex;gap:calc(3px*var(--s));margin-left:calc(8px*var(--s));vertical-align:1px}
.lb .pip{width:calc(7px*var(--s));height:calc(7px*var(--s));border-radius:50%;border:1.2px solid var(--lb-ink);display:inline-block;box-sizing:border-box}
.lb .pip.on{background:var(--lb-ink)}
.lb-lead{display:flex;align-items:center;gap:calc(12px*var(--s));margin-bottom:calc(10px*var(--s))}
.lb-lead svg{width:calc(72px*var(--s));height:calc(45px*var(--s));flex:none;color:var(--lb-ink)}
.lb[data-skin=sand] .lb-lead svg [stroke="#efe6d2"]{stroke:#1c2340}.lb[data-skin=sand] .lb-lead svg [fill="#efe6d2"]{fill:#1c2340}
.lb[data-skin=sand] .lb-lead svg [fill="#1c2340"]{fill:#F6F1E7}.lb[data-skin=sand] .lb-lead svg [stroke="#1c2340"]{stroke:#F6F1E7}
.lb-sub{margin:calc(10px*var(--s)) 0 calc(2px*var(--s));font:500 calc(16px*var(--s))/1.2 'Velia Sub A',Georgia,serif}
.lb-sub i{font:400 max(13px,calc(13px*var(--s))) 'Jost',sans-serif;font-style:normal;color:var(--lb-soft);margin-left:calc(8px*var(--s))}
/* the ribbon: amber, down the gutter, past the bottom edge (the one lit thing) */
.lb-ribbon{position:absolute;top:calc(-4px*var(--s));width:calc(13px*var(--s));height:calc(100% + 26px*var(--s));z-index:3;pointer-events:none}
.lb-ribbon::before{content:'';position:absolute;inset:0 0 calc(16px*var(--s)) 0;background:linear-gradient(90deg,#E5A945,#F7C060 45%,#E9B050);box-shadow:1px 0 2px rgb(0 0 0/.25)}
.lb-ribbon::after{content:'';position:absolute;left:0;right:0;bottom:0;height:calc(16px*var(--s));background:linear-gradient(90deg,#E5A945,#F7C060 45%,#E9B050);clip-path:polygon(0 0,100% 0,100% 100%,50% 55%,0 100%)}
/* the index tabs on the fore-edge: sticky-index tabs out of the page's edge, their words level (read at a glance); the activity's
   first, then a gap, then the common ones in the lake's tint; the open one amber, lifted out a little further */
.lb{--lb-tabw:calc(106px*var(--s))}
.lb[data-tabs=short],.lb[data-tabs=tight]{--lb-tabw:calc(86px*var(--s))}
.lb-tabs{position:absolute;top:calc(30px*var(--s));bottom:calc(12px*var(--s));left:calc(100% - 4px);width:calc(var(--lb-tabw) + 8px);display:flex;flex-direction:column;align-items:flex-start;gap:calc(4px*var(--s));z-index:-1}
.lb-tab{all:unset;box-sizing:border-box;flex:0 0 auto;width:var(--lb-tabw);min-height:max(30px,calc(30px*var(--s)));padding:calc(6px*var(--s)) calc(10px*var(--s)) calc(6px*var(--s)) calc(14px*var(--s));
  border-radius:0 calc(7px*var(--s)) calc(7px*var(--s)) 0;background:var(--lb-tab);color:var(--lb-tabink);box-shadow:inset 0 0 0 1px var(--lb-edge),2px 2px 4px rgb(0 0 0/.18);
  display:flex;align-items:center;font:500 max(13px,calc(13.5px*var(--s)))/1.1 'Jost',sans-serif;letter-spacing:.02em;white-space:nowrap;cursor:pointer;
  transform:translateX(calc(-6px*var(--s)));transition:background-color var(--lb-t) ease,transform .18s ease,box-shadow .18s ease}
.lb-tab.common{background:var(--lb-tabc);color:var(--lb-tabcink)}
.lb-tab:hover{transform:translateX(calc(-2px*var(--s)))}
.lb-tab[aria-selected=true]{background:#F7C060;color:#1C2340;font-weight:600;transform:translateX(calc(4px*var(--s)));box-shadow:inset 0 0 0 1px rgb(28 35 64/.55),3px 3px 8px rgb(0 0 0/.28)}
.lb-tab .sh{display:none}
.lb:is([data-tabs=short],[data-tabs=tight]) .lb-tab .lg{display:none}.lb:is([data-tabs=short],[data-tabs=tight]) .lb-tab .sh{display:inline}
.lb-tabgap{flex:0 0 calc(10px*var(--s))}
table.lb-log th .sh{display:none}.lb[data-pw=narrow] table.lb-log th .lg{display:none}.lb[data-pw=narrow] table.lb-log th .sh{display:inline}
.lb[data-tabs=tight] .lb-tabs{top:6px;bottom:6px;gap:2px}.lb[data-tabs=tight] .lb-tab{min-height:28px;padding-top:4px;padding-bottom:4px}.lb[data-tabs=tight] .lb-tabgap{flex-basis:5px}
:root[data-hand=touch] .lb-tab{min-height:36px}
/* the page turn: a leaf from the spine between sections, a cross-fade inside one; reduced motion: the fade */
.lb-leaf{position:absolute;top:0;bottom:0;width:50%;transform-style:preserve-3d;z-index:5;pointer-events:none;transition:transform .45s cubic-bezier(.45,.05,.35,1)}
.lb-leaf.fwd{left:50%;transform-origin:0 50%}.lb-leaf.back{left:0;transform-origin:100% 50%}
.lb-leaf > .lb-page{position:absolute;inset:0;backface-visibility:hidden}
.lb-leaf > .lb-page.bk{transform:rotateY(180deg)}
.lb-leaf.fwd.go{transform:rotateY(-180deg)}.lb-leaf.back.go{transform:rotateY(180deg)}
.lb-under{position:absolute;top:0;bottom:0;width:50%;z-index:4;pointer-events:none}
.lb-spread.fade > .lb-page{animation:lb-fade .2s ease}
@keyframes lb-fade{from{opacity:.25}to{opacity:1}}
/* the top bar keeps stepping aside while the book is open, in every activity (as Tessie it otherwise stays) */
html:has(.lk-log.lb[data-state=open]) .lk-view.lk-view,html:has(.lk-log.lb[data-state=opening]) .lk-view.lk-view{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
html:has(.lk-log.lb[data-state=open]) .lk-view.lk-view *,html:has(.lk-log.lb[data-state=opening]) .lk-view.lk-view *{pointer-events:none!important}
.lb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.lk-log.lb{--lb-t:0s}.lb-book{transition:opacity .2s linear;transform:none}.lb-leaf{display:none}}
`;
