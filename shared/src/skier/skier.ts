import { angleDiff, clamp, type Vec3 } from '../math';
import type { Track } from '../track/track';
import { BTN, type SkierInput } from './input';
import { dragFor, GRAVITY, KMH, type Tuning } from './tuning';

/**
 * Arcade ski physics (concept 3.2): the skier is a point with a heading on the height field of the
 * piste. Gravity pulls along the slope, the edges turn the velocity towards the skis (carving) up to a
 * grip limit, beyond it the skier skids with speed loss. Tuck lowers the air drag, the snowplough
 * brakes, the poles push off at low speed. Where the ground falls away faster than gravity pulls, the
 * skier takes off. Plain numbers only: deterministic, the same on every client and on the server.
 *
 * Yaw convention like Spidi Run: heading 0 = looking towards −Z, positive = turned left.
 */

export const EV = {
  push: 1,
  takeoff: 2,
  land: 4,
  /** touched a safety net */
  net: 8,
} as const;

export interface SkierState {
  pos: Vec3;
  vel: Vec3;
  /** direction of the skis (radians) */
  heading: number;
  /** position on the piste: arc length, lateral offset (right positive), sample index for the next search */
  s: number;
  d: number;
  hint: number;
  grounded: boolean;
  /** ticks in the air (0 on the ground) */
  airTicks: number;
  /** smoothed pose 0..1 */
  tuck: number;
  brake: number;
  /** lean into the turn −1 (left) .. 1 (right), for the figure */
  lean: number;
  /** how much the skier skids 0..1 (spray, sound, vibration) */
  slip: number;
  onPiste: boolean;
  /** ticks until the next pole push */
  pushCooldown: number;
  /** speed of the last landing into the ground (m/s), crashes use it from M2 on */
  lastImpact: number;
  /** EV bits of the last tick */
  events: number;
}

const forward = (h: number): Vec3 => ({ x: -Math.sin(h), y: 0, z: -Math.cos(h) });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);

/** Heading that looks along a horizontal direction. */
export const headingOf = (x: number, z: number) => Math.atan2(-x, -z);

export function createSkier(track: Track, s: number, d: number): SkierState {
  const p = track.pointAt(s, d);
  const t = track.tangent(s);
  const loc = track.locate(p.x, p.z);
  return {
    pos: p,
    vel: { x: 0, y: 0, z: 0 },
    heading: headingOf(t.x, t.z),
    s: loc.s,
    d: loc.d,
    hint: loc.i,
    grounded: true,
    airTicks: 0,
    tuck: 0,
    brake: 0,
    lean: 0,
    slip: 0,
    onPiste: true,
    pushCooldown: 0,
    lastImpact: 0,
    events: 0,
  };
}

export function speedOf(sk: SkierState) {
  return len(sk.vel);
}

