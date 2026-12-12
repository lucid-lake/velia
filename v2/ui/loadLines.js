// The loading caption's honest lines and the voyage bar's weights (design 111, phase 1): the caption under the bar names the work
// the boot is doing now, plain noun first, the tech after the dot, with live counts ("The shaders · 21/29 compiled"); the bar
// gives each stage a share equal to its measured cost, so the line sails as the work goes. Pure: ui/loading.js feeds it the
// boot's stages (main.js loadStage), the facts the boot left (engine/loadMarks.js lmFacts) and the counts main.js tells it.
//   lineFor(stage, facts)      the caption for a stage (null: keep the one on screen)
//   viewLine({ landed, total, item })   the first view's line: a pending check with its own count, n of m (viewItemLine)
//   VIEW_WEIGHTS[table], viewFraction(info, w), viewNext(f, info, w)   each check's measured share; the bar's place and next stop
//   coverWeights(w, cover)     the shares when the card waits for the whole shader build (cover 'card': the shaders' HELD_PIPE_SHARE)
//   createViewCycle()          the caption's turn through the pending checks (CYCLE_MS each)
//   stageLine(gateState)       the phone build card's stage line (engine/buildGate.js state): the stage and its shader count
//   milestones(table)          the bar's floors and caps from WEIGHTS[table] ('desk' | 'phone')
//   createCaption({ put, now, set, clear })   the cadence: a stage line stands MIN_LINE_MS; counters update in place; a stage
//                              that ends before its turn is dropped, never queued
export const MAX_CHARS = 44;
export const MIN_LINE_MS = 700;
export const NET_WAIT_LINE = 'The connection · trying again';

// each stage's share of the load (to ready), measured on a production build (dist-v2 on tools/serve_dist.mjs, a first visit, no
// cache, 2 runs each, 2026-12-01): desk = Chrome 1280 × 720, no throttle (ready 2.7 to 2.9 s); phone = a 390 × 844 touch page,
// CPU 4× slower, 1.6 Mbps down, 150 ms RTT (ready 34.2 to 34.5 s). The stages in boot order:
//   engine     the engine's chunk downloaded and run (start.js's gate to main.js's first line)
//   world      the device up, the world's objects and every pipeline declared, the terrain's first stage fetched beside it
//   pipelines  the first frame's pipelines compiled
//   lakebed    the sky's tables baked, the terrain's first stage awaited
//   boat       the boat built, the first frame drawn
//   view       the first view streamed (the shore, the forest, the towns: engine/firstView.js) up to ready
export const WEIGHTS = Object.freeze({
  desk: Object.freeze({ engine: 0.04, world: 0.14, pipelines: 0.04, lakebed: 0.01, boat: 0.11, view: 0.66 }),
  phone: Object.freeze({ engine: 0.19, world: 0.03, pipelines: 0.02, lakebed: 0.11, boat: 0.03, view: 0.62 }),
});
const ORDER = ['engine', 'world', 'pipelines', 'lakebed', 'boat', 'view'];
// the bar's milestone (ui/loadBar.js names, main.js stageOf) → the stage that begins there
export const STAGE_OF_MARK = Object.freeze({ js: 'engine', gate: 'engine', gpu: 'world', terrain: 'pipelines', water: 'lakebed', sky: 'lakebed', boat: 'boat', frame: 'view' });

// where each stage begins on the bar (the shares before it, summed) and where it ends (the next stage's start)
export function floors(table = 'desk') {
  const w = WEIGHTS[table] ?? WEIGHTS.desk;
  const sum = ORDER.reduce((s, k) => s + w[k], 0);
  const out = {}; let acc = 0;
  for (const k of ORDER) { out[k] = [acc / sum, (acc + w[k]) / sum]; acc += w[k]; }
  return out;
}
// the bar's milestones: name → [floor, cap, half ms]; the creep inside a stage approaches the next stage's floor, never past it
const HALF = { js: 1500, gate: 2500, gpu: 500, terrain: 900, water: 900, sky: 1200, boat: 500 };
export function milestones(table = 'desk') {
  const f = floors(table), out = {};
  for (const [m, half] of Object.entries(HALF)) { const [a, b] = f[STAGE_OF_MARK[m]]; out[m] = [+a.toFixed(4), +b.toFixed(4), half]; }
  return Object.freeze(out);
}
export const viewFloor = (table = 'desk') => floors(table).view[0];

