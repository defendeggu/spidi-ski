import { angleDiff, clamp } from '../math';
import { BTN, makeInput, type SkierInput } from '../skier/input';
import { headingOf, speedOf, type SkierState } from '../skier/skier';
import { createTricks, judge, TRICK_POINTS } from '../skier/tricks';
import { GRAVITY, type Tuning } from '../skier/tuning';
import type { Track } from '../track/track';
import { chance, giveWay, type BotLevel } from './bot';
import { DT, HZ, type Sim } from './sim';

/** A trick as an opponent plans it: half turns, flips, with a grab. */
export interface PlannedTrick {
  halves: number;
  flips: number;
  grab: boolean;
}

interface ParkSkill {
  tuck: number;
  reactionMs: number;
  /** what it can do; it takes the one worth most that fits into the flight */
  tricks: readonly PlannedTrick[];
  /** likes some tricks more than others: up to this part of the points does not count for the choice */
  taste: number;
  /** turns too long on so many of its jumps, and may fall */
  overdo: number;
  /** slides across on so many of the rails */
  slide: number;
  /** presses the jump button just before the lip: more height */
  preJump: boolean;
}

const trick = (halves: number, flips = 0, grab = false): PlannedTrick => ({ halves, flips, grab });
/** just jump */
const STRAIGHT = trick(0);

/** Computer opponents in the fun park (concept M21): the same physics and points as the players. */
export const PARK_SKILLS: Record<BotLevel, ParkSkill> = {
  leicht: { tuck: 0, reactionMs: 420, tricks: [trick(0, 0, true), trick(1)], taste: 0.7, overdo: 0.12, slide: 0, preJump: false },
  mittel: { tuck: 0.3, reactionMs: 260, tricks: [trick(1, 0, true), trick(2), trick(2, 0, true), trick(0, 1)], taste: 0.6, overdo: 0.1, slide: 0.4, preJump: false },
  stark: { tuck: 0.7, reactionMs: 120, tricks: [trick(1, 0, true), trick(2, 0, true), trick(3, 0, true), trick(0, 1, true), trick(1, 1), trick(2, 1), trick(4)], taste: 0.35, overdo: 0.07, slide: 0.85, preJump: true },
};

/** time a trick needs besides the turning: getting going and settling for the landing (s) */
const SPARE_S = 0.35;
/** let go this far before the goal (part of a half turn, of a flip): the rest comes from settling */
const EARLY = { spin: 0.35, flip: 0.17 } as const;
/** it lets go of the ski this long before the landing (s) */
const GRAB_OFF_S = 0.25;
/** straightens up this far before the end of a rail (m) */
const RAIL_STRAIGHT = 6;
/** aims this far ahead (m) */
const LOOK = 15;
/** presses this long before the lip (s) */
const PRE_JUMP_S = 0.1;
/** beside the middle of a kicker, so that others can use it, too (m) */
const KICKER_SIDE = 1.7;
/** others this close (m) along and across the piste are in the way when it changes its lane; it falls back behind them */
const BESIDE = { along: 7, across: 5, brake: 0.25, from: 25 } as const;
/** longest flight looked ahead (s) and step of the search */
const FLIGHT = { max: 4, step: 1 / 30 } as const;

/** kickers or rails side by side; `to`: the lip, or the end of the longest rail */
interface Row {
  at: number;
  to: number;
  lanes: number[];
  rails: boolean;
}

const rowsOf = new WeakMap<Track, Row[]>();
/** The rows of a park from top to bottom, their lanes from left to right. */
export function parkRows(track: Track): Row[] {
  let rows = rowsOf.get(track);
  if (rows) return rows;
  rows = [];
  const add = (at: number, to: number, d: number, rails: boolean) => {
    const row = rows!.find((r) => r.rails === rails && Math.abs(r.at - at) < 1);
    if (!row) return void rows!.push({ at, to, lanes: [d], rails });
    row.to = Math.max(row.to, to);
    row.lanes.push(d);
  };
  for (const j of track.jumps) add(j.lip, j.lip, j.d, false);
  for (const r of track.rails) add(r.start, r.end, r.d, true);
  rows.sort((a, b) => a.at - b.at);
  for (const r of rows) r.lanes.sort((a, b) => a - b);
  rowsOf.set(track, rows);
  return rows;
}

/** Lateral position opponent i heads for: a lane of its own, and never across the way of another opponent. */
function laneOf(sim: Sim, i: number, r: number, seed: number) {
  const row = parkRows(sim.track)[r];
  if (!row) return sim.skiers[i].d;
  const bots = Math.max(1, sim.opts.bots ?? 1), k = i - (sim.skiers.length - bots);
  const free = Math.max(0, row.lanes.length - bots);
  const lane = row.lanes[clamp(k + Math.floor(chance(seed, r, 11) * (free + 1)), 0, row.lanes.length - 1)];
  return row.rails ? lane : lane + (chance(seed, i, 12) < 0.5 ? -1 : 1) * KICKER_SIDE;
}

