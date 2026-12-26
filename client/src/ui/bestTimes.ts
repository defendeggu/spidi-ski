import { parseHits, PHYSICS, timesSince, type Discipline, type Replay } from '@spidi-ski/shared';
import type { GhostRun } from '../game/others';

/** Local best time of one piste and discipline (concept 6.3; the leaderboard of the server is in api.ts). */
export interface BestTime {
  ms: number;
  /** split times of that run (ms) */
  splits: number[];
  name: string;
  /** ISO date */
  date: string;
}

const KEY = 'spidi-ski-best';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const storage = (): Store | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

const valid = (b: unknown): b is BestTime => {
  const x = b as BestTime;
  return !!x && typeof x.ms === 'number' && x.ms > 0 && Array.isArray(x.splits) && x.splits.every((v) => typeof v === 'number') && typeof x.name === 'string';
};

function readAll(store: Store | null): Record<string, BestTime> {
  try {
    const raw = store?.getItem(KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const out: Record<string, BestTime> = {};
    for (const [k, v] of Object.entries(all ?? {})) if (valid(v)) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

/** a course that was set anew starts with a new key: the old time stays stored, but does not count */
const key = (track: string, disc: Discipline) => {
  const since = timesSince(track, disc);
  return `${track}:${disc}${since ? `:${since}` : ''}`;
};

export function bestTime(track: string, disc: Discipline, store = storage()): BestTime | null {
  return readAll(store)[key(track, disc)] ?? null;
}

/** Stores the run if it beats the best time; returns true for a new best time. */
export function submitTime(track: string, disc: Discipline, run: Omit<BestTime, 'date'>, store = storage()): boolean {
  const all = readAll(store);
  const old = all[key(track, disc)];
  if (old && old.ms <= run.ms) return false;
  all[key(track, disc)] = { ...run, date: new Date().toISOString().slice(0, 10) };
  try {
    store?.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: the run still counts on screen */
  }
  return true;
}

/** "+0.42" / "−1.30": difference to a reference time in seconds. */
export function formatDiff(ms: number) {
  const s = Math.abs(ms) / 1000;
  return `${ms < 0 ? '−' : '+'}${s.toFixed(2)}`;
}

const ghostKey = (track: string, disc: Discipline) => `spidi-ski-ghost:${key(track, disc)}`;

/**
 * Keeps a run as the own ghost if it beats the one stored. A best time from before a change of the physics has no
 * ghost that fits: then the best run since counts, even if it is slower. Returns true for a new ghost.
 */
export function saveGhost(track: string, disc: Discipline, run: GhostRun, store = storage()): boolean {
  const old = ownGhost(track, disc, store);
  if (!store || (old && old.ms <= run.ms)) return false;
  try {
    store.setItem(ghostKey(track, disc), JSON.stringify({ ...run, physics: PHYSICS }));
    return true;
  } catch {
    /* storage full: only the ghost is missing */
    return false;
  }
}

/** The own best run that can be ridden again, null if there is none that fits the present physics. */
export function ownGhost(track: string, disc: Discipline, store = storage()): GhostRun | null {
  try {
    const g = JSON.parse(store?.getItem(ghostKey(track, disc)) ?? 'null') as (Replay & GhostRun & { physics: number }) | null;
    return g && g.physics === PHYSICS && typeof g.inputs === 'string' && typeof g.lane === 'number' ? { name: String(g.name), ms: Number(g.ms), lane: g.lane, inputs: g.inputs, hits: parseHits(g.hits) } : null;
  } catch {
    return null;
  }
}
