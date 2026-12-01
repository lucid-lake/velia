// The loading caption's honest lines and the voyage bar's weights (design 111, phase 1): the caption under the bar names the work
// the boot is doing now, plain noun first, the tech after the dot, with live counts ("The shaders · 21/29 compiled"); the bar
// gives each stage a share equal to its measured cost, so the line sails as the work goes. Pure: ui/loading.js feeds it the
// boot's stages (main.js loadStage), the facts the boot left (engine/loadMarks.js lmFacts) and the counts main.js tells it.
//   lineFor(stage, facts)      the caption for a stage (null: keep the one on screen)
//   viewLine({ landed, total, next })   the first view's line: what streams now, n of m
//   stageLine(gateState)       the phone build card's stage line (engine/buildGate.js state): the stage and its shader count
//   milestones(table)          the bar's floors and caps from WEIGHTS[table] ('desk' | 'phone')
//   createCaption({ put, now, set, clear })   the cadence: a stage line stands MIN_LINE_MS; counters update in place; a stage
//                              that ends before its turn is dropped, never queued
export const MAX_CHARS = 44;
export const MIN_LINE_MS = 700;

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
// facts: lmFacts() plus the counts main.js told (pipes: { built, n }, terrain: { files, bytes })
export function lineFor(stage, facts = {}) {
  const q = facts.quality?.name?.split(' ')[0];
  switch (stage) {
    case 'js': return 'Your browser · checking WebGPU';   // the page's first module: start.js asks for WebGPU next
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
// the first view's checks (engine/firstView.js names) in plain words
const VIEW_WORDS = { 'terrain+boat': 'lake bed', pipelines: 'shaders', ground: 'shore ground' };
export function viewLine({ landed = 0, total = 0, next = null } = {}) {
  if (!(total > 0)) return 'The shore · streaming';
  const n = next ? ` · ${VIEW_WORDS[next] ?? next}` : '';
  return fit(`The shore · ${Math.min(landed, total)}/${total}${n}`);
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
