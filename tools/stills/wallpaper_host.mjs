// stills: what the Photobook's download buttons need on the wallpaper host, and whether a folder has it.
//   node tools/stills/wallpaper_host.mjs [<dir>]     lists every full-size file the downloads use (3840 x 2160, and 1290 x 2796 where a row
//                                                    has phoneFile), and marks each present or missing in <dir> (default renders/photobook/wallpapers)
//   node tools/stills/wallpaper_host.mjs --cors      prints the bucket's CORS rules (tools/stills/wallpaper-host-cors.json)
// The files are served from the host named at build by VITE_WALLPAPER_BASE (no trailing slash). A touch device fetches a file into a blob so the
// share sheet can save it inside the tap, and a desktop on another host fetches it too: both need the host to answer with CORS headers (the rules
// file). Without them the button opens the file in a new tab, which still works. Uploading is a separate, deliberate step.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitingForUpload } from '../../v2/ui/photobookData.js';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.argv[2] === '--cors') { process.stdout.write(readFileSync(resolve(ROOT, 'tools/stills/wallpaper-host-cors.json'), 'utf8')); process.exit(0); }
const rows = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8')).stillRows;
const dir = resolve(process.argv[2] ?? resolve(ROOT, 'renders/photobook/wallpapers'));
let missing = 0;
for (const name of waitingForUpload(rows)) {
  const f = resolve(dir, name), ok = existsSync(f);
  if (!ok) missing++;
  console.log(`${ok ? 'present' : 'MISSING'}  ${name}${ok ? `  ${(statSync(f).size / 1048576).toFixed(2)} MB` : ''}`);
}
console.log(`${missing} of ${waitingForUpload(rows).length} files missing in ${dir}`);