const fit = (s) => (s.length <= MAX_CHARS ? s : `${s.slice(0, MAX_CHARS - 1)}…`);
const MB = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
const gpuName = (g) => {
  if (!g) return 'WebGPU';
  const v = g.vendor ? g.vendor[0].toUpperCase() + g.vendor.slice(1) : '';
  const a = (g.architecture ?? '').replace(/-/g, ' ');
  return [v, a].filter(Boolean).join(' ') || g.description || 'WebGPU';
};
// facts: lmFacts() plus the counts start.js and main.js told (gpuWait: { on }, netWait: { on }, pipes: { built, n }, terrain: { files, bytes })
export function lineFor(stage, facts = {}) {
  if (facts.netWait?.on) return NET_WAIT_LINE;   // a boot fetch retrying past engine/bootFetch.js BOOT_SLOW_MS: the stage's own line comes back after
  const q = facts.quality?.name?.split(' ')[0];
  switch (stage) {
    // start.js asks for WebGPU next; a slow driver's wait (engine/gpuCheck.js GATE_SLOW_MS) says so
    case 'js': return facts.gpuWait?.on ? 'Your browser · starting graphics' : 'Your browser · checking WebGPU';
    case 'gate': return 'The game engine · downloading';
    case 'gpu': return fit(`Your GPU · ${gpuName(facts.gpu)}${q ? ` · quality ${q}` : ''}`);
    case 'terrain': {
      const p = facts.pipes; if (!p?.n) return 'The shaders · compiling';
      return fit(`The shaders · ${p.built ?? 0}/${p.n} compiled`);
    }
    case 'water': return "The sky · baking its scattering tables";
    case 'sky': {
      const t = facts.terrain;
      return t?.files ? fit(`The lake bed · ${t.files} height grids${t.bytes ? `, ${MB(t.bytes)}` : ''}`) : 'The lake bed · height grids';
    }
    case 'boat': return 'The boat · hull, sails and crew';
    default: return null;
  }
}
// the first view's checks (engine/firstView.js names) in plain words: the noun the caption names, and what it says while a check
// has no count of its own yet
export const VIEW_NOUN = Object.freeze({ pipelines: 'The shaders', 'terrain+boat': 'The lake bed', forest: 'The forest', ground: 'The ground photo',
  towns: 'The towns', landmarks: 'The landmarks', buildings: 'The buildings', shore: 'The surf', harbour: 'The harbour', crew: 'The crew', kayaks: 'The kayaks' });
