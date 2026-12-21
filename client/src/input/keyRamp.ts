/**
 * Keyboard steering builds up in KEY_STEER_UP seconds and lets go faster (KEY_STEER_DOWN): taps steer finely.
 * Pure functions without DOM access, so they can be tested in Node.
 */
export const KEY_STEER_UP = 0.3;
export const KEY_STEER_DOWN = 0.12;

export function rampSteer(current: number, target: number, dt: number) {
  // releasing, or pressing the other side, first returns to the middle at the faster release rate
  const goal = current !== 0 && Math.sign(target) !== Math.sign(current) ? 0 : target;
  const rate = goal === 0 ? 1 / KEY_STEER_DOWN : 1 / KEY_STEER_UP;
  const step = rate * dt;
  return Math.abs(goal - current) <= step ? goal : current + Math.sign(goal - current) * step;
}
