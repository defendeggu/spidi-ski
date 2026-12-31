import { describe, expect, it } from 'vitest';
import { parseSubmission, PHYSICS, roundJump, verifyRace, type Submission } from '../leaderboard';
import { GATE_PANEL, GATE_WIDTH, type TrackDef } from '../trackSchema';
import { RACE, RACE_EV } from '../race/race';
import { encodeInputs } from '../replay';
import { BTN, makeInput } from '../skier/input';
import { EV, speedOf } from '../skier/skier';
import { ACE_TUNING, DEFAULT_TUNING } from '../skier/tuning';
import { straightSlope } from '../testTracks';
import { race } from '../testOpponents';
import { TRACKS } from '../tracks/index';
import { BOT_LEVELS } from './bot';
import { DT, HZ, Sim, ticks } from './sim';

describe('three falls (single race)', () => {
  /** pushes the players over again and again; returns the ticks of the falls */
  const fall = (sim: Sim, times: number) => {
    for (let n = 0; n < times; n++) {
      for (let k = 0; k < 20 * HZ && sim.skiers[0].crashTicks; k++) sim.step([makeInput(0)]);
      sim.hit(0, [sim.raceTick, 0, 0, Math.round(sim.skiers[0].pos.x * 1000), Math.round(sim.skiers[0].pos.z * 1000), 0, 1]);
    }
  };

  it('the third fall ends the race for the player', () => {
    const sim = new Sim(straightSlope(15, 1000), 1, undefined, { maxCrashes: RACE.maxCrashes, timeLimit: true });
    sim.step([makeInput(0)]);
    fall(sim, 2);
    expect(sim.racers[0]).toMatchObject({ crashes: 2, dnf: false });
    expect(sim.hurt(0)).toBe(false);
    fall(sim, 1);
    expect(sim.racers[0]).toMatchObject({ crashes: 3, dnf: true, finishMs: 0 });
    expect(sim.hurt(0) && sim.done).toBe(true);
  });

  it('not in other races, and not for computer opponents', () => {
    const free = new Sim(straightSlope(15, 1000), 1);
    free.step([makeInput(0)]);
    fall(free, 4);
    expect(free.racers[0]).toMatchObject({ crashes: 4, dnf: false });
    const bot = new Sim(straightSlope(15, 1000), 1, undefined, { maxCrashes: RACE.maxCrashes, bots: 1 });
    bot.step([makeInput(0)]);
    fall(bot, 4);
    expect(bot.racers[0].dnf).toBe(false);
  });
});

/** straight slope with one gate in the middle of the piste at 300 m */
const gateSlope = (): TrackDef => ({ ...straightSlope(15, 1000), gates: { abfahrt: [{ at: 0.3, offset: 0 }] } });
const POLE = GATE_WIDTH.abfahrt / 2;

/** Rides straight down at lateral position d through (or past) the gate. */
function pastGate(d: number, opts: { help?: boolean; up?: number } = {}) {
  const sim = new Sim(gateSlope(), 1, undefined, { help: [opts.help ?? false] });
  sim.place(0, 250, d);
  sim.skiers[0].vel = { x: 0, y: 0, z: -20 };
  let raceEv = 0, crashed = false, before = 0, after = 0;
  for (let k = 0; k < 10 * HZ && sim.skiers[0].s < 320; k++) {
    const v = speedOf(sim.skiers[0]);
    if (opts.up && sim.skiers[0].s > 299 && sim.skiers[0].grounded) {
      sim.skiers[0].pos.y += opts.up;
      sim.skiers[0].grounded = false;
    }
    sim.step([makeInput(0, 1)]);
    raceEv |= sim.racers[0].events;
    if (sim.skiers[0].events & EV.crash) crashed = true;
    if (sim.racers[0].events & (RACE_EV.gate | RACE_EV.miss)) [before, after] = [v, speedOf(sim.skiers[0])];
  }
  return { sim, raceEv, crashed, before, after };
}

