import { angleDiff, clamp } from '../math';
import { lineOffset } from '../race/race';
import { BTN, makeInput, type SkierInput } from '../skier/input';
import { headingOf, speedOf } from '../skier/skier';
import type { Discipline } from '../trackSchema';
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

/** how far ahead the bot looks (m): tight gates need a short look */
const BOT_LOOK: Record<Discipline, number> = { abfahrt: 22, superg: 20, riesenslalom: 14 };
/** close to a gate it aims at the gate itself, at least this far ahead (m) */
const MIN_LOOK = 8;
/** the skis point this far away from the target (radians): stand up */
const TUCK_ANGLE = 0.08;
/** full braking this much above the sideways acceleration the bot dares (m/s²) */
const TURN_FULL = 10;

/** Repeatable random number 0..1 from three integers. */
function chance(a: number, b: number, c: number) {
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
  const c = sim.track.pointAt(ahead, lineOffset(course, ahead) + swing);
  // in the air: skis along the flight for a clean landing
  const want = sk.grounded ? headingOf(c.x - sk.pos.x, c.z - sk.pos.z) : headingOf(sk.vel.x, sk.vel.z);
  const diff = angleDiff(sk.heading, want);
  const off = Math.abs(diff);
  // the turn onto the target and the one behind it, at the speed of now
  const speed = speedOf(sk), dist = ahead - sk.s, far = ahead + look;
  const next = sim.track.pointAt(far, lineOffset(course, far));
  const bend = Math.abs(angleDiff(headingOf(c.x - sk.pos.x, c.z - sk.pos.z), headingOf(next.x - c.x, next.z - c.z)));
  const need = speed * speed * Math.max((2 * Math.sin(Math.min(off, Math.PI / 2))) / dist, bend / look);
  const tight = clamp((need - skill.dare) / TURN_FULL, 0, 1);
  // a mistake: it stands up and brakes for a moment
  const section = Math.floor(sk.s / skill.slipEvery);
  const into = sk.s - section * skill.slipEvery;
  const slips = section > 0 && sk.s < course.finishS && chance(seed, i, section) < skill.slipChance && into < speed * (skill.slipMs / 1000);
  const brake = slips ? 0.6 : sk.grounded ? tight : 0;
  const push = sim.raceTick >= Math.floor((skill.reactionMs / 1000) * HZ) && speed < 4;
  return makeInput(clamp(-diff * 3, -1, 1), off < TUCK_ANGLE && !slips && !tight ? skill.tuck * form : 0, brake, push ? BTN.push : 0);
}

/** Input of a computer opponent of a level. */
export const opponentInput = (sim: Sim, i: number, level: BotLevel, seed: number) => botInput(sim, i, undefined, BOT_SKILLS[level], seed);
