import { HZ, Sim } from '../sim/sim';
import { botInput } from '../sim/bot';
import type { Discipline, TrackDef } from '../trackSchema';

/** 1 bronze, 2 silver, 3 gold */
export type Medal = 1 | 2 | 3;
export const MEDAL_NAMES: Record<Medal, string> = { 1: 'Bronze', 2: 'Silber', 3: 'Gold' };

/** Medal times as a multiple of the bot's time: gold needs a clean, fast run. */
const FACTOR: Record<Medal, number> = { 3: 1.01, 2: 1.1, 1: 1.3 };

const cache = new Map<string, Record<Medal, number>>();

/** Times to beat (ms). Taken from the bot, so they always fit the piste and the physics. */
export function medalTimes(def: TrackDef, discipline: Discipline): Record<Medal, number> {
  const key = `${def.id}:${discipline}`;
  let t = cache.get(key);
  if (!t) {
    const sim = new Sim(def, 1, undefined, { discipline });
    while (!sim.racers[0].finishMs && sim.tick < 600 * HZ) sim.step([botInput(sim, 0)]);
    // rounded to full tenths, as shown
    const at = (m: Medal) => Math.round((sim.racers[0].finishMs * FACTOR[m]) / 100) * 100;
    t = { 1: at(1), 2: at(2), 3: at(3) };
    cache.set(key, t);
  }
  return t;
}

/** Medal of a run, null for none. With the children's help bronze at most, it takes away the falls. */
export function medalFor(def: TrackDef, discipline: Discipline, ms: number, help = false): Medal | null {
  if (!(ms > 0)) return null;
  const t = medalTimes(def, discipline);
  if (ms > t[1]) return null;
  if (help) return 1;
  return ms <= t[3] ? 3 : ms <= t[2] ? 2 : 1;
}
