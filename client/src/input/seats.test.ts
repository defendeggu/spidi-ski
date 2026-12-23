import { describe, expect, it } from 'vitest';
import { Seats } from './seats';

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
