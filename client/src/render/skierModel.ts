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
  /** 0..1 progress of a fall (0 = riding) */
  crash: number;
  /** 0..1 knees absorbing a landing (decays quickly) */
  absorb?: number;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Vector3();

/** Suit colours of the four player slots (concept 5.4). */
export const SUIT_COLORS = [0xe8202a, 0x1f6fe0, 0x1fa64a, 0xf5b31a];

/** Body measures in metres (a skier of about 1.75 m). */
const B = {
  ankle: 0.11,
  shin: 0.45,
  thigh: 0.45,
  hipWidth: 0.1,
  pelvis: 0.1,
  spine: 0.42,
  shoulderWidth: 0.2,
  upperArm: 0.29,
  forearm: 0.27,
  neck: 0.09,
  pole: 1.2,
};

/** Two-bone IK in the side plane: knee position (y, z) for a foot and a hip, knee bending forwards (−Z). */
export function solveKnee(ankle: [number, number], hip: [number, number], shin = B.shin, thigh = B.thigh): [number, number] {
  const dy = hip[0] - ankle[0], dz = hip[1] - ankle[1];
  const d = Math.min(Math.hypot(dy, dz), shin + thigh - 1e-4);
  const phi = Math.atan2(dz, dy);
  const alpha = Math.acos(Math.max(-1, Math.min(1, (shin * shin + d * d - thigh * thigh) / (2 * shin * d))));
  const th = phi - alpha;
  return [ankle[0] + Math.cos(th) * shin, ankle[1] + Math.sin(th) * shin];
}

/**
 * Skier figure with a simple joint skeleton (decided 2026-12-21: own figures, no rigged models):
 * rounded limbs on joints, legs solved by two-bone IK so the boots stay on the skis, race suit, helmet
 * with goggles, gloves, boots, poles. The pose is blended from the simulation: upright ↔ tuck, leaning
 * into turns, snowplough, pole push, arms out in the air.
 * The root stands on the ski soles and is aligned to the slope; local −Z is the ski direction.
 */
export class SkierModel {
  readonly group = new THREE.Group();
  /** everything above the skis; rolls into the turn */
  private body = new THREE.Group();
  private pelvis = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private legs: { x: number; shin: THREE.Group; thigh: THREE.Group; boot: THREE.Group; ski: THREE.Group }[] = [];
  private arms: { side: number; shoulder: THREE.Group; elbow: THREE.Group; pole: THREE.Group }[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(color = SUIT_COLORS[0]) {
    const suitColor = new THREE.Color(color);
    const mat = (c: THREE.ColorRepresentation, rough = 0.55, metal = 0) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
      this.mats.push(m);
      return m;
    };
    const suit = mat(suitColor, 0.45);
    const panel = mat(0xf4f6fa, 0.5);
    const dark = mat(0x1b1f2a, 0.6);
    const boot = mat(suitColor.clone().multiplyScalar(0.55), 0.35);
    const buckle = mat(0xc9ced8, 0.3, 0.8);
    const skin = mat(0xe9b896, 0.7);
    const helmet = mat(suitColor, 0.25);
    // mirrored lens: no environment map, so a glossy colour with a little glow instead of metal
    const lens = mat(0xff9a1a, 0.18, 0.1);
    (lens as THREE.MeshStandardMaterial).emissive.set(0x5a2600);
    const skiTop = mat(0xf2f4f8, 0.35);
    const skiEdge = mat(suitColor, 0.4);
    const poleMat = mat(0xb9c0cc, 0.3, 0.7);

    const geo = <G extends THREE.BufferGeometry>(g: G) => {
      this.geos.push(g);
      return g;
    };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const x = new THREE.Mesh(g, m);
      x.castShadow = true;
      return x;
    };
    /** a rounded limb from its joint upwards (+Y) or downwards (−Y), length `len` */
    const limb = (len: number, r0: number, r1: number, m: THREE.Material, dir: 1 | -1) => {
      const g = geo(new THREE.CylinderGeometry(r1, r0, len, 10, 1));
      g.translate(0, (dir * len) / 2, 0);
      const group = new THREE.Group();
      group.add(mesh(g, m));
      const cap = geo(new THREE.SphereGeometry(Math.max(r0, r1), 10, 8));
      group.add(mesh(cap, m));
      return group;
    };

