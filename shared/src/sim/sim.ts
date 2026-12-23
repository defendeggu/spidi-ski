import { angleDiff, clamp } from '../math';
import { buildCourse, createRacer, lineOffset, progressRacer, RACE, RACE_EV, type Course, type RacerState } from '../race/race';
import { EV, headingOf, createSkier, inSlipstream, speedOf, stepSkier, type SkierState } from '../skier/skier';
import { BTN, makeInput, NO_INPUT, packInput, unpackInput, type SkierInput } from '../skier/input';
import { MAX_REPLAY_TICKS } from '../replay';
import { DEFAULT_TUNING, HELP_TUNING, type Tuning } from '../skier/tuning';
import { buildTrack, type Track } from '../track/track';
import type { Discipline, TrackDef } from '../trackSchema';

/** Fixed simulation rate (concept 7.3). */
export const HZ = 60;
export const DT = 1 / HZ;

export const ticks = (ms: number) => Math.max(1, Math.round((ms / 1000) * HZ));

/** Start position on the piste (m after the start line) and lateral spacing of several skiers. */
export const START_S = 6;
export const START_SPACING = 4;

/** Lateral start position of skier i of `count`, side by side around the centre line. */
export const startLane = (i: number, count: number) => (i - (count - 1) / 2) * START_SPACING;

export interface SimOptions {
  /** discipline whose gates count; default: the piste's first */
  discipline?: Discipline;
  /** countdown before the start (ms); 0 = start at once (training) */
  countdownMs?: number;
  /** lateral start position of each skier (m); default: side by side around the centre */
  lanes?: readonly number[];
  /** children's help mode per skier */
  help?: readonly boolean[];
  /** take the slipstream from the inputs (replays, network) instead of the other skiers in this simulation */
  draftFromInput?: boolean;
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
  /** packed inputs of each skier since the start signal, one per tick (replay, ghost, network) */
  readonly logs: number[][];
  private readonly line = (s: number) => lineOffset(this.course, s);

  constructor(
    readonly def: TrackDef,
    count = 1,
    /** live-tunable copy (debug overlay) */
    readonly tuning: Tuning = { ...DEFAULT_TUNING },
    readonly opts: SimOptions = {},
  ) {
    this.track = buildTrack(def);
    this.course = buildCourse(this.track, opts.discipline ?? def.disciplines[0] ?? 'abfahrt');
    this.startTick = opts.countdownMs ? ticks(opts.countdownMs) : 0;
    this.dnfTick = opts.timeLimit ? this.startTick + ticks(RACE.maxMs) : Infinity;
    this.skiers = Array.from({ length: count }, (_, i) => createSkier(this.track, START_S, opts.lanes?.[i] ?? startLane(i, count)));
    this.logs = this.skiers.map(() => []);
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

  /** Ticks since the start signal (0 during the countdown): the clock of replays and the network. */
  get raceTick() {
    return Math.max(0, this.tick - this.startTick);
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
    // slipstream from the positions before anybody moves, so the order of the skiers does not matter
    const pos = this.opts.draftFromInput ? [] : this.skiers.map((sk) => ({ s: sk.s, d: sk.d, speed: speedOf(sk) }));
    this.skiers.forEach((_, i) => {
      let inp = inputs[i] ?? NO_INPUT;
      if (!this.opts.draftFromInput) {
        const draft = pos.some((o, j) => j !== i && inSlipstream(pos[i], o, this.tuning));
        inp = { ...inp, buttons: (inp.buttons & ~BTN.draft) | (draft ? BTN.draft : 0) };
      }
      // endless riding (training, menu) keeps only what fits into a replay
      if (this.raceTick <= MAX_REPLAY_TICKS) this.logs[i][this.raceTick - 1] = packInput(inp);
      this.stepOne(i, inp, this.tick);
    });
    if (this.tick >= this.dnfTick) for (let i = 0; i < this.racers.length; i++) this.retire(i);
  }

  private stepOne(i: number, inp: SkierInput, tick: number) {
    const sk = this.skiers[i], r = this.racers[i];
    const from = { s: sk.s, d: sk.d };
    const help = this.opts.help?.[i];
    stepSkier(sk, inp, this.track, help ? { ...this.tuning, ...HELP_TUNING } : this.tuning, DT, this.line);
    if (sk.events & EV.crash && !r.finishMs && !r.dnf) r.crashes++;
    progressRacer(r, this.course, from, sk, tick, DT);
    // the first one in the finish starts the clock for the others
    if (r.events & RACE_EV.finish && this.dnfTick < Infinity) this.dnfTick = Math.min(this.dnfTick, tick + ticks(RACE.dnfAfterFirstMs));
  }

  /** A skier is out: time limit, or the connection is gone. */
  retire(i: number) {
    const r = this.racers[i];
    if (r.finishMs || r.dnf) return;
    r.dnf = true;
    r.events |= RACE_EV.dnf;
  }

  /**
   * Correction from the server (concept 6.2): the skier was in this state `raceTick` ticks after the
   * start. Everything the player did since then is ridden again on top of it.
   */
  rebase(i: number, raceTick: number, skier: SkierState, racer: RacerState) {
    this.skiers[i] = skier;
    this.racers[i] = { ...racer, startTick: this.startTick };
    for (let k = raceTick + 1; k <= this.raceTick; k++) this.stepOne(i, unpackInput(this.logs[i][k - 1] ?? 0x80), this.startTick + k);
    this.skiers[i].events = 0;
    this.racers[i].events = 0;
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

/** how far ahead the bot looks (m): tight gates need a short look */
const BOT_LOOK: Record<Discipline, number> = { abfahrt: 22, superg: 22, riesenslalom: 14 };

/**
 * A simple bot: aims at the racing line (through the gates) `look` metres ahead, tucks on the
 * straights, pushes at the start. Used by the piste tests (concept 10) and as a stand-in rider in the
 * menu background.
 */
export function botInput(sim: Sim, i: number, look = BOT_LOOK[sim.course.discipline]): SkierInput {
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
