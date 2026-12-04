// The Keys page of the menu card (Menu › Keys), v2's own: tabs Sail · Tessie · On screen.
//   Sail       every boat key in two columns (ui/keyMap.js KEY_COLUMNS): Helm, Sails, Pro trim | Engine, moor, View, Cruise
//   Tessie     her keys and one line about her Book, where she is playable
//   On screen  a picture, not a table: a captured cockpit still with numbered dots on five controls and a legend, beside a second still
//              of a double-click mark on the water (tools/keys-stills.mjs shoots both from the game and writes v2/assets/keys/)
// Both key tabs share a foot: Esc menu, H keys panel (and T activity), then a quiet line with the map's and the book's keys. A touch hand gets the
// picture alone, with no tab strip and no key caps: an iPad its cockpit, a phone its flat controls. The stills load only when the
// picture is on screen (lazy images inside a hidden panel are not fetched).
//   keysPageHtml({ hand: 'keys' | 'touch', layout: 'cockpit' | 'flat', pro, mode (the mode in play: the cameras C steps through), tessie, played, photo }) → HTML
//   (front.js runs it through words.expand, which turns the Pro trims' {term} into its glossed word)
import { keyTable, KEY_SCREEN, KEY_FLAT, KEY_MARK, ESSENTIAL_IDS, rowById } from './keyMap.js';
import SHOTS from '../assets/keys/manifest.json' with { type: 'json' };

export { SHOTS };
const SHOT_URL = Object.freeze({
  cockpit: new URL('../assets/keys/cockpit.webp', import.meta.url).href,
  mark: new URL('../assets/keys/mark.webp', import.meta.url).href,
  phone: new URL('../assets/keys/phone.webp', import.meta.url).href,
  markPhone: new URL('../assets/keys/mark-phone.webp', import.meta.url).href,
});

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap = (k) => `<span class="cap${k.length > 2 ? ' wide' : ''}" data-k="${esc(k)}">${esc(k)}</span>`;
const caps = (ks, filled = false) => `<span class="caps${filled ? ' ess' : ''}">${ks.map(cap).join('')}</span>`;
const tab = (k, name, on) => `<button class="tab" type="button" role="tab" id="tab-keys-${k}" aria-controls="tp-keys-${k}" aria-selected="${on}" data-tab="${k}">${name}</button>`;
const panel = (k, body, on) => `<div class="tp" role="tabpanel" id="tp-keys-${k}" aria-labelledby="tab-keys-${k}" data-tp="${k}"${on ? '' : ' hidden'}>${body}</div>`;
const two = (wide, narrow) => `<span class="lw">${wide}</span><span class="ln">${narrow}</span>`;

// a row's title: its other caps (the arrows), then its note, then (the view row) the cameras C steps through in this mode
function note(r, mode) {
  const cams = r.cams ? `${(r.cams[mode] ?? r.cams.sail).join(', ')} in turn` : null;
  return [r.alt ? `or ${r.alt.join(' ')}` : null, r.g ?? null, cams].filter(Boolean).join('; ');
}
const row = (r, mode) => { const t = note(r, mode);
  return `<div class="kr2" data-row="${r.id}"${t ? ` title="${esc(t)}"` : ''}>${caps(r.k, ESSENTIAL_IDS.includes(r.id))}<span class="kv">${r.v}</span></div>`; };
function group(g, { mode, pro }) {
  const tag = g.pro ? ` <span class="kpro-tag${pro ? ' lit' : ''}">PRO</span>` : '';
  const head = `<h3 class="kh"${g.note ? ` title="${esc(g.note)}"` : ''}>${g.title}${tag}</h3>`;
  return `<section class="ks${g.pro ? ' kpro-g' : ''}" data-group="${g.id}">${head}${g.rows.map((r) => row(r, mode)).join('')}</section>`;
}
function foot(T, mode) {
  const keys = T.foot.map((r) => `${caps(r.k, ESSENTIAL_IDS.includes(r.id))}<span data-row="${r.id}"${r.g ? ` title="${esc(note(r, mode))}"` : ''}>${r.v}</span>`).join('');
  const quiet = T.quiet.map((g) => `${g.title}: ${g.rows.map((r) => `${r.k.join(' ')} ${r.v}`).join(', ')}`).join(' · ');
  return `<div class="kfoot"><p class="kf1">${keys}</p><p class="kf2" data-quiet="${T.quiet.map((g) => g.id).join(' ')}">${quiet}.</p></div>`;
}

