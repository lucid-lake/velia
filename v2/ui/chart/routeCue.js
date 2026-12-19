// One cue for a leg. The depth is on the shortcut, never on the plotted detour.
export function routeCue(leg, shoalM) {
  if (!leg) return '';
  if (!leg.ok) return 'No safe route';
  if (leg.bend) {
    const { dir, depth } = leg.bend;
    if (depth > 0 && depth < shoalM) return `Pass ${dir} of shallows`;
    if (depth != null && depth <= 0) return `Pass ${dir} of land`;
    return `Follow the ${dir} bend`;
  }
  if (leg.gate) return '5 mph gate';
  if (leg.minutes != null && leg.tacks > 0) return 'Tack upwind';
  return '';
}
