// The control hints (2026-11-28): when a cockpit control is the thing to use, the skipper's line says so once and the control glows
// faintly amber until it is used or no longer wanted (the anchorage cue's own faint lamp, render/cockpit/rig.js CUE_GLOW; the engine's
// button ring on the lever). Pure: no DOM, no GPU; v2/ui/sail.js feeds it the seamanship and the boat each frame.
//   const h = createControlHints({ sea, B, now, pilot: () => bool, race: () => bool });
//   h.step() → { cue: { sails, moor, anchor, engine }, say: 'moorHint' | 'pierHint' | 'anchorHint' | 'sailsHint' | 'engineHint' | null }
// The situations (each a condition that holds while the control is wanted):
//   moor    free (not the crew stopping her), the assisted moor offers a ball (v2/sim/moorAssist.js offer(): slow, a free ball within its
//           reach of the bow; without the assist, a free ball within BALL_M) → "flip MOOR"
//   pier    free, the assisted moor offers a pier (without it: a pier within PIER_M and under PIER_MS) → "flip MOOR to tie up"
//   anchor  free, inside a charted anchorage (sea.cue.spot), no ball near → "flip ANCHOR"
//   sails   free, the sails down, the engine off or on, clear of the harbour basin, no pilot, under way or drifting, for SAILS_WAIT_S → "flip SAILS"
//   engine  free, the sails down, the engine off, no way on (under DRIFT_MS) for DRIFT_S, no pilot → "start the engine, or flip SAILS" (the
//           engine's button and SAILS both glow)
// A line fires once when its situation begins (after HOLD_S of it holding, so a boat sailing past a ball says nothing), and not again for
// the same situation until it has ended and COOL_S passed; the glow holds while the situation does. Using the control ends the situation
// (she is made fast, anchored, the sails up, the engine running). Never in a race, never while a pilot drives.
export const HINT = Object.freeze({ BALL_M: 40, PIER_M: 15, PIER_MS: 1.5, HOLD_S: 1.5, COOL_S: 90, SAILS_WAIT_S: 8, DRIFT_MS: 0.4, DRIFT_S: 12 });
export const HINT_IDS = Object.freeze(['moor', 'pier', 'anchor', 'sails', 'engine']);
const LINE = Object.freeze({ moor: 'moorHint', pier: 'pierHint', anchor: 'anchorHint', sails: 'sailsHint', engine: 'engineHint' });

// the situations now, from the seamanship and the boat (pure)
export function hintWants({ sea, B, pilot = false, race = false }) {
  const out = { moor: false, pier: false, anchor: false, sails: false, engine: false };
  const tk = sea?.tackle; if (!tk || race || pilot) return out;
  const s = B.phys?.state ?? B.state ?? {}, free = tk.mode === 'free' && !sea.stopping && !sea.berthed && !sea.weighing;
  if (!free) return out;
  const gap = tk.state?.pierGap ?? Infinity, sog = s.sog ?? 0;
  // MOOR glows where it works: the assisted moor's offer (v2/sim/moorAssist.js: a free ball or a pier in its reach, slow), else the old reach
  const MA = sea.moorAssist, o = MA?.offer?.();
  if (MA?.running) return out;   // the crew is bringing her in
  const ball = o ? o.ok && o.kind === 'ball' : (sea.ballNear?.() ?? Infinity) < HINT.BALL_M;
  out.moor = ball;
  out.pier = o ? o.ok && o.kind === 'pier' : !ball && gap < HINT.PIER_M && sog < HINT.PIER_MS;
  out.anchor = !ball && !!sea.cue?.spot;
  const down = (sea.furlWant ?? B.ctl?.furl ?? 0) >= 0.5 && (s.furl ?? B.ctl?.furl ?? 0) >= 0.5, engineOn = !!sea.engine?.on, basin = !!sea.inBasin;
  out.sails = down && !basin && !out.pier;
  out.engine = down && !engineOn && !basin && sog < HINT.DRIFT_MS && !out.moor && !out.pier && !out.anchor;
  return out;
}

export function createControlHints({ sea, B, now = () => (globalThis.performance?.now?.() ?? 0) / 1000, pilot = () => false, race = () => false } = {}) {
  const since = {}, saidAt = {}, endedAt = {};   // per situation: when it began (null: not on), when its line went, when it last ended
  const waits = { sails: HINT.SAILS_WAIT_S, engine: HINT.DRIFT_S };
  return {
    step() {
      const t = now(), want = hintWants({ sea, B, pilot: !!pilot(), race: !!race() });
      let say = null;
      for (const id of HINT_IDS) {
        if (!want[id]) { if (since[id] != null) { since[id] = null; endedAt[id] = t; } continue; }
        if (since[id] == null) since[id] = t;
        const held = t - since[id] >= (waits[id] ?? HINT.HOLD_S);
        const cool = saidAt[id] == null || (endedAt[id] != null && endedAt[id] > saidAt[id] && t - saidAt[id] >= HINT.COOL_S);
        if (held && cool && !say) { say = LINE[id]; saidAt[id] = t; }
      }
      // the glow: the control each wanted situation points at (the engine's hint lights SAILS too: either answers it)
      const cue = { sails: want.sails || want.engine, moor: want.moor || want.pier, anchor: want.anchor, engine: want.engine };
      return { cue, say };
    },
    get wants() { return hintWants({ sea, B, pilot: !!pilot(), race: !!race() }); },
  };
}
