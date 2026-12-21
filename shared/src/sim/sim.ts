import { angleDiff, clamp } from '../math';
import { headingOf, createSkier, speedOf, stepSkier, type SkierState } from '../skier/skier';
import { BTN, makeInput, NO_INPUT, type SkierInput } from '../skier/input';
import { DEFAULT_TUNING, type Tuning } from '../skier/tuning';
import { buildTrack, type Track } from '../track/track';
import type { TrackDef } from '../trackSchema';

/** Fixed simulation rate (concept 7.3). */
export const HZ = 60;
export const DT = 1 / HZ;

export const ticks = (ms: number) => Math.max(1, Math.round((ms / 1000) * HZ));

/** Start position on the piste (m after the start line) and lateral spacing of several skiers. */
export const START_S = 6;
export const START_SPACING = 4;

/**
 * The simulation of one run: step(state, inputs, dt) at a fixed 60 Hz without DOM or Three.js
 * (concept 7.3). Several skiers on the same piste never collide with each other (concept 6.1).
 */
export class Sim {
  readonly track: Track;
  readonly skiers: SkierState[];
  tick = 0;

  constructor(
    readonly def: TrackDef,
    count = 1,
    /** live-tunable copy (debug overlay) */
    readonly tuning: Tuning = { ...DEFAULT_TUNING },
  ) {
    this.track = buildTrack(def);
    this.skiers = Array.from({ length: count }, (_, i) => createSkier(this.track, START_S, (i - (count - 1) / 2) * START_SPACING));
  }

  step(inputs: readonly SkierInput[]) {
    this.tick++;
    this.skiers.forEach((sk, i) => stepSkier(sk, inputs[i] ?? NO_INPUT, this.track, this.tuning, DT));
  }

  /** Puts a skier back to a position on the piste (debug, later: restart after a crash). */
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
      for (const v of [s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.vel.y, s.vel.z, s.heading, s.tuck, s.brake, s.slip, s.airTicks]) add(v);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}

/**
 * A simple bot: aims at the centre line `look` metres ahead, tucks on the straights, pushes at the
 * start. Used by the piste tests (concept 10) and as a stand-in rider in the menu background.
 */
export function botInput(sim: Sim, i: number, look = 22): SkierInput {
  const sk = sim.skiers[i];
  const c = sim.track.center(sk.s + look);
  const want = headingOf(c.x - sk.pos.x, c.z - sk.pos.z);
  const diff = angleDiff(sk.heading, want);
  const steer = clamp(-diff * 3, -1, 1);
  const straight = Math.abs(diff) < 0.08;
  return makeInput(steer, straight ? 1 : 0, 0, speedOf(sk) < 4 ? BTN.push : 0);
}
