import type { TrackDef } from '../trackSchema';

/**
 * Fun park (concept M14): six rows of kickers and rails, always three lines side by side: easy on the left,
 * hard on the right. Whoever just goes straight down the middle meets something in every row.
 * Not part of TRACKS: here points count, not times, so there is no cup and it has a leaderboard of its own.
 */
const LANE = 12;

export const funpark: TrackDef = {
  id: 'funpark',
  name: 'Funpark',
  description: 'Schanzen und Rails: Hier zählen Tricks, nicht die Zeit.',
  seed: 1412,
  disciplines: ['abfahrt'],
  park: true,
  spline: [
    [0, 1500, 0],
    [0, 1484, -60],
    [2, 1457, -160],
    [10, 1430, -260],
    [16, 1403, -360],
    [12, 1376, -460],
    [2, 1349, -560],
    [-6, 1322, -660],
    [-8, 1295, -760],
    [-6, 1272, -860],
    [-5, 1262, -930],
    [-5, 1259, -980],
  ],
  width: [{ at: 0, w: 40 }, { at: 0.1, w: 46 }, { at: 1, w: 46 }],
  features: [
    { type: 'jump', at: 0.13, height: 1, length: 10, offset: -LANE, width: 7 },
    { type: 'jump', at: 0.13, height: 1.4, length: 12, offset: 0, width: 7 },
    { type: 'jump', at: 0.13, height: 1.8, length: 13, offset: LANE, width: 7 },
    { type: 'jump', at: 0.37, height: 1.3, length: 12, offset: -LANE, width: 7 },
    { type: 'jump', at: 0.37, height: 1.9, length: 14, offset: 0, width: 7 },
    { type: 'jump', at: 0.37, height: 2.5, length: 15, offset: LANE, width: 7 },
    { type: 'jump', at: 0.6, height: 1.5, length: 12, offset: -LANE, width: 7 },
    { type: 'jump', at: 0.6, height: 2.2, length: 14, offset: 0, width: 7 },
    { type: 'jump', at: 0.6, height: 2.8, length: 16, offset: LANE, width: 7 },
    { type: 'jump', at: 0.81, height: 1.6, length: 13, offset: -LANE, width: 7 },
    { type: 'jump', at: 0.81, height: 3, length: 17, offset: 0, width: 10 },
    { type: 'jump', at: 0.81, height: 2.2, length: 14, offset: LANE, width: 7 },
  ],
  rails: [
    { kind: 'box', at: 0.25, length: 12, height: 0.35, offset: -LANE },
    { kind: 'box', at: 0.25, length: 16, height: 0.45, offset: 0 },
    { kind: 'rail', at: 0.25, length: 20, height: 0.6, offset: LANE },
    { kind: 'box', at: 0.49, length: 14, height: 0.4, offset: -LANE },
    { kind: 'rail', at: 0.49, length: 20, height: 0.55, offset: 0 },
    { kind: 'rail', at: 0.49, length: 28, height: 0.7, offset: LANE },
    { kind: 'box', at: 0.72, length: 18, height: 0.4, offset: -LANE },
    { kind: 'box', at: 0.72, length: 24, height: 0.5, offset: 0 },
    { kind: 'rail', at: 0.72, length: 30, height: 0.7, offset: LANE },
  ],
  startRamp: { height: 6, length: 32 },
  decor: { forest: 0.45, rocks: 0.2, spectators: 'ziel', time: 'tag' },
};

/** Order of a run in the fun park: most points first, at last who did not reach the finish. Returns indices. */
export const parkOrder = (runs: readonly { points: number; dnf: boolean }[]) =>
  runs.map((_, i) => i).sort((a, b) => Number(runs[a].dnf) - Number(runs[b].dnf) || runs[b].points - runs[a].points || a - b);

/** Points for bronze, silver and gold. */
export const PARK_MEDALS = { 1: 1500, 2: 3500, 3: 6500 } as const;

/** Medal of a run by its points, null for none; with the children's help bronze at most, it takes away the falls. */
export function parkMedal(points: number, help = false): 1 | 2 | 3 | null {
  if (points < PARK_MEDALS[1]) return null;
  if (help) return 1;
  return points >= PARK_MEDALS[3] ? 3 : points >= PARK_MEDALS[2] ? 2 : 1;
}
