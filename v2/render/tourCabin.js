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
    const z = helm ? -3.41 : 2.065;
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

export function cabinPose(person, index, time, scale) {
  const t = person.targets, helm = index === 0;
  const phase = time * (helm ? .81 : .55) + index * 2.2;
  const glance = Math.max(0, Math.sin(phase) - .42);
  const lean = (helm ? .16 : .41) + .023 * Math.cos(phase * 1.7);
  if (!helm) t.hip[1] = .62 + .9 * scale;
  t.up[1] = Math.cos(lean);
  t.up[2] = -Math.sin(lean);
  t.headYaw = (index === 2 ? -1 : 1) * glance * (helm ? .45 : .86);
  t.headPitch = helm ? -.04 : -.48 + glance * .43;
  // Notice the kayaks, draw a companion's attention to the water, then
  // return to the glass. Leave the skipper's grips and everybody's feet set.
  const ease = u => (u=Math.max(0,Math.min(1,u)),u*u*(3-2*u));
  const beat = (time + 8.38) % 12.8 - (index === 2 ? .55 : 0);
  const look = ease((beat-3.3)/.88)*(1-ease((beat-5.45)/1.08));
  const reach = index===1 ? ease((beat-3.86)/.71)*(1-ease((beat-5.23)/.83)) : 0;
  if (helm) {
    t.headYaw -= look*.41;
    t.headPitch += .06*Math.sin(phase*1.4);
  } else {
    const turn = look*(index===1 ? -.81 : -.59);
    t.across[0]=Math.cos(turn);
    t.across[2]=Math.sin(turn);
    t.up[0]=Math.sin(turn)*.19;
    t.up[1]=Math.cos(lean-.24*look);
    t.up[2]=-Math.sin(lean-.24*look)*Math.cos(turn);
    t.headYaw-=.61*look;
    t.headPitch+=.37*look;
    t.hands[0][0]=t.hip[0]-.19-.41*reach;
    t.hands[0][1]=1.58+.33*reach;
    t.hands[0][2]=1.68+.085*reach;
  }
  return t;
}
