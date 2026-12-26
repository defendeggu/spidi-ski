import * as THREE from 'three';
import { BODY, limbQuat, solveLimb, turn, type Joint, type Rig } from './skierPose';

/** Pose of a figure on its feet, without skis (award ceremony). Frame as in skierPose.ts: x right, y up, −z forwards. */
export interface StandPose {
  /** 0 upright .. 1 deep bow */
  bow: number;
  /** where the left and the right hand want to be */
  hands: [THREE.Vector3, THREE.Vector3];
  /** walking: phase of the steps (radians) and how far the feet swing (0 = standing) */
  phase?: number;
  stride?: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** the boots are modelled standing on a ski: without one they come down by this much (m) */
const SOLE = -0.045;
const ANKLE = BODY.ankle + SOLE;
const HIP_Y = 0.98;
/** how far a hand at rest hangs beside and below the shoulder */
export const restHand = (side: -1 | 1) => v(side * 0.27, 0.97, -0.06);

/** Joints of the standing figure; hands out of reach stretch towards their target. */
export function poseStanding(p: StandPose): Rig {
  const stride = p.stride ?? 0, phase = p.phase ?? 0;
  // the hips go back a little when the chest comes forward, or he would fall over
  const pelvis: Joint = { pos: v(0, HIP_Y - p.bow * 0.03 - stride * 0.02, p.bow * 0.11), quat: turn(0.03 + p.bow * 0.42, 0) };
  const pitch = 0.05 + p.bow * 1.05;
  const belly: Joint = { pos: v(0, BODY.belly, 0).applyQuaternion(pelvis.quat).add(pelvis.pos), quat: turn((0.03 + p.bow * 0.42 + pitch) / 2, 0) };
  const chest: Joint = { pos: v(0, BODY.chest, 0).applyQuaternion(belly.quat).add(belly.pos), quat: turn(pitch, 0) };
  const neck = v(0, BODY.neckY, 0).applyQuaternion(chest.quat).add(chest.pos);
  const head: Joint = { pos: v(0, BODY.neck, 0).applyQuaternion(turn(pitch * 0.9, 0)).add(neck), quat: turn(0.03 + p.bow * 0.85, 0) };

  const legs = ([-1, 1] as const).map((side) => {
    const swing = Math.sin(phase + (side > 0 ? Math.PI : 0)), lift = Math.max(0, Math.cos(phase + (side > 0 ? Math.PI : 0)));
    const foot: Joint = { pos: v(side * 0.105, SOLE + stride * lift * 0.07, -stride * swing * 0.2), quat: new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), -side * 0.12 * (1 - stride)) };
    const ankle = v(0, ANKLE - SOLE, 0.02).applyQuaternion(foot.quat).add(foot.pos);
    const hip = v(side * BODY.hip, -0.03, 0).applyQuaternion(pelvis.quat).add(pelvis.pos);
    const bend = v(side * 0.1, 0.1, -1).normalize();
    const { mid: knee } = solveLimb(ankle, hip, BODY.shin, BODY.thigh, bend);
    return { foot, thigh: { pos: hip, quat: limbQuat(hip, knee, bend) }, shin: { pos: knee, quat: limbQuat(knee, ankle, bend) } };
  });

  const arms = ([-1, 1] as const).map((side, i) => {
    const shoulder = v(side * BODY.shoulder, BODY.shoulderY, 0).applyQuaternion(chest.quat).add(chest.pos);
    const hand = p.hands[i];
    // elbows down and back, with the arms up they point outwards
    const up = Math.min(1, Math.max(0, (hand.y - shoulder.y) / 0.35));
    const bend = v(side * (0.45 + up * 0.8), -0.8 + up * 0.5, 0.55 - up * 0.5).normalize();
    const { mid: elbow, end } = solveLimb(shoulder, hand, BODY.upperArm, BODY.forearm, bend);
    const quat = limbQuat(elbow, end, bend);
    return { upper: { pos: shoulder, quat: limbQuat(shoulder, elbow, bend) }, forearm: { pos: elbow, quat }, hand: { pos: end, quat: quat.clone() } };
  });

  return {
    bones: {
      pelvis, belly, chest, head,
      thighL: legs[0].thigh, thighR: legs[1].thigh, shinL: legs[0].shin, shinR: legs[1].shin,
      upperArmL: arms[0].upper, upperArmR: arms[1].upper, forearmL: arms[0].forearm, forearmR: arms[1].forearm,
      handL: arms[0].hand, handR: arms[1].hand,
    },
    skis: [legs[0].foot, legs[1].foot],
    // no poles in the hands
    poles: [arms[0].hand, arms[1].hand],
  };
}
