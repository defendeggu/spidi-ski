import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FAIR } from '@spidi-ski/shared';
import { atmosphere } from './atmosphere';
import { PAD_RADIUS } from './heliPad';

vi.mock('../renderer', () => ({ graphics: 'medium', lowGraphics: false, renderer: {} }));
// without a graphics card there is nothing to mirror
vi.mock('three', async (load) => ({
  ...(await load<typeof THREE>()),
  PMREMGenerator: class {
    fromScene = () => ({ texture: null, dispose() {} });
    dispose() {}
  },
}));

const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => x instanceof THREE.Mesh && out.push(x));
  return out;
};
const volume = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position, idx = g.index!, [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3());
  let v = 0;
  for (let i = 0; i < idx.count; i += 3) v += a.fromBufferAttribute(p, idx.getX(i)).dot(b.fromBufferAttribute(p, idx.getX(i + 1)).cross(c.fromBufferAttribute(p, idx.getX(i + 2)))) / 6;
  return v;
};

describe('rescue helicopter', () => {
  let heli: import('./helicopter').Helicopter;
  beforeAll(async () => {
    // a canvas that takes every stroke
    const pen: unknown = new Proxy(() => pen, { get: (_, k) => (k === 'width' ? 100 : pen), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
    heli = new (await import('./helicopter')).Helicopter(atmosphere(FAIR));
    heli.group.updateMatrixWorld(true);
  });
  afterAll(() => vi.unstubAllGlobals());

  it('stands with its skids on the ground, the rotor over the pad', () => {
    const box = new THREE.Box3().setFromObject(heli.group, true);
    expect(Math.abs(box.min.y)).toBeLessThan(0.03);
    expect(box.max.y).toBeGreaterThan(3.2);
    expect(box.max.y).toBeLessThan(4);
    for (const v of [box.min.x, box.max.x, box.min.z, box.max.z]) expect(Math.abs(v)).toBeLessThan(PAD_RADIUS);
  });

  it('is a few meshes of not too many triangles', () => {
    const all = meshes(heli.group);
    expect(all.length).toBeLessThanOrEqual(20);
    expect(all.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0)).toBeLessThan(25000);
  });

  it('fuselage and wings face outwards', async () => {
    const { S, fuselage, planform, wing } = await import('../kit/loft');
    expect(volume(fuselage([S(-1, 1, 1, -1), S(1, 1, 1, -1)]))).toBeGreaterThan(5);
    const { upper, lower } = wing(planform([[0, 0, 1], [3, 0, 1]]), 0, 1, 0), up = (g: THREE.BufferGeometry) => g.attributes.normal.getY(5);
    expect(up(upper)).toBeGreaterThan(0.9);
    expect(up(lower)).toBeLessThan(-0.9);
  });

  it('shows blur and lamps only while the rotors turn', () => {
    const seen = () => {
      let n = 0;
      heli.group.traverseVisible((o) => { if (o instanceof THREE.Mesh) n++; });
      return n;
    };
    const parked = seen();
    heli.update(0.1, 1);
    expect(seen()).toBe(parked + 5);
    heli.update(0, 0);
    expect(seen()).toBe(parked);
  });
});
