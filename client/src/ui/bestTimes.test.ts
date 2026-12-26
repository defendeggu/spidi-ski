import { describe, expect, it } from 'vitest';
import { PHYSICS } from '@spidi-ski/shared';
import { bestTime, formatDiff, ownGhost, saveGhost, submitTime } from './bestTimes';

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

  it('a course that was set anew starts afresh, the old time stays stored', () => {
    const s = memory(), old = { ms: 61000, splits: [], name: 'Alt', date: '2026-12-24' };
    s.setItem('spidi-ski-best', JSON.stringify({ 'chuenisbaergli:riesenslalom': old, 'chuenisbaergli:abfahrt': old }));
    expect(bestTime('chuenisbaergli', 'riesenslalom', s)).toBeNull();
    expect(bestTime('chuenisbaergli', 'abfahrt', s)?.ms).toBe(61000);
    expect(submitTime('chuenisbaergli', 'riesenslalom', { ms: 75000, splits: [], name: 'Neu' }, s)).toBe(true);
    expect(bestTime('chuenisbaergli', 'riesenslalom', s)?.name).toBe('Neu');
    expect(s.getItem('spidi-ski-best')).toContain('Alt');
  });

  it('ignores broken data', () => {
    const s = memory();
    s.setItem('spidi-ski-best', '{"a:abfahrt":{"ms":"fast"}}');
    expect(bestTime('a', 'abfahrt', s)).toBeNull();
    s.setItem('spidi-ski-best', 'kaputt');
    expect(bestTime('a', 'abfahrt', s)).toBeNull();
  });

  it('keeps the best run that fits the physics as the ghost, also behind an older best time', () => {
    const s = memory(), run = (ms: number) => ({ name: 'X', ms, lane: 0, inputs: 'AAAA' });
    const key = 'spidi-ski-ghost:felsenegg:superg';
    submitTime('felsenegg', 'superg', { ms: 90000, splits: [], name: 'X' }, s);
    s.setItem(key, JSON.stringify({ ...run(90000), physics: PHYSICS - 1 }));
    expect(ownGhost('felsenegg', 'superg', s)).toBeNull();
    // slower than the best time, but the only ride that can be ridden again
    expect(submitTime('felsenegg', 'superg', { ms: 124000, splits: [], name: 'X' }, s)).toBe(false);
    expect(saveGhost('felsenegg', 'superg', run(124000), s)).toBe(true);
    expect(ownGhost('felsenegg', 'superg', s)?.ms).toBe(124000);
    expect(saveGhost('felsenegg', 'superg', run(130000), s)).toBe(false);
    expect(saveGhost('felsenegg', 'superg', run(110000), s)).toBe(true);
    expect(ownGhost('felsenegg', 'superg', s)?.ms).toBe(110000);
  });

  it('formats differences', () => {
    expect(formatDiff(-1300)).toBe('−1.30');
    expect(formatDiff(420)).toBe('+0.42');
  });
});
