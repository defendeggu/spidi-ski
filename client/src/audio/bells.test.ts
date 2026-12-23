import { describe, expect, it } from 'vitest';
import { seamless } from './bells';

describe('loop of the recorded bells', () => {
  it('goes on at its end where it begins', () => {
    const d = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 40)), out = seamless(d, 50, 100);
    expect(out).toHaveLength(850);
    // the first sample follows the last one as in the recording
    expect(out[0]).toBeCloseTo(d[900], 6);
    expect(out.at(-1)).toBeCloseTo(d[899], 6);
    expect(out[400]).toBeCloseTo(d[450], 6);
  });
});
