import { describe, expect, it } from 'vitest';
import { decodeInputs, encodeInputs } from './replay';
import { BTN, makeInput, packInput, unpackInput } from './skier/input';

describe('replay format', () => {
  it('packs every input without loss', () => {
    for (const i of [makeInput(-1), makeInput(1, 1, 1, 255), makeInput(0), makeInput(0.31, 0.2, 0.7, BTN.push)]) expect(unpackInput(packInput(i))).toEqual(i);
  });

  it('survives encoding, long and short runs', () => {
    const log = Array.from({ length: 3000 }, (_, k) => packInput(makeInput(k < 1000 ? 0.5 : Math.sin(k / 9), k % 300 < 200 ? 1 : 0, 0, k % 50 ? 0 : 1)));
    expect(decodeInputs(encodeInputs(log))).toEqual(log);
    expect(decodeInputs('')).toEqual([]);
  });

  it('refuses broken and too long data', () => {
    const long = encodeInputs(Array(1001).fill(5));
    expect(decodeInputs(long, 1000)).toBeNull();
    expect(decodeInputs(long, 1001)).toHaveLength(1001);
    for (const bad of [null, 7, {}, 'ä', 'AAAA', '====', 'AAAAAAA', 'x'.repeat(1e6)]) expect(decodeInputs(bad)).toBeNull();
  });

  it('keeps any 32 bit number within the allowed range', () => {
    const i = unpackInput(0xffffff00);
    expect(i.steer).toBe(-127);
    expect(i.tuck).toBe(127);
    expect(i.brake).toBe(127);
  });
});
