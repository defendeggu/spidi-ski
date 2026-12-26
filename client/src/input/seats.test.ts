import { describe, expect, it } from 'vitest';
import { availableDevices, deviceKey, deviceOf, Seats } from './seats';

describe('lobby seats (concept 5.4)', () => {
  it('every device gets the next free seat, once', () => {
    const s = new Seats();
    expect(s.join({ kind: 'pad', index: 1 })).toBe(0);
    expect(s.join({ kind: 'keys', index: 0 })).toBe(1);
    expect(s.join({ kind: 'pad', index: 1 })).toBe(-1);
    expect(s.join({ kind: 'touch' })).toBe(2);
    expect(s.join({ kind: 'pad', index: 0 })).toBe(3);
    expect(s.join({ kind: 'keys', index: 1 })).toBe(-1);
    expect(s.count).toBe(4);
  });

  it('a player who leaves frees his seat for the next one', () => {
    const s = new Seats();
    s.join({ kind: 'keys', index: 0 });
    s.join({ kind: 'keys', index: 1 });
    s.join({ kind: 'pad', index: 0 });
    expect(s.leave({ kind: 'keys', index: 1 })).toBe(1);
    expect(s.lastKeyboard()).toEqual({ kind: 'keys', index: 0 });
    expect(s.join({ kind: 'pad', index: 2 })).toBe(1);
  });

  it('every player chooses his controls; a device in use is swapped', () => {
    const s = new Seats(), all = availableDevices([0], false);
    s.join({ kind: 'keys', index: 0 });
    s.join({ kind: 'keys', index: 1 });
    // player 1 takes the gamepad, player 2 the arrow keys that became free
    expect(s.assign(0, { kind: 'pad', index: 0 })).toBe(true);
    expect(s.assign(1, { kind: 'keys', index: 0 })).toBe(true);
    expect(s.players().map((p) => p.slot)).toEqual([{ keys: null, pad: 0, touch: false }, { keys: 0, pad: null, touch: false }]);
    // and back the other way round: both swap
    expect(s.assign(0, { kind: 'keys', index: 0 })).toBe(true);
    expect(s.seats.slice(0, 2)).toEqual([{ kind: 'keys', index: 0 }, { kind: 'pad', index: 0 }]);
    expect(s.assign(0, { kind: 'keys', index: 0 })).toBe(false);
    // a free seat takes an unused device, never one of the others
    expect(s.assign(2, { kind: 'pad', index: 0 })).toBe(false);
    expect(s.unused(all)).toEqual({ kind: 'keys', index: 1 });
    expect(s.assign(2, s.unused(all)!)).toBe(true);
    expect(s.unused(all)).toBeNull();
  });

  it('only devices that are there can be chosen', () => {
    const all = availableDevices([0, 1], true);
    expect(all.map(deviceKey)).toEqual(['keys:0', 'keys:1', 'pad:0', 'pad:1', 'touch']);
    expect(deviceOf('pad:1', all)).toEqual({ kind: 'pad', index: 1 });
    expect(deviceOf('pad:2', all)).toBeNull();
    expect(deviceOf('', all)).toBeNull();
  });

  it('a single player drives with all devices, in splitscreen everyone with his own', () => {
    const s = new Seats();
    s.join({ kind: 'pad', index: 2 });
    expect(s.players()).toEqual([{ seat: 0, slot: { keys: 0, allKeys: true, pad: 2, touch: true } }]);
    s.join({ kind: 'keys', index: 1 });
    s.leave({ kind: 'pad', index: 2 });
    s.join({ kind: 'pad', index: 0 });
    expect(s.players()).toEqual([
      { seat: 0, slot: { keys: null, pad: 0, touch: false } },
      { seat: 1, slot: { keys: 1, pad: null, touch: false } },
    ]);
  });
});
