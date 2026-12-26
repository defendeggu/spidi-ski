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
  /** rides in somebody's slipstream: set by the simulation (or claimed by a network client and checked by the server) */
  draft: 2,
  /** first tick of a race: pushed too early, before the start signal (set by the simulation) */
  early: 4,
  /** fun park, right stick: spin left / right, front flip, back flip */
  spinL: 8,
  spinR: 16,
  flipF: 32,
  flipB: 64,
} as const;

export const NO_INPUT: Readonly<SkierInput> = Object.freeze({ steer: 0, tuck: 0, brake: 0, buttons: 0 });

const q = (v: number, lo: number) => Math.max(lo, Math.min(127, Math.round(v * 127)));

/** Builds an input from steering (−1..1), tuck and brake (0..1) and buttons. */
export function makeInput(steer: number, tuck = 0, brake = 0, buttons = 0): SkierInput {
  return { steer: q(steer, -127), tuck: q(tuck, 0), brake: q(brake, 0), buttons: buttons & 255 };
}

/** One input as a 32 bit number (replay log): steering + 128, tuck, brake, buttons, one byte each. */
export const packInput = (i: SkierInput) => (((i.steer + 128) & 255) | (i.tuck << 8) | (i.brake << 16) | (i.buttons << 24)) >>> 0;

/** Back from a packed number; every value ends up in its allowed range, whatever the number is. */
export const unpackInput = (p: number): SkierInput => ({
  steer: Math.max(-127, (p & 255) - 128),
  tuck: Math.min(127, (p >>> 8) & 255),
  brake: Math.min(127, (p >>> 16) & 255),
  buttons: p >>> 24,
});
