import { describe, expect, it } from 'vitest';
import { makeInput } from '../skier/input';
import { EV } from '../skier/skier';
import { DT, HZ, Sim } from '../sim/sim';
import { botInput } from '../sim/bot';
import { buildTrack } from '../track/track';
import { straightSlope } from '../testTracks';
import { TRACKS } from '../tracks/index';
import { uebungshang } from '../tracks/uebungshang';
import { buildCourse, createRacer, lineOffset, progressRacer, RACE, RACE_EV, raceMs, standings, type Course } from './race';

const course = (): Course => ({ discipline: 'abfahrt', gates: [{ s: 100, d: 5, width: 12 }, { s: 200, d: -5, width: 12 }], splits: [150], finishS: 300 });

describe('course', () => {
  it('takes the gates of the piste data, the finish line before the run-out', () => {
    const t = buildTrack(uebungshang);
    const c = buildCourse(t, 'abfahrt');
    expect(c.gates.map((g) => g.d)).toEqual([-5, 6, -8, 8, -8, 5]);
    expect(c.gates[0].s).toBeCloseTo(0.2 * t.length);
    expect(c.splits).toHaveLength(3);
    expect(c.finishS).toBeCloseTo(t.length - RACE.finishBeforeEnd);
  });

  it("generates alternating gates on the piste for 'auto', none at a kicker", () => {
    const t = buildTrack(uebungshang);
    const c = buildCourse(t, 'riesenslalom');
    expect(c.gates.length).toBeGreaterThan(10);
    c.gates.forEach((g, i) => {
      expect(Math.abs(g.d) + g.width / 2).toBeLessThanOrEqual(t.widthAt(g.s) / 2);
      expect(t.inJump(g.s, 25)).toBe(false);
      if (i > 0) expect(Math.sign(g.d)).toBe(-Math.sign(c.gates[i - 1].d));
    });
  });

  it('no straight line leads through the gates of a giant slalom and a super-G', () => {
    for (const def of TRACKS) for (const d of ['riesenslalom', 'superg'] as const) {
      const t = buildTrack(def), all = buildCourse(t, d).gates.filter((g) => t.widthAt(g.s) >= 28 && Math.abs(t.curvature[Math.round(g.s)]) < 1 / 300);
      for (const g of all) expect(Math.abs(g.d), `${def.id} ${d} ${g.s.toFixed(0)} m`).toBeGreaterThan(g.width / 2);
    }
  });

  it('gates set by hand stand between the generated ones, narrow above the Brüggli', () => {
    const t = buildTrack(TRACKS.find((x) => x.id === 'lauberhorn')!), c = buildCourse(t, 'abfahrt');
    const near = c.gates.filter((g) => g.s > 0.45 * t.length && g.s < 0.485 * t.length);
    expect(near.map((g) => g.width)).toEqual([6.5, 6]);
    c.gates.forEach((g, i) => i && expect(g.s - c.gates[i - 1].s).toBeGreaterThan(20));
  });

  it('the racing line runs through every gate, on skis nearer to the inner pole', () => {
    const c = course();
    for (const g of c.gates) {
      const d = lineOffset(c, g.s);
      expect(Math.abs(d)).toBeLessThan(Math.abs(g.d));
      expect(Math.abs(d - g.d)).toBeLessThan(g.width / 2 - 1);
    }
    expect(lineOffset(c, 0)).toBe(0);
    expect(Math.abs(lineOffset(c, 150))).toBeLessThan(5);
  });
});

