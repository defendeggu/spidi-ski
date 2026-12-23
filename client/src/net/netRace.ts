import {
  clamp, encodeInputs, HZ, NET, RemoteSkier, unpackSkier,
  type NetSlot, type RoomSettings, type ServerMsg, type Sim,
} from '@spidi-ski/shared';
import type { Net } from './net';

type Start = Extract<ServerMsg, { type: 'start' }>;
type Fix = Extract<ServerMsg, { type: 'fix' }>;

/** the own clock moves towards a better estimate this fast (ms per frame), so skiers never jump */
const SLEW_MS = 0.5;

/**
 * Network side of a running race: the common clock, sending the own inputs, the skiers of the others and
 * corrections by the server.
 */
export class NetRace {
  readonly settings: RoomSettings;
  /** everybody in the race, in the order of their numbers */
  readonly slots: NetSlot[];
  readonly own: NetSlot[];
  readonly others: NetSlot[];
  readonly remotes = new Map<number, RemoteSkier>();
  /** corrections received (debug overlay) */
  fixes = 0;
  private limit = Infinity;
  private pending: Fix[] = [];
  private sent: number[];
  private offset: number;
  private raceTick = 0;
  private stop: () => void;

  constructor(
    readonly net: Net,
    private readonly start: Start,
  ) {
    this.settings = start.settings;
    this.slots = start.slots;
    this.own = start.slots.filter((s) => s.owner === net.id);
    this.others = start.slots.filter((s) => s.owner !== net.id);
    this.others.forEach((s) => this.remotes.set(s.idx, new RemoteSkier()));
    this.sent = this.own.map(() => 0);
    this.offset = net.clock.offset;
    this.stop = net.on((m) => {
      if (m.type === 'snap') m.skiers.forEach((row, idx) => this.remotes.get(idx)?.push(unpackSkier(row), this.raceTick));
      else if (m.type === 'limit') this.limit = m.tick;
      else if (m.type === 'fix') this.pending.push(m);
    });
  }

  /** Tick (with fraction) the simulation should have reached now; the countdown is part of it. */
  simTick(sim: Sim) {
    this.offset += clamp(this.net.clock.offset - this.offset, -SLEW_MS, SLEW_MS);
    const t = ((performance.now() + this.offset - this.start.startAt) / 1000) * HZ;
    this.raceTick = Math.max(0, t);
    return Math.max(0, sim.startTick + t);
  }

  /**
   * Applies corrections that belong to ticks already ridden, and the time limit. `onHit`: an own skier
   * collided with somebody, which only the server decides.
   */
  correct(sim: Sim, onHit: (k: number, hit: 'bump' | 'fall') => void) {
    if (this.limit < Infinity) sim.dnfTick = sim.startTick + this.limit;
    this.pending = this.pending.filter((f) => {
      if (f.tick > sim.raceTick) return true;
      sim.rebase(f.k, f.tick, f.skier, f.racer);
      this.sent[f.k] = Math.max(this.sent[f.k], f.tick);
      this.fixes++;
      if (f.hit) onHit(f.k, f.hit);
      return false;
    });
  }

  /** Sends what the own skiers did since the last time. */
  sendInputs(sim: Sim) {
    this.own.forEach((slot, i) => {
      const log = sim.logs[i];
      if (log.length - this.sent[i] < NET.inputEvery) return;
      for (let from = this.sent[i]; from < log.length; from += NET.maxInputTicks)
        this.net.send({ type: 'input', k: slot.k, from: from + 1, data: encodeInputs(log.slice(from, from + NET.maxInputTicks)) });
      this.sent[i] = log.length;
    });
  }

  dispose() {
    this.stop();
  }
}
