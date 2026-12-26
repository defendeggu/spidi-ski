import { buildTrack, trackById } from '@spidi-ski/shared';
import { describe, expect, it } from 'vitest';
import { mountainHeight } from './landscapeShape';

/** highest point above the valley and steepest slope (degrees) of the land 3 to 6 km around a piste */
function survey(id: string) {
  const t = buildTrack(trackById(id)!), { height, floor } = mountainHeight(t, t.def.seed + 99);
  const c = t.center(t.length / 2);
  let top = 0, steep = 0;
  for (let a = 0; a < Math.PI * 2; a += 0.05)
    for (let d = 3000; d < 6000; d += 60) {
      const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, y = height(x, z, d);
      top = Math.max(top, y - floor);
      steep = Math.max(steep, Math.atan(Math.hypot(height(x + 20, z, d) - y, height(x, z + 20, d) - y) / 20));
    }
  return { top, steep: (steep * 180) / Math.PI };
}

describe('land around the pistes', () => {
  it('the Seetal lies between the hills of the foothills, not among mountains', () => {
    const seetal = survey('uebungshang');
    expect(seetal.top).toBeGreaterThan(200);
    expect(seetal.top).toBeLessThan(750);
    expect(seetal.steep).toBeLessThan(35);
  });

  it('the others keep their summits', () => {
    expect(survey('gletscherblick').top).toBeGreaterThan(900);
  });
});
