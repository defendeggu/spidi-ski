import { buildTrack, VENUES } from '@spidi-ski/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { groundAt, groundGrid, pressGround, skiLift } from './groundShape';
import { pisteGeometry, pisteSurface } from './pisteGeometry';
import { LAYER } from './snowLayers';
import { SkiTrail } from './trails';

describe('the snow does not cover the skis', () => {
  for (const def of VENUES)
    it(`${def.name}: the coarse ground stays below the piste, also on the start ramp and at the edges`, () => {
      const t = buildTrack(def), g = pisteGeometry(t);
      // the coarsest ground (low graphics) is the worst case
      const ground = groundGrid(t, 6, 20);
      pressGround(ground, pisteSurface(g), g.userData.row as number);
      let bad = 0, n = 0;
      for (let s = 1; s < t.length - 1; s += 1.7)
        for (const f of [-0.95, -0.5, 0, 0.5, 0.95]) {
          const p = t.pointAt(s, (f * t.widthAt(s)) / 2);
          n++;
          if (groundAt(ground, p.x, p.z) > p.y) bad++;
        }
      expect(bad / n).toBeLessThan(0.001);
    });

  it('lifts straight skis out of a hollow, not on even snow', () => {
    const flat = { heightAt: () => ({ y: 0 }) }, hollow = { heightAt: (_: number, z: number) => ({ y: 0.05 * z * z }) };
    const at = { x: 0, y: 0, z: 0 }, up = { x: 0, y: 1, z: 0 };
    type T = Parameters<typeof skiLift>[0];
    expect(skiLift(flat as unknown as T, at, 0, up)).toBe(0);
    expect(skiLift(hollow as unknown as T, at, 0, up)).toBeCloseTo(0.05 * 0.81, 4);
  });

  it('tracks are painted before the skiers, in the pass of the solid things', () => {
    const trail = new SkiTrail().mesh;
    expect((trail.material as THREE.Material).transparent).toBe(false);
    expect((trail.material as THREE.Material).depthWrite).toBe(false);
    expect(trail.renderOrder).toBe(LAYER.tracks);
    expect(LAYER.skier).toBeGreaterThan(LAYER.tracks);
    expect(LAYER.tracks).toBeGreaterThan(LAYER.paint);
    expect(LAYER.paint).toBeGreaterThan(LAYER.ground);
  });
});
