import { angleDiff, clamp, type Vec3 } from '@spidi-ski/shared';

/**
 * Cameras of a skier (concept 5.5). Pure logic without Three.js so it can be tested.
 * - chase: behind the skier along the direction of travel, distance and field of view grow with the
 *   speed (speed feel), soft follow in curves; never below the terrain behind (it is pulled up)
 * - helmet: first-person view from the helmet, looking along the skis
 * Yaw convention like the simulation: 0 = looking towards −Z, positive = turned left.
 */

export type CameraMode = 'chase' | 'helmet';

export interface ChaseTuning {
  /** distance behind and height above the feet at standstill, and their growth per m/s */
  distance: number;
  distancePerSpeed: number;
  height: number;
  heightPerSpeed: number;
  /** field of view (degrees) at standstill, growth per m/s, maximum */
  fov: number;
  fovPerSpeed: number;
  fovMax: number;
  /** how fast the yaw follows the direction of travel (1/s) */
  yawRate: number;
  /** focus spring stiffness (1/s): horizontal, vertical */
  followXZ: number;
  followY: number;
  /** minimum clearance above the terrain (m) */
  clearance: number;
  /** look at a point this far ahead of the skier (m) */
  lookAhead: number;
}

export const CHASE_TUNING: ChaseTuning = {
  distance: 4.6,
  distancePerSpeed: 0.06,
  height: 1.9,
  heightPerSpeed: 0.02,
  fov: 62,
  fovPerSpeed: 0.5,
  fovMax: 82,
  yawRate: 3.2,
  followXZ: 14,
  followY: 9,
  clearance: 1.1,
  lookAhead: 5,
};

export interface CamTarget {
  /** feet (interpolated) */
  pos: Vec3;
  vel: Vec3;
  heading: number;
  tuck: number;
  /** eyes above the snow in the helmet view and how much lower in a tuck (m); default: on skis */
  eye?: readonly [number, number];
}

const EYE_SKI = [1.62, 0.55] as const;
/** sitting on a sledge */
export const EYE_SLED = [1.12, 0.22] as const;

/** Terrain height below a point (the track's height function). */
export type GroundFn = (x: number, z: number) => number;

function spring(current: number, target: number, vel: { v: number }, k: number, dt: number) {
  const x = current - target;
  const exp = Math.exp(-k * dt);
  const temp = (vel.v + k * x) * dt;
  vel.v = (vel.v - k * temp) * exp;
  return target + (x + temp) * exp;
}

export class ChaseCamera {
  mode: CameraMode = 'chase';
  yaw: number;
  fov: number;
  focus: Vec3;
  position: Vec3 = { x: 0, y: 0, z: 0 };
  /** point the camera looks at */
  look: Vec3 = { x: 0, y: 0, z: 0 };
  private fv = { x: { v: 0 }, y: { v: 0 }, z: { v: 0 } };

  constructor(
    target: CamTarget,
    readonly t: ChaseTuning = CHASE_TUNING,
  ) {
    this.yaw = target.heading;
    this.fov = t.fov;
    this.focus = { ...target.pos };
    this.snap(target);
  }

  /** Jumps to the target without smoothing (start, restart). */
  snap(target: CamTarget) {
    this.yaw = target.heading;
    this.focus = { ...target.pos };
    this.fv = { x: { v: 0 }, y: { v: 0 }, z: { v: 0 } };
    this.place(target, 0, null);
  }

  update(dt: number, target: CamTarget, ground: GroundFn | null) {
    const t = this.t;
    const speed = Math.hypot(target.vel.x, target.vel.z);
    // follow the direction of travel when moving, the skis when (almost) standing
    const travel = speed > 2 ? Math.atan2(-target.vel.x, -target.vel.z) : target.heading;
    this.yaw += angleDiff(this.yaw, travel) * Math.min(1, t.yawRate * dt);
    this.focus.x = spring(this.focus.x, target.pos.x, this.fv.x, t.followXZ, dt);
    this.focus.z = spring(this.focus.z, target.pos.z, this.fv.z, t.followXZ, dt);
    this.focus.y = spring(this.focus.y, target.pos.y, this.fv.y, t.followY, dt);
    const fovTarget = this.mode === 'helmet' ? 78 : Math.min(t.fovMax, t.fov + speed * t.fovPerSpeed);
    this.fov += (fovTarget - this.fov) * Math.min(1, 4 * dt);
    this.place(target, speed, ground);
  }

  private place(target: CamTarget, speed: number, ground: GroundFn | null) {
    const t = this.t;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (this.mode === 'helmet') {
      const [high, lower] = target.eye ?? EYE_SKI, eye = high - target.tuck * lower;
      const hx = -Math.sin(target.heading), hz = -Math.cos(target.heading);
      this.position = { x: target.pos.x + hx * 0.15, y: target.pos.y + eye, z: target.pos.z + hz * 0.15 };
      const ahead = ground ? ground(target.pos.x + hx * 12, target.pos.z + hz * 12) : target.pos.y;
      this.look = { x: target.pos.x + hx * 12, y: Math.max(ahead + 0.8, target.pos.y - 4), z: target.pos.z + hz * 12 };
      return;
    }
    const dist = t.distance + speed * t.distancePerSpeed;
    const height = t.height + speed * t.heightPerSpeed;
    const f = this.focus;
    const pos = { x: f.x - fx * dist, y: f.y + height, z: f.z - fz * dist };
    // the slope rises behind the skier: keep clear of it
    if (ground) pos.y = Math.max(pos.y, ground(pos.x, pos.z) + t.clearance);
    this.position = pos;
    this.look = { x: f.x + fx * t.lookAhead, y: f.y + 0.9, z: f.z + fz * t.lookAhead };
  }
}

/** Splitscreen layout (concept 5.4): rects [x, y, w, h] of n viewports; two players stacked (decided 2026-12-21). */
export function viewportRects(n: number, twoSideBySide = false): [number, number, number, number][] {
  if (n <= 1) return [[0, 0, 1, 1]];
  if (n === 2) return twoSideBySide ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]];
  return [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]].slice(0, clamp(n, 3, 4)) as [number, number, number, number][];
}