// the picture: the still, a dot per callout from the manifest's boxes, the legend; then the double-click inset
const pct = (v) => `${(v * 100).toFixed(2)}%`;
// the point of a box (x, y, w, h fractions) the dot stands off: the middle of its left or right side, or the middle of its top
export const dotAnchor = ([x, y, w, h], side, at = 1) => (side === 'l' ? [x, y + h / 2] : side === 'r' ? [x + w * at, y + h / 2] : [x + w / 2, y]);   // at: how far along the box's width the right-hand dot stands (1 = its edge)
function dots(callouts, boxes) {
  return callouts.map((c) => { const b = boxes?.[c.id]; if (!b) return '';
    const [ax, ay] = dotAnchor(b, c.side, c.at);   // the box in the still's fractions; the dot stands off its side (keyMap.js side)
    return `<span class="kdot ${c.side}" data-n="${c.n}" data-callout="${c.id}" style="--dx:${pct(ax)};--dy:${pct(ay)}${c.gap ? `;--gap:${c.gap}px` : ''}" aria-hidden="true">${c.n}</span>`; }).join('');
}
function legend(callouts, hand) {
  const item = (c) => { const k = hand === 'keys' && c.key ? [...rowById(c.key).k, ...(c.also ?? []).flatMap((id) => rowById(id).k)] : null;
    return `<li data-callout="${c.id}"><span class="kn" aria-hidden="true">${c.n}</span><span class="kname">${c.name}</span>${k ? caps(k) : ''}`
      + `<span class="kline">${hand === 'keys' ? c.mouse : c.touch}</span></li>`; };
  const half = Math.ceil(callouts.length / 2);
  return [callouts.slice(0, half), callouts.slice(half)].map((cs) => cs.map(item).join(''));
}
// the inset's gesture, drawn over the still at the mark (SVG, so a hand change needs no reshoot): a pointer and two rings, or a fingertip
function gesture(at, hand) {
  const [x, y] = at ?? [0.5, 0.5], cx = x * 150, cy = y * 96;
  const rings = `<circle cx="${cx}" cy="${cy}" r="7"/><circle cx="${cx}" cy="${cy}" r="12"/>`;
  const hand1 = hand === 'keys'
    ? `<path class="kptr" d="M${cx + 3} ${cy + 3}l0 17 4.5-4.2 3.3 7.4 3-1.3-3.3-7.3 6.1-.4z"/>`
    : `<ellipse class="kptr" cx="${cx + 9}" cy="${cy + 13}" rx="6" ry="8" transform="rotate(-24 ${cx + 9} ${cy + 13})"/>`;
  return `<svg class="kgest" viewBox="0 0 150 96" aria-hidden="true"><g class="krings">${rings}</g>${hand1}<text x="${cx + 15}" y="${cy - 8}">2×</text></svg>`;
}
function screenHtml(hand, layout) {
  const flat = layout === 'flat', cs = flat ? KEY_FLAT : KEY_SCREEN, S = SHOTS[flat ? 'phone' : 'desktop'] ?? {};
  const [w, h] = S.size ?? [16, 5], src = flat ? SHOT_URL.phone : SHOT_URL.cockpit;
  const alt = flat ? 'The phone\'s controls on the lake, numbered' : 'The cockpit, numbered: the round key, NAV, a winch, the switch panel, the throttle';
  const [col1, col2] = legend(cs, flat ? 'touch' : hand);
  const mark = flat ? SHOTS.markPhone : SHOTS.mark, msrc = flat ? SHOT_URL.markPhone : SHOT_URL.mark;
  const inset = `<figure class="kinset"><span class="kinset-pic"><img src="${msrc}" alt="A mark's beam of light on the water" width="150" height="96" loading="lazy" decoding="async">`
    + `${gesture(mark?.at, flat ? 'touch' : hand)}</span>`
    + `<figcaption>${KEY_MARK[flat || hand === 'touch' ? 'touch' : 'mouse']}</figcaption></figure>`;
  const shot = `<figure class="kshot" style="aspect-ratio:${w} / ${h}"><img src="${src}" alt="${alt}" width="${w}" height="${h}" loading="lazy" decoding="async">${dots(cs, S.boxes)}</figure>`;
  // a phone: the still with the double-tap under it, the legend beside them, so a sideways screen holds it all with no scroll
  if (flat) return `<div class="kscreen flat"><div class="kpic">${shot}${inset}</div><ol class="klegend">${col1}${col2}</ol></div>`;
  return `<div class="kscreen">${shot}`
    + `<div class="kunder"><ol class="klegend">${col1}</ol><div class="kcol2"><ol class="klegend" start="${Math.ceil(cs.length / 2) + 1}">${col2}</ol>${inset}</div></div></div>`;
}

