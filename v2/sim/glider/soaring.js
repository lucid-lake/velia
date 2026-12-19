// A sailplane arrives above the ridge with room to turn. The low, slow
// canopy pass used by the foot launches is a poor fit for a wide turn.
import { THERMALS } from '../thermals.js';
import { steadyGlide } from './polars.js';
import { rho } from './flight.js';
import { RIDGE, clearOf, climbOf } from './ridgeLine.js';

export function soaringRelease({ pose, polar, ridge, col, side, height, viewShare, launch }) {
  if (!ridge || pose.thermalId == null) return pose;
  const T = launch.tow, top = THERMALS.ceilM - THERMALS.ceilFadeM;
  const centre = col(T.upM);
  // Sample the local ridgeline around the working column, including the
  // uphill side. Leave the room to climb before the lift fades at cloud base.
  let crest = 0;
  for (let i = 0; i < launch.bearings; i++) {
    const a = i * 2 * Math.PI / launch.bearings;
    for (let r = 0; r <= 2000; r += 125) {
      crest = Math.max(crest, height(centre.x + r * Math.sin(a), centre.z - r * Math.cos(a)));
    }
  }
  const y = Math.min(top, Math.max(T.upM, crest + T.reserveM));
  const core = col(y), speedMs = steadyGlide(polar, polar.clTrim, rho(y)).speedMs;
  // Both pilot and column travel with the air. Aim in that moving frame.
  const routes = [];
  for (let i = 0; i < launch.bearings; i++) {
    const heading = i * 2 * Math.PI / launch.bearings;
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    const x = core.x - fx * speedMs * T.leadS + side * fz * launch.circleM;
    const z = core.z - fz * speedMs * T.leadS - side * fx * launch.circleM;
    const clearance = y - Math.max(height(x, z), ridge.crownsAt(x, z));
    if (clearance < T.reserveM) continue;
    // Keep a shoulder of the ridge in sight and an open exit down the shore.
    const left = viewShare(x, z, y, heading - Math.PI / 6);
    const right = viewShare(x, z, y, heading + Math.PI / 6);
    const score = Math.abs(left - right) + 0.5 * viewShare(x, z, y, heading);
    routes.push({ at: { p: { x, y, z }, heading, speedMs }, score });
  }
  routes.sort((a, b) => b.score - a.score);
  for (const { at } of routes.slice(0, RIDGE.weak)) {
    const straight = ridge.fly(polar, at, RIDGE.handsS);
    if (clearOf(straight) < launch.clearM || !straight.some(p => p.t <= RIDGE.lookS && p.dCore <= RIDGE.edgeM)) continue;
    const turn = ridge.fly(polar, at, RIDGE.handsS, true);
    if (clearOf(turn) < launch.clearM || climbOf(turn) < RIDGE.climbM) continue;
    return { ...pose, at, ridge: true, eagle: { ...col(y + launch.eagleUpM), y: y + launch.eagleUpM } };
  }
  // Even a weak evening column can have a high crest behind it.
  if (y <= pose.at.p.y) return pose;
  return { ...pose, at: { ...pose.at, p: { ...pose.at.p, y }, speedMs }, eagle: { ...col(y + launch.eagleUpM), y: y + launch.eagleUpM } };
}
