import { describe, expect, it } from 'vitest';
import { botInput } from '../sim/bot';
import { HZ, Sim } from '../sim/sim';
import { CUP_DISCIPLINES, disciplineOn, TRACKS } from '../tracks/index';
import { streif } from '../tracks/streif';
import { straightSlope } from '../testTracks';
import { uebungshang } from '../tracks/uebungshang';
import { BTN, makeInput } from './input';
import { speedOf } from './skier';

const run = (discipline: 'abfahrt' | 'schlitten') => {
  const sim = new Sim(uebungshang, 1, undefined, { discipline });
  let top = 0;
  while (!sim.done && sim.tick < 200 * HZ) {
    sim.step([botInput(sim, 0)]);
    top = Math.max(top, speedOf(sim.skiers[0]) * 3.6);
  }
  return { sim, top, ms: sim.racers[0].finishMs };
};

describe('Davos sledge', () => {
  it('is raced only on the practice slope and not in the World Cup', () => {
    expect(TRACKS.filter((t) => t.disciplines.includes('schlitten')).map((t) => t.id)).toEqual(['uebungshang']);
    expect(CUP_DISCIPLINES).toEqual(['abfahrt', 'superg', 'riesenslalom']);
    expect(disciplineOn(streif, 'schlitten')).toBe('abfahrt');
    expect(disciplineOn(uebungshang, 'schlitten')).toBe('schlitten');
  });

  it('is slower than skis and flies off the kicker', () => {
    const ski = run('abfahrt'), sled = run('schlitten');
    expect(sled.ms).toBeGreaterThan(ski.ms * 1.25);
    expect(sled.ms).toBeLessThan(ski.ms * 1.7);
    expect(sled.top).toBeGreaterThan(45);
    expect(sled.sim.racers[0]).toMatchObject({ missed: 0, crashes: 0 });
    expect(sled.sim.racers[0].bestJump).toBeGreaterThan(8);
  });

  it('turns slower and drifts earlier, and cannot hop', () => {
    const turn = (discipline: 'abfahrt' | 'schlitten', hop = false) => {
      // both at the same speed, on the snow
      const sim = new Sim(straightSlope(15, 1000, 40), 1, undefined, { discipline });
      const sk = sim.skiers[0], h = sk.heading;
      while (speedOf(sk) < 12) sim.step([makeInput(0)]);
      let slip = 0;
      for (let k = 0; k < 40; k++) {
        sim.step([makeInput(1, 0, 0, hop && k === 20 ? BTN.push : 0)]);
        slip = Math.max(slip, sk.slip);
      }
      return { speed: speedOf(sk), turned: h - sk.heading, slip, grounded: sk.grounded };
    };
    const ski = turn('abfahrt'), sled = turn('schlitten');
    expect(sled.turned).toBeLessThan(ski.turned);
    expect(sled.turned).toBeGreaterThan(0.4);
    expect(sled.slip).toBeGreaterThan(ski.slip);
    expect(turn('schlitten', true).grounded).toBe(true);
    expect(turn('abfahrt', true).grounded).toBe(false);
  });
});
