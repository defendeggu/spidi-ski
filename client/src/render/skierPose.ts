import * as THREE from 'three';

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
  /** fun park: turned around himself (radians): to the left, and forwards; 0..1 a hand at the ski */
  yaw?: number;
  flip?: number;
  grab?: number;
}

/** Bones of the body. Limb bones: local +Y runs down the limb, +Z points to the outside of the joint (knee, elbow). */
export const BONES = [
  'pelvis', 'belly', 'chest', 'head',
  'thighL', 'thighR', 'shinL', 'shinR',
  'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR',
] as const;
export type BoneName = (typeof BONES)[number];

export interface Joint {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}
/** Everything above the snow in the frame of the skis: x right, y up, −z forwards. */
export interface Rig {
  bones: Record<BoneName, Joint>;
  skis: [Joint, Joint];
  poles: [Joint, Joint];
}

/** Body measures in metres (a skier of about 1.78 m). */
export const BODY = {
  /** ankle joint above the sole of the ski */
  ankle: 0.14,
  shin: 0.43,
  thigh: 0.44,
  hip: 0.1,
  belly: 0.08,
  chest: 0.16,
  shoulder: 0.178,
  shoulderY: 0.24,
  neckY: 0.31,
  neck: 0.09,
  upperArm: 0.29,
  forearm: 0.25,
};

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** pitch forwards, then roll, then yaw */
export function turn(pitch: number, roll: number, yaw = 0) {
  const q = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll));
  return q.multiply(new THREE.Quaternion().setFromAxisAngle(X, -pitch));
}

/**
 * Two-bone IK in space: position of the middle joint between `a` and `b` for bones of length l1 and l2,
 * bending towards `bend`. Out of reach: the limb stretches towards `b`.
 */
