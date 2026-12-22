import { angleDiff, clamp } from '../math';
import { buildCourse, createRacer, lineOffset, progressRacer, RACE, RACE_EV, type Course, type RacerState } from '../race/race';
import { EV, headingOf, createSkier, speedOf, stepSkier, type SkierState } from '../skier/skier';
import { BTN, makeInput, NO_INPUT, type SkierInput } from '../skier/input';
import { DEFAULT_TUNING, type Tuning } from '../skier/tuning';
import { buildTrack, type Track } from '../track/track';
import type { Discipline, TrackDef } from '../trackSchema';

/** Fixed simulation rate (concept 7.3). */
export const HZ = 60;
export const DT = 1 / HZ;

export const ticks = (ms: number) => Math.max(1, Math.round((ms / 1000) * HZ));

/** Start position on the piste (m after the start line) and lateral spacing of several skiers. */
export const START_S = 6;
export const START_SPACING = 4;

export interface SimOptions {
  /** discipline whose gates count; default: the piste's first */
  discipline?: Discipline;
  /** countdown before the start (ms); 0 = start at once (training) */
  countdownMs?: number;
  /** race: who is too slow is out (RACE.dnfAfterFirstMs, RACE.maxMs), so every race ends */
  timeLimit?: boolean;
}

/**
 * The simulation of one run: step(state, inputs, dt) at a fixed 60 Hz without DOM or Three.js
 * (concept 7.3). Several skiers on the same piste never collide with each other (concept 6.1).
 */
export class Sim {
  readonly track: Track;
  readonly skiers: SkierState[];
  readonly course: Course;
  readonly racers: RacerState[];
  /** tick of the start signal (the skiers wait until then) */
  readonly startTick: number;
  /** tick at which everybody still racing is out (Infinity: no limit) */
  dnfTick: number;
  tick = 0;

  constructor(
    readonly def: TrackDef,
    count = 1,
    /** live-tunable copy (debug overlay) */
    readonly tuning: Tuning = { ...DEFAULT_TUNING },
    opts: SimOptions = {},
  ) {
    this.track = buildTrack(def);
    this.course = buildCourse(this.track, opts.discipline ?? def.disciplines[0] ?? 'abfahrt');
    this.startTick = opts.countdownMs ? ticks(opts.countdownMs) : 0;
    this.dnfTick = opts.timeLimit ? this.startTick + ticks(RACE.maxMs) : Infinity;
    this.skiers = Array.from({ length: count }, (_, i) => createSkier(this.track, START_S, (i - (count - 1) / 2) * START_SPACING));
    this.racers = this.skiers.map(() => createRacer(this.startTick));
  }

  /** Still in the countdown? */
  get waiting() {
    return this.tick < this.startTick;
  }

  /** Has everybody crossed the finish line (or is out)? */
  get done() {
    return this.racers.every((r) => r.finishMs > 0 || r.dnf);
  }

  step(inputs: readonly SkierInput[]) {
    this.tick++;
    for (const r of this.racers) r.events = 0;
    if (this.tick <= this.startTick) {
      const left = this.startTick - this.tick;
      for (const r of this.racers) {
        if (left === 0) r.events |= RACE_EV.go;
        else if ((left + 1) % HZ === 0) r.events |= RACE_EV.beep;
      }
      for (const sk of this.skiers) sk.events = 0;
      return;
    }
    this.skiers.forEach((sk, i) => {
      const from = { s: sk.s, d: sk.d };
      stepSkier(sk, inputs[i] ?? NO_INPUT, this.track, this.tuning, DT);
      const r = this.racers[i];
      if (sk.events & EV.crash && !r.finishMs && !r.dnf) r.crashes++;
      progressRacer(r, this.course, from, sk, this.tick, DT);
      // the first one in the finish starts the clock for the others
      if (r.events & RACE_EV.finish && this.dnfTick < Infinity) this.dnfTick = Math.min(this.dnfTick, this.tick + ticks(RACE.dnfAfterFirstMs));
    });
    if (this.tick >= this.dnfTick)
      for (const r of this.racers)
        if (!r.finishMs && !r.dnf) {
          r.dnf = true;
          r.events |= RACE_EV.dnf;
        }
  }

  /** Puts a skier to a position on the piste (debug); gates jumped over count as missed. */
  place(i: number, s: number, d = 0) {
    this.skiers[i] = createSkier(this.track, clamp(s, 0, this.track.length), d);
  }

  /** Hash of the full state, for determinism tests and (later) replay checks. */
  hash() {
    let h = 0x811c9dc5;
    const add = (v: number) => {
      const q = Math.round(v * 1e5);
      h = Math.imul(h ^ (q & 0xffff), 0x01000193);
      h = Math.imul(h ^ ((q >>> 16) & 0xffff), 0x01000193);
    };
    add(this.tick);
    for (const s of this.skiers) {
      for (const v of [s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.vel.y, s.vel.z, s.heading, s.tuck, s.brake, s.slip, s.airTicks, s.crashTicks]) add(v);
    }
    for (const r of this.racers) for (const v of [r.nextGate, r.missed, r.finishMs]) add(v);
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}

/**
 * A simple bot: aims at the racing line (through the gates) `look` metres ahead, tucks on the
 * straights, pushes at the start. Used by the piste tests (concept 10) and as a stand-in rider in the
 * menu background.
 */
export function botInput(sim: Sim, i: number, look = 22): SkierInput {
  const sk = sim.skiers[i];
  const ahead = sk.s + look;
  const c = sim.track.pointAt(ahead, lineOffset(sim.course, ahead));
  // in the air: skis along the flight for a clean landing
  const want = sk.grounded ? headingOf(c.x - sk.pos.x, c.z - sk.pos.z) : headingOf(sk.vel.x, sk.vel.z);
  const diff = angleDiff(sk.heading, want);
  const steer = clamp(-diff * 3, -1, 1);
  const straight = Math.abs(diff) < 0.08;
  return makeInput(steer, straight ? 1 : 0, 0, speedOf(sk) < 4 ? BTN.push : 0);
}
