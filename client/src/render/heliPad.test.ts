import { describe, expect, it } from 'vitest';
import { buildCourse, buildTrack, TRACKS } from '@spidi-ski/shared';
import { heliPad, PAD_RADIUS } from './heliPad';

describe('parked rescue helicopter', () => {
  it.each(TRACKS.map((d) => [d.id, d] as const))('%s: stands beside the piste, behind the net, on fairly level ground', (_, def) => {
    const t = buildTrack(def), pad = heliPad(t, buildCourse(t, def.disciplines[0]));
    const loc = t.locate(pad.x, pad.z);
    const room = Math.abs(loc.d) - t.netOffset(loc.s);
    expect(room).toBeGreaterThan(PAD_RADIUS + 2);
    expect(room).toBeLessThan(PAD_RADIUS + 20);
    expect(t.atLandmark(loc.s, 30)).toBe(false);
    // the pad evens out the rest
    expect(pad.y - pad.low).toBeLessThan(6);
    expect(Math.abs(pad.y - t.center(loc.s).y)).toBeLessThan(9);
  });
});
