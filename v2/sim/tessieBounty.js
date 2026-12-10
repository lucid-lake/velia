// Play as Tessie, the bounty and her level (the Tessie RPG, phase 1; behind ?tessierpg=1). Pure: no DOM, no clock of its own (the
// caller passes the day as a string), no Math.random. One localStorage key per device, like every Velia save.
//   the bounty   how many of each boat type she has wrecked (a knockdown) or splashed (a kayak pair), the first day, and three
//                records: the deepest strike start (m under when it began), the unseen wrecks (struck from HIDDEN, deeper than 8 m),
//                the fastest (s from the Sonar ping that marked the boat or the Lure that lured it to the hit, while the mark or the lure lasts)
//   the XP       per wreck by type (BOUNTY.xp), × 1.5 from HIDDEN, × 1.5 on a boat that had seen her, × 3 the first of a type; a set
//                (every type of a region) + 25 once; × 0.5 for each earlier wreck of the same boat within BOUNTY.repeatS (the caller
//                counts them: hit.repeat), never under 1 XP (camping one boat, the Halcyon above all, paid more than roaming); × 1.5 on a
//                boat a Sonar ping marked or a Lure called within the last BOUNTY.markedS (hit.marked: Sonar and Lure earn XP that way)
//   the level    1 to 20; level L → L + 1 needs 5L + 5 XP (level 2 at 10, level 5 at 70, level 10 at 270, level 20 at 1,045)
//   the points   one a level (19 in all); a point unlocks a skill (rank 0 → 1) or grows one by a rank, to rank 4; Dash's rank 1 is
//                free; a skill unlocks only after the one before it (Dash → Sonar → Lure → Nimble → Pounce). Points are derived (earned −
//                spent) on every read, so a point is never lost, whatever the save holds
//   the skills   (skills v2) three actives you press, Dash, Sonar and Lure (slots 1–3), and two passives that work on their own, Nimble and
//                Pounce (slots 4–5, PASSIVE: round tiles marked AUTO, no key action)
//   the save     BOUNTY.key { _v: 3, xp, level, points, byType: { sail: { wrecked, splashed, first, deepestM, unseen, fastestS } … },
//                ranks: { dash: 1, sonar: 0 … }, trials: { sonar: 5, lure: 5, pounce: 5 }, sets: [], moved }; the old knock total
//                (BOUNTY.knocksKey) moves into sail.wrecked on the first read (no XP: a count only). An older save (_v 1 or 2, the
//                five skills Dash, Lure, Sonar, Tail Surge, Breach) keeps its bounty, XP, level and Dash's ranks; every other rank comes
//                back as a point (moved: how many, for the one line that says so) and the trials start again
//   the seen     seen: [entry ids] (additive, no _v change): the Boats tab's entries she has found; T.see(id) → true when new
//   the hunts    hunts: [hunt ids] (additive, no _v change): the HUNTS she has completed, each once, + BOUNTY.hunt XP
//   the trials   Sonar, Lure and Pounce (TRIAL_SKILLS) have BOUNTY.trials (5) free uses while locked, in any order (the unlock order
//                binds only a point); a trial use acts as rank 1; only a real use spends one (T.trial(id)), never below 0; Nimble has none
//                (a passive stat has no use to count)
//   const T = createTessieBounty({ storage, errors });   every call reads the store afresh and writes it back (two holders never fight); with no
//                store, or one that throws, every holder of it shares one save in memory; a save of an unknown (newer) _v is never written;
//                a stored save that cannot be read is copied once to BOUNTY.key + '.corrupt' (never overwritten) before the new
//                save replaces it, and the event goes to console.error and to errors (an array, optional)
//   T.score({ kind, depthM, seen, hidden, skill, sinceS, splash, repeat, marked }, { day }) → { xp, base, mult, first, set, hunts, levels, repeat, marked, state } or null
//                marked: the skill that marked the boat ('sonar' a ping found it, 'lure' a Lure called it) or a falsy value
//   T.spend(id) → { ok, why, state };  T.trial(id) → { ok, why, left, first, last, state };  T.can(id) → null | why;  T.state() → the save with its derived level, points, toNext
//   T.legend() → { level, k (share inside this level, 0…1), xp, at, next, points };  T.clearMoved() (skills v2's refund line said)
// Phase 6a: the boats at anchor ('still', from a hit's 'anchored'), the paddle-wheeler (splashed) and a Regatta rival score; their rows were in
// the save since phase 1, so its shape (and _v) is unchanged; setProgress(s, set) for the Logbook's set rows
export const BOUNTY = Object.freeze({
  key: 'lakeshore.tessie.bounty.v1', knocksKey: 'lakeshore.tessie.knocks.v1', v: 4,   // _v 3: skills v2 (a _v 1 or 2 save migrates); _v 4: runabouts by hull with a South Lake count, a paddleboard row (a _v 3 save migrates)
  trials: 5,                   // free uses of each locked trial skill (Sonar, Lure, Pounce)
  // XP per wreck by type (the bounty's kinds: sail the busy lake's sailboats, halcyon your boat, rival a Regatta boat, glass the glass
  // boat, kayak a pair splashed or tipped, paddle the paddle-wheeler, still a boat at anchor; South Lake's traffic: runabout a runabout
  // knocked down, jetski the jet ski's rider splashed: he ducks, never in the water)
  xp: Object.freeze({ kayak: 1, still: 2, sail: 3, halcyon: 4, rival: 5, glass: 6, paddle: 10, runabout: 3, jetski: 2, sup: 1 }),
  hidden: 1.5, seen: 1.5, first: 3, set: 25, hunt: 15,
  marked: 1.5, markedS: 30,    // a boat a Sonar ping marked or a Lure called in the last 30 s pays × 1.5 (the caller decides: hit.marked)
  repeatS: 120, repeatK: 0.5,  // the same boat wrecked again within 120 s: × 0.5 a time (a boat comes back from its 45 s grace; roaming boats
                               // meet the same hull again after 150–190 s, camping one every 46 s)
  hiddenM: 8,                  // m: deeper than this at the strike's start is HIDDEN (v2/sim/tessiePlay.js PLAY.hiddenM)
  maxLevel: 20, rankCap: 4,
});
// the types in the tab's order; live: a target on the water today (the rest wait for their boats: the Regatta's, the anchorages',
// the paddle-wheeler's route)
export const TYPES = Object.freeze([
  Object.freeze({ id: 'sail', name: 'Lake sailboats', live: true }),
  Object.freeze({ id: 'halcyon', name: 'Your Halcyon', live: true }),
  Object.freeze({ id: 'glass', name: 'The glass boat', live: true }),
  Object.freeze({ id: 'kayak', name: 'Kayak pairs', live: true, splash: true }),
  Object.freeze({ id: 'rival', name: 'Regatta rivals', live: false }),   // kept for the save's shape; in no set (phase 6b): rivals sail only in races, where she is never played
  Object.freeze({ id: 'still', name: 'Boats at anchor', live: true }),     // phase 6: knocked down at anchor (v2/sim/anchoredBoats.js knock)
  Object.freeze({ id: 'paddle', name: 'The paddle-wheeler', live: true, splash: true }),   // phase 6: her decks splashed (a 300 t hull is never knocked down)
  Object.freeze({ id: 'runabout', name: 'Runabouts', live: true }),
  Object.freeze({ id: 'jetski', name: 'Jet skis', live: true, splash: true }),
  Object.freeze({ id: 'sup', name: 'Paddleboards', live: true, splash: true }),   // splashed: the paddler kneels
]);
// a hit's kind (v2/sim/tessieHits.js) → its bounty type: each type under its own name (a Regatta rival too, whenever a hit names one),
// but the runabouts are 'power' on the water and the boats at anchor 'anchored' (a 'still' hull is a moored decoration, never hit)
export const BOUNTY_KIND = Object.freeze({ ...Object.fromEntries(TYPES.filter((t) => t.id !== 'runabout' && t.id !== 'still').map((t) => [t.id, t.id])), power: 'runabout', anchored: 'still' });
// is a type's hit a splash (counted as splashed: a kayak pair, the jet ski's rider, the paddle-wheeler's decks)
export const splashType = (id) => !!TYPES.find((t) => t.id === id)?.splash;
// the sets (phase 6): a row group each in her Logbook tab; a complete set earns BOUNTY.set once and its legend line once on the
// skipper's line (its lean kind: v2/ui/leanSkipper.js)
export const SETS = Object.freeze([
  // phase 6b: no Regatta rival row (a rival sails only in a race, where she is never played: the set could never complete)
  Object.freeze({ id: 'emerald', name: 'Emerald Bay', types: Object.freeze(['halcyon', 'sail', 'glass', 'kayak']), kind: 'tip.tessie.legend.emerald', legend: "They're talking about you at the tea house." }),
  Object.freeze({ id: 'south', name: 'South Lake', types: Object.freeze(['paddle', 'still', 'kayak', 'runabout', 'jetski']), kind: 'tip.tessie.legend.south', legend: 'The paddle-wheeler changed its route.' }),
]);
// the hunts: four goals that live only in her Book (never on screen in play), each judged from the hit just scored and the save
// after it; each completes once, earns BOUNTY.hunt and says its line once on the skipper's line (its lean kind: v2/ui/leanSkipper.js).
// hit: { kind, hidden, splash, marked } as scoreInto read it; of and count: a hunt with a count shows its progress in the Book
const kindsWrecked = (s) => TYPES.filter((t) => (s.byType[t.id]?.wrecked ?? 0) > 0).length;
export const HUNTS = Object.freeze([
  Object.freeze({ id: 'unseen', name: 'Knock a sailboat down from HIDDEN', kind: 'tip.tessie.hunt.unseen', line: 'Unseen, from below. The lake will talk.', done: (hit) => hit.kind === 'sail' && hit.hidden && !hit.splash }),
  Object.freeze({ id: 'lured', name: 'Splash a kayak pair a Lure called', kind: 'tip.tessie.hunt.lured', line: 'They paddled over to look. They paddled home wet.', done: (hit) => hit.kind === 'kayak' && hit.splash && hit.marked === 'lure' }),
  Object.freeze({ id: 'pinged', name: 'Wreck a boat a Sonar ping found', kind: 'tip.tessie.hunt.pinged', line: 'The ping found it. She did the rest.', done: (hit) => !hit.splash && hit.marked === 'sonar' }),
  Object.freeze({ id: 'roam', name: 'Wreck three kinds of boat', kind: 'tip.tessie.hunt.roam', line: 'Three kinds of hull. Every marina knows her now.', of: 3, count: kindsWrecked, done: (hit, s) => kindsWrecked(s) >= 3 }),
]);
// a set's progress in a save: { got (types with a wreck or a splash), of, done (earned) }
// a set slot's count: the South Lake set's runabout slot counts only a runabout from a South Lake start (the Emerald Bay, Sand Harbor and Tahoe City boats never complete it)
export const slotCount = (s, set, t) => (set.id === 'south' && t === 'runabout' ? s.byType.runabout?.south ?? 0 : (s.byType[t]?.wrecked ?? 0) + (s.byType[t]?.splashed ?? 0));
export function setProgress(s, set) {
  const got = set.types.filter((t) => slotCount(s, set, t) > 0).length;
  return { got, of: set.types.length, done: s.sets.includes(set.id) };
}
// the five skills in their slots' order: the unlock order too (skills v2: three actives, then two passives)
export const SKILL_ORDER = Object.freeze(['dash', 'sonar', 'lure', 'nimble', 'pounce']);
export const SKILL_NAMES = Object.freeze({ dash: 'Dash', sonar: 'Sonar', lure: 'Lure', nimble: 'Nimble', pounce: 'Pounce' });
export const SKILL_PLURALS = Object.freeze({ dash: 'Dashes', sonar: 'Sonars', lure: 'Lures', nimble: 'Nimbles', pounce: 'Pounces' });
// the passives: they work on their own (no key action; their slots are round, marked AUTO)
export const PASSIVE = Object.freeze(['nimble', 'pounce']);
export const isPassive = (id) => PASSIVE.includes(id);
// the skills with free trials (Nimble has none: a passive stat has no use to count)
export const TRIAL_SKILLS = Object.freeze(['sonar', 'lure', 'pounce']);
const fullTrials = () => Object.fromEntries(TRIAL_SKILLS.map((id) => [id, BOUNTY.trials]));

