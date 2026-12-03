// The activity switch: T, and how an activity's chunk is fetched and its played thing made. Resident (the main bundle): a few
// dozen lines; an activity's own code (Tessie's player) is its row's chunk (engine/activities.js), fetched on the first pick.
//   tap T          quick switch: from another activity back to Sail; from Sail to the activity last played (else the first other listed)
//   hold T         (≥ holdS) the activity list on the skipper's line ("[T] + [1] Sail (now) · [2] Tessie", [K] a key cap); while T is held, 1–5 pick that
//                  activity (its place in the list); letting T go with no number picks nothing
//   1–5 without T  the activity's own (Sail: the points of sail; Tessie: her skills): not the switch's
// Refused in a race (a stray press can't wreck one), while the menu card is up and while typing. A phone lists Sail alone, so T does
// nothing there and nothing is fetched (src/core/features.js playTessie).
//   const S = createActivitySwitch({ player, feature, race, card, say, win })
//   S.maker(id, (mod) => thing)   how a row's played thing is made from its chunk (its plug-in registers it once it can)
//   await S.load(id) → the thing (fetched and made once; null where it cannot be)
//   await S.enter(id, { entry, at }) → { ok, why? }   S.leave()   S.quick()   S.current   S.loaded(id)   S.stats()
//   used(code)     after T (or T and a number) did its switch: the legends count the press (the line fades once learned)
//   S.step()       each frame: the menu card's activity pick applied once the card is down (pick(): the picked id)
import { activityRow, homeActivity, activityOfPlayed, listed, NUMBER_KEYS, SWITCH_KEY } from './activities.js';

export const SWITCH = Object.freeze({ holdS: 0.3 });

export function createActivitySwitch({ player, feature = null, race = () => false, card = () => false, typing = () => false, say = () => {}, pick = () => null, used = () => {},
  win = globalThis.window ?? null, now = () => (globalThis.performance?.now?.() ?? 0) / 1000, K = SWITCH } = {}) {
  const makers = new Map(), made = new Map(), loading = new Map();
  let last = null, held = null, applied = null;   // last: the other activity last played (tap T's way back to it); held: T's press
  const log = { loads: [], enters: [], refused: [] };
  const list = () => listed(feature);
  const current = () => activityOfPlayed(player.as).id;
  const listLine = () => `[T] + ${list().map((r, i) => `[${i + 1}] ${r.label}${r.id === current() ? ' (now)' : ''}`).join(' · ')}`;   // [K]: a key cap
  const self = {
    get current() { return current(); },
    get open() { return !!held?.open; },
    list,
    maker(id, fn) { makers.set(id, fn); },
    loaded: (id) => made.get(id) ?? null,
    async load(id) {
      const r = activityRow(id);
      if (!r || !r.chunk || !list().includes(r)) return null;
      if (made.has(id)) return made.get(id);
      if (!loading.has(id)) {
        loading.set(id, (async () => {
          const t0 = now(), mod = await r.chunk();
          const fn = makers.get(id); if (!fn) return null;   // its plug-in is not up (no boat, the creature off): nothing to make
          const thing = fn(mod); if (!thing) return null;
          if (!player.get(r.played)) player.add(r.played, thing);
          made.set(id, thing); log.loads.push({ id, s: +(now() - t0).toFixed(3) });
          return thing;
        })().finally(() => loading.delete(id)));
      }
      return loading.get(id);
    },
    async enter(id, { entry = 'swap', at = null } = {}) {
      const r = activityRow(id), home = homeActivity();
      if (!r || !list().includes(r)) return refuse(id, 'off');
      if (id === current()) return { ok: false, why: 'already' };
      if (race()) return refuse(id, 'race');
      if (r === home) { self.leave(); return { ok: true }; }
      if (!(await self.load(id))) return refuse(id, 'unloaded');
      if (player.played) player.back({ cut: true });   // one activity to another: through the boat
      const res = player.swap(r.played, entry, at) ?? { ok: false, why: 'unknown' };
      if (res.ok) last = id;
      log.enters.push({ id, entry, ok: !!res.ok, why: res.why ?? null });
      return res;
    },
    leave() { const was = current(); if (was !== homeActivity().id) last = was; return player.back(); },
    // tap T: back to Sail from anything else; from Sail to the activity last played, else the first other listed
    quick() {
      const home = homeActivity().id;
      if (current() !== home) return Promise.resolve({ ok: !!self.leave() });
      const to = (last && list().some((r) => r.id === last) ? last : list().find((r) => r.id !== home)?.id) ?? null;
      return to ? self.enter(to, { entry: 'swap' }) : Promise.resolve({ ok: false, why: 'none' });
    },
    step() {
      // the menu's activity pick, applied once the card is down (Dive in, Resume): a pick that changed since it was last applied (a swap
      // sets the pick to match, so it never pulls the player back)
      const want = card() ? null : pick();
      if (want && want !== applied) { applied = want; if (want !== current() && activityRow(want)) self.enter(want, { entry: 'menu' }); }
      if (held && !held.open && now() - held.t0 >= K.holdS) { held.open = true; say(listLine()); }
    },
    stats() { return { current: current(), last, listed: list().map((r) => r.id), loaded: [...made.keys()], open: !!held?.open, log }; },
    dispose() { win?.removeEventListener?.('keydown', onKey, true); win?.removeEventListener?.('keyup', onUp, true); win?.removeEventListener?.('blur', onBlur); },
  };
  function refuse(id, why) { log.refused.push({ id, why }); return { ok: false, why }; }
  const quiet = (e) => { e.preventDefault?.(); e.stopImmediatePropagation?.(); };
  const blocked = (e) => e.ctrlKey || e.metaKey || e.altKey || typing() || !!card();
  function onKey(e) {
    if (e.code === SWITCH_KEY) {
      if (blocked(e) || list().length < 2) return;
      quiet(e);
      if (!e.repeat && !held) held = { t0: now(), open: false, picked: false };
      return;
    }
    if (held && NUMBER_KEYS.includes(e.code)) {   // T held: the number picks an activity (never the activity's own key)
      quiet(e);
      if (e.repeat) return;
      const r = list()[NUMBER_KEYS.indexOf(e.code)];
      held.picked = true;
      if (r) self.enter(r.id, { entry: 'swap' }).then(() => used(SWITCH_KEY), () => {});
      if (held.open) say(null);
      held.open = false;
    }
  }
  function onUp(e) {
    if (e.code !== SWITCH_KEY || !held) return;
    quiet(e);
    const h = held; held = null;
    if (h.open) say(null);
    else if (!h.picked && !blocked(e)) self.quick().then(() => used(SWITCH_KEY), () => {});
  }
  function onBlur() { if (held?.open) say(null); held = null; }
  win?.addEventListener?.('keydown', onKey, true); win?.addEventListener?.('keyup', onUp, true); win?.addEventListener?.('blur', onBlur);
  return self;
}
