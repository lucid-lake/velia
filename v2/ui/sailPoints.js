// Sail's number keys (engine/activities.js, Sail's row keys): the points of sail. The helmsman steers to an angle off the true wind on
// the tack she is on (an autopilot's wind mode: it follows the shifts); the Coach dial already names the point of sail, and the
// skipper's line says the preset as it is set.
//   1 close-hauled   2 beam reach   3 broad reach (the deepest, PRESET.broadDeg: never dead downwind, no gybe by accident)
//   4 heave to       both sheets let fly and the helm holds her PRESET.heaveDeg off the wind: she lies across it and drifts (the boat's
//                    let-fly physics, src/sim/sail/letFly.js, B.parked; a backed jib is not modelled); a hand on the helm or any number
//                    key sheets them in again
//   5 hold this wind angle (clamped to close-hauled … broad reach)
// A preset never tacks or gybes by itself (Space is the assist, G the gybe); during the assist's manoeuvre it waits, then holds the same
// angle on the new tack. A hand on the helm (the wheel, the steering keys) takes over at once. In basic the crew trims the sails to it;
// in Pro the presets only steer. Not while an autopilot drives her (Cruise, the harbour pilot): a press there does nothing.
// Pure enough for node: B is the boat (v2/sim/boat.js: phys.state, holdCourse, setPilot, assists, handInput, driven, station, free).
//   const S = createSailPoints({ B, say, pilot, assist })   S.press(id) → { ok, word }   S.update(dt)   S.active   S.cancel()
export const PRESET = Object.freeze({ closeDeg: 45, beamDeg: 90, broadDeg: 145, minDeg: 42, maxDeg: 150, ironsDeg: 12, heaveDeg: 60 });
export const POINT_WORDS = Object.freeze({ close: 'Close-hauled', beam: 'Beam reach', broad: 'Broad reach', heaveTo: 'Heave to', holdAngle: 'Holding this wind angle' });
const DEG = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createSailPoints({ B, say = () => {}, pilot = () => null, assist = () => null } = {}) {
  let act = null, side = 1, angle = 0, pilotWas = null, heave = false;
  const st = () => B?.phys?.state ?? B?.state ?? null;
  const twa = () => st()?.trueWind?.angle ?? 0;   // rad, + = from starboard
  const hands = () => { const h = B?.handInput ?? {}; return !!h.steer || h.helm != null; };
  const sheetIn = () => { if (!heave) return; heave = false; B.parked = false; const f = B?.free ?? {}; if (f.main || f.jib) B.station?.({ fly: { main: !!f.main, jib: !!f.jib } }); };
  const letGo = () => { if (pilotWas === false) B.setPilot?.(false); pilotWas = null; act = null; };
  const self = {
    get active() { return act; }, get heave() { return heave; }, get angleDeg() { return act ? +(angle / DEG).toFixed(1) : null; }, get side() { return side; },
    press(id) {
      if (!B || B.driven || !st()) return { ok: false, why: 'driven' };
      sheetIn();
      const a = twa(), abs = Math.abs(a) / DEG;
      if (abs > PRESET.ironsDeg) side = Math.sign(a) || side;
      if (id === 'heaveTo') {
        const f = B.free ?? {};
        B.station?.({ fly: { main: !f.main, jib: !f.jib } });   // a toggle: throw off the sheets not already free
        heave = true; B.parked = true;
      }
      const want = id === 'heaveTo' ? PRESET.heaveDeg : id === 'close' ? PRESET.closeDeg : id === 'beam' ? PRESET.beamDeg : id === 'broad' ? PRESET.broadDeg : id === 'holdAngle' ? Math.min(PRESET.maxDeg, Math.max(PRESET.minDeg, abs)) : null;
      if (want == null) return { ok: false, why: 'unknown' };
      const p = pilot(); if (p?.engaged && p.mode !== 'hold') p.auto?.();   // AUTO to a mark (or the harbour pilot): it lets go; a held course follows the preset
      if (pilotWas == null) pilotWas = !!B.assists?.pilot;
      act = id; angle = want * DEG;
      self.update(0);
      say(POINT_WORDS[id]);
      return { ok: true, word: POINT_WORDS[id] };
    },
    cancel() { sheetIn(); if (act) letGo(); },
    update() {
      if (heave && hands()) sheetIn();
      if (!act) return null;
      if (B.driven || hands()) { sheetIn(); letGo(); return null; }   // a hand on the helm takes over; an autopilot took her
      if (assist()?.active) return null;   // the assist's tack or gybe runs: wait, then hold the angle on the new tack
      const s = st(), a = twa();
      if (Math.abs(a) / DEG > PRESET.ironsDeg) side = Math.sign(a) || side;
      const from = s.heading + a;   // the true wind's FROM direction, in the heading's frame
      return B.holdCourse(wrap(from - side * angle));
    },
  };
  return self;
}
