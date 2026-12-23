import { describe, expect, it } from 'vitest';
import { sectionAt } from './hud';

describe('name of the part of the piste', () => {
  const list = [{ at: 0, name: 'Start' }, { at: 0.4, name: 'Mitte' }, { at: 0.9, name: 'Ziel' }];
  it('is the last one that has begun', () => {
    expect([0, 0.39, 0.4, 0.89, 1].map((p) => sectionAt(list, p))).toEqual(['Start', 'Start', 'Mitte', 'Mitte', 'Ziel']);
  });
  it('is empty before the first one and without names', () => {
    expect(sectionAt([{ at: 0.1, name: 'x' }], 0.05)).toBe('');
    expect(sectionAt([], 0.5)).toBe('');
  });
});
