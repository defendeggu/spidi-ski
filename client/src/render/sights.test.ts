import { describe, expect, it, vi } from 'vitest';
import { buildCourse, buildTrack, TRACKS } from '@spidi-ski/shared';

vi.mock('../renderer', () => ({ graphics: 'low' }));
const { freeHouses } = await import('./sights');
const { heliPad } = await import('./heliPad');

describe('houses beside a real piste', () => {
  it('stand outside the nets and away from the helicopter', () => {
    const def = TRACKS.find((x) => x.id === 'streif')!, t = buildTrack(def), course = buildCourse(t, 'abfahrt'), pad = heliPad(t, course);
    const list = freeHouses(t, course, pad);
    expect(list.length).toBeGreaterThan(12);
    for (const [x, z, l, b, a] of list) {
      expect(Math.hypot(x - pad.x, z - pad.z)).toBeGreaterThan(14);
      for (const i of [-1, 1]) for (const k of [-1, 1]) {
        const px = x + (i * l * Math.cos(a) - k * b * Math.sin(a)) / 2, pz = z + (i * l * Math.sin(a) + k * b * Math.cos(a)) / 2, loc = t.locate(px, pz);
        if (loc.beyond === 0) expect(Math.abs(loc.d)).toBeGreaterThan(t.netOffset(loc.s));
      }
    }
  });
  it('pistes without houses on the map have none', () => {
    const def = TRACKS.find((x) => x.id === 'felsenegg')!, t = buildTrack(def), course = buildCourse(t, 'abfahrt');
    expect(freeHouses(t, course, heliPad(t, course))).toEqual([]);
  });
});
