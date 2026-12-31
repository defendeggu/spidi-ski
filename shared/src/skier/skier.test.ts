import { describe, expect, it } from 'vitest';
import { DT, Sim } from '../sim/sim';
import { straightSlope } from '../testTracks';
import { BTN, makeInput, type SkierInput } from './input';
import { EV, speedOf } from './skier';
import { KMH } from './tuning';

/** Runs a sim for `sec` seconds with a fixed or computed input; returns the sim. */
function ride(sim: Sim, sec: number, inp: SkierInput | ((tick: number) => SkierInput)) {
  for (let k = 0; k < sec / DT; k++) sim.step([typeof inp === 'function' ? inp(k) : inp]);
  return sim;
}
const kmh = (sim: Sim) => speedOf(sim.skiers[0]) / KMH;

describe('speed (concept 3.3)', () => {
  it('reaches about 103 km/h upright and 150 km/h in a tuck on the reference slope (25°)', () => {
    expect(kmh(ride(new Sim(straightSlope(25)), 50, makeInput(0)))).toBeCloseTo(103, -1);
    const tuck = kmh(ride(new Sim(straightSlope(25)), 60, makeInput(0, 1)));
    expect(tuck).toBeGreaterThan(138);
    expect(tuck).toBeLessThan(155);
  });

  it('the tuck is faster than upright, the snowplough stops on a gentle slope', () => {
    const up = kmh(ride(new Sim(straightSlope(12, 800)), 12, makeInput(0)));
    const tuck = kmh(ride(new Sim(straightSlope(12, 800)), 12, makeInput(0, 1)));
    expect(tuck).toBeGreaterThan(up + 3);
    const sim = ride(new Sim(straightSlope(10, 800)), 6, makeInput(0));
    expect(kmh(sim)).toBeGreaterThan(20);
    ride(sim, 6, makeInput(0, 0, 1));
    expect(kmh(sim)).toBeLessThan(3);
  });

  it('pushing with the poles gets going on the flat, only up to a low speed', () => {
    const still = ride(new Sim(straightSlope(1, 800)), 4, makeInput(0));
    expect(kmh(still)).toBeLessThan(3);
    let pushes = 0;
    const sim = new Sim(straightSlope(1, 800));
    ride(sim, 4, () => {
      return makeInput(0, 0, 0, BTN.push);
    });
    for (let k = 0; k < 60; k++) {
      sim.step([makeInput(0, 0, 0, BTN.push)]);
      if (sim.skiers[0].events & EV.push) pushes++;
    }
    expect(pushes).toBeGreaterThan(0);
    expect(kmh(sim)).toBeGreaterThan(8);
    expect(kmh(sim)).toBeLessThan(sim.tuning.pushMaxSpeed + 1);
  });

  it('nobody pushes with the poles in a tuck, standing up it works again', () => {
    const sim = new Sim(straightSlope(1, 800)), pushes = (tuck: number) => {
      let n = 0;
      ride(sim, 0.5, makeInput(0, tuck));
      for (let k = 0; k < 90; k++) {
        sim.step([makeInput(0, tuck, 0, BTN.push)]);
        if (sim.skiers[0].events & EV.push) n++;
      }
      return n;
    };
    expect(pushes(1)).toBe(0);
    expect(pushes(0)).toBeGreaterThan(1);
  });

  it('glides on over a flat piece: 5° still give more than 50 km/h in a tuck', () => {
    expect(kmh(ride(new Sim(straightSlope(5)), 60, makeInput(0, 1)))).toBeGreaterThan(50);
  });
});

