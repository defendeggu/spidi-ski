import { describe, expect, it, vi } from 'vitest';
import { buildCourse, buildTrack, funpark, TRACKS } from '@spidi-ski/shared';

vi.mock('../renderer', () => ({ graphics: 'low' }));
const { floodLamps, floodLight } = await import('./floodPlan');
const { heliPad, PAD_RADIUS } = await import('./heliPad');

describe('floodlight', () => {
  it.each([...TRACKS, funpark].map((d) => [d.id, d] as const))('%s: masts stand behind the nets, all along the piste', (_, def) => {
    const t = buildTrack(def), course = buildCourse(t, def.disciplines[0]), pad = heliPad(t, course), lamps = floodLamps(t, course, pad);
    let last = 0;
    for (const l of lamps) {
      const loc = t.locate(l.x, l.z);
      expect(Math.abs(loc.d)).toBeGreaterThan(t.netOffset(loc.s) + 1);
      expect(Math.hypot(l.x - pad.x, l.z - pad.z)).toBeGreaterThan(PAD_RADIUS);
      // no long gaps, even where one had to be left out
      expect(l.s - last).toBeLessThan(200);
      last = l.s;
    }
    expect(course.finishS - last).toBeLessThan(200);
  });

  it.each([...TRACKS, funpark].map((d) => [d.id, d] as const))('%s: bright on the whole piste, dark in the forest, without steps', (_, def) => {
    const t = buildTrack(def), course = buildCourse(t, def.disciplines[0]);
    for (let s = 0; s < t.length - 1; s++) {
      const half = t.widthAt(s) / 2;
      for (const d of [-half, 0, half]) {
        expect(floodLight(t, course, s, d)).toBeGreaterThan(0.45);
        expect(floodLight(t, course, s, d)).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(floodLight(t, course, s + 1, 0) - floodLight(t, course, s, 0))).toBeLessThan(0.06);
    }
    expect(floodLight(t, course, t.length / 2, 90)).toBeLessThan(0.06);
  });
});