export function keysPageHtml({ hand = 'keys', layout = 'cockpit', pro = false, mode = null, tessie = false, played = false, photo = true } = {}) {
  if (hand === 'touch') return `<div class="kpage">${screenHtml('touch', layout)}</div>`;   // a finger: the picture alone, no tabs, no caps
  const T = keyTable({ tessie });
  const byId = Object.fromEntries(T.groups.map((g) => [g.id, { ...g, rows: g.rows.filter((r) => photo || r.feature !== 'photo') }]));
  const cols = T.columns.map((c) => `<div class="kcol">${c.map((id) => group(byId[id], { mode, pro })).join('')}</div>`).join('');
  const first = played && T.tessie ? 'tessie' : 'keys';
  const her = T.tessie ? `<div class="kcols"><div class="kcol"><section class="ks"><h3 class="kh">${T.tessie.title}</h3>${T.tessie.rows.map((r) => row(r, 'tessie')).join('')}</section></div>`
    + `<div class="kcol"><section class="ks"><h3 class="kh">Her Book</h3><p class="kbook">${T.tessie.book}</p></section></div></div>${foot(T, 'tessie')}` : '';
  const tabs = tab('keys', 'Sail', first === 'keys') + (T.tessie ? tab('tessie', 'Tessie', first === 'tessie') : '') + tab('screen', two('On screen', 'Screen'), false);
  return `<span class="tabs" role="tablist" aria-label="Keys">${tabs}</span>`
    + `<div class="kpage">${panel('keys', `<div class="kcols">${cols}</div>${foot(T, mode)}`, first === 'keys')}${T.tessie ? panel('tessie', her, first === 'tessie') : ''}`
    + `${panel('screen', screenHtml(hand, layout), false)}</div>`;
}

