// the harbour pilot home in node on the real pier file (v2/tests/dock-slim.test.mjs, slow/sail-home.slow.mjs): from `from` with no input
// (or a steer once inputAt(P) is true), the docked rule and the tie-up as main.js runs them. shelter: the wind from the one field with the
// marina's shelter (v2/sim/shelter.js), the home pilot's wind line judged at her berth as on the page; heightAt: the real bed (the
// south level: helpers/ground.mjs ground('full', 'south')) in place of a flat 7 m; the result counts groundings and the least depth
import { readFileSync } from 'node:fs';
import { freeBerths, createDockRule, rateDocking, DOCKED } from '../../sim/berthMark.js';
import { createTackle, hullOutline } from '../../../src/sim/boat/tackle.js';
import { createBoatSim, waterFor } from '../../sim/boat.js';
import { createSeamanship, piersOf } from '../../sim/seamanship.js';
import { steadyWind } from '../../../src/sim/boat.js';
import { createSailHome } from '../../sim/sailHome.js';
import { WindField } from '../../../src/sim/wind.js';
import { marinaShelter } from '../../sim/shelter.js';

const H = JSON.parse(readFileSync(new URL('../../assets/towns/harbour.json', import.meta.url), 'utf8'));
const PIERS = piersOf(JSON.parse(readFileSync(new URL('../../assets/towns/piers.json', import.meta.url), 'utf8')));
const BERTHS = freeBerths(H, { occupied: [5, 7, 13, 15] });
const OUTLINE = hullOutline(15);

// a steady lake wind on the one field (no gusts, no wander, no terrain) with the marina's shelter
export const shelteredWind = (windFrom, windMs) => { const f = new WindField({ seed: 1, base: { dirDeg: windFrom, speedMs: windMs }, gust: { strength: 0 }, shift: { deg: 0 } }); f.shelter = marinaShelter({}); return f; };

export function homeRun({ windFrom = 200, windMs = 4, from = { x: 12800, z: -855, headingDeg: 163, speed: 2.4 }, until = (P) => !P.running && P.state !== 'idle', maxS = 420, inputAt = null, S = undefined, shelter = false, heightAt = null } = {}) {
  const wind = shelter ? shelteredWind(windFrom, windMs) : { sample: (x, z, t) => steadyWind(windMs, windFrom)(x, z, t) };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: heightAt ?? (() => -7), wind, start: from });
  const said = [];
  const depthAt = heightAt ? (x, z) => -heightAt(x, z) : () => 7;
  const sea = createSeamanship({ B, depthAt, piers: PIERS, say: (id) => said.push(id), timeScale: 1 });
  B.sea = sea;
  const rule = createDockRule({ berths: BERTHS, outline: OUTLINE }), TK = createTackle({ piers: PIERS });
  const P = createSailHome({ B, sea, say: (id) => said.push(id), S, ...(shelter ? { windMsAt: (x, z) => wind.sample(x, z, B.t).speed } : {}) });
  for (let i = 0; i < 180; i++) B.step(1 / 60, { steer: 0, pull: 0 });
  const started = P.start();
  let t = 0, docked = null, minGap = Infinity, maxV = 0, steered = false, grounded = 0, minDepth = Infinity;
  for (let i = 0; i < maxS * 60; i++) {
    const steer = inputAt && !steered && inputAt(P) ? (steered = true, 1) : 0;
    P.tick(1 / 60); B.step(1 / 60, { steer, pull: 0 }); t += 1 / 60;
    for (const c of sea.tackle.drainContacts()) { rule.contact(c.v); if (P.running) maxV = Math.max(maxV, c.v); }
    const a = rule.update(B.state, 1 / 60, { tk: sea.tackle, free: sea.tackle.mode === 'free', stillS: P.running ? DOCKED.pilotStillS : DOCKED.stillS });
    if (a && sea.tackle.tieUp(B.state).ok) { sea.engine.stop(); docked = { t, berth: a, rating: rateDocking(rule.speeds) }; }
    if (P.running && P.state !== 'stop') minGap = Math.min(minGap, TK.hullGap(B.state));
    if (P.running) { minDepth = Math.min(minDepth, depthAt(B.state.x, B.state.z)); if (B.ground && B.ground.state.mode !== 'afloat') grounded++; }
    P.tick(0);
    if (docked || until(P)) break;
  }
  return { B, sea, P, said, started, t, docked, minGap, maxV, steered, grounded, minDepth };
}

