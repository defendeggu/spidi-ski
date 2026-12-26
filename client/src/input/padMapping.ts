/**
 * Reads a gamepad into the controls of Spidi Ski. Pure (no DOM access) so it can be unit-tested.
 * Taken from Spidi Race / Spidi Run (same layouts), with the actions of a ski race (concept 5.2).
 *
 * Browsers report pads in two ways:
 * - mapping 'standard' (Chrome; Firefox for known pads): fixed button/axis order, triggers are buttons 6/7.
 * - no mapping (Firefox on Linux for some pads, Chrome for unknown pads): the raw order of the driver.
 *   Three layouts are known here: the DualShock 3 (hid-sony), the Logitech Chillstream (a PS3-style pad
 *   with Logitech's DirectInput order) and the Xbox layout (xpad and most generic pads), whose triggers
 *   are axes that rest at -1.
 */

export interface PadLike {
  id: string;
  mapping: string;
  index: number;
  buttons: readonly { pressed: boolean; value: number }[];
  axes: readonly number[];
}

export type PadKind = 'xbox' | 'playstation';

export interface PadState {
  index: number;
  kind: PadKind;
  /** left stick or d-pad: x right, y up, each −1..1 after the dead zone */
  moveX: number;
  moveY: number;
  /** right stick: x right, y up (tricks in the fun park) */
  camX: number;
  camY: number;
  /** R2 / RT analog 0..1: tuck (deeper = faster) */
  tuck: number;
  /** L2 / LT analog 0..1: brake */
  brake: number;
  /** ✕ / A: push off, jump */
  push: boolean;
  /** ○ / B: back in menus, leave the lobby */
  back: boolean;
  /** □ / X */
  west: boolean;
  /** △ / Y: switch camera */
  camera: boolean;
  /** L1 / LB, R1 / RB */
  l1: boolean;
  r1: boolean;
  pause: boolean;
  /** Select / Back */
  select: boolean;
  /** d-pad alone (menus) */
  dpadX: number;
  dpadY: number;
}

/** Logitech Chillstream (046d:cad1): shaped like a DualShock 3, so it gets the PlayStation buttons and labels. */
const isChillstream = (p: PadLike) => /046d.*cad1|chillstream/i.test(p.id);

export const isPlayStation = (p: PadLike) =>
  /054c|playstation|sony|dualshock|dualsense|wireless controller/i.test(p.id) || isChillstream(p);

/** Raw Linux evdev layout of a DualShock 3 (Firefox reports it without the standard mapping). */
const isRawPs3 = (p: PadLike) => p.mapping !== 'standard' && /054c.*0268|PLAYSTATION\(R\)3/i.test(p.id);

/**
 * D-pad of a raw HID pad: either one "hat" axis (Chrome on Windows: axis 9, -1 = up, clockwise in steps
 * of 2/7, about 1.29 at rest) or two hat axes after the sticks (Linux: axes 4 = x, 5 = y).
 */
function rawHat(p: PadLike): { x: number; y: number } {
  const h = p.axes[9];
  if (h !== undefined && Math.abs(h) <= 1.05) {
    const k = Math.round((h + 1) / (2 / 7)) & 7; // 0 up, 1 up-right, 2 right, … 7 up-left
    return { x: k >= 1 && k <= 3 ? 1 : k >= 5 ? -1 : 0, y: k === 7 || k <= 1 ? 1 : k >= 3 && k <= 5 ? -1 : 0 };
  }
  const x = p.axes[4] ?? 0, y = p.axes[5] ?? 0;
  return { x: Math.abs(x) > 0.5 ? Math.sign(x) : 0, y: Math.abs(y) > 0.5 ? -Math.sign(y) : 0 };
}

/** Lowest value seen per trigger axis: raw triggers only count once they were seen resting at -1. */
const triggerRest = new Map<string, number>();

function triggerAxis(p: PadLike, axis: number) {
  const v = p.axes[axis] ?? 0;
  const key = `${p.index}:${p.id}:${axis}`;
  const min = Math.min(triggerRest.get(key) ?? v, v);
  triggerRest.set(key, min);
  // before the first touch some browsers report 0 instead of -1: that must not count as pressed
  return min <= -0.5 ? Math.max(0, (v + 1) / 2) : 0;
}

/** For tests: forget the trigger rest positions. */
export function resetTriggers() {
  triggerRest.clear();
}

