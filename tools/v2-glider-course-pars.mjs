// The glider courses' medal lines (v2/sim/flightCourses.js pars): the scripted pilot (v2/sim/glider/coursePilot.js) flies every
// course with every craft it allows, in the course's own air (v2/sim/glider/courseAir.js) over the real ground, and its result is
// the course's par for that craft (a ring run's time in s to 0.01, a score in points). The game's medals are shares of it
// (v2/sim/flightCourses.js MEDAL_SHARES).
//   node tools/v2-glider-course-pars.mjs            write v2/sim/flightCoursePars.json
//   node tools/v2-glider-course-pars.mjs --check    exit 1 if the committed file differs from a fresh flight
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightAt } from '../src/sim/terrain.js';
import { createCover } from '../v2/sim/glider/cover.js';
import { COURSES } from '../v2/sim/flightCourses.js';
import { flyCourse, stillWorld } from '../v2/sim/glider/coursePilot.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = resolve(ROOT, 'v2/sim/flightCoursePars.json');

// every course's flights: { [course]: { [craft]: { result, s, crashes } } }, null where the pilot did not finish
export function flyAll() {
  const W = stillWorld({ height: heightAt, cover: createCover(JSON.parse(readFileSync(resolve(ROOT, 'v2/sim/glider/cover.json'), 'utf8'))) });
  const out = {};
  for (const c of COURSES) {
    out[c.id] = {};
    for (const craft of c.crafts) {
      const r = flyCourse(c, craft, { height: heightAt, surfaceAt: W.surfaceAt, nearAt: W.nearAt, landing: W.landing() });
      out[c.id][craft] = r.view.state === 'end' && r.view.ended === 'finish' && r.result > 0 ? { result: r.result, s: +r.s.toFixed(2), crashes: r.crashes } : null;
    }
  }
  return out;
}
export const parsOf = (flights) => Object.fromEntries(Object.entries(flights).map(([id, rows]) => [id, Object.fromEntries(Object.entries(rows).filter(([, r]) => r).map(([k, r]) => [k, r.result]))]));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flights = flyAll(), text = `${JSON.stringify(parsOf(flights), null, 2)}\n`;
  for (const [id, rows] of Object.entries(flights)) for (const [craft, r] of Object.entries(rows)) console.log(`${id} ${craft}: ${r ? `${r.result} (${r.s} s, ${r.crashes} crashes)` : 'not finished'}`);
  if (process.argv.includes('--check')) {
    const same = readFileSync(OUT, 'utf8') === text;
    console.log(same ? 'flightCoursePars.json is current' : 'flightCoursePars.json differs from a fresh flight');
    process.exit(same ? 0 : 1);
  }
  writeFileSync(OUT, text);
  console.log(`wrote ${OUT}`);
}
