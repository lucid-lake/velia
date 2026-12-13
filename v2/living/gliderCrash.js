// The glider's crash, as shown: the stop, the replay with its word, the rest, the wave, the card's moment. The played thing
// (living/gliderPlayer.js) hands over the landing's end and the drawn poses it kept; this decides what is drawn and where the camera
// stands until the card. Nothing here touches the flight: the crash is the landing machine's (sim/glider/landing.js).
//   const show = createCrashShow({ surfaceAt, height, word, sound });   surfaceAt(x, z): the crowns, the ground or the lake (canopyTop.at);
//     word: ui/crashWord.js (or null headless); sound: audio/gliderCrashSound.js (or null)
//   show.begin({ end, pose, vel, ring, t, cam, view, reduced, polar, quick })   end: the landing's end; pose: the drawn pose at the contact;
//     vel: the ground velocity [x, y, z]; ring: sim/glider/replay.js createPoseRing (the poses up to now, real seconds t); cam: the last
//     camera record; view: the view flown ('eye' and 'tip' ride the wing: the stop is seen from behind)
//   show.step(dt, t)   real seconds; t the player's clock (the ring's)    show.skip() ends the replay (any key)
//   show.pose(out) → the drawing's pose (the wing at its stop or rest, or the replay's), or null (a cut crash: not shown after the contact)
//   show.camera(out, dt, aspect) → the camera record    show.fx(out, offset, max) → particles written    show.cardDue    show.phase    show.stats()
// t from the contact, on the crash's own clock (it stands still while the replay runs):
//   0       the wing stops over STOP[surface] s (the branches give: 0.35 s, never deeper than the crown's face; the ground 0.25 s; the
//           water 0.3 s) and settles into its rest
//           over 0.4 s; the camera keeps its own motion, slowing with τ 0.3 s, never under the surface; the wind cuts (the player's beds)
//   0.6     the replay: the last REPLAY.preS s before the contact and postS after, at a third of their speed, from the tripod beside the
//           line (sim/glider/replay.js sideCamera), the word over it; any key skips it. Reduce Motion: no replay, a plain cut to the
//           tripod, still, the word over it until the card
//   then    the tripod holds on the wing at rest; at 1.2 s the pilot raises an arm and waves; at 1.8 s the card
// The live camera's lens frames the craft at CRASH_SHOW.frameShare of the frame's width, whatever its distance (fovMin to fovMax).
// quick (a course's crash, sim/glider/game.js): the hit plays live and holds there, its own motion fading in quickTau, no replay and
// no word; the played thing flies on from the last gate after its beat. A course's crash is never cut: the wing stops and breaks in
// front of the closer lens, its needles, dust or spray and its sound with it, however fast it struck.
// A cut crash out of a course (the sailplane; a crown at over 80 km/h): no stop is shown: the replay at once, ending REPLAY.cutPreS
// before the contact, then the card over the place with no wing drawn (Reduce Motion: the tripod, still, the word, then the card).
import { REPLAY, sideCamera, aimAt, replayFov } from '../sim/glider/replay.js';
import { crashFx } from '../sim/glider/crashFx.js';
import { CRASH_WORDS } from '../ui/endCard.js';

const DEG = Math.PI / 180;
export const CRASH_SHOW = Object.freeze({ stop: Object.freeze({ trees: 0.35, ground: 0.25, water: 0.3 }), restS: 0.4, camTau: 0.3, camClearM: 1.5, aimTau: 0.15,
  waveS: 1.2, waveRiseS: 0.4, cardS: 1.8, reducedWordS: 1.2, intoCrownM: 1.0, faceM: 1.0, chaseBack: 14, chaseUp: 6, downDeg: 100,
  frameShare: 0.2, fovMin: 12, fovMax: 50, quickTau: 0.12,
  // the wing at rest, by craft and surface: pitch, bank (deg; the bank's side the contact's), its height (rest y: 'in' the contact less
  // intoCrownM, 'ground' its ground plus y·footM, 'water' the lake plus y), the pilot upright (1: hanging or standing), the paraglider's canopy down
  rest: Object.freeze({
    hang: Object.freeze({ trees: Object.freeze({ pitch: -30, bank: 25, at: 'in', upright: 1 }), ground: Object.freeze({ pitch: -22, bank: 14, at: 'ground', y: 0.55, upright: 1 }),
      water: Object.freeze({ pitch: 0, bank: 0, at: 'water', y: -1.05, upright: 1 }) }),
    para: Object.freeze({ trees: Object.freeze({ pitch: 0, bank: 6, at: 'in', upright: 1 }), ground: Object.freeze({ pitch: 0, bank: 0, at: 'ground', y: 1, upright: 1, down: true }),
      water: Object.freeze({ pitch: 0, bank: 0, at: 'water', y: -0.1, upright: 1, down: true }) }),
  }),
  // the hang glider's wing on a hard contact with the crowns or the ground: the side that struck (the bank's) folds up and back at its
  // broken leading edge, all of it by speed[1] m/s over the ground, none under speed[0] (a soft arrival keeps its wing whole); the lake
  // takes the wing whole
  fold: Object.freeze({ speed: Object.freeze([6, 12]), surfaces: Object.freeze(['trees', 'ground']) }) });
