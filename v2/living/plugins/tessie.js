// Tessie's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { reducedNow } from '../../sim/steadyCamera.js';
import { DEG } from '../../engine/math.js';
import { KIND_DIMS } from '../../sim/mooredFleet.js';
import { createTrail } from '../../sim/trail.js';

// the moored fleet and the balls as Tessie sees them (v2/sim/tessieHits.js 'still': never a target, held off near the surface, passed
// under when deep): the hulls from v2/sim/mooredBodies.js near, the balls from the world's ball registry (v2/sim/ballRegistry.js)
const MOORED_TESS = new WeakMap(), BALL = KIND_DIMS.ball;   // a ball's size (m)
const mooredTess = (c) => {
  const MB = c.mooredBodies; if (!MB) return null;
  let T = MOORED_TESS.get(MB);
  if (!T) {
    const list = [], balls = [];
    T = { targets: () => {
      const e = c.eye; if (!e) return [];
      const out = MB.near(e[0], e[2], 400, list).map((q) => ({ id: `m:${q.i}`, kind: 'still', x: q.x, z: q.z, heading: q.heading, L: q.L, B: q.B, u: 0 }));
      if (c.worldBalls) for (const b of c.worldBalls.near(e[0], e[2], 400, balls)) out.push({ id: `m:${b.id}`, kind: 'still', x: b.x, z: b.z, heading: 0, L: BALL.L, B: BALL.B, u: 0 });
      return out;
    } };
    MOORED_TESS.set(MB, T);
  }
  return T;
};

// --- Tessie's row (refactor round 3, Phase C step C3) and her played thing (the played seam: engine/player.js). The row is wiring
// only, here and not in her chunk's files, so a phone (no Tessie) requests none of her files, as when this wiring sat in main.js. Her chunk (living/tessie.js: the plug-in and the player) is fetched by boot() where feature('tessie')
// is on (c.tessieModP) and made in her deferred pipeline group 'tessie' (built after the first frame). Every call boot() made by hand
// (M1) is an anchor here, at the same place in ORDER (living/lakePlugins.js), so the frame is the same:
//   create.tessie   after the living lake's (kayaks, the glass boat), before the fireworks
//   compute.water   her creature map after the wake's, before the glass boat's
//   scene.solid     opaque, before the water, after the kayaks (her shadow on the bed and her drops)
//   scene.mirror    her mirror in the surface and the mist of her big splashes, after the kayakers' mirrors (not under the water)
//   fill.living     the spine and her water's sources, after the kayaks'
//   attach          after the kayaks': the boat, the race and the stage's hold; then the player (play as Tessie) where
//                   feature('playTessie') is on, added to the played seam as 'tessie'
//   audio           her breath, water and splashes, after the kayaks' splash
//   sim.tessie      the living clock (her director holds her during a race), after the stage
//   prime.tessie    a capture's and a film's: her model in (?tessie=now places a sighting now)
const TESSIE_SIDE = new WeakMap();   // the plug-in → { mod: her chunk, play: the player or null }

// her played thing (engine/player.js): the player's swap, camera, hands and threat under the seam's names; her bubbles (phase 2b,
//: her run, a sharp turn, a fast dive, the breach and its fall) as the seam's bubble sources
function playedTessie(P, t) {
  const was = { psi: null, phase: null, fell: false, on: false };   // on: played last step (a new visit starts her track afresh)
  let seen = null, clock = 0;   // the last sighting the sailor saw (session only, never stored)
  const trail = createTrail();   // her swim while she is played, for her lens on the chart (a new visit starts a new one)
  return {
    get active() { return P.active; },
    raw: P,   // her player itself (the page hooks: tessiePlay)
    dives: true,   // the eye goes under with her (feature('tessieUnder'))
    swap: (entry, at) => P.become(entry, at),
    back: (o) => P.back(o),
    camera: (dt, c, orbit) => P.camera(dt, c, orbit),
    step: (dt) => { P.step(dt); clock += dt; const st = t.sim?.state; if (!P.active && st?.visible && st.spine) seen = { x: st.spine[0], z: st.spine[2], t: clock }; if (P.active && !was.on) trail.clear(); was.on = P.active; if (P.active && st?.spine) trail.step(dt, st.spine[0], st.spine[2]); },
    threat: () => P.threat(),
    view: () => ({ view: P.view, cam: P.cam }),
    // her head (the kayaks' launch: "no kayaker near the player"), her heading (rad, clockwise from north: her nose's) and her depth
    // (m under the surface) for the chart's mark
    pose() { const s = t.sim?.state, sp = s?.spine; if (!sp) return null; const psi = s.nose?.psi; return { x: sp[0], z: sp[2], heading: Number.isFinite(psi) ? psi : 0, depth: Math.max(0, -sp[1]) }; },
    // the chart's "Tessie seen here": the last time the sailor saw her (her head where she showed, its age in s on the lake's clock); null before
    trail: () => trail.points,   // her track while she is played (her lens on the chart)
    seen() { return seen ? { x: seen.x, z: seen.z, ageS: clock - seen.t } : null; },
    water: () => t.sim?.area ?? null,   // her water ({ x, z, r }): where she is seen
    bubbles(dt) {
      const s = t.sim?.state;
      if (!(P.active && !!s?.visible && !!s.nose && !!s.spine)) { was.psi = null; was.phase = null; was.fell = false; return null; }
      const st = P.ctl.state, sp = s.spine, nz = s.nose, L = st.lunge;
      const yawRate = was.psi == null ? 0 : Math.atan2(Math.sin(nz.psi - was.psi), Math.cos(nz.psi - was.psi)) / dt;
      const breachStart = !!L && L.phase === 'breach' && was.phase !== 'breach', fell = !!L?.fell;
      const N = sp.length / 8;
      const out = { spine: sp, N, girth: (i) => P.girthAt(i, N), speed: nz.speed, sprint: st.sprint, climb: st.climb, yawRate, nose: st.nose, breachStart, fall: fell && !was.fell ? { x: nz.x - Math.sin(nz.psi) * 3, z: nz.z + Math.cos(nz.psi) * 3 } : null };
      was.psi = nz.psi; was.phase = L?.phase ?? null; was.fell = fell;
      return out;
    },
  };
}

