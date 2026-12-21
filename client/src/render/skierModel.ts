import * as THREE from 'three';
import type { Vec3 } from '@spidi-ski/shared';

/** Pose of the figure for one frame (from the simulation state, interpolated). */
export interface SkierPose {
  tuck: number;
  brake: number;
  /** −1 left .. 1 right */
  lean: number;
  slip: number;
  grounded: boolean;
  /** 0..1 phase of a pole push (0 = none) */
  push: number;
}

/** Suit colours of the four player slots (concept 5.4). */
export const SUIT_COLORS = [0xe8202a, 0x1f6fe0, 0x1fa64a, 0xf5b31a];

/**
 * Low-poly skier, built from simple shapes (decided 2026-12-21: own figures, no rigging). The pose is
 * blended: upright ↔ tuck, leaning into turns, snowplough, pole push, arms out in the air.
 * The root stands on the feet and is aligned to the slope; local −Z is the ski direction.
 */
export class SkierModel {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private skiL: THREE.Mesh;
  private skiR: THREE.Mesh;
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private poles: THREE.Group[] = [];
  private thighL: THREE.Mesh;
  private thighR: THREE.Mesh;
  private shinL: THREE.Mesh;
  private shinR: THREE.Mesh;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private up = new THREE.Vector3(0, 1, 0);
  private q = new THREE.Quaternion();

