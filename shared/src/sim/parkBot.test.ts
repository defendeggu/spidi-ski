import { describe, expect, it } from 'vitest';
import { createSkier } from '../skier/skier';
import { createTricks } from '../skier/tricks';
import { funpark } from '../tracks/funpark';
import { BOT_LEVELS, type BotLevel } from './bot';
import { PARK_SKILLS, parkInput, parkRows, planTrick, trickTime } from './parkBot';
import { Sim } from './sim';

/** a player of the middle level against three opponents, as the game runs it */
function contest(level: BotLevel, seed: number) {
  const sim = new Sim(funpark, 4, undefined, { countdownMs: 3000, timeLimit: true, bots: 3 });
  while (!sim.done) sim.step(sim.skiers.map((_, i) => parkInput(sim, i, i ? level : 'mittel', seed)));
  return sim;
}
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

describe('opponents in the fun park (concept M21)', () => {
  it('finds the rows of the park with three lanes each', () => {
    const rows = parkRows(new Sim(funpark).track);
    expect(rows.map((r) => r.rails)).toEqual([false, true, false, true, false, true, false]);
    expect(rows.every((r) => r.lanes.join() === '-12,0,12')).toBe(true);
  });

  it('all reach the finish, seldom fall, and stronger ones get more points', () => {
    const points = BOT_LEVELS.map((level) => {
      const sims = [1, 2, 3].map((seed) => contest(level, seed));
      const bots = sims.flatMap((sim) => sim.racers.slice(1).map((r, k) => ({ r, points: sim.skiers[k + 1].trick!.score })));
      expect(bots.every(({ r }) => r.finishMs > 0)).toBe(true);
      expect(mean(bots.map(({ r }) => r.crashes))).toBeLessThan(1);
      return mean(bots.map((b) => b.points));
    });
    expect(points[0]).toBeGreaterThan(900);
    expect(points[1]).toBeGreaterThan(points[0] * 1.4);
    expect(points[2]).toBeGreaterThan(points[1] * 1.3);
  });

  it('plans only what fits into the flight, and something else after a repetition', () => {
    const sim = new Sim(funpark), sk = createSkier(sim.track, 100, 0), { tricks } = PARK_SKILLS.stark;
    const plan = (air: number) => planTrick(sk, PARK_SKILLS.stark, air, sim.tuning, () => 0);
    expect(plan(0.3)).toMatchObject({ halves: 0, flips: 0, grab: false });
    for (const air of [0.9, 1.3, 1.8]) expect(trickTime(plan(air), sim.tuning)).toBeLessThanOrEqual(air);
    const first = plan(1.8);
    expect(tricks).toContain(first);
    const name = [first.flips ? 'Backflip' : '', first.halves ? String(first.halves * 180) : '', first.grab ? 'Grab' : ''].filter(Boolean).join(' ');
    sk.trick = { ...createTricks(), done: { [name]: 2 } };
    expect(plan(1.8)).not.toBe(first);
  });

  it('is repeatable', () => {
    expect(contest('stark', 7).hash()).toBe(contest('stark', 7).hash());
  });
});
