import { describe, expect, it } from 'vitest';
import { RACE } from '../race/race';
import { buildTrack, fieldHeight } from '../track/track';
import { TRACKS } from './index';

/** Acceptance of milestone M9: line within 5 m of OpenStreetMap, height difference within 2 %. */
describe('real pistes', () => {
  const real = TRACKS.flatMap((def) => (def.geo ? [[def.id, def, def.geo] as const] : []));

  it('there are four of them', () => expect(real).toHaveLength(4));

  it.each(real)('%s: the piste lies on the line of the map', (_, def, geo) => {
    const t = buildTrack(def);
    const off = geo.line.map(([x, z]) => {
      const loc = t.locate(x, z);
      return Math.hypot(loc.d, loc.beyond);
    });
    expect(Math.max(...off)).toBeLessThan(5);
    // and covers all of it, from the start to the finish line
    expect(t.locate(...geo.line[0]).s).toBeLessThan(5);
    expect(Math.abs(t.locate(...geo.line.at(-1)!).s - (t.length - RACE.finishBeforeEnd))).toBeLessThan(5);
  });

  it.each(real)('%s: height difference as in the terrain model', (_, def, geo) => {
    const t = buildTrack(def), drop = t.center(0).y - t.center(t.length - RACE.finishBeforeEnd).y;
    expect(Math.abs(drop / (geo.start - geo.finish) - 1)).toBeLessThan(0.02);
  });

  it.each(real)('%s: far from the piste lies the real ground, without a step on the way there', (_, def, geo) => {
    const t = buildTrack(def), f = geo.terrain;
    expect(f.h).toHaveLength(f.nx * f.nz);
    for (let s = 50; s < t.length; s += 100) for (const side of [-1, 1]) {
      const at = (e: number) => {
        const c = t.center(s), tg = t.tangent(s), d = side * (t.widthAt(s) / 2 + e);
        return { x: c.x - tg.z * d, z: c.z + tg.x * d };
      };
      const p = at(90);
      if (Math.abs(t.locate(p.x, p.z).d) > t.widthAt(s) / 2 + 75) expect(Math.abs(t.heightAt(p.x, p.z).y - fieldHeight(f, p.x, p.z))).toBeLessThan(3);
      for (let e = 0; e < 20; e++) {
        const a = at(e), b = at(e + 1);
        expect(Math.abs(t.heightAt(a.x, a.z).y - t.heightAt(b.x, b.z).y), `${s} m, ${e} m neben der Piste`).toBeLessThan(4);
      }
    }
  });
});
