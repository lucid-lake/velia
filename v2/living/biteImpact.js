// The boat has accepted the strike. Place both effects at the jaw. A rising
// strike touches the underside and has no rail grip.
export function biteImpact(controller, boat, event, clock, mult, wave, contact) {
  const grip = controller.grip(boat, event, clock);
  const [x, , z] = grip ? controller.state.bite.aim : event.at ?? [event.x, event.y, event.z];
  if (grip) {
    contact.grip = grip;
    const amp = Math.min(0.65, 0.22 + grip.relativeMs * 0.04);
    wave('bite', 'churn', x, z, { r: 0.75, amp, grow: 1.1 }, 0.8);
  }
  return { hit: true, boat: boat.kind, x, z, where: grip?.where ?? event.where, mult };
}