describe('gate poles', () => {
  it('hitting a pole or the panel is a fall, inside and outside of it nothing happens', () => {
    for (const d of [POLE - 0.2, POLE + 0.1, POLE + GATE_PANEL / 2, POLE + GATE_PANEL + 0.2, -POLE]) {
      const r = pastGate(d);
      expect(r.crashed, `d ${d}`).toBe(true);
      expect(r.raceEv & RACE_EV.hook).toBeTruthy();
      expect(r.sim.racers[0].crashes).toBe(1);
    }
    for (const d of [0, POLE - 1, POLE + GATE_PANEL + 1]) {
      const r = pastGate(d);
      expect(r.crashed, `d ${d}`).toBe(false);
      expect(r.raceEv & (RACE_EV.hook | RACE_EV.brush)).toBe(0);
      expect(r.after).toBeGreaterThan(r.before * 0.99);
    }
  });

  it('brushing it with the shoulder only costs speed, the gate counts', () => {
    const r = pastGate(POLE - 0.45);
    expect(r.crashed).toBe(false);
    expect(r.raceEv & RACE_EV.brush).toBeTruthy();
    expect(r.raceEv & RACE_EV.gate).toBeTruthy();
    expect(r.after).toBeCloseTo(r.before * DEFAULT_TUNING.poleSpeedKeep, 0);
  });

  it('never makes a skier with the children\'s help fall', () => {
    // the help steers back to the line: put him right in front of the pole
    const sim = new Sim(gateSlope(), 1, undefined, { help: [true] });
    sim.place(0, 299, POLE);
    sim.skiers[0].vel = { x: 0, y: 0, z: -20 };
    let hook = false;
    for (let k = 0; k < 20; k++) {
      sim.step([makeInput(0, 1)]);
      hook ||= !!(sim.racers[0].events & RACE_EV.hook);
    }
    expect(hook).toBe(true);
    expect(sim.skiers[0].crashTicks).toBe(0);
    expect(speedOf(sim.skiers[0])).toBeLessThan(19);
  });

  it('is flown over high in the air', () => {
    expect(pastGate(POLE, { up: 4 }).raceEv & RACE_EV.hook).toBe(0);
  });
});

describe('safety nets', () => {
  const intoNet = (across: number, help = false) => {
    const sim = new Sim(straightSlope(15, 1000, 30), 1, undefined, { help: [help] });
    sim.place(0, 200, 20.5);
    sim.skiers[0].vel = { x: across, y: 0, z: -15 };
    sim.skiers[0].heading = -Math.atan2(across, 15);
    let ev = 0;
    for (let k = 0; k < 30; k++) {
      sim.step([makeInput(0)]);
      ev |= sim.skiers[0].events;
    }
    return ev;
  };
  it('a brisk touch is a fall, leaning on slowly is not, with help never', () => {
    expect(intoNet(9) & EV.crash).toBeTruthy();
    expect(intoNet(3) & EV.net).toBeTruthy();
    expect(intoNet(3) & EV.crash).toBe(0);
    expect(intoNet(9, true) & EV.net).toBeTruthy();
    expect(intoNet(9, true) & EV.crash).toBe(0);
  });
});

describe('start out of the start house', () => {
  /** presses the push button `ms` after the start signal (negative: before) and lets go */
  const start = (ms: number | null, hold = 6) => {
    const sim = new Sim(TRACKS[1], 1, undefined, { countdownMs: RACE.countdownMs });
    const at = ms === null ? Infinity : sim.startTick + 1 + Math.round((ms / 1000) * HZ);
    while (sim.raceTick < HZ) sim.step([makeInput(0, 0, 0, sim.tick + 1 >= at && sim.tick + 1 < at + hold ? BTN.push : 0)]);
    return { v: speedOf(sim.skiers[0]), sim };
  };

  it('pushing at the signal gives the most speed, later less, too early nothing', () => {
    const best = start(0).v, late = start(300).v, none = start(null).v, early = start(-150, 3).v;
    expect(best).toBeGreaterThan(late + 0.5);
    expect(late).toBeGreaterThan(none + 0.5);
    expect(early).toBeCloseTo(none, 5);
    // holding the button from before the signal does not help either
    expect(start(-100, 30).v).toBeLessThan(late);
  });

  it('a replay without the countdown gives the same ride, also after a start too early', () => {
    for (const ms of [0, -100]) {
      const { sim } = start(ms, 30);
      const again = new Sim(TRACKS[1]);
      for (const p of sim.logs[0]) again.step([{ steer: 0, tuck: 0, brake: 0, buttons: p >>> 24 }]);
      expect(speedOf(again.skiers[0])).toBe(speedOf(sim.skiers[0]));
    }
  });

  it('the start is steep on every piste', () => {
    for (const def of TRACKS) {
      const t = new Sim(def).track;
      expect((t.cy[2] - t.cy[8]) / 6, def.id).toBeGreaterThan(0.3);
    }
  });
});

