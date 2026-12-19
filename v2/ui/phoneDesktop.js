import { pageFocus } from '../../src/ui/focusStack.js';

// A static preview keeps the flight pack and its pipelines off the phone.
// Only share the canonical public URL, never a live session or its flags.
const P = ':root[data-f-phone-card=on] #lk-load .lk-card';
export const DESKTOP_CSS = `
${P} .lk-pdemo{position:absolute;right:16px;top:108px;bottom:76px;width:var(--lk-rc);margin:0;font:500 15px/1.2 var(--lk-ui)}
${P} .lk-pdemo button{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;border-radius:11px;overflow:hidden;
  background:linear-gradient(180deg,transparent 30%,rgb(7 20 39 / .88)),url('/brand/stills/load-glidecove-960.webp') center/cover,var(--navy);
  color:white;font:inherit;display:flex;align-items:flex-end;justify-content:center;padding-bottom:12px;cursor:pointer}
${P} .lk-pdemo button::after{content:'↗';position:absolute;right:8px;top:6px;font-size:18px;text-shadow:0 1px 4px #102435}
${P} .lk-pdemo button:active{filter:brightness(.86)}
${P} .lk-desktop{position:absolute;inset:0;z-index:15;display:flex;flex-direction:column;justify-content:safe center;align-items:flex-start;
  padding:14px 5%;background:linear-gradient(90deg,rgba(7,20,38,.96),rgba(9,25,45,.73) 44%,transparent 83%),url('/brand/stills/load-glidecockpit-960.webp') center 46%/cover,var(--navy);
  color:#fff9ed;line-height:1.3;overflow:auto;overscroll-behavior:contain;text-align:left;border-radius:inherit;pointer-events:auto}
${P} .lk-desktop[hidden]{display:none}
${P} .lk-desktop h2{font:400 clamp(24px,4vw,36px)/1.1 Georgia,serif;color:inherit;margin:6px 0 10px}
${P} .lk-desktop p{max-width:min(58%,340px);font:400 16px/1.35 var(--lk-ui);margin:0 0 12px;color:inherit}
${P} .lk-desktop small{font:500 11px/1.1 var(--lk-ui);letter-spacing:.24em;color:#ffd690}
${P} .lk-desktop button{height:44px;min-width:44px;border-radius:10px;font:500 15px var(--lk-ui);padding:0 18px;color:#102238;background:#ffcc79;border:0;cursor:pointer}
${P} .lk-desktop .secondary{color:inherit;background:rgb(12 25 44 / .78);border:1px solid rgb(255 255 255 / .45)}
${P} .lk-desktop .dismiss{position:absolute;right:12px;top:10px;padding:0;font-size:26px}
${P} .lk-desktop .actions{display:flex;gap:10px}
${P} .lk-desktop input{display:block;font:400 16px/1.4 var(--lk-ui);color:inherit;-webkit-text-fill-color:currentColor;background:none;border:0;padding:0;margin:0 0 9px;width:240px;
  user-select:text;-webkit-user-select:text;pointer-events:auto}
${P} .lk-desktop button:focus-visible,${P} .lk-pdemo button:focus-visible{outline:2px solid white;outline-offset:-4px}
${P} .lk-desktop button:active{filter:brightness(.8)}
${P} .lk-desktop .notice{font:400 14px/1.3 var(--lk-ui);min-height:19px;margin-top:6px}
:root[data-f-phone-card=on] #lk-load[data-desktop-preview] .lk-osm{visibility:hidden}
`;

export function desktopInvitation(card, root) {
  const doc = card.ownerDocument, nav = doc.defaultView.navigator;
  const url = doc.querySelector('meta[property="og:url"]').content;
  const teaser = doc.createElement('div');
  teaser.className = 'lk-pdemo';
  teaser.innerHTML = '<button type="button" aria-haspopup="dialog">Fly on desktop</button>';
  const trigger = teaser.firstChild;
  const panel = doc.createElement('section');
  panel.className = 'lk-desktop';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'lk-desktop-title');
  panel.innerHTML = `<button type="button" class="secondary dismiss" aria-label="Back to sailing">×</button>
    <small>VELIA ON DESKTOP</small><h2 id="lk-desktop-title">Above Lake Tahoe</h2>
    <p>Open Velia on your computer to fly through clouds, race a regatta or dive with Tessie.</p>
    <input aria-label="Velia website" readonly>
    <div class="actions"><button type="button" class="copy">Copy link</button><button type="button" class="secondary share">Share</button></div>
    <div role="status" class="notice"></div>`;
  const address = panel.querySelector('input'), notice = panel.querySelector('.notice');
  const back = panel.querySelector('.dismiss'), copy = panel.querySelector('.copy'), share = panel.querySelector('.share');
  address.value = new URL(url).host;
  address.onclick = () => address.select();
  const restore = [];
  let generation = 0;
  function close(focus = true) {
    if (panel.hidden) return;
    generation++;
    panel.hidden = true;
    delete root.dataset.desktopPreview;
    for (const child of restore.splice(0)) child.inert = false;
    if (focus) trigger.focus({ preventScroll: true });
  }
  trigger.onclick = () => {
    if (!panel.hidden) return;
    for (const child of card.children) {
      if (child === panel || child.inert) continue;
      child.inert = true;
      restore.push(child);
    }
    notice.textContent = '';
    root.dataset.desktopPreview = '';
    panel.hidden = false;
    back.focus({ preventScroll: true });
  };
  back.onclick = () => close();
  const manual = () => {
    address.focus();
    address.select();
    notice.textContent = 'Select the address to copy it.';
  };
  copy.onclick = async () => {
    const id = generation;
    try {
      await nav.clipboard.writeText(url);
      if (id === generation) notice.textContent = 'Link copied';
    } catch { if (id === generation) manual(); }
  };
  if (!nav.share) share.remove();
  else share.onclick = async () => {
    const id = generation;
    try { await nav.share({ title: 'Velia · Lake Tahoe', url }); }
    catch (e) { if (id === generation && e.name !== 'AbortError') manual(); }
  };
  function key(e) {
    if (panel.hidden) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      e.preventDefault();
      const items = [...panel.querySelectorAll('button,input')];
      const next = items.indexOf(doc.activeElement) + (e.shiftKey ? -1 : 1);
      items[(next + items.length) % items.length].focus();
    }
  }
  const layer = pageFocus()?.add({
    id: 'phone-desktop', at: 'book', active: () => !panel.hidden, modal: true, keys: ['Tab'],
    onKey: key, onEsc: () => { close(); return true; }, inside: (t) => panel.contains(t), close: () => close(),
  });
  if (!layer) doc.addEventListener('keydown', key, true);
  const mo = new MutationObserver(() => {
    if (!['home', 'menu'].includes(root.dataset.state) || root.hasAttribute('data-pg')) close(false);
  });
  mo.observe(root, { attributes: true, attributeFilter: ['data-state', 'data-pg'] });
  card.append(teaser, panel);
  return () => {
    close(false);
    layer?.remove();
    mo.disconnect();
    doc.removeEventListener('keydown', key, true);
    teaser.remove();
    panel.remove();
  };
}
