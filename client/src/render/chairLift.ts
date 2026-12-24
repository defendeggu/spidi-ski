import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { liftPlan, onRope, type LiftPlan } from './liftPlan';

/** half the distance between the two ropes, distance of the chairs on them (m), speed (m/s) */
const GAUGE = 2.6, CHAIRS = 32, SPEED = 4.5;
/** building at the end: width, height, length (m) */
const STATION = [8, 5, 14] as const;

const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);

/** Chair lift above a real piste: pylons, two ropes with moving chairs, a building at each end that has room for it. */
export class ChairLift {
  readonly group = new THREE.Group();
  private readonly items: { dispose(): void }[] = [];
  private readonly plan: LiftPlan;
  private readonly chairs: THREE.InstancedMesh[];
  private readonly count: number;
  private way = 0;
  private readonly m = new THREE.Matrix4();

  constructor(t: Track, line: readonly (readonly [number, number])[]) {
    const plan = (this.plan = liftPlan(t, line)), { points } = plan, steel: THREE.BufferGeometry[] = [], walls: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [];
    const facing = (i: number) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      return new THREE.Matrix4().makeRotationY(Math.atan2(-(b.x - a.x), -(b.z - a.z)));
    };
    points.forEach((p, i) => {
      if (!p.pylon) return;
      const h = p.y - p.ground, m = facing(i).setPosition(p.x, p.ground, p.z);
      const mast = new THREE.CylinderGeometry(0.32, 0.5, h + 2, 8).translate(0, h / 2 - 0.6, 0).toNonIndexed();
      steel.push(mast.applyMatrix4(m), ...[box(2 * GAUGE + 1, 0.35, 0.45, 0, h + 0.45, 0), box(0.3, 0.3, 2.6, GAUGE, h + 0.15, 0), box(0.3, 0.3, 2.6, -GAUGE, h + 0.15, 0)].map((g) => g.toNonIndexed().applyMatrix4(m)));
    });
    for (const i of plan.stations) {
      const p = points[i], m = facing(i).setPosition(p.x, p.ground, p.z), [w, h, l] = STATION;
      walls.push(box(w, h + 3, l, 0, h / 2 - 1.5, 0).applyMatrix4(m));
      roofs.push(new THREE.CylinderGeometry(w * 0.62, w * 0.62, l + 2, 20).rotateX(Math.PI / 2).translate(0, h - w * 0.36, 0).applyMatrix4(m));
    }
    this.mesh(steel, 0x6f7b84);
    this.mesh(walls, 0x8a5a36);
    this.mesh(roofs, 0xf2f6fc);
    // ropes: a line a pixel wide is enough
    const at: number[] = [];
    for (let i = 1; i < points.length; i++) for (const side of [-1, 1]) for (const p of [points[i - 1], points[i]]) {
      const a = points[i - 1], b = points[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      at.push(p.x - ((b.z - a.z) / l) * side * GAUGE, p.y, p.z + ((b.x - a.x) / l) * side * GAUGE);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), rope = new THREE.LineBasicMaterial({ color: 0x2b3238 });
    this.group.add(new THREE.LineSegments(g, rope));
    this.items.push(g, rope);
    // chairs for four, hanging from the rope in the origin
    this.count = Math.floor(plan.length / CHAIRS) * 2;
    this.chairs = ([
      [[box(0.09, 2.2, 0.09, 0, -1.1, 0), box(2.1, 0.12, 0.55, 0, -2.85, -0.1), box(2.1, 0.75, 0.1, 0, -2.45, 0.2), box(0.08, 0.8, 0.08, -1, -2.5, 0), box(0.08, 0.8, 0.08, 1, -2.5, 0), box(2.1, 0.08, 0.08, 0, -2.15, 0)], 0x30373d],
      [[new THREE.SphereGeometry(1.1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.75, 0.6).translate(0, -2.45, 0)], 0x4a8fb8],
    ] as [THREE.BufferGeometry[], number][]).map(([parts, color]) => {
      const mesh = new THREE.InstancedMesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ color }), this.count);
      parts.forEach((x) => x.dispose());
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.items.push(mesh.geometry, mesh.material as THREE.Material, mesh);
      return mesh;
    });
    this.animate(0);
  }

  private mesh(parts: THREE.BufferGeometry[], color: number) {
    if (!parts.length) return;
    const g = mergeGeometries(parts)!, m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }), mesh = new THREE.Mesh(g, m);
    parts.forEach((x) => x.dispose());
    mesh.castShadow = mesh.receiveShadow = graphics !== 'low';
    this.group.add(mesh);
    this.items.push(g, m);
  }

  /** One rope runs up, the other one down. */
  animate(dt: number) {
    this.way = (this.way + dt * SPEED) % CHAIRS;
    const half = this.count / 2, { length } = this.plan;
    for (let i = 0; i < this.count; i++) {
      const up = i < half, d = (i % half) * CHAIRS + this.way, p = onRope(this.plan, up ? d : length - d), side = up ? -1 : 1;
      const yaw = p.yaw + (up ? 0 : Math.PI), c = Math.cos(p.yaw) * GAUGE * side, s = -Math.sin(p.yaw) * GAUGE * side;
      this.m.makeRotationY(yaw).setPosition(p.x + c, p.y, p.z + s);
      for (const x of this.chairs) x.setMatrixAt(i, this.m);
    }
    for (const x of this.chairs) x.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}
