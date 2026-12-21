// Targets in hull metres, immediately before the near figure solves for its
// limbs. The wheel, handheld equipment, feet and seat stay in the hull frame.
// Use boat time, not frame count or camera distance, so LOD changes are free.
const ease = x => (x = Math.max(0,Math.min(1,x)), x*x*(3-2*x));
const bound = x => Math.min(.16, Math.max(-.16,x));
export function ridePosture(p, ride, speed, time, seed, seat) {
  const helm = seat < 0, loaded = ease(Math.abs(speed)/5);
  // A glance to either beam, a hold, then back to the course. Eyes lead
  // shoulders. The aft seat with both hands raised keeps sight of its work.
  const working = !helm && p.hands[0][1] - p.hip[1] > .33;
  const clock = (time * (.91 + seed*.17) + 7*seed + 2.47*seat);
  const cycle = Math.sin(clock);
  const side = Math.sign(cycle);
  const glance = side * ease((Math.abs(cycle)-.53)/.31);
  const lag = Math.sin(clock-.29);
  const follow = Math.sign(lag) * ease((Math.abs(lag)-.52)/.38);
  const brace = bound(ride.pitch ?? 0)*loaded;
  // A starboard-up roll tilts their heads to port. Lean back into it.
  const lean = .63*bound(ride.roll ?? 0) + follow*(working ? .017 : helm ? .028 : .071);
  const twist = follow*(working ? .042 : helm ? .083 : .21);
  const reach = .6*brace + Math.abs(follow)*(working ? .048 : helm ? .027 : .062);
  const x = p.across[0], z = p.across[2];
  p.up[0] += x*lean + z*reach;
  p.up[2] += z*lean - x*reach;
  p.across[0] = x*Math.cos(twist) - z*Math.sin(twist);
  p.across[2] = z*Math.cos(twist) + x*Math.sin(twist);
  p.headYaw = (helm ? 0 : p.headYaw) + (working ? 0 : (helm ? .43 : .63)*glance) - twist;
  p.headPitch = (helm ? -.03 : p.headPitch) - brace + .04*Math.sin(clock*1.61);
  // A passenger sights over the bow and shades their eyes. The second
  // rider follows a moment later. Neither driver nor camera grip is free.
  if (p.freeSeat && !helm && !working) {
    const phase = ((time + seed * 3) % 13 + 13) % 13 - seat * .71;
    const cue = (a,b,c,d) => ease((phase-a)/(b-a))*(1-ease((phase-c)/(d-c)));
    const see = cue(3.48,4.12,5.48,6.31);
    const bend = cue(3.78,4.45,5.4,6.7);
    p.up[2] -= .24*bend;
    p.up[0] -= .12*bend;
    p.headYaw += (-.49-p.headYaw)*see;
    p.headPitch += .14*see;
    const move = cue(4.12,4.86,5.65,6.39);
    if (seat === 0) {
      const h = p.hands[0], along = Math.sin(Math.PI*move);
      h[0] -= .126*move+.1*along;
      h[1] += .531*move;
      h[2] -= .092*move+.138*along;
      p.openHands = [true,false];
    } else {
      p.hands[1][1] += .22*move;
      p.hands[1][0] -= .16*move;
    }
  }
  return p;
}
