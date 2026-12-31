import { describe, expect, it } from 'vitest';
import { isSled, type Discipline, type TrackDef } from '../trackSchema';
import { raceMs } from '../race/race';
import { TRACKS } from '../tracks/index';
import { botInput } from './bot';
import { DT, HZ, Sim } from './sim';

/** Time with the penalties, and how much of the way was ridden in a tuck. */
function run(def: TrackDef, discipline: Discipline, always: boolean) {
  const sim = new Sim(def, 1, undefined, { discipline }), r = sim.racers[0];
  let tuck = 0;
  while (!r.finishMs && sim.tick < 500 * HZ) {
    const i = botInput(sim, 0);
    sim.step([always ? { ...i, tuck: i.buttons ? 0 : 127, brake: 0 } : i]);
    tuck += sim.skiers[0].tuck;
  }
  return { ms: raceMs(r, sim.tick, DT), missed: r.missed, crashes: r.crashes, tuck: tuck / sim.tick };
}

const COURSES = TRACKS.flatMap((t) => t.disciplines.filter((d) => !isSled(d)).map((d) => [t.id, d, t] as const));

describe('nobody wins in a tuck all the way down', () => {
  it.each(COURSES)('%s %s', (_, d, def) => {
    const clean = run(def, d, false), tuck = run(def, d, true);
    expect(clean.missed + clean.crashes).toBe(0);
    expect(tuck.ms).toBeGreaterThan(clean.ms);
    // the giant slalom is ridden upright, only short parts allow a tuck
    if (d === 'riesenslalom') {
      expect(clean.tuck).toBeLessThan(0.5);
      expect(tuck.missed + tuck.crashes).toBeGreaterThan(0);
    }
  });
});
