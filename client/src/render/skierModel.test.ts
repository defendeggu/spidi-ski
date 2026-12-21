import { describe, expect, it } from 'vitest';
import { solveKnee } from './skierModel';

describe('leg IK', () => {
  it('keeps both bone lengths and bends the knee forwards (−Z)', () => {
    for (const hip of [[0.96, 0.06], [0.6, 0.16], [0.8, 0.1]] as [number, number][]) {
      const k = solveKnee([0.11, 0], hip, 0.45, 0.45);
      expect(Math.hypot(k[0] - 0.11, k[1])).toBeCloseTo(0.45, 6);
      expect(Math.hypot(hip[0] - k[0], hip[1] - k[1])).toBeCloseTo(0.45, 6);
      expect(k[1]).toBeLessThan(hip[1]);
    }
  });

  it('a lower hip bends the knee further forward', () => {
    expect(solveKnee([0.11, 0], [0.6, 0.16])[1]).toBeLessThan(solveKnee([0.11, 0], [0.96, 0.06])[1]);
  });

  it('stretches fully when the hip is out of reach', () => {
    const k = solveKnee([0, 0], [2, 0], 0.45, 0.45);
    expect(k[0]).toBeCloseTo(0.45, 3);
  });
});