// XP to go from level L to L + 1, and the total XP at which level L starts
export const xpToNext = (L) => 5 * L + 5;
export const xpAt = (L) => { const n = Math.max(0, Math.min(BOUNTY.maxLevel, L | 0) - 1); return 5 * n * (n + 1) / 2 + 5 * n; };
export function levelOf(xp) {
  let L = 1;
  while (L < BOUNTY.maxLevel && xp >= xpAt(L + 1)) L++;
  return L;
}
const blankType = (id) => ({ wrecked: 0, splashed: 0, ...(id === 'runabout' ? { south: 0 } : {}), first: null, deepestM: null, unseen: 0, fastestS: null });
export function blankSave() {
  return { _v: BOUNTY.v, xp: 0, level: 1, points: 0, byType: Object.fromEntries(TYPES.map((t) => [t.id, blankType(t.id)])), ranks: Object.fromEntries(SKILL_ORDER.map((id) => [id, id === 'dash' ? 1 : 0])), trials: fullTrials(), sets: [], moved: 0, seen: [], hunts: [] };
}
const nat = (v) => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
const numOrNull = (v) => (v == null || !Number.isFinite(+v) ? null : +v);
// the ranks spent beyond Dash's free one
export const spent = (ranks) => SKILL_ORDER.reduce((s, id) => s + (ranks[id] ?? 0), 0) - 1;
// a save made whole: unknown fields dropped, numbers sane, ranks within 0…4 (Dash at least 1) and in the unlock order, the level and
// the points derived from the XP and the ranks (a point is never lost: points = the levels gained − the ranks bought)
export function normalise(raw) {
  const s = blankSave();
  if (!raw || typeof raw !== 'object') return s;
  s.xp = nat(raw.xp);
  for (const t of TYPES) {
    const r = raw.byType?.[t.id]; if (!r || typeof r !== 'object') continue;
    s.byType[t.id] = { wrecked: nat(r.wrecked), splashed: nat(r.splashed), ...(t.id === 'runabout' ? { south: r.south == null ? nat(r.wrecked) + nat(r.splashed) : nat(r.south) } : {}), first: typeof r.first === 'string' ? r.first : null, deepestM: numOrNull(r.deepestM), unseen: nat(r.unseen), fastestS: numOrNull(r.fastestS) };
  }
  let open = true;
  for (const id of SKILL_ORDER) {
    const v = Math.min(BOUNTY.rankCap, nat(raw.ranks?.[id]));
    s.ranks[id] = id === 'dash' ? Math.max(1, v) : open ? v : 0;   // a rank past a locked slot was never reachable: refunded
    if (s.ranks[id] === 0) open = false;
  }
  // the trials: 0 … 5 each; a save without them (a _v 1 save) gets the full 5
  for (const id of TRIAL_SKILLS) { const v = raw.trials?.[id]; s.trials[id] = v == null || !Number.isFinite(+v) ? BOUNTY.trials : Math.min(BOUNTY.trials, nat(v)); }
  s.sets = Array.isArray(raw.sets) ? SETS.map((x) => x.id).filter((id) => raw.sets.includes(id)) : [];
  s.moved = nat(raw.moved);
  s.seen = Array.isArray(raw.seen) ? [...new Set(raw.seen.filter((x) => typeof x === 'string' && x.length <= 24))].slice(0, 40) : [];   // the Boats tab's entries she has found (v2/sim/tessieGuide.js)
  s.hunts = Array.isArray(raw.hunts) ? HUNTS.map((h) => h.id).filter((id) => raw.hunts.includes(id)) : [];
  s.level = levelOf(s.xp);
  // more ranks than levels (a hand-edited save): the newest unlocks are refunded from the top, never the player's earned points
  while (spent(s.ranks) > s.level - 1) { const id = [...SKILL_ORDER].reverse().find((k) => s.ranks[k] > (k === 'dash' ? 1 : 0)); s.ranks[id]--; }
  s.points = s.level - 1 - spent(s.ranks);
  return s;
}
// the first read: the save, or a new one carrying the old knock total into sail.wrecked. frozen: a save of a _v this build does not
// know (a newer build's): read as well as it can be (normalise), never written over (the holder keeps the session's play in memory)
const PLAUSIBLE = ['xp', 'byType', 'ranks', 'trials'];   // a save with no _v but one of these is an early save: migrated, everything kept
export function migrate(rawBounty, rawKnocks) {
  if (rawBounty != null) { try { const j = typeof rawBounty === 'string' ? JSON.parse(rawBounty) : rawBounty;
    if (j && typeof j === 'object' && !Array.isArray(j)) {
      if (j._v === BOUNTY.v) return { save: normalise(j), migrated: false };
      if (j._v === 3) return { save: normalise(j), migrated: true };   // _v 4: the runabout's South Lake count starts at its old total (nothing earned is lost; a done set stays done)
      if (j._v === 1 || j._v === 2 || (j._v == null && PLAUSIBLE.some((k) => k in j))) return toV3(j);   // skills v2: the old ranks come back as points
      if (j._v != null) return { save: normalise(j), migrated: false, frozen: true };   // an unknown (newer) _v: never written over
    }
  } catch { /* a corrupt save: start again (below) */ } }
  const s = blankSave();
  const n = nat(rawKnocks);
  if (n) s.byType.sail.wrecked = n;
  return rawBounty != null ? { save: s, migrated: true, corrupt: true } : { save: s, migrated: true };   // corrupt: a stored save that could not be read
}
// an older save (_v 1, 2 or none: the five skills Dash, Lure, Sonar, Tail Surge, Breach) made a _v 3 one: the bounty, the XP, the level,
// the sets and Dash's ranks kept; every other rank refunded as a point (moved: how many, for the one line); the trials full again
function toV3(j) {
  const old = j.ranks && typeof j.ranks === 'object' ? j.ranks : {};
  const dash = Math.max(1, Math.min(BOUNTY.rankCap, nat(old.dash) || 1));
  const others = Object.entries(old).reduce((n, [k, v]) => n + (k === 'dash' ? 0 : Math.min(BOUNTY.rankCap, nat(v))), 0);
  const s = normalise({ ...j, ranks: { dash }, trials: null });
  s.moved = Math.min(others, s.points);
  return { save: s, migrated: true, moved: s.moved };
}
// one wreck scored into a save (mutates and returns it): hit { kind, depthM, seen, hidden, skill, sinceS, splash }; day: 'YYYY-MM-DD'
export function scoreInto(s, hit, { day = null } = {}) {
  const kind = hit?.kind, base = BOUNTY.xp[kind], row = s.byType[kind];
  if (!base || !row) return null;
  const depthM = Number.isFinite(hit.depthM) ? Math.max(0, hit.depthM) : 0;
  const hidden = hit.hidden != null ? !!hit.hidden : depthM > BOUNTY.hiddenM;
  const first = row.wrecked + row.splashed === 0;
  const repeat = first ? 0 : nat(hit.repeat);
  const marked = !!hit.marked, splash = !!hit.splash;
  const mult = (hidden ? BOUNTY.hidden : 1) * (hit.seen ? BOUNTY.seen : 1) * (first ? BOUNTY.first : 1) * (marked ? BOUNTY.marked : 1) * BOUNTY.repeatK ** repeat;
  if (splash) row.splashed++; else row.wrecked++;
  if (kind === 'runabout' && (hit.home == null || hit.home === 'south')) row.south = (row.south ?? 0) + 1;
  if (first) row.first = day;
  row.deepestM = Math.max(row.deepestM ?? 0, +depthM.toFixed(1));
  if (hidden) row.unseen++;
  if (Number.isFinite(hit.sinceS)) row.fastestS = row.fastestS == null ? +hit.sinceS.toFixed(1) : Math.min(row.fastestS, +hit.sinceS.toFixed(1));
  let xp = Math.max(1, Math.round(base * mult)), set = null;
  for (const S of SETS) {
    if (s.sets.includes(S.id) || !S.types.includes(kind)) continue;
    if (S.types.every((t) => slotCount(s, S, t) > 0)) { s.sets.push(S.id); xp += BOUNTY.set; set = S.id; }
  }
  const judged = { kind, hidden, splash, marked: hit.marked }, hunts = [];
  for (const H of HUNTS) if (!s.hunts.includes(H.id) && H.done(judged, s)) { s.hunts.push(H.id); xp += BOUNTY.hunt; hunts.push(H.id); }
  const was = levelOf(s.xp);
  s.xp += xp; s.level = levelOf(s.xp); s.points = s.level - 1 - spent(s.ranks);
  const levels = []; for (let L = was + 1; L <= s.level; L++) levels.push(L);
  return { xp, base, mult, first, hidden, set, hunts, levels, repeat, marked };
}
// why a point cannot go to this skill now (null: it can)
export function canSpend(s, id) {
  const i = SKILL_ORDER.indexOf(id); if (i < 0) return 'unknown';
  if (s.ranks[id] >= BOUNTY.rankCap) return 'max';
  if (s.ranks[id] === 0 && i > 0 && s.ranks[SKILL_ORDER[i - 1]] === 0) return 'order';
  if (s.points <= 0) return 'points';
  return null;
}
export function spendInto(s, id) {
  const why = canSpend(s, id); if (why) return { ok: false, why };
  s.ranks[id]++; s.points = s.level - 1 - spent(s.ranks);
  return { ok: true, why: null, rank: s.ranks[id] };
}
// the free uses left of a skill (0: none, or not a trial skill)
export const trialsLeft = (s, id) => (TRIAL_SKILLS.includes(id) && s?.trials ? s.trials[id] ?? 0 : 0);
// one free use spent (mutates): only a locked skill with trials left; { ok, why, left, first (the first one used), last (none left now) }
export function trialInto(s, id) {
  if (!TRIAL_SKILLS.includes(id)) return { ok: false, why: 'unknown', left: 0 };
  if (s.ranks[id] > 0) return { ok: false, why: 'unlocked', left: s.trials[id] };
  const n = s.trials[id] ?? 0; if (n <= 0) return { ok: false, why: 'none', left: 0 };
  s.trials[id] = n - 1;
  return { ok: true, why: null, left: n - 1, first: n === BOUNTY.trials, last: n === 1 };
}
// the level's share for the XP bar: { level, k, xp, at (this level's start), next (the next level's start; null at 20), points (to spend) }
export function legendOf(s) {
  const L = levelOf(s.xp), at = xpAt(L), next = L < BOUNTY.maxLevel ? xpAt(L + 1) : null;
  return { level: L, xp: s.xp, at, next, k: next == null ? 1 : Math.min(1, Math.max(0, (s.xp - at) / (next - at))), points: Math.max(0, s.points ?? 0) };
}

