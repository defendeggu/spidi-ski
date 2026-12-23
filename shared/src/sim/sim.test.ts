import { describe, expect, it } from 'vitest';
import { makeInput } from '../skier/input';
import { EV, speedOf } from '../skier/skier';
import { TRACKS } from '../tracks/index';
import { DT, Sim } from './sim';
import { botInput } from './bot';

/** A fixed input sequence that steers, tucks, brakes and pushes. */
const script = (k: number) => makeInput(Math.sin(k / 37) * 0.9, k % 200 < 120 ? 1 : 0, k % 500 > 460 ? 1 : 0, k < 90 ? 1 : 0);

describe('simulation (concept 7.3)', () => {
  it('is deterministic: the same inputs give the same state', () => {
    const a = new Sim(TRACKS[0], 2), b = new Sim(TRACKS[0], 2);
    for (let k = 0; k < 1800; k++) {
      a.step([script(k), script(k + 50)]);
      b.step([script(k), script(k + 50)]);
    }
    expect(a.hash()).toBe(b.hash());
  });

  it('reference hash (renew deliberately with `npx vitest run -u` after physics or piste changes)', () => {
    const sim = new Sim(TRACKS[0]);
    for (let k = 0; k < 1200; k++) sim.step([script(k)]);
    expect(sim.hash()).toMatchSnapshot();
  });

  it('several skiers start side by side and never collide', () => {
    const sim = new Sim(TRACKS[0], 4);
    const ds = sim.skiers.map((s) => s.d);
    expect(new Set(ds.map((d) => d.toFixed(1))).size).toBe(4);
    for (let k = 0; k < 600; k++) sim.step([0, 1, 2, 3].map((i) => botInput(sim, i)));
    expect(sim.skiers.every((s) => speedOf(s) > 1)).toBe(true);
  });
});

describe('piste test: a bot rides every piste to the bottom (concept 10)', () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('%s', (_, def) => {
    const sim = new Sim(def);
    let nets = 0;
    const limit = 300 / DT;
    for (let k = 0; k < limit && sim.skiers[0].s < sim.track.length - 2; k++) {
      sim.step([botInput(sim, 0)]);
      if (sim.skiers[0].events & EV.net) nets++;
    }
    expect(sim.skiers[0].s).toBeGreaterThan(sim.track.length - 2);
    expect(nets).toBe(0);
  });
});
