// The activity switch: T, and how an activity's chunk is fetched and its played thing made. Resident (the main bundle): a few
// dozen lines; an activity's own code (Tessie's player) is its row's chunk (engine/activities.js), fetched on the first pick.
//   tap T          quick switch: from another activity back to Sail; from Sail to the activity last played (else the first other listed)
//   hold T         (≥ holdS) the activity wheel at the screen's centre (wheel: ui/activityWheel.js, given by the page); letting T go on a
//                  lit slot picks it (the mouse's direction or the arrows light one), with none lit, or Esc, nothing; while T is held,
//                  1–5 pick that activity at once (its place in the list)
//   1–5 without T  the activity's own (Sail: the points of sail; Tessie: her skills): not the switch's
// Refused in a race (a stray press can't wreck one), while the menu card is up and while typing. A phone lists Sail alone, so T does
// nothing there and nothing is fetched (src/core/features.js playTessie).
//   const S = createActivitySwitch({ player, feature, race, card, wheel, win })   wheel: { open(rows, currentId), close(), lit, move(d) }
//   S.maker(id, (mod) => thing)   how a row's played thing is made from its chunk (its plug-in registers it once it can)
//   await S.load(id) → the thing (fetched and made once; null where it cannot be)
//   await S.enter(id, { entry, at }) → { ok, why? }   S.leave()   S.quick()   S.pickSlot(i) (a click on the wheel)   S.current   S.loaded(id)   S.stats()
//   S.covered(id, fn)   fn() each time a veiled entry of id lowers the veil (its loading screen: ui/airLoading.js, from its plug-in)
//   S.entering     an activity is on its way in: due() (the page's: a reload carried it, entered as the card closes), a pick's chunk
//                  still loading, or its thing's entry waiting (thing.entering: the glider's pipelines and trees); the boat's cockpit
//                  is not up for it meanwhile (ui/cockpitUp.js: no first-sail line to a flyer)
//   S.pick(id)     the top bar's activity menu (ui/activityWheel.js mountActivityButton): that activity, as a slot of the wheel; false when
//                  it is not listed, in a race or under the card   S.canPick()   S.cancelWheel() (a click off the held wheel)
//   S.step()       each frame: the menu card's activity pick applied as the card closes (pick(): the picked id; picked(id, res): its result)
//   S.covering     a veiled entry covers the screen: from the card's close on a veiled pick (applied at the next step), or the pick,
//                  until its thing plays under a dark veil. The page's HUD stays off meanwhile (ui/sail.js: the keys panel, over the card)
// One generation counts the picks: every enter and leave takes the next number, and an enter still waiting on its chunk when a later
// pick came returns { ok: false, why: 'superseded' } (the later pick wins). A leave, or an enter of another activity, calls back() on
// each made thing not played: a played thing's back() when it is not played drops the entry it was holding (Tessie's, while her model
// loads, or the chart's Be Tessie waiting for the card to close). An enter that throws is logged to errors (log.errors, and the page's
// errors list when given) and answers { ok: false, why: 'error' }.
// A veiled row (the glider: engine/activities.js veiled) is entered under the page's veil (veil(): the page's { veil(op, s, over), dark() },
// ui/seamanship.js): lowered at the pick over the scene and the HUD, before its chunk is fetched; from another played thing the cut
// through the boat waits until it is dark; the thing lifts it on its first frame. An entry that ends without the thing played (refused,
// superseded, its waiting entry dropped: thing.entering false) lifts it at the next step; a leave or another activity's enter at once.
import { activityRow, homeActivity, activityOfPlayed, listed, NUMBER_KEYS, SWITCH_KEY } from './activities.js';

export const SWITCH = Object.freeze({ holdS: 0.15, coverS: 0.22, liftS: 0.4 });   // coverS, liftS: a veiled entry's veil down and up
const ARROWS = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

