import { describe, expect, it, vi } from 'vitest';
import { buildCourse, buildTrack, placeDecor, rng, TRACKS } from '@spidi-ski/shared';

vi.mock('../renderer', () => ({ graphics: 'low' }));
const { Animal, herds, hiddenness } = await import('./wildlifePlan');
const { heliPad } = await import('./heliPad');

describe('chamois and ibex', () => {
  it.each(TRACKS.map((d) => [d.id, d] as const))('%s: both live beside the piste and never jump over the net', (_, def) => {
    const t = buildTrack(def), course = buildCourse(t, def.disciplines[0]), trees = placeDecor(t), list = herds(t, course, heliPad(t, course), trees);
    expect(new Set(list.map((h) => h.species))).toEqual(new Set(['chamois', 'ibex']));
    const rand = rng(1), seen = list.filter((h) => hiddenness(t, h.s, { x: h.x, y: t.heightAt(h.x, h.z).y, z: h.z }, trees) < 2);
    // most herds can be seen by those who come down
    expect(seen.length).toBeGreaterThan(list.length * 0.6);
    let still = 0, frames = 0;
    for (const h of list) {
      const a = new Animal(t, h, [], rand), start = { ...a.pos };
      let far = 0, high = 0;
      for (let k = 0; k < 30 * 48; k++) {
        // a skier stands beside them for the last seconds
        const calm = k < 30 * 40;
        a.update(1 / 30, calm ? [] : [a.pos]);
        const loc = t.locate(a.pos.x, a.pos.z);
        expect(Math.abs(loc.d)).toBeGreaterThan(t.netOffset(loc.s) + 1.5);
        far = Math.max(far, Math.hypot(a.pos.x - start.x, a.pos.z - start.z));
        high = Math.max(high, a.up);
        if (!calm) continue;
        frames++;
        if (a.phase < 0) still++;
      }
      expect(far).toBeGreaterThan(1);
      expect(high).toBeGreaterThan(0.3);
    }
    // left alone they mostly stand and look
    expect(still / frames).toBeGreaterThan(0.8);
  });
});
