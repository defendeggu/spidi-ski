import { describe, expect, it } from 'vitest';
import { PadSlots } from './padSlots';

const ps3 = { id: 'PS3', index: 0 }, logi = { id: 'Logitech', index: 1 };
const ids = (l: ({ id: string } | null)[]) => l.map((p) => p?.id ?? null);

describe('gamepad places', () => {
  it('a pad that drops out does not move the others up', () => {
    const s = new PadSlots();
    expect(ids(s.update([ps3, logi]))).toEqual(['PS3', 'Logitech']);
    expect(ids(s.update([logi]))).toEqual([null, 'Logitech']);
    expect(ids(s.update([]))).toEqual([null, null]);
  });

  it('both come back to their own place, in any order and at any index of the browser', () => {
    const s = new PadSlots();
    s.update([ps3, logi]);
    s.update([]);
    expect(ids(s.update([{ id: 'Logitech', index: 0 }]))).toEqual([null, 'Logitech']);
    expect(ids(s.update([{ id: 'Logitech', index: 0 }, { id: 'PS3', index: 2 }]))).toEqual(['PS3', 'Logitech']);
  });

  it('a replacement takes the empty place, one more pad a new one', () => {
    const s = new PadSlots();
    s.update([ps3, logi]);
    s.update([logi]);
    expect(ids(s.update([logi, { id: 'Xbox', index: 0 }]))).toEqual(['Xbox', 'Logitech']);
    expect(ids(s.update([logi, { id: 'Xbox', index: 0 }, { id: 'PS3', index: 2 }]))).toEqual(['Xbox', 'Logitech', 'PS3']);
  });

  it('two pads of the same kind keep their places', () => {
    const s = new PadSlots(), a = { id: 'PS3', index: 0 }, b = { id: 'PS3', index: 1 };
    expect(s.update([a, b])).toEqual([a, b]);
    expect(s.update([b])).toEqual([null, b]);
    expect(s.update([a, b])).toEqual([a, b]);
  });
});