describe('edges: carving and skidding (concept 3.2)', () => {
  /** gets up to speed straight, then steers with `steer` for 1.5 s */
  function turn(steer: number) {
    const sim = ride(new Sim(straightSlope(20, 2000, 80)), 8, makeInput(0));
    const v0 = kmh(sim);
    const h0 = sim.skiers[0].heading;
    let slip = 0;
    ride(sim, 1.5, () => {
      const inp = makeInput(steer);
      slip = Math.max(slip, sim.skiers[0].slip);
      return inp;
    });
    return { v0, v1: kmh(sim), turned: Math.abs(sim.skiers[0].heading - h0), slip };
  }

  it('steering right turns right (heading decreases)', () => {
    const sim = ride(new Sim(straightSlope(20)), 3, makeInput(0));
    const h0 = sim.skiers[0].heading;
    ride(sim, 0.5, makeInput(1));
    expect(sim.skiers[0].heading).toBeLessThan(h0 - 0.2);
    expect(sim.skiers[0].d).toBeGreaterThan(0);
  });

  it('a gentle turn carves without skidding, a hard turn at speed skids and costs speed', () => {
    const soft = turn(0.25);
    const hard = turn(1);
    expect(soft.slip).toBeLessThan(0.05);
    expect(hard.slip).toBeGreaterThan(0.1);
    expect(hard.turned).toBeGreaterThan(soft.turned);
    // across the slope gravity pulls less anyway, but skidding loses clearly more
    expect(hard.v1 - hard.v0).toBeLessThan(soft.v1 - soft.v0);
  });

  it('turns slower at high speed and in a tuck', () => {
    const slow = new Sim(straightSlope(20));
    const h0 = slow.skiers[0].heading;
    slow.step([makeInput(1)]);
    const fast = ride(new Sim(straightSlope(25)), 25, makeInput(0, 1));
    const h1 = fast.skiers[0].heading;
    fast.step([makeInput(1, 1)]);
    expect(Math.abs(fast.skiers[0].heading - h1)).toBeLessThan(Math.abs(slow.skiers[0].heading - h0) * 0.5);
  });
});

describe('piste boundaries', () => {
  it('the safety nets keep the skier on the piste side and cost speed', () => {
    const sim = ride(new Sim(straightSlope(20, 2000)), 6, makeInput(0));
    let nets = 0;
    const aim = sim.skiers[0].heading - 0.6;
    ride(sim, 8, () => {
      const sk = sim.skiers[0];
      expect(Math.abs(sk.d)).toBeLessThanOrEqual(sim.track.netOffset(sk.s) + 1e-6);
      if (sk.events & EV.net) nets++;
      // hold a line 35° to the right of the fall line, straight into the net
      return makeInput(Math.max(-1, Math.min(1, (sk.heading - aim) * 4)));
    });
    expect(nets).toBeGreaterThan(0);
    expect(kmh(sim)).toBeLessThan(40);
  });

  it('nobody gets stuck at a net: the skis turn along it and the skier slides on', () => {
    const sim = ride(new Sim(straightSlope(13, 2000)), 3, makeInput(0));
    // hold a line 50° to the left into the net, then only tuck (the skis keep pointing at the net)
    const aim = sim.skiers[0].heading + 0.9;
    ride(sim, 5, () => makeInput(Math.max(-1, Math.min(1, (sim.skiers[0].heading - aim) * 4))));
    expect(sim.skiers[0].d).toBeLessThan(-sim.track.netOffset(sim.skiers[0].s) + 0.5);
    ride(sim, 6, makeInput(0, 1));
    // in the deep snow beside the net it stays slow, but it keeps sliding
    expect(kmh(sim)).toBeGreaterThan(5);
    expect(Math.abs(sim.skiers[0].heading - aim)).toBeGreaterThan(0.6);
  });

  it('deep snow beside the piste slows the skier down', () => {
    const on = new Sim(straightSlope(15, 1500, 20));
    const off = new Sim(straightSlope(15, 1500, 20));
    // put the second skier between the piste edge and the net
    off.place(0, 6, 13);
    ride(on, 10, makeInput(0));
    ride(off, 10, makeInput(0));
    expect(off.skiers[0].onPiste).toBe(false);
    expect(kmh(off)).toBeLessThan(kmh(on) - 10);
  });
});

describe('air', () => {
  it('takes off where the slope breaks away steeply and lands again', () => {
    const def = { ...straightSlope(10), spline: [[0, 600, 0], [0, 560, -200], [0, 548, -260], [0, 520, -270], [0, 400, -420], [0, 300, -540]] as [number, number, number][] };
    const sim = new Sim(def);
    let took = 0, landed = 0;
    sim.place(0, 150);
    ride(sim, 25, () => {
      const ev = sim.skiers[0].events;
      if (ev & EV.takeoff) took++;
      if (ev & EV.land) landed++;
      return makeInput(0, 1);
    });
    expect(took).toBeGreaterThan(0);
    expect(landed).toBeGreaterThan(0);
    expect(sim.skiers[0].grounded).toBe(true);
  });
});