describe('timing (concept 5)', () => {
  it('a gate passed between the poles counts, one missed costs 3 s', () => {
    const r = createRacer(0);
    progressRacer(r, course(), { s: 99, d: 4 }, { s: 101, d: 6 }, 60, DT);
    expect(r.events & RACE_EV.gate).toBeTruthy();
    expect(r.missed).toBe(0);
    r.events = 0;
    progressRacer(r, course(), { s: 199, d: 8 }, { s: 201, d: 8 }, 120, DT);
    expect(r.events & RACE_EV.miss).toBeTruthy();
    expect(r.missed).toBe(1);
    expect(raceMs(r, 120, DT)).toBeCloseTo(2000 + RACE.gatePenaltyMs);
  });

  it('records split times and the finish time between two ticks', () => {
    const r = createRacer(0);
    progressRacer(r, course(), { s: 149, d: 0 }, { s: 151, d: 0 }, 60, DT);
    expect(r.splits).toHaveLength(1);
    // two gates missed on the way (jumped from 151 to 301)
    progressRacer(r, course(), { s: 299, d: 0 }, { s: 301, d: 0 }, 120, DT);
    expect(r.events & RACE_EV.finish).toBeTruthy();
    // finish line exactly between the two ticks: half a tick earlier, plus 2 × 3 s
    expect(r.finishMs).toBeCloseTo(2000 - (DT * 1000) / 2 + 2 * RACE.gatePenaltyMs);
    const before = r.finishMs;
    progressRacer(r, course(), { s: 301, d: 0 }, { s: 310, d: 0 }, 180, DT);
    expect(r.finishMs).toBe(before);
  });

  it('counts down 3 s with three beeps, the skiers wait, then the time starts', () => {
    const sim = new Sim(straightSlope(15, 1000), 1, undefined, { countdownMs: RACE.countdownMs });
    let beeps = 0, goTick = 0;
    for (let k = 0; k < 4 * HZ; k++) {
      sim.step([makeInput(0, 1)]);
      if (sim.racers[0].events & RACE_EV.beep) beeps++;
      if (sim.racers[0].events & RACE_EV.go) goTick = sim.tick;
      if (k === 2 * HZ) expect(sim.skiers[0].vel.x ** 2 + sim.skiers[0].vel.z ** 2).toBe(0);
    }
    expect(beeps).toBe(3);
    expect(goTick).toBe(3 * HZ);
    expect(raceMs(sim.racers[0], sim.tick, DT)).toBeCloseTo(1000, -1);
  });

  it('after a fall the time runs on', () => {
    const sim = new Sim(straightSlope(15, 1000));
    for (let k = 0; k < 60; k++) sim.step([makeInput(0, 1)]);
    sim.skiers[0].crashTicks = 30;
    for (let k = 0; k < 60; k++) sim.step([makeInput(0, 1)]);
    expect(raceMs(sim.racers[0], sim.tick, DT)).toBeCloseTo(2000, -1);
  });
});

describe('time limit (DNF)', () => {
  const race = (n: number) => new Sim(uebungshang, n, undefined, { discipline: 'abfahrt', timeLimit: true });

  it('ends the race a minute after the first finish when somebody stands still', () => {
    const sim = race(2);
    let first = 0;
    for (let k = 0; k < 300 * HZ && !sim.done; k++) {
      sim.step([botInput(sim, 0), makeInput(0, 0, 1)]);
      if (!first && sim.racers[0].finishMs) first = sim.tick;
    }
    expect(first).toBeGreaterThan(0);
    expect(sim.done).toBe(true);
    expect(sim.tick - first).toBe((RACE.dnfAfterFirstMs / 1000) * HZ);
    expect(sim.racers.map((r) => r.dnf)).toEqual([false, true]);
    expect(sim.racers[1].events & RACE_EV.dnf).toBeTruthy();
  });

  it('ends a race nobody finishes, but never a training run', () => {
    const sim = race(1), training = new Sim(uebungshang, 1);
    const still = [makeInput(0, 0, 1)];
    for (let k = 0; k < (RACE.maxMs / 1000) * HZ; k++) {
      sim.step(still);
      training.step(still);
    }
    expect(sim.racers[0].dnf).toBe(true);
    expect(training.done).toBe(false);
  });

  it('falls after the finish do not count', () => {
    const sim = race(1);
    while (!sim.done) sim.step([botInput(sim, 0)]);
    const before = sim.racers[0].crashes;
    const sk = sim.skiers[0];
    sk.grounded = false;
    sk.pos.y += 20;
    sk.vel.y = -25;
    let fell = false;
    for (let k = 0; k < 120; k++) {
      sim.step([makeInput(0, 0, 1)]);
      fell ||= !!(sk.events & EV.crash);
    }
    expect(fell).toBe(true);
    expect(sim.racers[0].crashes).toBe(before);
  });
});

describe('piste test with gates (concept 10)', () => {
  it.each(TRACKS.flatMap((t) => t.disciplines.map((d) => [t.id, d, t] as const)))('%s %s: the bot rides through all gates, without a fall', (_, discipline, def) => {
    const sim = new Sim(def, 1, undefined, { discipline, countdownMs: RACE.countdownMs });
    let crashes = 0;
    for (let k = 0; k < 300 / DT && !sim.done; k++) {
      sim.step([botInput(sim, 0)]);
      if (sim.skiers[0].events & EV.crash) crashes++;
    }
    const r = sim.racers[0];
    expect(r.finishMs).toBeGreaterThan(0);
    expect(r.missed).toBe(0);
    expect(crashes).toBe(0);
    expect(r.splits).toHaveLength(sim.course.splits.length);
  });
});

describe('standings', () => {
  it('finished skiers by time first, then the others by progress', () => {
    const r = [0, 0, 0, 0].map(() => createRacer(0));
    r[1].finishMs = 50000;
    r[3].finishMs = 48000;
    expect(standings(r, [300, 900, 500, 900])).toEqual([3, 1, 2, 0]);
    r[0].dnf = true;
    expect(standings(r, [999, 900, 500, 900])).toEqual([3, 1, 2, 0]);
    expect(standings(r.map(() => createRacer(0)), [10, 10, 30, 5])).toEqual([2, 0, 1, 3]);
  });
});
