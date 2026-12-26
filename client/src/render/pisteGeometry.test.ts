import * as THREE from 'three';
import { buildTrack, funpark, TRACKS } from '@spidi-ski/shared';
import { describe, expect, it } from 'vitest';
import { crossStrip, pisteGeometry } from './pisteGeometry';

/** triangles whose front side does not face the sky (they would be culled: the piste would be invisible) */
function facingDown(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), idx = g.getIndex()!;
  const v = (i: number) => new THREE.Vector3().fromBufferAttribute(p, idx.getX(i));
  let n = 0;
  for (let i = 0; i < idx.count; i += 3) {
    const a = v(i);
    if (v(i + 1).sub(a).cross(v(i + 2).sub(a)).y <= 0) n++;
  }
  return n;
}

describe('piste mesh', () => {
  for (const def of [...TRACKS, funpark])
    it(`${def.name}: piste and kicker lines are visible from above`, () => {
      const t = buildTrack(def);
      expect(facingDown(pisteGeometry(t))).toBe(0);
      for (const j of t.jumps) expect(facingDown(crossStrip(t, j.start, 0.5, j.d, j.half))).toBe(0);
    });
});
