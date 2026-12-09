// AUTO's beat and run to a target (owner, 2026-11-17: "I didn't see AUTO zigzag to reach an upwind target"). v1's AI skipper
// (src/sim/ai/skipper.js, skill 1) already beats on the polar's best-VMG angle and tacks at the layline, at its corridor's edge
// (0.12 × the leg, up to 240 m) or on a header; on a long leg that is a board of 4 to 5 minutes, so the player saw her sail off at an
// angle and never tack. Sail's AUTO keeps that skipper and adds a sailor's rhythm on top (v1's Cruise is unchanged):
//   beat   close-hauled at the polar's best VMG angle; a tack at the layline (as v1) or when a board has run BEAT.legMaxS; never a
//          tack for the corridor or a small header before BEAT.legMinS (no short-tacking); the shore still turns her at once
//   run    a target deep downwind (more than BEAT.runDeg off the wind's eye, where v1 would sail a dead run straight at it): broad
//          reaches at BEAT.runDeg with gybes at the layline or every BEAT.legMaxS
//   shifts a wind shift of BEAT.shiftDeg or more since the board began (src/sim/sail-shifts.js's big shifts) re-plans: a header that
//          big tacks her (after BEAT.shiftMinS on the board), a lift is sailed (the layline rule takes it), each counted (replans)
//   way    a tack needs the way her own close-hauled speed gives (BEAT.tackWayK of the polar's, BEAT.tackWayM m/s at least; the
//          physics tacks from that in 5 to 25 kn), not v1's fixed 2 m/s (light air made every tack a 270° bear-away round:
//          the loops off Rubicon Point). Short of it she foots on her board (BEAT.footDeg freer) to build way, never steers
//          into the wind's eye without way; only after BEAT.buildS without it does she bear away round
//   board  her board is the side the wind is on: a manoeuvre cut short (irons, the planner's word) left v1's skipper on the old
//          side, steering hard for the other board's heading with no way, pinned head to wind ("in irons" at 19 kn)
//   stuck  no progress to the mark (under BEAT.stuckFrac of her VMG over BEAT.stuckS): the other board and a fresh plan (stucks)
//   over   the mark abeam of the other board (v1's reach, its heading through the wind's eye from her board): a tack with the way
//          a tack needs; short of it she foots on her board (BEAT.footDeg freer than close-hauled) until she has it. Never v1's bare
//          luff across with the helm alone (after a tack in a shift, that luff died head to wind and sat there: 172 s off Rubicon
//          Point, level 4), never a bear-away round for it (a tack straight back without way, level 1)
//   pinned head to wind (|TWA| under BEAT.pinDeg) short of a tack's way for BEAT.pinS outside a manoeuvre: she takes the board
//          she is on and bears away on it to BEAT.footDeg freer than close-hauled, the jib backed to BEAT.backDeg, until she has
//          way (a helm out of irons; the navigator's own irons only sees a dead stop), then sails on as before (unpins)
// Pure (no DOM): v2/sim/autoNav.js builds it for AUTO's passage; v2/tests/auto-beat.test.mjs sails it on the whole-lake chart.
//   new BeatSkipper({ skill, seed, windAt, clear, vessel })   (AISkipper's options)   .turning  .replans  .tacks  .gybes
import { AISkipper, polarKn, polarTargets } from '../../src/sim/ai/skipper.js';
import { KN } from '../../src/sim/boat.js';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;
const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const sgn = (x) => (x < 0 ? -1 : 1);

