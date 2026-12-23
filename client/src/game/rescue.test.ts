import { describe, expect, it, vi } from 'vitest';

vi.mock('../renderer', () => ({ graphics: 'low' }));
const { rescueFlight } = await import('./rescue');

describe('flight of the rescue helicopter', () => {
  it('first up, then away, never back down', () => {
    expect(rescueFlight(0)).toEqual({ up: 0, away: 0, lean: 0 });
    let last = rescueFlight(0);
    for (let t = 0.1; t <= 11; t += 0.1) {
      const f = rescueFlight(t);
      expect(f.up).toBeGreaterThanOrEqual(last.up);
      expect(f.away).toBeGreaterThanOrEqual(last.away);
      // over the trees before it moves far
      if (f.away > 15) expect(f.up).toBeGreaterThan(15);
      last = f;
    }
    expect(last.away).toBeGreaterThan(90);
  });
});
