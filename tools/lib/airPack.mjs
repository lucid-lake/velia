// The air pack in a build (v2/living/airPack.js AIR_PACK): the files a first glider pick fetches. The glider's chunk (the one naming
// `mark`, its wing's pipeline) and every chunk it imports statically, less the boot's: the entry scripts' static closure and the
// chunks those import at boot (start.js's main chunk) with their static closures. Pure: the chunk graph is passed in.
//   airPackFiles({ code: Map(file → source), entries: [file], mark }) → [file]
//   airPackCheck({ files, bytes: (file) → n, ceiling, target }) → { ok, bytes, line }
const statics = (src) => [...src.matchAll(/(?:\bimport|\bexport)\s*(?:[\w*{}\s,$]+?\s*from\s*)?["'`]\.\/([\w.-]+\.js)["'`]/g)].map((m) => m[1]);
const dynamics = (src) => [...src.matchAll(/import\(\s*["'`]\.\/([\w.-]+\.js)["'`]\s*\)/g)].map((m) => m[1]);

export function airPackFiles({ code, entries, mark }) {
  const glider = [...code.keys()].find((f) => code.get(f).includes(mark));
  if (!glider) throw new Error(`air pack: no chunk names ${JSON.stringify(mark)}`);
  const closeOver = (starts) => {
    const set = new Set();
    const walk = (f) => { if (set.has(f) || !code.has(f)) return; set.add(f); for (const g of statics(code.get(f))) walk(g); };
    for (const s of starts) walk(s);
    return set;
  };
  const b0 = closeOver(entries);
  const boot = closeOver([...b0, ...[...b0].flatMap((f) => dynamics(code.get(f))).filter((f) => f !== glider)]);
  return [...closeOver([glider])].filter((f) => !boot.has(f));
}

const MB = (n) => `${(n / 1e6).toFixed(2)} MB`;
export function airPackCheck({ files, bytes, ceiling, target = null }) {
  const total = files.reduce((s, f) => s + bytes(f), 0), ok = total <= ceiling;
  const line = `air pack: ${files.length} files, ${MB(total)} (ceiling ${MB(ceiling)}${target ? `, target ${MB(target)}` : ''})${ok ? '' : ': over the ceiling'}`;
  return { ok, bytes: total, line };
}
