import * as THREE from 'three';
import type { Rail, Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';

/** colours of the rails, by turns */
const COLORS = [0xff7a1a, 0x18a7c9, 0xe0307c];
/** a piece of a rail and the distance of its posts (m) */
const PIECE = 2;
const POST = 4;

/** Rails, boxes and the stakes at the kickers of the fun park; rails run along the snow at the height the simulation slides on. */
export class ParkRails {
  readonly group = new THREE.Group();
  private readonly own: { dispose(): void }[] = [];

  constructor(private readonly t: Track) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x59606e, roughness: 0.45, metalness: 0.3 });
    this.own.push(steel);
    t.rails.forEach((r, i) => {
      const paint = new THREE.MeshStandardMaterial({ color: COLORS[i % COLORS.length], roughness: 0.35, emissive: COLORS[i % COLORS.length], emissiveIntensity: 0.12 });
      this.own.push(paint);
      this.build(r, paint, steel);
    });
    this.markers();
  }

  /** Bright stakes at both ends of every lip: snow on snow is hard to see from afar. The higher the kicker, the warmer the colour. */
  private markers() {
    const g = new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6).translate(0, 0.65, 0);
    const mats = [0x1fa85a, 0xffb01f, 0xe8202c].map((color) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
    this.own.push(g, ...mats);
    for (const j of this.t.jumps)
      for (const side of [-1, 1]) {
        const p = this.t.pointAt(j.lip - 0.3, j.d + side * (j.half - 0.1)), x = new THREE.Mesh(g, mats[j.height < 1.7 ? 0 : j.height < 2.4 ? 1 : 2]);
        x.position.set(p.x, p.y, p.z);
        this.group.add(x);
      }
  }

  private top(r: Rail, s: number) {
    const p = this.t.pointAt(s, r.d);
    return new THREE.Vector3(p.x, p.y + r.height, p.z);
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material) {
    const x = new THREE.Mesh(g, m);
    x.castShadow = graphics !== 'low';
    x.receiveShadow = graphics !== 'low';
    this.group.add(x);
    this.own.push(g);
    return x;
  }

  private build(r: Rail, paint: THREE.Material, steel: THREE.Material) {
    const n = Math.ceil((r.end - r.start) / PIECE), box = r.kind === 'box';
    for (let i = 0; i < n; i++) {
      const a = this.top(r, r.start + ((r.end - r.start) * i) / n), b = this.top(r, r.start + ((r.end - r.start) * (i + 1)) / n);
      const l = a.distanceTo(b) + 0.02;
      const beam = this.add(box ? new THREE.BoxGeometry(r.half * 2, 0.12, l) : new THREE.CylinderGeometry(r.half, r.half, l, 10).rotateX(Math.PI / 2), paint);
      beam.position.copy(a).add(b).multiplyScalar(0.5).y -= box ? 0.06 : r.half;
      // the length of the piece lies along z
      beam.lookAt(b.x, b.y - (box ? 0.06 : r.half), b.z);
    }
    for (let s = r.start + 0.6; s < r.end; s += POST) {
      const p = this.top(r, s), h = r.height + 0.3;
      this.add(new THREE.BoxGeometry(box ? r.half * 1.6 : 0.07, h, 0.07), steel).position.set(p.x, p.y - 0.1 - h / 2, p.z);
    }
  }

  dispose() {
    for (const x of this.own) x.dispose();
  }
}
