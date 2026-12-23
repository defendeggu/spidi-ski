import { expect, it } from 'vitest';
import { RACE } from './race/race';
import { BOT_LEVELS, botInput, opponentInput, type BotLevel } from './sim/bot';
import { Sim } from './sim/sim';
import type { Discipline, TrackDef } from './trackSchema';

/** race of one player against computer opponents, as the game runs it */
export function race(def: TrackDef, discipline: Discipline, levels: readonly BotLevel[]) {
  const sim = new Sim(def, levels.length + 1, undefined, { discipline, countdownMs: RACE.countdownMs, timeLimit: true });
  while (!sim.done) sim.step([botInput(sim, 0), ...levels.map((l, k) => opponentInput(sim, k + 1, l, 3))]);
  return sim;
}

/** The opponents on some pistes. One test file per group, vitest runs the files side by side. */
export function testOpponents(tracks: readonly TrackDef[]) {
  it.each(tracks.flatMap((t) => t.disciplines.map((d) => [t.id, d, t] as const)))('%s %s: every level reaches the finish, stronger ones are faster', (_, discipline, def) => {
    const best = BOT_LEVELS.map((level) => {
      const own = race(def, discipline, [level, level, level]).racers.slice(1);
      expect(own.every((r) => r.finishMs > 0)).toBe(true);
      // they bump into each other or hook a gate now and then, but do not litter the piste
      expect(own.reduce((n, r) => n + r.crashes, 0)).toBeLessThanOrEqual(3);
      // the one without a mishap shows how fast the level is
      return Math.min(...own.map((r) => r.finishMs));
    });
    expect(best[0]).toBeGreaterThan(best[1]);
    expect(best[1]).toBeGreaterThan(best[2]);
  });
}
