import { describe, expect, it, vi } from 'vitest';
import { buildCourse, buildTrack, TRACKS } from '@spidi-ski/shared';
import { FanRow, FANS, fanPose } from './fansPlan';
import { sunDirection } from './landscape';

vi.mock('../renderer', () => ({ graphics: 'low' }));
const { stagePlace } = await import('./podium');

describe('Murmeli, Lotti and Flöckli behind the finish', () => {
  it.each(TRACKS.map((d) => [d.id, d] as const))('%s: on the snow inside the net, beside the stage', (_, def) => {
    const t = buildTrack(def), course = buildCourse(t, def.disciplines[0]), sun = sunDirection(t, 0.5), stage = stagePlace(t, sun), row = new FanRow(t, course, sun), places = FANS.map((_, i) => row.at(i));
    for (const [i, p] of places.entries()) {
      const loc = t.locate(p.x, p.z);
      expect(loc.s).toBeGreaterThan(course.finishS + 15);
      expect(Math.abs(loc.d)).toBeLessThan(t.netOffset(loc.s) - 3);
      expect(Math.hypot(p.x - stage.position.x, p.z - stage.position.z)).toBeGreaterThan(5);
      for (const o of places.slice(i + 1)) expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeGreaterThan(1.7);
    }
  });

  it.each(TRACKS.map((d) => [d.id, d] as const))('%s: they jump aside for whoever rides at them, then go back', (_, def) => {
    for (const aim of [4.5, 5.5, 6.6, 7.6, 9.7]) {
      const t = buildTrack(def), course = buildCourse(t, def.disciplines[0]), row = new FanRow(t, course, sunDirection(t, 0.5)), at0 = course.finishS + 22, c = t.center(at0), tg = t.tangent(at0), flat = Math.hypot(tg.x, tg.z);
      const f = { x: tg.x / flat, z: tg.z / flat }, d = aim * row.side;
      let near = Infinity, apart = Infinity;
      // 25 m/s: hardly braked
      for (let b = -30; b < 30; b += 0.25) {
        const s = { x: c.x - f.z * d + f.x * b, z: c.z + f.x * d + f.z * b };
        row.update(0.25 / 25, [s]);
        const at = FANS.map((_, i) => row.at(i));
        near = Math.min(near, ...at.map((p) => Math.hypot(p.x - s.x, p.z - s.z)));
        apart = Math.min(apart, row.out[1] - row.out[0], row.out[2] - row.out[1]);
      }
      expect(near, `Spur ${aim}`).toBeGreaterThan(1.3);
      expect(apart, `Spur ${aim}`).toBeGreaterThan(1.2);
      for (let k = 0; k < 90; k++) row.update(1 / 30, []);
      expect(row.out[0]).toBeCloseTo(5.5, 1);
    }
  });

  it.each(FANS)('%s: calm alone, waves when somebody comes, jumps with both arms up at the finish', (name) => {
    const over = (mood: number) => Array.from({ length: 120 }, (_, i) => fanPose(name, i / 30, mood, 0.3));
    const top = (mood: number, side: 0 | 1) => Math.max(...over(mood).map((p) => p.arms[side]));
    expect(top(0, 0)).toBeLessThan(0.5);
    expect(top(0, 1)).toBeLessThan(0.5);
    expect(top(0.3, 1)).toBeGreaterThan(2);
    expect(top(0.3, 0)).toBeLessThan(0.5);
    expect(Math.min(...over(1).flatMap((p) => p.arms))).toBeGreaterThan(2.3);
    expect(Math.max(...over(0.3).map((p) => p.up))).toBe(0);
    expect(Math.max(...over(1).map((p) => p.up))).toBeGreaterThan(0.1);
    for (const p of over(1)) expect(p.up).toBeGreaterThanOrEqual(0);
  });
});
