// Checks on an assembled Pages upload folder; returns a list of failures (empty = ok). Used by site.mjs and its test.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function siteFails(out) {
  const fails = [];
  const nf = join(out, '404.html');
  if (!existsSync(nf)) fails.push('dist-site has no top-level 404.html: Pages would serve index.html with 200 for a missing file, and the immutable /assets/* header would cache it');
  else if (!/<title>[^<]*Not found/i.test(readFileSync(nf, 'utf8'))) fails.push('404.html is not the not-found page');
  const hp = join(out, '_headers');
  if (!existsSync(hp)) fails.push('dist-site has no _headers');
  else if (!/^\/404\.html\s*\n\s+Cache-Control:\s*no-store/m.test(readFileSync(hp, 'utf8'))) fails.push('_headers does not set Cache-Control: no-store on /404.html');
  return fails;
}
