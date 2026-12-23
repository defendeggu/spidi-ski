import { describe, expect, it } from 'vitest';
import { BTN, makeInput, unpackInput } from '../skier/input';
import { EV, inSlipstream, speedOf } from '../skier/skier';
import { DEFAULT_TUNING } from '../skier/tuning';
import { TRACKS } from '../tracks/index';
import { Sim } from './sim';
import { botInput } from './bot';

describe('slipstream (concept 3.2)', () => {
  it('reaches only skiers close behind, on the same line and fast enough', () => {
    const t = DEFAULT_TUNING, me = { s: 100, d: 0, speed: 20 };
    expect(inSlipstream(me, { s: 108, d: 0.5, speed: 20 }, t)).toBe(true);
    expect(inSlipstream(me, { s: 92, d: 0, speed: 20 }, t)).toBe(false);
    expect(inSlipstream(me, { s: 130, d: 0, speed: 20 }, t)).toBe(false);
    expect(inSlipstream(me, { s: 108, d: 4, speed: 20 }, t)).toBe(false);
    expect(inSlipstream({ ...me, speed: 3 }, { s: 108, d: 0, speed: 3 }, t)).toBe(false);
  });

  it('the one behind gets faster and the log replays alone to the same state', () => {
    const sim = new Sim(TRACKS[1], 2, undefined, { lanes: [0, 0] });
    sim.place(1, 14);
    const solo = new Sim(TRACKS[1], 1, undefined, { lanes: [0] });
    const ride = makeInput(0, 1);
    for (const s of [...sim.skiers, solo.skiers[0]]) s.vel.z = -14;
    for (let k = 0; k < 150; k++) {
      sim.step([ride, ride]);
      solo.step([ride]);
    }
    expect(speedOf(sim.skiers[0])).toBeGreaterThan(speedOf(solo.skiers[0]) + 0.1);
    expect(sim.logs[0].some((p) => unpackInput(p).buttons & BTN.draft)).toBe(true);
    const again = new Sim(TRACKS[1], 1, undefined, { lanes: [0], draftFromInput: true });
    again.skiers[0].vel.z = -14;
    for (const p of sim.logs[0]) again.step([unpackInput(p)]);
    expect(again.skiers[0].pos).toEqual(sim.skiers[0].pos);
  });

  it('a player cannot switch it on alone', () => {
    const a = new Sim(TRACKS[0]), b = new Sim(TRACKS[0]);
    for (let k = 0; k < 900; k++) {
      const i = botInput(a, 0);
      a.step([i]);
      b.step([{ ...i, buttons: i.buttons | BTN.draft }]);
    }
    expect(b.hash()).toBe(a.hash());
  });
});

describe('correction from the server', () => {
  it('rides everything since then again', () => {
    const a = new Sim(TRACKS[0], 1, undefined, { countdownMs: 500, draftFromInput: true }), b = new Sim(TRACKS[0], 1, undefined, { draftFromInput: true });
    let state = null as { s: string; r: string } | null;
    for (let k = 0; k < 30; k++) a.step([]);
    for (let k = 1; k <= 600; k++) {
      const i = botInput(b, 0);
      b.step([i]);
      // the client believed in a slipstream the server did not see
      a.step([{ ...i, buttons: i.buttons | (k > 200 && k <= 260 ? BTN.draft : 0) }]);
      if (k === 260) state = { s: JSON.stringify(b.skiers[0]), r: JSON.stringify(b.racers[0]) };
    }
    expect(a.skiers[0].pos).not.toEqual(b.skiers[0].pos);
    a.rebase(0, 260, JSON.parse(state!.s), JSON.parse(state!.r));
    expect(a.skiers[0].pos).toEqual(b.skiers[0].pos);
  });
});

describe('children\'s help mode (concept 1)', () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('%s: a child who only holds the tuck gets down without a fall', (_, def) => {
    const sim = new Sim(def, 1, undefined, { help: [true] });
    let falls = 0;
    for (let k = 0; k < 60 * 240 && !sim.racers[0].finishMs; k++) {
      sim.step([makeInput(0, speedOf(sim.skiers[0]) < 14 ? 0.5 : 0, 0, speedOf(sim.skiers[0]) < 4 ? BTN.push : 0)]);
      if (sim.skiers[0].events & EV.crash) falls++;
    }
    expect(sim.racers[0].finishMs).toBeGreaterThan(0);
    expect(falls).toBe(0);
    expect(sim.racers[0].missed / sim.course.gates.length).toBeLessThanOrEqual(0.5);
  });
});
