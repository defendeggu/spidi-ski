import { describe, expect, it } from 'vitest';
import { TILT_DEAD, TILT_FULL, tiltSteer } from './touch';

describe('tilt steering (concept 5.3)', () => {
  it('ignores a slightly crooked phone, full lock at TILT_FULL', () => {
    expect(tiltSteer(TILT_DEAD - 1, 90)).toBe(0);
    expect(tiltSteer(TILT_FULL, 90)).toBe(1);
    expect(tiltSteer(60, 90)).toBe(1);
    // half way between the dead zone and full lock: half lock
    expect(tiltSteer(-(TILT_DEAD + (TILT_FULL - TILT_DEAD) / 2), 90)).toBeCloseTo(-0.5);
  });

  it('turned the other way round, the same tilt steers the other way', () => {
    expect(tiltSteer(20, 90)).toBeGreaterThan(0);
    expect(tiltSteer(20, 270)).toBeLessThan(0);
    expect(tiltSteer(20, -90)).toBeLessThan(0);
  });
});
