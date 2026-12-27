import {
  drawConditions, FAIR, funpark, HZ, NET, parkOrder, RACE, startLane, ticks, TRACKS,
  type ClientMsg, type NetPlayer, type NetSlot, type RoomInfo, type RoomSettings, type ServerMsg,
} from '@spidi-ski/shared';
import { Run } from './run';

/** What a room needs from a connection (tests use a stand-in). */
export interface Peer {
  readonly id: string;
  send(msg: ServerMsg): void;
}

interface Member {
  peer: Peer;
  players: NetPlayer[];
  ready: boolean;
}

/** everybody still racing gets this long after the time limit for his last inputs to arrive (ms) */
const LIMIT_GRACE_MS = 4500;
/** how often the room looks after a race (ms) */
const TICK_MS = NET.snapMs;

interface Race {
  runs: Run[];
  startAt: number;
  /** race tick at which everybody still racing is out */
  limit: number;
}

/**
 * One lobby and its race (concept 6.2). The first one is the host, chooses piste and discipline and
 * starts; if the host leaves, the next one takes over.
 */
export class Room {
  private members = new Map<string, Member>();
  private settings: RoomSettings = { trackId: TRACKS[0].id, discipline: TRACKS[0].disciplines[0], ...FAIR };
  private race: Race | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    readonly id: string,
    /** a race is over: rides for the leaderboard */
    private readonly onRace: (settings: RoomSettings, runs: readonly Run[]) => void = () => {},
    /** server time in ms */
    private readonly now: () => number = () => performance.now(),
  ) {}

  get empty() {
    return this.members.size === 0;
  }

  /** the first member still here */
  private get hostId() {
    return this.members.keys().next().value ?? '';
  }

  private get skiers() {
    let n = 0;
    for (const m of this.members.values()) n += m.players.length;
    return n;
  }

  info(): RoomInfo {
    return {
      id: this.id, host: this.members.get(this.hostId)?.players[0].name ?? '', skiers: this.skiers,
      phase: this.race ? 'race' : 'lobby', trackId: this.settings.trackId,
    };
  }

  /** Returns an error text, or null when the players are in. */
  add(peer: Peer, players: NetPlayer[]): string | null {
    if (this.skiers + players.length > NET.maxSkiers) return `Raum ${this.id} ist voll (höchstens ${NET.maxSkiers} Fahrer).`;
    this.members.set(peer.id, { peer, players, ready: false });
    this.sendRoom();
    return null;
  }

  remove(id: string) {
    if (!this.members.delete(id)) return;
    // the race goes on without him (concept 6.2)
    const race = this.race;
    if (race) {
      for (const r of race.runs) if (r.slot.owner === id) r.retire();
      if (!race.runs.some((r) => this.members.has(r.slot.owner))) this.endRace(false);
      else this.checkDone();
    }
    this.sendRoom();
  }

  handle(id: string, msg: ClientMsg) {
    const m = this.members.get(id);
    if (!m) return;
    const host = id === this.hostId;
    switch (msg.type) {
      case 'settings':
        if (!host || this.race) return;
        this.settings = msg.settings;
        this.sendRoom();
        break;
      case 'ready':
        m.ready = msg.ready;
        this.sendRoom();
        break;
      case 'start':
        if (host && !this.race) this.startRace();
        break;
      case 'abort':
        if (!host || !this.race) return;
        this.broadcast({ type: 'aborted', by: m.players[0].name });
        this.endRace(false);
        break;
      case 'input':
        this.input(m, msg.k, msg.from, msg.data);
        break;
    }
  }

  private broadcast(msg: ServerMsg) {
    for (const m of this.members.values()) m.peer.send(msg);
  }

  private sendRoom() {
    this.broadcast({
      type: 'room', id: this.id, hostId: this.hostId, phase: this.race ? 'race' : 'lobby', settings: this.settings,
      clients: [...this.members.values()].map((m) => ({
        id: m.peer.id, players: m.players, ready: m.ready, racing: !!this.race?.runs.some((r) => r.slot.owner === m.peer.id),
      })),
    });
  }

  private startRace() {
    const slots: NetSlot[] = [];
    for (const m of this.members.values())
      m.players.forEach((p, k) => slots.push({ idx: slots.length, owner: m.peer.id, k, name: p.name, help: p.help, look: p.look, ...(p.ace ? { ace: true } : {}), lane: 0 }));
    slots.forEach((s) => (s.lane = startLane(s.idx, slots.length)));
    const startAt = this.now() + NET.startDelayMs;
    this.race = { runs: slots.map((s) => new Run(s, this.settings)), startAt, limit: ticks(RACE.maxMs) };
    this.broadcast({ type: 'start', settings: { ...this.settings, ...drawConditions(this.settings, Math.random) }, startAt, slots });
    this.sendRoom();
    this.timer = setInterval(() => {
      // a bug in one room must not end the others
      try {
        this.update();
      } catch (e) {
        console.error(`[raum ${this.id}] Rennen abgebrochen:`, e);
        this.broadcast({ type: 'aborted', by: 'Server' });
        this.endRace(false);
      }
    }, TICK_MS);
  }

  private clockTick(race: Race) {
    return Math.floor(((this.now() - race.startAt) / 1000) * HZ);
  }

  private input(m: Member, k: number, from: number, data: string) {
    const race = this.race;
    const run = race?.runs.find((r) => r.slot.owner === m.peer.id && r.slot.k === k);
    if (!race || !run || run.out) return;
    run.feed(from, data, Math.min(this.clockTick(race), race.limit), race.runs);
    // others he bumped into get their new state, too
    for (const r of race.runs) if (r === run || r.fixed) this.afterRide(race, r);
  }

  /** Correction for the client, time limit after the first finish, end of the race. */
  private afterRide(race: Race, run: Run) {
    if (run.fixed) {
      const hit = run.bumped;
      run.fixed = false;
      run.bumped = null;
      this.members.get(run.slot.owner)?.peer.send({ type: 'fix', k: run.slot.k, tick: run.tick, skier: run.sim.skiers[0], racer: run.racer, ...(hit ? { hit } : {}) });
    }
    if (run.racer.finishMs) {
      const limit = run.racer.endTicks + ticks(RACE.dnfAfterFirstMs);
      if (limit < race.limit) {
        race.limit = limit;
        this.broadcast({ type: 'limit', tick: limit });
      }
    }
    this.checkDone();
  }

  /** Every NET.snapMs during a race. */
  update() {
    const race = this.race;
    if (!race) return;
    const tick = this.clockTick(race);
    for (const run of race.runs) {
      if (run.out) continue;
      run.catchUp(Math.min(tick, race.limit));
      if (tick > race.limit + ticks(LIMIT_GRACE_MS)) run.retire();
      if (run.fixed) this.afterRide(race, run);
      if (this.race !== race) return;
    }
    this.broadcast({ type: 'snap', skiers: race.runs.map((r) => r.snapshot()) });
    this.checkDone();
  }

  private checkDone() {
    if (this.race?.runs.every((r) => r.out)) this.endRace(true);
  }

  private endRace(results: boolean) {
    const race = this.race;
    if (!race) return;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.race = null;
    if (results) {
      // the last positions first, so everybody sees the last one cross the line
      this.broadcast({ type: 'snap', skiers: race.runs.map((r) => r.snapshot()) });
      const all = race.runs.map((r) => r.result());
      const list = this.settings.trackId === funpark.id
        ? parkOrder(all.map((r) => ({ points: r.points ?? 0, dnf: r.dnf }))).map((i) => all[i])
        : all.sort((a, b) => Number(a.dnf) - Number(b.dnf) || a.ms - b.ms || a.idx - b.idx);
      this.broadcast({ type: 'end', results: list });
      this.onRace(this.settings, race.runs);
    }
    for (const m of this.members.values()) m.ready = false;
    this.sendRoom();
  }

  close() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.race = null;
  }
}
