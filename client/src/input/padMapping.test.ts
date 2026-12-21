import { beforeEach, describe, expect, it } from 'vitest';
import { applyDeadZone, readPad, resetTriggers, trigger, type PadLike } from './padMapping';

/** A pad with n buttons and m axes; `press` sets buttons (value 1), `axes` overrides axis values, `values` analog buttons. */
function pad(id: string, mapping: string, n: number, m: number, press: number[] = [], axes: Record<number, number> = {}, values: Record<number, number> = {}): PadLike {
  return {
    id, mapping, index: 0,
    buttons: Array.from({ length: n }, (_, i) => ({ pressed: press.includes(i), value: values[i] ?? (press.includes(i) ? 1 : 0) })),
    axes: Array.from({ length: m }, (_, i) => axes[i] ?? 0),
  };
}

const XBOX = 'Microsoft X-Box 360 pad (STANDARD GAMEPAD Vendor: 045e Product: 028e)';
const XBOX_RAW = '045e-028e-Microsoft X-Box 360 pad';
const PS3 = 'Sony PLAYSTATION(R)3 Controller (STANDARD GAMEPAD Vendor: 054c Product: 0268)';
const PS3_RAW = '054c-0268-Sony PLAYSTATION(R)3 Controller';
const CHILL_LINUX = '046d-cad1-Logitech Logitech Chillstream Controller';
const CHILL_WIN = 'Logitech Chillstream Controller (Vendor: 046d Product: cad1)';

beforeEach(() => resetTriggers());

const REST = { moveX: 0, moveY: 0, camX: 0, camY: 0, tuck: 0, brake: 0, push: false, back: false, camera: false, pause: false, select: false };

describe('Xbox / standard gamepad (concept 5.2)', () => {
  const at = (press: number[], axes: Record<number, number> = {}, values: Record<number, number> = {}) =>
    readPad(pad(XBOX, 'standard', 17, 4, press, axes, values));

  it('nothing happens at rest', () => {
    expect(at([])).toMatchObject({ ...REST, kind: 'xbox' });
  });

  it('A pushes off, B goes back, Y switches the camera, Start pauses', () => {
    expect(at([0]).push).toBe(true);
    expect(at([1]).back).toBe(true);
    expect(at([3]).camera).toBe(true);
    expect(at([9]).pause).toBe(true);
    expect(at([8]).select).toBe(true);
  });

  it('RT tucks and LT brakes, both analog', () => {
    expect(at([7]).tuck).toBeCloseTo(1);
    expect(at([6]).brake).toBeCloseTo(1);
    const half = at([], {}, { 7: 0.53 }).tuck;
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
    // a trigger resting slightly above 0 does not tuck
    expect(at([], {}, { 7: 0.04 }).tuck).toBe(0);
  });

  it('left stick steers, d-pad steers digitally', () => {
    expect(at([], { 0: 1, 1: 0 }).moveX).toBeCloseTo(1);
    expect(at([], { 0: -0.6, 1: 0 }).moveX).toBeLessThan(-0.4);
    expect(at([14])).toMatchObject({ moveX: -1, dpadX: -1 });
    expect(at([12])).toMatchObject({ moveY: 1, dpadY: 1 });
  });

  it('raw evdev layout (Firefox on Linux): triggers are axes resting at -1', () => {
    const raw = (press: number[], axes: Record<number, number>) => readPad(pad(XBOX_RAW, '', 11, 8, press, axes));
    expect(raw([], { 2: -1, 5: -1 })).toMatchObject(REST);
    expect(raw([], { 2: -1, 5: 1 }).tuck).toBeCloseTo(1);
    expect(raw([], { 2: 0, 5: -1 }).brake).toBeCloseTo(0.47, 1);
    expect(raw([], { 2: -1, 5: -1, 7: -1 }).moveY).toBe(1);
    expect(raw([7], { 2: -1, 5: -1 }).pause).toBe(true);
  });

  it('raw triggers reported as 0 before the first touch do not count as pressed', () => {
    expect(readPad(pad(XBOX_RAW, '', 11, 8)).tuck).toBe(0);
    expect(readPad(pad(XBOX_RAW, '', 11, 8)).brake).toBe(0);
  });
});

describe('PlayStation controller', () => {
  it('standard mapping: ✕ push, ○ back, △ camera, R2 tuck, L2 brake', () => {
    const at = (press: number[]) => readPad(pad(PS3, 'standard', 17, 4, press));
    expect(at([]).kind).toBe('playstation');
    expect(at([0]).push).toBe(true);
    expect(at([1]).back).toBe(true);
    expect(at([3]).camera).toBe(true);
    expect(at([7]).tuck).toBeCloseTo(1);
    expect(at([6]).brake).toBeCloseTo(1);
  });

  it('raw DualShock 3 layout: △ is button 2, d-pad 13–16', () => {
    const at = (press: number[], axes: Record<number, number> = {}) => readPad(pad(PS3_RAW, '', 17, 6, press, axes));
    expect(at([0]).push).toBe(true);
    expect(at([2]).camera).toBe(true);
    expect(at([16]).moveX).toBe(1);
    expect(at([13]).moveY).toBe(1);
    expect(at([7]).tuck).toBeCloseTo(1);
  });
});

describe('Logitech Chillstream (PS3-style)', () => {
  const HAT_REST = 1.2857;
  it('is a PlayStation pad with DirectInput order: □0 ✕1 ○2 △3', () => {
    const at = (press: number[]) => readPad(pad(CHILL_LINUX, '', 12, 6, press));
    expect(at([])).toMatchObject({ ...REST, kind: 'playstation' });
    expect(at([1]).push).toBe(true);
    expect(at([2]).back).toBe(true);
    expect(at([3]).camera).toBe(true);
    expect(at([7]).tuck).toBeCloseTo(1);
    expect(at([9]).pause).toBe(true);
  });

  it('d-pad via hat axes on Linux and the single hat axis 9 on Windows', () => {
    expect(readPad(pad(CHILL_LINUX, '', 12, 6, [], { 4: 1 })).moveX).toBe(1);
    expect(readPad(pad(CHILL_LINUX, '', 12, 6, [], { 5: -1 })).moveY).toBe(1);
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: HAT_REST }))).toMatchObject({ moveX: 0, moveY: 0 });
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: -1 + (2 / 7) * 2 })).moveX).toBe(1);
    expect(readPad(pad(CHILL_WIN, '', 12, 10, [], { 9: -1 })).moveY).toBe(1);
  });
});

describe('dead zones', () => {
  it('stick: ignores small deflections and rescales the rest to 0..1', () => {
    expect(applyDeadZone(0.1, 0.05, 0.15)).toEqual([0, 0]);
    expect(applyDeadZone(0.575, 0, 0.15)[0]).toBeCloseTo(0.5);
    expect(applyDeadZone(1, 0, 0.15)[0]).toBeCloseTo(1);
    expect(applyDeadZone(0, -1, 0.15)[1]).toBeCloseTo(1);
  });

  it('a larger dead zone set in the menu is respected', () => {
    expect(readPad(pad(XBOX, 'standard', 17, 4, [], { 0: 0.3 }), 0.35).moveX).toBe(0);
    expect(readPad(pad(XBOX, 'standard', 17, 4, [], { 0: 0.3 }), 0.15).moveX).toBeGreaterThan(0);
  });

  it('trigger: 0 near rest, 1 at full press', () => {
    expect(trigger(0.05)).toBe(0);
    expect(trigger(1)).toBe(1);
    expect(trigger(0.53)).toBeCloseTo(0.5, 2);
  });
});