    // ---- skis: thin with a turned-up tip, binding plate
    const skiLen = 1.7;
    const skiGeo = geo(new THREE.BoxGeometry(0.085, 0.022, skiLen - 0.18));
    skiGeo.translate(0, 0.011, 0.09);
    // shovel: a short piece bent up from the front end of the ski
    const tipGeo = geo(new THREE.BoxGeometry(0.085, 0.022, 0.2));
    tipGeo.translate(0, 0.011, -0.1);
    tipGeo.rotateX(0.42);
    tipGeo.translate(0, 0, -skiLen / 2 + 0.18);
    // coloured top sheet
    const topGeo = geo(new THREE.BoxGeometry(0.07, 0.004, skiLen - 0.3));
    topGeo.translate(0, 0.024, 0.12);
    const plateGeo = geo(new THREE.BoxGeometry(0.075, 0.03, 0.42));
    plateGeo.translate(0, 0.035, 0.02);

    for (const side of [-1, 1]) {
      const x = side * B.hipWidth;
      const ski = new THREE.Group();
      ski.add(mesh(skiGeo, skiTop), mesh(tipGeo, skiTop), mesh(topGeo, skiEdge), mesh(plateGeo, dark));
      ski.position.x = x;
      this.group.add(ski);

      // boot: shell with buckles, standing on the plate
      const bootG = new THREE.Group();
      const sole = geo(new THREE.BoxGeometry(0.11, 0.05, 0.31));
      sole.translate(0, 0.075, 0);
      const shell = geo(new THREE.CylinderGeometry(0.06, 0.07, 0.22, 10));
      shell.translate(0, 0.19, 0.02);
      const toe = geo(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));
      toe.scale(0.9, 0.9, 1.6);
      toe.translate(0, 0.095, -0.08);
      bootG.add(mesh(sole, dark), mesh(shell, boot), mesh(toe, boot));
      for (const y of [0.15, 0.22]) {
        const b = geo(new THREE.BoxGeometry(0.135, 0.018, 0.03));
        b.translate(0, y, -0.035);
        bootG.add(mesh(b, buckle));
      }
      ski.add(bootG);

