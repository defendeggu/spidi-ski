import { clamp } from '../math';
import { buildCourse, createRacer, crossingAt, lineOffset, panelDistance, progressRacer, RACE, RACE_EV, type Course, type RacerState } from '../race/race';
import { EV, hitPole, createSkier, inSlipstream, speedOf, stepSkier, type SkierState } from '../skier/skier';
import { stepPark } from '../skier/tricks';
import { applyHit, bodyOf, contact, type Hit } from '../skier/contact';
import { BTN, NO_INPUT, packInput, unpackInput, type SkierInput } from '../skier/input';
import { MAX_REPLAY_TICKS } from '../replay';
import { ACE_SLED_TUNING, ACE_TUNING, HELP_TUNING, tuningFor, type Tuning } from '../skier/tuning';
import { buildTrack, type Track } from '../track/track';
import { isSled, type Discipline, type TrackDef } from '../trackSchema';

/** Fixed simulation rate (concept 7.3). */
export const HZ = 60;
export const DT = 1 / HZ;

export const ticks = (ms: number) => Math.max(1, Math.round((ms / 1000) * HZ));

/** Start position on the piste (m after the start line) and lateral spacing of several skiers. */
export const START_S = 3;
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
  /** the faster rider (ACE_TUNING) per skier */
  ace?: readonly boolean[];
  /** take the slipstream from the inputs (replays, network) instead of the other skiers in this simulation */
  draftFromInput?: boolean;
  /** contacts of each skier from outside (replays); together with draftFromInput nobody bumps into anybody by himself */
  hits?: readonly (readonly Hit[])[];
  /** the last ones are computer opponents: they do not start the clock for the players */
  bots?: number;
  /** a player is out after this many falls: the rescue helicopter comes (every race but the World Cup and the fun park) */
  maxCrashes?: number;
  /** race: who is too slow is out (RACE.dnfAfterFirstMs, RACE.maxMs), so every race ends */
  timeLimit?: boolean;
}

/**
 * The simulation of one run: step(state, inputs, dt) at a fixed 60 Hz without DOM or Three.js
 * (concept 7.3). Skiers in the same simulation bump into each other (contact.ts, concept 6.1).
 */
export class Sim {
  readonly track: Track;
  /** live-tunable copy (debug overlay) */
  readonly tuning: Tuning;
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
  /** contacts of each skier since the start signal: what a replay needs besides the inputs */
  readonly hits: Hit[][];
  /** pushed too early, just before the start signal */
  private readonly early: boolean[];
  private readonly line = (s: number) => lineOffset(this.course, s);

  constructor(
    readonly def: TrackDef,
    count = 1,
    tuning?: Tuning,
    readonly opts: SimOptions = {},
  ) {
    this.track = buildTrack(def);
    this.course = buildCourse(this.track, opts.discipline ?? def.disciplines[0] ?? 'abfahrt');
    this.tuning = tuning ?? tuningFor(def, this.course.discipline);
    this.startTick = opts.countdownMs ? ticks(opts.countdownMs) : 0;
    this.dnfTick = opts.timeLimit ? this.startTick + ticks(RACE.maxMs) : Infinity;
    this.skiers = Array.from({ length: count }, (_, i) => createSkier(this.track, START_S, opts.lanes?.[i] ?? startLane(i, count)));
    for (const sk of this.skiers) sk.startWindow = ticks(this.tuning.startPushMs);
    this.early = this.skiers.map(() => false);
    this.logs = this.skiers.map(() => []);
    this.hits = this.skiers.map(() => []);
    this.racers = this.skiers.map(() => createRacer(this.startTick));
  }