export const BEAT = Object.freeze({
  legMinS: 60,      // s: the least board before a tack or gybe for the corridor, a small header or the leg timer (the layline and
                    // the shore are never held back)
  legMaxS: 110,     // s: the longest board inside the cone (the owner's 60 to 120 s)
  runDeg: 155,      // ° off the wind's eye: the broad reach a run is sailed at (v1: a dead run at 180 in a breeze)
  shiftDeg: 12,     // °: a shift this big since the board began re-plans
  shiftMinS: 30,    // s: a header that big tacks her once the board is this old
  slowS: 12,        // s: the wind's mean a shift is judged on
  settleS: 12,      // s: after a turn, the board's own wind is taken this late
  turnS: 20,        // s: the least time between two gybes on a run (a gybe and straight back reads as a wobble)
  minDistM: 90,     // m: nearer than this the skipper sails straight in (v1's own rule)
  tackWayK: 0.6,    // of the polar's close-hauled speed: the way a tack needs (the physics carries her through from it)
  tackWayM: 0.9,    // m/s: and at least this
  footDeg: 8,       // °: freer than close-hauled while she builds way for a tack
  buildS: 25,       // s: building way this long without it, she bears away round instead
  syncS: 2,         // s: on the other side of the wind this long outside a manoeuvre, that is her board
  stuckS: 180,      // s: the window progress to the mark is judged over
  stuckFrac: 0.2,   // of the polar's best VMG over the window: less made good is no progress
  roomS: 75,        // s: a tack or gybe by choice (the leg timer, a shift, no progress) needs the other board clear this long
  pinDeg: 30,       // °: inside this of the wind's eye, short of a tack's way and outside a manoeuvre, she is pinned
  pinS: 6,          // s: pinned this long, she bears away on her board
  unpinMaxS: 30,    // s: the longest bear-away (then the skipper's own course again)
  backDeg: 40,      // °: bearing away from pinned, the jib is backed until she is this far off the wind's eye
});

export class BeatSkipper extends AISkipper {
  constructor(o = {}) {
    super(o); this.replans = 0; this.boardTwd = null; this.boardSide = 0; this.slow = null; this.slowT = null;
    this.stucks = 0; this.prog = []; this.stuckT = -Infinity; this.offT = 0; this.buildT = 0; this.building = false; this.dtNow = 1 / 60;
    this.pinT = 0; this.unpin = null; this.unpins = 0;
  }
  // the way a tack needs now (m/s): a share of her own close-hauled speed in this wind
  tackWay() {
    const A = polarTargets(this.tws, this.polar).up.twa;
    return Math.min(2.0, Math.max(BEAT.tackWayM, BEAT.tackWayK * polarKn(this.tws, A, this.polar) * KN));
  }
  update(dt, s, ctl, ctx = {}) {
    this.dtNow = dt; this.building = false;
    // her board is the side the wind is on: outside a manoeuvre, a board the boat has been on for BEAT.syncS is hers
    const tw = s.trueWind?.angle ?? 0;
    if (!this.man && this.side && Math.sign(tw) === -this.side && Math.abs(tw) > 5 * DEG) {
      this.offT += dt;
      if (this.offT >= BEAT.syncS) { this.side = sgn(tw); this.offT = 0; this.helm.i = 0; }
    } else this.offT = 0;
    // pinned head to wind short of way outside a manoeuvre (the navigator's irons, a dead stop, is its own): bear away on her board
    const need = this.tackWay(), a = Math.abs(tw);
    if (this.unpin) {
      this.unpin.t += dt;
      if ((a > (polarTargets(this.tws, this.polar).up.twa + BEAT.footDeg) * DEG - 3 * DEG && s.u >= need) || this.unpin.t > BEAT.unpinMaxS || this.man) this.unpin = null;
    } else if (!this.man && !this.recover && !ctx.advice?.irons && a < BEAT.pinDeg * DEG && s.u < need) {
      this.pinT += dt;
      if (this.pinT >= BEAT.pinS) { this.unpin = { t: 0, side: sgn(tw) }; this.side = sgn(tw); this.helm.i = 0; this.unpins++; this.pinT = 0; }
    } else this.pinT = 0;
    const r = super.update(dt, s, ctl, ctx);
    // bearing away from pinned: the jib backed to windward pushes the bow off (the rudder alone, slow and heeled, may not) until she
    // is BEAT.backDeg off the wind's eye
    if (this.unpin && !this.man && r.mode !== 'irons' && a < BEAT.backDeg * DEG) ctl.jibSide = this.unpin.side;
    if (!this.building) this.buildT = 0;
    return r;
  }
  // a manoeuvre (v1's, with the way her own speed gives): short of way she builds it on her board, then tacks; after BEAT.buildS
  // without it she bears away round; the planner's word (forced, round) as v1
  startMan(s, t, c) {
    const tack = c.mode === 'beat' || Math.abs(s.trueWind.angle) < Math.PI / 2;
    const need = this.tackWay();
    if (!c.round && tack && s.u < need && !c.forced) {
      this.buildT += this.dtNow; this.building = true;
      if (this.buildT < BEAT.buildS) return;
    }
    this.man = { type: c.round || (tack && s.u < need) ? 'around' : tack ? 'tack' : 'gybe', to: c.side, t0: t };
    this.buildT = 0; this.building = false; this.waitT = 0;
    this.helm.i = 0;
    this.lastManT = t;
    if (this.man.type === 'gybe') this.gybes++; else this.tacks++;
  }
  // building way for a tack: her own board, footed BEAT.footDeg (never the other board's heading through the wind without way)
  helmTo(dt, s, ctl, target) {
    if (this.unpin && !this.man) target = wrap(this.twd - this.unpin.side * (polarTargets(this.tws, this.polar).up.twa + BEAT.footDeg) * DEG);
    else if (this.building && !this.man && this.side) target = wrap(this.twd - this.side * (polarTargets(this.tws, this.polar).up.twa + BEAT.footDeg) * DEG);
    super.helmTo(dt, s, ctl, target);
  }
  // the manoeuvre under way, for the key's amber: 'tack' | 'gybe' | null (a bear-away round counts as a tack)
  get turning() { const m = this.man; return m ? (m.type === 'gybe' ? 'gybe' : 'tack') : null; }

