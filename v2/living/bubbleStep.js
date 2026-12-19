// The played creature drives her own bubbles. Propeller trails matter only
// while following her or when the camera is close to the water.
export function stepBubbles(dt, eye, player, plug, under, emitter, pool) {
  const sources = player.bubbles(dt);
  const input = { dt, eye, ...sources };
  if (under.depth > -2 || sources) {
    const props = [];
    const fleet = plug('busy');
    if (fleet?.active) for (const boat of fleet.liveBoats) {
      if (!boat.motoring) continue;
      const { x, z, heading, u } = boat.phys.state;
      if (u > 0.5) props.push({ x, z, heading, back: 4 });
    }
    const tour = plug('tour')?.sim;
    const g = tour?.active ? tour.boat : null;
    if (g && Number.isFinite(g.x) && g.v > 0.3) props.push({ x: g.x, z: g.z, heading: g.heading, back: 6 });
    input.props = props;
  }
  emitter.step(input);
  pool.step(dt, () => under.h - 0.05);
}
