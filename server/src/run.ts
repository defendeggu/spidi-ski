import {
  bodyOf, BTN, contact, decodeInputs, inSlipstream, NET, packSkier, RACE, roundJump, Sim, speedOf, ticks, unpackInput, venueById,
  type Body, type DraftPos, type Hit, type NetResult, type NetSlot, type RoomSettings,
} from '@spidi-ski/shared';

/** a skier whose inputs are missing longer than this rides on without them (ms) … */
const MAX_LAG_MS = 4000;
/** … until he is this close to the clock again (ms) */
const CATCH_UP_MS = 1000;
/** inputs may be this far ahead of the server clock (ms): inexact clocks, not faster riding */
const MAX_AHEAD_MS = 400;
/** the client saw the others up to this many ticks earlier than they really were there */
const DRAFT_LOOKBACK = 90;
/** two skiers bump into each other only if the server knows both up to about the same moment (ms) */
const MAX_HIT_LAG_MS = 700;
/** tolerance of the slipstream check (m) */
const DRAFT_SLACK = 2.5;

/**
 * One skier of a network race on the server: rides the inputs of his player with the same simulation as
 * the client (concept 6.2: the server is the referee). Times therefore never come from the client.
 */
export class Run {
  readonly sim: Sim;
  /** state after every race tick (slipstream and contacts with the others) */
  private trail: (DraftPos & Body)[] = [];
  /** contacts up to this tick are settled */
  private hitTick = 0;
  /** what the last contact did, for the message to the client */
  bumped: 'bump' | 'fall' | null = null;
  /** the client has to correct itself after this message */
  fixed = false;

  constructor(
    readonly slot: NetSlot,
    settings: RoomSettings,
  ) {
    const def = venueById(settings.trackId)!;
    this.sim = new Sim(def, 1, undefined, {
      discipline: settings.discipline, lanes: [slot.lane], help: [slot.help], ace: [slot.ace === true], draftFromInput: true,
      maxCrashes: def.park ? undefined : RACE.maxCrashes,
    });
  }

  get tick() {
    return this.sim.tick;
  }
  get racer() {
    return this.sim.racers[0];
  }
  get out() {
    return this.racer.finishMs > 0 || this.racer.dnf;
  }

  private posAt(tick: number): DraftPos | undefined {
    return this.trail[Math.min(tick, this.trail.length) - 1];
  }

  /** Was this skier somewhere in front of `me` lately? */
  leads(me: DraftPos, tick: number) {
    for (let t = tick; t > Math.max(0, tick - DRAFT_LOOKBACK); t -= 3) {
      const o = this.posAt(t);
      if (o && inSlipstream(me, o, this.sim.tuning, DRAFT_SLACK)) return true;
    }
    return false;
  }

  private step(packed: number, others: readonly Run[]) {
    const inp = unpackInput(packed);
    if (inp.buttons & BTN.draft) {
      const sk = this.sim.skiers[0];
      const me = { s: sk.s, d: sk.d, speed: speedOf(sk) };
      if (!others.some((o) => o !== this && o.leads(me, this.tick))) {
        inp.buttons &= ~BTN.draft;
        this.fixed = true;
      }
    }
    this.sim.step([inp]);
    const sk = this.sim.skiers[0];
    this.trail.push({ ...bodyOf(sk, !this.out), speed: speedOf(sk) });
    for (const o of others) if (o !== this) this.meet(o);
  }

  /**
   * Contact with another skier at the tick just ridden, if he has been there already; otherwise he looks
   * himself when he gets there. Whoever is ahead feels it a little late, at his newest tick.
   */
  private meet(o: Run) {
    const t = this.tick, there = o.trail[t - 1];
    if (!there || t <= this.hitTick || t <= o.hitTick || this.out || o.out || o.tick - t > ticks(MAX_HIT_LAG_MS)) return;
    const c = contact(this.trail[t - 1], there, t, this.sim.track, this.sim.tuning);
    if (!c) return;
    this.take(c[0]);
    o.take(c[1]);
  }

  private take(h: Hit) {
    const sk = this.sim.skiers[0], before = sk.crashTicks;
    // already on the ground: nothing more happens
    if (before) return;
    this.sim.hit(0, h);
    this.trail[this.tick - 1] = { ...bodyOf(sk, !this.out), speed: speedOf(sk) };
    this.hitTick = this.tick;
    this.fixed = true;
    this.bumped = sk.crashTicks ? 'fall' : 'bump';
  }

  /**
   * Inputs from the client, `from` = race tick of the first one. Known ticks are skipped; a gap or
   * inputs from the future are refused (returns false).
   */
  feed(from: number, data: string, clockTick: number, others: readonly Run[]) {
    const log = decodeInputs(data, NET.maxInputTicks);
    if (!log || from > this.tick + 1) return false;
    const limit = clockTick + ticks(MAX_AHEAD_MS);
    for (let i = this.tick + 1 - from; i < log.length && !this.out; i++) {
      if (this.tick >= limit) return false;
      this.step(log[i], others);
    }
    return true;
  }

  /** The player's device is silent: ride on without inputs, so nobody can stretch time. */
  catchUp(clockTick: number) {
    if (this.out || clockTick - this.tick <= ticks(MAX_LAG_MS)) return;
    const to = clockTick - ticks(CATCH_UP_MS);
    // straight on, no buttons
    while (this.tick < to && !this.out) this.step(0x80, []);
    this.fixed = true;
  }

  retire() {
    this.sim.retire(0);
  }

  snapshot() {
    return packSkier(this.sim.skiers[0], this.racer, this.tick);
  }

  result(): NetResult {
    const r = this.racer, k = this.sim.skiers[0].trick;
    return { idx: this.slot.idx, name: this.slot.name, ms: r.finishMs, dnf: !r.finishMs, splits: r.splits, missed: r.missed, crashes: r.crashes, jump: roundJump(r.bestJump), ...(k ? { points: k.score, trick: k.best?.name } : {}) };
  }
}