/**
 * Radial dead zone: inside `dead` nothing, beyond it the deflection is rescaled to 0..1, so small
 * movements stay possible right after the dead zone. Returns x right, y up.
 */
export function applyDeadZone(x: number, yDown: number, dead: number): [number, number] {
  const len = Math.hypot(x, yDown);
  if (len <= dead) return [0, 0];
  const scaled = Math.min(1, (len - dead) / (1 - dead));
  return [(x / len) * scaled, (-yDown / len) * scaled];
}

export function readPad(p: PadLike, dead = 0.15): PadState {
  const b = (i: number) => p.buttons[i]?.pressed ?? false;
  const v = (i: number) => p.buttons[i]?.value ?? 0;
  const trig = (i: number) => Math.max(v(i), b(i) ? 1 : 0);
  const kind: PadKind = isPlayStation(p) ? 'playstation' : 'xbox';

  let south: boolean, east: boolean, west: boolean, north: boolean, l1: boolean, r1: boolean, l2: number, r2: number;
  let start: boolean, select: boolean;
  // left stick x/y, right stick x/y (y down positive, as the browsers report it)
  let axes: [number, number, number, number];
  let dpad: { x: number; y: number };
  if (p.mapping === 'standard') {
    [south, east, west, north, l1, r1, start, select] = [b(0), b(1), b(2), b(3), b(4), b(5), b(9), b(8)];
    [l2, r2] = [trig(6), trig(7)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[3] ?? 0];
    dpad = { x: (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y: (b(12) ? 1 : 0) - (b(13) ? 1 : 0) };
  } else if (isRawPs3(p)) {
    // cross, circle, triangle, square, L1, R1, L2, R2, select, start, …, dpad up/down/left/right 13–16
    [south, east, west, north, l1, r1, start, select] = [b(0), b(1), b(3), b(2), b(4), b(5), b(9), b(8)];
    [l2, r2] = [trig(6), trig(7)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[3] ?? 0, p.axes[4] ?? 0];
    dpad = { x: (b(16) ? 1 : 0) - (b(15) ? 1 : 0), y: (b(13) ? 1 : 0) - (b(14) ? 1 : 0) };
  } else if (isChillstream(p)) {
    // Logitech DirectInput order: □ ✕ ○ △ L1 R1 L2 R2 select start L3 R3; axes LX LY RX RY (+ hat)
    [south, east, west, north, l1, r1, start, select] = [b(1), b(2), b(0), b(3), b(4), b(5), b(9), b(8)];
    [l2, r2] = [trig(6), trig(7)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[3] ?? 0];
    dpad = rawHat(p);
  } else {
    // Xbox evdev order: A B X Y LB RB back start guide LS RS; axes LX LY LT RX RY RT hatX hatY
    [south, east, west, north, l1, r1, start, select] = [b(0), b(1), b(2), b(3), b(4), b(5), b(7), b(6)];
    [l2, r2] = [triggerAxis(p, 2), triggerAxis(p, 5)];
    axes = [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[3] ?? 0, p.axes[4] ?? 0];
    const hx = p.axes[6] ?? 0, hy = p.axes[7] ?? 0;
    dpad = { x: Math.abs(hx) > 0.5 ? Math.sign(hx) : 0, y: Math.abs(hy) > 0.5 ? -Math.sign(hy) : 0 };
  }

  let [moveX, moveY] = applyDeadZone(axes[0], axes[1], dead);
  // the d-pad moves digitally (diagonals normalised)
  if (dpad.x || dpad.y) {
    const n = Math.hypot(dpad.x, dpad.y);
    // up or down alone must not block steering with the stick
    [moveX, moveY] = [dpad.x ? dpad.x / n : moveX, dpad.y / n];
  }
  const [camX, camY] = applyDeadZone(axes[2], axes[3], dead);

  return {
    index: p.index,
    kind,
    moveX,
    moveY,
    camX,
    camY,
    tuck: trigger(r2),
    brake: trigger(l2),
    push: south,
    back: east,
    west,
    camera: north,
    l1,
    r1,
    pause: start,
    select,
    dpadX: dpad.x,
    dpadY: dpad.y,
  };
}

/** Small dead zone for analog triggers (worn triggers rest slightly above 0), rescaled to 0..1. */
export function trigger(v: number, dead = 0.06) {
  return v <= dead ? 0 : Math.min(1, (v - dead) / (1 - dead));
}
