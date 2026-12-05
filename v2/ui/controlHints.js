// The control hints: when a cockpit control is the thing to use, the skipper's line says so once and the control glows faintly amber
// until it is used or no longer wanted (render/cockpit/rig.js CUE_GLOW; the engine's button ring on the lever). Pure: no DOM, no GPU;
// v2/ui/sail.js feeds it the seamanship and the boat each frame. ANCHOR and MOOR have no hint: they are always pressable and the crew
// looks round on the press (v2/sim/seaCrew.js), so nothing scans for balls or anchorages while she sails.
//   const h = createControlHints({ sea, B, now, pilot: () => bool, race: () => bool });
//   h.step() → { cue: { sails, engine }, say: 'sailsHint' | 'engineHint' | null }
// The situations (each a condition that holds while the control is wanted):
//   sails   free, the sails down, the engine off or on, clear of the harbour basin, no pilot, under way or drifting, for SAILS_WAIT_S → "flip SAILS"
//   engine  free, the sails down, the engine off, no way on (under DRIFT_MS) for DRIFT_S, no pilot → "start the engine, or flip SAILS" (the
//           engine's button and SAILS both glow)
// A line fires once when its situation begins (after its wait), and not again for the same situation until it has ended and COOL_S
// passed; the glow holds while the situation does. Using the control ends the situation (the sails up, the engine running). Never in a
// race, never while a pilot drives, never while the crew is at work (stopping her, bringing her in, made fast).
import { alongside } from '../sim/moorings.js';

export const HINT = Object.freeze({ COOL_S: 90, SAILS_WAIT_S: 8, DRIFT_MS: 0.4, DRIFT_S: 12 });
export const HINT_IDS = Object.freeze(['sails', 'engine']);
const LINE = Object.freeze({ sails: 'sailsHint', engine: 'engineHint' });

// the situations now, from the seamanship and the boat (pure)
export function hintWants({ sea, B, pilot = false, race = false }) {
  const out = { sails: false, engine: false };
  const tk = sea?.tackle; if (!tk || race || pilot) return out;
  const s = B.phys?.state ?? B.state ?? {}, free = tk.mode === 'free' && !sea.stopping && !sea.berthed && !sea.weighing && !sea.moorAssist?.running;
  if (!free) return out;
  const down = (sea.furlWant ?? B.ctl?.furl ?? 0) >= 0.5 && (s.furl ?? B.ctl?.furl ?? 0) >= 0.5, engineOn = !!sea.engine?.on;
  const clear = !sea.inBasin && !alongside(tk);   // clear of the basin and of any pier (alongside, MOOR is the thing)
  out.sails = down && clear;
  out.engine = down && !engineOn && clear && (s.sog ?? 0) < HINT.DRIFT_MS;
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
        const held = t - since[id] >= waits[id];
        const cool = saidAt[id] == null || (endedAt[id] != null && endedAt[id] > saidAt[id] && t - saidAt[id] >= HINT.COOL_S);
        if (held && cool && !say) { say = LINE[id]; saidAt[id] = t; }
      }
      // the glow: the control each wanted situation points at (the engine's hint lights SAILS too: either answers it)
      const cue = { sails: want.sails || want.engine, engine: want.engine };
      return { cue, say };
    },
    get wants() { return hintWants({ sea, B, pilot: !!pilot(), race: !!race() }); },
  };
}
