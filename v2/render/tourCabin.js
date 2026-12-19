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
  return t;
}
