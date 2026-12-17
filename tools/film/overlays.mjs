// A film's captions and end title as transparent overlays, drawn by Chrome in Velia's own type and colours: each one a PNG
// (the still) and a WebM with alpha (VP9: the still with its fade in and out), to lay over a cut. The words come from a list
// file (tools/film/overlays/*.json): { size: [w, h], fps, captions: [{ name, text }], title: { name, word, sub, line, url },
// watermark: { name, mark } }.
//   node tools/film/overlays.mjs --list tools/film/overlays/glider-film.json --out <dir>
// A caption: small spaced caps (Atkinson Hyperlegible Next 500), cream on a navy plate like the game's top bar, bottom-left;
// 2 s: in 200 ms, out 160 ms. The title: the menu card's own lockup (the word in Jost with its wide tracking, the name in small
// spaced caps under it), the call to action and the address, cream with the film subtitle's thin navy edge and soft shadow so it
// holds over a moving picture; 3 s: in 400 ms, then held to the end. The address is the largest line under the word: on a phone's
// feed a 1080p frame is about 390 pt wide, and the address must still read there (62 px: 12.6 pt). The watermark: the studio's
// cream lockup (mark: an SVG of the repo), alone, 3.2 % of the frame's height, bottom-right (its right edge at 95.5 % of the
// width, its bottom at 93 % of the height), 55 % opaque over a very soft navy shadow; no plate, no motion: a PNG only, laid over
// every frame of a delivery.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, launchChrome } from '../lib/serve.mjs';

export const CREAM = '239,230,210', NAVY = '28,35,64';
export const TIMING = Object.freeze({ caption: { s: 2, inS: 0.2, outS: 0.16 }, title: { s: 3, inS: 0.4, outS: 0 } });
// the title's address at a 1080-high frame (px); the watermark's place and size as shares of the frame
export const URL_PX = 62, WATERMARK = Object.freeze({ height: 0.032, right: 0.955, bottom: 0.93, opacity: 0.55 });
const b64 = (f) => readFileSync(resolve(ROOT, f)).toString('base64');
const fonts = () => `@font-face{font-family:Jost;src:url(data:font/woff2;base64,${b64('fonts/jost-latin.woff2')}) format('woff2');font-weight:100 900}
@font-face{font-family:Atk;src:url(data:font/woff2;base64,${b64('fonts/atkinson-hyperlegible-next-latin-500.woff2')}) format('woff2');font-weight:500}`;
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
// cream over a moving picture: a thin navy edge under the fill and a soft navy shadow, no plate
const over = (px) => `-webkit-text-stroke:${Math.max(1, px * 0.02).toFixed(2)}px rgb(${NAVY});paint-order:stroke fill;text-shadow:0 ${Math.round(px * 0.03)}px ${Math.round(px * 0.2)}px rgba(${NAVY},.55)`;

// one overlay's markup on a w × h transparent page; sizes are shares of the height, so a list renders at any size
export function overlayHtml(kind, it, [w, h]) {
  const u = h / 1080, px = (n) => `${Math.round(n * u)}px`;
  const page = (body) => `<!doctype html><meta charset="utf-8"><style>${fonts()}html,body{margin:0;background:transparent}#g{position:relative;width:${w}px;height:${h}px;overflow:hidden}</style><div id="g">${body}</div>`;
  if (kind === 'caption') {
    return page(`<div style="position:absolute;left:${px(96)};bottom:${px(92)};padding:${px(13)} ${px(22)} ${px(12)} ${px(26)};border-radius:${px(4)};background:rgba(${NAVY},.9);`
      + `color:rgb(${CREAM});font:500 ${px(34)}/1 Atk;letter-spacing:.16em;text-transform:uppercase;white-space:nowrap">${esc(it.text)}</div>`);
  }
  if (kind === 'title') {
    const col = `position:absolute;left:0;right:0;text-align:center;color:rgb(${CREAM});white-space:nowrap`;
    return page(`<div style="${col};top:${px(150)};font:400 ${px(150)}/1 Jost;letter-spacing:.3em;text-indent:.3em;text-transform:uppercase;${over(150 * u)}">${esc(it.word)}</div>`
      + `<div style="${col};top:${px(330)};font:500 ${px(40)}/1 Jost;letter-spacing:.34em;text-indent:.34em;text-transform:uppercase;${over(40 * u)}">${esc(it.sub)}</div>`
      + `<div style="${col};top:${px(446)};font:400 ${px(44)}/1 Jost;letter-spacing:.03em;${over(44 * u)}">${esc(it.line)}</div>`
      + `<div style="${col};top:${px(524)};font:500 ${px(URL_PX)}/1 Atk;letter-spacing:.03em;${over(URL_PX * u)}">${esc(it.url)}</div>`);
  }
  if (kind === 'watermark') {
    const M = WATERMARK;
    return page(`<img src="data:image/svg+xml;base64,${b64(it.mark)}" style="position:absolute;right:${(w * (1 - M.right)).toFixed(1)}px;bottom:${(h * (1 - M.bottom)).toFixed(1)}px;`
      + `height:${(h * M.height).toFixed(1)}px;opacity:${M.opacity};filter:drop-shadow(0 ${px(1)} ${px(5)} rgba(${NAVY},.5))">`);
  }
  throw new Error(`overlay: unknown kind ${kind}`);
}

// the WebM's alpha over its length: up over inS, held, down over outS
export const fadeFilter = ({ s, inS, outS }) => ['format=rgba', inS > 0 ? `fade=t=in:st=0:d=${inS}:alpha=1` : null, outS > 0 ? `fade=t=out:st=${+(s - outS).toFixed(3)}:d=${outS}:alpha=1` : null].filter(Boolean).join(',');

export async function drawOverlays(list, out) {
  mkdirSync(out, { recursive: true });
  const browser = await launchChrome(), files = [];
  try {
    const page = await browser.newPage({ viewport: { width: list.size[0], height: list.size[1] }, deviceScaleFactor: 1 });
    const items = [...list.captions.map((it) => ['caption', it]), ...(list.title ? [['title', list.title]] : []), ...(list.watermark ? [['watermark', list.watermark]] : [])];
    for (const [kind, it] of items) {
      const png = resolve(out, `${it.name}.png`), webm = resolve(out, `${it.name}.webm`), T = TIMING[kind];
      await page.setContent(overlayHtml(kind, it, list.size), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => Promise.all([...document.images].map((im) => im.decode())));
      await page.screenshot({ path: png, omitBackground: true, type: 'png' });
      files.push(png);
      if (!T) continue;   // the watermark: a still
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-framerate', String(list.fps), '-t', String(T.s), '-i', png, '-vf', fadeFilter(T),
        '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '24', '-auto-alt-ref', '0', '-an', webm], { stdio: 'inherit' });
      files.push(webm);
    }
  } finally { await browser.close(); }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2), arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
  if (!arg('--list') || !arg('--out')) { console.log('node tools/film/overlays.mjs --list <file.json> --out <dir>'); process.exit(2); }
  console.log((await drawOverlays(JSON.parse(readFileSync(resolve(ROOT, arg('--list')), 'utf8')), resolve(arg('--out')))).join('\n'));
}
