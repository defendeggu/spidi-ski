import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Medal } from '@spidi-ski/shared';
import { graphics } from '../renderer';

/** What is handed over at the award ceremony: medal on its ribbon, flowers; and the confetti. */

const METAL: Record<Medal, number> = { 1: 0xb06a34, 2: 0xc4ccd8, 3: 0xf0b41c };

const ZERO = new THREE.Vector3();

/** Ribbon of a medal: over the neck from side to side, both ends meet at the medal. */
export interface Loop {
  left: THREE.Vector3;
  back: THREE.Vector3;
  right: THREE.Vector3;
  low: THREE.Vector3;
  /** how far the ribbon bends outwards between neck and medal, over the chest */
  bulge?: THREE.Vector3;
}

export class Medallion {
  readonly group = new THREE.Group();
  private readonly disc = new THREE.Group();
  private readonly ribbon: THREE.Mesh;
  private readonly items: { dispose(): void }[] = [];

  constructor(medal: Medal) {
    const metal = new THREE.MeshStandardMaterial({ color: METAL[medal], roughness: 0.32, metalness: 0.35, emissive: METAL[medal], emissiveIntensity: 0.18 });
    const cloth = new THREE.MeshLambertMaterial({ color: 0xc81e2e, side: THREE.DoubleSide });
    const plate = mergeGeometries([
      new THREE.CylinderGeometry(0.052, 0.052, 0.01, 36).rotateX(Math.PI / 2),
      new THREE.TorusGeometry(0.05, 0.006, 8, 36),
      new THREE.CylinderGeometry(0.024, 0.024, 0.016, 6).rotateX(Math.PI / 2),
    ])!;
    plate.translate(0, -0.055, 0);
    this.disc.add(new THREE.Mesh(plate, metal));
    this.ribbon = new THREE.Mesh(this.strip({ left: new THREE.Vector3(-0.1, 0, 0), back: new THREE.Vector3(0, 0, -0.1), right: new THREE.Vector3(0.1, 0, 0), low: new THREE.Vector3(0, -0.3, 0) }), cloth);
    this.ribbon.frustumCulled = false;
    this.items.push(metal, cloth, plate, this.ribbon.geometry);
    this.group.add(this.disc, this.ribbon);
  }

  private strip(l: Loop) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const over = (side: THREE.Vector3) => l.low.clone().add(side).multiplyScalar(0.5).add(l.bulge ?? ZERO);
    path.add(new THREE.QuadraticBezierCurve3(l.low, over(l.left), l.left));
    // round behind the neck
    const c = l.back.clone().multiplyScalar(2).sub(l.left.clone().add(l.right).multiplyScalar(0.5));
    path.add(new THREE.QuadraticBezierCurve3(l.left, c, l.right));
    path.add(new THREE.QuadraticBezierCurve3(l.right, over(l.right), l.low));
    return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 48, 0.0095, 5);
  }

  /** New place of the ribbon; `front`: where the medal looks. */
  place(l: Loop, front: THREE.Vector3) {
    const next = this.strip(l), g = this.ribbon.geometry;
    for (const name of ['position', 'normal']) {
      (g.getAttribute(name) as THREE.BufferAttribute).copyArray(next.getAttribute(name).array as Float32Array);
      g.getAttribute(name).needsUpdate = true;
    }
    next.dispose();
    this.disc.position.copy(l.low);
    this.disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), front);
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}

/** Flowers in white paper (origin: where the hand holds them). */
export class Bouquet {
  readonly group = new THREE.Group();
  private readonly items: { dispose(): void }[] = [];

  constructor() {
    const parts: THREE.BufferGeometry[] = [], c = new THREE.Color();
    const add = (g: THREE.BufferGeometry, color: number) => {
      const out = g.index ? g.toNonIndexed() : g, n = out.getAttribute('position').count;
      out.deleteAttribute('uv');
      c.set(color);
      out.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c.toArray()).flat(), 3));
      parts.push(out);
    };
    add(new THREE.CylinderGeometry(0.022, 0.03, 0.2, 10).translate(0, -0.08, 0), 0x3f8a3c);
    add(new THREE.CylinderGeometry(0.14, 0.026, 0.24, 14, 1, true).translate(0, 0.11, 0), 0xfaf7ee);
    add(new THREE.CylinderGeometry(0.136, 0.024, 0.235, 14, 1, true).scale(-1, 1, 1).translate(0, 0.112, 0), 0xe6e0d0);
    add(new THREE.TorusGeometry(0.031, 0.01, 6, 14).rotateX(Math.PI / 2).translate(0, 0.005, 0), 0xc81e2e);
    const colors = [0xe8304a, 0xffc62e, 0xffffff, 0xf27ab0, 0xe8304a, 0xff8a2a];
    // blossoms on a dome, leaves between them
    for (let i = 0; i < 17; i++) {
      const r = Math.sqrt((i + 0.4) / 17) * 0.135, a = i * 2.4, y = 0.29 - r * r * 4;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      add(new THREE.IcosahedronGeometry(0.036, 1).scale(1, 0.72, 1).translate(x, y, z), colors[i % colors.length]);
      add(new THREE.SphereGeometry(0.013, 6, 5).translate(x * 1.06, y + 0.022, z * 1.06), i % 6 === 1 ? 0x8a5a1a : 0xffe37a);
      add(new THREE.ConeGeometry(0.02, 0.09, 4).rotateZ(-x * 5).rotateX(z * 5).translate(x * 1.2, y - 0.02, z * 1.2), 0x4a9a44);
    }
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.04 });
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = graphics !== 'low';
    this.items.push(g, m);
    this.group.add(mesh);
  }

  /** `tilt`: leaning to the side (radians) */
  place(at: THREE.Vector3, tilt: number) {
    this.group.position.copy(at);
    this.group.rotation.set(0.2 * Math.min(1, Math.abs(tilt) * 4), 0, tilt);
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}

/** Paper snippets that rain over the stage, in the frame of the stage. */
export class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private readonly bits: { p: THREE.Vector3; spin: THREE.Vector3; fall: number; wait: number; phase: number }[];
  private time = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  constructor(n: number, r: () => number) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.032), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const colors = [0xe8304a, 0xffc62e, 0x2f8fe8, 0x3fbf5a, 0xffffff, 0xff8a2a].map((x) => new THREE.Color(x));
    this.bits = Array.from({ length: n }, (_, i) => {
      this.mesh.setColorAt(i, colors[i % colors.length]);
      return { p: new THREE.Vector3((r() - 0.5) * 6, 3.6 + r() * 1.2, -0.9 + r() * 3.4), spin: new THREE.Vector3(r() * 7, r() * 5, r() * 6), fall: 0.7 + r() * 0.6, wait: r() * 3.2, phase: r() * 6.28 };
    });
  }

  update(dt: number, on: boolean) {
    this.mesh.visible = on;
    if (!on) return;
    this.time += dt;
    this.bits.forEach((b, i) => {
      const t = Math.max(0, this.time - b.wait), y = Math.max(0.015, b.p.y - t * b.fall), lying = y <= 0.015;
      const k = lying ? (b.p.y - 0.015) / b.fall : t;
      if (lying) this.e.set(Math.PI / 2, 0, b.phase);
      else this.e.set(b.spin.x * t, b.spin.y * t, b.spin.z * t);
      this.m.makeRotationFromQuaternion(this.q.setFromEuler(this.e)).setPosition(b.p.x + Math.sin(k * 2 + b.phase) * 0.18, y, b.p.z + Math.cos(k * 1.7 + b.phase) * 0.14);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