  constructor(color = SUIT_COLORS[0]) {
    const mat = (c: number) => {
      const m = new THREE.MeshLambertMaterial({ color: c });
      this.mats.push(m);
      return m;
    };
    const suit = mat(color), dark = mat(0x1d2230), skin = mat(0xf0c8a0), ski = mat(0xf5f5f5), helmet = mat(color), goggle = mat(0xffb020), pole = mat(0xc8ccd6);
    const box = (w: number, h: number, d: number, m: THREE.Material, y = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(0, y, 0);
      this.geos.push(g);
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = true;
      return mesh;
    };

    // skis with raised tips
    const skiGeo = new THREE.BoxGeometry(0.1, 0.03, 1.75);
    this.geos.push(skiGeo);
    const tipGeo = new THREE.BoxGeometry(0.1, 0.03, 0.18);
    tipGeo.rotateX(0.5);
    tipGeo.translate(0, 0.04, -0.94);
    this.geos.push(tipGeo);
    const mkSki = (x: number) => {
      const s = new THREE.Mesh(skiGeo, ski);
      s.add(new THREE.Mesh(tipGeo, ski));
      s.position.set(x, 0.02, -0.05);
      s.castShadow = true;
      this.group.add(s);
      return s;
    };
    this.skiL = mkSki(-0.13);
    this.skiR = mkSki(0.13);

    // legs: shin from the boot up, thigh from the knee up to the hips
    this.shinL = box(0.13, 0.48, 0.14, dark, 0.24);
    this.shinR = box(0.13, 0.48, 0.14, dark, 0.24);
    this.thighL = box(0.15, 0.46, 0.16, suit, 0.23);
    this.thighR = box(0.15, 0.46, 0.16, suit, 0.23);
    for (const [shin, thigh, x] of [[this.shinL, this.thighL, -0.13], [this.shinR, this.thighR, 0.13]] as const) {
      shin.position.set(x, 0.06, 0);
      const boot = box(0.15, 0.14, 0.3, dark, 0.07);
      boot.position.set(x, 0, -0.02);
      this.body.add(shin, thigh, boot);
    }

    // torso with head and arms, hinged at the hips
    this.torso.add(box(0.4, 0.58, 0.24, suit, 0.29));
    const head = new THREE.Group();
    head.position.y = 0.72;
    const helmetGeo = new THREE.SphereGeometry(0.15, 10, 8);
    this.geos.push(helmetGeo);
    const h = new THREE.Mesh(helmetGeo, helmet);
    h.castShadow = true;
    head.add(h, box(0.2, 0.08, 0.06, goggle, 0.0).translateZ(-0.13), box(0.12, 0.08, 0.06, skin, -0.1).translateZ(-0.09));
    this.torso.add(head);
    for (const [arm, x] of [[this.armL, -0.26], [this.armR, 0.26]] as const) {
      arm.position.set(x, 0.52, 0);
      const upper = box(0.1, 0.5, 0.1, suit, -0.25);
      const glove = box(0.11, 0.11, 0.11, dark, -0.52);
      // the pole hangs from the hand in its own pivot, so it can point backwards whatever the arm does
      const poleGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.15, 4);
      poleGeo.translate(0, -0.5, 0);
      this.geos.push(poleGeo);
      const pivot = new THREE.Group();
      pivot.position.y = -0.52;
      pivot.add(new THREE.Mesh(poleGeo, pole));
      arm.add(upper, glove, pivot);
      this.poles.push(pivot);
      this.torso.add(arm);
    }
    this.hips.add(this.torso);
    this.body.add(this.hips);
    this.group.add(this.body);
  }

  /**
   * Places the figure: feet at `pos`, skis along `heading`, aligned to the ground `normal`.
   * `dt` smooths nothing here (the simulation state is already smooth) but animates the push.
   */
  update(pos: Vec3, heading: number, normal: Vec3, pose: SkierPose) {
    // orientation: up = ground normal (in the air: upright), forward = heading
    const n = pose.grounded ? new THREE.Vector3(normal.x, normal.y, normal.z) : this.up;
    const fwd = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    fwd.addScaledVector(n, -fwd.dot(n)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, n).normalize();
    const back = fwd.clone().negate();
    const m = new THREE.Matrix4().makeBasis(right, n, back);
    this.q.setFromRotationMatrix(m);
    this.group.quaternion.copy(this.q);
    this.group.position.set(pos.x, pos.y, pos.z);

    const tuck = pose.tuck;
    // knees bend forward, hips drop, torso leans forward (tuck)
    const knee = 0.35 + tuck * 0.9;
    const hipY = 0.92 - tuck * 0.36;
    const hipZ = 0.08 + tuck * 0.08;
    for (const [shin, thigh] of [[this.shinL, this.thighL], [this.shinR, this.thighR]] as const) {
      const a = knee * 0.55;
      shin.rotation.x = -a;
      const kneeY = 0.06 + Math.cos(a) * 0.48;
      const kneeZ = -Math.sin(a) * 0.48;
      // thigh from the knee to the hip joint
      const dy = hipY - kneeY, dz = hipZ - kneeZ;
      thigh.position.set(shin.position.x, kneeY, kneeZ);
      thigh.rotation.x = Math.atan2(dz, dy);
      thigh.scale.y = Math.hypot(dy, dz) / 0.46;
    }
    this.hips.position.set(0, hipY, hipZ);
    this.torso.rotation.x = -(0.25 + tuck * 0.9);
    // arms: forward in a tuck (hands in front of the face), out in the air, swing on a push
    const pushSwing = pose.push > 0 ? Math.sin(pose.push * Math.PI) : 0;
    // rotation.x > 0 swings an arm forward (its hand towards −Z)
    const armX = 0.35 + tuck * 1.25 - pushSwing * 1.3;
    this.armL.rotation.set(armX, 0, pose.grounded ? 0.15 : 0.7);
    this.armR.rotation.set(armX, 0, pose.grounded ? -0.15 : -0.7);
    // poles point down and back (under the arms in a tuck), planted forward at the start of a push
    const poleWorld = -0.35 - tuck * 0.9 + (pose.push > 0 && pose.push < 0.35 ? 0.6 : 0);
    for (const p of this.poles) p.rotation.x = poleWorld - armX - this.torso.rotation.x;
    // lean into the turn (around the ski axis), snowplough opens the tails
    this.body.rotation.z = -pose.lean * 0.45;
    const plough = pose.brake * 0.28;
    this.skiL.rotation.y = -plough;
    this.skiR.rotation.y = plough;
    this.skiL.position.x = -0.13 - plough * 0.4;
    this.skiR.position.x = 0.13 + plough * 0.4;
    // edges: skis tilt with the lean
    this.skiL.rotation.z = this.skiR.rotation.z = -pose.lean * 0.35;
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
  }
}