  course(dt, s, t, ctx) {
    let c = super.course(dt, s, t, ctx);
    if (this.man || this.twd == null) return c;
    if (this.lastManT === -Infinity) this.lastManT = t;   // the first board's clock starts with the passage, not at −∞
    // the wind's slow mean (BEAT.slowS): a swing of a few degrees is no shift; the board's own wind is that mean once the board has
    // settled (BEAT.settleS after the turn)
    const dtS = this.slowT == null ? 0 : Math.max(0, t - this.slowT); this.slowT = t;
    const v = [Math.sin(this.twd), -Math.cos(this.twd)], k = this.slow ? 1 - Math.exp(-dtS / BEAT.slowS) : 1;
    this.slow = this.slow ? [this.slow[0] + (v[0] - this.slow[0]) * k, this.slow[1] + (v[1] - this.slow[1]) * k] : v;
    const twdSlow = Math.atan2(this.slow[0], -this.slow[1]);
    if (this.side !== this.boardSide) { this.boardSide = this.side; this.boardTwd = null; }
    if (this.boardTwd == null && t - this.lastManT >= BEAT.settleS) this.boardTwd = twdSlow;
    const wp = ctx.waypoint ?? this.routeWaypoint(s);
    const brg = Math.atan2(wp[0] - s.x, -(wp[1] - s.z)), rel = wrap(brg - this.twd), dist = c.dist ?? Math.hypot(wp[0] - s.x, wp[1] - s.z);
    const since = t - this.lastManT, side = this.side;
    // the mark abeam of the other board (v1's reach across the wind's eye from her board): a tack with way (never a bare luff across);
    // short of way, her board footed until she has it (never a round for it)
    if (c.mode === 'reach' && side && c.side !== side && c.A < Math.PI / 2 && Math.abs(s.trueWind.angle) < Math.PI / 2 && dist > BEAT.minDistM) {
      if (s.u >= this.tackWay()) return { ...c, mode: 'beat', side: -side, why: 'over', flip: true };
      const A = (polarTargets(this.tws, this.polar).up.twa + BEAT.footDeg) * DEG;
      return { heading: wrap(this.twd - side * A), mode: 'beat', side, A, dist, why: null, flip: false };
    }
    // no progress: the distance to the mark over the last BEAT.stuckS against the polar's best VMG over it; the other board
    // (when it is clear) and a fresh plan (stuckT: the pilot re-plans its path), once per window
    const pr = this.prog;
    if (!pr.length || t - pr[pr.length - 1][0] >= 5) pr.push([t, dist, ctx.legKey ?? null]);
    while (pr.length && (t - pr[0][0] > BEAT.stuckS + 5 || pr[0][2] !== (ctx.legKey ?? null))) pr.shift();
    if (pr.length && t - pr[0][0] >= BEAT.stuckS && t - this.stuckT >= BEAT.stuckS && dist > BEAT.minDistM) {
      const made = pr[0][1] - dist, want = BEAT.stuckFrac * polarTargets(this.tws, this.polar).up.vmg * KN * (t - pr[0][0]);
      if (made < want) {
        this.stucks++; this.stuckT = t; pr.length = 0;
        if (c.mode === 'beat' && !c.flip && (!this.clear || this.clear(wrap(this.twd + side * c.A), BEAT.roomS, s))) {
          return { ...c, heading: wrap(this.twd + side * c.A), side: -side, why: 'stuck', flip: true };
        }
      }
    }
    // a deep run: v1 steers straight at a mark under 180° − its polar's best (a dead run in a breeze); AUTO sails broad reaches
    const runA = BEAT.runDeg * DEG;
    if ((c.mode === 'reach' && Math.abs(rel) > runA) || c.mode === 'run') {
      const A = runA, h = (sd) => wrap(this.twd - sd * A);
      // the board: the one she is on (a reach's board is the heading's side: v1 sets it each frame)
      const sd = side || sgn(s.trueWind.angle);
      // the layline: the other board's heading lays the mark (the bearing past it on the other side), or the leg timer
      const lay = sgn(rel) === -sd ? false : Math.abs(rel) <= A + 1.5 * DEG;   // her board is −sd·A off the eye; the mark swings to +sd
      const okO = !this.clear || this.clear(h(-sd), lay ? 20 : BEAT.roomS, s);   // a gybe by the timer needs a board's room
      const timer = since > BEAT.legMaxS && dist > BEAT.minDistM;
      if (okO && since > BEAT.turnS && (lay || timer) && dist > BEAT.minDistM && Math.abs(rel) < Math.PI - 1e-3) {
        return { heading: h(-sd), mode: 'run', side: -sd, A, dist, why: lay ? 'layline' : 'leg', flip: true };
      }
      return { heading: h(sd), mode: 'run', side: sd, A, dist, why: null, flip: sd !== this.side };
    }
    if (c.mode !== 'beat') return c;
    const A = c.A, h = (sd) => wrap(this.twd - sd * A);
    // a shift since the board began: a re-plan (counted); a header that big tacks her
    const d = this.boardTwd == null ? 0 : wrap(twdSlow - this.boardTwd);
    if (Math.abs(d) >= BEAT.shiftDeg * DEG) {
      this.replans++; this.boardTwd = twdSlow;
      const header = sgn(d) === -side;   // on the board with the wind from starboard (+1) a backing wind (− d) heads her
      if (header && !c.flip && since > BEAT.shiftMinS && dist > BEAT.minDistM && (!this.clear || this.clear(h(-side), BEAT.roomS, s))) {
        return { ...c, heading: h(-side), side: -side, why: 'shift', flip: true };
      }
    }
    if (c.flip) {
      // v1's tack: the shore and the layline at once; the corridor and a small header wait for the least board and a board's room
      if (c.why === 'hazard' || c.why === 'layline' || c.why === 'over') return c;
      if (since >= BEAT.legMinS && (!this.clear || this.clear(h(-side), BEAT.roomS, s))) return c;
      return { ...c, heading: h(side), side, why: null, flip: false };
    }
    // the leg timer: a board this long inside the cone is ended (the other board clear), unless this board lays the mark
    const lays = Math.abs(wrap(brg - h(side))) < 5 * DEG;
    if (!lays && since > BEAT.legMaxS && dist > BEAT.minDistM && (!this.clear || this.clear(h(-side), BEAT.roomS, s))) {
      return { ...c, heading: h(-side), side: -side, why: 'leg', flip: true };
    }
    return c;
  }
}
