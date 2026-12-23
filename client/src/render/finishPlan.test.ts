import { describe, expect, it } from 'vitest';
import { buildCourse, buildTrack, makeInput, Sim, TRACKS } from '@spidi-ski/shared';
import { standModules } from './finishPlan';

describe('round grandstand', () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('%s: closed around the finish, open only uphill, outside of the net', (_, def) => {
    const t = buildTrack(def), course = buildCourse(t, def.disciplines[0]);
    const list = standModules(t, course);
    const end = (m: (typeof list)[number], e: number) => ({ x: m.x + (m.along.x * e * m.width) / 2, z: m.z + (m.along.z * e * m.width) / 2 });
    for (let i = 1; i < list.length; i++) {
      const a = end(list[i - 1], 1), b = end(list[i], -1);
      expect(Math.hypot(a.x - b.x, a.z - b.z), `Lücke nach Modul ${i - 1}`).toBeLessThan(3.5);
    }
    // the two ends stand on both sides of the piste, before the finish line
    for (const m of [list[0], list.at(-1)!]) expect(t.locate(m.x, m.z).s).toBeLessThan(course.finishS);
    expect(Math.sign(t.locate(list[0].x, list[0].z).d)).toBe(1);
    expect(Math.sign(t.locate(list.at(-1)!.x, list.at(-1)!.z).d)).toBe(-1);
    for (const m of list) {
      const loc = t.locate(m.x, m.z), { centre, radius } = t.runout;
      expect(loc.beyond > centre ? Math.hypot(loc.d, loc.beyond - centre) : Math.abs(loc.d)).toBeGreaterThan(Math.min(radius, t.netOffset(loc.s)));
    }
  });

  it('a skier who does not brake is caught by the round net', () => {
    const def = TRACKS[0];
    for (const heading of [0, 0.6, -0.6]) {
      const sim = new Sim(def), t = sim.track;
      sim.place(0, t.length - 5);
      const sk = sim.skiers[0], tg = t.tangent(t.length);
      sk.heading += heading;
      sk.vel = { x: tg.x * 25, y: 0, z: tg.z * 25 };
      for (let k = 0; k < 600; k++) {
        sim.step([makeInput(0)]);
        const loc = t.locate(sk.pos.x, sk.pos.z);
        const over = loc.beyond - t.runout.centre;
        expect(over > 0 ? Math.hypot(loc.d, over) : Math.abs(loc.d)).toBeLessThan(t.runout.radius + 0.3);
      }
    }
  });
});
