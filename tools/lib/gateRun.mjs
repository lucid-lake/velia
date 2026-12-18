// A gate owns its log and lane directory from reservation until reporting.
// Exclusive creation protects overlapping starts and preserves interrupted runs.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function reserveRun(dir) {
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const name of readdirSync(dir)) {
    const match = /^postmerge-(\d+)\.(?:log|lanes)$/.exec(name);
    if (match && Number.isSafeInteger(+match[1])) n = Math.max(n, +match[1]);
  }
  while (Number.isSafeInteger(++n)) {
    const prefix = join(dir, 'postmerge-' + String(n).padStart(3, '0'));
    try {
      writeFileSync(prefix + '.log', '', { flag: 'wx' });
      mkdirSync(prefix + '.lanes');
      return prefix;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw Error('gate run number out of range');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) console.log(reserveRun('renders'));
