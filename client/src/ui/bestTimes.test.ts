import { describe, expect, it } from 'vitest';
import { bestTime, formatDiff, submitTime } from './bestTimes';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('local best times', () => {
  it('keeps only a faster run per piste and discipline', () => {
    const s = memory();
    expect(bestTime('a', 'abfahrt', s)).toBeNull();
    expect(submitTime('a', 'abfahrt', { ms: 60000, splits: [20000], name: 'X' }, s)).toBe(true);
    expect(submitTime('a', 'abfahrt', { ms: 61000, splits: [], name: 'Y' }, s)).toBe(false);
    expect(submitTime('a', 'abfahrt', { ms: 59000, splits: [], name: 'Z' }, s)).toBe(true);
    expect(bestTime('a', 'abfahrt', s)?.name).toBe('Z');
    expect(bestTime('a', 'riesenslalom', s)).toBeNull();
  });

  it('ignores broken data', () => {
    const s = memory();
    s.setItem('spidi-ski-best', '{"a:abfahrt":{"ms":"fast"}}');
    expect(bestTime('a', 'abfahrt', s)).toBeNull();
    s.setItem('spidi-ski-best', 'kaputt');
    expect(bestTime('a', 'abfahrt', s)).toBeNull();
  });

  it('formats differences', () => {
    expect(formatDiff(-1300)).toBe('−1.30');
    expect(formatDiff(420)).toBe('+0.42');
  });
});