// v2's Keys CSS, over the card's shared page rules (src/ui/homePages.js: .kcols, .kh, .kr2, .cap, .kv, the tabs)
export const KEYS_CSS = `
#lk-load[data-help] .keys .kcol{gap:.18em}
#lk-load[data-help] .keys .kr2{min-height:1.3em;padding:0;line-height:1.12}
#lk-load[data-help] .keys .kh{margin:0 0 .05em;padding-bottom:.05em}
#lk-load .keys .term{border-bottom:0}
#lk-load .keys .kpro-g .term{border-bottom:1px dotted var(--navy)}
#lk-load .keys .kh[title]{cursor:help}
#lk-load .keys .kpro-tag{display:inline-block;margin-left:.5em;padding:0 .4em;border:1px solid rgb(var(--lk-cream) / .22);border-radius:.25em;
  font-size:.86em;letter-spacing:.12em;line-height:1.35;vertical-align:.05em}
#lk-load .keys .kpro-tag.lit{border-color:var(--lk-lit,rgb(var(--lk-amber)))}
#lk-load .keys .kfoot{margin:.25em 0 0;padding-top:.22em;border-top:1px solid rgb(var(--lk-cream) / .22)}
#lk-load .keys .kf1{display:flex;flex-wrap:wrap;align-items:center;gap:.3em .45em;margin:0;font-size:.92em}
#lk-load .keys .kf1 > span:not(.caps){margin-right:.7em}
#lk-load .keys .kf2{margin:.2em 0 0;color:var(--ink2);font-size:max(.86em,15px);line-height:1.3}
#lk-load .keys .kbook{margin:.2em 0 0;font-size:max(.86em,15px);line-height:1.35}
#lk-load .keys #tp-keys-tessie .kr2{grid-template-columns:6.8em 1fr}
html:not([data-card=parchment]) #lk-load .keys .caps.ess .cap{background:var(--navy);border-color:var(--navy);color:var(--onink,#efe6d2)}
#lk-load .keys .kshot{position:relative;margin:.15em 0 0;width:100%}
#lk-load .keys .kshot img{display:block;width:100%;height:100%;object-fit:cover;border-radius:.45em;background:rgb(28 35 64)}
#lk-load .keys .kscreen.flat .kshot{width:calc(100% - 28px);margin:.15em 14px 0}   /* the flat controls hug the screen's edges: their dots stand out on the paper */
#lk-load .keys .kdot{position:absolute;left:var(--dx);top:var(--dy);display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:24px;height:24px;border-radius:50%;
  background:rgb(var(--lk-brand-navy,28 35 64));border:1.5px solid #efe6d2;color:#efe6d2;font:600 15px/1 var(--lk-font-ui,inherit);font-variant-numeric:tabular-nums}
#lk-load .keys .kdot.l{transform:translate(calc(-100% - var(--gap,3px)),-50%)}
#lk-load .keys .kdot.r{transform:translate(var(--gap,3px),-50%)}
#lk-load .keys .kdot.t{transform:translate(-50%,calc(-100% - 3px))}
#lk-load .keys .kunder{display:grid;grid-template-columns:1fr 1fr;column-gap:1.1em;margin-top:.5em}
#lk-load .keys .klegend{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.4em}
#lk-load .keys .klegend li{display:grid;grid-template-columns:1.5em auto 1fr;align-items:center;column-gap:.4em;row-gap:.05em;font-size:max(.86em,15px);line-height:1.3}
#lk-load .keys .klegend .kn{grid-row:span 2;align-self:start;display:flex;align-items:center;justify-content:center;width:1.4em;height:1.4em;border-radius:50%;
  background:var(--navy);color:var(--onink,#efe6d2);font-size:.86em;font-weight:600}
#lk-load .keys .klegend .kname{font-size:.86em;letter-spacing:.14em;text-transform:uppercase;font-weight:600}
#lk-load .keys .klegend .caps{justify-self:end;display:inline-flex;gap:.2em}
#lk-load .keys .klegend .kline{grid-column:2 / -1;color:var(--ink2)}
#lk-load .keys .kcol2{display:flex;flex-direction:column;gap:.5em}
#lk-load .keys .kinset{margin:0;display:flex;flex-direction:column;gap:.3em}
#lk-load .keys .kinset-pic{position:relative;width:150px;height:96px;border-radius:14px;overflow:hidden;background:rgb(28 35 64)}
#lk-load .keys .kinset img{display:block;width:100%;height:100%;object-fit:cover}
#lk-load .keys .kgest{position:absolute;inset:0;width:100%;height:100%}
#lk-load .keys .kgest .krings circle{fill:none;stroke:#efe6d2;stroke-width:1.4}
#lk-load .keys .kgest .kptr{fill:#efe6d2;stroke:rgb(28 35 64);stroke-width:1}
#lk-load .keys .kgest text{fill:#efe6d2;font:600 11px/1 var(--lk-font-ui,sans-serif)}
#lk-load .keys .kinset figcaption{font-size:max(.86em,15px);line-height:1.3;color:var(--ink2)}
#lk-load .keys .kscreen.flat{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);column-gap:1em;align-items:start}
#lk-load .keys .kscreen.flat .kpic{display:flex;flex-direction:column;gap:.45em}
#lk-load .keys .kscreen.flat .kinset{flex-direction:row;align-items:center;gap:.7em;margin:0 14px}
#lk-load .keys .kscreen.flat .kinset-pic{flex:none;width:120px;height:77px;border-radius:11px}
:where(:root[data-screen~=narrow],:root[data-screen~=upright]) #lk-load #tp-keys-keys .kcol + .kcol{display:flex}
:where(:root[data-screen~=narrow],:root[data-screen~=upright]) #lk-load .keys .kunder{grid-template-columns:1fr}
:where(:root[data-screen~=narrow],:root[data-screen~=upright]) #lk-load .keys .kunder .kcol2{margin-top:.4em}
`;