export function createActivitySwitch({ player, feature = null, race = () => false, card = () => false, typing = () => false, wheel = null, pick = () => null, picked = () => {},
  due = () => false, errors = null, veil = null, win = globalThis.window ?? null, focus = null, now = () => (globalThis.performance?.now?.() ?? 0) / 1000, K = SWITCH } = {}) {
  const makers = new Map(), made = new Map(), loading = new Map(), covers = new Map();
  let last = null, held = null, cardWasUp = false, gen = 0;   // last: the other activity last played (tap T's way back to it); held: T's press
  let into = null;   // the pick (its generation) still fetching its chunk
  let cover = null, inFlight = 0;   // cover: the veiled activity whose entry the veil covers; inFlight: enters still running
  const darks = [];   // enters waiting for the veil to be down (resolved by step)
  const veiledPick = () => { const want = pick(), r = want && want !== current() ? activityRow(want) : null; return !!(r?.veiled && list().includes(r) && veil?.()?.veil); };
  const lower = (op, s, over) => veil?.()?.veil?.(op, s, over), dark = () => veil?.()?.dark?.() ?? true;
  const uncover = () => { if (cover) { cover = null; lower(0, K.liftS); } };
  const log = { loads: [], enters: [], refused: [], errors: [] };
  const list = () => listed(feature);
  const current = () => activityOfPlayed(player.as).id;
  const closeWheel = () => { if (held?.open) wheel?.close?.(); if (held) held.open = false; };
  const pickAt = (i) => { const r = list()[i]; if (r) self.enter(r.id, { entry: 'swap' }).catch(failed(r.id)).catch(() => {}); return !!r; };
  // a thrown enter: logged; the page's errors list, else thrown on (the page's unhandled-rejection line logs it)
  const failed = (id) => (e) => { const m = `activity switch: ${id}: ${e?.message ?? e}`; log.errors.push(m); if (!errors) throw e; errors.push(m); return { ok: false, why: 'error' }; };
  // the waiting entries of the made things other than `keep` dropped (their back() when not played)
  const drop = (keep = null) => { for (const [id, t] of made) if (id !== keep && !t.active) t.back?.({ cut: true }); };
  const self = {
    get current() { return current(); },
    get open() { return !!held?.open; },
    get held() { return !!held; },   // T is down: the page's Esc is the switch's (it cancels the wheel)
    get covering() { return !!cover || (cardWasUp && !card() && veiledPick()); },
    // an activity on its way in: its chunk still fetched for a pick, or a made thing not played yet holding an entry (its entering)
    get entering() { if (into != null || due()) return true; for (const t of made.values()) if (!t.active && t.entering) return true; return false; },
    list,
    maker(id, fn) { makers.set(id, fn); },
    covered(id, fn) { covers.set(id, fn); },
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
      const my = ++gen;
      if (id === current()) return { ok: false, why: 'already' };
      if (race()) return refuse(id, 'race');
      if (r === home) { self.leave(); return { ok: true }; }
      drop(id);
      if (r.veiled && veil?.()?.veil) { cover = id; lower(1, K.coverS, true); covers.get(id)?.(); } else uncover();
      inFlight++;
      into = my;
      try {
        const thing = await self.load(id);
        if (my !== gen) return refuse(id, 'superseded');   // a later pick or leave came while the chunk loaded
        if (!thing) return refuse(id, 'unloaded');
        if (id === current()) return { ok: false, why: 'already' };
        if (race()) return refuse(id, 'race');
        if (player.played && cover === id && !dark()) { await new Promise((go) => darks.push(go)); if (my !== gen) return refuse(id, 'superseded'); }
        if (player.played) player.back({ cut: true });   // one activity to another: through the boat
        const res = player.swap(r.played, entry, at) ?? { ok: false, why: 'unknown' };
        if (res.ok) last = id;
        log.enters.push({ id, entry, ok: !!res.ok, why: res.why ?? null });
        return res;
      } finally { inFlight--; if (into === my) into = null; }
    },
    leave() { gen++; uncover(); const was = current(); if (was !== homeActivity().id) last = was; const out = player.back(); drop(); return out; },
    // tap T: back to Sail from anything else; from Sail to the activity last played, else the first other listed
    quick() {
      const home = homeActivity().id;
      if (current() !== home) return Promise.resolve({ ok: !!self.leave() });
      const to = (last && list().some((r) => r.id === last) ? last : list().find((r) => r.id !== home)?.id) ?? null;
      return to ? self.enter(to, { entry: 'swap' }).catch(failed(to)) : Promise.resolve({ ok: false, why: 'none' });
    },
    step() {
      if (darks.length && dark()) for (const r of darks.splice(0)) r();
      // a veiled entry's veil: the played thing's once it plays and the screen is dark (its HUD comes on under the dark, never over the
      // boat's view while the veil falls); lifted when its entry ended without it (refused, its wait dropped)
      if (cover && !inFlight) { const t = made.get(cover); if (t?.active) { if (dark()) cover = null; } else if (!t?.entering) uncover(); }
      // the menu's activity pick, applied as the card closes (Dive in, Resume): only on that close, so a swap made with the card down (T,
      // the wheel, a page hook) is never undone by a pick the card left behind
      const c = !!card();
      if (!c && cardWasUp) { const want = pick(); if (want && want !== current() && activityRow(want)) self.enter(want, { entry: 'menu' }).catch(failed(want)).then((res) => picked(want, res)); }   // the pick as it is now (a swap sets it to match)
      cardWasUp = c;
      if (held && !held.open && !held.picked && now() - held.t0 >= K.holdS) { held.open = true; wheel?.open?.(list(), current()); }
    },
    // a click on a lit slot: picked at once, the wheel closed (T's release then does nothing)
    pickSlot(i) {
      if (!held) return false; closeWheel(); held.picked = true; return pickAt(i);
    },
    canPick: () => list().length > 1 && !race() && !card() && !held,
    pick(id) { const i = list().findIndex((r) => r.id === id); return i >= 0 && self.canPick() && pickAt(i); },
    cancelWheel() { if (held) { closeWheel(); held.picked = true; } },
    stats() { return { current: current(), last, listed: list().map((r) => r.id), loaded: [...made.keys()], open: !!held?.open, log }; },
    dispose() { for (const l of layers) l.remove(); win?.removeEventListener?.('keydown', onKey, true); win?.removeEventListener?.('keyup', onUp, true); win?.removeEventListener?.('blur', onBlur); },
  };
  function refuse(id, why) { log.refused.push({ id, why }); return { ok: false, why }; }
  const quiet = (e) => { e.preventDefault?.(); e.stopImmediatePropagation?.(); };
  const blocked = (e) => e.ctrlKey || e.metaKey || e.altKey || typing() || !!card();
  // a keydown; true: the switch took it (quiet(e) stopped it). With the page's focus stack the dispatcher stops a taken key itself
  function onKey(e) {
    if (e.code === SWITCH_KEY) {
      if (blocked(e) || list().length < 2) return false;
      quiet(e);
      if (!e.repeat && !held) held = { t0: now(), open: false, picked: false };
      return true;
    }
    if (!held) return false;
    if (NUMBER_KEYS.includes(e.code)) {   // T held: the number picks an activity (never the activity's own key)
      quiet(e);
      if (e.repeat) return true;
      closeWheel(); held.picked = true;
      pickAt(NUMBER_KEYS.indexOf(e.code));
      return true;
    } else if (e.code === 'Escape') {   // cancels: the wheel goes, T's release picks nothing, the menu stays shut
      quiet(e); closeWheel(); held.picked = true; return true;
    } else if (held.open && ARROWS[e.code]) {   // the arrows step the lit slot (never the helm while the wheel is up)
      quiet(e); wheel?.move?.(ARROWS[e.code]); return true;
    }
    return false;
  }
  function onUp(e) {
    if (e.code !== SWITCH_KEY || !held) return;
    quiet(e);
    const h = held;
    if (h.open) { const i = wheel?.lit ?? null; closeWheel(); held = null; if (i != null) pickAt(i); return; }
    held = null;
    if (!h.picked && !blocked(e)) self.quick().catch(() => {});
  }
  function onBlur() { closeWheel(); held = null; }
  // the page's focus stack: T is a base key (the boat's or Tessie's, under every card); while T is held or the wheel is open the 'switch'
  // layer has the numbers, Esc and (the wheel up) the arrows, Enter and Space; open, it is modal: nothing under the wheel hears a key
  let layers = [];
  if (focus) {
    layers = [
      focus.add({ id: 'switchKey', at: 'base', keys: [SWITCH_KEY], onKey, onKeyUp: onUp }),
      focus.add({ id: 'switch', keys: '*', active: () => !!held, modal: () => !!held?.open, onKey, onKeyUp: onUp,
        onEsc: (e) => onKey(e), release: () => {} }),
    ];
    win?.addEventListener?.('blur', onBlur);
  } else { win?.addEventListener?.('keydown', onKey, true); win?.addEventListener?.('keyup', onUp, true); win?.addEventListener?.('blur', onBlur); }
  return self;
}
