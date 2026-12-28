import { describe, expect, it } from 'vitest';
import { DT, Sim } from '../sim/sim';
import { straightSlope } from '../testTracks';
import type { TrackDef } from '../trackSchema';
import { BTN, makeInput } from './input';
import { EV, speedOf, headingOf } from './skier';
import { DEFAULT_TUNING, KMH } from './tuning';

/** 15° slope with a 2 m kicker whose lip lies at 300 m. */
const kickerSlope = (): TrackDef => ({ ...straightSlope(15, 1000), features: [{ type: 'jump', at: 0.3, height: 2, length: 16 }] });

/** Rides straight in a tuck over the kicker; `press` decides per tick whether the jump button is down. */
function overKicker(press: (sim: Sim) => boolean, crashes = 1) {
  const sim = new Sim(kickerSlope(), 1, { ...DEFAULT_TUNING, crashes });
  let maxAir = 0, jumped = false, crashed = false;
  for (let k = 0; k < 40 / DT && sim.skiers[0].s < 400; k++) {
    sim.step([makeInput(0, 1, 0, press(sim) ? BTN.push : 0)]);
    const sk = sim.skiers[0];
    maxAir = Math.max(maxAir, sk.airTicks);
    if (sk.events & EV.jump) jumped = true;
    if (sk.events & EV.crash) crashed = true;
  }
  return { sim, air: maxAir * DT, jumped, crashed };
}

describe('kickers (concept 3.3)', () => {
  it('a kicker throws the skier into the air for a moment, the landing is clean', () => {
    const r = overKicker(() => false);
    expect(r.air).toBeGreaterThan(0.3);
    expect(r.crashed).toBe(false);
  });

  it('a well timed pre-jump flies higher and further', () => {
    const plain = overKicker(() => false);
    const lip = plain.sim.track.jumps[0].lip;
    // press 3 m (about 130 ms) before the lip
    const pre = overKicker((sim) => sim.skiers[0].s > lip - 3 && sim.skiers[0].s < lip - 1);
    expect(pre.jumped).toBe(true);
    expect(pre.air).toBeGreaterThan(plain.air + 0.15);
    expect(pre.crashed).toBe(false);
  });

  it('pressing far too early only hops before the kicker, no pre-jump', () => {
    const lip = overKicker(() => false).sim.track.jumps[0].lip;
    const early = overKicker((sim) => sim.skiers[0].s > lip - 60 && sim.skiers[0].s < lip - 55);
    expect(early.jumped).toBe(false);
  });

  it('the jump button hops at speed, but pushes at walking pace', () => {
    const sim = new Sim(straightSlope(15, 1000));
    for (let k = 0; k < 6 / DT; k++) sim.step([makeInput(0, 1)]);
    sim.step([makeInput(0, 1, 0, BTN.push)]);
    expect(sim.skiers[0].events & EV.hop).toBeTruthy();
    expect(sim.skiers[0].grounded).toBe(false);
    // holding the button does not hop again
    let hops = 0;
    for (let k = 0; k < 2 / DT; k++) {
      sim.step([makeInput(0, 1, 0, BTN.push)]);
      if (sim.skiers[0].events & EV.hop) hops++;
    }
    expect(hops).toBe(0);
    const slow = new Sim(straightSlope(1, 800));
    slow.step([makeInput(0, 0, 0, BTN.push)]);
    expect(slow.skiers[0].events & EV.push).toBeTruthy();
    expect(slow.skiers[0].events & EV.hop).toBeFalsy();
  });
});

