import * as THREE from 'three';
import { Helicopter as KitHelicopter } from '../kit/helicopter';
import { setSkinStyle } from '../kit/skin';
import { graphics, lowGraphics, renderer } from '../renderer';
import type { Atmosphere } from './atmosphere';

setSkinStyle({ low: lowGraphics, picture: graphics === 'high' ? 2048 : 1024, shadows: !lowGraphics });

/** The sky over a snowfield, mirrored in lacquer and windows. The scene has no environment map, so everything else looks as before. */
function reflection(air: Atmosphere) {
  const g = new THREE.SphereGeometry(10, 24, 24), at = g.attributes.position, col = new Float32Array(at.count * 3), c = new THREE.Color(), next = new THREE.Color();
  const top = air.cover ? air.horizon : air.zenith, middle = air.cover ? air.horizon : air.middle, snow = new THREE.Color(air.hemi.ground).multiplyScalar(Math.min(1, air.hemi.power / 1.5));
  for (let i = 0; i < at.count; i++) {
    const up = at.getY(i) / 10;
    if (up < 0) c.copy(snow);
    else if (up < 0.35) c.set(air.horizon).lerp(next.set(middle), up / 0.35);
    else c.set(middle).lerp(next.set(top), (up - 0.35) / 0.65);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), scene = new THREE.Scene().add(new THREE.Mesh(g, m)), pmrem = new THREE.PMREMGenerator(renderer), map = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  g.dispose();
  m.dispose();
  return map;
}

/** The rescue helicopter of the Spidi Kit under the sky of the race; parked, its lamps are off. */
export class Helicopter extends KitHelicopter {
  private readonly mirror: THREE.WebGLRenderTarget;

  constructor(air: Atmosphere) {
    super();
    this.mirror = reflection(air);
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || this.lamps.includes(o)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if ('envMap' in m) m.envMap = this.mirror.texture;
    });
    this.update(0, 0);
  }

  /** `power` 0 (parked) .. 1 (flying): the rotors turn, the lamps are on. */
  update(dt: number, power: number) {
    super.update(dt, power);
    for (const l of this.lamps) l.visible = power > 0;
  }

  dispose() {
    super.dispose();
    this.mirror.dispose();
  }
}
