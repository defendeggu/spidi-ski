import { describe, expect, it } from 'vitest';
import { buildCourse } from '../race/race';
import { lauberhorn } from '../tracks/lauberhorn';
import { TRACKS } from '../tracks/index';
import { buildTrack } from './track';
import { placeDecor } from './decor';
import { validateTrack } from './validate';

describe('bridge and underpass (Lauberhorn)', () => {
  const t = buildTrack(lauberhorn), bridge = t.landmarks.find((m) => m.type === 'bridge')!;

  it('the nets stand close to the edge there and nowhere else', () => {
    for (const m of t.landmarks) expect(t.netOffset(m.s) - t.widthAt(m.s) / 2).toBeCloseTo(1.2, 5);
    expect(t.netOffset(500) - t.widthAt(500) / 2).toBeCloseTo(6, 5);
  });

  it('a gully runs under the bridge: deep beside it, the piste itself stays as it is', () => {
    for (const side of [-1, 1]) {
      const net = t.netOffset(bridge.s);
      expect(Math.abs(t.pointAt(bridge.s, side * net).y - t.center(bridge.s).y)).toBeLessThan(1.5);
      expect(t.pointAt(bridge.s, side * net).y - t.pointAt(bridge.s, side * (net + 5)).y).toBeGreaterThan(3);
    }
  });

  it('no gate and no tree on the bridge or under the railway', () => {
    for (const d of lauberhorn.disciplines) for (const g of buildCourse(t, d).gates) expect(t.atLandmark(g.s, 15)).toBe(false);
    for (const x of placeDecor(t)) expect(t.atLandmark(t.locate(x.x, x.z).s, 7)).toBe(false);
  });

  it('the parts of the piste have names in riding order', () => {
    const names = lauberhorn.sections!.map((x) => x.name);
    expect(names).toEqual(expect.arrayContaining(['Hundschopf', 'Minschkante', 'Brüggli-S', 'Haneggschuss', 'Ziel-S']));
    expect(validateTrack({ ...lauberhorn, sections: [...lauberhorn.sections!].reverse() }).length).toBeGreaterThan(0);
  });
});

it('pistes without landmarks are not changed by them', () => {
  for (const def of TRACKS.filter((x) => !x.landmarks)) expect(buildTrack(def).netOffset(200)).toBeCloseTo(buildTrack(def).widthAt(200) / 2 + 6, 9);
});