export const TESSIE = {
  id: 'tessie', group: 'tessie', createAt: 'tessie', statsAt: 'tessie',
  // made only where the policy allows (a desktop at L0–L2) and the page has a boat
  on: (c) => c.boatOn && c.tessieOn,
  load: (c) => c.tessieModP,
  create: (c, mod) => {
    const t = mod.createTessiePlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, wake: c.wake, errors: c.errors, flags: c.flags, P: c.P, depthAt: (x, z) => -c.terrain.field.height(x, z), under: c.under, skillFx: c.feature('tessieSkillFx').tier, kayaks: c.plugins?.get?.('kayaks') ?? null });
    TESSIE_SIDE.set(t, { mod, play: null });
    return t;
  },
  at: {
    'compute.water': (t, c, pass, cc) => { if (c.PG.tessie) t.runWater(pass, cc); },   // her creature map after the wake's
    'scene.solid': (t, c, pass, cc) => { if (c.L.tessie && c.PG.tessie) { t.draw(pass, cc); t.drawFx(pass, cc); } },   // opaque (under the surface: the column's tint); her shadow on the bed, her drops
    'scene.mirror': (t, c, pass, cc, s) => { if (c.L.tessie && c.PG.tessie && !s.uw) { t.drawMirror(pass, cc); t.drawMist(pass, cc); } },   // her mirror (its Fresnel share), the mist of her big splashes
    'fill.living': (t, c, f) => t.fill(c.PG.tessie && c.L.tessie, f.eye, f.focal),   // nothing written while she is not in the water
    attach: (t, c) => {
      const { B } = c;
      if (!B) return;
      // a race sends her down (Tessie's Deep,: she may rise in her own race); when she rises is the stage's
      t.attach({ B, ui: () => c.m4.ui, hold: () => !c.pipeQ.has('tessie'), calm: () => !!c.calmStart?.(), race: () => !!c.regatta?.on && !c.regatta.tessieRace, sun: () => { const s = c.sunNow; return [s.x, s.y, s.z]; },
        mode: () => c.modeNow(), reduced: () => reducedNow(),   // TK: her revenge is Sail's; no gloom under reduced motion
        // M3: the hour (the sunset breach), the storm's arc second and next strikes (the lightning neck), Cruise (its camera cut)
        hour: () => c.clock.hour, cruise: () => !!c.cruise?.on,
        storm: () => { const storm = c.storm; if (!storm?.running || !storm.frame?.ran) return null; const s = storm.frame.s; return { s, strikes: storm.strikesFrom(s, 6) }; } });
      // play as Tessie (owner, 2026-11-20; living/tessiePlayer.js): the swap, her keys, her camera, the hits; only
      // where feature('playTessie') is on (a desktop or a tablet at L0-L2: never a phone)
      // Her player is its own chunk (living/tessiePlay.js, engine/activities.js): made by the activity switch on her first pick, never
      // at boot; here only the recipe it is made by
      if (!c.feature('playTessie').on || !c.activities?.maker) return;
      const side = TESSIE_SIDE.get(t), { canvas, terrain, water, plugins } = c;
      c.activities.maker('tessie', (mod) => {
      side.play = mod.createTessiePlayer({ plugin: t, B, depthAt: (x, z) => -terrain.field.height(x, z),
        busy: () => plugins.get('busy'), tour: () => plugins.get('tour')?.sim ?? null, kayaks: () => plugins.get('kayaks')?.fleet ?? null, sups: () => plugins.get('kayaks')?.sup ?? null,
        traffic: () => [plugins.get('paddle')?.sim ?? null, plugins.get('power')?.sim ?? null, mooredTess(c)].filter(Boolean),   // + the moored fleet: 'still' hulls (never a target; she never swims through one near the surface)   // South Lake: the paddle-wheeler, the runabouts, the jet ski
        anchored: () => plugins.get('anchored') ?? null, chatter: () => c.flags?.chatter !== false,   // the RPG, phase 6: the boats at anchor as targets; the lookout's lines under ?chatter
        birthplaces: { moveTo: (id) => c.birthplaces?.moveTo(id) ?? Promise.resolve({ ok: false, why: 'unknown' }) },
        veil: (op, secs) => c.sea?.hooks?.veil?.(op, secs), canvas, mode: () => c.modeNow(), race: () => !!c.regatta?.on, knocked: () => !!c.kdGame && c.kdGame.state !== 'sailing',
        reduced: () => reducedNow(), light: () => ({ sunDeg: c.sunNow.elevDeg, stormDark: c.storm?.weather?.dark ?? 0 }),   // the outline aid under the water at night or in a storm
        services: () => c.m4.ui?.services ?? null, touch: () => c.feature('tessieTouch').on, headless: !!c.P.headless, rpg: c.flags?.tessierpg === true, cheat: c.flags?.tessiecheat === true, slowBreach: () => c.flags?.slowbreach !== false,   // the Tessie RPG (phase 1); phase 5: the Breach's slow clock (?slowbreach=0 off)
        waterAt: (x, z) => { const v = water.heightAt(x, z, { coarse: true }); return Number.isFinite(v) ? v : 0; }, floorAt: (x, z) => terrain.field.height(x, z), underOn: c.under,   // phase 2a: the eye under the water
        focal: () => 0.5 * (canvas.clientHeight || canvas.height) / Math.tan(0.5 * c.fovDeg * DEG),
        project: (x, y, z, out = null) => { const m = c.viewProj, w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (!(w > 1e-3)) return null; const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
          const o = out ?? [0, 0, 0]; o[0] = (cx * 0.5 + 0.5) * (canvas.clientWidth || canvas.width); o[1] = (0.5 - cy * 0.5) * (canvas.clientHeight || canvas.height); o[2] = w; return o; } });   // out: the caller's array (no allocation: the RPG's world marks)
      return playedTessie(side.play, t);   // the switch adds it to the played seam as 'tessie'
      });
    },
    audio: (t, c, audio) => t.setAudio(audio),   // her synthesised breath, water and splashes (living/tessie-sound.js)
    'sim.tessie': (t, c, dt) => t.step(dt, c.kView(), c.Q.level),
  },
  prime: { stage: 'tessie', paths: ['capture', 'filmui'], run: (t, c) => t.prime(c.kView()) },   // a capture only with ?tessie=
  stats: (t, c) => ({ tessie: t ? t.stats() : { off: c.tessieOn ? 'no boat' : 'the registry: feature(tessie) off' } }),   // off: the policy's reason
  // the director, the body and the renderer; the player (the swap, the controller, the hits; null on a phone); tessiePose (phase 2b,
  // tools/v2-perf.mjs's underwater poses, the evidence): you become her at a fixed spot (x, z, heading; else 150 m abeam of the boat),
  // her nose held at `nose` m and the look at `lookDeg` (+ down), swimming on (swim) or at a drift, `settle` s of frames stepped (a
  // capture's clock: deterministic); flee false leaves the Halcyon where she lies. → the eye's state after it
  // tessiePlay: her player once made (null before her first pick); tessiePlayLoad(): fetch and make it (the page tests, the evidence)
  hook: (t, c) => {
    const side = t ? TESSIE_SIDE.get(t) : null;
    const load = async () => { if (!side) return null; if (!side.play) await c.activities?.load?.('tessie'); return side.play ?? null; };
    return { tessie: t, tessiePlay: side?.play ?? null, tessiePlayLoad: load, tessiePose: async ({ x = null, z = null, heading = 0, nose = 0.75, lookDeg = 0, settle = 8, flee = true, swim = false, sprint = false, chase = false, yawDeg = null } = {}) => {
      const tp = await load();
      if (!tp) return { ok: false, why: 'no tessie' };
      if (!tp.active) { const r = tp.become('menu', x != null && z != null ? { x, z, heading: heading * DEG } : null); if (!r.ok) return r; }
      if (!flee && c.B.driven) c.B.drive(null);
      tp.pin({ nose, look: lookDeg * DEG, swim, sprint, chase, yaw: yawDeg == null ? null : yawDeg * DEG });
      const n = Math.round(settle / c.clock.dt);
      for (let i = 0; i < n; i++) await c.hook.renderOnce();
      return { ok: true, under: c.hook.under(), nose: +tp.ctl.state.nose.toFixed(2), eye: c.eye.map((v) => +v.toFixed(2)) };
    } };
  },
};
