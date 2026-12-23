import { describe, expect, it } from 'vitest';
import { buildTrack, TRACKS } from '@spidi-ski/shared';
import { mapFit } from './minimap';

describe('map of the piste', () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('%s fits into the square, undistorted', (_, def) => {
    const t = buildTrack(def), to = mapFit(t.bounds(), 150);
    for (let s = 0; s <= t.length; s += 20) {
      const p = t.center(s);
      for (const v of to(p.x, p.z)) {
        expect(v).toBeGreaterThanOrEqual(9.9);
        expect(v).toBeLessThanOrEqual(140.1);
      }
    }
    const [x0, y0] = to(0, 0), [x1, y1] = to(100, 100);
    expect(x1 - x0).toBeCloseTo(y1 - y0, 6);
    expect(x1).toBeGreaterThan(x0);
  });
});
