// The static import graph from an entry, as the bundler follows it into one chunk: `import x from '…'`, `import '…'`,
// `export … from '…'` (relative specifiers only); dynamic `import('…')` is its own chunk and is not followed.
//   staticReach(entry) → Map(file → the file that imported it; the entry → null)
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')).join('\n');
// static imports and re-exports only: `import x from '…'`, `import '…'`, `export … from '…'` (not `import('…')`)
const STATIC = /(?:^|[^\w$.])(?:import|export)\s*(?:[\w*\s{},$]*?\s*from\s*)?['"]([^'"]+)['"]/g;

export function staticReach(entry) {
  const via = new Map([[entry, null]]), stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (!f.endsWith('.js') || !existsSync(f)) continue;
    for (const m of strip(readFileSync(f, 'utf8')).matchAll(STATIC)) {
      const spec = m[1];
      if (!spec.startsWith('.')) continue;
      let r = resolve(dirname(f), spec.split('?')[0]);
      if (!existsSync(r) && existsSync(r + '.js')) r += '.js';
      if (!via.has(r)) { via.set(r, f); stack.push(r); }
    }
  }
  return via;
}
