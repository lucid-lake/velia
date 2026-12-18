// The glider's crash, as shown: the hit's motion, the replay with its word, the rest, the wave, the card's moment. The played thing
// (living/gliderPlayer.js) hands over the landing's end and the drawn poses it kept; this decides what is drawn and where the camera
// stands until the card. Nothing here touches the flight: the crash is the landing machine's (sim/glider/landing.js).
//   const show = createCrashShow({ surfaceAt, height, word, sound });   surfaceAt(x, z): the crowns, the ground or the lake (canopyTop.at);
//     word: ui/crashWord.js (or null headless); sound: audio/gliderCrashSound.js (or null)
//   show.begin({ end, pose, vel, ring, t, cam, view, reduced, polar, quick })   end: the landing's end; pose: the drawn pose at the contact;
//     vel: the ground velocity [x, y, z]; ring: sim/glider/replay.js createPoseRing (the poses up to now, real seconds t); cam: the last
//     camera record; view: the view flown ('eye' and 'tip' ride the wing: the hit is seen from behind)
//   show.step(dt, t)   real seconds; t the player's clock (the ring's)    show.skip() ends the replay (any key)
//   show.pose(out) → the drawing's pose (the hit's motion and the rest, or the replay's), or null (a cut crash: not shown after the contact)
//   show.camera(out, dt, aspect) → the camera record    show.fx(out, offset, max) → particles written    show.cardDue    show.phase    show.stats()
// t from the contact, on the crash's own clock (it stands still while the replay runs):
//   0       the hit: the craft and the pilot moved by their jointed simulation from the contact's speed and attitude (sim/glider/tumble.js:
//           a tip caught and the wing folding in a crown, the canopy over it and the pilot hanging; a skip or a nose-in on the lake; a
//           tumble and a slide on the ground), settling by about 2.5 s; the camera keeps its own motion, slowing with τ 0.3 s, never
//           under the surface; the wind cuts (the player's beds)
//   0.6     the replay: the last REPLAY.preS s before the contact and postS after (the hit's motion), averaging a third speed, from
//           the tripod beside the line (sim/glider/replay.js sideCamera), the word over it; any key skips it. Reduce Motion: no replay,
//           a plain cut to the tripod, still, the word over it until the card
//   then    the tripod holds on the craft as its motion settles; at waveS the pilot raises an arm and waves; at cardS the card
// The live camera's lens frames the craft at CRASH_SHOW.frameShare of the frame's width, whatever its distance (fovMin to fovMax).
// quick (a course's crash, sim/glider/game.js): the hit plays live and holds there, its own motion fading in quickTau, no replay and
// no word; the played thing flies on from the last gate after its beat. A course's crash is never cut: the hit plays in front of the
// closer lens, its needles, dust or spray and its sound with it, however fast it struck.
// The world answers: needles from the struck crown, the splash at the contact, and dust or spray where each part strikes along the slide
// (the tumble's marks: crashFx at a share of its count).
// A cut crash out of a course (a hang glider or a paraglider into a crown at over 80 km/h): no hit is shown: the replay at once, ending REPLAY.cutPreS
// before the contact, then the card over the place with no wing drawn (Reduce Motion: the tripod, still, the word, then the card).
import { REPLAY, sideCamera, aimAt, replayFov, clearSight } from '../sim/glider/replay.js';
import { crashFx } from '../sim/glider/crashFx.js';
import { createTumble } from '../sim/glider/tumble.js';
import { CRASH_WORDS } from '../ui/endCard.js';

export const CRASH_SHOW = Object.freeze({ camTau: 0.3, camClearM: 1.5, aimTau: 0.15, waveS: 2.0, waveRiseS: 0.4, cardS: 2.6, reducedWordS: 1.2,
  chaseBack: 14, chaseUp: 6, frameShare: 0.2, fovMin: 12, fovMax: 50, quickTau: 0.12, markShare: 0.3 });
const K = CRASH_SHOW;
// the live lens (vertical fov, deg) that spans a craft of spanM at d m over frameShare of a frame aspect wide
export const liveFov = (spanM, d, aspect = 16 / 9) => Math.max(K.fovMin, Math.min(K.fovMax, 2 * Math.atan(spanM / (K.frameShare * 2 * Math.max(d, 1e-3) * aspect)) * 180 / Math.PI));
const smooth01 = (u) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

