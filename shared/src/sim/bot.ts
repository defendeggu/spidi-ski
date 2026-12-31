import { angleDiff, clamp } from '../math';
import { lineCurvature, lineOffset } from '../race/race';
import { BTN, makeInput, type SkierInput } from '../skier/input';
import { headingOf, speedOf } from '../skier/skier';
import { DEFAULT_TUNING, type Tuning } from '../skier/tuning';
import { isSled, type Discipline } from '../trackSchema';
import { HZ, type Sim } from './sim';

/** Computer opponents (concept M8): the same physics as the players, only the skill differs. */
export type BotLevel = 'leicht' | 'mittel' | 'stark';
export const BOT_LEVELS: readonly BotLevel[] = ['leicht', 'mittel', 'stark'];
export const MAX_BOTS = 3;

export interface BotSkill {
  /** deepest tuck 0..1 */
  tuck: number;
  /** up to this much less tuck, different for every opponent */
  formLoss: number;
  /** it brakes when the turn ahead needs more than this sideways (m/s²) */
  dare: number;
  /** push this long after the start signal (ms) */
  reactionMs: number;
  /** swings around the racing line: part of the gate width, over this many metres */
  wobble: number;
  wobbleLength: number;
  /** mistakes: looked for in every section of this many metres, with this probability, one lasts `slipMs` */
  slipEvery: number;
  slipChance: number;
  slipMs: number;
}

/** Clean and fast: measures the pistes (tests, medal times) and rides behind the menu. */
export const REFERENCE_BOT: BotSkill = { tuck: 1, formLoss: 0, dare: 12, reactionMs: 0, wobble: 0, wobbleLength: 100, slipEvery: 100, slipChance: 0, slipMs: 0 };

export const BOT_SKILLS: Record<BotLevel, BotSkill> = {
  leicht: { tuck: 0.3, formLoss: 0.5, dare: 9, reactionMs: 420, wobble: 0.14, wobbleLength: 90, slipEvery: 160, slipChance: 0.5, slipMs: 900 },
  mittel: { tuck: 0.7, formLoss: 0.2, dare: 11, reactionMs: 260, wobble: 0.09, wobbleLength: 110, slipEvery: 220, slipChance: 0.35, slipMs: 700 },
  stark: { tuck: 1, formLoss: 0.12, dare: 14, reactionMs: 120, wobble: 0.04, wobbleLength: 130, slipEvery: 350, slipChance: 0.2, slipMs: 400 },
};

/** gives way to skiers up to this far ahead (m), who are closer than this to its line (m); keeps this far from a gate pole (m) */
const GIVE_WAY = { ahead: 14, behind: 2, side: 2.2, pole: 1.7, brakeGap: 3.5 } as const;
/** nobody reacts alike: up to this much later, so equal ones do not ride abreast into the first gate */
const STAGGER = 4;
/** opponents spread over this part of the room in a gate, so they do not all ride the same line */
const SPREAD = 0.45;
/** … and close up in a bend: half as far apart at this radius (m) */
const SPREAD_BEND = 90;

/** Room for another skier: how far to move aside (m, right positive), and whether to slow down behind him. */
export function giveWay(sim: Sim, i: number) {
  const me = sim.skiers[i], v = speedOf(me);
  let aside = 0, brake = 0;
  sim.skiers.forEach((o, j) => {
    if (j === i || !sim.racing(j) || o.crashTicks > 0 || o.graceTicks > 0) return;
    const gap = o.s - me.s, off = me.d - o.d;
    if (gap < -GIVE_WAY.behind || gap > GIVE_WAY.ahead || Math.abs(off) > GIVE_WAY.side) return;
    const near = 1 - Math.max(0, gap) / GIVE_WAY.ahead;
    aside += (off === 0 ? (i > j ? 1 : -1) : Math.sign(off)) * (GIVE_WAY.side - Math.abs(off)) * near;
    // riding up from behind: the faster, the earlier
    const closing = v - speedOf(o);
    if (gap > 0 && closing > 0 && gap < GIVE_WAY.brakeGap + closing) brake = Math.max(brake, Math.min(1, closing / 3));
  });
  return { aside, brake };
}

/** how far ahead the bot looks (m): tight gates need a short look */
const BOT_LOOK: Record<Discipline, number> = { abfahrt: 22, superg: 20, riesenslalom: 14, schlitten: 18 };
/** close to a gate it aims at the gate itself, at least this far ahead (m) */
const MIN_LOOK = 8;
/** the skis point this far away from the target (radians): stand up */
const TUCK_ANGLE = 0.08;
/** full braking this much above the sideways acceleration the bot dares (m/s²) */
const TURN_FULL = 10;

/** what the edges hold, compared with skis: a sledge holds less, so it dares less */
const hold = (t: Tuning) => (t.grip * t.gripAccel) / (DEFAULT_TUNING.grip * DEFAULT_TUNING.gripAccel);

/** it sees bends this far ahead (m), looks every so many metres, and counts on at least this much braking (m/s²) */
const BEND = { far: 130, step: 6, minBrake: 1.2, brake: 6 } as const;

/** it stands up when the line bends within this time (s), at least this far ahead (m), more than this part of what the edges hold in a tuck */
const STAND = { time: 0.7, min: 8, part: 0.85 } as const;

/** Bends of the way down (1/m): on skis the racing line through the gates, on a sledge the piste. */
const bendAt = (sim: Sim, s: number) => {
  const list = isSled(sim.course.discipline) ? sim.track.curvature : lineCurvature(sim.track, sim.course);
  return Math.abs(list[Math.min(list.length - 1, Math.round(s))]);
};

