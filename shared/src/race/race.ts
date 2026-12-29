import { clamp } from '../math';
import type { Track } from '../track/track';
import { GATE_PANEL, GATE_WIDTH, type Discipline } from '../trackSchema';

/**
 * Race rules (concept chapter 5): countdown, gates with time penalty, split times and the finish line.
 * Pure data and functions; the Sim keeps one RacerState per skier and the server decides with the same
 * code (concept 7.2).
 */
export const RACE = {
  /** countdown before the start signal (ms) */
  countdownMs: 3000,
  /** a missed gate costs this much time (ms) */
  gatePenaltyMs: 3000,
  /** after the first one is through the finish the others have this long, then they are out (DNF) (ms) */
  dnfAfterFirstMs: 90000,
  /** a player is out after this many falls: the rescue helicopter comes */
  maxCrashes: 3,
  /** a race ends at the latest after this time (ms) */
  maxMs: 600000,
  /** the finish line lies this far before the end of the piste (the run-out follows) */
  finishBeforeEnd: 35,
  /** generated gates ('auto'): first one at this fraction, spacing in metres per discipline */
  autoFirst: 0.06,
  autoSpacing: { abfahrt: 120, riesenslalom: 34, superg: 55, schlitten: 70 } as Record<Discipline, number>,
  /** no generated gate up to this far behind a kicker: there they land (m) */
  autoAfterJump: 50,
  /** … nor this close to a bridge or an underpass (m) */
  autoLandmarkRoom: 20,
  /** generated gates swing this far towards the edge (fraction of the free room); more is not rideable in steep curves */
  autoSwing: { abfahrt: 0.55, riesenslalom: 0.38, superg: 0.55, schlitten: 0.5 } as Record<Discipline, number>,
  /** … and less in a bend: half as far at this radius (m) */
  autoBendRadius: 45,
  /** steep real pistes (`gateSwing`): no swing in bends tighter than this (m) */
  autoTightRadius: 90,
  /** keep this much room between a gate pole and the piste edge (m) */
  edgeRoom: 2,
} as const;

export interface Gate {
  /** position along the piste and lateral offset of the gate's centre (m) */
  s: number;
  d: number;
  /** distance between the two poles (m) */
  width: number;
}

export interface Course {
  discipline: Discipline;
  gates: Gate[];
  /** split time lines (m along the piste) */
  splits: number[];
  finishS: number;
}

/** The gates, splits and finish line of a piste for one discipline. */
export function buildCourse(track: Track, discipline: Discipline): Course {
  const def = track.def;
  const width = GATE_WIDTH[discipline];
  const finishS = track.length - RACE.finishBeforeEnd;
  const spec = def.gates?.[discipline];
  let gates: Gate[] = [];
  if (Array.isArray(spec)) {
    gates = spec.map((g) => ({ s: g.at * track.length, d: g.offset, width }));
  } else if (spec === 'auto') {
    const set = def.gateSet?.[discipline], step = set?.spacing ?? RACE.autoSpacing[discipline];
    const swing = set?.swing ?? RACE.autoSwing[discipline] * (def.gateSwing ?? 1);
    let side = 1;
    for (let s = RACE.autoFirst * track.length; s < finishS - 40; s += step) {
      // keep away from kicker lips: a gate in the air cannot be passed
      if (track.inJump(s, RACE.autoAfterJump)) continue;
      // nor on a bridge or under one: it is narrow enough
      if (track.atLandmark(s, RACE.autoLandmarkRoom)) continue;
      const room = Math.max(0, track.widthAt(s) / 2 - width / 2 - RACE.edgeRoom);
      // steep real pistes: in a tight bend the gate stands in the middle, the bend itself is the task
      const tight = def.gateSwing !== undefined && Math.abs(track.curvature[Math.round(s)]) > 1 / RACE.autoTightRadius;
      const bend = tight ? 0 : 1 / (1 + Math.abs(track.curvature[Math.round(s)]) * RACE.autoBendRadius);
      gates.push({ s, d: side * room * swing * bend, width });
      side = -side;
    }
  }
  const splits = (def.splits ?? []).map((a) => a * track.length).filter((s) => s < finishS);
  return { discipline, gates, splits, finishS };
}

/**
 * Lateral offset of the racing line at s: through the centre of every gate, smooth in between, on the
 * centre line before the first and after the last gate.
 */
export function lineOffset(course: Course, s: number) {
  const g = course.gates;
  if (g.length === 0) return 0;
  const knots = [{ s: 0, d: 0 }, ...g, { s: course.finishS + 20, d: 0 }];
  for (let i = 1; i < knots.length; i++) {
    if (s <= knots[i].s) {
      const a = knots[i - 1], b = knots[i];
      const u = clamp((s - a.s) / Math.max(1e-6, b.s - a.s), 0, 1);
      const e = (1 - Math.cos(u * Math.PI)) / 2;
      return a.d + (b.d - a.d) * e;
    }
  }
  return 0;
}