      // lower and upper leg on joints (positions set per frame by the IK)
      const shin = limb(B.shin, 0.055, 0.065, suit, 1);
      const thigh = limb(B.thigh, 0.07, 0.092, suit, 1);
      // white side stripe of the race suit
      const stripe = geo(new THREE.BoxGeometry(0.012, B.thigh * 0.9, 0.05));
      stripe.translate(side * 0.08, B.thigh / 2, 0);
      thigh.add(mesh(stripe, panel));
      this.body.add(shin, thigh);
      this.legs.push({ x, shin, thigh, boot: bootG, ski });
    }

    // ---- pelvis and upper body
    const hipGeo = geo(new THREE.CapsuleGeometry(0.11, 0.12, 4, 10));
    hipGeo.rotateZ(Math.PI / 2);
    hipGeo.scale(1, 1, 0.85);
    this.pelvis.add(mesh(hipGeo, suit));
    // spine: belly and chest as a tapered capsule, chest wider at the shoulders
    const torso = geo(new THREE.CapsuleGeometry(0.13, B.spine - 0.1, 6, 12));
    torso.scale(1.25, 1, 0.78);
    torso.translate(0, B.spine / 2 + 0.02, 0);
    this.chest.add(mesh(torso, suit));
    // white side panels of the race suit
    for (const side of [-1, 1]) {
      const sp = geo(new THREE.CapsuleGeometry(0.025, B.spine - 0.16, 4, 6));
      sp.scale(1, 1, 1.6);
      sp.translate(side * 0.158, B.spine / 2 + 0.03, 0);
      this.chest.add(mesh(sp, panel));
    }
    const neck = geo(new THREE.CylinderGeometry(0.045, 0.05, B.neck, 8));
    neck.translate(0, B.spine + B.neck / 2 + 0.02, 0);
    this.chest.add(mesh(neck, dark));

    // head with helmet, goggles and chin
    this.head.position.y = B.spine + B.neck + 0.02;
    const face = geo(new THREE.SphereGeometry(0.095, 14, 10));
    face.scale(0.9, 1.05, 1);
    face.translate(0, 0.1, 0);
    const shellGeo = geo(new THREE.SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58));
    shellGeo.scale(0.95, 1, 1.1);
    shellGeo.translate(0, 0.1, 0.01);
    // goggles and strap sit outside the helmet shell, at the lower rim in front
    const gogGeo = geo(new THREE.CylinderGeometry(0.142, 0.136, 0.062, 18, 1, true, -Math.PI * 0.4, Math.PI * 0.8));
    gogGeo.rotateY(Math.PI);
    gogGeo.scale(0.95, 1, 1.12);
    gogGeo.translate(0, 0.085, 0.012);
    const strap = geo(new THREE.CylinderGeometry(0.128, 0.128, 0.026, 18, 1, true));
    strap.scale(0.95, 1, 1.12);
    strap.translate(0, 0.09, 0.012);
    this.head.add(mesh(face, skin), mesh(shellGeo, helmet), mesh(gogGeo, lens), mesh(strap, dark));
    this.chest.add(this.head);

    // ---- arms: shoulder → elbow → glove → pole
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * B.shoulderWidth, B.spine - 0.02, 0);
      const upper = limb(B.upperArm, 0.058, 0.05, suit, -1);
      const sStripe = geo(new THREE.BoxGeometry(0.012, B.upperArm * 0.85, 0.04));
      sStripe.translate(side * 0.055, -B.upperArm / 2, 0);
      upper.add(mesh(sStripe, panel));
      shoulder.add(upper);
      const elbow = new THREE.Group();
      elbow.position.y = -B.upperArm;
      const fore = limb(B.forearm, 0.048, 0.042, suit, -1);
      elbow.add(fore);
      const glove = geo(new THREE.SphereGeometry(0.052, 10, 8));
      glove.scale(0.9, 1.15, 1);
      glove.translate(0, -B.forearm - 0.04, 0);
      elbow.add(mesh(glove, dark));
      // pole: grip in the hand, shaft, basket near the tip
      const pole = new THREE.Group();
      pole.position.y = -B.forearm - 0.04;
      const shaft = geo(new THREE.CylinderGeometry(0.009, 0.007, B.pole, 6));
      shaft.translate(0, -B.pole / 2 + 0.08, 0);
      const grip = geo(new THREE.CylinderGeometry(0.018, 0.016, 0.14, 8));
      grip.translate(0, 0.02, 0);
      const basket = geo(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 10));
      basket.translate(0, -B.pole + 0.16, 0);
      pole.add(mesh(shaft, poleMat), mesh(grip, dark), mesh(basket, dark));
      elbow.add(pole);
      shoulder.add(elbow);
      this.chest.add(shoulder);
      this.arms.push({ side, shoulder, elbow, pole });
    }

    this.pelvis.add(this.chest);
    this.body.add(this.pelvis);
    this.group.add(this.body);
  }

  /** Places the figure: feet at `pos`, skis along `heading`, aligned to the ground `normal`. */
  update(pos: Vec3, heading: number, normal: Vec3, pose: SkierPose) {
    // orientation: up = ground normal (in the air: upright), forward = heading
    const n = pose.grounded ? new THREE.Vector3(normal.x, normal.y, normal.z) : new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    fwd.addScaledVector(n, -fwd.dot(n)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, n).normalize();
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, n, fwd.clone().negate()));
    this.group.position.set(pos.x, pos.y, pos.z);

    const tuck = pose.tuck;
    const plough = pose.brake;
    const air = pose.grounded ? 0 : 1;

    // ---- hips: lower and further back in a tuck; snowplough widens the stance
    const absorb = pose.absorb ?? 0;
    const hipY = 0.87 - tuck * 0.29 - plough * 0.04 - absorb * (0.22 - tuck * 0.1);
    const hipZ = 0.1 + tuck * 0.07;
    this.pelvis.position.set(0, hipY, hipZ);
    for (const [i, leg] of this.legs.entries()) {
      const side = i === 0 ? -1 : 1;
      // snowplough: tails out, tips together; skis tilt onto the inner edges
      leg.ski.rotation.y = side * plough * 0.26;
      leg.ski.position.x = leg.x + side * plough * 0.12;
      leg.ski.rotation.z = -pose.lean * 0.3 + side * plough * 0.18;
      const ax = leg.ski.position.x;
      const ankle: [number, number] = [B.ankle, 0];
      const hip: [number, number] = [hipY, hipZ];
      const knee = solveKnee(ankle, hip);
      leg.shin.position.set(ax, ankle[0], ankle[1]);
      leg.shin.rotation.x = Math.atan2(knee[1] - ankle[1], knee[0] - ankle[0]);
      leg.thigh.position.set(ax * 0.9, knee[0], knee[1]);
      leg.thigh.rotation.x = Math.atan2(hip[1] - knee[1], hip[0] - knee[0]);
      // knees turn inwards in the snowplough
      leg.shin.rotation.z = leg.thigh.rotation.z = side * plough * 0.12;
    }

    // ---- upper body: leans forward, flat back in a tuck; head keeps looking ahead
    const pitch = 0.38 + tuck * 0.92 + absorb * 0.25;
    this.chest.rotation.x = -pitch;
    this.head.rotation.x = pitch * 0.75;

    // ---- arms (rotation.x > 0 swings forward): hands in front of the chin in a tuck,
    //      forward and a bit out when upright, wide in the air, swinging back on a pole push
    const swing = pose.push > 0 ? Math.sin(pose.push * Math.PI) : 0;
    const shoulderX = 0.45 + tuck * 0.95 - swing * 1.25 - air * 0.2;
    const elbowX = 0.55 + tuck * 0.85 - swing * 0.3;
    for (const a of this.arms) {
      // rotation.z: the left arm (side −1) opens with a negative angle, the right with a positive one
      a.shoulder.rotation.set(shoulderX, 0, a.side * (0.18 - tuck * 0.08 + air * 0.55));
      a.elbow.rotation.set(elbowX, 0, 0);
      // poles point down and back (under the arms in a tuck); planted forward at the start of a push
      const poleWorld = -0.45 - tuck * 0.85 + (pose.push > 0 && pose.push < 0.35 ? 0.8 : 0);
      a.pole.rotation.x = poleWorld - (-pitch + shoulderX + elbowX);
    }

    // ---- lean into the turn around the skis
    this.body.rotation.set(0, 0, -pose.lean * 0.4);
    this.body.position.set(0, 0, 0);
    if (pose.crash > 0) this.tumble(pose.crash);
  }

  /**
   * Scripted fall (concept 3.3: funny, not frustrating): a forward roll around the hips, lying on the
   * side with flailing arms, then back up on the skis.
   */
  private tumble(p: number) {
    const roll = p < 0.45 ? (1 - (1 - p / 0.45) ** 2) * Math.PI * 2 : 0;
    const lie = p < 0.3 ? 0 : p < 0.45 ? (p - 0.3) / 0.15 : p < 0.82 ? 1 : Math.max(0, 1 - (p - 0.82) / 0.18);
    _e.set(-roll, 0, lie * 1.35);
    _q.setFromEuler(_e);
    // rotate around a point at hip height instead of the feet
    _c.set(0, 0.6, 0);
    const pivot = _c.clone().applyQuaternion(_q);
    this.body.quaternion.copy(_q);
    this.body.position.set(_c.x - pivot.x, _c.y - pivot.y - lie * 0.45, _c.z - pivot.z);
    const flail = Math.sin(p * 40) * (1 - lie * 0.5);
    for (const a of this.arms) a.shoulder.rotation.set(1.2 + flail * 0.8, 0, a.side * (1.1 + flail * 0.4));
  }

  private opacity = 1;

  /** Other skiers close to a camera turn see-through (concept 6.1: ghosts, no collisions). */
  setOpacity(a: number) {
    if (Math.abs(a - this.opacity) < 0.02) return;
    this.opacity = a;
    for (const m of this.mats) {
      // switched once and kept: toggling `transparent` per viewport would rebuild the material state every frame
      if (!m.transparent) {
        m.transparent = true;
        m.needsUpdate = true;
      }
      m.opacity = a;
      m.depthWrite = a >= 0.99;
    }
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
  }
}
