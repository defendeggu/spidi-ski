/** Best runs in the fun park, kept in this browser (concept M14). */
export interface ParkRun {
  name: string;
  points: number;
  /** best trick of the run */
  trick: string;
  /** ISO date */
  date: string;
}

const KEY = 'spidi-ski-funpark';
export const PARK_LIST = 10;
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const storage = (): Store | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

const valid = (v: unknown): v is ParkRun => {
  const x = v as ParkRun | null;
  return !!x && typeof x === 'object' && typeof x.name === 'string' && typeof x.points === 'number' && x.points > 0 && typeof x.trick === 'string' && typeof x.date === 'string';
};

export function parkRuns(store = storage()): ParkRun[] {
  try {
    const list: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(valid).sort((a, b) => b.points - a.points).slice(0, PARK_LIST) : [];
  } catch {
    return [];
  }
}

/** Enters a run; returns its place, 0 if it is not among the best. */
export function addParkRun(run: ParkRun, store = storage()): number {
  if (!(run.points > 0)) return 0;
  const list = [...parkRuns(store), run].sort((a, b) => b.points - a.points).slice(0, PARK_LIST);
  const place = list.indexOf(run) + 1;
  try {
    if (place) store?.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the run still counts on screen */
  }
  return place;
}

/** "1'250" */
export const formatPoints = (p: number) => String(p).replace(/\B(?=(\d{3})+$)/g, "'");
