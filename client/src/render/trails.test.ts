import { describe, expect, it } from 'vitest';
import { SkiTrail } from './trails';

const at = (z: number) => ({ x: 0, y: 0, z });

describe('SkiTrail', () => {
  it('adds a point only every SPACING metres', () => {
    const t = new SkiTrail();
    for (let z = 0; z > -7; z -= 0.1) t.add(at(z), 0);
    // 7 m at 0.7 m spacing: about 10 points
    expect(t.points).toBeGreaterThanOrEqual(9);
    expect(t.points).toBeLessThanOrEqual(11);
  });

  it('breaks the trail with an invisible point after lift()', () => {
    const t = new SkiTrail();
    t.add(at(0), 0);
    t.add(at(-1), 0);
    t.lift();
    t.add(at(-10), 0);
    // two points, the closing copy, the first point of the new piece
    expect(t.points).toBe(4);
    const alpha = t.mesh.geometry.attributes.color.array as Float32Array;
    expect(alpha[2 * 16 + 3]).toBe(0);
    expect(alpha[3 * 16 + 3]).toBe(0);
    expect(alpha[1 * 16 + 3]).toBeGreaterThan(0);
  });

  it('keeps a fixed number of points, the oldest drop out', () => {
    const t = new SkiTrail();
    for (let i = 0; i < 2000; i++) t.add(at(-i), 0);
    expect(t.points).toBe(420);
    t.clear();
    expect(t.points).toBe(0);
  });
});
