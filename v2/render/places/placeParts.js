// A start's own place parts, each its own chunk, fetched only where it shows and drawn after the landmarks load: Fannette
// Island's tea house (a desktop's; the landmarks' pipeline in place of v1's ruin), the Rubicon Point light (its level only),
// and the scanned granite boulders of a level that opts in (render/granite.js: Sand Harbor). main.js keeps one row for all of them.
import { createGranite, graniteFor } from '../granite.js';

export function createPlaceParts({ levelKey, teaOn, landmarks, hook, errors, makeGranite }) {
  const lightOn = levelKey === 'tahoe-west';
  // the granite's pipeline and files only when this start's level has a site
  const graniteSite = graniteFor(levelKey);
  const granite = graniteSite ? makeGranite(createGranite) : null;
  let loading = null;
  const load = () => (teaOn || lightOn || granite ? (loading ??= Promise.all([
    teaOn ? import('../teaHouse.js').then(({ teaHouseParts }) => teaHouseParts({ seed: 1 }).parts) : [],
    lightOn ? import('../lighthouse.js').then(({ lighthouseFor, lighthouseParts }) => (lighthouseFor(levelKey) ? lighthouseParts().parts : [])) : [],
  ]).then(([tea, light]) => {
    const st = landmarks.addParts([...tea, ...light], { hide: teaOn ? 'ruin' : null });
    if (tea.length) hook.teaHouse = st;
    if (light.length) hook.lighthouse = { parts: light.length, triangles: light.reduce((n, p) => n + p.idx.length / 3, 0) };
  }).then(() => granite?.load(graniteSite)).then(() => { if (granite) hook.granite = granite.stats;
  }).catch((e) => { errors.push(`teaHouse: ${e?.message ?? e}`); })) : Promise.resolve());
  return { granite, load };
}
