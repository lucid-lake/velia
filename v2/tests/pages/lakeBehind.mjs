// What is behind a page on the real v2 page (ui/lakePage.js): the scene attribute, the chart's state, the paused lake, where the
// boat's hull sits and the right edge of what covers the left (the open book's fore-edge tabs, else the card). Shared by the page
// tests of every page over the live lake (setup, keysHelp, about, helpScroll, photobook, logbook).
//   const b = await lakeBehind(page);  beside(b) → the hull sits right of the page and on screen
export const lakeBehind = (page) => page.evaluate(() => {
  const html = document.documentElement, root = document.getElementById('lk-load'), host = root?.querySelector('.lk-livechart'), cs = host ? getComputedStyle(host) : null;
  const over = root?.dataset.over, edge = over === 'logbook' ? document.querySelector('.lk-log .lb-tabs') : over === 'photobook' ? document.querySelector('.lk-photobook .lb-book') : root?.querySelector('.lk-card');
  const r = edge?.getBoundingClientRect(), q = window.__velia?.hullNdc?.([0, 0.5, 0]), card = root?.querySelector('.lk-card');
  return { scene: html.hasAttribute('data-lake-page'), chart: cs ? (cs.visibility === 'hidden' || cs.display === 'none' ? 'off' : `on ${cs.opacity}`) : 'none',
    paused: html.hasAttribute('data-lake-paused'), boatX: q ? Math.round((q[0] + 1) / 2 * innerWidth) : null, right: r && r.width ? Math.round(r.right) : null,
    over: over ?? '', card: card ? +getComputedStyle(card).opacity : null, w: innerWidth };
});
export const beside = (b) => b.boatX != null && b.right != null && b.boatX > b.right + 40 && b.boatX < b.w;
// the scene over the lake: the attribute set, the chart out, the lake drawn
export const overLake = (b) => b.scene && b.chart === 'off' && !b.paused;
