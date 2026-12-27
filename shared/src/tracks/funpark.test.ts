import { describe, expect, it } from 'vitest';
import { Sim } from '../sim/sim';
import { makeInput, BTN, type SkierInput } from '../skier/input';
import { EV, speedOf, type SkierState } from '../skier/skier';
import { TRICK_POINTS } from '../skier/tricks';
import { validateTrack } from '../track/validate';
import { trackById, venueById } from './index';
import { funpark, parkMedal, parkOrder } from './funpark';

type Pilot = (sk: SkierState, sim: Sim) => SkierInput;
const steer = (sk: SkierState, sim: Sim, d: number) => {
  const p = sim.track.pointAt(sk.s + 15, d);
  const want = Math.atan2(-(p.x - sk.pos.x), -(p.z - sk.pos.z)), diff = Math.atan2(Math.sin(want - sk.heading), Math.cos(want - sk.heading));
  return Math.max(-1, Math.min(1, -diff * 3));
};
/** Down one lane; `air` says what to do in the air, with the ticks since the take-off. */
const pilot = (lane: number, air: (ticks: number) => SkierInput = () => makeInput(0), tuck = 0): Pilot => (sk, sim) =>
  sk.trick!.rail >= 0 ? makeInput(0) : sk.grounded ? makeInput(steer(sk, sim, lane), tuck, 0, speedOf(sk) < 4 ? BTN.push : 0) : air(sk.airTicks);

function run(fly: Pilot, help = false) {
  const sim = new Sim(funpark, 1, undefined, { help: [help] });
  const sk = sim.skiers[0], log: string[] = [];
  let rails = 0;
  while (!sim.done && sim.tick < 60 * 180) {
    sim.step([fly(sk, sim)]);
    if (sk.events & EV.trick) log.push(`${sk.trick!.last!.name}:${sk.trick!.last!.points}`);
    if (sk.events & EV.rail) rails++;
  }
  return { sim, log, rails, k: sk.trick!, r: sim.racers[0], ms: sim.racers[0].finishMs };
}

describe('fun park', () => {
  it('is a valid piste of its own, outside of the cup and the lists of times', () => {
    expect(validateTrack(funpark)).toEqual([]);
    expect(trackById('funpark')).toBeUndefined();
    expect(venueById('funpark')).toBe(funpark);
  });

  it.each([-12, 0, 12])('lane %i: straight down over all kickers and rails without a fall, in a tuck, too', (lane) => {
    for (const tuck of [0, 1]) {
      const x = run(pilot(lane, undefined, tuck));
      expect(x.r.crashes).toBe(0);
      expect(x.ms).toBeGreaterThan(0);
      expect(x.rails).toBe(3);
      expect(x.log.filter((l) => l.startsWith('Sprung')).length).toBe(4);
      expect(x.log.filter((l) => l.startsWith('Grind')).length).toBe(3);
    }
  });

  it('spins, flips and grabs are named and counted; repeating them gives less', () => {
    // half a second to the right, then let go: it settles
    const spin = run(pilot(12, (n) => makeInput(n < 40 ? 1 : 0)));
    expect(spin.r.crashes).toBe(0);
    const spins = spin.log.filter((l) => /^(Switch )?\d+:/.test(l));
    expect(spins.length).toBeGreaterThanOrEqual(3);
    const flip = run(pilot(12, (n) => makeInput(0, 0, n < 45 ? 1 : 0, n < 40 ? BTN.push : 0)));
    const flips = flip.log.filter((l) => l.startsWith('Backflip Grab')).map((l) => Number(l.split(':')[1]));
    expect(flips.length).toBeGreaterThanOrEqual(3);
    expect(flips[1]).toBeLessThan(flips[0]);
    expect(flip.k.score).toBeGreaterThan(run(pilot(12)).k.score);
    expect(flip.k.best!.points).toBe(Math.max(...flips));
  });

  it('who comes down in the middle of a flip falls and gets nothing; the help catches him, without points', () => {
    const upsideDown = (sk: SkierState, sim: Sim) => pilot(0, (n) => makeInput(0, 0, 0, n < 200 ? BTN.flipB : 0))(sk, sim);
    const x = run(upsideDown);
    expect(x.r.crashes).toBeGreaterThan(0);
    const y = run(upsideDown, true);
    expect(y.r.crashes).toBe(0);
    expect(y.ms).toBeGreaterThan(0);
  });

  it('a tuck held over the lip does not flip', () => {
    const x = run(pilot(0, () => makeInput(0, 1), 1));
    expect(x.log.some((l) => /flip/i.test(l))).toBe(false);
    expect(x.r.crashes).toBe(0);
  });

  it('a slide across the rail gives twice the points per metre', () => {
    const base = pilot(0);
    const x = run((sk, sim) => {
      const rail = sim.track.rails[sk.trick!.rail];
      return rail && rail.end - sk.s > 5 ? makeInput(1) : base(sk, sim);
    });
    expect(x.r.crashes).toBe(0);
    expect(x.log.some((l) => l.startsWith('Slide'))).toBe(true);
    expect(TRICK_POINTS.slide).toBe(2 * TRICK_POINTS.rail);
  });

  it('is deterministic and repeats from its inputs', () => {
    const fly = pilot(12, (n) => makeInput(n < 30 ? -1 : 0, 0, 0, n < 30 ? BTN.flipF : 0));
    const a = run(fly), b = run(fly);
    expect(a.sim.hash()).toBe(b.sim.hash());
    expect(a.k.score).toBe(b.k.score);
  });

  it('nothing counts any more behind the finish line', () => {
    const sim = new Sim(funpark, 1);
    const jump = () => {
      sim.place(0, sim.course.finishS - 25);
      sim.skiers[0].vel = { x: 0, y: -4, z: -14 };
      let tricks = 0;
      // hops at once and holds the ski
      for (let n = 0; n < 60; n++) {
        sim.step([makeInput(0, 0, 0, n ? BTN.push : 0)]);
        if (sim.skiers[0].events & EV.trick) tricks++;
      }
      return tricks;
    };
    expect(jump()).toBe(1);
    sim.racers[0].finishMs = 1;
    expect(jump()).toBe(0);
    expect(sim.skiers[0].trick!.score).toBe(0);
  });

  it('most points first, whoever is not in the finish comes last', () => {
    expect(parkOrder([{ points: 100, dnf: false }, { points: 900, dnf: true }, { points: 500, dnf: false }, { points: 500, dnf: false }])).toEqual([2, 3, 0, 1]);
  });

  it('medals by points, with help bronze at most', () => {
    expect([0, 1500, 3500, 6500].map((p) => parkMedal(p))).toEqual([null, 1, 2, 3]);
    expect(parkMedal(99999, true)).toBe(1);
  });
});
