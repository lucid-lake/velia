// The film pilot (tools/film/pilot.mjs) flown on the real model (sim/glider/glide.js) through the real key ramp
// (sim/gliderInput.js), as the page flies it: keys held → the ramp → the flight, one 1/60 s frame at a time, over the lake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPilot, feather, pitchFor, glideDegOf, PILOT, PILOT_KEYS } from '../../tools/film/pilot.mjs';
import { cardSteps, frameSize } from '../../tools/film/glider-shot.mjs';
import { createKeyRamp, keyAxis, KEY_FEEL } from '../sim/gliderInput.js';
import * as GLIDE from '../sim/glider/glide.js';
import { flareStrength } from '../sim/glider/landing.js';

const DT = 1 / 60, DEG = Math.PI / 180;
// a flight over still water (the lake's surface at y 0; groundM: flat land that high): the pilot's keys every frame, the state it
// reads back. lift(x, z): the air's climb there (m/s); the vario is the total-energy one, lagged 1 s as the dial's
function fly(plan, { y = 40, heading = 90, speedMs = 17, s = 10, gates = null, x = 0, z = 0, groundM = 0, lift = () => 0 } = {}) {
  const c = GLIDE.createCraft('hang', { p: { x, y, z }, heading: heading * DEG, speedMs, w: { x: 0, y: 0, z: 0 } });
  const P = createPilot(plan, { gates, craft: 'hang' }), ramp = createKeyRamp(), ctl = { roll: 0, pitch: 0, brake: 0 };
  const ground = () => groundM, out = [];
  const game = { next: 0 };
  let vario = 0, state = 'aloft', againAt = null;
  for (let i = 0; i < s * 60; i++) {
    const agl = c.p.y - c.polar.footM - groundM;
    const st = { t: i * DT, dt: DT, x: c.p.x, y: c.p.y, z: c.p.z, heading: ((c.heading / DEG) + 360) % 360, bank: c.bank / DEG, pitch: Math.asin(c.v.y / GLIDE.airspeed(c)) / DEG,
      V: GLIDE.airspeed(c), climb: c.v.y + c.w.y, vario, agl, state, view: 'chase', next: game.next };
    const k = P.step(st);
    if (k.done) break;
    // the game's Try again: R after a crash puts the craft back aloft, 40 m up
    if (k.tap.includes(PILOT_KEYS.again) && state === 'crash') { againAt = st.t; state = 'aloft'; c.ground = false; c.p.y = groundM + 40 + c.polar.footM; c.v.x = 17; c.v.y = 0; c.v.z = 0; c.contact.hFeet = 40; }
    ramp.step(DT, new Set(k.hold), ctl);
    if (state === 'aloft') {
      const low = c.contact.hFeet < PILOT.flareM, e0 = GLIDE.energy(c);   // the page's hands: S held low is the flare
      GLIDE.stepFrame(c, { pitch: low && ctl.pitch < 0 ? 0 : ctl.pitch, roll: ctl.roll, brake: ctl.brake, flare: flareStrength(c.contact.hFeet, ctl.pitch <= -0.5 ? -1 : 0) },
        { wx: 0, wy: lift(c.p.x, c.p.z), wz: 0, dw: 0, dg: 0, gw: 0, gx: 0, gz: 0 }, ground, DT);
      vario += (GLIDE.teVario(e0, c, DT) + c.w.y - vario) * (1 - Math.exp(-DT));
      // the landing's word for the touch: fast down or fast over the surface is a crash
      if (c.contact.touched) { state = c.contact.hit > 3 || c.contact.groundSpeed > 15 ? 'crash' : groundM > 0 ? 'ground' : 'water'; out.push({ touch: { vDown: c.contact.hit, ground: c.contact.groundSpeed, x: c.p.x, z: c.p.z, t: st.t } }); }
    }
    // a ring course's crossing: the plane through the gate across its heading, within its radius
    if (gates && game.next < gates.length) {
      const g = gates[game.next], ux = Math.sin(g.heading * DEG), uz = -Math.cos(g.heading * DEG);
      const d0 = (st.x - g.at[0]) * ux + (st.z - g.at[2]) * uz, d1 = (c.p.x - g.at[0]) * ux + (c.p.z - g.at[2]) * uz;
      if (d0 < 0 && d1 >= 0) {
        const f = d0 / (d0 - d1), cx = st.x + (c.p.x - st.x) * f, cy = st.y + (c.p.y - st.y) * f, cz = st.z + (c.p.z - st.z) * f;
        const off = Math.hypot((cx - g.at[0]) * uz - (cz - g.at[2]) * ux, cy - g.at[1]);
        out.push({ gate: game.next, off });
        if (off <= g.r) game.next++;
      }
    }
    out.push({ ...st, keys: k.hold, beat: k.beat });
  }
  return { log: out.filter((r) => r.beat !== undefined), gatesLog: out.filter((r) => r.gate != null), touch: out.find((r) => r.touch)?.touch ?? null, againAt, c, next: game.next };
}

