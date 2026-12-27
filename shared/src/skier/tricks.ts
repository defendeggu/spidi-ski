import { angleDiff, clamp } from '../math';
import type { Rail, Track } from '../track/track';
import { BTN, type SkierInput } from './input';
import { crash, EV, headingOf, speedOf, type SkierState } from './skier';
import { GRAVITY, type Tuning } from './tuning';

/**
 * Fun park (concept M14): spins, flips, grabs and rails for points. Works around the ski physics, so races
 * stay exactly as they are: only skiers on a piste with `park` have a TrickState. The skis fly straight
 * ahead for the physics, the turning in the air is an angle of its own on top (`spin`, `flip`).
 */
export interface TrickState {
  /** turned since the take-off (radians): spin to the right and front flip positive; on the snow the rest fades out */
  spin: number;
  flip: number;
  /** turning speed (rad/s) */
  spinV: number;
  flipV: number;
  /** the tuck was held at the take-off: it flips only after it was let go */
  tuckHeld: boolean;
  /** ticks in the air in this jump, and with a grab */
  air: number;
  grab: number;
  /** holds a ski right now (for the figure) */
  grabbing: boolean;
  /** rides backwards ("switch") */
  fakie: boolean;
  /** … and did so at the take-off */
  tookOffFakie: boolean;
  /** index of the rail he stands on, −1 = none; metres on it, and across it */
  rail: number;
  railM: number;
  railCross: number;
  score: number;
  /** how often a trick was landed in this run: repeating it gives less */
  done: Record<string, number>;
  /** the last scored or failed trick (EV.trick) */
  last: { name: string; points: number; clean: boolean } | null;
  best: { name: string; points: number } | null;
}

export const createTricks = (): TrickState => ({
  spin: 0, flip: 0, spinV: 0, flipV: 0, tuckHeld: false, air: 0, grab: 0, grabbing: false, fakie: false, tookOffFakie: false,
  rail: -1, railM: 0, railCross: 0, score: 0, done: {}, last: null, best: null,
});

/** Angles of the figure: a spin to the right turns it clockwise, riding backwards is half a turn. */
export const twistOf = (sk: Pick<SkierState, 'trick'>) =>
  sk.trick ? { yaw: (sk.trick.fakie ? Math.PI : 0) - sk.trick.spin, flip: sk.trick.flip, grab: sk.trick.grabbing } : { yaw: 0, flip: 0, grab: false };

/** Points of the fun park. */
export const TRICK_POINTS = {
  /** spin of n half turns: n·(n+1)·this; flips: n·(n+1)·this */
  spin: 50,
  flip: 200,
  /** a grab held at least this long (ms), plus so much per second */
  grab: 100,
  grabMs: 250,
  grabPerSecond: 100,
  /** a landed jump off a kicker, per metre */
  metre: 2,
  /** every further kind of trick in the same jump, and taking off backwards */
  combo: 0.25,
  switch: 0.25,
  /** landed not quite straight */
  sketchy: 0.5,
  /** the same trick for the second, third … time */
  repeat: [1, 0.5, 0.25],
  /** per metre on a rail: along it, and across */
  rail: 10,
  slide: 20,
  /** rides shorter than this do not count (m) */
  railMin: 2,
} as const;

const HALF = Math.PI, FULL = 2 * Math.PI;
const DEG = Math.PI / 180;
const near = (a: number, step: number) => Math.round(a / step) * step;
const on = (v: number) => v > 0.3 * 127;

/** Name and points of a jump, null if nothing was shown. */
export function judge(k: TrickState, dt: number, jumpM = 0): { name: string; points: number } | null {
  const halves = Math.round(Math.abs(k.spin) / HALF), flips = Math.round(Math.abs(k.flip) / FULL);
  const held = k.grab * dt * 1000, grab = held >= TRICK_POINTS.grabMs;
  const parts = (halves ? 1 : 0) + (flips ? 1 : 0) + (grab ? 1 : 0);
  const air = TRICK_POINTS.metre * jumpM;
  if (!parts) return jumpM > 0 ? { name: 'Sprung', points: air } : null;
  const flipName = flips ? `${flips > 1 ? `${flips === 2 ? 'Doppel' : 'Dreifach'}-` : ''}${k.flip > 0 ? 'Frontflip' : 'Backflip'}` : '';
  const name = [k.tookOffFakie ? 'Switch' : '', flipName, halves ? String(halves * 180) : '', grab ? 'Grab' : ''].filter(Boolean).join(' ');
  const sum = halves * (halves + 1) * TRICK_POINTS.spin + flips * (flips + 1) * TRICK_POINTS.flip + (grab ? TRICK_POINTS.grab + (held / 1000) * TRICK_POINTS.grabPerSecond : 0);
  return { name, points: air + sum * (1 + (parts - 1) * TRICK_POINTS.combo + (k.tookOffFakie ? TRICK_POINTS.switch : 0)) };
}

function score(sk: SkierState, k: TrickState, counts: boolean, name: string, points: number, clean = true) {
  // the run is over at the finish line
  if (!counts) return;
  const p = Math.round(points / 10) * 10;
  k.last = { name, points: p, clean };
  if (p > (k.best?.points ?? 0)) k.best = { name, points: p };
  k.score += p;
  sk.events |= EV.trick;
}