/** Is somebody beside skier i in the way to `d`? Then it waits instead of riding into him. */
function blocked(sim: Sim, i: number, d: number) {
  const me = sim.skiers[i], way = d - me.d;
  return sim.skiers.some((o, j) => {
    const off = (o.d - me.d) * Math.sign(way);
    return j !== i && sim.racing(j) && Math.abs(o.s - me.s) < BESIDE.along && off > 0 && off < Math.min(BESIDE.across, Math.abs(way) + 1);
  });
}

/** Time until a skier in the air comes down (s). */
export function airLeft(sk: SkierState, track: Track) {
  for (let t = FLIGHT.step; t < FLIGHT.max; t += FLIGHT.step) {
    const y = sk.pos.y + sk.vel.y * t - (GRAVITY * t * t) / 2;
    if (y <= track.heightAt(sk.pos.x + sk.vel.x * t, sk.pos.z + sk.vel.z * t, sk.hint).y) return t;
  }
  return FLIGHT.max;
}

/** Time a trick takes from the lip to being ready for the landing (s). */
export function trickTime(p: PlannedTrick, t: Tuning) {
  const both = p.halves && p.flips ? 0.85 : 1;
  const turning = Math.max((p.halves * Math.PI) / (t.spinRate * both), (p.flips * 2 * Math.PI) / (t.flipRate * both));
  return turning ? turning + SPARE_S : p.grab ? GRAB_OFF_S + TRICK_POINTS.grabMs / 1000 + 0.15 : 0;
}

/** The trick for a jump that lasts `air` seconds: the most points, less for a repetition, and a bit of taste. */
export function planTrick(sk: SkierState, skill: ParkSkill, air: number, t: Tuning, taste: (n: number) => number): PlannedTrick {
  let best: PlannedTrick = STRAIGHT, most = 0;
  skill.tricks.forEach((p, n) => {
    if (trickTime(p, t) > air) return;
    const shown = judge({ ...createTricks(), spin: p.halves * Math.PI, flip: -p.flips * 2 * Math.PI, grab: p.grab ? (air - GRAB_OFF_S) / DT : 0, tookOffFakie: sk.trick!.tookOffFakie }, DT);
    if (!shown) return;
    const worth = shown.points * TRICK_POINTS.repeat[Math.min(sk.trick!.done[shown.name] ?? 0, TRICK_POINTS.repeat.length - 1)] * (1 - skill.taste * taste(n));
    if (worth > most) [best, most] = [p, worth];
  });
  return best;
}

/** What an opponent in the fun park presses; `seed` varies its lanes, tricks and mistakes. */
export function parkInput(sim: Sim, i: number, level: BotLevel, seed: number): SkierInput {
  if (sim.waiting) return makeInput(0);
  const sk = sim.skiers[i], k = sk.trick!, skill = PARK_SKILLS[level], { track, tuning: t } = sim;
  const rows = parkRows(track);
  if (k.rail >= 0) {
    const across = chance(seed, i, 100 + k.rail) < skill.slide && track.rails[k.rail].end - sk.s > RAIL_STRAIGHT;
    return makeInput(across ? (chance(seed, i, 200 + k.rail) < 0.5 ? -1 : 1) : 0);
  }
  if (!sk.grounded) {
    // only off a kicker is there time for something
    if (!sk.jumpFrom) return makeInput(0);
    const left = airLeft(sk, track), row = rows.filter((r) => !r.rails && r.at <= sk.s + 2).length;
    const plan = planTrick(sk, skill, k.air * DT + left, t, (n) => chance(seed + n, i, 300 + row));
    const overdo = chance(seed, i, 400 + row) < skill.overdo;
    let buttons = 0;
    if (plan.halves && (overdo || Math.abs(k.spin) < (plan.halves - EARLY.spin) * Math.PI)) buttons |= chance(seed, i, 500 + row) < 0.5 ? BTN.spinL : BTN.spinR;
    if (plan.flips && (overdo || Math.abs(k.flip) < (plan.flips - EARLY.flip) * 2 * Math.PI)) buttons |= BTN.flipB;
    if (plan.grab && left > GRAB_OFF_S) buttons |= BTN.push;
    return makeInput(0, 0, 0, buttons);
  }
  const next = rows.findIndex((r) => (r.rails ? r.at : r.to) > sk.s);
  const crowd = giveWay(sim, i), v = speedOf(sk);
  const lane = laneOf(sim, i, next, seed), wait = blocked(sim, i, lane);
  const p = track.pointAt(sk.s + LOOK, wait ? sk.d : lane);
  const diff = angleDiff(sk.heading, headingOf(p.x - sk.pos.x, p.z - sk.pos.z));
  const lip = skill.preJump && next >= 0 && !rows[next].rails && rows[next].to - sk.s < v * PRE_JUMP_S;
  const push = lip || (v < 4 && sim.raceTick >= Math.floor((skill.reactionMs / 1000) * HZ));
  const brake = Math.max(crowd.brake, wait && sk.s > BESIDE.from ? BESIDE.brake : 0);
  return makeInput(clamp(-diff * 3, -1, 1), brake ? 0 : skill.tuck, brake, push ? BTN.push : 0);
}