const VIEW_VERB = { pipelines: 'compiling', 'terrain+boat': 'uploading', harbour: 'building', crew: 'boarding', kayaks: 'launching' };
const num = (n) => Math.round(n).toLocaleString('en-US');
// a count in plain units: bytes as MB (one decimal), anything else as whole numbers with the unit after
export function countText({ done, total, unit } = {}) {
  if (!(total > 0) || !Number.isFinite(done)) return null;
  if (unit === 'bytes') return `${(done / 1048576).toFixed(1)}/${MB(total)}`;
  return `${num(done)}/${num(total)}${unit ? ` ${unit}` : ''}`;
}
// one pending check's line: "The ground photo · 34/80 tiles · 8/11"; the n/m of the checks drops first when the line is long
export function viewItemLine({ name, done = null, total = null, unit = null } = {}, { landed = 0, of = 0 } = {}) {
  const noun = VIEW_NOUN[name] ?? (name ? name[0].toUpperCase() + name.slice(1) : 'The shore');
  const what = countText({ done, total, unit }) ?? VIEW_VERB[name] ?? 'loading';
  const head = `${noun} · ${what}`;
  const tail = of > 0 ? ` · ${Math.min(landed, of)}/${of}` : '';
  return fit(head.length + tail.length <= MAX_CHARS ? head + tail : head);
}
// the first view's line with no pending check named (none left, or none known): what streams now, n of m
export function viewLine({ landed = 0, total = 0, item = null } = {}) {
  if (item) return viewItemLine(item, { landed, of: total });
  if (!(total > 0)) return 'The shore · streaming';
  return fit(`The shore · ${Math.min(landed, total)}/${total}`);
}
// each check's share of the first view (the bar's), measured on a production build, a first visit on a fresh origin (no shader
// cache: a returning visit compiles far faster), 2026-12-02, 4 desk runs and 2 phone runs (the marina and Off Fannette): the time
// from the previous check's landing to its own, in the order they landed, over the wait; the checks still out at the ceiling share
// what was left of it (desk: Chrome 1280 x 720, no throttle, ready 3 to 4 s after the first frame; phone: 390 x 844 touch, CPU 4x,
// 1.6 Mbps, 150 ms RTT, the link the bound: the forest, the ground photo and the surf out at the 22 s ceiling)
export const VIEW_WEIGHTS = Object.freeze({
  desk: Object.freeze({ pipelines: 0.212, 'terrain+boat': 0.044, forest: 0.112, ground: 0.123, towns: 0.028, landmarks: 0.028, buildings: 0.014, shore: 0.13, harbour: 0.071, crew: 0.1, kayaks: 0.138 }),
  phone: Object.freeze({ pipelines: 0.01, 'terrain+boat': 0.01, forest: 0.174, ground: 0.174, towns: 0.014, landmarks: 0.204, buildings: 0.13, shore: 0.174, harbour: 0.09, crew: 0.01, kayaks: 0.01 }),
});
// a card that waits for the whole shader build (src/core/features.js compileCover 'card': a held compiler, Safari with a cold shader
// cache: 163 deferred pipelines in 80 s of an 81 s wait after the first frame) waits mostly on the shaders: their share is then
// HELD_PIPE_SHARE of the whole, so the bar moves with each compile; any other cover keeps the measured weights
export const HELD_PIPE_SHARE = 0.8;
export function coverWeights(weights, cover, share = HELD_PIPE_SHARE) {
  if (cover !== 'card' || !(weights?.pipelines > 0)) return weights;
  const rest = Object.entries(weights).reduce((s, [k, w]) => s + (k === 'pipelines' ? 0 : w), 0);
  return Object.freeze({ ...weights, pipelines: rest > 0 ? (rest * share) / (1 - share) : 1 });
}
// the share of the first view done (info: main.js viewInfo, { names, items }): a landed check its whole weight, a pending one its
// weight times its own count's fraction (no count: nothing yet); a name with no weight gets the mean of the others
export function viewFraction({ names = [], items = [] } = {}, weights = {}) {
  if (!names.length) return 0;
  const given = names.map((n) => weights[n]).filter((w) => w > 0);
  const dflt = given.length ? given.reduce((a, b) => a + b, 0) / given.length : 1;
  const w = (n) => (weights[n] > 0 ? weights[n] : dflt);
  const pend = new Map(items.map((it) => [it.name, it]));
  let sum = 0, got = 0;
  for (const n of names) {
    sum += w(n);
    const it = pend.get(n);
    if (!it) got += w(n); else if (it.total > 0) got += w(n) * Math.min(1, Math.max(0, it.done / it.total));
  }
  return got / sum;
}
// the bar's next stop inside the first view: the share done now plus the least that any pending check still owes (its weight
// times what its count has left), so the glide never runs past the next real landing
export function viewNext(fraction, { names = [], items = [] } = {}, weights = {}) {
  const given = names.map((n) => weights[n]).filter((w) => w > 0);
  const dflt = given.length ? given.reduce((a, b) => a + b, 0) / given.length : 1;
  const sum = names.reduce((s, n) => s + (weights[n] > 0 ? weights[n] : dflt), 0) || 1;
  let least = Infinity;
  for (const it of items) {
    const w = (weights[it.name] > 0 ? weights[it.name] : dflt) / sum;
    const left = it.total > 0 ? w * (1 - it.done / it.total) : w;
    if (left < least) least = left;
  }
  return Math.min(1, fraction + (Number.isFinite(least) ? least : 0));
}
// the caption's turn through the pending checks: one check stands CYCLE_MS (its count updates in place meanwhile), then the
// next pending one in the gate's order; a check that lands hands over at once (createCaption still holds a line MIN_LINE_MS)
export const CYCLE_MS = 2200;
export function createViewCycle({ cycleMs = CYCLE_MS, now = () => performance.now(), order = [] } = {}) {
  let cur = null, since = -Infinity;   // order: every check's name in the gate's order (where a landed one stood)
  return {
    pick(items = []) {
      if (!items.length) { cur = null; return null; }
      const t = now(), i = items.findIndex((x) => x.name === cur);
      if (i >= 0 && t - since < cycleMs) return items[i];
      // the next one after the current in the gate's order (the current landed: the one that took its place)
      let next = items[0];
      if (cur != null) {
        if (i >= 0) next = items[(i + 1) % items.length];
        else { const k = order.indexOf(cur); next = items.find((x) => order.indexOf(x.name) > k) ?? items[0]; }
      }
      cur = next.name; since = t;
      return next;
    },
    setOrder(o) { order = [...o]; },
    get current() { return cur; },
  };
}
// the phone build card's stage line: the stage's plain noun and the pipelines built so far
const CARD_NOUN = { lake: 'The lake', forest: 'The forest', boat: 'The boat', sails: 'The modes', ready: 'Ready' };
export function stageLine(s = {}) {
  if (s.ready || s.stage === 'ready') return 'Ready';
  const noun = CARD_NOUN[s.stage] ?? 'The lake';
  if (!(s.total > 0)) return `${noun} · shaders`;
  if (s.built >= s.total) return `${noun} · streaming the view`;
  return fit(`${noun} · shaders ${s.built}/${s.total}`);
}

// the cadence. show(text, key): a new key is a new stage (it waits until the line on screen has stood MIN_LINE_MS; a newer stage
// meanwhile replaces it, so a short stage is dropped); the same key is a counter, put in place at once
export function createCaption({ put, now = () => performance.now(), set = (f, ms) => setTimeout(f, ms), clear = (t) => clearTimeout(t) } = {}) {
  let key = null, at = -Infinity, wait = null, pending = null;
  const flush = () => { wait = null; if (!pending) return; const p = pending; pending = null; key = p.key; at = now(); put(p.text, { fade: true }); };
  return {
    show(text, k = text) {
      if (text == null) return;
      if (k === key && !pending) { put(text, { fade: false }); return; }
      if (pending && pending.key === k) { pending.text = text; return; }
      pending = { text, key: k };
      const left = MIN_LINE_MS - (now() - at);
      if (left <= 0) { if (wait != null) clear(wait); flush(); } else if (wait == null) wait = set(flush, left);
    },
    get key() { return pending?.key ?? key; },
    dispose() { if (wait != null) clear(wait); wait = null; pending = null; },
  };
}