/** The jump is over: counts it, or the skier falls. `rail`: he landed on one, there the skis may stand across. */
function touchDown(sk: SkierState, k: TrickState, t: Tuning, dt: number, rail: boolean, counts: boolean) {
  const spinOff = k.spin - near(k.spin, HALF), flipOff = k.flip - near(k.flip, FULL);
  const off = Math.max(rail ? 0 : Math.abs(spinOff), Math.abs(flipOff)) / DEG;
  // a small hop, such as off the end of a rail, leaves no time to finish a turn
  if (off > t.trickFallDeg && t.crashes >= 0.5 && k.air * dt * 1000 >= t.trickMinMs) {
    crash(sk, t, dt);
    return false;
  }
  const clean = off <= t.trickCleanDeg;
  const shown = judge(k, dt, sk.events & EV.measured ? sk.jumpM : 0);
  // the help catches every landing, but a trick that was not finished gives nothing
  if (shown && off <= t.trickFallDeg) {
    const key = shown.name, n = k.done[key] ?? 0;
    k.done[key] = n + 1;
    const again = key === 'Sprung' ? 1 : TRICK_POINTS.repeat[Math.min(n, TRICK_POINTS.repeat.length - 1)];
    score(sk, k, counts, shown.name, shown.points * again * (clean ? 1 : TRICK_POINTS.sketchy), clean);
  }
  if (Math.round(Math.abs(k.spin) / HALF) % 2) k.fakie = !k.fakie;
  k.spin = spinOff;
  k.flip = flipOff;
  endAir(k);
  return true;
}

function endAir(k: TrickState) {
  k.spinV = k.flipV = k.grab = 0;
  k.grabbing = false;
}

/** After a fall he stands up facing forwards; the trick is lost. */
function lose(k: TrickState) {
  Object.assign(k, { spin: 0, flip: 0, fakie: false, rail: -1, railM: 0, railCross: 0 });
  endAir(k);
}

function takeOff(k: TrickState, inp: SkierInput) {
  k.tuckHeld = on(inp.tuck);
  k.tookOffFakie = k.fakie;
  k.grab = k.air = 0;
}

/** Turning in the air: a held direction turns, let go it settles so that he can land. */
function turn(k: TrickState, inp: SkierInput, t: Tuning, dt: number) {
  k.air++;
  const b = inp.buttons, bit = (x: number) => (b & x ? 1 : 0);
  if (!on(inp.tuck)) k.tuckHeld = false;
  const stickX = bit(BTN.spinR) - bit(BTN.spinL), stickY = bit(BTN.flipF) - bit(BTN.flipB);
  const spin = stickX || (Math.abs(inp.steer) > 0.3 * 127 ? inp.steer / 127 : 0);
  const flip = stickY || (on(inp.tuck) && !k.tuckHeld ? 1 : 0) - (on(inp.brake) ? 1 : 0);
  const both = spin && flip ? 0.85 : 1;
  const settle = (a: number, v: number, step: number) => {
    // on into the direction of the turn once it is well begun
    const goal = Math.abs(a - near(a, step)) < 0.02 ? near(a, step) : near(a + Math.sign(v) * step * 0.2, step);
    return clamp((goal - a) * 9, -t.trickSettle, t.trickSettle);
  };
  const rate = Math.min(1, 10 * dt);
  k.spinV += ((spin ? spin * t.spinRate * both : settle(k.spin, k.spinV, HALF)) - k.spinV) * rate;
  k.flipV += ((flip ? flip * t.flipRate * both : settle(k.flip, k.flipV, FULL)) - k.flipV) * rate;
  k.spin += k.spinV * dt;
  k.flip += k.flipV * dt;
  k.grabbing = !!(b & BTN.push);
  if (k.grabbing) k.grab++;
}

const railTop = (track: Track, r: Rail, s: number) => track.pointAt(s, r.d).y + r.height;

/** The rail a skier gets onto: rides up at its beginning, or comes down on it. */
function railAt(sk: SkierState, from: number, track: Track, t: Tuning) {
  return track.rails.findIndex((r) => {
    if (sk.s < r.start || sk.s > r.end - 1 || Math.abs(sk.d - r.d) > r.half + t.railCatch) return false;
    if (sk.grounded) return from < r.start;
    const over = sk.pos.y - railTop(track, r, sk.s);
    const tg = track.tangent(sk.s), slope = track.pointAt(sk.s + 1, r.d).y - track.pointAt(sk.s, r.d).y;
    const sinking = sk.vel.y < (sk.vel.x * tg.x + sk.vel.z * tg.z) * slope;
    return sinking && over < 0.08 && over > -0.45;
  });
}

function leaveRail(sk: SkierState, k: TrickState, inp: SkierInput, counts: boolean) {
  if (k.railM >= TRICK_POINTS.railMin) {
    const across = k.railCross > k.railM / 2;
    score(sk, k, counts, `${across ? 'Slide' : 'Grind'} ${Math.round(k.railM)} m`, (k.railM - k.railCross) * TRICK_POINTS.rail + k.railCross * TRICK_POINTS.slide);
  }
  k.rail = -1;
  k.railM = k.railCross = 0;
  takeOff(k, inp);
  sk.airTicks = 1;
  sk.events |= EV.takeoff;
}

