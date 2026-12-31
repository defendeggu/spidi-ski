import { angleDiff, clamp, type Vec3 } from '../math';
import type { Track } from '../track/track';
import { BTN, type SkierInput } from './input';
import { createTricks, type TrickState } from './tricks';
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
  /** fell (landing or net) */
  crash: 16,
  /** back on the skis after a fall */
  restart: 32,
  /** take-off with a well timed pre-jump */
  jump: 64,
  /** small hop on the jump button away from a kicker */
  hop: 128,
  /** pushed off right at the start signal */
  start: 256,
  /** landed a jump off a kicker on the skis: `jumpM` is its length */
  measured: 512,
  /** bumped into another skier (a hard one is a crash, too) */
  bump: 1024,
  /** fun park: a trick was scored; got onto a rail */
  trick: 2048,
  rail: 4096,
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
  /** in the slipstream of another skier 0..1, builds up and fades */
  draft: number;
  /** speed of the last landing into the ground (m/s) */
  lastImpact: number;
  /** ticks left of a fall (0 = riding) */
  crashTicks: number;
  /** ticks after a fall in which others ride through this skier */
  graceTicks: number;
  /** ticks left in which a take-off counts as pre-jump (after a press of the jump button) */
  jumpBuffer: number;
  /** ticks left in which the push at the start signal counts (0 = over) */
  startWindow: number;
  /** jump off a kicker in progress: where the skier left the lip, null otherwise */
  jumpFrom: Vec3 | null;
  /** length of the last landed jump (m), lip to landing in a straight line */
  jumpM: number;
  /** buttons of the previous tick (to see presses) */
  prevButtons: number;
  /** fun park only, null in races */
  trick: TrickState | null;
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
    draft: 0,
    lastImpact: 0,
    crashTicks: 0,
    graceTicks: 0,
    jumpBuffer: 0,
    startWindow: 0,
    jumpFrom: null,
    jumpM: 0,
    prevButtons: 0,
    trick: track.def.park ? createTricks() : null,
    events: 0,
  };
}

export function speedOf(sk: SkierState) {
  return len(sk.vel);
}

/** What the slipstream check needs to know about a skier: position on the piste and speed (m/s). */
export interface DraftPos {
  s: number;
  d: number;
  speed: number;
}

/**
 * Does `me` ride in the slipstream of `o`? `slack` widens the zone (metres), for the server that checks
 * the claim of a client who sees the others a little late.
 */
export function inSlipstream(me: DraftPos, o: DraftPos, t: Tuning, slack = 0) {
  const min = t.draftMinSpeed * KMH;
  const gap = o.s - me.s;
  return me.speed > min && o.speed > min - slack && gap > 1 - slack && gap < t.draftLength + slack && Math.abs(o.d - me.d) < t.draftWidth + slack;
}

/**
 * One simulation tick of one skier. `line`: lateral offset of the racing line at a position, where the
 * children's help steers to (default: the centre line).
 */
