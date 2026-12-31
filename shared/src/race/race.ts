import { angleDiff, clamp } from '../math';
import type { Track } from '../track/track';
import { GATE_PANEL, GATE_WIDTH, isSled, type Discipline, type GateDef } from '../trackSchema';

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
  autoAfterJump: 75,
  /** … nor on skis in waves higher than this (m), nor this far behind them (m): fast skiers fly there */
  autoWaveAmp: 0.5,
  autoAfterWaves: 15,
  /** … nor this close to a bridge or an underpass (m) */
  autoLandmarkRoom: 20,
  /**
   * generated gates stand this far beside the centre line (m), left and right in turn. More than half a gate:
   * no straight line leads through two of them
   */
  autoOffset: { abfahrt: 8, riesenslalom: 5.2, superg: 6.5, schlitten: 8 } as Record<Discipline, number>,
  /** … at most this part of the free room … */
  autoSwing: { abfahrt: 1, riesenslalom: 1, superg: 1, schlitten: 0.5 } as Record<Discipline, number>,
  /** … and less in a bend: half as far at this radius (m) */
  autoBendRadius: 45,
  /** steep real pistes (`gateBends`): no swing in bends tighter than this (m) */
  autoTightRadius: 90,
  /** the way from gate to gate as a multiple of the spacing, in turn: downhill = a glide, then an S of three gates */
  autoRhythm: { abfahrt: [1.4, 0.55, 0.55], riesenslalom: [1], superg: [1], schlitten: [1] } as Record<Discipline, readonly number[]>,
  /** on a narrow piste the gates are narrower: this part of its width, but no less than so many metres */
  autoWidth: 0.36,
  autoMinWidth: 6,
  /** no generated gate this close to one set by hand (fraction of the spacing) */
  autoKeyRoom: 0.6,
  /** the racing line cuts to the inside of a gate by this part of its width */
  lineCut: { abfahrt: 0.25, riesenslalom: 0.25, superg: 0.25, schlitten: 0 } as Record<Discipline, number>,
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
  const placed = (list: readonly GateDef[]) => list.map((g): Gate => ({ s: g.at * track.length, d: g.offset, width: g.width ?? width }));
  let gates: Gate[] = [];
  if (Array.isArray(spec)) {
    gates = placed(spec);
  } else if (spec === 'auto') {
    const set = def.gateSet?.[discipline], step = set?.spacing ?? RACE.autoSpacing[discipline];
    const offset = set?.offset ?? RACE.autoOffset[discipline], rhythm = RACE.autoRhythm[discipline];
    const keys = placed(def.gateKeys?.[discipline] ?? []);
    const waves = isSled(discipline) ? [] : (def.features ?? []).filter((f) => f.type === 'waves' && f.amp > RACE.autoWaveAmp);
    const inWaves = (s: number) => waves.some((f) => f.type === 'waves' && s > f.from * track.length && s < f.to * track.length + RACE.autoAfterWaves);
    let side = 1;
    for (let s = RACE.autoFirst * track.length, k = 0; s < finishS - 40; s += step * rhythm[k++ % rhythm.length]) {
      // keep away from kicker lips: a gate in the air cannot be passed
      if (track.inJump(s, RACE.autoAfterJump) || inWaves(s)) continue;
      // nor on a bridge or under one: it is narrow enough
      if (track.atLandmark(s, RACE.autoLandmarkRoom)) continue;
      if (keys.some((g) => Math.abs(g.s - s) < step * RACE.autoKeyRoom)) continue;
      const w = isSled(discipline) ? width : clamp(track.widthAt(s) * RACE.autoWidth, Math.min(width, RACE.autoMinWidth), width);
      const room = Math.max(0, track.widthAt(s) / 2 - w / 2 - RACE.edgeRoom);
      // steep real pistes: in a tight bend the gate stands in the middle, the bend itself is the task
      const tight = def.gateBends && Math.abs(track.curvature[Math.round(s)]) > 1 / RACE.autoTightRadius;
      const bend = tight ? 0 : 1 / (1 + Math.abs(track.curvature[Math.round(s)]) * RACE.autoBendRadius);
      gates.push({ s, d: side * Math.min(offset, room * RACE.autoSwing[discipline]) * bend, width: w });
      side = -side;
    }
    gates = [...gates, ...keys].sort((a, b) => a.s - b.s);
  }
  const splits = (def.splits ?? []).map((a) => a * track.length).filter((s) => s < finishS);
  return { discipline, gates, splits, finishS };
}

/** Where the racing line crosses each gate, with its ends on the centre line; one list per course. */
const knots = new WeakMap<Course, { s: number; d: number }[]>();

function lineKnots(course: Course) {
  let k = knots.get(course);
  if (!k) {
    const g = [{ s: 0, d: 0 }, ...course.gates, { s: course.finishS + 20, d: 0 }];
    const cut = RACE.lineCut[course.discipline];
    k = g.map((a, i) => {
      if (!('width' in a)) return a;
      // towards the way straight from the gate before to the next one, as far as the pole allows
      const p = g[i - 1], n = g[i + 1];
      const straight = p.d + ((n.d - p.d) * (a.s - p.s)) / Math.max(1e-6, n.s - p.s);
      return { s: a.s, d: a.d + clamp(straight - a.d, -a.width * cut, a.width * cut) };
    });
    knots.set(course, k);
  }
  return k;
}

/**
 * Lateral offset of the racing line at s: through every gate, close to the inner pole, smooth in between, on
 * the centre line before the first and after the last gate.
 */
export function lineOffset(course: Course, s: number) {
  if (course.gates.length === 0) return 0;
  const k = lineKnots(course);
  for (let i = 1; i < k.length; i++) {
    if (s <= k[i].s) {
      const a = k[i - 1], b = k[i];
      const u = clamp((s - a.s) / Math.max(1e-6, b.s - a.s), 0, 1);
      const e = (1 - Math.cos(u * Math.PI)) / 2;
      return a.d + (b.d - a.d) * e;
    }
  }
  return 0;
}

const bends = new WeakMap<Course, Float64Array>();

/** How sharply the racing line bends (1/m) at every metre of the piste, measured over some metres. */
export function lineCurvature(track: Track, course: Course) {
  let c = bends.get(course);
  if (!c) {
    const D = 6, n = Math.ceil(track.length) + 1;
    const p = Array.from({ length: n }, (_, s) => track.pointAt(s, lineOffset(course, s)));
    c = Float64Array.from(p, (b, i) => {
      const a = p[i - D], e = p[i + D];
      if (!a || !e) return 0;
      return Math.abs(angleDiff(Math.atan2(b.z - a.z, b.x - a.x), Math.atan2(e.z - b.z, e.x - b.x))) / D;
    });
    bends.set(course, c);
  }
  return c;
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
