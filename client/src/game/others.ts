import { DEFAULT_TUNING, speedOf, type DraftPos, type RacerState, type Track } from '@spidi-ski/shared';
import type { NetRace } from '../net/netRace';
import type { Rider } from './rider';
import { poseOfNet } from './rider';

/** A skier who is not played on this device but takes part in the race. */
export interface OtherSkier {
  readonly name: string;
  readonly color: number;
  readonly rider: Rider;
  readonly racer: Pick<RacerState, 'finishMs' | 'dnf'>;
  /** position for the standings (m along the piste, without the delay of the connection) */
  s: number;
  /** where he is shown (slipstream); null: not yet seen */
  shown: DraftPos | null;
  update(dt: number, track: Track, raceTick: number): void;
}

/** Skier of another device: states from the server, shown a little in the past (concept 6.2). */
export class NetOther implements OtherSkier {
  s = 0;
  shown: DraftPos | null = null;
  racer = { finishMs: 0, dnf: false };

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
    const n = remote?.sample(raceTick), latest = remote?.latest;
    if (!n || !latest) return;
    const speed = Math.hypot(n.vx, n.vy, n.vz);
    this.rider.updateSeen(dt, track, poseOfNet(n, DEFAULT_TUNING.crashMs));
    this.shown = { s: n.s, d: n.d, speed };
    this.s = n.s + (latest.out ? 0 : (speed * remote.delay) / 60);
    this.racer = { finishMs: latest.finishMs, dnf: latest.dnf };
  }
}

export const draftPos = (sk: Parameters<typeof speedOf>[0] & { s: number; d: number }): DraftPos => ({ s: sk.s, d: sk.d, speed: speedOf(sk) });
