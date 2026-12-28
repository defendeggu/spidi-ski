import { describe, expect, it } from 'vitest';
import { botInput } from '../sim/bot';
import { Sim } from '../sim/sim';
import { TRACKS } from '../tracks/index';
import { makeInput } from './input';
import { DEFAULT_TUNING } from './tuning';

/** Rides down in long swings across the piste, over all the bumps the racing line avoids; lengths of the flights in ticks. */
function flights(id: string, liftGap = DEFAULT_TUNING.liftGap) {
  const sim = new Sim(TRACKS.find((t) => t.id === id)!, 1, { ...DEFAULT_TUNING, liftGap });
  const out: number[] = [];
  for (let i = 0, air = 0; i < 60 * 200 && !sim.done; i++) {
    const bot = botInput(sim, 0);
    sim.step([makeInput(Math.max(-1, Math.min(1, bot.steer / 127 + 0.47 * Math.sin(i / 25))), 1, 0, bot.buttons)]);
    if (!sim.skiers[0].grounded) air++;
    else if (air) {
      out.push(air);
      air = 0;
    }
  }
  return out;
}

describe('bumpy ground', () => {
  it.each(TRACKS.map((t) => t.id))('%s: the legs swallow small waves, nobody flickers between riding and flying', (id) => {
    expect(flights(id).filter((n) => n <= 10).length).toBeLessThanOrEqual(1);
  });

  it('real jumps stay, and without the rule the skier flickers', () => {
    expect(flights('streif').filter((n) => n >= 20).length).toBeGreaterThanOrEqual(5);
    expect(flights('streif', -99).filter((n) => n <= 10).length).toBeGreaterThan(30);
  });
});
