// Tessie's outline aid (living/tessiePlayer.js): while the water hides her, a faint cream line of her own body, 25 % (no other mark).
//   darkWater(light)                    the water too dark to see her in from under it: then the aid stays on with the eye under
//   paintGhost(svg, spine, project, focal)   her outline on the overlay's mask from her spine (null spine: hidden)
// darkWater stands in for a contrast floor on her body: it reads the light (the sun this far below the horizon, the moon's light
// included, or a storm this dark), not her contrast on screen. By day under the water she is in plain view and the aid goes.
export const DARK_WATER = Object.freeze({ sunDeg: -4, stormDark: 0.5 });
export const darkWater = ({ sunDeg = 90, stormDark = 0 } = {}, K = DARK_WATER) => sunDeg < K.sunDeg || stormDark > K.stormDark;

// every third spine point projected to the screen; the line as wide as her body there (1.4 m at its middle points), a 1.5 px cream edge
export function paintGhost(gh, spine, project, focal) {
  let d = '', wsum = 0, nw = 0;
  const N = spine ? spine.length / 8 : 0;
  for (let i = 0; i < N; i += 3) {
    const p = project(spine[i * 8], spine[i * 8 + 1], spine[i * 8 + 2]); if (!p) continue;
    d += `${d ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    if (i > 6 && i < N - 12) { wsum += 1.4 * focal() / p[2]; nw++; }
  }
  gh.toggleAttribute('hidden', !d);
  if (!d) return;
  const w = Math.max(4, Math.min(60, wsum / Math.max(1, nw))), o = gh.querySelector('.o'), i = gh.querySelector('.i');
  o.setAttribute('d', d); i.setAttribute('d', d); o.setAttribute('stroke-width', w.toFixed(1)); i.setAttribute('stroke-width', Math.max(1, w - 3).toFixed(1));
}
