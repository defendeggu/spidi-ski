/**
 * Input of one skier for one simulation tick, quantized so the simulation stays deterministic and
 * replays stay compact (concept 7.3): steering −127..127 (right positive), tuck and brake 0..127,
 * buttons as a bit field.
 */
export interface SkierInput {
  steer: number;
  tuck: number;
  brake: number;
  buttons: number;
}

export const BTN = {
  /** push off with the poles; jump (M2) */
  push: 1,
} as const;

export const NO_INPUT: Readonly<SkierInput> = Object.freeze({ steer: 0, tuck: 0, brake: 0, buttons: 0 });

const q = (v: number, lo: number) => Math.max(lo, Math.min(127, Math.round(v * 127)));

/** Builds an input from steering (−1..1), tuck and brake (0..1) and buttons. */
export function makeInput(steer: number, tuck = 0, brake = 0, buttons = 0): SkierInput {
  return { steer: q(steer, -127), tuck: q(tuck, 0), brake: q(brake, 0), buttons: buttons & 255 };
}
