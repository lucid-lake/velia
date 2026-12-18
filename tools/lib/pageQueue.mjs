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

export async function runQueue(files, jobs, run) {
  let next = 0;
  const results = new Array(files.length);
  async function worker() {
    while (next < files.length) {
      const i = next++;
      results[i] = await run(files[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, worker));
  return results;
}
