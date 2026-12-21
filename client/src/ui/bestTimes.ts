import type { Discipline } from '@spidi-ski/shared';

/** Local best time of one piste and discipline (concept 6.3; the server-side leaderboard follows in M6). */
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

const key = (track: string, disc: Discipline) => `${track}:${disc}`;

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
