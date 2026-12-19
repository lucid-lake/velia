// File-level parallelism only. Each file owns its browser and gets one
// independent process. Strict timing and retries need the GPU to themselves.
export function pagePlan(names, args, strict = false, defaultJobs = '1') {
  const option = (name, fallback) => {
    const values = args.filter(a => a.startsWith('--' + name + '='));
    if (values.length > 1 || args.includes('--' + name)) throw Error('use --' + name + '=value once');
    return values.length ? values[0].slice(name.length + 3) : fallback;
  };
  const jobs = Number(option('jobs', strict ? '1' : defaultJobs));
  if (![1, 2].includes(jobs) || (strict && jobs !== 1)) throw Error('use --jobs=1 or 2, strict needs 1');
  const shard = option('shard', '1/1');
  if (!/^[1-9]\d*\/[1-9]\d*$/.test(shard)) throw Error('use --shard=1/4 through --shard=4/4');
  const [index, count] = shard.split('/').map(Number);
  const files = [...names].sort();
  if (!files.length || index > count || count > files.length) throw Error('empty or invalid page selection');
  return { jobs, files: files.filter((_, i) => i % count === index - 1) };
}

// These pages measure wall time, capture individual frames across a
// camera transition or sample a moving scene across separate launches.
// Concurrent GPU work changes their observations. Run them before the pool.
const isolated = new Set([
  'airNearClouds', 'chartActivity', 'gliderReach', 'gliderStartRings',
  'gliderVeil', 'keyHelp', 'loadingFeel', 'marinaIntro', 'msaaLive', 'perfHud',
].map(id => id + '.page.mjs'));

export async function runQueue(files, jobs, run, times = new Map()) {
  const results = new Array(files.length);
  const shared = [];
  for (const [i, file] of files.entries()) {
    if (jobs > 1 && isolated.has(file)) results[i] = await run(file, i);
    else shared.push(i);
  }
  // Keep shard membership, isolated pages and reported results in their
  // original order. Only dispatch shared work longest first.
  if (jobs > 1 && times.size) shared.sort((a, b) => (times.get(files[b]) ?? 0) - (times.get(files[a]) ?? 0));
  let next = 0;
  async function worker() {
    while (next < shared.length) {
      const i = shared[next++];
      results[i] = await run(files[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, shared.length) }, worker));
  return results;
}
