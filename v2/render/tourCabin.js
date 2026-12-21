// Three near passengers use the same articulated bodies and grip as the
// runabout. All targets are in pontoon metres, before heave and roll.
import { pickLook } from '../../src/sim/props/paddler/look.js';

const people = [
  ['male', '#28384D', '#F3F1E7', '#222A3F'],
  ['male', '#DCA72F', '#384A5E', '#E6DFC9'],
  ['female', '#168289', '#CBDDDD', '#274361'],
];

export function cabinPoses() {
  return people.map(([sex, pfd, top, hatColour], i) => {
    const helm = i === 0;
    const x = [1.18, -0.38, 0.34][i];
    const z = helm ? -3.41 : i === 2 ? 2.43 : 2.065;
    const pair = fn => [-1, 1].map(fn);
    const look = { ...pickLook(674 + i, { sex, pfd, hatColour }), top };
    const targets = {
      hip: [x, helm ? 1.39 : 1.52, z], up: [0, 1, 0], across: [1, 0, 0],
      hands: pair(sign => helm ? [x + sign * .16, 1.91, -4.01] : [x + sign * .19, 1.58, 1.68]),
      openHands: [!helm, !helm],
      palm: helm ? undefined : [[0, -1, 0], [0, -1, 0]],
      elbowPole: pair(sign => [sign * .7, -.7, .3]),
      feet: pair(sign => [x + sign * .135, sex === 'female' ? .674 : .691, helm ? z - .39 : z + sign * .065]),
      kneePole: pair(sign => [sign * .18, helm ? .8 : .1, -1]),
      headLevel: helm ? .84 : .22, footTurn: .12, armReach: 1,
    };
    return { look, targets };
  });
}

const ease = u => (u=Math.max(0, Math.min(1, u)), u*u*(3-2*u));
const action = (t, a, b, c, d) => ease((t-a)/(b-a)) * (1-ease((t-c)/(d-c)));

export function cabinPose(person, index, time, scale) {
  const t = person.targets, helm = index === 0, near = index === 1;
  const phase = time * (helm ? .81 : .55) + index * 2.2;
  const nod = Math.sin(phase*2.4), glance = Math.sin(phase*1.45);
  const beat = (((time + 7.53) % 15.7) + 15.7) % 15.7;
  const scan = action(beat, 4.46,5.38,6.09,7.41);
  if (helm) {
    // Look across the bow, then lead the shoulders back on course.
    const twist = .093*glance - .19*scan;
    const lean = .18 + .046*nod - .09*scan;
    t.across[0] = Math.cos(twist);
    t.across[2] = Math.sin(twist);
    t.up[1] = Math.cos(lean);
    t.up[2] = -Math.sin(lean);
    t.headYaw = .23*glance - .64*action(beat,4.22,4.98,5.98,7.12);
    t.headPitch = -.06 + .085*nod + .1*scan;
    return t;
  }
  // Stagger the two observers along the well. One greets a passing boat
  // while the other looks up from the glass, then bends over it again.
  const a = near ? beat : beat-.46;
  const eyes = action(a,4.72,5.29,6.65,7.54);
  const rise = action(a,4.97,5.95,6.82,7.91);
  const dip = action(a,2.6,3.8,4.34,5.32) + action(a,9,9.86,10.43,11.6);
  const signal = near ? action(a,5.98,6.43,6.94,7.44) : 0;
  const reply = action(a,10.48,11.23,12.02,12.91);
  const lean = (near ? .39 : .51) + .24*dip - .27*rise - .19*reply + .05*nod;
  const turn = (near ? -.83 : -.52)*rise + (near ? .43 : -.48)*reply + .09*glance;
  const x = near ? -.38 : .34;
  t.hip[0] = x - .051*rise;
  t.hip[1] = .62 + .9*scale - .039*dip;
  t.across[0] = Math.cos(turn);
  t.across[2] = Math.sin(turn);
  t.up[0] = -.14*rise + .047*glance;
  t.up[1] = Math.cos(lean);
  t.up[2] = -Math.sin(lean)*Math.cos(turn);
  t.headYaw = -.6*eyes + (near ? .51 : -.51)*reply + .12*glance;
  t.headPitch = -.43 + .42*eyes + .34*reply + .07*nod;
  // Keep the upper arm low. The elbow folds first, with the greeting
  // confined to the forearm. The other hand keeps contact with the rail.
  const hand = t.hands[0];
  if (near) {
    const sweep = Math.sin((a-6.35)*11);
    hand[0] = x - .19 - .29*signal;
    hand[1] = 1.58 + (.68 + .026*sweep)*signal;
    hand[2] = 1.68 + (.32 + .126*sweep)*signal;
    t.palm[0][0] = -signal;
    t.palm[0][1] = signal-1;
  } else {
    // The companion is a step behind the rail, holding the vest.
    hand[0] = x-.14;
    hand[1] = 1.78 + .14*rise;
    hand[2] = 2.04 + .12*rise - .08*dip;
    t.hands[1][0] = x+.27;
    t.hands[1][1] = 1.43+.12*dip;
    t.hands[1][2] = 2.32-.08*rise;
  }
  return t;
}
