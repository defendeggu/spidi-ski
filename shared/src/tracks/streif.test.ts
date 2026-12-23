import { describe, expect, it } from 'vitest';
import { inWoods, placeDecor } from '../track/decor';
import { buildTrack } from '../track/track';
import { validateTrack } from '../track/validate';
import { streif } from './streif';

describe('Streif as in reality', () => {
  const t = buildTrack(streif), geo = streif.geo!;
  const grade = (s: number, over = 20) => (t.center(s).y - t.center(s + over).y) / over;
  const at = (name: string) => streif.sections!.find((x) => x.name === name)!.at * t.length;

  it('names its parts in riding order', () => {
    expect(validateTrack(streif)).toEqual([]);
    expect(streif.sections!.map((x) => x.name)).toEqual([
      'Startschuss', 'Mausefalle', 'Karussell', 'Steilhang', 'Brückenschuss', 'Gschöss', 'Alte Schneise', 'Seidlalmsprung',
      'Seidlalmkurve', 'Lärchenschuss', 'Oberhausberg', 'Hausbergkante', 'Querfahrt', 'Zielschuss', 'Zielsprung',
    ]);
  });

  it('jumps lie on edges: steeper behind the lip than before the run-up', () => {
    for (const j of t.jumps) expect(grade(j.lip + 12), `${j.lip.toFixed(0)} m`).toBeGreaterThan(grade(j.start - 20));
  });

  it('is steepest near the Mausefalle and flat on the Brückenschuss', () => {
    expect(Math.max(...Array.from({ length: 10 }, (_, k) => grade(at('Mausefalle') + k * 10)))).toBeGreaterThan(0.6);
    expect(grade(at('Brückenschuss') + 60, 150)).toBeLessThan(0.2);
  });

  it('trees stand in the forest of the map or in the groves, few alone; none before a wall or in a house', () => {
    const trees = placeDecor(t).filter((x) => x.kind === 'tree');
    const alone = trees.filter((x) => {
      const s = t.locate(x.x, x.z).s / t.length;
      return !inWoods(geo.woods!, x.x, x.z) && !streif.decor.groves!.some((g) => s > g.from - 0.03 && s < g.to + 0.03);
    });
    expect(trees.length).toBeGreaterThan(1500);
    expect(alone.length).toBeLessThan(trees.length * 0.05);
    expect(trees.some((x) => x.larch)).toBe(true);
    for (const x of trees) for (const [hx, hz, l, b] of geo.houses!) expect(Math.hypot(x.x - hx, x.z - hz)).toBeGreaterThan(Math.min(l, b) / 2);
  });

  it('the Seidlalm stands beside its jump', () => {
    const near = geo.houses!.map(([x, z]) => t.locate(x, z)).filter((l) => Math.abs(l.s - at('Seidlalmsprung')) < 160 && l.d < 0 && l.d > -70);
    expect(near.length).toBeGreaterThan(0);
  });
});
