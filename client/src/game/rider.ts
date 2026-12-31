import type * as THREE from 'three';
import { ticks, type Look, type NetSkier, type SkierState, type Track, type Vec3 } from '@spidi-ski/shared';
import { skiLift } from '../render/groundShape';
import type { SnowParticles } from '../render/particles';
import { SkierModel } from '../render/skierModel';
import { SkiTrail } from '../render/trails';

/** What a skier looks like at one moment, whether simulated here, sent by the server or a ghost. */
export interface RiderPose {
  pos: Vec3;
  vel: Vec3;
  heading: number;
  tuck: number;
  brake: number;
  lean: number;
  slip: number;
  grounded: boolean;
  /** progress of a fall 0..1, 0 = riding */
  crash: number;
  /** fun park: see SkierPose */
  yaw?: number;
  flip?: number;
  grab?: boolean;
}

/** What happened since the last frame. */
export interface RiderEvents {
  push?: boolean;
  /** speed into the ground (m/s) */
  land?: number;
  crash?: boolean;
  restart?: boolean;
}

/** a pole push animates this long (s) */
const PUSH_S = 0.37;
/** half distance between the runners of a sledge (m) */
const SLED_GAP = 0.17;
/** how fast the knees come back up after a landing (1/s) */
const ABSORB_DECAY = 3;
/** typical landing for skiers whose impact is not known (m/s) */
const REMOTE_IMPACT = 4;

const crashProgress = (left: number, crashMs: number) => (left > 0 ? Math.max(0.001, 1 - left / ticks(crashMs)) : 0);

export function poseOf(sk: SkierState, pos: Vec3, heading: number, crashMs: number): RiderPose {
  return { pos, vel: sk.vel, heading, tuck: sk.tuck, brake: sk.brake, lean: sk.lean, slip: sk.slip, grounded: sk.grounded, crash: crashProgress(sk.crashTicks, crashMs) };
}

export function poseOfNet(n: NetSkier, crashMs: number): RiderPose {
  return {
    pos: { x: n.x, y: n.y, z: n.z }, vel: { x: n.vx, y: n.vy, z: n.vz }, heading: n.heading,
    tuck: n.tuck, brake: n.brake, lean: n.lean, slip: n.slip, grounded: n.grounded, crash: crashProgress(n.crash, crashMs),
    yaw: n.yaw, flip: n.flip, grab: n.grab,
  };
}

/** A skier in the scene: figure, ski tracks, snow spray and the knees absorbing a landing (concept 9). */
export class Rider {
  readonly model: SkierModel;
  readonly trail: SkiTrail;
  private pushAge = 9;
  private absorb = 0;
  private grab = 0;
  private hint = -1;
  private last: RiderPose | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly snow: SnowParticles,
    /** unique per scene: carries the fractional snow grains */
    private readonly id: number,
    look: Look,
    number: number,
    /** a ghost leaves no marks in the snow and is always see-through */
    readonly ghost = false,
    /** on a Davos sledge instead of skis */
    sled = false,
  ) {
    this.model = new SkierModel(look, number, sled ? 'sled' : 'race');
    this.trail = new SkiTrail(sled ? SLED_GAP : undefined);
    scene.add(this.model.group, this.trail.mesh);
  }

  update(dt: number, track: Track, pose: RiderPose, ev: RiderEvents) {
    this.pushAge = ev.push ? 0 : this.pushAge + dt;
    this.absorb = Math.max(0, this.absorb - dt * ABSORB_DECAY);
    if (ev.land !== undefined) this.absorb = Math.max(this.absorb, Math.min(1, ev.land / 7));
    this.grab += ((pose.grab ? 1 : 0) - this.grab) * Math.min(1, dt * 12);
    // knees up for a grab and in a flip
    const balled = pose.grounded ? 0 : Math.max(this.grab * 0.9, Math.min(0.8, Math.abs(Math.sin((pose.flip ?? 0) / 2))));
    this.hint = track.locate(pose.pos.x, pose.pos.z, this.hint).i;
    const normal = track.normalAt(pose.pos.x, pose.pos.z, this.hint);
    this.model.update(pose.pos, pose.heading, normal, {
      ...pose, push: this.pushAge < PUSH_S ? this.pushAge / PUSH_S : 0, absorb: Math.max(this.absorb, balled), grab: this.grab > 0.02 ? this.grab : 0,
    }, pose.grounded ? skiLift(track, pose.pos, pose.heading, normal, this.hint) : 0);
    this.last = pose;
    if (!this.ghost) this.marks(dt, track, pose, ev);
  }

  /** Remote skiers and ghosts: landings and falls are seen from one state to the next. */
  updateSeen(dt: number, track: Track, pose: RiderPose) {
    const was = this.last;
    this.update(dt, track, pose, {
      land: was && !was.grounded && pose.grounded ? REMOTE_IMPACT : undefined,
      crash: !!was && !was.crash && pose.crash > 0,
      restart: !!was && was.crash > 0 && !pose.crash,
    });
  }

  private marks(dt: number, track: Track, p: RiderPose, ev: RiderEvents) {
    if (ev.land !== undefined) this.snow.burst(p.pos, p.vel, Math.round(4 + ev.land * 3), 1.5 + ev.land * 0.3);
    if (ev.crash) this.snow.burst(p.pos, p.vel, 90, 4);
    if (p.grounded && !p.crash && !ev.restart) this.trail.add(p.pos, p.heading);
    else this.trail.lift();
    const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
    if (!p.grounded || speed < 4) return;
    // spray from the edges: skidding and snowplough, deep snow, sliding after a fall
    const fast = Math.min(1, speed / 15);
    const loc = track.locate(p.pos.x, p.pos.z, this.hint);
    let rate = 0;
    if (p.slip > 0.15) rate += p.slip * 110 * fast;
    if (p.brake > 0.2) rate += p.brake * 70 * fast;
    if (Math.abs(loc.d) > track.widthAt(loc.s) / 2) rate += 35 * fast;
    if (p.crash) rate += 90;
    if (rate > 0) this.snow.spray(this.id, p.pos, p.vel, p.heading, rate, dt);
  }

  reset() {
    this.trail.clear();
    this.pushAge = 9;
    this.absorb = this.grab = 0;
    this.last = null;
  }

  dispose() {
    this.scene.remove(this.model.group, this.trail.mesh);
    this.trail.dispose();
    this.model.dispose();
  }
}
