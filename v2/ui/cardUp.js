// The menu card is up: the loading shell's card (#lk-load) at home, the menu, the attract or the company page and not switched off, or
// one of its pages open (data-pg). The activity switch (T does nothing under it) and the glider (it flies hands off under it) read it.
export const cardUp = () => {
  const el = globalThis.document?.getElementById?.('lk-load');
  if (!el) return false;
  const s = el.dataset.state;
  return ((s === 'home' || s === 'menu' || s === 'attract' || s === 'company') && !el.hasAttribute('data-off')) || !!el.dataset.pg;
};