/** Would a tuck slide out of the line soon? */
function mustStand(sim: Sim, s: number, speed: number) {
  if (isSled(sim.course.discipline)) return false;
  const t = sim.tuning, holds = t.grip * t.gripAccel * (1 - t.tuckGripLoss) * STAND.part;
  for (let d = 0, far = Math.max(STAND.min, speed * STAND.time); d <= far; d += 4) if (bendAt(sim, s + d) * speed * speed > holds) return true;
  return false;
}

/** How much too fast (m/s) for a bend ahead, as braking on this slope needs its time. */
function tooFast(sim: Sim, s: number, speed: number, dare: number) {
  const t = sim.track, here = t.center(s).y;
  let over = 0;
  for (let d = BEND.step; d <= BEND.far && s + d < sim.course.finishS; d += BEND.step) {
    const k = bendAt(sim, s + d);
    if (k < 0.004) continue;
    const grade = (here - t.center(s + d).y) / d;
    const slow = Math.max(BEND.minBrake, BEND.brake - 9.81 * grade);
    over = Math.max(over, speed - Math.sqrt(dare / k + 2 * slow * d));
  }
  return over;
}

/** Repeatable random number 0..1 from three integers. */
export function chance(a: number, b: number, c: number) {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * What the bot presses for skier i: it aims at the racing line (through the gates) some metres ahead,
 * tucks where it runs straight, brakes where it gets tight. `seed` varies its line and its mistakes.
 */
export function botInput(sim: Sim, i: number, look = BOT_LOOK[sim.course.discipline], skill: BotSkill = REFERENCE_BOT, seed = 0): SkierInput {
  if (sim.waiting) return makeInput(0);
  const sk = sim.skiers[i], course = sim.course;
  const gate = course.gates[sim.racers[i].nextGate];
  const ahead = sk.s + Math.max(MIN_LOOK, gate && gate.s < sk.s + look ? Math.max(gate.s - sk.s, look / 2) : look);
  const width = gate?.width ?? 0;
  const swing = skill.wobble * width * Math.sin((ahead / skill.wobbleLength + chance(seed, i, 0)) * 2 * Math.PI);
  // not every day is the same
  const form = 1 - skill.formLoss * chance(seed, i, -7);
  // among others: an own line within the gate, and out of the way of whoever is close
  const crowd = sim.skiers.length > 1 ? giveWay(sim, i) : null;
  const room = Math.max(0, width / 2 - GIVE_WAY.pole);
  const bent = 1 + Math.abs(sim.track.curvature[Math.min(sim.track.n - 1, Math.round(ahead))]) * SPREAD_BEND;
  const own = crowd && skill.wobble ? ((chance(seed, i, 1) * 2 - 1) * room * SPREAD) / bent : 0;
  let line = lineOffset(course, ahead) + (crowd ? clamp(swing + own + crowd.aside, -room, room) : swing);
  // the racing line runs close to the inner pole: right at the gate its own line keeps clear of both
  if (gate && !isSled(course.discipline) && Math.abs(gate.s - ahead) < MIN_LOOK) line = clamp(line, gate.d - room, gate.d + room);
  const c = sim.track.pointAt(ahead, line);
  // in the air: skis along the flight for a clean landing
  const want = sk.grounded ? headingOf(c.x - sk.pos.x, c.z - sk.pos.z) : headingOf(sk.vel.x, sk.vel.z);
  const diff = angleDiff(sk.heading, want);
  const off = Math.abs(diff);
  // the turn onto the target and the one behind it, at the speed of now
  const speed = speedOf(sk), dist = ahead - sk.s, far = ahead + look;
  const next = sim.track.pointAt(far, lineOffset(course, far));
  const bend = Math.abs(angleDiff(headingOf(c.x - sk.pos.x, c.z - sk.pos.z), headingOf(next.x - c.x, next.z - c.z)));
  const dare = skill.dare * hold(sim.tuning);
  const need = speed * speed * Math.max((2 * Math.sin(Math.min(off, Math.PI / 2))) / dist, bend / look);
  const tight = Math.max(clamp((need - dare) / TURN_FULL, 0, 1), clamp(tooFast(sim, sk.s, speed, dare) / 3, 0, 1));
  // a mistake: it stands up and brakes for a moment
  const section = Math.floor(sk.s / skill.slipEvery);
  const into = sk.s - section * skill.slipEvery;
  const slips = section > 0 && sk.s < course.finishS && chance(seed, i, section) < skill.slipChance && into < speed * (skill.slipMs / 1000);
  const brake = Math.max(slips ? 0.6 : sk.grounded ? tight : 0, crowd && sk.grounded ? crowd.brake : 0);
  const push = sim.raceTick >= Math.floor((skill.reactionMs * (1 + (isSled(course.discipline) ? 0 : STAGGER * chance(seed, i, -3))) / 1000) * HZ) && speed < 4;
  return makeInput(clamp(-diff * 3, -1, 1), off < TUCK_ANGLE && !push && !slips && !tight && !crowd?.brake && !mustStand(sim, sk.s, speed) ? skill.tuck * form : 0, brake, push ? BTN.push : 0);
}

/** Input of a computer opponent of a level. */
export const opponentInput = (sim: Sim, i: number, level: BotLevel, seed: number) => botInput(sim, i, undefined, BOT_SKILLS[level], seed);