const K = CRASH_SHOW;
// the live lens (vertical fov, deg) that spans a craft of spanM at d m over frameShare of a frame aspect wide
export const liveFov = (spanM, d, aspect = 16 / 9) => Math.max(K.fovMin, Math.min(K.fovMax, 2 * Math.atan(spanM / (K.frameShare * 2 * Math.max(d, 1e-3) * aspect)) * 180 / Math.PI));
const smooth01 = (u) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

export function createCrashShow({ surfaceAt, height, word = null, sound = null, R = REPLAY }) {
  const S = { quick: false, up: 0, travel: 1, phase: 'off', tc: 0, rt: 0, r0: 0, r1: 0, tContact: 0, cut: false, reduced: false, replay: false, surface: 'ground', end: null, polar: null };
  const p0 = { x: 0, y: 0, z: 0 }, v0 = [0, 0, 0], contact = {}, rest = { x: 0, y: 0, z: 0, pitch: 0, bank: 0, upright: 1, down: false, fold: 0 }, rp = {};
  const cam = { pos: [0, 0, 0], v: [0, 0, 0], target: [0, 0, 0] }, rec = {}, tripod = { pos: [0, 0, 0], fov: R.fov }, lens = { pos: null, fov: R.fov }, aim = [0, 0, 0];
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
      // the rest: the stop's end, the craft's pose for its surface
      const stop = K.stop[S.surface], row = (K.rest[polar.id] ?? K.rest.hang)[S.surface], side = (pose.bank ?? 0) < 0 ? -1 : 1;
      // the branches hold the wing at the crown's face: its stop runs on only while the crowns ahead stand at most faceM over the contact
      S.travel = 1;
      if (S.surface === 'trees') {
        const full = Math.hypot(v0[0], v0[2]) * stop / 2, n = Math.ceil(full / 0.1);
        for (let i = 1; i <= n; i++) if (surfaceAt(p0.x + v0[0] * stop / 2 * i / n, p0.z + v0[2] * stop / 2 * i / n) > p0.y + K.faceM) { S.travel = (i - 1) / n; break; }
      }
      rest.x = p0.x + v0[0] * stop / 2 * S.travel; rest.z = p0.z + v0[2] * stop / 2 * S.travel;
      rest.y = row.at === 'in' ? p0.y - K.intoCrownM : row.at === 'water' ? row.y : Math.max(0, height(rest.x, rest.z)) + row.y * polar.footM;
      rest.pitch = row.pitch * DEG; rest.bank = side * row.bank * DEG; rest.upright = row.upright; rest.down = !!row.down; rest.heading = pose.heading;
      const hard = smooth01((Math.hypot(...v0) - K.fold.speed[0]) / (K.fold.speed[1] - K.fold.speed[0]));
      rest.fold = (polar.id ?? 'hang') === 'hang' && K.fold.surfaces.includes(S.surface) && hard > 0 ? side * hard : 0;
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
      const path = [];
      S.up = polar.wingUpM / 2;   // the camera frames the craft's middle: the paraglider's pilot and canopy together, the wing over the pilot
      if (S.replay) for (let q = S.r0; q <= Math.min(S.r1, b); q += 0.05) { ring.at(q, rp); path.push([rp.x, rp.y + S.up, rp.z]); }
      if (S.cut) path.push([p0.x, p0.y + S.up, p0.z]);
      else for (let u = 0; u <= CRASH_SHOW.restS + 1e-9; u += 0.05) { self.stopPose(u, rp); path.push([rp.x, rp.y + S.up, rp.z]); }   // the stop, to the rest
      const hz = Math.hypot(v0[0], v0[2]) > 0.5 ? [v0[0], v0[2]] : [fx, fz];
      Object.assign(tripod, sideCamera(path, hz, surfaceAt, R));
      aim[0] = path[0][0]; aim[1] = path[0][1]; aim[2] = path[0][2];
      if (!S.cut) sound?.play?.(S.surface);
      if (S.cut) self.enterReplay(); else S.phase = 'live';
    },
    enterReplay() {
      if (S.reduced || !S.replay) { S.phase = 'still'; word?.show(self.word); return; }
      S.phase = 'replay'; S.rt = S.r0; word?.show(self.word);
    },
    skip() { if (S.phase === 'replay') self.endReplay(); },
    endReplay() { word?.hide(); S.phase = 'rest'; },
    step(dt, t) {
      if (S.phase === 'off') return;
      if (S.phase === 'replay') {
        S.rt += dt * R.speed;
        if (S.rt >= S.r1) self.endReplay();
      } else {
        S.tc += dt;
        if (S.phase === 'live' && S.tc >= R.liveS && !S.quick) self.enterReplay();
        else if (S.phase === 'still' && (S.cut ? S.tc >= K.reducedWordS : S.tc >= K.cardS)) { word?.hide(); S.phase = 'rest'; }
      }
      // the live camera: its own motion fading with τ 0.3 s, never under the surface
      if (S.phase === 'live') {
        const f = Math.exp(-dt / (S.quick ? K.quickTau : K.camTau));
        for (let i = 0; i < 3; i++) { cam.pos[i] += cam.v[i] * dt; cam.v[i] *= f; }
        cam.pos[1] = Math.max(cam.pos[1], surfaceAt(cam.pos[0], cam.pos[2]) + K.camClearM);
      }
    },
    // the wing at contact time u (s from the contact, ≥ 0): stopping along its path, then easing into its rest
    stopPose(u, out) {
      const stop = K.stop[S.surface], s = Math.min(u, stop), k = smooth01(u / K.restS), along = (s - (s * s) / (2 * stop)) * S.travel;
      Object.assign(out, contact);
      out.x = p0.x + v0[0] * along; out.z = p0.z + v0[2] * along;
      out.y = p0.y + (rest.y - p0.y) * k;
      out.pitch = contact.pitch + (rest.pitch - contact.pitch) * k; out.bank = contact.bank + (rest.bank - contact.bank) * k;
      out.upright = contact.upright + (rest.upright - contact.upright) * k; out.V = contact.V * (1 - smooth01(u / stop)); out.n = 1; out.flutter = 0; out.vario = 0;
      out.swing = { roll: contact.swing.roll * (1 - k), pitch: rest.down ? contact.swing.pitch + (K.downDeg * DEG - contact.swing.pitch) * smooth01(u / 2) : contact.swing.pitch * (1 - k) };
      out.brake = rest.down ? [1, 1] : contact.brake;
      out.wave = S.cut ? 0 : smooth01((S.tc - K.waveS) / K.waveRiseS);
      out.fold = rest.fold * smooth01(u / stop);   // the wing breaks as it stops
      return out;
    },
    pose(out) {
      if (S.phase === 'off') return null;
      if (S.phase === 'replay') {
        if (S.rt <= S.tContact) { ring.at(S.rt, out); out.wave = 0; out.fold = 0; return out; }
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
      const q = S.phase === 'replay' ? self.pose(rp) : null, goal = q ? [q.x, q.y + S.up, q.z] : S.cut ? [p0.x, p0.y + S.up, p0.z] : [rest.x, rest.y + S.up, rest.z];
      if (S.phase === 'still' || S.reduced || !S.replay) { aim[0] = goal[0]; aim[1] = goal[1]; aim[2] = goal[2]; }
      else { const k = 1 - Math.exp(-dt / R.aimTau); for (let i = 0; i < 3; i++) aim[i] += (goal[i] - aim[i]) * k; }
      // the lens closes on the craft by its distance (the aim's, so it eases as the aim does)
      lens.pos = tripod.pos; lens.fov = replayFov(S.polar?.spanM ?? 10, Math.hypot(aim[0] - tripod.pos[0], aim[1] - tripod.pos[1], aim[2] - tripod.pos[2]), tripod.fov, R);
      return aimAt(lens, aim, out, R);
    },
    fx(out, offset, max) {
      if (S.phase === 'off' || S.cut) return 0;
      const u = S.phase === 'replay' ? S.rt - S.tContact : S.tc;
      return u >= 0 ? crashFx(S.surface, u, { x: p0.x, y: S.surface === 'water' ? 0 : p0.y, z: p0.z }, out, offset, max) : 0;
    },
    end() { word?.hide(); S.phase = 'off'; S.end = null; ring = null; },
    stats() {
      return { phase: S.phase, tc: +S.tc.toFixed(2), replay: S.phase === 'replay' ? +((S.rt - S.r0) / Math.max(1e-6, S.r1 - S.r0)).toFixed(3) : null, cut: S.cut, word: S.phase === 'off' ? null : self.word,
        surface: S.surface, tripod: tripod.pos.map((v) => +v.toFixed(1)), tries: tripod.tries ?? 0, rest: { x: +rest.x.toFixed(1), y: +rest.y.toFixed(1), z: +rest.z.toFixed(1) } };
    },
  };
  return self;
}
