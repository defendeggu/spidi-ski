import { describe, expect, it } from 'vitest';
import { KEY_STEER_DOWN, KEY_STEER_UP, rampSteer } from './keyRamp';

/** Holds a target for `sec` seconds at 60 frames per second. */
function hold(start: number, target: number, sec: number) {
  let v = start;
  for (let i = 0; i < Math.round(sec * 60); i++) v = rampSteer(v, target, 1 / 60);
  return v;
}

describe('keyboard steering ramp', () => {
  it('builds up to full lock in KEY_STEER_UP seconds, a tap steers only a little', () => {
    expect(hold(0, 1, 0.1)).toBeGreaterThan(0.2);
    expect(hold(0, 1, 0.1)).toBeLessThan(0.5);
    expect(hold(0, 1, KEY_STEER_UP + 0.02)).toBe(1);
    expect(hold(0, -1, 1)).toBe(-1);
  });

  it('lets go faster than it builds up', () => {
    expect(hold(1, 0, KEY_STEER_DOWN + 0.02)).toBe(0);
  });

  it('switching sides goes through the middle', () => {
    const v = hold(1, -1, KEY_STEER_DOWN / 2);
    expect(v).toBeGreaterThan(0);
    expect(hold(1, -1, KEY_STEER_DOWN + KEY_STEER_UP + 0.05)).toBe(-1);
  });
});
