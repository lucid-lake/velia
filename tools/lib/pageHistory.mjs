// Scheduling hints only. Use the summary at the end of recent local gates,
// bounded independently of the size of the browser diagnostics.
import { open, readdir } from 'node:fs/promises';
import { join } from 'node:path';

async function summary(path) {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    const tail = Buffer.alloc(Math.min(size, 64 * 1024));
    const { bytesRead } = await file.read(tail, 0, tail.length, size - tail.length);
    return tail.toString('utf8', 0, bytesRead);
  } finally {
    await file.close();
  }
}

export async function pageHistory(dir) {
  const times = new Map();
  let names;
  try { names = await readdir(dir); } catch { return times; }
  const logs = names.filter(name => /^postmerge-\d+\.log$/.test(name))
    .sort((a, b) => b.length - a.length || b.localeCompare(a));
  for (const log of logs.slice(0, 12)) {
    let text;
    try { text = await summary(join(dir, log)); } catch { continue; }
    const start = text.lastIndexOf('\ntest:pages (v2) summary (');
    if (start < 0) continue;
    for (const [, file, seconds] of text.slice(start).matchAll(/^  pass\s+(\S+\.page\.mjs)  (\d+) s, load /gm)) {
      if (!times.has(file) && +seconds > 0) times.set(file, +seconds);
    }
  }
  return times;
}