describe('falls and restart (concept 3.3)', () => {
  /** Turns the skis by `rad` as soon as the skier is in the air over the kicker. */
  function twistedLanding(rad: number, crashes = 1) {
    const sim = new Sim(kickerSlope(), 1, { ...DEFAULT_TUNING, crashes });
    let twisted = false, crash = -1, restart = -1, landSpeed = 0, before = 0;
    for (let k = 0; k < 40 / DT && sim.skiers[0].s < 600; k++) {
      sim.step([makeInput(0, 1)]);
      const sk = sim.skiers[0];
      if (!sk.grounded && !twisted) {
        sk.heading += rad;
        twisted = true;
      }
      if (!sk.grounded && !landSpeed) before = speedOf(sk);
      if (sk.events & EV.land && twisted && !landSpeed) landSpeed = speedOf(sk);
      if (sk.events & EV.crash && crash < 0) crash = k;
      if (sk.events & EV.restart && restart < 0) restart = k;
    }
    return { sim, crash, restart, landSpeed, before };
  }

  it('landing with the skis far across the flight is a fall, after 1.5 s the skier restarts on the piste', () => {
    const r = twistedLanding(1.1);
    expect(r.crash).toBeGreaterThan(0);
    expect(r.restart).toBeGreaterThan(r.crash);
    expect((r.restart - r.crash) * DT * 1000).toBeCloseTo(DEFAULT_TUNING.crashMs, -2);
    const sk = r.sim.skiers[0];
    expect(sk.crashTicks).toBe(0);
    expect(sk.onPiste).toBe(true);
  });

  it('the restart puts the skier on the piste along the fall line at low speed', () => {
    const sim = new Sim(straightSlope(15, 1000, 30));
    const sk = sim.skiers[0];
    // fall from 9 m onto the slope beside the piste
    sim.place(0, 200, 14);
    sim.skiers[0].pos.y += 9;
    sim.skiers[0].grounded = false;
    let restarted = false;
    for (let k = 0; k < 4 / DT && !restarted; k++) {
      sim.step([makeInput(1)]);
      if (sim.skiers[0].events & EV.restart) restarted = true;
    }
    expect(sk).not.toBe(sim.skiers[0]);
    const s = sim.skiers[0];
    expect(restarted).toBe(true);
    expect(Math.abs(s.d)).toBeLessThanOrEqual(15 - 4 + 0.5);
    expect(speedOf(s)).toBeCloseTo(DEFAULT_TUNING.restartSpeed, 0);
    expect(Math.abs(s.heading)).toBeLessThan(0.05);
  });

  it('a slightly crooked landing costs speed, crashes off (children) only costs speed', () => {
    const clean = twistedLanding(0);
    const crooked = twistedLanding(0.45);
    expect(crooked.crash).toBe(-1);
    expect(crooked.landSpeed).toBeLessThan(clean.landSpeed - 2);
    const kids = twistedLanding(1.1, 0);
    expect(kids.crash).toBe(-1);
    expect(kids.landSpeed).toBeLessThan(kids.before * 0.7);
  });

  it('crashing into the net at high speed is a fall, brushing it is not', () => {
    const fast = new Sim(straightSlope(15, 1000, 30));
    fast.place(0, 200, 18);
    fast.skiers[0].vel = { x: 16, y: 0, z: -12 };
    fast.skiers[0].heading = headingOf(16, -12);
    let crashed = false;
    for (let k = 0; k < 30; k++) {
      fast.step([makeInput(0)]);
      if (fast.skiers[0].events & EV.crash) crashed = true;
    }
    expect(crashed).toBe(true);
    const soft = new Sim(straightSlope(15, 1000, 30));
    soft.place(0, 200, 19);
    soft.skiers[0].vel = { x: 4, y: 0, z: -15 };
    let net = false;
    crashed = false;
    for (let k = 0; k < 60; k++) {
      soft.step([makeInput(0)]);
      if (soft.skiers[0].events & EV.net) net = true;
      if (soft.skiers[0].events & EV.crash) crashed = true;
    }
    expect(net).toBe(true);
    expect(crashed).toBe(false);
  });

  it('no control while fallen', () => {
    const sim = new Sim(straightSlope(15, 1000));
    sim.skiers[0].crashTicks = 60;
    const h = sim.skiers[0].heading;
    for (let k = 0; k < 30; k++) sim.step([makeInput(1, 1)]);
    expect(sim.skiers[0].heading).toBe(h);
    expect(sim.skiers[0].tuck).toBe(0);
    expect(speedOf(sim.skiers[0])).toBeLessThan(10 * KMH * 3.6);
  });
});
