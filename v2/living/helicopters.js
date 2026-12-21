// The sightseeing helicopters' plug-in for v2/main.js (src/core/features.js helicopters): the sim (v2/sim/helicopter.js), their
// drawing (v2/render/helicopter.js: two pipelines, a body and a rotor draw a helicopter), their sound (living/helicopter-sound.js) and
// their nav lights in the night's glow records. The tracks are built once the boat exists (the terrain under the routes is in by
// then), the fleet placed for the start's hour with the first pass shifted to the player's start (cheat on when: within two
// minutes); from there they fly on the living clock (real seconds). ?heli=near[,m[,s]] flies one helicopter past the boat instead;
// ?heli=glider[,kind,…] (or HP.encounter(o)) flies one at the glider (sim/heliEncounter.js).
//   const HP = createHeliPlugin({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, flags, tier })
//   HP.attach({ groundAt, hour, seed, birth, boat, sunsetH })   once the boat exists;   HP.post(dt, { hour, player })   the living clock
//   HP.fill(eye, sunElevDeg, { race, view })   once a frame (view: the view matrix, the sound's pan);   HP.draw(pass, c)   HP.drawRotors(pass, c)   HP.lights(out, o, opts)   HP.stats()
//   HP.gliderPass(at) / HP.glider(pose)   the glider's pass below her in her first half minute
import { buildTracks, createHelicopters, flybyTrack, parseHeli, DAY } from '../sim/helicopter.js';
import { createSkyActivity, skyLocations } from './skyActivity.js';
import { createHeliRender } from '../render/helicopter.js';
import { createBurner, createHeliSound } from './helicopter-sound.js';
import { createHeliGlance } from '../sim/heliGlance.js';

const OUT_M = 200;   // m from the slip: out of the marina's basin
const STEADY = Object.freeze({ s: 6, rad: 1.2 * Math.PI / 180 });   // her heading turning under 1.2°/s for 6 s: steady
const RETRY_S = 8, RETRY_N = 12;   // s between tries at the marina's exit, tries
const KEEP_M = 3000;   // m: a helicopter nearer the player than this is never re-timed in play (farther, an R44 is a few pixels)

