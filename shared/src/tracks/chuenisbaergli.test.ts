import { describe, expect, it } from 'vitest';
import { inWoods, placeDecor, underLift } from '../track/decor';
import { buildTrack } from '../track/track';
import { chuenisbaergli } from './chuenisbaergli';
import { buildCourse, RACE } from '../race/race';
import { medalTimes } from '../race/medals';

describe('Chuenisbärgli as in reality', () => {
  const t = buildTrack(chuenisbaergli), geo = chuenisbaergli.geo!, finish = t.length - RACE.finishBeforeEnd;
  const at = (name: string) => chuenisbaergli.sections!.find((x) => x.name === name)!.at * t.length;
  const grade = (s: number, over = 20) => (t.center(s).y - t.center(s + over).y) / over;
  const heading = (s: number) => Math.atan2(t.tangent(s).x, -t.tangent(s).z) * (180 / Math.PI);

  it('names its parts in riding order', () => {
    expect(chuenisbaergli.sections!.map((x) => x.name)).toEqual(['Kanonenrohr', 'Schnittenmedli', 'Wintertal', 'Slalomstart', 'Chäla', 'Giisbrunni', 'Zielhang']);
  });

  it('has the length and the grades of the organiser: 1290 m, 60 % at most, 10 % at least', () => {
    let length = 0, steep = 0, flat = 1;
    for (let s = 40; s < finish - 40; s += 10) {
      steep = Math.max(steep, grade(s));
      flat = Math.min(flat, grade(s));
    }
    for (let s = 0; s < finish; s++) length += Math.hypot(1, t.center(s).y - t.center(s + 1).y);
    expect(Math.abs(length / 1290 - 1)).toBeLessThan(0.03);
    expect(steep).toBeGreaterThan(0.55);
    expect(steep).toBeLessThan(0.7);
    expect(flat).toBeLessThan(0.2);
  });

  it('the start of the slalom lies at 1513 m', () => expect(Math.abs(t.center(at('Slalomstart')).y - 1513)).toBeLessThan(3));

  it('turns sharply to the right at the Chäla, then runs straight down the steep finish slope', () => {
    expect(heading(at('Zielhang')) - heading(at('Chäla') + 30)).toBeGreaterThan(45);
    for (let s = at('Zielhang') + 30; s < finish; s += 10) expect(Math.abs(heading(s) - heading(finish))).toBeLessThan(10);
    expect(grade(at('Zielhang'), 60)).toBeGreaterThan(0.5);
  });

  it('the giant slalom is set like the race: 50 to 55 gates, about 1:15 for a good run', () => {
    const { gates } = buildCourse(t, 'riesenslalom');
    expect(gates.length).toBeGreaterThanOrEqual(50);
    expect(gates.length).toBeLessThanOrEqual(55);
    expect(Math.max(...gates.map((g) => Math.abs(g.d)))).toBeGreaterThan(3.5);
    const gold = medalTimes(chuenisbaergli, 'riesenslalom')[3] / 1000;
    expect(gold).toBeGreaterThan(73);
    expect(gold).toBeLessThan(78);
  });

  it('the Wintertal falls away to the right', () => {
    const s = (at('Wintertal') + at('Slalomstart')) / 2;
    expect(t.pointAt(s, -12).y - t.pointAt(s, 12).y).toBeGreaterThan(1);
  });

  it('trees stand in the forest of the map, none under the chair lift that crosses the finish slope', () => {
    const trees = placeDecor(t).filter((x) => x.kind === 'tree');
    expect(trees.length).toBeGreaterThan(200);
    expect(trees.filter((x) => !inWoods(geo.woods!, x.x, x.z)).length).toBeLessThan(trees.length * 0.2);
    expect(trees.some((x) => underLift(geo.lift!, x.x, x.z, 5))).toBe(false);
    const over = Array.from({ length: Math.floor(finish) }, (_, s) => t.center(s)).map((c, s) => (underLift(geo.lift!, c.x, c.z, 1) ? s : 0));
    expect(Math.max(...over)).toBeGreaterThan(at('Zielhang'));
  });
});