/** One tick on a rail: he slides along it, held steers across, the jump button jumps off. */
function stepRail(sk: SkierState, k: TrickState, inp: SkierInput, track: Track, t: Tuning, dt: number, counts: boolean) {
  const r = track.rails[k.rail], pressed = inp.buttons & ~sk.prevButtons;
  sk.events = 0;
  sk.prevButtons = inp.buttons;
  if (sk.graceTicks > 0) sk.graceTicks--;
  sk.tuck += (0 - sk.tuck) * Math.min(1, t.poseRate * dt);
  sk.brake += (0 - sk.brake) * Math.min(1, t.poseRate * dt);
  sk.lean *= 1 - Math.min(1, 8 * dt);
  sk.slip = 0;
  const a = track.pointAt(sk.s, r.d), b = track.pointAt(sk.s + 1, r.d);
  const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const dir = { x: (b.x - a.x) / l, y: (b.y - a.y) / l, z: (b.z - a.z) / l };
  // never slower than walking pace, so nobody gets stuck on it
  const speed = Math.max(3, speedOf(sk) + (-GRAVITY * dir.y - GRAVITY * t.railFriction) * dt);
  sk.vel = { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed };
  sk.heading = headingOf(dir.x, dir.z);
  sk.s += (speed * dt) / l;
  sk.d = r.d;
  const p = track.pointAt(sk.s, r.d);
  sk.pos = { x: p.x, y: p.y + r.height, z: p.z };
  sk.hint = track.locate(p.x, p.z, sk.hint).i;
  sk.onPiste = true;
  const goal = Math.abs(inp.steer) > 0.3 * 127 ? (Math.sign(inp.steer) * HALF) / 2 : 0;
  k.spin += (goal - k.spin) * Math.min(1, 9 * dt);
  k.flip += (0 - k.flip) * Math.min(1, 9 * dt);
  k.railM += speed * dt;
  if (Math.abs(k.spin) > 50 * DEG) k.railCross += speed * dt;
  if (sk.s >= r.end || pressed & BTN.push) {
    leaveRail(sk, k, inp, counts);
    if (pressed & BTN.push) {
      sk.vel.y += t.railPop;
      sk.events |= EV.hop;
    }
  }
}

/** One tick of a skier in the fun park; `ride` is the tick of the ordinary physics. `counts`: still on his run. */
export function stepPark(sk: SkierState, inp: SkierInput, track: Track, t: Tuning, dt: number, counts: boolean, ride: (inp: SkierInput) => void) {
  const k = sk.trick!;
  if (k.rail >= 0) {
    if (sk.crashTicks > 0) lose(k);
    else return stepRail(sk, k, inp, track, t, dt, counts);
  }
  const from = { s: sk.s, d: sk.d }, flying = !sk.grounded && !sk.crashTicks;
  // in the air the controls turn the skier around himself, not the flight
  ride(flying ? { ...inp, steer: 0, tuck: 0, brake: 0 } : inp);
  if (sk.crashTicks > 0 || sk.events & EV.restart) return lose(k);
  if (!sk.grounded) {
    if (!flying) takeOff(k, inp);
    if (counts) turn(k, inp, t, dt);
    if (Math.hypot(sk.vel.x, sk.vel.z) > 3) sk.heading += angleDiff(sk.heading, headingOf(sk.vel.x, sk.vel.z)) * Math.min(1, 10 * dt);
  } else if (sk.events & EV.land) {
    if (!touchDown(sk, k, t, dt, false, counts)) return lose(k);
  } else {
    const rest = 1 - Math.min(1, 12 * dt);
    k.spin *= rest;
    k.flip *= rest;
  }
  const i = railAt(sk, from.s, track, t);
  if (i >= 0) {
    if (flying && !(sk.events & EV.land) && !touchDown(sk, k, t, dt, true, counts)) return lose(k);
    k.rail = i;
    k.railM = k.railCross = 0;
    sk.grounded = false;
    sk.jumpFrom = null;
    sk.events |= EV.rail;
  } else if (sk.grounded) besideRails(sk, from.d, track);
}

/** A rail cannot be ridden through from the side: he slides along it. */
function besideRails(sk: SkierState, fromD: number, track: Track) {
  for (const r of track.rails) {
    const room = r.half + 0.3;
    if (sk.s < r.start || sk.s > r.end || Math.abs(sk.d - r.d) >= room) continue;
    const side = Math.sign(fromD - r.d) || 1, p = track.pointAt(sk.s, r.d + side * room), tg = track.tangent(sk.s);
    const right = { x: -tg.z, z: tg.x }, into = sk.vel.x * right.x + sk.vel.z * right.z;
    if (into * side < 0) {
      sk.vel.x -= right.x * into;
      sk.vel.z -= right.z * into;
    }
    sk.pos = p;
    sk.d = r.d + side * room;
  }
}