export function createCrashShow({ surfaceAt, height, word = null, sound = null, R = REPLAY }) {
  const S = { quick: false, up: 0, tum: null, phase: 'off', tc: 0, rt: 0, raw: 0, r0: 0, r1: 0, tContact: 0, cut: false, reduced: false, replay: false, surface: 'ground', end: null, polar: null, hz: [1, 0], lineEnd: 0 };
  const p0 = { x: 0, y: 0, z: 0 }, v0 = [0, 0, 0], contact = {}, rp = {};
  const cam = { pos: [0, 0, 0], v: [0, 0, 0], target: [0, 0, 0] }, tripod = { pos: [0, 0, 0], fov: R.fov }, lens = { pos: null, fov: R.fov }, aim = [0, 0, 0];
  let ring = null;
  const self = {
    get phase() { return S.phase; },
    get cardDue() { return S.phase === 'rest' && (S.cut || S.tc >= K.cardS); },
    get word() { return S.end ? CRASH_WORDS[S.end.cause] ?? CRASH_WORDS.ground : null; },
    get cut() { return S.cut; },
    begin({ end, pose, vel, ring: rg, t, cam: last, view, reduced, polar, quick = false }) {
      ring = rg; S.end = end; S.quick = !!quick; S.polar = polar; S.cut = !!end.cut && !S.quick; S.reduced = !!reduced; S.surface = end.kind === 'trees' || end.kind === 'water' ? end.kind : 'ground';
      S.tContact = t; S.tc = 0; S.rt = 0;
      Object.assign(contact, pose, { swing: { ...(pose.swing ?? { roll: 0, pitch: 0 }) }, brake: [...(pose.brake ?? [0, 0])] });
      p0.x = pose.x; p0.y = pose.y; p0.z = pose.z; v0[0] = vel[0]; v0[1] = vel[1]; v0[2] = vel[2];
      // the hit's motion, seeded by the contact's place: the same hit plays the same way
      S.tum = createTumble({ craft: polar.id ?? 'hang', pose: contact, vel: v0, surfaceAt, height, into: end.kind, seed: (Math.round(p0.x * 10) * 73856093) ^ (Math.round(p0.z * 10) * 19349663) });
      // the live camera: its own motion from the last frame (a camera riding the wing starts behind it, as a chase would)
      const rides = view === 'eye' || view === 'tip', fx = Math.sin(pose.heading), fz = -Math.cos(pose.heading);
      if (rides || !last?.pos) { cam.pos[0] = p0.x - fx * K.chaseBack; cam.pos[1] = p0.y + K.chaseUp; cam.pos[2] = p0.z - fz * K.chaseBack; }
      else { cam.pos[0] = last.pos[0]; cam.pos[1] = last.pos[1]; cam.pos[2] = last.pos[2]; }
      cam.v[0] = rides ? 0 : v0[0]; cam.v[1] = 0; cam.v[2] = rides ? 0 : v0[2];
      cam.target[0] = p0.x; cam.target[1] = p0.y; cam.target[2] = p0.z;
      // the replay's window and its tripod (the path it frames: the line in, and the rest unless the crash cuts)
      const [a, b] = ring.span;
      S.r0 = Math.max(a, t - R.preS); S.r1 = S.cut ? Math.max(S.r0, t - R.cutPreS) : t + R.postS;
      S.replay = ring.count >= 2 && S.r1 - S.r0 > 0.2;   // a crash in a flight's first frames has no line to replay: the still tripod
      S.up = polar.wingUpM / 2;   // the camera frames the craft's middle: the paraglider's pilot and canopy together, the wing over the pilot
      S.hz = Math.hypot(v0[0], v0[2]) > 0.5 ? [v0[0], v0[2]] : [fx, fz]; S.lineEnd = b;
      if (!S.cut) sound?.play?.(S.surface, Math.hypot(...v0));
      if (S.cut) self.enterReplay(); else S.phase = 'live';
    },
    // the tripod, placed as the replay starts: beside the line in and the hit's motion up to postS (stepped ahead through the live
    // phase), or the line in alone for a cut crash
    placeTripod() {
      const line = [], hit = [];
      if (S.replay) for (let q = S.r0; q <= Math.min(S.r1, S.lineEnd, S.tContact); q += 0.05) { ring.at(q, rp); line.push([rp.x, rp.y + S.up, rp.z]); }
      if (S.cut) line.push([p0.x, p0.y + S.up, p0.z]);
      // (the points buried deeper in a crown than half the reach of a line of sight are left out: nothing outside it sees them)
      else for (let u = 0; u <= R.postS + 1e-9; u += 0.05) { S.tum.at(u, rp); if (rp.y + S.up >= surfaceAt(rp.x, rp.z) - R.losEndM / 2) hit.push([rp.x, rp.y + S.up, rp.z]); }
      let path = [...line, ...hit];
      Object.assign(tripod, sideCamera(path, S.hz, surfaceAt, R));
      // no place sees all of it (the hit's way on through the crowns): the line in and the hit's first fifth of a second alone
      if (!path.every((q) => clearSight(tripod.pos, q, surfaceAt, R))) { path = [...line, ...hit.slice(0, 4)]; Object.assign(tripod, sideCamera(path, S.hz, surfaceAt, R)); }
      aim[0] = path[0][0]; aim[1] = path[0][1]; aim[2] = path[0][2];
    },
    enterReplay() {
      self.placeTripod();
      if (S.reduced || !S.replay) { S.phase = 'still'; word?.show(self.word); return; }
      S.phase = 'replay'; S.rt = S.raw = S.r0; word?.show(self.word);
    },
    skip() { if (S.phase === 'replay') self.endReplay(); },
    endReplay() { word?.hide(); S.phase = 'rest'; },
    step(dt, t) {
      if (S.phase === 'off') return;
      if (S.phase === 'replay') {
        // Slow into the first fold, then accelerate out. Contact and the cut still land on their original beats.
        S.raw += dt * R.speed;
        const d = S.raw - S.tContact, span = d < 0 ? S.tContact - S.r0 : S.r1 - S.tContact;
        S.rt = S.cut ? S.raw : S.tContact + d * (0.45 + 0.55 * Math.min(1, Math.abs(d) / Math.max(1e-6, span)));
        if (S.rt >= S.r1) self.endReplay();
      } else {
        S.tc += dt;
        if (S.phase === 'live' && S.tc >= R.liveS && !S.quick) self.enterReplay();
        else if (S.phase === 'still' && (S.cut ? S.tc >= K.reducedWordS : S.tc >= K.cardS)) { word?.hide(); S.phase = 'rest'; }
      }
      // the live camera: its own motion fading with τ 0.3 s, never under the surface
      if (S.phase === 'live') {
        if (!S.quick) S.tum.at(Math.min(R.postS, (S.tc * R.postS) / R.liveS), rp);   // the hit's motion stepped ahead for the replay's tripod
        const f = Math.exp(-dt / (S.quick ? K.quickTau : K.camTau));
        for (let i = 0; i < 3; i++) { cam.pos[i] += cam.v[i] * dt; cam.v[i] *= f; }
        cam.pos[1] = Math.max(cam.pos[1], surfaceAt(cam.pos[0], cam.pos[2]) + K.camClearM);
      }
    },
    // the craft at contact time u (s from the contact, ≥ 0): the tumble's pose, with the contact's own fields it does not move
    stopPose(u, out) {
      Object.assign(out, contact);
      S.tum.at(u, out);
      out.n = 1; out.flutter = 0; out.vario = 0;
      out.wave = S.cut ? 0 : smooth01((S.tc - K.waveS) / K.waveRiseS);
      return out;
    },
    pose(out) {
      if (S.phase === 'off') return null;
      if (S.phase === 'replay') {
        if (S.rt <= S.tContact) { ring.at(S.rt, out); out.wave = 0; out.fold = 0; out.limbs = null; out.shed = null; return out; }
        return self.stopPose(S.rt - S.tContact, out);
      }
      if (S.cut) return null;
      return self.stopPose(S.tc, out);
    },
    camera(out, dt = 1 / 60, aspect = 16 / 9) {
      if (S.phase === 'live') {
        const k = 1 - Math.exp(-dt / K.aimTau), q = self.stopPose(S.tc, rp);
        cam.target[0] += (q.x - cam.target[0]) * k; cam.target[1] += (q.y + S.up - cam.target[1]) * k; cam.target[2] += (q.z - cam.target[2]) * k;
        return aimAt({ pos: cam.pos, fov: liveFov(S.polar?.spanM ?? 10, Math.hypot(cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]), aspect) }, cam.target, out, R);
      }
      // the tripod: it turns to the craft on a critically damped aim (a still for Reduce Motion: straight at the rest)
      const q = S.phase === 'replay' ? self.pose(rp) : S.cut ? null : self.stopPose(S.tc, rp), goal = q ? [q.x, q.y + S.up, q.z] : [p0.x, p0.y + S.up, p0.z];
      if (S.phase === 'still' || S.reduced || !S.replay) { aim[0] = goal[0]; aim[1] = goal[1]; aim[2] = goal[2]; }
      else { const k = 1 - Math.exp(-dt / R.aimTau); for (let i = 0; i < 3; i++) aim[i] += (goal[i] - aim[i]) * k; }
      // the lens closes on the craft by its distance (the aim's, so it eases as the aim does)
      lens.pos = tripod.pos; lens.fov = replayFov(S.polar?.spanM ?? 10, Math.hypot(aim[0] - tripod.pos[0], aim[1] - tripod.pos[1], aim[2] - tripod.pos[2]), tripod.fov, R);
      return aimAt(lens, aim, out, R);
    },
    fx(out, offset, max) {
      if (S.phase === 'off' || S.cut) return 0;
      const u = S.phase === 'replay' ? S.rt - S.tContact : S.tc;
      if (!(u >= 0)) return 0;
      S.tum.at(u, rp);   // the marks up to u
      let m = crashFx(S.surface, u, S.tum.impact, out, offset, max, 1, v0);
      for (const k of S.tum.marks) if (k.t <= u && m < max) m += crashFx(k.kind, u - k.t, k, out, offset + m, max - m, K.markShare);
      return m;
    },
    end() { word?.hide(); S.phase = 'off'; S.end = null; ring = null; S.tum = null; },
    stats() {
      return { phase: S.phase, tc: +S.tc.toFixed(2), replay: S.phase === 'replay' ? +((S.rt - S.r0) / Math.max(1e-6, S.r1 - S.r0)).toFixed(3) : null, cut: S.cut, word: S.phase === 'off' ? null : self.word,
        surface: S.surface, tripod: tripod.pos.map((v) => +v.toFixed(1)), tries: tripod.tries ?? 0, tumble: S.tum?.stats() ?? null,
        rest: S.tum && !S.cut ? (({ x, y, z }) => ({ x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1) }))(self.stopPose(S.tc, {})) : null };
    },
  };
  return self;
}