export function solveLimb(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3) {
  const dir = b.clone().sub(a);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
  dir.normalize();
  const side = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
  const along = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  const mid = a.clone().addScaledVector(dir, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  return { mid, end: a.clone().addScaledVector(dir, d) };
}

/** orientation of a limb bone: +Y from a to b, +Z towards the bend */
export function limbQuat(a: THREE.Vector3, b: THREE.Vector3, bend: THREE.Vector3) {
  const y = b.clone().sub(a).normalize();
  const z = bend.clone().addScaledVector(y, -bend.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
}

/**
 * The whole figure for a pose. Feet stand on the skis and the hands go to targets; knees and elbows follow
 * by IK. In a turn the hips move to the inside, the outer leg gets long and the upper body stays more
 * upright (angulation). `bind`: arms and legs spread, the pose the body surface is built in.
 */
export function poseSkier(p: SkierPose, bind = false): Rig {
  const tuck = p.tuck, plough = p.brake, air = p.grounded ? 0 : 1, absorb = p.absorb ?? 0;
  const fall = p.crash > 0 ? Math.min(1, p.crash * 8, (1 - p.crash) * 6) : 0;
  const incline = p.lean * 0.55;
  const mix = THREE.MathUtils.lerp;

  // ---- hips and spine
  const hipY = 0.82 - tuck * 0.23 - plough * 0.05 - absorb * (0.19 - tuck * 0.09) - Math.abs(p.lean) * 0.05 - air * 0.06;
  const hipZ = 0.1 + tuck * 0.12 + absorb * 0.04;
  const pelvis: Joint = { pos: v(Math.sin(incline) * hipY, Math.cos(incline) * hipY, hipZ), quat: turn(0.32 + tuck * 0.62 + absorb * 0.2, -incline * 0.75) };
  const chestPitch = 0.62 + tuck * 0.72 + absorb * 0.25 - fall * 0.3;
  const belly: Joint = { pos: v(0, BODY.belly, 0).applyQuaternion(pelvis.quat).add(pelvis.pos), quat: turn((0.32 + tuck * 0.62 + absorb * 0.2 + chestPitch) / 2, -incline * 0.55) };
  const chest: Joint = { pos: v(0, BODY.chest, 0).applyQuaternion(belly.quat).add(belly.pos), quat: turn(chestPitch, -incline * 0.35, p.lean * 0.1) };
  const neck = v(0, BODY.neckY, 0).applyQuaternion(chest.quat).add(chest.pos);
  // the head keeps looking ahead and into the turn
  const head: Joint = {
    pos: v(0, BODY.neck, 0).applyQuaternion(turn(chestPitch * 0.72, -incline * 0.3)).add(neck),
    quat: turn(0.08 + tuck * 0.1 + fall * 0.3, -incline * 0.25, -p.lean * 0.28),
  };

  const legs = [-1, 1].map((side) => {
    // snowplough: tails out, tips together, skis on their inner edges
    const stance = bind ? 0.24 : 0.125 + plough * 0.13 + fall * 0.12;
    const ski: Joint = {
      pos: v(side * stance, 0, -side * p.lean * 0.06 + side * fall * 0.15),
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(air * 0.06, side * plough * 0.26 - side * fall * 0.25, -p.lean * 0.6 + side * plough * 0.2, 'YXZ')),
    };
    const ankle = v(0, BODY.ankle, 0.02).applyQuaternion(ski.quat).add(ski.pos);
    const hip = v(side * BODY.hip, -0.03, 0).applyQuaternion(pelvis.quat).add(pelvis.pos);
    const bend = v(side * (0.12 - plough * 0.4) + incline * 0.5, 0.15, -1).normalize();
    // solved from the foot, so the boots always stay on the skis
    const { mid: knee } = solveLimb(ankle, hip, BODY.shin, BODY.thigh, bend);
    return { ski, thigh: { pos: hip, quat: limbQuat(hip, knee, bend) }, shin: { pos: knee, quat: limbQuat(knee, ankle, bend) } };
  });

  // ---- arms: hand targets relative to the middle of the shoulders
  const mid = v(0, BODY.shoulderY, 0).applyQuaternion(chest.quat).add(chest.pos);
  // pole push: hands high in front, then a long pull past the hips, then back
  const pull = p.push > 0 ? smooth(p.push / 0.6) * (1 - smooth((p.push - 0.7) / 0.3)) : 0;
  const reach = p.push > 0 ? 1 - smooth((p.push - 0.8) / 0.2) : 0;
  const arms = [-1, 1].map((side) => {
    const shoulder = v(side * BODY.shoulder, BODY.shoulderY, 0).applyQuaternion(chest.quat).add(chest.pos);
    const hand = v(side * mix(0.34, 0.085, tuck), mix(-0.27, -0.09, tuck), mix(-0.33, -0.43, tuck));
    if (bind) hand.set(side * 0.44, -0.28, -0.26);
    hand.lerp(v(side * 0.27, mix(-0.12, -0.42, pull), mix(-0.46, 0.34, pull)), reach);
    hand.lerp(v(side * 0.52, -0.1, -0.22), air * 0.85);
    // balance: the outer arm comes up a little in a turn
    hand.y += side * -p.lean * 0.06;
    if (fall > 0) hand.lerp(v(side * 0.5, 0.18 + Math.sin(p.crash * 40 + side) * 0.2, -0.2 + Math.cos(p.crash * 34) * 0.25), fall);
    hand.add(mid);
    if (p.grab && side < 0) hand.lerp(v(-0.24, 0.22, -0.02), p.grab);
    const bend = v(side * mix(0.55, 0.45, tuck), mix(-0.8, -1, tuck) + pull * 0.8, mix(0.55, 0.1, tuck) + pull * 0.6).normalize();
    const { mid: elbow, end } = solveLimb(shoulder, hand, BODY.upperArm, BODY.forearm, bend);
    const forearm: Joint = { pos: elbow, quat: limbQuat(elbow, end, bend) };
    // poles: down and back; almost level under the arms in a tuck; the tip is planted in front for a push
    const plant = p.push > 0 && p.push < 0.7 ? 1 - smooth((p.push - 0.45) / 0.25) : 0;
    const dir = v(side * mix(0.16, 0.22, tuck), mix(-1, -0.12, tuck), mix(0.62, 1, tuck));
    dir.lerp(v(side * 0.06, -1, 0.25), plant).lerp(v(side * 0.45, -0.8, 0.6), air * 0.8);
    return {
      upper: { pos: shoulder, quat: limbQuat(shoulder, elbow, bend) } as Joint,
      forearm,
      hand: { pos: end, quat: forearm.quat.clone() } as Joint,
      pole: { pos: v(0, 0.045, 0).applyQuaternion(forearm.quat).add(end), quat: limbQuat(v(0, 0, 0), dir, v(0, 1, 0.01)) } as Joint,
    };
  });

  return {
    bones: {
      pelvis, belly, chest, head,
      thighL: legs[0].thigh, thighR: legs[1].thigh, shinL: legs[0].shin, shinR: legs[1].shin,
      upperArmL: arms[0].upper, upperArmR: arms[1].upper, forearmL: arms[0].forearm, forearmR: arms[1].forearm,
      handL: arms[0].hand, handR: arms[1].hand,
    },
    skis: [legs[0].ski, legs[1].ski],
    poles: [arms[0].pole, arms[1].pole],
  };
}

/** The pose the body surface is modelled in: half bent, so tuck and upright are both short ways. */
export const bindRig = () => poseSkier({ tuck: 0.35, brake: 0, lean: 0, slip: 0, grounded: true, push: 0, crash: 0 }, true);