describe('jump length', () => {
  const kicker = (): TrackDef => ({ ...straightSlope(15, 1000), features: [{ type: 'jump', at: 0.3, height: 2, length: 16 }] });
  const jump = (twist: number, help = false) => {
    const sim = new Sim(kicker(), 1, undefined, { help: [help] });
    let lip = { x: 0, y: 0, z: 0 }, landed = lip, twisted = false;
    for (let k = 0; k < 40 * HZ && sim.skiers[0].s < 420; k++) {
      sim.step([makeInput(0, 1)]);
      const sk = sim.skiers[0];
      if (sk.events & EV.takeoff && !twisted) {
        lip = { ...sk.pos };
        sk.heading += twist;
        twisted = true;
      }
      if (sk.events & EV.land && landed.z === 0) landed = { ...sk.pos };
    }
    return { r: sim.racers[0], real: Math.hypot(landed.y - lip.y, landed.z - lip.z) };
  };

  it('is the distance from the lip to the landing', () => {
    const { r, real } = jump(0);
    expect(real).toBeGreaterThan(8);
    expect(r.bestJump).toBeCloseTo(real, 5);
  });

  it('counts only when landed on the skis; a hop is no jump', () => {
    expect(jump(1.2).r.bestJump).toBe(0);
    const sim = new Sim(straightSlope(15, 1000));
    let hopped = false;
    for (let k = 0; k < 10 * HZ; k++) {
      sim.step([makeInput(0, 1, 0, k === 5 * HZ ? BTN.push : 0)]);
      hopped ||= !!(sim.skiers[0].events & EV.hop);
    }
    expect(hopped).toBe(true);
    expect(sim.racers[0].bestJump).toBe(0);
  });
});

describe('computer opponents', () => {
  it('the server rides a race against them again: same time, same jump', () => {
    const sim = race(TRACKS[0], 'abfahrt', BOT_LEVELS);
    const sub: Submission = {
      trackId: TRACKS[0].id, discipline: 'abfahrt', physics: PHYSICS,
      runs: sim.logs.map((l, i) => ({ name: `F${i}`, help: false, ms: sim.racers[i].finishMs, inputs: encodeInputs(l), ...(i ? { bot: true } : {}) })),
    };
    const g = verifyRace(parseSubmission(sub)!);
    let step = g.next();
    while (!step.done) step = g.next();
    expect(step.value.racers.map((r) => r.finishMs)).toEqual(sim.racers.map((r) => r.finishMs));
    expect(roundJump(step.value.racers[0].bestJump)).toBe(roundJump(sim.racers[0].bestJump));
    expect(sim.racers[0].bestJump).toBeGreaterThan(5);
    // a race of computer opponents only, or too many of them
    expect(parseSubmission({ ...sub, runs: sub.runs.slice(1) })).toBeNull();
    expect(parseSubmission({ ...sub, runs: [...sub.runs, sub.runs[1]] })).toBeNull();
  });
});

describe('tuning per skier', () => {
  it('is faster for the one it belongs to only', () => {
    const sim = new Sim(straightSlope(20, 3000), 2, undefined, { ace: [false, true], lanes: [-8, 8] });
    for (let k = 0; k < 25 / DT; k++) sim.step([makeInput(0, 1), makeInput(0, 1)]);
    expect(speedOf(sim.skiers[1])).toBeGreaterThan(speedOf(sim.skiers[0]) * 1.08);
    expect(sim.tuning.topSpeedTuck).toBe(DEFAULT_TUNING.topSpeedTuck);
    expect(ACE_TUNING.steerRate!).toBeGreaterThan(DEFAULT_TUNING.steerRate);
    expect(ticks(1000)).toBe(HZ);
  });
});
