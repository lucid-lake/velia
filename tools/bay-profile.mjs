// Regenerate the Emerald Bay section in the README with node tools/bay-profile.mjs.
// Use the same decoded grids as the terrain tests. Heights are relative to the lake.
import { writeFileSync } from 'node:fs';
import { heightAt, LANDMARKS } from '../v2/tests/helpers/ground.mjs';

const { x: ruin, z } = LANDMARKS.ruin;
const X = x => (x + 710) * 2 / 3;
const Y = h => 210 - h * 2;
const point = x => [X(x), Y(heightAt(x, z))].map(n => +n.toFixed(1)).join(',');
const section = Array.from({ length: 901 }, (_, i) => point(2 * i - 710)).join(' ');
const depth = x => Math.round(-heightAt(x, z));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="430" viewBox="0 0 1200 430" role="img" aria-labelledby="title desc">
  <title id="title">Emerald Bay through the Tea House, west to east</title>
  <desc id="desc">Velia's terrain sampled every two metres.
    The bed is ${depth(-250)} m deep west of Fannette Island and ${depth(450)} m deep to the east at the marked points.
    Vertical exaggeration is three times.</desc>
  <defs>
    <linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="#0e2138"/><stop offset="1" stop-color="#265167"/>
    </linearGradient>
    <linearGradient id="lake" x2="0" y2="1">
      <stop stop-color="#1398a4"/><stop offset="1" stop-color="#10436a"/>
    </linearGradient>
    <pattern id="lines" width="9" height="9" patternUnits="userSpaceOnUse">
      <path stroke="#82b3c6" opacity=".14" d="M-1 1L1 -1M0 9L9 0M8 10L10 8"/>
    </pattern>
    <path id="rock" d="M${section} V440 H0 Z"/>
  </defs>
  <path fill="url(#sky)" d="M0 0H1200V210H0Z"/>
  <path fill="url(#lake)" d="M0 210H1200V340H0Z"/>
  <path stroke="#beffff" opacity=".25" stroke-dasharray="4 6" d="M0 250H1200M0 290H1200M0 330H1200"/>
  <path stroke="#75f7de" stroke-width="3" d="M0 210H1200"/>
  <use href="#rock" fill="#09192c"/>
  <use href="#rock" fill="url(#lines)" stroke="#f3ce86" stroke-width="3" stroke-linejoin="round"/>
  <g font-family="Helvetica,Arial,sans-serif" fill="#edfafa">
    <text x="40" y="54" font-size="24" letter-spacing="4" fill="#9ce9df">EMERALD BAY</text>
    <text x="1160" y="54" font-size="23" text-anchor="end" letter-spacing="3">WEST → EAST</text>
    <text x="${X(ruin)}" y="105" font-family="Georgia,serif" font-size="41" text-anchor="middle">Fannette Island</text>
    <path stroke="#ffda87" stroke-width="2" d="M${X(ruin)} 119V${Y(heightAt(ruin,z))}"/>
    <g fill="#ffda87" stroke="#14253c" stroke-width="2">
${[ruin, -250, 450].map(x => `      <circle cx="${X(x)}" cy="${Y(heightAt(x,z)).toFixed(1)}" r="6"/>`).join('\n')}
    </g>
    <g font-size="30" text-anchor="middle">
      <text x="${X(-250)}" y="300">−${depth(-250)} m</text>
      <text x="${X(450)}" y="310">−${depth(450)} m</text>
    </g>
    <text x="990" y="193" font-size="26" text-anchor="end">Lake level</text>
    <g font-size="24" fill="#c7dce8">
      <path stroke="#c7dce8" stroke-width="2" d="M40 382V394M40 388H240M240 382V394"/>
      <text x="258" y="396">300 m</text>
      <text x="1160" y="396" text-anchor="end">Vertical scale ×3</text>
    </g>
  </g>
</svg>
`;
writeFileSync(new URL('../docs/tahoe/emerald-bay.svg', import.meta.url), svg);