  /** Did a skier push too early, just before the start signal? */
  startedEarly(i: number) {
    return this.early[i];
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
      this.skiers.forEach((sk, i) => {
        sk.events = 0;
        if (left < ticks(this.tuning.startEarlyMs) && (inputs[i]?.buttons ?? 0) & BTN.push) this.early[i] = true;
      });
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
      if (this.raceTick === 1 && this.early[i]) inp = { ...inp, buttons: inp.buttons | BTN.early };
      // endless riding (training, menu) keeps only what fits into a replay
      if (this.raceTick <= MAX_REPLAY_TICKS) this.logs[i][this.raceTick - 1] = packInput(inp);
      this.stepOne(i, inp, this.tick);
    });
    if (this.opts.draftFromInput) this.opts.hits?.forEach((list, i) => list.forEach((h) => h[0] === this.raceTick && this.hit(i, h)));
    else this.contacts();
    if (this.tick >= this.dnfTick) for (let i = 0; i < this.racers.length; i++) this.retire(i);
  }

  /** Still racing, not through the finish and not out? Only these can be hit. */
  racing(i: number) {
    return !this.racers[i].finishMs && !this.racers[i].dnf;
  }

  private contacts() {
    // all from the same moment, so the order of the skiers does not matter
    const bodies = this.skiers.map((sk, i) => bodyOf(sk, this.racing(i)));
    const all: [number, Hit][] = [];
    for (let i = 1; i < bodies.length; i++)
      for (let j = 0; j < i; j++) {
        const c = contact(bodies[i], bodies[j], this.raceTick, this.track, this.tuning);
        if (c) all.push([i, c[0]], [j, c[1]]);
      }
    for (const [i, h] of all) this.hit(i, h);
  }

  /** A contact of skier i, after the tick just ridden. */
  hit(i: number, h: Hit) {
    const sk = this.skiers[i], before = sk.crashTicks;
    this.hits[i].push([this.raceTick, h[1], h[2], h[3], h[4], h[5], h[6]]);
    applyHit(sk, h, this.track, this.tuningOf(i), DT);
    if (!before && sk.crashTicks && this.racing(i)) this.fell(i);
  }

  /** Counts a fall of somebody still racing. */
  private fell(i: number) {
    this.racers[i].crashes++;
    if (this.hurt(i)) this.retire(i);
  }

  /** Has a player fallen too often to go on? Computer opponents always go on. */
  hurt(i: number) {
    return i < this.skiers.length - (this.opts.bots ?? 0) && this.racers[i].crashes >= (this.opts.maxCrashes ?? Infinity);
  }

  /** the values that hold for skier i */
  private tuningOf(i: number): Tuning {
    const help = this.opts.help?.[i], ace = this.opts.ace?.[i];
    return help || ace ? { ...this.tuning, ...(ace ? (isSled(this.course.discipline) ? ACE_SLED_TUNING : ACE_TUNING) : {}), ...(help ? HELP_TUNING : {}) } : this.tuning;
  }

  private stepOne(i: number, inp: SkierInput, tick: number) {
    const sk = this.skiers[i], r = this.racers[i];
    const from = { s: sk.s, d: sk.d };
    const racing = !r.finishMs && !r.dnf;
    const t = this.tuningOf(i);
    const ride = (x: SkierInput) => stepSkier(sk, x, this.track, t, DT, this.line);
    if (sk.trick) stepPark(sk, inp, this.track, t, DT, racing, ride);
    else ride(inp);
    const gate = r.nextGate;
    progressRacer(r, this.course, from, sk, tick, DT);
    if (sk.crashTicks === 0 && !(sk.events & EV.restart) && sk.pos.y - this.track.heightAt(sk.pos.x, sk.pos.z, sk.hint).y < t.poleHeight) {
      for (let k = gate; k < r.nextGate; k++) {
        const g = this.course.gates[k];
        // a teleport over several gates touches none
        const gap = from.s < g.s && sk.s - from.s < 5 ? panelDistance(g, crossingAt(g.s, from, sk)) : Infinity;
        if (gap > t.poleBrush) continue;
        const hit = gap <= t.poleHit;
        r.events |= hit ? RACE_EV.hook : RACE_EV.brush;
        hitPole(sk, t, DT, hit);
      }
    }
    if (racing && sk.events & EV.crash) this.fell(i);
    if (racing && sk.events & EV.measured) r.bestJump = Math.max(r.bestJump, sk.jumpM);
    // the first one in the finish starts the clock for the others
    if (r.events & RACE_EV.finish && this.dnfTick < Infinity && i < this.skiers.length - (this.opts.bots ?? 0)) this.dnfTick = Math.min(this.dnfTick, tick + ticks(RACE.dnfAfterFirstMs));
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
    for (const r of this.racers) for (const v of [r.nextGate, r.missed, r.finishMs, r.bestJump]) add(v);
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}
