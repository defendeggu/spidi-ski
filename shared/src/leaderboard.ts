import { startLane, Sim, type SimOptions } from './sim/sim';
import { NET } from './protocol';
import { MAX_BOTS } from './sim/bot';
import { publicName } from './names';
import { decodeInputs, encodeInputs } from './replay';
import { MAX_HITS, type Hit } from './skier/contact';
import { NO_INPUT, unpackInput } from './skier/input';
import { RACE } from './race/race';
import { isSled, type Discipline } from './trackSchema';
import { trackById, venueById } from './tracks/index';

/**
 * Version of physics and pistes. Raise it together with the reference hash in sim.test.ts whenever times
 * or replays from before no longer fit; older entries then lose their ghost.
 */
export const PHYSICS = 10;
/** since this version the skis run faster and all gates are set anew: times on skis from before no longer count */
const SKIS_SINCE = 10;

/** Times on this course count from this `PHYSICS` on; 0 = all of them. */
export const timesSince = (trackId: string, discipline: Discipline) => {
  const t = trackById(trackId);
  return t ? Math.max(t.timesSince?.[discipline] ?? 0, isSled(discipline) ? 0 : SKIS_SINCE) : 0;
};

/** Entries shown per piste and discipline (concept 6.3). */
export const BOARD_SIZE = 50;
/** the best ones keep their replay, to race against as a ghost */
export const GHOSTS_KEPT = 10;
/** the claimed time may differ this much from the one the server gets (ms): rounding, nothing else */
export const TIME_TOLERANCE = 5;

export interface BoardEntry {
  id: string;
  name: string;
  trackId: string;
  discipline: Discipline;
  ms: number;
  splits: number[];
  missed: number;
  /** ISO date */
  date: string;
  online: boolean;
  physics: number;
  /** a replay is stored */
  ghost: boolean;
}

/** Longest landed jump of a player on a piste, whatever the discipline. */
export interface JumpEntry {
  id: string;
  name: string;
  trackId: string;
  /** metres from the lip to the landing, rounded as shown (0.1 m) */
  m: number;
  /** ISO date */
  date: string;
  online: boolean;
}

/** Best run of a player in the fun park. */
export interface ParkEntry {
  id: string;
  name: string;
  points: number;
  /** best trick of the run */
  trick: string;
  /** ISO date */
  date: string;
  online: boolean;
  physics: number;
}

/** Jump length as shown and stored: tenths of a metre. */
export const roundJump = (m: number) => Math.round(m * 10) / 10;

/** One skier's ride to be ridden again. */
export interface Replay {
  /** lateral start position (m) */
  lane: number;
  /** inputs since the start signal, as in replay.ts, slipstream included */
  inputs: string;
  /** bumps by other skiers; none if missing */
  hits?: Hit[];
}

/** A finished race of one device: all skiers, because they ride in each other's slipstream and bump into each other. */
export interface Submission {
  trackId: string;
  discipline: Discipline;
  physics: number;
  /** who fell too often was out (RACE.maxCrashes): from then on nobody bumped into him */
  rescue?: boolean;
  /** the players first, then the computer opponents (`bot`), who only matter for slipstream and contacts */
  runs: { name: string; help: boolean; ms: number; inputs: string; bot?: boolean }[];
}

/** Answer per skier: place on the leaderboard, or why there is none. */
export interface SubmitResult {
  /** 0 = not on the board */
  rank: number;
  /** id of the entry, '' if there is none */
  id: string;
  error?: string;
  /** longest jump and its place on the jump list (0 = no new entry) */
  jump?: { m: number; rank: number };
}

export interface CleanSubmission {
  trackId: string;
  discipline: Discipline;
  rescue: boolean;
  runs: { name: string; help: boolean; ms: number; log: number[]; bot: boolean }[];
}

/** Players of one device in a local race (splitscreen). */
const MAX_PLAYERS = 4;

/** Checks the form of a submission; the times are checked by riding it (verifyRace). */
export function parseSubmission(v: unknown): CleanSubmission | null {
  const o = v as Partial<Submission> | null;
  if (!o || typeof o !== 'object' || o.physics !== PHYSICS || typeof o.trackId !== 'string') return null;
  const discipline = venueById(o.trackId)?.disciplines.find((d) => d === o.discipline);
  if (!discipline || !Array.isArray(o.runs) || o.runs.length < 1 || o.runs.length > MAX_PLAYERS + MAX_BOTS) return null;
  const runs = o.runs.map((r) => {
    if (!r || typeof r !== 'object' || typeof r.ms !== 'number' || !Number.isFinite(r.ms)) return null;
    const log = decodeInputs(r.inputs);
    return log && { name: publicName(r.name), help: r.help === true, ms: r.ms, log, bot: r.bot === true };
  });
  if (!runs.every((r) => r !== null)) return null;
  const bots = runs.filter((r) => r.bot).length;
  return bots <= MAX_BOTS && bots < runs.length && runs.length - bots <= MAX_PLAYERS ? { trackId: o.trackId, discipline, rescue: o.rescue === true, runs } : null;
}

/**
 * Rides a submitted race again, always with the standard tuning. A generator, so the server can do
 * other things in between: yields every `slice` ticks.
 */
export function* verifyRace(sub: CleanSubmission, slice = 400): Generator<void, Sim> {
  const sim = new Sim(venueById(sub.trackId)!, sub.runs.length, undefined, {
    discipline: sub.discipline, help: sub.runs.map((r) => r.help), bots: sub.runs.filter((r) => r.bot).length, maxCrashes: sub.rescue ? RACE.maxCrashes : undefined,
  });
  const length = Math.max(...sub.runs.map((r) => r.log.length));
  while (sim.tick < length && !sim.done) {
    sim.step(sub.runs.map((r) => (sim.tick < r.log.length ? unpackInput(r.log[sim.tick]) : NO_INPUT)));
    if (sim.tick % slice === 0) yield;
  }
  return sim;
}

/** Simulation that plays a replay: step it with ghostInput. */
export function replaySim(trackId: string, discipline: Discipline, lane: number, hits: readonly Hit[] = []) {
  const opts: SimOptions = { discipline, lanes: [lane], draftFromInput: true, hits: [hits] };
  return new Sim(trackById(trackId)!, 1, undefined, opts);
}

/** What is left of a simulated ride up to its finish: enough to ride it again alone. */
export function replayOf(sim: Sim, i: number, lane: number): Replay {
  const end = sim.racers[i].endTicks;
  return { lane, inputs: encodeInputs(sim.logs[i].slice(0, end)), hits: sim.hits[i].filter((h) => h[0] <= end).slice(0, MAX_HITS) };
}

export const isLane = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= startLane(NET.maxSkiers - 1, NET.maxSkiers);