/** One simulation tick of one skier. */
export function stepSkier(sk: SkierState, inp: SkierInput, track: Track, t: Tuning, dt: number) {
  sk.events = 0;
  const steer = clamp(inp.steer / 127, -1, 1);
  const k = Math.min(1, t.poseRate * dt);
  sk.tuck += (clamp(inp.tuck / 127, 0, 1) - sk.tuck) * k;
  sk.brake += (clamp(inp.brake / 127, 0, 1) - sk.brake) * k;
  const v = sk.vel;
  let speed = len(v);

  // --- steering: slower at high speed and in a tuck, little control in the air
  const highness = Math.min(1, speed / (t.topSpeedUpright * KMH));
  const rate = t.steerRate * (1 + (t.steerHighSpeed - 1) * highness) * (1 - t.tuckSteerLoss * sk.tuck);
  sk.heading -= steer * rate * (sk.grounded ? 1 : t.airSteer) * dt;
  if (t.assist > 0 && sk.grounded) {
    // children's help: turn gently towards the centre line 25 m ahead
    const c = track.center(sk.s + 25);
    const want = headingOf(c.x - sk.pos.x, c.z - sk.pos.z);
    sk.heading += angleDiff(sk.heading, want) * Math.min(1, t.assist * 2.5 * dt);
  }
  sk.heading = Math.atan2(Math.sin(sk.heading), Math.cos(sk.heading));

  const drag = dragFor(t.topSpeedUpright, t) + (dragFor(t.topSpeedTuck, t) - dragFor(t.topSpeedUpright, t)) * sk.tuck;

  if (sk.grounded) {
    const n = track.normalAt(sk.pos.x, sk.pos.z, sk.hint);
    // ski direction in the slope plane
    const fh = forward(sk.heading);
    const fn = dot(fh, n);
    const f = { x: fh.x - fn * n.x, y: fh.y - fn * n.y, z: fh.z - fn * n.z };
    const fl = len(f) || 1;
    f.x /= fl;
    f.y /= fl;
    f.z /= fl;

    // gravity along the slope
    v.x += GRAVITY * n.y * n.x * dt;
    v.y += (-GRAVITY + GRAVITY * n.y * n.y) * dt;
    v.z += GRAVITY * n.y * n.z * dt;

    // friction, air drag, snowplough, deep snow
    speed = len(v);
    let decel = t.snowFriction * GRAVITY * n.y + drag * speed * speed + sk.brake * t.brakeDecel;
    if (!sk.onPiste) decel += t.deepSnowDecel + t.deepSnowDrag * speed * speed;
    if (speed > 1e-6) {
      const f2 = Math.max(0, speed - decel * dt) / speed;
      v.x *= f2;
      v.y *= f2;
      v.z *= f2;
    }

    // edges: turn the velocity towards the skis up to the grip limit, beyond it skid
    speed = len(v);
    const vf = dot(v, f);
    const lat = { x: v.x - vf * f.x, y: v.y - vf * f.y, z: v.z - vf * f.z };
    const vs = len(lat);
    const grip = t.grip * (1 - t.tuckGripLoss * sk.tuck) * (1 - 0.4 * sk.brake);
    const maxDv = grip * t.gripAccel * dt;
    let slip = 0;
    if (vs <= maxDv) {
      // carving: the full speed goes where the skis point
      const dir = vf >= 0 ? 1 : -1;
      v.x = f.x * speed * dir;
      v.y = f.y * speed * dir;
      v.z = f.z * speed * dir;
    } else {
      const keep = (vs - maxDv) / vs;
      v.x = vf * f.x + lat.x * keep;
      v.y = vf * f.y + lat.y * keep;
      v.z = vf * f.z + lat.z * keep;
      // slip angle between skis and track: 20° and more is a full slide
      slip = clamp(Math.asin(clamp(vs / Math.max(1, speed), 0, 1)) / 0.35, 0, 1);
      const loss = Math.max(0, 1 - t.skidDrag * (vs / Math.max(1, speed)) * dt);
      v.x *= loss;
      v.y *= loss;
      v.z *= loss;
    }
    sk.slip += (slip - sk.slip) * Math.min(1, 10 * dt);

    // poles: push off at low speed
    speed = len(v);
    if (sk.pushCooldown > 0) sk.pushCooldown--;
    const pushMax = t.pushMaxSpeed * KMH;
    if (inp.buttons & BTN.push && sk.pushCooldown === 0 && speed < pushMax && sk.brake < 0.5) {
      const imp = t.pushImpulse * (1 - speed / pushMax);
      v.x += f.x * imp;
      v.y += f.y * imp;
      v.z += f.z * imp;
      sk.pushCooldown = Math.max(1, Math.round((t.pushIntervalMs / 1000) / dt));
      sk.events |= EV.push;
    }
  } else {
    v.y -= GRAVITY * dt;
    speed = len(v);
    if (speed > 1e-6) {
      const f2 = Math.max(0, speed - drag * 0.8 * speed * speed * dt) / speed;
      v.x *= f2;
      v.y *= f2;
      v.z *= f2;
    }
    sk.slip *= 1 - Math.min(1, 6 * dt);
  }

  // lean into the turn for the figure: steering against the speed, less while skidding
  const leanTarget = sk.grounded ? clamp(steer * Math.min(1, len(v) / 8), -1, 1) * (1 - 0.4 * sk.slip) : steer * 0.3;
  sk.lean += (leanTarget - sk.lean) * Math.min(1, 8 * dt);

  // --- move, then follow the ground or fly
  sk.pos.x += v.x * dt;
  sk.pos.y += v.y * dt;
  sk.pos.z += v.z * dt;
  let ground = track.heightAt(sk.pos.x, sk.pos.z, sk.hint);
  sk.hint = ground.loc.i;
  if (sk.grounded) {
    const n2 = track.normalAt(sk.pos.x, sk.pos.z, sk.hint);
    const vn = dot(v, n2);
    if (vn > t.liftFactor * GRAVITY * dt && sk.pos.y > ground.y) {
      sk.grounded = false;
      sk.airTicks = 1;
      sk.events |= EV.takeoff;
    } else {
      // stay on the surface, keep the speed (the normal force does no work)
      const sp = len(v);
      v.x -= vn * n2.x;
      v.y -= vn * n2.y;
      v.z -= vn * n2.z;
      const sp2 = len(v);
      if (sp2 > 1e-6) {
        v.x *= sp / sp2;
        v.y *= sp / sp2;
        v.z *= sp / sp2;
      }
      sk.pos.y = ground.y;
    }
  } else {
    sk.airTicks++;
    if (sk.pos.y <= ground.y) {
      const n2 = track.normalAt(sk.pos.x, sk.pos.z, sk.hint);
      const vn = dot(v, n2);
      sk.lastImpact = Math.max(0, -vn);
      if (vn < 0) {
        v.x -= vn * n2.x;
        v.y -= vn * n2.y;
        v.z -= vn * n2.z;
      }
      sk.pos.y = ground.y;
      sk.grounded = true;
      sk.airTicks = 0;
      sk.events |= EV.land;
    }
  }

  // --- safety nets beside the piste, start house behind, run-out at the finish
  const loc = ground.loc;
  const limit = track.netOffset(loc.s);
  const tg = track.tangent(loc.s);
  const right = { x: -tg.z, y: 0, z: tg.x };
  let moved = false;
  if (Math.abs(loc.d) > limit) {
    const side = Math.sign(loc.d);
    const push = loc.d - side * limit;
    sk.pos.x -= right.x * push;
    sk.pos.z -= right.z * push;
    const into = dot(v, right) * side;
    if (into > 0) {
      v.x -= right.x * into * side * (1 + t.netBounce);
      v.z -= right.z * into * side * (1 + t.netBounce);
      const keep = 1 - (1 - t.netSpeedKeep) * Math.min(1, into / 8);
      v.x *= keep;
      v.y *= keep;
      v.z *= keep;
      if (into > 1) sk.events |= EV.net;
    }
    // the net turns the skis along it (downhill), so nobody gets stuck pointing into it
    const along = headingOf(tg.x, tg.z);
    const diff = angleDiff(along, sk.heading);
    // right net: skis turned right of the piste direction (diff < 0) point into it, left net the opposite
    if (diff * side < 0) sk.heading -= diff * Math.min(1, t.netTurn * dt);
    moved = true;
  }
  const runout = 40;
  if (loc.beyond > runout || loc.beyond < -5) {
    const back = loc.beyond > 0 ? loc.beyond - runout : loc.beyond + 5;
    sk.pos.x -= tg.x * back;
    sk.pos.z -= tg.z * back;
    const along = v.x * tg.x + v.z * tg.z;
    if (along * back > 0) {
      v.x -= tg.x * along;
      v.z -= tg.z * along;
    }
    moved = true;
  }
  if (moved) {
    ground = track.heightAt(sk.pos.x, sk.pos.z, sk.hint);
    sk.hint = ground.loc.i;
    if (sk.grounded || sk.pos.y < ground.y) sk.pos.y = ground.y;
  }
  sk.s = ground.loc.s;
  sk.d = ground.loc.d;
  sk.onPiste = Math.abs(sk.d) <= track.widthAt(sk.s) / 2 && ground.loc.beyond <= 0;
}
