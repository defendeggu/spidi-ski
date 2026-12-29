import {
  angleDiff, decodeInputs, DEFAULT_TUNING, makeInput, replaySim, speedOf, twistOf, unpackInput,
  type Discipline, type DraftPos, type RacerState, type Replay, type Sim, type Track, type Vec3,
} from '@spidi-ski/shared';
import type { NetRace } from '../net/netRace';
import type { Rider } from './rider';
import { poseOf, poseOfNet } from './rider';

/** A skier who is not played on this device but takes part in the race. */
export interface OtherSkier {
  readonly name: string;
  readonly color: number;
  readonly rider: Rider;
  readonly racer: Pick<RacerState, 'finishMs' | 'dnf'>;
  /** position for the standings (m along the piste, without the delay of the connection) */
  readonly s: number;
  /** fun park */
  readonly points: number;
  /** where he is shown (slipstream); null: not yet seen */
  readonly shown: DraftPos | null;
  /** raceTick with fraction; alpha: the fraction alone */
  update(dt: number, track: Track, raceTick: number, alpha: number): void;
}

/** a skier who is out is still seen for this long (s) */
const OUT_S = 1.7;

/** Skier of another device: states from the server, shown where he is by now, so contacts look right (concept 6.2). */
export class NetOther implements OtherSkier {
  s = 0;
  points = 0;
  shown: DraftPos | null = null;
  racer = { finishMs: 0, dnf: false };
  /** since he is out (s) */
  private out = 0;

  constructor(
    readonly name: string,
    readonly color: number,
    readonly rider: Rider,
    private readonly net: NetRace,
    private readonly idx: number,
  ) {
    rider.model.group.visible = false;
  }

  update(dt: number, track: Track, raceTick: number) {
    const remote = this.net.remotes.get(this.idx);
    const n = remote?.present(raceTick), latest = remote?.latest;
    if (!remote || !n || !latest) return;
    // moved ahead in a straight line: keep him on the snow
    const ground = track.heightAt(n.x, n.z).y;
    n.y = n.grounded ? ground : Math.max(ground, n.y);
    const speed = Math.hypot(n.vx, n.vy, n.vz);
    this.rider.updateSeen(dt, track, poseOfNet(n, DEFAULT_TUNING.crashMs));
    this.shown = { s: n.s, d: n.d, speed };
    this.s = n.s;
    this.points = latest.points;
    this.racer = { finishMs: latest.finishMs, dnf: latest.dnf };
    // out (three falls, gone): the server does not ride him any further, so he leaves the piste
    this.out = latest.dnf ? this.out + dt : 0;
    if (this.out > OUT_S) this.shown = null;
  }
}

export const draftPos = (sk: Parameters<typeof speedOf>[0] & { s: number; d: number }): DraftPos => ({ s: sk.s, d: sk.d, speed: speedOf(sk) });

/** Computer opponent: rides in the simulation of this device. */
export class BotSkier implements OtherSkier {
  private prev: { pos: Vec3; heading: number; yaw: number; flip: number };

  constructor(
    readonly name: string,
    readonly color: number,
    readonly rider: Rider,
    private readonly sim: () => Sim,
    /** index in the simulation */
    readonly idx: number,
  ) {
    this.prev = this.now();
  }

  private now() {
    const sk = this.sim().skiers[this.idx], { yaw, flip } = twistOf(sk);
    return { pos: { ...sk.pos }, heading: sk.heading, yaw, flip };
  }
  get racer() {
    return this.sim().racers[this.idx];
  }
  get s() {
    return this.sim().skiers[this.idx].s;
  }
  get points() {
    return this.sim().skiers[this.idx].trick?.score ?? 0;
  }
  get shown() {
    return draftPos(this.sim().skiers[this.idx]);
  }

  /** before every tick */
  beforeTick() {
    this.prev = this.now();
  }

  update(dt: number, track: Track, _raceTick: number, alpha: number) {
    const sim = this.sim(), sk = sim.skiers[this.idx], p = this.prev, now = twistOf(sk);
    const turned = (a: number, b: number) => a + angleDiff(a, b) * alpha;
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    const pos = { x: mix(p.pos.x, sk.pos.x), y: mix(p.pos.y, sk.pos.y), z: mix(p.pos.z, sk.pos.z) };
    this.rider.updateSeen(dt, track, {
      ...poseOf(sk, pos, turned(p.heading, sk.heading), sim.tuning.crashMs), yaw: turned(p.yaw, now.yaw), flip: turned(p.flip, now.flip), grab: now.grab,
    });
  }

  restart() {
    this.beforeTick();
    this.rider.reset();
  }
}

/** A replay to race against. */
export interface GhostRun extends Replay {
  name: string;
  ms: number;
}

/**
 * Ghost (concept 6.1): rides a replay in its own simulation, in step with the race. He is only seen: no
 * place in the standings, no slipstream.
 */
export class Ghost {
  private sim: Sim;
  private readonly log: number[];
  private prev: { pos: Vec3; heading: number };

  constructor(
    readonly run: GhostRun,
    readonly rider: Rider,
    private readonly trackId: string,
    private readonly discipline: Discipline,
  ) {
    this.log = decodeInputs(run.inputs) ?? [];
    this.sim = replaySim(trackId, discipline, run.lane, run.hits);
    this.prev = this.now();
  }

  private now() {
    const sk = this.sim.skiers[0];
    return { pos: { ...sk.pos }, heading: sk.heading };
  }

  /** Rides up to a race tick; after the replay he brakes. */
  update(dt: number, raceTick: number, alpha: number) {
    while (this.sim.tick < raceTick) {
      this.prev = this.now();
      const k = this.sim.tick;
      this.sim.step([k < this.log.length ? unpackInput(this.log[k]) : makeInput(0, 0, 1)]);
    }
    const sk = this.sim.skiers[0], p = this.prev;
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    const pos = { x: mix(p.pos.x, sk.pos.x), y: mix(p.pos.y, sk.pos.y), z: mix(p.pos.z, sk.pos.z) };
    this.rider.updateSeen(dt, this.sim.track, poseOf(sk, pos, p.heading + angleDiff(p.heading, sk.heading) * alpha, this.sim.tuning.crashMs));
  }

  restart() {
    this.sim = replaySim(this.trackId, this.discipline, this.run.lane, this.run.hits);
    this.prev = this.now();
    this.rider.reset();
  }
}
