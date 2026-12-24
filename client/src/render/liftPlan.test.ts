import { expect, it } from 'vitest';
import { buildTrack, TRACKS } from '@spidi-ski/shared';
import { liftPlan, onRope } from './liftPlan';

it('chair lift: pylons stand outside the nets, the rope runs high above the piste', () => {
  const def = TRACKS.find((x) => x.geo?.lift)!, t = buildTrack(def), plan = liftPlan(t, def.geo!.lift!);
  expect(plan.points.filter((p) => p.pylon).length).toBeGreaterThan(4);
  for (const p of plan.points.filter((x) => x.pylon)) {
    const loc = t.locate(p.x, p.z);
    expect(Math.abs(loc.d)).toBeGreaterThan(t.netOffset(loc.s) + 1);
  }
  let above = 0;
  for (let d = 40; d < plan.length - 40; d += 2) {
    const p = onRope(plan, d), loc = t.locate(p.x, p.z);
    if (Math.abs(loc.d) > t.netOffset(loc.s) || loc.beyond) continue;
    above++;
    expect(p.y - t.heightAt(p.x, p.z).y, `${d} m`).toBeGreaterThan(7);
  }
  expect(above).toBeGreaterThan(5);
});