test('the thumbs: the key whose preview comes nearest the command', () => {
  const R = KEY_FEEL.hang.roll, at = (x, h, dir = Math.sign(x)) => Object.assign(keyAxis(), { x, h, dir });
  assert.equal(feather(keyAxis(), 1, DT, R), 1);
  assert.equal(feather(keyAxis(), -0.5, DT, R), -1);
  assert.equal(feather(at(0.5, 1), 0.5, DT, R), 1, 'a moderate bank held: the key stays down');
  assert.equal(feather(at(-0.3, 1), 0.2, DT, R), 1, 'off a negative command, the other key');
  assert.equal(feather(at(0.5, 1), 0.4, DT, R), 0, 'let go to ease off');
  assert.ok(Math.abs(pitchFor(-glideDegOf('hang'), 'hang')) < 1e-12, 'the hands-off glide');
  assert.equal(pitchFor(-GLIDE.GLIDE.hang.diveDeg, 'hang'), 1);
  assert.equal(pitchFor(GLIDE.GLIDE.hang.zoomDeg, 'hang'), -1);
});

test('a carve: rolls to the bank asked, holds it within 4° through the turn with only A or D, rolls out level', () => {
  const { log } = fly([{ do: 'carve', side: 'right', bankDeg: 45, turnDeg: 120, agl: 40 }, { do: 'glide', s: 1, agl: 40 }], { s: 8 });
  const reach = log.findIndex((r) => Math.abs(r.bank - 45) < 3);
  assert.ok(reach > 0 && reach * DT < 3.5, `the bank reached (past the keys' moderate bank: held on) in ${(reach * DT).toFixed(2)} s`);
  const held = log.filter((r) => r.beat === '0 carve').slice(reach + 6, reach + 50);
  assert.ok(held.length > 30 && held.every((r) => Math.abs(r.bank - 45) < 4), `held: ${held.map((r) => r.bank.toFixed(1)).join(' ')}`);
  assert.ok(log.some((r) => r.keys.includes(PILOT_KEYS.right)) && log.every((r) => r.keys.every((k) => Object.values(PILOT_KEYS).includes(k))), 'only the player\'s keys');
  const end = log.at(-1);
  assert.ok(Math.abs(end.bank) < 3, `level at the end: ${end.bank.toFixed(1)}°`);
  const turned = ((end.heading - 90) + 360) % 360;
  assert.ok(turned > 100 && turned < 150, `turned ${turned.toFixed(0)}°`);
});

test('a skim: down from 40 m, then the feet held 3 to 8 m over the water, never touching, never the flare, faster than the hands-off glide', () => {
  const { log, c } = fly([{ do: 'dive', toAgl: 12, pullDeg: 4, pullS: 0.4 }, { do: 'skim', agl: 5, s: 6 }], { s: 10 });
  const skim = log.filter((r) => r.beat === '1 skim');
  const settled = skim.slice(90);
  const lo = Math.min(...settled.map((r) => r.agl)), hi = Math.max(...settled.map((r) => r.agl));
  assert.ok(settled.length > 200 && lo > 3 && hi < 7, `held ${lo.toFixed(2)} to ${hi.toFixed(2)} m (5 ± 2)`);
  assert.ok(!c.contact.touched && skim.every((r) => r.state === 'aloft'));
  const trim = GLIDE.trimMs('hang', 0);
  assert.ok(settled[0].V > trim, `the dive's speed carried into the skim: ${settled[0].V.toFixed(1)} m/s, the glide's ${trim.toFixed(1)}`);
});

