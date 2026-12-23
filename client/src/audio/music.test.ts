import { expect, it } from 'vitest';
import { PIECES } from './music';

it('every piece is complete: one melody bar per chord, steps inside the bar', () => {
  for (const [name, p] of Object.entries(PIECES)) {
    expect(p.lead.length, name).toBe(p.chords.length);
    for (const bar of p.lead) expect(bar, name).toHaveLength(8);
    for (const k of [...p.bass, ...p.kick, ...p.snare, ...p.hat]) expect(k >= 0 && k < 16, name).toBe(true);
  }
});
