import { describe, expect, it } from 'vitest';
import { ChaseCamera, viewportRects, type CamTarget } from './chaseCamera';

const at = (z: number, vz: number, y = 0): CamTarget => ({ pos: { x: 0, y, z }, vel: { x: 0, y: 0, z: vz }, heading: 0, tuck: 0 });

describe('chase camera (concept 5.5)', () => {
  it('sits behind and above the skier, looking ahead', () => {
    const cam = new ChaseCamera(at(0, 0));
    cam.update(1 / 60, at(0, 0), null);
    // skier looks towards −Z: behind is +Z
    expect(cam.position.z).toBeGreaterThan(3);
    expect(cam.position.y).toBeGreaterThan(1);
    expect(cam.look.z).toBeLessThan(0);
  });

  it('distance and field of view grow with speed', () => {
    const slow = new ChaseCamera(at(0, 0));
    const fast = new ChaseCamera(at(0, -30));
    for (let i = 0; i < 120; i++) {
      slow.update(1 / 60, at(0, 0), null);
      fast.update(1 / 60, at(0, -30), null);
    }
    expect(fast.fov).toBeGreaterThan(slow.fov + 10);
    expect(fast.position.z - fast.focus.z).toBeGreaterThan(slow.position.z - slow.focus.z + 1);
  });

  it('swings behind the direction of travel', () => {
    const cam = new ChaseCamera(at(0, 0));
    // moving towards +X (yaw −π/2)
    const t: CamTarget = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 20, y: 0, z: 0 }, heading: -Math.PI / 2, tuck: 0 };
    for (let i = 0; i < 180; i++) cam.update(1 / 60, t, null);
    expect(cam.yaw).toBeCloseTo(-Math.PI / 2, 1);
    expect(cam.position.x).toBeLessThan(-3);
  });

  it('never goes below the slope behind the skier', () => {
    const cam = new ChaseCamera(at(0, 0));
    // terrain rising steeply behind (towards +Z)
    cam.update(1 / 60, at(0, 0), (_x, z) => z * 1.5);
    expect(cam.position.y).toBeGreaterThanOrEqual(cam.position.z * 1.5 + 1);
  });

  it('helmet view looks along the skis from head height', () => {
    const cam = new ChaseCamera(at(0, 0));
    cam.mode = 'helmet';
    cam.update(1 / 60, at(0, -10), null);
    expect(cam.position.y).toBeGreaterThan(1.4);
    expect(cam.look.z).toBeLessThan(-10);
  });
});

describe('splitscreen layout', () => {
  it('1 = full, 2 = stacked, 3–4 = 2×2', () => {
    expect(viewportRects(1)).toEqual([[0, 0, 1, 1]]);
    expect(viewportRects(2)).toEqual([[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]);
    expect(viewportRects(4)).toHaveLength(4);
    expect(viewportRects(3)).toHaveLength(3);
  });
});
