// stills: derive a still's shipped files from its 3840 x 2160 master PNG.
//   node tools/stills/derive.mjs <id> <master.png> [--slug velia-emerald-bay-fannette] [--phone <phone-master.png>] [--out <dir>]
// writes (cwebp q 80, lower for a busy frame: the phone's budget below) brand/stills/load-<id>-{960,1280,1920}.webp and brand/photobook/thumb-<id>.webp (640 x 360);
// with --slug also <out>/velia-<slug>-3840x2160.jpg (q 88, a small credit bottom right, EXIF Copyright; sips has no Artist tag) and, with
// --phone, <out>/velia-<slug>-phone-1290x2796.jpg (credit bottom centre). <out> defaults to renders/photobook/wallpapers (not shipped
// in the repo: the download files go to R2). Needs cwebp and ImageMagick (magick).
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [id, master, ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : null; };
if (!/^[a-z0-9]+$/.test(id ?? '') || !master || !existsSync(master)) { console.error('usage: derive.mjs <id> <master.png> [--slug s] [--phone p.png] [--out dir]'); process.exit(2); }
const run = (c, a) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'] });
const stills = resolve(ROOT, 'brand/stills'), photobook = resolve(ROOT, 'brand/photobook');
mkdirSync(stills, { recursive: true }); mkdirSync(photobook, { recursive: true });
// the phone's load budget: the 1280 file a phone may take stays under 110 kB and the 1920 under 250 kB; a busy frame
// steps the quality down from 80 in 4s until both fit (never under 60)
const LIMIT = { 1280: 110_000, 1920: 250_000 };
for (let q = 80; ; q -= 4) {
  for (const w of [960, 1280, 1920]) run('cwebp', ['-quiet', '-q', String(q), '-resize', String(w), String(Math.round(w * 9 / 16)), master, '-o', resolve(stills, `load-${id}-${w}.webp`)]);
  const over = Object.entries(LIMIT).filter(([w, n]) => statSync(resolve(stills, `load-${id}-${w}.webp`)).size > n);
  if (!over.length || q <= 60) { if (over.length) console.warn(`derive: ${id} is over the budget at q ${q}`); else if (q < 80) console.log(`derive: ${id} at q ${q} (the phone's budget)`); break; }
}
run('cwebp', ['-quiet', '-q', '78', '-resize', '640', '360', master, '-o', resolve(photobook, `thumb-${id}.webp`)]);
const slug = opt('slug');
if (slug) {
  const out = resolve(opt('out') ?? resolve(ROOT, 'renders/photobook/wallpapers')); mkdirSync(out, { recursive: true });
  const credit = (src, dst, w, h, desk) => {
    const pt = Math.round(h * (desk ? 0.009 : 0.0065));
    run('magick', [src, '-resize', `${w}x${h}^`, '-gravity', 'center', '-extent', `${w}x${h}`, '-font', process.env.FONT ?? '/System/Library/Fonts/Supplemental/Arial.ttf', '-pointsize', String(pt), '-kerning', String(pt * 0.25),
      '-fill', 'rgba(255,248,235,0.55)', '-gravity', desk ? 'SouthEast' : 'South', '-annotate', desk ? `+${Math.round(w * 0.022)}+${Math.round(h * 0.022)}` : `+0+${Math.round(h * 0.04)}`,
      'VELIA · LAKE TAHOE SIM', '-set', 'comment', 'Velia (velia.lucidlakelabs.com)', '-quality', '88', '-strip', dst]);
    run('sips', ['-s', 'artist', 'Velia (velia.lucidlakelabs.com)', '-s', 'copyright', 'Velia (velia.lucidlakelabs.com)', dst, '--out', dst]);   // EXIF Copyright
  };
  credit(master, resolve(out, `velia-${slug}-3840x2160.jpg`), 3840, 2160, true);
  if (opt('phone')) credit(opt('phone'), resolve(out, `velia-${slug}-phone-1290x2796.jpg`), 1290, 2796, false);
}
console.log('derived', id);