test('a dive and a pull-up: W down to the height asked, then S climbs out of it', () => {
  const { log } = fly([{ do: 'dive', toAgl: 15, pullDeg: 20, pullS: 1.5 }], { y: 80, s: 8 });
  const low = Math.min(...log.map((r) => r.agl));
  assert.ok(low > 8 && low < 18, `the lowest ${low.toFixed(1)} m`);
  const last = log.at(-1);
  assert.ok(last.climb > 2, `climbing at the end: ${last.climb.toFixed(1)} m/s`);
  assert.ok(log.some((r) => r.keys.includes(PILOT_KEYS.down)) && log.some((r) => r.keys.includes(PILOT_KEYS.up)));
});

test('gates: threads three rings in order, through each inside its radius', () => {
  // three 15 m rings over the water, a dogleg down the hang glider's glide (about 1 in 12)
  const gates = [{ at: [300, 60, 0], r: 15, heading: 90 }, { at: [550, 38, 150], r: 15, heading: 120 }, { at: [750, 16, 380], r: 15, heading: 150 }];
  const { gatesLog, next } = fly([{ do: 'gates', count: 'all' }], { y: 85, s: 60, gates });
  assert.equal(next, 3, `through ${next} of 3: ${JSON.stringify(gatesLog)}`);
  assert.ok(gatesLog.every((g) => g.off <= 15), 'never a miss');
});

test('views: C pressed one at a time until the game shows the view asked, each press waited out', () => {
  const P = createPilot([{ do: 'glide', s: 5, view: 'side' }]);
  const views = ['chase', 'eye', 'tip', 'side'];
  let v = 0, taps = 0, at = -1;
  for (let i = 0; i < 300; i++) {
    const k = P.step({ t: i * DT, dt: DT, x: 0, y: 50, z: 0, heading: 0, bank: 0, pitch: -4, V: 17, climb: -1, vario: 0, agl: 50, state: 'aloft', view: views[v] });
    if (k.tap.includes(PILOT_KEYS.view)) { taps++; at = i; }
    if (at >= 0 && i === at + 20) v = (v + 1) % views.length;   // the dip: the view changes a third of a second on
  }
  assert.equal(views[v], 'side');
  assert.equal(taps, 3);
});

test('a wingover: pulled up, rolled past 45° over the top, the nose through the horizon, out level near the way it came', () => {
  const { log } = fly([{ do: 'glide', s: 0.5 }, { do: 'wingover', side: 'right' }, { do: 'glide', s: 1, gammaDeg: 0 }], { y: 80, speedMs: 30, s: 12 });
  const w = log.filter((r) => r.beat === '1 wingover'), end = log.at(-1);
  assert.ok(Math.max(...w.map((r) => r.pitch)) > 10 && Math.min(...w.map((r) => r.pitch)) < -15, 'the path up, then down through the horizon');
  assert.ok(Math.max(...w.map((r) => r.bank)) > 45, 'steep at the top');
  const top = w.reduce((a, r) => (r.y > a.y ? r : a)), turnedAtTop = ((top.heading - 90) + 360) % 360;
  assert.ok(turnedAtTop > 60 && turnedAtTop < 130, `the top of it about half way round (${turnedAtTop.toFixed(0)}°)`);
  const turned = ((end.heading - 90) + 360) % 360;
  assert.ok(turned > 160 && turned < 225 && Math.abs(end.bank) < 4, `out level, ${turned.toFixed(0)}° round`);
});

test('a thermal: flown straight until the vario reads lift, then circled in it, climbing', () => {
  // a column of 3 m/s, 140 m wide at half strength, 250 m ahead
  const lift = (x, z) => 3 * Math.exp(-(((x - 250) ** 2 + z ** 2) / (140 * 140)));
  const { log } = fly([{ do: 'thermal', s: 40, bankDeg: 35, liftMs: 0.5 }], { y: 150, s: 40, lift });
  const turnAt = log.findIndex((r) => Math.abs(r.bank) > 20);
  assert.ok(turnAt > 0 && log[turnAt].vario > 0.4, `the turn begun in lift (the vario ${log[turnAt]?.vario.toFixed(2)} m/s)`);
  assert.ok(log.slice(0, turnAt - 30).every((r) => Math.abs(r.bank) < 5), 'straight until then');
  const circ = log.slice(turnAt);
  assert.ok(circ.every((r) => Math.hypot(r.x - 250, r.z) < 200), 'the circles stay in the column');
  assert.ok(log.at(-1).y > log[turnAt].y + 20, `climbed ${(log.at(-1).y - log[turnAt].y).toFixed(0)} m in it`);
});

