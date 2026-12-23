/** World Cup (concept 6.1): several pistes one after another, points by place. */
export const CUP_POINTS = [100, 80, 60, 50, 45, 40, 36, 32] as const;

export interface CupRun {
  ms: number;
  dnf: boolean;
}

export interface CupRow {
  /** index of the skier */
  i: number;
  points: number;
  /** points per race so far */
  races: number[];
  /** total time of all races (ms), only of races finished */
  ms: number;
  wins: number;
}

/** Points of one race; the same time gives the same points, without a finish there are none. */
export function racePoints(runs: readonly CupRun[]) {
  return runs.map((r) => (r.dnf ? 0 : CUP_POINTS[runs.filter((o) => !o.dnf && o.ms < r.ms).length] ?? 0));
}

/** Standings after some races (`races[k][i]` = skier i in race k), leader first. A tie: more wins, then the shorter total time. */
export function cupStandings(races: readonly (readonly CupRun[])[]): CupRow[] {
  const points = races.map(racePoints);
  return (races[0] ?? [])
    .map((_, i): CupRow => ({
      i,
      points: points.reduce((sum, p) => sum + p[i], 0),
      races: points.map((p) => p[i]),
      ms: races.reduce((sum, r) => sum + (r[i].dnf ? 0 : r[i].ms), 0),
      wins: points.filter((p) => p[i] === CUP_POINTS[0]).length,
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.ms - b.ms || a.i - b.i);
}