export const RACE_EV = {
  /** one countdown second elapsed (3, 2, 1) */
  beep: 1,
  /** start signal */
  go: 2,
  gate: 4,
  /** missed a gate: time penalty */
  miss: 8,
  split: 16,
  finish: 32,
  /** out of time or too many falls: did not finish */
  dnf: 64,
  /** hit a gate pole or its panel; only brushed it */
  hook: 128,
  brush: 256,
} as const;

export interface RacerState {
  /** tick of the start signal */
  startTick: number;
  nextGate: number;
  missed: number;
  nextSplit: number;
  /** race time at each split (ms, penalties included) */
  splits: number[];
  /** race time at the finish (ms, penalties included), 0 = still racing */
  finishMs: number;
  /** ticks from the start signal to the finish line (length of the replay), 0 = still racing */
  endTicks: number;
  /** did not finish (time limit of the race, too many falls) */
  dnf: boolean;
  crashes: number;
  /** longest landed jump (m), 0 = none */
  bestJump: number;
  /** RACE_EV bits of the last tick */
  events: number;
}

export function createRacer(startTick: number): RacerState {
  return { startTick, nextGate: 0, missed: 0, nextSplit: 0, splits: [], finishMs: 0, endTicks: 0, dnf: false, crashes: 0, bestJump: 0, events: 0 };
}

/** Race time (ms) at a tick, penalties included. */
export function raceMs(r: RacerState, tick: number, dt: number) {
  if (r.finishMs) return r.finishMs;
  return Math.max(0, tick - r.startTick) * dt * 1000 + r.missed * RACE.gatePenaltyMs;
}

/** Distance (m) of a crossing point from the panels of a gate, 0 = right into one. */
export function panelDistance(g: Gate, d: number) {
  const a = Math.abs(d - g.d) - g.width / 2;
  return Math.max(0, -a, a - GATE_PANEL);
}

/** Lateral position where the way between two ticks crosses a line across the piste. */
export const crossingAt = (line: number, from: { s: number; d: number }, to: { s: number; d: number }) =>
  from.d + (to.d - from.d) * clamp((line - from.s) / Math.max(1e-6, to.s - from.s), 0, 1);

/**
 * Checks what a skier passed between two ticks: gates (the crossing point must lie between the poles),
 * split lines and the finish line. `from` and `to` are (s, d) on the piste.
 */
export function progressRacer(r: RacerState, course: Course, from: { s: number; d: number }, to: { s: number; d: number }, tick: number, dt: number) {
  if (r.finishMs || r.dnf) return;
  while (r.nextGate < course.gates.length && to.s >= course.gates[r.nextGate].s) {
    const g = course.gates[r.nextGate++];
    // only a crossing from above counts; jumping past (a restart, teleport) is a miss
    const inside = from.s < g.s && Math.abs(crossingAt(g.s, from, to) - g.d) <= g.width / 2;
    if (inside) r.events |= RACE_EV.gate;
    else {
      r.missed++;
      r.events |= RACE_EV.miss;
    }
  }
  const time = raceMs(r, tick, dt);
  while (r.nextSplit < course.splits.length && to.s >= course.splits[r.nextSplit]) {
    r.nextSplit++;
    r.splits.push(time);
    r.events |= RACE_EV.split;
  }
  if (to.s >= course.finishS) {
    // sub-tick timing: interpolate where between the two ticks the line was crossed
    const u = from.s < course.finishS ? clamp((course.finishS - from.s) / Math.max(1e-6, to.s - from.s), 0, 1) : 1;
    r.finishMs = Math.max(1, time - (1 - u) * dt * 1000);
    r.endTicks = tick - r.startTick;
    r.events |= RACE_EV.finish;
  }
}

/**
 * Order of the skiers for the standings (concept 6.1): finished ones by their time, then the ones still
 * racing by how far down the piste they are, at last the ones who are out (DNF). Returns skier indices, leader first.
 */
export function standings(racers: readonly Pick<RacerState, 'finishMs' | 'dnf'>[], progress: readonly number[]): number[] {
  return racers
    .map((r, i) => i)
    .sort((a, b) => {
      const fa = racers[a].finishMs, fb = racers[b].finishMs;
      if (fa && fb) return fa - fb || a - b;
      if (fa || fb) return fa ? -1 : 1;
      if (racers[a].dnf !== racers[b].dnf) return racers[a].dnf ? 1 : -1;
      return progress[b] - progress[a] || a - b;
    });
}