test('a landing: down the glide line to the point, the descent tool low, then S alone, the flare: a soft touch near it', () => {
  const { touch, log } = fly([{ do: 'land', at: [420, 0] }], { y: 62, groundM: 20, s: 60 });
  assert.ok(touch, 'touched down');
  assert.ok(Math.hypot(touch.x - 420, touch.z) < 40, `${Math.hypot(touch.x - 420, touch.z).toFixed(0)} m from the point`);
  assert.ok(touch.vDown < 2 && touch.ground < 12, `soft: ${touch.vDown.toFixed(2)} m/s down, ${touch.ground.toFixed(1)} m/s over the ground`);
  assert.ok(log.some((r) => r.keys.includes(PILOT_KEYS.brake) && !r.keys.includes(PILOT_KEYS.up)) && log.some((r) => r.agl < 1 && !r.keys.includes(PILOT_KEYS.brake) && r.keys.includes(PILOT_KEYS.up)), 'Space, then S alone to the ground');
});

test('a crash on purpose: W into the water, then R once after the wait', () => {
  const { touch, againAt, log } = fly([{ do: 'crash', afterS: 1.2 }, { do: 'glide', s: 1 }], { y: 40, s: 12 });
  assert.ok(touch && touch.vDown > 3, `flown in at ${touch?.vDown.toFixed(1)} m/s down`);
  assert.ok(againAt != null && Math.abs(againAt - touch.t - 1.2) < 0.1, `R ${(againAt - touch.t).toFixed(2)} s after it`);
  assert.equal(log.filter((r) => r.beat === '1 glide').length > 30, true, 'flying again');
});

test('the ramp and the card: W held until the lip; the card\'s picks handed to the mouse once, hands off while it is busy', () => {
  const P = createPilot([{ do: 'run' }, { do: 'card', craft: 'sailplane', course: 'narrows' }, { do: 'wait', until: 'run', s: 30 }, { do: 'glide', s: 1 }]);
  const at = (t, o) => P.step({ t, dt: DT, x: 0, y: 50, z: 0, heading: 0, bank: 0, pitch: -4, V: 17, climb: -1, vario: 0, agl: 50, state: 'aloft', view: 'chase', ...o });
  assert.deepEqual(at(0, { state: 'stand' }).hold, [PILOT_KEYS.down]);
  assert.deepEqual(at(0.5, { state: 'run' }).hold, [PILOT_KEYS.down]);
  const k = at(1, {});
  assert.deepEqual([k.card?.craft, k.card?.course, k.hold.length], ['sailplane', 'narrows', 0]);
  assert.equal(at(1.1, { busy: true }).card, null, 'once');
  assert.equal(at(2, { busy: true }).beat, '1 card');
  assert.equal(at(3, { busy: false, x: undefined, state: 'launch', course: null }).beat, '2 wait', 'the Launch\'s veil waited out');
  assert.equal(at(4, { course: 'countdown' }).beat, '2 wait');
  assert.equal(at(5, { course: 'run' }).beat, '3 glide');
  const steps = cardSteps({ craft: 'sailplane', course: 'narrows' });
  assert.deepEqual(steps.map((e) => e.key ?? e.click), ['Escape', '#lk-load .lk-ledger [data-vb=glider]', '#lk-load .lk-craft[data-craft=sailplane]',
    '#lk-load .lk-ledger [data-cs="narrows"]', '#lk-load .lk-links .lk-go']);
  assert.ok(steps.every((e) => e.s > 0));
});

test('a desktop player\'s frame: the page drawn at its dpr, the clip at the take\'s size', () => {
  const shot = { size: [1920, 1080], page: [1536, 864], dpr: 2 };
  assert.deepEqual(frameSize(shot), { size: [1920, 1080], scale: 2, page: [1536, 864] });
  assert.ok(Math.abs(frameSize(shot, 720).scale - 1280 / 1536) < 1e-12, 'a probe: 720 px high');
});
