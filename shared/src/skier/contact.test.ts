import { describe, expect, it } from 'vitest';
import { replayOf, replaySim } from '../leaderboard';
import { opponentInput } from '../sim/bot';
import { HZ, Sim } from '../sim/sim';
import { unpackInput } from './input';
import { straightSlope } from '../testTracks';
import { TRACKS } from '../tracks/index';
import { parseHits } from './contact';
import { EV } from './skier';
import { makeInput, NO_INPUT } from './input';

/** Two skiers on a straight slope, side by side, riding towards each other at `closing` m/s in total. */
function meet(closing: number, help: boolean[] = []) {
  const sim = new Sim(straightSlope(15, 1500), 2, undefined, { lanes: [-0.7, 0.7], help });
  const v = 18, across = closing / 2;
  sim.skiers.forEach((sk, i) => {
    const side = i ? -1 : 1;
    sk.vel = { x: side * across, y: -v * Math.tan((15 * Math.PI) / 180), z: -v };
    sk.heading = Math.atan2(-side * across, v);
  });
  const events = [0, 0];
  for (let k = 0; k < HZ; k++) {
    sim.step([NO_INPUT, NO_INPUT]);
    sim.skiers.forEach((s, i) => (events[i] |= s.events));
  }
  return { sim, events };
}

describe('contacts between skiers', () => {
  it('a light touch: both bounce off to their side, nobody falls', () => {
    const { sim, events } = meet(2);
    expect(events.every((e) => e & EV.bump)).toBe(true);
    expect(events.some((e) => e & EV.crash)).toBe(false);
    expect(sim.skiers[0].d).toBeLessThan(-0.7);
    expect(sim.skiers[1].d).toBeGreaterThan(0.7);
    // the same for both
    expect(sim.skiers[0].d).toBeCloseTo(-sim.skiers[1].d, 2);
  });

  it('a hard one: both fall', () => {
    const { sim, events } = meet(9);
    expect(events.every((e) => e & EV.bump && e & EV.crash)).toBe(true);
    expect(sim.racers.map((r) => r.crashes)).toEqual([1, 1]);
  });

  it('with help there is no fall, the other one falls', () => {
    const { events } = meet(9, [true, false]);
    expect(events[0] & EV.crash).toBe(0);
    expect(events[1] & EV.crash).toBeTruthy();
  });

  it('running into somebody from behind pushes him on; far too fast both fall', () => {
    const rear = (faster: number) => {
      const sim = new Sim(straightSlope(15, 1500), 2, undefined, { lanes: [0, 0] });
      sim.place(1, 8);
      sim.skiers.forEach((sk, i) => (sk.vel = { x: 0, y: 0, z: -(14 + (i ? 0 : faster)) }));
      let ev = 0;
      const before = sim.skiers[1].vel.z;
      for (let k = 0; k < 2 * HZ && !ev; k++) {
        sim.step([NO_INPUT, NO_INPUT]);
        ev = sim.skiers[1].events & EV.bump ? sim.skiers[0].events & sim.skiers[1].events : 0;
      }
      return { ev, pushed: before - sim.skiers[1].vel.z };
    };
    const soft = rear(4), hard = rear(12);
    expect(soft.ev & EV.bump).toBeTruthy();
    expect(soft.ev & EV.crash).toBe(0);
    expect(soft.pushed).toBeGreaterThan(0.5);
    expect(hard.ev & EV.crash).toBeTruthy();
  });

  it('nobody can be hit on the ground, just after a fall, in the air above or after the finish', () => {
    const near = (change: (sim: Sim) => void) => {
      const sim = new Sim(straightSlope(15, 1500), 2, undefined, { lanes: [-0.2, 0.2] });
      change(sim);
      sim.step([NO_INPUT, NO_INPUT]);
      return sim.hits[0].length;
    };
    expect(near(() => {})).toBe(1);
    expect(near((s) => (s.skiers[1].crashTicks = 30))).toBe(0);
    expect(near((s) => (s.skiers[1].graceTicks = 30))).toBe(0);
    expect(near((s) => (s.racers[1].finishMs = 5))).toBe(0);
    expect(near((s) => Object.assign(s.skiers[1], { grounded: false, pos: { ...s.skiers[1].pos, y: s.skiers[1].pos.y + 3 } }))).toBe(0);
  });

  it('after a fall both ride on and get away from each other', () => {
    const { sim } = meet(9);
    for (let k = 0; k < 8 * HZ; k++) sim.step([makeInput(0, 0.5), makeInput(0, 0.5)]);
    expect(sim.skiers.every((s) => s.crashTicks === 0)).toBe(true);
    expect(sim.racers.map((r) => r.crashes)).toEqual([1, 1]);
  });

  it('a ride with bumps replays alone to the same finish time', () => {
    const def = TRACKS[0];
    const sim = new Sim(def, 4, undefined, { discipline: 'abfahrt' });
    while (!sim.done && sim.tick < 200 * HZ) sim.step(sim.skiers.map((_, i) => opponentInput(sim, i, 'stark', 3)));
    const i = sim.hits.findIndex((h) => h.length > 0);
    expect(i).toBeGreaterThanOrEqual(0);
    sim.skiers.forEach((_, k) => {
      const lane = (k - 1.5) * 4, run = JSON.parse(JSON.stringify(replayOf(sim, k, lane)));
      const alone = replaySim(def.id, 'abfahrt', lane, parseHits(run.hits));
      for (const p of sim.logs[k].slice(0, sim.racers[k].endTicks)) alone.step([unpackInput(p)]);
      expect(alone.racers[0].finishMs).toBe(sim.racers[k].finishMs);
    });
  });

  it('refuses broken hits of a stored replay', () => {
    expect(parseHits('x')).toEqual([]);
    expect(parseHits([[1, 2, 3, 4, 5, 6, 0], [1, 2], [1, 2, 3, 4, 5, 'a', 0], null])).toEqual([[1, 2, 3, 4, 5, 6, 0]]);
  });
});