// the save's skill ranks, read-only (never written, never migrated in the store): null when this device has no bounty save
// (phase 6b: the Regatta's Tessie's Deep, where the staged Tessie carries them: v2/regatta/tessieDeep.js actsOf)
export function readRanks(storage) {
  let raw = null;
  try { raw = storage?.getItem(BOUNTY.key) ?? null; } catch { return null; }
  if (raw == null) return null;
  return { ...migrate(raw, null).save.ranks };
}

// the page's memory of the save when the store cannot hold it, one per store (null: no store) and shared by every holder of that store
// (the player's and the Logbook's): no store, a store that throws (a private window), or a frozen save (a newer _v) live here
const MEMORY = new WeakMap(), NO_STORE = {};
const memoryOf = (storage) => { const k = storage && typeof storage === 'object' ? storage : NO_STORE; let m = MEMORY.get(k); if (!m) MEMORY.set(k, (m = { save: null, broken: false, frozen: false })); return m; };

export function createTessieBounty({ storage = null, errors = null } = {}) {
  const mem = memoryOf(storage);   // no store, one that throws, or a newer save: the page's life, shared with every other holder
  const inMemory = () => !storage || mem.broken || mem.frozen;
  const get = (k) => { try { return storage?.getItem(k) ?? null; } catch { return null; } };
  const read = () => {
    if (inMemory()) return mem.save ?? (mem.save = blankSave());
    const raw = get(BOUNTY.key);
    const { save, migrated, frozen, corrupt } = migrate(raw, get(BOUNTY.knocksKey));
    if (frozen) { mem.frozen = true; mem.save = save; return save; }   // the stored save stays as it is
    if (corrupt) backup(raw);
    if (migrated) write(save);
    return save;
  };
  // the unreadable save's raw string, kept once at BOUNTY.key + '.corrupt': an existing backup is never overwritten
  const backup = (raw) => {
    const k = `${BOUNTY.key}.corrupt`;
    let msg;
    try { if (storage.getItem(k) == null) { storage.setItem(k, String(raw)); msg = `kept at ${k}`; } else msg = `${k} already held, kept as it is`; } catch (e) { msg = `backup failed: ${e?.message ?? e}`; }
    const line = `tessie save unreadable (${String(raw).length} chars), started again; ${msg}`;
    console.error(line);
    errors?.push?.(line);
  };
  const write = (s) => { if (inMemory()) { mem.save = s; return; } try { storage.setItem(BOUNTY.key, JSON.stringify(s)); } catch { mem.broken = true; mem.save = s; } };
  return {
    state: () => read(),
    legend: () => legendOf(read()),
    score(hit, opts = {}) { const s = read(), r = scoreInto(s, hit, opts); if (!r) return null; write(s); return { ...r, state: s }; },
    can: (id) => canSpend(read(), id),
    spend(id) { const s = read(), r = spendInto(s, id); if (r.ok) write(s); return { ...r, state: s }; },
    trial(id) { const s = read(), r = trialInto(s, id); if (r.ok) write(s); return { ...r, state: s }; },
    trialsLeft: (id) => trialsLeft(read(), id),
    // skills v2: the points an older save got back (moved), once its line has been said: cleared so it is never said again
    // the Boats tab: an entry found (a Sonar mark, or a pass within 60 m); true when it is new
    see(id) { if (typeof id !== 'string') return false; const s = read(); if (s.seen.includes(id)) return false; s.seen.push(id); write(s); return true; },
    clearMoved() { const s = read(); if (!s.moved) return false; s.moved = 0; write(s); return true; },
  };
}
