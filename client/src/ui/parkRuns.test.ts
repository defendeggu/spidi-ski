import { describe, expect, it } from 'vitest';
import { addParkRun, formatPoints, PARK_LIST, parkRuns } from './parkRuns';

const memory = (start?: string) => {
  let v: string | null = start ?? null;
  return { getItem: () => v, setItem: (_: string, x: string) => void (v = x) };
};
const run = (points: number) => ({ name: 'Mia', points, trick: 'Backflip', date: '2026-12-26' });

describe('fun park list', () => {
  it('keeps the best runs in order and tells the place', () => {
    const s = memory();
    expect(addParkRun(run(500), s)).toBe(1);
    expect(addParkRun(run(900), s)).toBe(1);
    expect(addParkRun(run(700), s)).toBe(2);
    expect(parkRuns(s).map((r) => r.points)).toEqual([900, 700, 500]);
    for (let i = 0; i < PARK_LIST; i++) addParkRun(run(1000), s);
    expect(addParkRun(run(600), s)).toBe(0);
    expect(addParkRun(run(0), s)).toBe(0);
    expect(parkRuns(s).length).toBe(PARK_LIST);
  });

  it('ignores broken data', () => {
    expect(parkRuns(memory('{'))).toEqual([]);
    expect(parkRuns(memory('[{"points":"x"},null,3]'))).toEqual([]);
  });

  it('writes thousands the Swiss way', () => {
    expect([50, 1250, 12500].map(formatPoints)).toEqual(['50', "1'250", "12'500"]);
  });
});