export function stepSkier(sk: SkierState, inp: SkierInput, track: Track, t: Tuning, dt: number, line?: (s: number) => number) {
  sk.events = 0;
  const crashed = sk.crashTicks > 0;
  if (sk.graceTicks > 0) sk.graceTicks--;
  const pressed = inp.buttons & ~sk.prevButtons;
  sk.prevButtons = inp.buttons;
  // a fallen skier tumbles without control
  const steer = crashed ? 0 : clamp(inp.steer / 127, -1, 1);
  const k = Math.min(1, t.poseRate * dt);
  sk.tuck += ((crashed ? 0 : clamp(inp.tuck / 127, 0, 1)) - sk.tuck) * k;
  sk.brake += ((crashed ? 0 : clamp(inp.brake / 127, 0, 1)) - sk.brake) * k;
  const v = sk.vel;
  let speed = len(v);

  // --- steering: slower at high speed and in a tuck, little control in the air
  const highness = Math.min(1, speed / (t.topSpeedUpright * KMH));
  const rate = t.steerRate * (1 + (t.steerHighSpeed - 1) * highness) * (1 - t.tuckSteerLoss * sk.tuck);
  sk.heading -= steer * rate * (sk.grounded ? 1 : t.airSteer) * dt;
  if (t.assist > 0 && sk.grounded && !crashed) {
    // children's help: turn gently towards the racing line some metres ahead
    const at = sk.s + t.assistLook;
    const c = line ? track.pointAt(at, line(at)) : track.center(at);
    const want = headingOf(c.x - sk.pos.x, c.z - sk.pos.z);
    sk.heading += angleDiff(sk.heading, want) * Math.min(1, t.assist * t.assistRate * dt);
  }
  sk.heading = Math.atan2(Math.sin(sk.heading), Math.cos(sk.heading));

  sk.draft += ((inp.buttons & BTN.draft && !crashed ? 1 : 0) - sk.draft) * Math.min(1, t.draftRate * dt);
  const drag = (dragFor(t.topSpeedUpright, t) + (dragFor(t.topSpeedTuck, t) - dragFor(t.topSpeedUpright, t)) * sk.tuck) * (1 - t.draftDrag * sk.draft);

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

    // friction, air drag, snowplough, deep snow, sliding on the body after a fall
    speed = len(v);
    let decel = t.snowFriction * GRAVITY * n.y + drag * speed * speed + sk.brake * t.brakeDecel;
    if (!sk.onPiste) decel += t.deepSnowDecel + t.deepSnowDrag * speed * speed;
    if (crashed) decel += t.crashDecel;
    if (speed > 1e-6) {
      const f2 = Math.max(0, speed - decel * dt) / speed;
      v.x *= f2;
      v.y *= f2;
      v.z *= f2;
    }

    // edges: turn the velocity towards the skis up to the grip limit, beyond it skid
    speed = len(v);
    if (!crashed) {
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

      // poles: push off at low speed, standing up
      speed = len(v);
      if (sk.pushCooldown > 0) sk.pushCooldown--;
      const pushMax = t.pushMaxSpeed * KMH;
      if (inp.buttons & BTN.push && sk.pushCooldown === 0 && speed < pushMax && sk.brake < 0.5 && sk.tuck <= t.pushTuckMax) {
        const imp = t.pushImpulse * (1 - speed / pushMax);
        v.x += f.x * imp;
        v.y += f.y * imp;
        v.z += f.z * imp;
        sk.pushCooldown = Math.max(1, Math.round((t.pushIntervalMs / 1000) / dt));
        sk.events |= EV.push;
      }

      // push at the start signal: the sooner after it the stronger, too early gives nothing
      if (sk.startWindow > 0) {
        if (inp.buttons & BTN.early) sk.startWindow = 0;
        else if (pressed & BTN.push) {
          const imp = (t.startPush * sk.startWindow * dt * 1000) / t.startPushMs;
          v.x += f.x * imp;
          v.y += f.y * imp;
          v.z += f.z * imp;
          sk.startWindow = 0;
          sk.events |= EV.start;
        } else sk.startWindow--;
      }

      // jump button: just before a kicker's lip it arms the pre-jump, elsewhere a fast skier hops
      if (sk.jumpBuffer > 0) sk.jumpBuffer--;
      if (pressed & BTN.push && speed >= pushMax) {
        const window = t.preJumpMs / 1000;
        if (t.preJumpBoost > 0 && track.lipAhead(sk.s, speed * window + 1, sk.d)) {
          sk.jumpBuffer = Math.max(1, Math.round((2 * window) / dt));
        } else if (t.hopSpeed > 0) {
          v.x += n.x * t.hopSpeed;
          v.y += n.y * t.hopSpeed;
          v.z += n.z * t.hopSpeed;
          sk.grounded = false;
          sk.airTicks = 1;
          sk.events |= EV.hop | EV.takeoff;
        }
      }
    } else {
      sk.slip += (1 - sk.slip) * Math.min(1, 10 * dt);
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
  const overLip = track.lipCrossed(sk.s, ground.loc.s, ground.loc.d);
  if (sk.grounded) {
    const n2 = track.normalAt(sk.pos.x, sk.pos.z, sk.hint);
    const vn = dot(v, n2);
    // off a kicker's lip, or the ground falls away faster than gravity pulls
    if (overLip || (vn > t.liftFactor * GRAVITY * dt && sk.pos.y > ground.y && realJump(sk, track, t))) {
      sk.grounded = false;
      sk.airTicks = 1;
      sk.events |= EV.takeoff;
      if (sk.jumpBuffer > 0) {
        // pre-jump: pop off the lip
        v.x += n2.x * t.preJumpBoost;
        v.y += n2.y * t.preJumpBoost;
        v.z += n2.z * t.preJumpBoost;
        sk.jumpBuffer = 0;
        sk.events |= EV.jump;
      }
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
    if (sk.pos.y <= ground.y && track.lipAhead(ground.loc.s, 0.5, ground.loc.d)) {
      // still above the last bit of a kicker's ramp: glide on to the lip
      sk.pos.y = ground.y;
    } else if (sk.pos.y <= ground.y) {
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
      if (!crashed) {
        // skis across the direction of flight cost speed, too far across or too hard a landing: fall
        const angle = landingAngle(sk);
        if (t.crashes >= 0.5 && (sk.lastImpact > t.crashImpact || angle > t.crashAngleDeg)) crash(sk, t, dt);
        else if (angle > t.landLossDeg) {
          const f = 1 - t.landLossMax * Math.min(1, (angle - t.landLossDeg) / Math.max(1, t.crashAngleDeg - t.landLossDeg));
          v.x *= f;
          v.y *= f;
          v.z *= f;
        }
      }
    }
  }

  // jump length: from the lip to where the skis touch the snow; a fall does not count
  if (overLip && !crashed && !sk.grounded) sk.jumpFrom = { ...sk.pos };
  if (sk.events & EV.land && sk.jumpFrom) {
    if (sk.crashTicks === 0) {
      const a = sk.jumpFrom;
      sk.jumpM = Math.hypot(sk.pos.x - a.x, sk.pos.y - a.y, sk.pos.z - a.z);
      sk.events |= EV.measured;
    }
    sk.jumpFrom = null;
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
      if (into > t.netCrashSpeed && t.crashes >= 0.5 && sk.crashTicks === 0) crash(sk, t, dt);
    }
    // the net turns the skis along it (downhill), so nobody gets stuck pointing into it
    const along = headingOf(tg.x, tg.z);
    const diff = angleDiff(along, sk.heading);
    // right net: skis turned right of the piste direction (diff < 0) point into it, left net the opposite
    if (diff * side < 0) sk.heading -= diff * Math.min(1, t.netTurn * dt);
    moved = true;
  }
  // behind the finish the net closes in a half circle; it catches everybody without a fall
  const round = track.runout, over = loc.beyond - round.centre;
  const far = Math.hypot(loc.d, over);
  if (loc.beyond > 0 && over > 0 && far > round.radius) {
    // away from the middle of the circle
    const nx = (right.x * loc.d + tg.x * over) / far, nz = (right.z * loc.d + tg.z * over) / far;
    sk.pos.x -= nx * (far - round.radius);
    sk.pos.z -= nz * (far - round.radius);
    const into = v.x * nx + v.z * nz;
    if (into > 0) {
      v.x -= nx * into;
      v.z -= nz * into;
      if (into > 1) sk.events |= EV.net;
    }
    moved = true;
  }
  if (loc.beyond < -5) {
    const back = loc.beyond + 5;
    sk.pos.x -= tg.x * back;
    sk.pos.z -= tg.z * back;
    const along = v.x * tg.x + v.z * tg.z;
    if (along < 0) {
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

  // after a fall: back on the skis, on the piste, along the fall line
  if (crashed && sk.crashTicks > 0) {
    if (sk.crashTicks > 1 || sk.grounded) sk.crashTicks--;
    if (sk.crashTicks === 0) {
      restart(sk, track, t);
      sk.graceTicks = Math.max(1, Math.round(t.bumpGraceMs / 1000 / dt));
    }
  }
}

/**
 * Would leaving the ground here become a real jump? Rides the flight ahead: if the skis stay close to the
 * snow, the legs swallow the wave. Without this a skier flickers between riding and flying on bumpy ground.
 */
function realJump(sk: SkierState, track: Track, t: Tuning) {
  const T = t.liftLookMs / 1000;
  const { pos: p, vel: v } = sk;
  const y = p.y + v.y * T - (GRAVITY * T * T) / 2;
  return y - track.heightAt(p.x + v.x * T, p.z + v.z * T, sk.hint).y >= t.liftGap;
}

/** Angle (degrees) between the skis and the horizontal direction of travel. */
function landingAngle(sk: SkierState) {
  const hv = Math.hypot(sk.vel.x, sk.vel.z);
  if (hv < 3) return 0;
  const f = forward(sk.heading);
  return (Math.acos(clamp((f.x * sk.vel.x + f.z * sk.vel.z) / hv, -1, 1)) * 180) / Math.PI;
}

/** A gate pole was hit or brushed: fall, or some speed lost (always only speed with the falls switched off). */
export function hitPole(sk: SkierState, t: Tuning, dt: number, hit: boolean) {
  if (hit && t.crashes >= 0.5) return crash(sk, t, dt);
  sk.vel.x *= t.poleSpeedKeep;
  sk.vel.y *= t.poleSpeedKeep;
  sk.vel.z *= t.poleSpeedKeep;
}

export function crash(sk: SkierState, t: Tuning, dt: number) {
  sk.crashTicks = Math.max(1, Math.round(t.crashMs / 1000 / dt));
  sk.jumpBuffer = 0;
  sk.jumpFrom = null;
  sk.events = (sk.events & ~EV.measured) | EV.crash;
}

function restart(sk: SkierState, track: Track, t: Tuning) {
  const s = clamp(sk.s, 0, track.length);
  const room = Math.max(0, track.widthAt(s) / 2 - 4);
  const d = clamp(sk.d, -room, room);
  const p = track.pointAt(s, d);
  const tg = track.tangent(s);
  const loc = track.locate(p.x, p.z, sk.hint);
  sk.pos = p;
  sk.heading = headingOf(tg.x, tg.z);
  sk.vel = { x: tg.x * t.restartSpeed, y: 0, z: tg.z * t.restartSpeed };
  sk.s = loc.s;
  sk.d = loc.d;
  sk.hint = loc.i;
  sk.grounded = true;
  sk.airTicks = 0;
  sk.slip = 0;
  sk.lean = 0;
  sk.onPiste = true;
  sk.events |= EV.restart;
}
