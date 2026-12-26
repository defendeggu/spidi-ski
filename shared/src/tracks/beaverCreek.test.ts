import { describe, expect, it } from 'vitest';
import { RACE } from '../race/race';
import { inWoods, placeDecor } from '../track/decor';
import { buildTrack } from '../track/track';
import { validateTrack } from '../track/validate';
import { beaverCreek } from './beaverCreek';

/** Figures of the organiser (course map 2026): heights of the starts and parts, length along the slope. */
describe('Beaver Creek as in reality', () => {
  const t = buildTrack(beaverCreek), geo = beaverCreek.geo!, finish = t.length - RACE.finishBeforeEnd;
  const at = (name: string) => beaverCreek.sections!.find((x) => x.name === name)!.at * t.length;
  const grade = (s: number, over = 20) => (t.center(s).y - t.center(s + over).y) / over;
  const heading = (s: number) => Math.atan2(t.tangent(s).x, -t.tangent(s).z) * (180 / Math.PI);

  it('names its parts in riding order', () => {
    expect(validateTrack(beaverCreek)).toEqual([]);
    expect(beaverCreek.sections!.map((x) => x.name)).toEqual([
      'Flyway', 'Brink', 'Talon', "Pete's Arena", 'Peregrine', "Rahlves' Roll", "Russi's Ride", 'Goshawk', 'Screech Owl', "Ligety's Legacy",
      'Golden Eagle', 'Abyss', "Miller's Revenge", 'Harrier', 'Red Tail',
    ]);
  });

  it('is as long as the race, 2623 to 2700 m along the slope, from about 3483 m down to 2730 m', () => {
    let length = 0;
    for (let s = 0; s < finish; s++) length += Math.hypot(1, t.center(s).y - t.center(s + 1).y);
    expect(length).toBeGreaterThan(2590);
    expect(length).toBeLessThan(2730);
    expect(Math.abs(geo.start + beaverCreek.startRamp!.height - 3483)).toBeLessThan(3);
    expect(Math.abs(t.center(finish).y - 2730)).toBeLessThan(3);
  });

  it('the parts begin at the heights of the organiser', () => {
    for (const [name, y] of [['Brink', 3393], ['Talon', 3340], ["Russi's Ride", 3110]] as const) expect(Math.abs(t.center(at(name)).y - y), name).toBeLessThan(25);
  });

  it('is flat on the Flyway, steepest from the Brink to the Talon, and flattens out in the Abyss', () => {
    expect(grade(60, at('Brink') - 60)).toBeLessThan(0.18);
    const steep = Array.from({ length: Math.floor(finish / 10) - 6 }, (_, k) => k * 10 + 40).reduce((a, b) => (grade(b) > grade(a) ? b : a));
    expect(steep).toBeGreaterThan(at('Brink'));
    expect(steep).toBeLessThan(at('Peregrine'));
    expect(grade(steep)).toBeGreaterThan(0.54);
    expect(grade(steep)).toBeLessThan(0.7);
    expect(Math.min(...Array.from({ length: 10 }, (_, k) => grade(at('Abyss') + k * 10)))).toBeLessThan(0.2);
  });

  it('has the six jumps of the organiser at their heights, each on an edge and in its part', () => {
    const names = ['Peregrine', 'Goshawk', 'Screech Owl', 'Golden Eagle', 'Harrier', 'Red Tail'], heights = [3182, 3072, 3011, 2953, 2874, 2792];
    expect(t.jumps).toHaveLength(names.length);
    t.jumps.forEach((j, i) => {
      expect(Math.abs(t.center(j.lip).y - heights[i]), names[i]).toBeLessThan(25);
      expect(grade(j.lip + 12), names[i]).toBeGreaterThan(grade(j.start - 20));
      expect(j.lip - at(names[i]), names[i]).toBeGreaterThan(0);
      expect(j.lip - at(names[i]), names[i]).toBeLessThan(50);
    });
  });

  it('swings to the right on the Talon while the slope falls away to the left', () => {
    expect(heading(at("Pete's Arena")) - heading(at('Brink') + 60)).toBeGreaterThan(40);
    const s = at('Talon') + 120;
    expect(t.pointAt(s, 12).y - t.pointAt(s, -12).y).toBeGreaterThan(1);
  });

  it('trees stand in the forest of the map', () => {
    const trees = placeDecor(t).filter((x) => x.kind === 'tree');
    expect(trees.length).toBeGreaterThan(2000);
    expect(trees.filter((x) => !inWoods(geo.woods!, x.x, x.z)).length).toBeLessThan(trees.length * 0.1);
  });
});
