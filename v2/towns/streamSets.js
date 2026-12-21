import { setsFor as buildingSets } from './buildings.js';
import { shoreSetsFor } from './format.js';

// The two shores share a set cache. Phones still load piers without
// buildings and hold the starting half until an explicit move.
export function createTownStream({ buildings, towns, night }) {
  const asked = new Set();
  function load(x, z) {
    const shore = shoreSetsFor(x, z);
    const blocks = buildings ? buildingSets(x, z) : [];
    for (const id of [...shore, ...blocks]) asked.add(id);
    const piers = towns.loadSets(shore);
    if (!buildings) return piers;
    const walls = buildings.load(blocks);
    if (blocks.includes('south') && !asked.has('lights-south')) {
      asked.add('lights-south');
      night.addLights(new URL('../assets/night/lights-south.bin', import.meta.url));
    }
    return Promise.all([walls, piers]);
  }
  function approach(state) {
    if (!state || !Number.isFinite(state.x)) return;
    const { x, z } = state;
    if (shoreSetsFor(x, z).some(id => !asked.has(id)) ||
        (buildings && buildingSets(x, z).some(id => !asked.has(id)))) load(x, z);
  }
  return { load, approach };
}
