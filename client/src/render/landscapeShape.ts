import * as THREE from 'three';
import { valueNoise2, type Track } from '@spidi-ski/shared';

/** Shape of the land around a piste; the picture of it is in landscape.ts. Pure, so it can be tested in Node. */

/** direction of a track from start to finish on the map */
export function fallDirection(t: Track) {
  const a = t.center(0), b = t.center(t.length);
  return new THREE.Vector2(b.x - a.x, b.z - a.z).normalize();
}

export const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Foothills instead of mountains (`decor.scenery: 'huegel'`): height above the valley, from one ridge to the next (m). */
const HILLS = { height: 640, gap: 1900 } as const;

/** Height field of the mountains around a piste. `d`: distance from the edge of the modelled terrain. */
export function mountainHeight(t: Track, seed: number) {
  const b = t.bounds();
  const start = t.center(0), f = fallDirection(t);
  const run = Math.max(1, (t.center(t.length).x - start.x) * f.x + (t.center(t.length).z - start.z) * f.y);
  const floor = b.y0 - 130;
  const hills = t.def.decor.scenery === 'huegel';
  /** long, rounded ridges across the valley the piste runs down into, 0..1 */
  const ridges = (x: number, z: number) => {
    const u = x * f.x + z * f.y, v = x * f.y - z * f.x;
    const n = (o: number, along: number, across: number) => valueNoise2(seed + o * 57, (u / along) * 70, (v / across) * 70);
    return Math.max(0, 0.46 + 0.62 * n(0, HILLS.gap, HILLS.gap * 3.2) + 0.1 * n(1, HILLS.gap * 0.45, HILLS.gap) + 0.02 * n(2, 260, 320));
  };
  const height = (x: number, z: number, d: number) => {
    // the slope the piste runs on goes on to the sides, then sinks into the valleys
    const along = ((x - start.x) * f.x + (z - start.z) * f.y) / run;
    const slope = b.y1 + 40 + (b.y0 - b.y1 - 40) * Math.min(1.12, Math.max(-0.1, along));
    const base = slope + (floor - slope) * smooth((d - 100) / 1500);
    if (hills) return base + ridges(x, z) * HILLS.height * smooth((d - 250) / 1900);
    // ridged noise: sharp crests, wide valleys
    let h = 0, a = 1, sum = 0, s = 1900;
    for (let o = 0; o < 5; o++) {
      const n = valueNoise2(seed + o * 57, (x / s) * 70, (z / s) * 70);
      h += (1 - Math.min(1, Math.abs(n) * 1.7)) ** 1.3 * a * (o ? 0.35 + h / sum : 1);
      sum += a;
      a *= 0.47;
      s *= 0.47;
    }
    return base + (h / sum) * 1500 * smooth((d - 250) / 2700);
  };
  return { height, floor };
}