export function createHeliPlugin({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, flags = {}, tier = 'full', fetchFn = globalThis.fetch }) {
  const opt = parseHeli(flags.heli);
  const R = createHeliRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier, fetchFn });
  const G = createHeliGlance({ on: !(flags.heliglance === '0' || flags.heliglance === 0 || flags.heliglance === false || flags.heliglance === 'off') });
  let ground = () => 0;   // the terrain's height (the glider's pass clears it)
  let S = null, flybyAt = null, tracks = null, sound = null, burner = null, active = true, lastEye = [0, 0, 0], held = false, berthAt = null, steadyT = 0, steadyH = null, retryT = 0, tries = 0;
  const self = {
    traffic: ['auto','on','lite'].includes(opt.mode) ? createSkyActivity(tier !== 'full') : null,
    locations() { return active && self.on ? skyLocations(self.traffic, self.fleet) : []; },
    get fleet() { return S?.helis ?? []; },
    on: true,   // the harness's A/B (hook.heli.on)
    get sim() { return S; }, get tracks() { return tracks; }, render: R, opt,
    attach({ groundAt = () => 0, hour = 15, seed = 1, birth = null, boat = null, sunsetH = DAY.sunsetH, birthNow = null } = {}) {
      self.birthNow = birthNow;
      const g = (x, z) => { const h = groundAt(x, z); return Number.isFinite(h) ? h : 0; };
      flybyAt = (b, h) => createHelicopters({ tracks, hour: h, seed, sunsetH, flyby: { track: flybyTrack({ x: b.x, z: b.z, headingDeg: b.headingDeg ?? 0, distM: opt.distM, groundAt: g }), t0: opt.t0 } });
      tracks = buildTracks({ groundAt: g }); self.birth = birth; ground = g; berthAt = birth?.berth ? { x: birth.x, z: birth.z } : null;
      if (berthAt) birth = null;   // a berth: the pass is timed when she is out (post)
      if (opt.mode === 'near' && boat) S = flybyAt(boat, hour);
      else S = createHelicopters({ tracks, hour, seed, sunsetH, birth, encounter: opt.mode === 'glider' ? opt.enc : null });
      const pre = Math.max(0, Math.min(7200, parseFloat(flags.helit) || 0));   // ?helit=: a capture's pre-roll of the fleet's clock
      for (let t = 0; t < pre; t += 0.5) S.post(Math.min(0.5, pre - t), { hour });
      return self;
    },
    setAudio(audio) { if (!sound && audio && tier === 'full') { sound = createHeliSound({ audio }); burner = createBurner(audio); } },
    glance: G,
    // the look up at a passing helicopter (sim/heliGlance.js): the follow camera's pose in, the pose to draw out
    look(dt, pose, input) { return S && active && R.stats.ready ? G.step(dt, pose, { helis: S.helis, input }) : pose; },
    hold() { held = true; },   // the menu card is up: the fleet waits (its first pass counts from the player's first look)
    // the glider's pass (sim/helicopter.js GLIDER_PASS): asked once at Launch; her live pose once a frame, null when she is not flown
    gliderPass(at) { return S?.gliderPass?.(at, ground) ?? null; },
    glider(pose) { S?.glider?.(pose, ground); },
    // an encounter with the glider now (a film take's hook; sim/heliEncounter.js): { kind: head | cross | form, distM, atS, side, aheadM }
    encounter(o = {}) { return S?.encounter?.(o) ?? null; },
    post(dt, ctx = {}) {
      if (!S) return;
      if (held) {
        held = false;
        // the flyby: re-aimed at where she is when the card goes down (the start picked on the card, not the page's first one)
        if (opt.mode === 'near' && ctx.player && flybyAt) S = flybyAt({ x: ctx.player.x, z: ctx.player.z, headingDeg: (ctx.player.heading ?? 0) * 180 / Math.PI }, ctx.hour ?? 15);
        if (opt.mode !== 'near') {
          // a berth: placed by the seed only (the pilot's way out decides her heading); the pass is timed at the exit, below
          const b = self.birthNow?.() ?? null; self.birth = b ?? self.birth; berthAt = b?.berth ? { x: b.x, z: b.z } : null;
          S.place(ctx.hour ?? 15, berthAt ? null : b);
        }
      }
      // a berth start: the harbour pilot has her out on open water (OUT_M from the slip): the first pass timed again for the camera's
      // open view on her real heading (no helicopter within sight is moved)
      const pl = ctx.player;
      if (berthAt && pl) {   // out and on a steady heading (the pilot's turns done): her course is known
        const dh = steadyH == null ? 0 : Math.abs(Math.atan2(Math.sin(pl.heading - steadyH), Math.cos(pl.heading - steadyH)));
        steadyT = dh < STEADY.rad * Math.max(dt, 1e-3) ? steadyT + dt : 0; steadyH = pl.heading;
      }
      if (berthAt && pl && Math.hypot(pl.x - berthAt.x, pl.z - berthAt.z) > OUT_M && steadyT >= STEADY.s) {
        // tried every RETRY_S until a pass fits the frame from where she is (up to RETRY_N tries); none: the timetable stands
        retryT -= dt;
        if (retryT <= 0) {
          retryT = RETRY_S; tries++;
          const b = self.birthNow?.(true) ?? null;
          if (b && S.place(ctx.hour ?? 15, b, { keepM: KEEP_M, frameOnly: true })) { self.birth = b; berthAt = null; }
          else if (tries >= RETRY_N) berthAt = null;
        }
      }
      S.post(dt, ctx);
    },
    fill(eye, sunElevDeg, { race = false, view = null, launch = null } = {}) {
      lastEye = eye; active = !race && self.on;
      if (!S || !active) { R.update(null); sound?.update(null, eye); return; }
      R.update(S.helis, { eye, sunElevDeg, activity: self.traffic, launch });
      if (R.traffic.stats.calls) burner?.(self.traffic?.balloon, eye, view);
      sound?.update(R.stats.ready ? S.helis : null, eye, view ? [view[0], view[4], view[8]] : null);
    },
    draw(pass, c) { if (S && active) R.draw(pass, c); },
    drawMirror(pass, c) { if (S && active) R.drawMirror(pass, c); },
    drawRotors(pass, c) { if (S && active) R.drawRotors(pass, c); },
    lights(out, o, opts) { return S && active && R.stats.ready ? S.lights(out, o, { ...opts, eye: lastEye }) : 0; },
    stats() {
      if (!S) return null;
      return { tier, mode: opt.mode, birth: self.birth ? { x: Math.round(self.birth.x), z: Math.round(self.birth.z), headingDeg: Math.round(self.birth.headingDeg), sailSide: self.birth.sailSide ?? 0, berth: !!self.birth.berth } : null, shift: S.stats.shift, departures: S.stats.departures, sunset: S.stats.sunset, cuts: S.stats.cuts,
        helis: S.helis.map((H) => ({ id: H.id, flight: H.flight, tIn: +H.tIn.toFixed(1), on: H.pose.on, x: Math.round(H.pose.x), y: Math.round(H.pose.y), z: Math.round(H.pose.z), kn: +(H.pose.v / 0.514444).toFixed(0), bankDeg: +(H.pose.bank * 180 / Math.PI).toFixed(1), pitchDeg: +(H.pose.pitch * 180 / Math.PI).toFixed(1), headingDeg: +(H.pose.heading * 180 / Math.PI).toFixed(1) })),
        traffic: { ...R.traffic.stats, ...self.traffic?.snapshot() }, render: { ...R.stats }, sound: sound ? { ...sound.stats } : null, glance: { ...G.stats, on: G.on }, pass: S.pass ?? null, enc: S.enc ?? null };
    },
  };
  return self;
}
